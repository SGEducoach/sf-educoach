"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { oturmaErisimi, duzenOku, sinifListesiGetir } from "@/lib/oturma-plani-verisi";
import { oturmaPlaniniBildir } from "@/lib/oturma-bildirim";
import {
  acikYerler, ayEkle, ayBasi, ayrilariOku, boyuEksikOlanlar, donemGecerliMi, duzenGecerliMi, gunEkle, kriterleriOku,
  kriterleriSuz, pazartesisi, yerDuzendeMi, yerlesimiOku, yerlesimiTemizle,
  type CinsiyetKurali, type KapiTarafi, type OgrenciKriteri, type PlanTuru, type SinifDuzeni, type Yerlesim,
} from "@/lib/oturma-plani";
import { bugununTarihiTR } from "@/lib/tarih";

// Oturma Planı sunucu eylemleri (migration 0195). Tablolarda RLS politikası
// yok: her eylem kullanıcıyı oturumdan çözer, YALNIZ sınıf öğretmeninin kendi
// sınıfına yazmasına izin verir, yazmayı servis anahtarıyla yapar.
//
// revalidatePath çağrılmıyor: ekran kaydedileni zaten elinde tutuyor; Next 16'da
// sunucu eyleminden revalidatePath bütün sayfayı yeniden çizip açık taslağı
// (kura önizlemesi) sıfırlıyordu.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YETKI_MESAJI = "Oturma planını yalnız sınıfın sınıf öğretmeni düzenleyebilir.";
const PLAN_TURLERI: PlanTuru[] = ["sabit", "aylik", "haftalik"];

async function sinifOgretmeniBaglami(classId: string) {
  if (!UUID.test(classId)) return { error: "Sınıf bulunamadı." } as const;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Oturumunuz bulunamadı. Yeniden giriş yapın." } as const;
  const admin = createAdminClient();
  const erisim = await oturmaErisimi(admin, user.id);
  if (!erisim || erisim.kendiSinifi !== classId) return { error: YETKI_MESAJI } as const;
  return { error: null, admin, userId: user.id, schoolId: erisim.schoolId } as const;
}

export interface DuzenGirdisi {
  duzen: SinifDuzeni;
  kapiTarafi: KapiTarafi;
  cinsiyetKurali: CinsiyetKurali;
  basariDengesi: boolean;
  kriterler: Record<string, OgrenciKriteri>;
  ayrilar: [string, string][];
}

export async function oturmaDuzeniKaydet(classId: string, girdi: DuzenGirdisi): Promise<{ error: string | null }> {
  const b = await sinifOgretmeniBaglami(classId);
  if (b.error) return { error: b.error };
  const { admin, userId, schoolId } = b;

  const d = girdi?.duzen;
  if (!d || !duzenGecerliMi({ ...d, kapali: [] })) return { error: "Sıra düzeni geçersiz: en fazla 6 sütun, 12 sıra ve sırada 3 kişi olabilir." };
  const kapali = [...new Set((Array.isArray(d.kapali) ? d.kapali : []).filter((y) => typeof y === "string" && yerDuzendeMi(d, y)))];
  const duzen: SinifDuzeni = { sutun: d.sutun, sira: d.sira, kisi: d.kisi, kapali };
  if (acikYerler(duzen).length === 0) return { error: "En az bir yer açık kalmalı." };
  if (!["farketmez", "karisik", "ayni"].includes(girdi.cinsiyetKurali)) return { error: "Cinsiyet kuralı geçersiz." };
  if (girdi.kapiTarafi !== "sol" && girdi.kapiTarafi !== "sag") return { error: "Kapı tarafı geçersiz." };

  const liste = await sinifListesiGetir(admin, classId);
  const idler = new Set(liste.map((o) => o.id));
  const kriterler = kriterleriSuz(kriterleriOku(girdi.kriterler), duzen, idler);
  const ayrilar = ayrilariOku(girdi.ayrilar).filter(([x, y]) => idler.has(x) && idler.has(y));
  if (ayrilar.length > 200) return { error: "En fazla 200 çift eklenebilir." };

  const { error } = await admin.from("oturma_duzenleri").upsert({
    class_id: classId, school_id: schoolId,
    sutun_sayisi: duzen.sutun, sira_sayisi: duzen.sira, kisi_sayisi: duzen.kisi, kapali_yerler: kapali,
    kapi_tarafi: girdi.kapiTarafi, cinsiyet_kurali: girdi.cinsiyetKurali, basari_dengesi: girdi.basariDengesi === true,
    ogrenci_kriterleri: kriterler, ayri_ciftler: ayrilar,
    guncelleyen: userId, updated_at: new Date().toISOString(),
  }, { onConflict: "class_id" });
  if (error) {
    console.error("oturma düzeni kaydedilemedi", error);
    return { error: "Sınıf düzeni kaydedilemedi." };
  }
  return { error: null };
}

export async function gecerliPlanTuruKaydet(classId: string, tur: PlanTuru): Promise<{ error: string | null }> {
  if (!PLAN_TURLERI.includes(tur)) return { error: "Plan türü geçersiz." };
  const b = await sinifOgretmeniBaglami(classId);
  if (b.error) return { error: b.error };
  const { admin, userId, schoolId } = b;
  const { data: mevcut } = await admin.from("oturma_duzenleri").select("class_id").eq("class_id", classId).maybeSingle();
  const { error } = mevcut
    ? await admin.from("oturma_duzenleri").update({ gecerli_tur: tur, guncelleyen: userId, updated_at: new Date().toISOString() }).eq("class_id", classId)
    : await admin.from("oturma_duzenleri").insert({ class_id: classId, school_id: schoolId, gecerli_tur: tur, guncelleyen: userId });
  if (error) return { error: "Plan türü kaydedilemedi." };
  return { error: null };
}

// Kaydedilebilir dönem aralığı: bir yıl geriye, haftalıkta iki hafta, aylıkta
// iki ay ileriye.
function donemAraliktaMi(tur: PlanTuru, donem: string, bugun: string): boolean {
  if (tur === "haftalik") return donem >= gunEkle(pazartesisi(bugun), -364) && donem <= gunEkle(pazartesisi(bugun), 14);
  if (tur === "aylik") return donem >= ayEkle(ayBasi(bugun), -12) && donem <= ayEkle(ayBasi(bugun), 2);
  return true;
}

export async function oturmaPlaniKaydet(
  classId: string, tur: PlanTuru, donem: string | null, yerlesim: Yerlesim,
): Promise<{ error: string | null; guncelleme?: string; bildirilen?: number }> {
  if (!PLAN_TURLERI.includes(tur)) return { error: "Plan türü geçersiz." };
  if (!donemGecerliMi(tur, donem)) return { error: tur === "sabit" ? "Sabit planın dönemi olmaz." : "Dönem geçersiz." };
  if (donem && !donemAraliktaMi(tur, donem, bugununTarihiTR())) return { error: "Bu dönem için plan kaydedilemez." };
  const b = await sinifOgretmeniBaglami(classId);
  if (b.error) return { error: b.error };
  const { admin, userId, schoolId } = b;

  const [{ data: duzenSatiri }, liste] = await Promise.all([
    admin.from("oturma_duzenleri").select("sutun_sayisi, sira_sayisi, kisi_sayisi, kapali_yerler, kapi_tarafi, ogrenci_kriterleri, gecerli_tur")
      .eq("class_id", classId).maybeSingle(),
    sinifListesiGetir(admin, classId),
  ]);
  const duzen = duzenOku(duzenSatiri as Record<string, unknown> | null);
  // Plan öncesi boy zorunlu (kullanıcı kararı 16.12.2026).
  const eksik = boyuEksikOlanlar(liste, kriterleriOku(duzenSatiri?.ogrenci_kriterleri)).length;
  if (eksik > 0) return { error: `${eksik} öğrencinin boyu belirlenmedi. Önce Sınıf Düzeni ve Kriterler bölümünden her öğrencinin boyunu girin.` };
  const temiz = yerlesimiTemizle(duzen, yerlesim, new Set(liste.map((o) => o.id)));
  if (!temiz) return { error: "Plan sınıf düzeniyle uyuşmuyor. Sayfayı yenileyip yeniden deneyin." };

  const simdi = new Date().toISOString();
  let sorgu = admin.from("oturma_planlari").select("id, yerlesim, bildirildi_at").eq("class_id", classId).eq("tur", tur);
  sorgu = donem === null ? sorgu.is("donem", null) : sorgu.eq("donem", donem);
  const { data: mevcut } = await sorgu.maybeSingle();
  const { error } = mevcut
    ? await admin.from("oturma_planlari").update({ yerlesim: temiz, olusturan: userId, updated_at: simdi }).eq("id", mevcut.id)
    : await admin.from("oturma_planlari").insert({ class_id: classId, school_id: schoolId, tur, donem, yerlesim: temiz, olusturan: userId });
  if (error) {
    console.error("oturma planı kaydedilemedi", error);
    return { error: error.code === "23505" ? "Plan aynı anda başka bir pencereden kaydedildi. Sayfayı yenileyin." : "Plan kaydedilemedi." };
  }

  // Öğrencilere zaten bildirilmiş, sınıfta geçerli türdeki bir plan değiştiyse
  // cumartesiyi beklemeden yalnız yeri değişenlere bildirilir. Henüz
  // bildirilmemiş plan cumartesi görevinde bildirilir.
  let bildirilen = 0;
  const gecerliTur = (duzenSatiri?.gecerli_tur as PlanTuru | undefined) ?? "haftalik";
  if (mevcut?.bildirildi_at && tur === gecerliTur) {
    bildirilen = await oturmaPlaniniBildir(admin, {
      classId, tur, donem, yerlesim: temiz, duzen,
      kapiTarafi: duzenSatiri?.kapi_tarafi === "sag" ? "sag" : "sol",
      oncekiYerlesim: yerlesimiOku(mevcut.yerlesim),
    });
    await admin.from("oturma_planlari").update({ bildirildi_at: new Date().toISOString() }).eq("id", mevcut.id);
  }
  return { error: null, guncelleme: simdi, bildirilen };
}
