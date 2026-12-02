"use server";

// "Kendi denemeni yükle" (kullanıcı isteği 02.12.2026): dershane karnesinden
// tek deneme. Öğrenci kendine; admin, kurum moderatörü ve rehber öğretmen
// yetki alanındaki öğrenciye yükler. İki adım: önizleme (kayıt yok) ve onay.
// Onayda karne yeniden okunur ve bütün denetimler tekrarlanır; istemciden
// gelen sonuç değerlerine güvenilmez. Kayıt karne_denemesi_ekle ile (0191).

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pdfSayfaOgeleri } from "@/lib/deneme-pdf-ayristirici";
import { karneyiCoz, type OkunanKarne } from "@/lib/karne-deneme";
import { adlarBenzerMi } from "@/lib/ad-benzerligi";
import { REHBER_BRANSI } from "@/lib/rehberlik";
import { bugununTarihiTR } from "@/lib/tarih";

const EN_BUYUK_DOSYA = 4 * 1024 * 1024;
const YETKI_YOK = "Bu öğrenci için karne yükleme yetkiniz yok.";

export interface KarneOnizleme {
  ogrenciAdi: string;
  sinavAdi: string;
  tarih: string;
  tur: "TYT" | "BRANS";
  dersler: { ders: string; soru: number; dogru: number; yanlis: number; net: number }[];
  toplamNet: number;
}

export type KarneYukleSonucu =
  | { durum: "hata"; mesaj: string }
  /** Aynı tarih + tür için deneme zaten var: yükleme kabul edilmez, yalnız iptal. */
  | { durum: "ayni-deneme"; mesaj: string; onizleme: KarneOnizleme }
  | { durum: "onizleme"; onizleme: KarneOnizleme }
  | { durum: "kaydedildi"; mesaj: string };

type Admin = ReturnType<typeof createAdminClient>;

async function yetkiliOgrenci(hedefOgrenciId: string | null): Promise<
  { error: string; admin?: never } | { error: null; admin: Admin; ogrenciId: string; ogrenciAdi: string; girenRehberId: string | null }
> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Oturum açılmadı." };
  const admin = createAdminClient();
  const ogrenciId = hedefOgrenciId ?? user.id;
  const [{ data: ben }, { data: ogrenci }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    admin.from("students").select("id, school_id, class_id, classes(seviye), profiles!students_id_fkey(ad, role)").eq("id", ogrenciId).maybeSingle(),
  ]);
  type Ogr = { id: string; school_id: string; class_id: string | null; classes: { seviye: string } | null; profiles: { ad: string; role: string } | null };
  const o = ogrenci as unknown as Ogr | null;
  if (!o || o.profiles?.role !== "ogrenci" || !o.class_id) return { error: "Öğrenci bulunamadı." };
  const tamam = (girenRehberId: string | null = null) => ({ error: null, admin, ogrenciId, ogrenciAdi: o.profiles!.ad, girenRehberId });

  if (ogrenciId === user.id) return ben?.role === "ogrenci" ? tamam() : { error: YETKI_YOK };
  if (ben?.role === "admin") return tamam();

  const [{ data: moderator }, { data: ogretmen }, { data: rehberlik }] = await Promise.all([
    admin.from("school_moderators").select("school_id").eq("profile_id", user.id).eq("school_id", o.school_id).maybeSingle(),
    admin.from("teachers").select("brans, school_id, schools(tur)").eq("id", user.id).maybeSingle(),
    admin.from("rehberlik_servisi").select("school_id, sinif_duzeyleri").eq("profile_id", user.id).eq("school_id", o.school_id).maybeSingle(),
  ]);
  if (moderator) return tamam();
  // Dershane rehber öğretmeni: kendi dershanesinin öğrencisi.
  const t = ogretmen as unknown as { brans: string; school_id: string; schools: { tur: string } | null } | null;
  if (ben?.role === "ogretmen" && t?.brans === REHBER_BRANSI && t.school_id === o.school_id && t.schools?.tur === "dershane") return tamam(user.id);
  // Okul rehberlik servisi: kendisine atanmış sınıf düzeyleri.
  const r = rehberlik as unknown as { sinif_duzeyleri: string[] | null } | null;
  if (r && o.classes && (r.sinif_duzeyleri ?? []).includes(o.classes.seviye)) return tamam(user.id);
  return { error: YETKI_YOK };
}

function onizlemeYap(k: OkunanKarne, ogrenciAdi: string): KarneOnizleme {
  return {
    ogrenciAdi, sinavAdi: k.sinavAdi, tarih: k.tarih, tur: k.tur, toplamNet: k.toplam.net,
    dersler: k.dersler.map(({ ders, soru, dogru, yanlis, net }) => ({ ders, soru, dogru, yanlis, net })),
  };
}

const TUR_ADI = { TYT: "TYT", BRANS: "Branş", AYT: "AYT", LGS: "LGS" } as Record<string, string>;
const tarihYaz = (t: string) => t.split("-").reverse().join(".");

export async function karneYukle(formData: FormData): Promise<KarneYukleSonucu> {
  const hedef = String(formData.get("ogrenciId") ?? "").trim() || null;
  const kaydet = formData.get("kaydet") === "1";
  const dosya = formData.get("dosya");
  if (!(dosya instanceof File) || dosya.size === 0) return { durum: "hata", mesaj: "Karne dosyasını (PDF) seçin." };
  if (dosya.size > EN_BUYUK_DOSYA) return { durum: "hata", mesaj: "Dosya çok büyük (en fazla 4 MB)." };
  if (!/\.pdf$/i.test(dosya.name) && dosya.type !== "application/pdf") return { durum: "hata", mesaj: "Yalnız PDF karne yüklenebilir." };

  const y = await yetkiliOgrenci(hedef);
  if (y.error !== null) return { durum: "hata", mesaj: y.error };

  let okuma;
  try {
    okuma = karneyiCoz(await pdfSayfaOgeleri(Buffer.from(await dosya.arrayBuffer()), 2) as never);
  } catch {
    return { durum: "hata", mesaj: "PDF açılamadı. Dosyanın bozuk ya da şifreli olmadığından emin olun." };
  }
  if (okuma.hata !== null) return { durum: "hata", mesaj: okuma.hata };
  const k = okuma.karne;

  // Başkasının karnesi yüklenmesin: karnedeki ad öğrencinin kayıtlı adıyla uyuşmalı.
  if (!adlarBenzerMi(k.adSoyad, y.ogrenciAdi)) {
    return { durum: "hata", mesaj: `Karnedeki ad (${k.adSoyad}) ${hedef ? "seçilen öğrencinin" : "senin"} kayıtlı adınla uyuşmuyor. Yalnız ${hedef ? "o öğrencinin" : "kendi"} karnesi yüklenebilir.` };
  }
  if (k.tarih > bugununTarihiTR()) return { durum: "hata", mesaj: "Karnedeki sınav tarihi ileri bir tarih." };

  const onizleme = onizlemeYap(k, y.ogrenciAdi);
  const { data: mevcut } = await y.admin.from("denemeler").select("yayinevi, kaynak")
    .eq("student_id", y.ogrenciId).eq("tarih", k.tarih).eq("tur", k.tur).limit(1).maybeSingle();
  const ayniMesaj = (m: { yayinevi: string | null; kaynak: string }) =>
    `${tarihYaz(k.tarih)} tarihli ${TUR_ADI[k.tur]} denemesi zaten kayıtlı (${m.kaynak === "ogretmen" ? "okulun yüklediği" : "öğrencinin kendi girişi"}: ${m.yayinevi ?? "yayınevi yok"}). Aynı deneme ikinci kez yüklenemez; yüklemeyi iptal edin.`;
  if (mevcut) return { durum: "ayni-deneme", mesaj: ayniMesaj(mevcut), onizleme };
  if (!kaydet) return { durum: "onizleme", onizleme };

  const { error } = await y.admin.rpc("karne_denemesi_ekle", {
    p_student_id: y.ogrenciId, p_tarih: k.tarih, p_tur: k.tur, p_yayinevi: k.sinavAdi,
    p_dersler: k.dersler.map(({ ders, dogru, yanlis }) => ({ ders, dogru, yanlis })),
    p_giren_rehber_id: y.girenRehberId,
  });
  if (error) {
    if (/AYNI_DENEME/.test(error.message)) return { durum: "ayni-deneme", mesaj: "Bu deneme az önce kaydedildi; aynı deneme ikinci kez yüklenemez.", onizleme };
    console.error("karne denemesi kaydedilemedi:", error.message);
    return { durum: "hata", mesaj: /karne_denemesi_ekle/.test(error.message) ? "Karne yükleme henüz etkin değil (veritabanı güncellemesi bekleniyor)." : "Deneme kaydedilemedi. Biraz sonra tekrar deneyin." };
  }
  revalidatePath("/dashboard");
  revalidatePath("/yonetici", "layout");
  return { durum: "kaydedildi", mesaj: `${tarihYaz(k.tarih)} tarihli ${TUR_ADI[k.tur]} denemesi (${k.toplam.net.toLocaleString("tr-TR")} net) kaydedildi ve deneme grafiğine eklendi.` };
}
