import "server-only";
export type { KayitliPlan } from "@/lib/oturma-plani";
export { oncekiPlanlar } from "@/lib/oturma-plani";
import type { createAdminClient } from "@/lib/supabase/admin";
import { kimlikParcaliCek } from "@/lib/sayfali-sorgu";
import { netHesapla, sinifSiraKarsilastir } from "@/lib/types";
import { tarihEkle } from "@/lib/tarih";
import {
  ayrilariOku, kriterleriOku, kriterleriSuz, VARSAYILAN_DUZEN, yerlesimiOku,
  type CinsiyetKurali, type KapiTarafi, type KayitliPlan, type KuraOgrencisi, type OturmaAyarlari, type PlanTuru, type SinifDuzeni,
} from "@/lib/oturma-plani";

// Oturma Planı sunucu verisi (migration 0195). Tablolarda RLS politikası yok;
// yetki burada çözülür, okuma/yazma servis anahtarıyla yapılır.
//
//   * Sınıf öğretmeni (teachers.class_id): yalnız kendi sınıfı, düzenler.
//   * Müdür: okulunun bütün sınıfları, yalnız görür.
//   * Rehberlik servisi: sorumlu olduğu düzeylerin sınıfları, yalnız görür.
//     Rehber aynı zamanda sınıf öğretmeniyse kendi sınıfını düzenler.

type Admin = ReturnType<typeof createAdminClient>;

export interface OturmaSinifi {
  id: string;
  ad: string;
  seviye: string;
}

export interface OturmaErisimi {
  schoolId: string;
  // Düzenleyebildiği sınıf (sınıf öğretmeni); yoksa null.
  kendiSinifi: string | null;
  // Görebildiği sınıflar (sıralı); kendi sınıfı da içinde.
  siniflar: OturmaSinifi[];
}

export async function oturmaErisimi(admin: Admin, userId: string): Promise<OturmaErisimi | null> {
  const [{ data: profil }, { data: ogretmen }, { data: rehber }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", userId).maybeSingle(),
    admin.from("teachers").select("school_id, class_id").eq("id", userId).maybeSingle(),
    admin.from("rehberlik_servisi").select("school_id, sinif_duzeyleri").eq("profile_id", userId).maybeSingle(),
  ]);
  const role = profil?.role as string | undefined;
  if (!ogretmen?.school_id || (role !== "ogretmen" && role !== "mudur")) return null;
  const schoolId = ogretmen.school_id as string;

  const { data: sinifSatirlari } = await admin.from("classes").select("id, seviye, sube").eq("school_id", schoolId);
  const tumSiniflar = ((sinifSatirlari ?? []) as { id: string; seviye: string; sube: string }[])
    .sort(sinifSiraKarsilastir)
    .map((s) => ({ id: s.id, ad: `${s.seviye}-${s.sube}`, seviye: s.seviye }));

  const kendiSinifi = role === "ogretmen" && ogretmen.class_id && tumSiniflar.some((s) => s.id === ogretmen.class_id)
    ? (ogretmen.class_id as string)
    : null;

  let siniflar: OturmaSinifi[];
  if (role === "mudur") {
    siniflar = tumSiniflar;
  } else if (rehber && rehber.school_id === schoolId) {
    const duzeyler = (rehber.sinif_duzeyleri as string[] | null) ?? [];
    siniflar = tumSiniflar.filter((s) => s.id === kendiSinifi || duzeyler.length === 0 || duzeyler.includes(s.seviye));
  } else {
    siniflar = tumSiniflar.filter((s) => s.id === kendiSinifi);
  }
  if (siniflar.length === 0) return null;
  return { schoolId, kendiSinifi, siniflar };
}

export interface OturmaOgrencisi extends KuraOgrencisi {
  okulNo: string;
}

export interface SinifOturmaVerisi {
  ogrenciler: OturmaOgrencisi[];
  ayarlar: OturmaAyarlari;
  kapiTarafi: KapiTarafi;
  gecerliTur: PlanTuru;
  // Bütün türler, her türde en yeni dönem önce.
  planlar: KayitliPlan[];
}


// Başarı dengesi: son 180 günün en fazla 5 TYT denemesinin net ortalaması.
// Hesabı olmayan ya da TYT girmemiş öğrencinin başarısı bilinmez (null);
// kura onu dengeye katmaz.
const BASARI_GUN = 180;
const BASARI_DENEME = 5;

async function basarilariGetir(admin: Admin, studentIdler: string[], bugun: string): Promise<Map<string, number>> {
  if (studentIdler.length === 0) return new Map();
  type Satir = { id: string; student_id: string; tarih: string; deneme_ders_sonuclari: { dogru: number; yanlis: number }[] };
  let satirlar: Satir[] = [];
  try {
    satirlar = await kimlikParcaliCek<Satir>(studentIdler, (p, bas, son) => admin.from("denemeler")
      .select("id, student_id, tarih, deneme_ders_sonuclari(dogru, yanlis)")
      .in("student_id", p).eq("tur", "TYT").gte("tarih", tarihEkle(bugun, -BASARI_GUN))
      .order("id").range(bas, son));
  } catch (e) {
    console.error("oturma planı: deneme netleri okunamadı", e);
    return new Map();
  }
  const ogrenciNetleri = new Map<string, { tarih: string; net: number }[]>();
  for (const d of satirlar) {
    const net = (d.deneme_ders_sonuclari ?? []).reduce((t, s) => t + netHesapla(s.dogru ?? 0, s.yanlis ?? 0), 0);
    ogrenciNetleri.set(d.student_id, [...(ogrenciNetleri.get(d.student_id) ?? []), { tarih: d.tarih, net }]);
  }
  const sonuc = new Map<string, number>();
  for (const [id, netler] of ogrenciNetleri) {
    const son = netler.sort((a, b) => b.tarih.localeCompare(a.tarih)).slice(0, BASARI_DENEME);
    sonuc.set(id, Math.round((son.reduce((t, x) => t + x.net, 0) / son.length) * 100) / 100);
  }
  return sonuc;
}

export function duzenOku(satir: Record<string, unknown> | null): SinifDuzeni {
  if (!satir) return { ...VARSAYILAN_DUZEN, kapali: [] };
  const kapali = Array.isArray(satir.kapali_yerler) ? (satir.kapali_yerler as unknown[]).filter((x): x is string => typeof x === "string") : [];
  return {
    sutun: Number(satir.sutun_sayisi) || VARSAYILAN_DUZEN.sutun,
    sira: Number(satir.sira_sayisi) || VARSAYILAN_DUZEN.sira,
    kisi: Number(satir.kisi_sayisi) || VARSAYILAN_DUZEN.kisi,
    kapali,
  };
}

// Sınıfın listesi: hesabı olsun olmasın bütün öğrenciler (yazılı dışı test
// hesapları hariç), okul numarasına göre.
export async function sinifListesiGetir(admin: Admin, classId: string): Promise<{ id: string; ad: string; okulNo: string; studentId: string | null }[]> {
  const { data } = await admin.from("okul_ogrenci_listesi").select("id, ad_soyad, okul_no, student_id")
    .eq("class_id", classId).eq("yazili_disinda", false);
  return ((data ?? []) as { id: string; ad_soyad: string | null; okul_no: string | null; student_id: string | null }[])
    .map((o) => ({ id: o.id, ad: o.ad_soyad?.trim() || "İsimsiz öğrenci", okulNo: (o.okul_no ?? "").trim(), studentId: o.student_id }))
    .sort((a, b) => (Number(a.okulNo) || Infinity) - (Number(b.okulNo) || Infinity) || a.ad.localeCompare(b.ad, "tr"));
}

export async function sinifOturmaVerisiGetir(admin: Admin, classId: string, bugun: string): Promise<SinifOturmaVerisi> {
  const [liste, { data: duzenSatiri }, { data: planlar }] = await Promise.all([
    sinifListesiGetir(admin, classId),
    admin.from("oturma_duzenleri").select("*").eq("class_id", classId).maybeSingle(),
    admin.from("oturma_planlari").select("tur, donem, yerlesim, updated_at, bildirildi_at, olusturan").eq("class_id", classId)
      .order("donem", { ascending: false, nullsFirst: true }).limit(120),
  ]);

  const hesapIdleri = liste.map((o) => o.studentId).filter((x): x is string => !!x);
  const [{ data: hesaplar }, basarilar] = await Promise.all([
    hesapIdleri.length > 0
      ? admin.from("students").select("id, cinsiyet").in("id", hesapIdleri)
      : Promise.resolve({ data: [] as { id: string; cinsiyet: string | null }[] }),
    basarilariGetir(admin, hesapIdleri, bugun),
  ]);
  const cinsiyetler = new Map(((hesaplar ?? []) as { id: string; cinsiyet: string | null }[]).map((h) => [h.id, h.cinsiyet]));

  const ogrenciler: OturmaOgrencisi[] = liste.map((o) => {
    const c = o.studentId ? cinsiyetler.get(o.studentId) : null;
    return {
      id: o.id, ad: o.ad, okulNo: o.okulNo,
      cinsiyet: c === "kiz" || c === "erkek" ? c : null,
      basari: o.studentId ? basarilar.get(o.studentId) ?? null : null,
    };
  });

  const satir = duzenSatiri as Record<string, unknown> | null;
  const duzen = duzenOku(satir);
  const idler = new Set(ogrenciler.map((o) => o.id));
  const ayarlar: OturmaAyarlari = {
    duzen,
    cinsiyetKurali: (["farketmez", "karisik", "ayni"].includes(String(satir?.cinsiyet_kurali)) ? satir!.cinsiyet_kurali : "farketmez") as CinsiyetKurali,
    basariDengesi: satir?.basari_dengesi === true,
    kriterler: kriterleriSuz(kriterleriOku(satir?.ogrenci_kriterleri), duzen, idler),
    ayrilar: ayrilariOku(satir?.ayri_ciftler).filter(([a, b]) => idler.has(a) && idler.has(b)),
  };

  type PlanSatiri = { tur: string; donem: string | null; yerlesim: unknown; updated_at: string; bildirildi_at: string | null; olusturan: string | null };
  const planSatirlari = (planlar ?? []) as PlanSatiri[];
  // Listeden çıkan öğrenci eski planda görünmesin.
  const temizle = (p: PlanSatiri): KayitliPlan => ({
    tur: p.tur as PlanTuru,
    donem: p.donem,
    yerlesim: Object.fromEntries(Object.entries(yerlesimiOku(p.yerlesim)).filter(([, id]) => idler.has(id))),
    guncelleme: p.updated_at,
    bildirildi: p.bildirildi_at,
    otomatik: p.olusturan === null,
  });
  return {
    ogrenciler,
    ayarlar,
    kapiTarafi: satir?.kapi_tarafi === "sag" ? "sag" : "sol",
    gecerliTur: satir?.gecerli_tur === "sabit" || satir?.gecerli_tur === "aylik" ? satir.gecerli_tur : "haftalik",
    planlar: planSatirlari.filter((p) => p.tur === "sabit" || p.tur === "aylik" || p.tur === "haftalik").map(temizle),
  };
}

// Çıktının imza bloğu (kullanıcı isteği 16.12.2026): solda sınıf rehber
// öğretmeni, sağda tarih ve okul müdürü. Müdür, okulun kadrosunda rolü
// "mudur" olan profil (yazılı raporuyla aynı yol, bkz. yazili-rapor.ts).
export interface OturmaImzalari {
  okulAdi: string | null;
  ogretmen: string | null;
  mudur: string | null;
}

export async function oturmaImzalariGetir(admin: Admin, classId: string, schoolId: string): Promise<OturmaImzalari> {
  const [{ data: okul }, { data: kadro }] = await Promise.all([
    admin.from("schools").select("ad").eq("id", schoolId).maybeSingle(),
    admin.from("teachers").select("id, class_id, brans").eq("school_id", schoolId),
  ]);
  const satirlar = (kadro ?? []) as { id: string; class_id: string | null; brans: string | null }[];
  const ids = satirlar.map((t) => t.id);
  const { data: profiller } = ids.length > 0
    ? await admin.from("profiles").select("id, ad, role").in("id", ids)
    : { data: [] as { id: string; ad: string; role: string }[] };
  const profil = new Map(((profiller ?? []) as { id: string; ad: string | null; role: string | null }[]).map((p) => [p.id, p]));
  const ogretmenId = satirlar.find((t) => t.class_id === classId && profil.get(t.id)?.role === "ogretmen")?.id;
  const mudur = [...profil.values()].find((p) => p.role === "mudur")
    ?? profil.get(satirlar.find((t) => t.brans === "Müdür")?.id ?? "");
  return {
    okulAdi: (okul?.ad as string | undefined)?.trim() || null,
    ogretmen: (ogretmenId && profil.get(ogretmenId)?.ad?.trim()) || null,
    mudur: mudur?.ad?.trim() || null,
  };
}
