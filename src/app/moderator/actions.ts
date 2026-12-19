"use server";

import { sonGirisMetni } from "@/lib/ogrenci-son-giris";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { SINIF_SEVIYELERI } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adNormalize, hedefBolumNormalize, ogrenciGirisKimligiHatasi, rastgeleSifre, sifreGecerliMi, telefonGecerliMi, teslimEdilebilirEpostaMi } from "@/lib/validators";
import type { AytAlan, KurumKademesi, KurumTuru, SinifSeviyesi, UserRole } from "@/lib/types";
import { kurumSeviyeleri } from "@/lib/kademe";
import { MUFREDAT_KONULARI } from "@/lib/mufredat-konulari";
import type { OgrenciYonetimKaydi, OgrenciKayitTuru } from "@/app/yonetici/actions";
import { baslikBicimi } from "@/lib/baslik-bicimi";
import { telefonMaskele } from "@/lib/kvkk-maske";
import { ogrencileriMezunEt, mezunuOgrenciyeGeriAl } from "@/lib/mezun-hesap";
import { MEZUN_EDILEBILIR_SEVIYE } from "@/lib/mezun-hesap-kurallari";
import { bugununTarihiTR } from "@/lib/tarih";

export interface ModeratorKullanici {
  id: string;
  kullaniciKodu: string;
  ad: string;
  role: UserRole;
  aktif: boolean;
  email: string | null;
  detay: string;
  kategori: "ogrenci" | "ogretmen" | "veli" | "mezun";
  sinif: string | null;
  yurtOgrencisi: boolean;
  // Kullanıcı bulgusu (26.08.2026): "diğer moderatör öğretmenler
  // listelenmiyor" — aslında listeleniyorlardı ama sade "Öğretmen" olarak
  // görünüp moderatörlükleri hiç belirtilmiyordu, ayırt edilemiyorlardı.
  moderatorMu: boolean;
}

// targetSchoolId: admin'in /yonetici → "Moderatörler" listesinden bir okula
// tıklayıp o okulun moderatör panelini GÖRÜNTÜLEMESİ için (bkz. /moderator
// ?okul=...). Sadece gerçekten admin olan çağıran için onurlandırılır —
// admin değilse bu parametre yok sayılır ve normal akış (kendi
// school_moderators satırı) çalışır, yani sahte bir okul id'si göndermek
// yetki yükseltmeye yaramaz.
async function requireModerator(targetSchoolId?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (targetSchoolId) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role === "admin") {
      const admin = createAdminClient();
      const { data: okul } = await admin.from("schools").select("ad, tur, kademe, yurtlu").eq("id", targetSchoolId).maybeSingle();
      if (!okul) redirect("/yonetici");
      return { user, admin, schoolId: targetSchoolId, okulAdi: okul.ad, kurumTuru: okul.tur as KurumTuru, kademe: okul.kademe as KurumKademesi, yurtlu: okul.yurtlu === true };
    }
  }
  const { data: yetki } = await supabase.from("school_moderators").select("school_id, schools(ad, tur, kademe, yurtlu, grup_kapasitesi)").eq("profile_id", user.id).maybeSingle();
  if (!yetki) redirect("/dashboard");
  const okul = yetki.schools as unknown as { ad: string; tur: string; kademe: string | null; yurtlu: boolean | null; grup_kapasitesi: number | null } | null;
  // Grup Koçluk koçu grubunu "Grubum"dan yönetir (kapasite, dondurma ve süre
  // kuralları orada); moderatör paneli ona kapalı — dondurulmuş/salt okunur
  // grupta bu panelden işlem yapılamasın (Faz 3, 18.09.2026).
  if (okul?.grup_kapasitesi != null) redirect("/dashboard");
  return {
    user, admin: createAdminClient(), schoolId: yetki.school_id, okulAdi: okul?.ad ?? "Okul",
    kurumTuru: (okul?.tur as KurumTuru | undefined) ?? "okul",
    kademe: (okul?.kademe as KurumKademesi | null | undefined) ?? null,
    yurtlu: okul?.yurtlu === true,
  };
}

async function hedefOkuldaMi(admin: ReturnType<typeof createAdminClient>, schoolId: string, targetId: string) {
  const [{ data: student }, { data: teacher }, { data: parent }] = await Promise.all([
    admin.from("students").select("id").eq("id", targetId).eq("school_id", schoolId).maybeSingle(),
    admin.from("teachers").select("id").eq("id", targetId).eq("school_id", schoolId).maybeSingle(),
    admin.from("parent_students").select("parent_id, students!inner(school_id)").eq("parent_id", targetId).eq("students.school_id", schoolId).limit(1),
  ]);
  return !!student || !!teacher || !!parent?.length;
}

async function kurumOgrencisiMi(admin: ReturnType<typeof createAdminClient>, schoolId: string, studentId: string) {
  const { data, error } = await admin.from("students").select("id").eq("id", studentId).eq("school_id", schoolId).maybeSingle();
  return !error && !!data;
}

const ogrenciKayitTablolari = { konu: "konu_calismalar", soru: "soru_cozumleri", deneme: "denemeler" } as const;

export async function moderatorOgrenciKayitlari(studentId: string, targetSchoolId?: string): Promise<{ error: string | null; kayitlar: OgrenciYonetimKaydi[] }> {
  const { admin, schoolId } = await requireModerator(targetSchoolId);
  if (!(await kurumOgrencisiMi(admin, schoolId, studentId))) return { error: "Öğrenci bu kuruma ait değil.", kayitlar: [] };
  const [konular, sorular, denemeler] = await Promise.all([
    admin.from("konu_calismalar").select("id, tarih, ders, konu, sure_dakika").eq("student_id", studentId).order("tarih", { ascending: false }).limit(30),
    admin.from("soru_cozumleri").select("id, tarih, ders, dogru, yanlis, sure_dakika").eq("student_id", studentId).order("tarih", { ascending: false }).limit(30),
    admin.from("denemeler").select("id, tarih, tur").eq("student_id", studentId).order("tarih", { ascending: false }).limit(30),
  ]);
  const error = konular.error ?? sorular.error ?? denemeler.error;
  if (error) return { error: error.message, kayitlar: [] };
  const kayitlar: OgrenciYonetimKaydi[] = [
    ...(konular.data ?? []).map((r) => ({ id: r.id, tur: "konu" as const, tarih: r.tarih, ders: r.ders, aciklama: r.konu, sureDakika: r.sure_dakika, konu: r.konu })),
    ...(sorular.data ?? []).map((r) => ({ id: r.id, tur: "soru" as const, tarih: r.tarih, ders: r.ders, aciklama: `${r.dogru} doğru / ${r.yanlis} yanlış`, sureDakika: r.sure_dakika, dogru: r.dogru, yanlis: r.yanlis })),
    ...(denemeler.data ?? []).map((r) => ({ id: r.id, tur: "deneme" as const, tarih: r.tarih, ders: r.tur, aciklama: `${r.tur} denemesi` })),
  ].sort((a, b) => b.tarih.localeCompare(a.tarih));
  return { error: null, kayitlar };
}

// ——— Öğrenci bilgileri (KVKK sınırında) — kullanıcı kararı 13.11.2026 ———
// Moderatör kurum yetkilisi olarak hesap ve iletişim işlerini yürütür; bunun
// için GEREKEN bilgiler gösterilir: kimlik/hesap (ad, kullanıcı kodu, okul no,
// sınıf, hesap durumu, son giriş zamanı), e-posta, maskeli telefon ve bağlı
// velilerin adı + maskeli telefonu. Akademik/rehberlik verisi (hedef bölüm,
// hedef netler, analiz) BİLEREK yok — moderatörlük görevi için gerekli değil
// (KVKK m.4 ölçülülük). Tam telefon yalnız "Göster" ile açılır ve her açılış
// admin_audit_log'a "moderator_telefon_goruntuleme" olarak yazılır.

export interface ModeratorOgrenciBilgisi {
  ad: string;
  kullaniciKodu: string;
  okulNo: string | null;
  sinif: string | null;
  aktif: boolean;
  eposta: string | null;
  telefonMaskeli: string | null;
  sonGiris: string | null;
  veliler: { id: string; ad: string; telefonMaskeli: string | null }[];
}

export async function moderatorOgrenciBilgisi(studentId: string, targetSchoolId?: string): Promise<{ error: string | null; bilgi: ModeratorOgrenciBilgisi | null }> {
  const { admin, schoolId, user } = await requireModerator(targetSchoolId);
  const [{ data: ogrenci }, { data: bakan }] = await Promise.all([
    admin.from("students").select("okul_no, classes(seviye, sube)").eq("id", studentId).eq("school_id", schoolId).maybeSingle(),
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
  ]);
  if (!bakan || !["admin", "ogretmen", "mudur", "veli"].includes(bakan.role)) {
    return { error: "Öğrenci bilgilerini görme yetkiniz yok.", bilgi: null };
  }
  if (!ogrenci) return { error: "Öğrenci bu kuruma ait değil.", bilgi: null };
  const [{ data: profil }, { data: veliBaglari }, sonGiris] = await Promise.all([
    admin.from("profiles").select("ad, kullanici_kodu, email, telefon, aktif").eq("id", studentId).maybeSingle(),
    admin.from("parent_students").select("parent_id").eq("student_id", studentId),
    sonGirisMetni(admin, bakan.role as UserRole, ogrenci.id),
  ]);
  if (!profil) return { error: "Öğrenci profili bulunamadı.", bilgi: null };
  const veliIdleri = ((veliBaglari ?? []) as { parent_id: string }[]).map((v) => v.parent_id);
  const { data: veliProfilleri } = veliIdleri.length > 0
    ? await admin.from("profiles").select("id, ad, telefon").in("id", veliIdleri)
    : { data: [] };
  const sinif = ogrenci.classes as unknown as { seviye: string; sube: string } | null;
  return {
    error: null,
    bilgi: {
      ad: profil.ad, kullaniciKodu: profil.kullanici_kodu, okulNo: ogrenci.okul_no ?? null,
      sinif: sinif ? `${sinif.seviye}-${sinif.sube}` : null, aktif: profil.aktif !== false,
      eposta: teslimEdilebilirEpostaMi(profil.email) ? profil.email : null,
      telefonMaskeli: telefonMaskele(profil.telefon),
      sonGiris,
      veliler: ((veliProfilleri ?? []) as { id: string; ad: string; telefon: string | null }[])
        .map((v) => ({ id: v.id, ad: v.ad, telefonMaskeli: telefonMaskele(v.telefon) })),
    },
  };
}

/** Tam telefonu açar: kişi öğrencinin kendisi ya da ona bağlı bir veli olmalı; her açılış kayda geçer. */
export async function moderatorTelefonGoster(studentId: string, kisiId: string, targetSchoolId?: string): Promise<{ error: string | null; telefon: string | null }> {
  const { admin, schoolId, user } = await requireModerator(targetSchoolId);
  if (!(await kurumOgrencisiMi(admin, schoolId, studentId))) return { error: "Öğrenci bu kuruma ait değil.", telefon: null };
  if (kisiId !== studentId) {
    const { data: bag } = await admin.from("parent_students").select("parent_id").eq("student_id", studentId).eq("parent_id", kisiId).maybeSingle();
    if (!bag) return { error: "Bu kişi öğrenciye bağlı değil.", telefon: null };
  }
  const { data: profil } = await admin.from("profiles").select("telefon").eq("id", kisiId).maybeSingle();
  if (!profil?.telefon) return { error: "Kayıtlı telefon yok.", telefon: null };
  const { error: kayitHatasi } = await admin.from("admin_audit_log").insert({
    actor_id: user.id, eylem: "moderator_telefon_goruntuleme",
    detay: { school_id: schoolId, student_id: studentId, kisi_id: kisiId, kisi: kisiId === studentId ? "ogrenci" : "veli" },
  });
  // Kayıt tutulamıyorsa numara da açılmaz (izlenebilirlik koşulu).
  if (kayitHatasi) return { error: "Görüntüleme kaydı tutulamadı; numara gösterilmedi.", telefon: null };
  return { error: null, telefon: profil.telefon };
}

export async function moderatorOgrenciKaydiGuncelle(input: { studentId: string; id: string; tur: OgrenciKayitTuru; tarih: string; sureDakika?: number; ders: string; konu?: string; dogru?: number; yanlis?: number }, targetSchoolId?: string) {
  const { admin, schoolId, user } = await requireModerator(targetSchoolId);
  if (!(await kurumOgrencisiMi(admin, schoolId, input.studentId))) return { error: "Öğrenci bu kuruma ait değil." };
  if (!Object.hasOwn(ogrenciKayitTablolari, input.tur)) return { error: "Kayıt türü geçersiz." };
  const tablo = ogrenciKayitTablolari[input.tur];
  const { data: kayit, error: okumaHatasi } = await admin.from(tablo).select("id").eq("id", input.id).eq("student_id", input.studentId).maybeSingle();
  if (okumaHatasi) return { error: okumaHatasi.message };
  if (!kayit) return { error: "Kayıt bu öğrenciye ait değil." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tarih)) return { error: "Tarih geçersiz." };
  if (input.tur !== "deneme" && (!Number.isInteger(input.sureDakika) || input.sureDakika! < 1 || input.sureDakika! > 480)) return { error: "Süre 1-480 dakika arasında olmalı." };
  const ders = input.ders.trim();
  if (!ders) return { error: "Ders boş olamaz." };
  let error: { message: string } | null = null;
  if (input.tur === "konu") {
    const konu = input.konu?.trim();
    if (!konu) return { error: "Konu boş olamaz." };
    ({ error } = await admin.from("konu_calismalar").update({ tarih: input.tarih, sure_dakika: input.sureDakika, ders, konu }).eq("id", input.id).eq("student_id", input.studentId));
  } else if (input.tur === "soru") {
    if (!Number.isInteger(input.dogru) || !Number.isInteger(input.yanlis) || input.dogru! < 0 || input.yanlis! < 0) return { error: "Doğru ve yanlış sayıları geçersiz." };
    ({ error } = await admin.from("soru_cozumleri").update({ tarih: input.tarih, sure_dakika: input.sureDakika, ders, dogru: input.dogru, yanlis: input.yanlis }).eq("id", input.id).eq("student_id", input.studentId));
  } else {
    if (ders !== "TYT" && ders !== "AYT") return { error: "Deneme türü TYT veya AYT olmalı." };
    ({ error } = await admin.from("denemeler").update({ tarih: input.tarih, tur: ders }).eq("id", input.id).eq("student_id", input.studentId));
  }
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogrenci_kaydi_guncelle", detay: { school_id: schoolId, student_id: input.studentId, kayit_id: input.id, tur: input.tur } });
  revalidatePath("/moderator");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function moderatorOgrenciKaydiSil(studentId: string, id: string, tur: OgrenciKayitTuru, targetSchoolId?: string) {
  const { admin, schoolId, user } = await requireModerator(targetSchoolId);
  if (!(await kurumOgrencisiMi(admin, schoolId, studentId))) return { error: "Öğrenci bu kuruma ait değil." };
  if (!Object.hasOwn(ogrenciKayitTablolari, tur)) return { error: "Kayıt türü geçersiz." };
  const tablo = ogrenciKayitTablolari[tur];
  const { data: kayit, error: okumaHatasi } = await admin.from(tablo).select("id, gorev_atama_id").eq("id", id).eq("student_id", studentId).maybeSingle();
  if (okumaHatasi) return { error: okumaHatasi.message };
  if (!kayit) return { error: "Kayıt bu öğrenciye ait değil." };
  const { data: silinen, error } = await admin.from(tablo).delete().eq("id", id).eq("student_id", studentId).select("id").maybeSingle();
  if (error) return { error: error.message };
  if (!silinen) return { error: "Kayıt silinemedi." };
  if (kayit.gorev_atama_id) await admin.from("gorev_atamalari").update({ durum: "bekliyor" }).eq("id", kayit.gorev_atama_id).eq("student_id", studentId);
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogrenci_kaydi_sil", detay: { school_id: schoolId, student_id: studentId, kayit_id: id, tur } });
  revalidatePath("/moderator");
  revalidatePath("/dashboard");
  return { error: null };
}

export interface ModeratorKurumKonusu { id: string; ders: string; ustKonu: string; altBaslik: string; }

export async function moderatorKurumKonulariGetir(): Promise<{ error: string | null; konular: ModeratorKurumKonusu[]; ortakKonular: { ders: string; ustKonu: string; altBaslik: string }[] }> {
  const { admin, schoolId } = await requireModerator();
  const [{ data, error }, { data: ortak, error: ortakHatasi }] = await Promise.all([
    admin.from("kurum_mufredat_alt_konulari")
      .select("id, ders, ust_konu, alt_baslik").eq("school_id", schoolId).order("ders").order("ust_konu").order("alt_baslik"),
    admin.from("mufredat_alt_konular").select("ders, ust_konu, alt_baslik"),
  ]);
  return {
    error: error?.message ?? ortakHatasi?.message ?? null,
    konular: ((data ?? []) as { id: string; ders: string; ust_konu: string; alt_baslik: string }[])
      .map((k) => ({ id: k.id, ders: k.ders, ustKonu: k.ust_konu, altBaslik: k.alt_baslik })),
    ortakKonular: ((ortak ?? []) as { ders: string; ust_konu: string; alt_baslik: string }[])
      .map((k) => ({ ders: k.ders, ustKonu: k.ust_konu, altBaslik: k.alt_baslik })),
  };
}

export async function moderatorKurumKonusuEkle(ders: string, ustKonu: string, altBaslik: string): Promise<{ error: string | null }> {
  const { admin, schoolId, user } = await requireModerator();
  const temizDers = ders.trim();
  const ust = ustKonu.trim();
  // Başlık biçimi: her sözcüğün baş harfi büyük (bkz. lib/baslik-bicimi.ts).
  const alt = baslikBicimi(altBaslik.trim().replace(/\s+/g, " "));
  if (!MUFREDAT_KONULARI.some((k) => k.ders === temizDers && k.konu === ust))
    return { error: "Geçerli bir ders ve üst başlık seçin." };
  if (alt.length < 2 || alt.length > 120) return { error: "Alt konu 2-120 karakter olmalı." };
  const [{ data: mevcut, error: mevcutHatasi }, { data: ortak, error: ortakHatasi }] = await Promise.all([
    admin.from("kurum_mufredat_alt_konulari").select("alt_baslik").eq("school_id", schoolId).eq("ders", temizDers),
    admin.from("mufredat_alt_konular").select("alt_baslik").eq("ders", temizDers),
  ]);
  if (mevcutHatasi || ortakHatasi) return { error: mevcutHatasi?.message ?? ortakHatasi?.message ?? "Konular okunamadı." };
  if ([...(mevcut ?? []), ...(ortak ?? [])].some((k) => k.alt_baslik.toLocaleLowerCase("tr-TR") === alt.toLocaleLowerCase("tr-TR")))
    return { error: "Bu alt konu listede zaten var." };
  const { error } = await admin.from("kurum_mufredat_alt_konulari").insert({ school_id: schoolId, ders: temizDers, ust_konu: ust, alt_baslik: alt });
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "kurum_alt_konusu_ekle", detay: { school_id: schoolId, ders: temizDers, ust_konu: ust, alt_baslik: alt } });
  revalidatePath("/moderator/kurum-konulari");
  revalidatePath("/dashboard");
  return { error: null };
}

export async function moderatorKurumKonusuSil(id: string): Promise<{ error: string | null }> {
  const { admin, schoolId, user } = await requireModerator();
  const { data, error } = await admin.from("kurum_mufredat_alt_konulari")
    .delete().eq("id", id).eq("school_id", schoolId).select("ders, ust_konu, alt_baslik").maybeSingle();
  if (error) return { error: error.message };
  if (!data) return { error: "Konu bulunamadı." };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "kurum_alt_konusu_sil", detay: { school_id: schoolId, ders: data.ders, ust_konu: data.ust_konu, alt_baslik: data.alt_baslik } });
  revalidatePath("/moderator/kurum-konulari");
  revalidatePath("/dashboard");
  return { error: null };
}

// Moderatör kendi hesabını (öğretmen/müdür olarak school_moderators
// üzerinden yetkilendiği için kendi satırı bu listede de çıkabiliyordu)
// artık burada hiç görmüyor — "kendini silip pasifleştirme" riskini kökten
// kaldırmak için kendi bilgilerini yönetmek isterse ayrı "Profilim"
// sayfasına yönlendiriliyor (bkz. profil-actions.ts, ModeratorProfilim.tsx).
// Branş listesi kurumun KADEMESİNE göre değişiyor (ortaokulda "Türkçe",
// İnkılap ayrı branş değil) — panele kurum türü ve kademe de taşınıyor.
export async function moderatorKullanicilariGetir(targetSchoolId?: string): Promise<{ okulAdi: string; kullanicilar: ModeratorKullanici[]; kurumTuru: KurumTuru; kademe: KurumKademesi | null; yurtlu: boolean }> {
  const { user, admin, schoolId, okulAdi, kurumTuru, kademe, yurtlu } = await requireModerator(targetSchoolId);
  const [{ data: students }, { data: teachers }, { data: parents }] = await Promise.all([
    admin.from("students").select("id, okul_no, yurt_ogrencisi, classes(seviye, sube)").eq("school_id", schoolId),
    admin.from("teachers").select("id, brans, classes(seviye, sube)").eq("school_id", schoolId),
    admin.from("parent_students").select("parent_id, students!inner(school_id)").eq("students.school_id", schoolId),
  ]);
  const ids = [...new Set([...(students ?? []).map(x => x.id), ...(teachers ?? []).map(x => x.id), ...(parents ?? []).map(x => x.parent_id)])]
    .filter((id) => id !== user.id);
  if (!ids.length) return { okulAdi, kullanicilar: [], kurumTuru, kademe, yurtlu };
  const [{ data: profiles }, { data: moderatorler }] = await Promise.all([
    admin.from("profiles").select("id, kullanici_kodu, ad, email, role, aktif").in("id", ids).neq("role", "admin"),
    admin.from("school_moderators").select("profile_id").in("profile_id", ids),
  ]);
  const studentMap = new Map((students ?? []).map(s => [s.id, s]));
  const teacherMap = new Map((teachers ?? []).map(t => [t.id, t]));
  const moderatorIdSeti = new Set((moderatorler ?? []).map((m) => m.profile_id));
  return {
    okulAdi,
    kurumTuru,
    kademe,
    yurtlu,
    kullanicilar: ((profiles ?? []) as { id: string; kullanici_kodu: string; ad: string; email: string | null; role: UserRole; aktif: boolean }[]).map(p => {
      const s = studentMap.get(p.id) as { okul_no: string; yurt_ogrencisi: boolean; classes: { seviye: string; sube: string } | null } | undefined;
      const t = teacherMap.get(p.id) as { brans: string; classes: { seviye: string; sube: string } | null } | undefined;
      const sinif = s?.classes ? `${s.classes.seviye}-${s.classes.sube}` : t?.classes ? `${t.classes.seviye}-${t.classes.sube}` : null;
      return {
        id: p.id, kullaniciKodu: p.kullanici_kodu, ad: p.ad, email: p.email, role: p.role, aktif: p.aktif, sinif,
        // Mezun (migration 0188) öğrenci kaydını korur ama ayrı listelenir.
        kategori: s && p.role === "mezun" ? "mezun" as const : s ? "ogrenci" as const : t ? "ogretmen" as const : "veli" as const,
        detay: s && p.role === "mezun" ? `Mezun · #${s.okul_no}` : s ? `Öğrenci · #${s.okul_no}${sinif ? ` · ${sinif}` : ""}` : t ? `${p.role === "mudur" ? "Müdür" : "Öğretmen"} · ${t.brans}${sinif ? ` · ${sinif}` : ""}` : "Veli",
        yurtOgrencisi: s?.yurt_ogrencisi ?? false,
        moderatorMu: moderatorIdSeti.has(p.id),
      };
    }).sort((a, b) => a.ad.localeCompare(b.ad, "tr")),
  };
}

export async function moderatorAktiflikDegistir(targetId: string, aktif: boolean, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (targetId === user.id || !(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { data: hedefRol } = await admin.from("profiles").select("role").eq("id", targetId).maybeSingle();
  if (!hedefRol || hedefRol.role === "mezun") return { error: "Önce mezuniyet işlemini geri alın." };
  const { error } = await admin.auth.admin.updateUserById(targetId, { ban_duration: aktif ? "none" : "87600h" });
  if (error) return { error: error.message };
  await admin.from("profiles").update({ aktif }).eq("id", targetId).neq("role", "admin");
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: aktif ? "moderator_hesap_aktiflestir" : "moderator_hesap_pasiflestir", detay: { hedef_id: targetId, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

// Yurt öğrencisi işareti — hafta içi telefonuna erişemeyen öğrenciler için
// rozet eşikleri ve "sisteme girmedi" hatırlatmaları hafta sonuna göre
// esnetiliyor (bkz. migration 0053). targetId===user.id kontrolüne gerek
// yok — moderatör zaten hiçbir zaman kendi kaydında öğrenci rolünde olmaz.
export async function moderatorYurtDurumuDegistir(targetId: string, yurtOgrencisi: boolean, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (!(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { data: profil } = await admin.from("profiles").select("role").eq("id", targetId).maybeSingle();
  if (!profil || profil.role !== "ogrenci") return { error: "Bu işlem yalnızca öğrenciler için yapılabilir." };
  const { error } = await admin.from("students").update({ yurt_ogrencisi: yurtOgrencisi }).eq("id", targetId);
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: yurtOgrencisi ? "moderator_yurt_ogrencisi_isaretle" : "moderator_yurt_ogrencisi_kaldir", detay: { hedef_id: targetId, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

export async function moderatorSifreSifirla(targetId: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (targetId === user.id || !(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok.", sifre: null };
  const { data: hedef } = await admin.from("profiles").select("email,role").eq("id", targetId).neq("role", "admin").maybeSingle();
  if (hedef?.role === "mezun") return { error: "Mezun girişi kapalı.", sifre: null };
  if (!hedef || !teslimEdilebilirEpostaMi(hedef.email)) return { error: "Önce kullanıcıya geçerli bir e-posta adresi kaydedin.", sifre: null };
  const sifre = rastgeleSifre();
  const { error } = await admin.auth.admin.updateUserById(targetId, { password: sifre });
  if (error) return { error: error.message, sifre: null };
  await admin.from("profiles").update({ gecici_sifre: true }).eq("id", targetId).neq("role", "admin");
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_sifre_sifirla", detay: { hedef_id: targetId, school_id: schoolId } });
  return { error: null, sifre };
}

export async function moderatorHesapSil(targetId: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (targetId === user.id || !(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { data: profil } = await admin.from("profiles").select("role").eq("id", targetId).maybeSingle();
  if (!profil || profil.role === "admin") return { error: "Bu hesap silinemez." };
  if (profil.role === "veli") {
    const { data: digerOkulBaglantisi } = await admin
      .from("parent_students")
      .select("parent_id, students!inner(school_id)")
      .eq("parent_id", targetId)
      .neq("students.school_id", schoolId)
      .limit(1);
    if (digerOkulBaglantisi?.length) return { error: "Bu veli başka bir okuldaki öğrenciye de bağlı olduğu için okul moderatörü tarafından silinemez." };
  }
  const { error } = await admin.auth.admin.deleteUser(targetId);
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_hesap_sil", detay: { hedef_id: targetId, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

// Elle şifre belirleme — mevcut moderatorSifreSifirla (rastgele üretim) ile
// birlikte kullanılıyor; kullanıcı 25.08.2026 isteğinde ikisini de istedi
// ("isterse elle girer, isterse rastgele oluşturur").
export async function moderatorSifreBelirle(targetId: string, yeniSifre: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (targetId === user.id || !(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { data: hedef } = await admin.from("profiles").select("email,role").eq("id", targetId).neq("role", "admin").maybeSingle();
  if (hedef?.role === "mezun") return { error: "Mezun girişi kapalı." };
  if (!hedef || !teslimEdilebilirEpostaMi(hedef.email)) return { error: "Önce kullanıcıya geçerli bir e-posta adresi kaydedin." };
  if (!sifreGecerliMi(yeniSifre)) return { error: "Şifre en az 8 karakter olmalı; harf, rakam ve özel işaret içermeli." };
  const { error } = await admin.auth.admin.updateUserById(targetId, { password: yeniSifre });
  if (error) return { error: error.message };
  await admin.from("profiles").update({ gecici_sifre: false }).eq("id", targetId).neq("role", "admin");
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_sifre_belirle", detay: { hedef_id: targetId, school_id: schoolId } });
  return { error: null };
}

export async function moderatorEpostaKaydet(targetId: string, yeniEmail: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (targetId === user.id || !(await hedefOkuldaMi(admin, schoolId, targetId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const email = yeniEmail.trim().toLowerCase();
  if (!teslimEdilebilirEpostaMi(email)) return { error: "Geçerli, e-posta alabilen bir adres girin." };
  const { data: mevcut } = await admin.from("profiles").select("email, role").eq("id", targetId).maybeSingle();
  if (!mevcut || mevcut.role === "admin") return { error: "Kullanıcı bulunamadı veya düzenlenemez." };
  const { error: authError } = await admin.auth.admin.updateUserById(targetId, { email, email_confirm: true });
  if (authError) return { error: authError.message };
  const { error: profileError } = await admin.from("profiles").update({ email }).eq("id", targetId);
  if (profileError) {
    if (mevcut.email) await admin.auth.admin.updateUserById(targetId, { email: mevcut.email, email_confirm: true });
    return { error: profileError.message };
  }
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_eposta_kaydet", detay: { hedef_id: targetId, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

// ============ Sınıf/branş müdahalesi (KullaniciArama'daki admin akışının
// okul-sınırlı eşdeğeri) ============
export async function moderatorOkulSiniflari(targetSchoolId?: string): Promise<{ error: string | null; siniflar: { id: string; seviye: string; sube: string }[] }> {
  const { admin, schoolId } = await requireModerator(targetSchoolId);
  const { data, error } = await admin.from("classes").select("id, seviye, sube").eq("school_id", schoolId).order("seviye").order("sube");
  if (error) return { error: error.message, siniflar: [] };
  return { error: null, siniflar: data ?? [] };
}

// Kullanıcı isteği (27.08.2026): "kullanıcılar sınıf bölümü de eklensin" —
// önceden sadece admin (/yonetici) sınıf ekleyebiliyordu, okul moderatörü/
// dershane müdürü kendi kurumu için sınıf açmak istediğinde admin'e
// bağımlıydı. `sinifEkle` (dashboard/actions.ts, admin-only) ile birebir
// aynı doğrulama/hata deseni, sadece requireModerator ile korunuyor.
export async function moderatorSinifEkle(seviye: SinifSeviyesi, sube: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (!(SINIF_SEVIYELERI as readonly string[]).includes(seviye)) return { error: "Geçersiz sınıf seviyesi." };
  // Düzey kurumun kademesine uymalı (16.10.2026, ortaokulda açılan 9-A hatası).
  const { data: kurum } = await admin.from("schools").select("kademe").eq("id", schoolId).maybeSingle();
  if (!kurumSeviyeleri(kurum?.kademe as KurumKademesi | null | undefined).includes(seviye)) {
    return { error: `${seviye}. sınıf bu kurumun kademesinde yok.` };
  }
  const subeBuyuk = sube.trim().toUpperCase();
  if (!subeBuyuk) return { error: "Şube adı girin." };
  const { error } = await admin.from("classes").insert({ school_id: schoolId, seviye, sube: subeBuyuk });
  if (error) {
    if (error.code === "23505") return { error: "Bu sınıf/şube zaten var." };
    return { error: error.message };
  }
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_sinif_ekle", detay: { school_id: schoolId, seviye, sube: subeBuyuk } });
  revalidatePath("/moderator");
  return { error: null };
}

// FK kısıtı (students.class_id / teachers.class_id) dolu bir sınıfın
// silinmesini zaten engelliyor — bkz. yonetici/actions.ts sinifSil, aynı
// desen. targetSchoolId doğrulaması: silinecek sınıfın gerçekten çağıranın
// (veya admin'in görüntülediği) kurumuna ait olduğunu garantiliyor.
export async function moderatorSinifSil(classId: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  const { data: sinif } = await admin.from("classes").select("school_id").eq("id", classId).maybeSingle();
  if (!sinif || sinif.school_id !== schoolId) return { error: "Bu sınıf kurumunuza ait değil." };
  const { error } = await admin.from("classes").delete().eq("id", classId);
  if (error) {
    if (error.code === "23503") return { error: "Bu sınıfta öğrenci veya öğretmen var, önce onları başka sınıfa taşıyın." };
    return { error: error.message };
  }
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_sinif_sil", detay: { school_id: schoolId, class_id: classId } });
  revalidatePath("/moderator");
  return { error: null };
}

// ——— Mezun hesabı (migration 0188, kullanıcı kararı 13.11.2026) ———

export interface ModeratorMezunSinifi { id: string; ad: string; ogrenciSayisi: number }

/** Kurumun 12. sınıfları ve her birindeki öğrenci hesabı sayısı (toplu mezun etme için). */
export async function moderatorMezunSiniflari(targetSchoolId?: string): Promise<{ error: string | null; siniflar: ModeratorMezunSinifi[] }> {
  const { admin, schoolId } = await requireModerator(targetSchoolId);
  const { data: siniflar } = await admin.from("classes").select("id, seviye, sube").eq("school_id", schoolId).eq("seviye", MEZUN_EDILEBILIR_SEVIYE).order("sube");
  const liste = (siniflar ?? []) as { id: string; seviye: string; sube: string }[];
  if (liste.length === 0) return { error: null, siniflar: [] };
  const { data: ogrenciler } = await admin.from("students").select("class_id").in("class_id", liste.map((c) => c.id));
  const sayac = new Map<string, number>();
  for (const o of (ogrenciler ?? []) as { class_id: string }[]) sayac.set(o.class_id, (sayac.get(o.class_id) ?? 0) + 1);
  return { error: null, siniflar: liste.map((c) => ({ id: c.id, ad: `${c.seviye}-${c.sube}`, ogrenciSayisi: sayac.get(c.id) ?? 0 })) };
}

/** Seçilen öğrencileri (ya da 12. sınıfların tamamını) mezun eder. */
export async function moderatorMezunEt(girdi: { studentIds?: string[]; classIds?: string[] }, targetSchoolId?: string): Promise<{ error: string | null; mezunEdilen: number; atlanan: number }> {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  let idler = [...(girdi.studentIds ?? [])];
  if (girdi.classIds?.length) {
    const { data: siniflar } = await admin.from("classes").select("id").eq("school_id", schoolId).eq("seviye", MEZUN_EDILEBILIR_SEVIYE).in("id", girdi.classIds);
    const sinifIdleri = ((siniflar ?? []) as { id: string }[]).map((c) => c.id);
    if (sinifIdleri.length > 0) {
      const { data: ogrenciler } = await admin.from("students").select("id").in("class_id", sinifIdleri);
      idler = idler.concat(((ogrenciler ?? []) as { id: string }[]).map((o) => o.id));
    }
  }
  if (idler.length === 0) return { error: "Mezun edilecek öğrenci seçilmedi.", mezunEdilen: 0, atlanan: 0 };
  const r = await ogrencileriMezunEt(admin, { schoolId, studentIds: idler, yapanId: user.id, bugun: bugununTarihiTR() });
  revalidatePath("/moderator");
  return r;
}

export async function moderatorMezunGeriAl(studentId: string, classId: string, targetSchoolId?: string): Promise<{ error: string | null }> {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  const r = await mezunuOgrenciyeGeriAl(admin, { schoolId, studentId, classId, yapanId: user.id });
  revalidatePath("/moderator");
  return r;
}

export async function moderatorOgrenciSinifTasi(studentId: string, classId: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (!(await hedefOkuldaMi(admin, schoolId, studentId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { data: hedefSinif } = await admin.from("classes").select("school_id").eq("id", classId).maybeSingle();
  if (!hedefSinif || hedefSinif.school_id !== schoolId) return { error: "Bu sınıf kurumunuza ait değil." };
  const { error } = await admin.from("students").update({ class_id: classId }).eq("id", studentId);
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogrenci_sinif_tasi", detay: { student_id: studentId, class_id: classId, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

export async function moderatorOgretmenBransDegistir(teacherId: string, brans: string, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  if (!(await hedefOkuldaMi(admin, schoolId, teacherId))) return { error: "Bu kullanıcı için yetkiniz yok." };
  const { error } = await admin.from("teachers").update({ brans }).eq("id", teacherId);
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogretmen_brans_degistir", detay: { teacher_id: teacherId, brans, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null };
}

// ============ Öğretmen/öğrenci ekleme (kendi kurumuna, admin'in
// ogretmenEkleManuel/ogrenciEkleManuel akışının okul-sınırlı eşdeğeri) ============
function manuelEklemeHatasi(mesaj: string): string {
  const m = (mesaj ?? "").trim();
  if (m.includes("already been registered") || m.includes("already registered")) return "Bu e-posta zaten kayıtlı.";
  if (m.includes("okul_no")) return "Bu okul numarası / kullanıcı adı zaten kullanılıyor.";
  // Supabase, veritabanı tetikleyicisi hata verdiğinde gövdesiz 500 döndürüyor
  // ve supabase-js bunu message="{}" yapıyor (bkz. dashboard/actions.ts'teki
  // aynı isimli fonksiyon) — ham/boş mesaj kullanıcıya gösterilmiyor.
  if (!m || m === "{}") return "Hesap oluşturulamadı. Bilgileri kontrol edip tekrar deneyin; sorun sürerse aynı ad veya numarayla kayıtlı bir öğrenci olup olmadığına bakın.";
  return m;
}

export async function moderatorOgretmenEkle(input: { ad: string; email: string; telefon: string; brans: string }, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  const ad = adNormalize(input.ad);
  const email = input.email.trim().toLowerCase();
  if (!ad) return { error: "Ad Soyad gerekli.", sifre: null };
  if (!email) return { error: "E-posta gerekli.", sifre: null };
  if (!telefonGecerliMi(input.telefon)) return { error: "Telefon numarası geçersiz.", sifre: null };
  if (!input.brans) return { error: "Branş seçin.", sifre: null };

  const sifre = rastgeleSifre();
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password: sifre, email_confirm: true,
    user_metadata: { role: "ogretmen", ad, telefon: input.telefon, school_id: schoolId, brans: input.brans },
  });
  if (error) return { error: manuelEklemeHatasi(error.message), sifre: null };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogretmen_ekle", detay: { ogretmen_id: created.user?.id, email, school_id: schoolId } });
  revalidatePath("/moderator");
  return { error: null, sifre };
}

export async function moderatorOgrenciEkle(input: {
  ad: string; email: string; okulNo: string; telefon: string; classId: string; aytAlan: AytAlan | null; hedefBolum: string;
}, targetSchoolId?: string) {
  const { user, admin, schoolId, kurumTuru } = await requireModerator(targetSchoolId);
  const ad = adNormalize(input.ad);
  const email = input.email.trim().toLowerCase();
  // Dershanede okul_no kolonu "kullanıcı adı" olarak kullanılıyor (en az 6
  // karakter, migration 0051 ogrenci_no_format_kontrol). Önceden burada her
  // kurum için 1-5 haneli sayı isteniyordu; dershanede bu, veritabanı
  // kuralıyla çeliştiği için öğrenci HİÇ eklenemiyordu (bulgu 03.10.2026).
  const girisKimligi = input.okulNo.trim();
  if (!ad) return { error: "Ad Soyad gerekli.", sifre: null };
  if (!email) return { error: "E-posta gerekli.", sifre: null };
  const kimlikHatasi = ogrenciGirisKimligiHatasi(girisKimligi, kurumTuru === "dershane" ? "dershane" : "okul");
  if (kimlikHatasi) return { error: kimlikHatasi, sifre: null };
  if (input.telefon && !telefonGecerliMi(input.telefon)) return { error: "Telefon numarası geçersiz.", sifre: null };
  if (!input.classId) return { error: "Sınıf seçin.", sifre: null };
  const { data: hedefSinif } = await admin.from("classes").select("school_id").eq("id", input.classId).maybeSingle();
  if (!hedefSinif || hedefSinif.school_id !== schoolId) return { error: "Bu sınıf kurumunuza ait değil.", sifre: null };
  const hedefBolum = hedefBolumNormalize(input.hedefBolum);

  const sifre = rastgeleSifre();
  // Resmî öğrenci listesi trigger'ı için yetkili yönetici jetonu — yalnızca
  // service-role'ün yazabildiği tabloda karşılığı var (bkz. migration 0096
  // ve src/app/dashboard/actions.ts yoneticiEklemeJetonu).
  const jeton = crypto.randomUUID();
  await admin.from("yonetici_ekleme_jetonlari").insert({ jeton, olusturan_id: user.id });
  const { data: created, error } = await admin.auth.admin.createUser({
    email, password: sifre, email_confirm: true,
    user_metadata: {
      role: "ogrenci", ad, telefon: input.telefon || null, school_id: schoolId, class_id: input.classId,
      okul_no: girisKimligi, ayt_alan: input.aytAlan, hedef_bolum: hedefBolum,
      admin_ekledi: true, // izinli öğrenci listesi kontrolünden muaf (bkz. migration 0026)
      yonetici_jetonu: jeton, // resmî liste kontrolünden muaf (bkz. migration 0096)
    },
  });
  if (error) return { error: manuelEklemeHatasi(error.message), sifre: null };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_ogrenci_ekle", detay: { ogrenci_id: created.user?.id, okul_no: girisKimligi, school_id: schoolId, class_id: input.classId } });
  revalidatePath("/moderator");
  return { error: null, sifre };
}

// ============ Sınıf öğretmeni tanımlama (kullanıcı isteği 03.10.2026) ============
// Admin'in sinifOgretmeniAta (dashboard/actions.ts) akışının kurum-sınırlı
// eşdeğeri. teachers.class_id benzersiz: bir sınıfın tek sınıf öğretmeni
// olur. Service-role ile class_id değiştirmek migration 0137 gerektirir.
export interface ModeratorSinifOzeti {
  id: string; seviye: string; sube: string;
  ogrenciSayisi: number;
  sinifOgretmeniId: string | null;
}
export interface ModeratorOgretmenSecenegi { id: string; ad: string; brans: string; sinifId: string | null }

export async function moderatorSinifOgretmenleriGetir(targetSchoolId?: string): Promise<{
  error: string | null; siniflar: ModeratorSinifOzeti[]; ogretmenler: ModeratorOgretmenSecenegi[];
}> {
  const { admin, schoolId } = await requireModerator(targetSchoolId);
  const [{ data: siniflar, error: sinifHatasi }, { data: ogretmenler, error: ogretmenHatasi }, { data: ogrenciler }] = await Promise.all([
    admin.from("classes").select("id, seviye, sube").eq("school_id", schoolId).order("seviye").order("sube"),
    admin.from("teachers").select("id, brans, class_id, profiles!teachers_id_fkey(ad, aktif)").eq("school_id", schoolId),
    admin.from("students").select("class_id").eq("school_id", schoolId),
  ]);
  if (sinifHatasi || ogretmenHatasi) return { error: (sinifHatasi ?? ogretmenHatasi)!.message, siniflar: [], ogretmenler: [] };
  type OgretmenRow = { id: string; brans: string; class_id: string | null; profiles: { ad: string; aktif: boolean } | null };
  const ogretmenListesi = ((ogretmenler ?? []) as unknown as OgretmenRow[])
    .filter((t) => t.profiles && t.profiles.aktif !== false)
    .map((t) => ({ id: t.id, ad: t.profiles!.ad, brans: t.brans, sinifId: t.class_id }))
    .sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  const ogrenciSayaci = new Map<string, number>();
  for (const o of ogrenciler ?? []) ogrenciSayaci.set(o.class_id as string, (ogrenciSayaci.get(o.class_id as string) ?? 0) + 1);
  return {
    error: null,
    ogretmenler: ogretmenListesi,
    siniflar: (siniflar ?? []).map((c) => ({
      id: c.id, seviye: c.seviye, sube: c.sube,
      ogrenciSayisi: ogrenciSayaci.get(c.id) ?? 0,
      sinifOgretmeniId: ogretmenListesi.find((t) => t.sinifId === c.id)?.id ?? null,
    })),
  };
}

// classId: hedef sınıf; teacherId null → o sınıfın sınıf öğretmenliği boşaltılır.
export async function moderatorSinifOgretmeniAta(classId: string, teacherId: string | null, targetSchoolId?: string): Promise<{ error: string | null }> {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  const { data: sinif } = await admin.from("classes").select("school_id").eq("id", classId).maybeSingle();
  if (!sinif || sinif.school_id !== schoolId) return { error: "Bu sınıf kurumunuza ait değil." };
  if (teacherId) {
    const { data: ogretmen } = await admin.from("teachers").select("school_id").eq("id", teacherId).maybeSingle();
    if (!ogretmen || ogretmen.school_id !== schoolId) return { error: "Bu öğretmen kurumunuzda değil." };
  }

  // Önce sınıfın mevcut sınıf öğretmenini boşalt (benzersizlik kısıtı yüzünden
  // yeni atamadan önce yapılmalı), sonra seçilen öğretmeni ata. Seçilen
  // öğretmen başka bir sınıfın sınıf öğretmeniyse oradan bu sınıfa geçer.
  const { error: bosaltmaHatasi } = await admin.from("teachers").update({ class_id: null }).eq("class_id", classId).eq("school_id", schoolId);
  if (bosaltmaHatasi) return { error: sinifOgretmeniHatasi(bosaltmaHatasi) };
  if (teacherId) {
    const { error } = await admin.from("teachers").update({ class_id: classId }).eq("id", teacherId);
    if (error) return { error: sinifOgretmeniHatasi(error) };
  }
  await admin.from("admin_audit_log").insert({
    actor_id: user.id,
    eylem: teacherId ? "moderator_sinif_ogretmeni_ata" : "moderator_sinif_ogretmenligi_bosalt",
    detay: { school_id: schoolId, class_id: classId, ogretmen_id: teacherId },
  });
  revalidatePath("/moderator");
  return { error: null };
}

function sinifOgretmeniHatasi(error: { code?: string; message?: string }): string {
  if (error.code === "23505") return "Bu sınıfın zaten bir sınıf öğretmeni var.";
  // Migration 0137 henüz uygulanmadıysa koruma tetikleyicisi bu mesajla durdurur.
  if (error.message?.includes("yönetici tarafından")) return "Sınıf öğretmeni ataması için veritabanı güncellemesi (migration 0137) henüz uygulanmamış. SeFu Koç yönetimine bildirin.";
  return error.message ?? "Sınıf öğretmeni kaydedilemedi.";
}

// ============ Kurum ayarları (isim, kurum kodu) ============
export async function moderatorKurumBilgisiGetir(targetSchoolId?: string): Promise<{ error: string | null; ad: string; okulKodu: string }> {
  const { admin, schoolId } = await requireModerator(targetSchoolId);
  const { data, error } = await admin.from("schools").select("ad, okul_kodu").eq("id", schoolId).maybeSingle();
  if (error || !data) return { error: error?.message ?? "Kurum bulunamadı.", ad: "", okulKodu: "" };
  return { error: null, ad: data.ad, okulKodu: data.okul_kodu };
}

export async function moderatorKurumGuncelle(input: { ad: string; okulKodu: string }, targetSchoolId?: string) {
  const { user, admin, schoolId } = await requireModerator(targetSchoolId);
  const ad = input.ad.trim();
  const okulKodu = input.okulKodu.trim();
  if (!ad) return { error: "Kurum adı gerekli." };
  if (!okulKodu) return { error: "Kurum kodu gerekli." };
  const { error } = await admin.from("schools").update({ ad, okul_kodu: okulKodu }).eq("id", schoolId);
  if (error) {
    if (error.code === "23505") return { error: "Bu kurum kodu zaten kullanılıyor." };
    return { error: error.message };
  }
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "moderator_kurum_duzenle", detay: { school_id: schoolId, ad, okul_kodu: okulKodu } });
  revalidatePath("/moderator");
  return { error: null };
}

// ============ Moderatörün KENDİ profili ("Profilim") ============
// targetSchoolId hiçbir zaman kabul edilmiyor — bu action'lar her zaman
// oturumdaki kullanıcının kendi kaydını düzenler, admin-override
// (/moderator?okul=...) görüntülemesinde de moderatörün KENDİ okulu
// yerine hedef okula bakmaya çalışmaz (requireModerator(undefined) çağrılır,
// yani admin'in kendi school_moderators satırı aranır — yoksa zaten
// /dashboard'a düşer, bu sayfa admin-override sırasında hiç gösterilmiyor).
export async function moderatorKendiBilgileriniGetir(): Promise<{ error: string | null; ad: string; email: string; telefon: string }> {
  const { user, admin } = await requireModerator();
  const { data, error } = await admin.from("profiles").select("ad, email, telefon").eq("id", user.id).maybeSingle();
  if (error || !data) return { error: error?.message ?? "Profil bulunamadı.", ad: "", email: "", telefon: "" };
  return { error: null, ad: data.ad, email: data.email ?? "", telefon: data.telefon ?? "" };
}

export async function moderatorKendiBilgileriniGuncelle(input: { ad: string; email: string; telefon: string }): Promise<{ error: string | null }> {
  const { user, admin } = await requireModerator();
  const ad = adNormalize(input.ad);
  const email = input.email.trim().toLowerCase();
  const telefon = input.telefon.trim();
  if (!ad) return { error: "Ad soyad gerekli." };
  if (!email || !email.includes("@")) return { error: "Geçerli bir e-posta girin." };
  if (telefon && !telefonGecerliMi(telefon)) return { error: "Telefon 10-11 rakam olmalı." };

  const { data: mevcut } = await admin.from("profiles").select("email").eq("id", user.id).maybeSingle();

  const { error: authError } = await admin.auth.admin.updateUserById(user.id, { email, email_confirm: true });
  if (authError) return { error: authError.message };
  const { error: profileError } = await admin.from("profiles").update({ ad, email, telefon: telefon || null }).eq("id", user.id);
  if (profileError) {
    if (mevcut?.email) await admin.auth.admin.updateUserById(user.id, { email: mevcut.email, email_confirm: true });
    return { error: profileError.message };
  }
  revalidatePath("/moderator");
  return { error: null };
}
