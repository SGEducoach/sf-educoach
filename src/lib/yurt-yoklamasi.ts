// Yurt dijital yoklaması (kullanıcı isteği 31.12.2026, migration 0199).
// Kız ve erkek yurdundan gelen yoklamalar günün tek sayfasında toplanır.
// Saf, test edilebilir kurallar burada; veritabanı yurt-yoklamasi-verisi.ts.
import { tarihEkle } from "@/lib/tarih";
import { yurtOdaSirala, type OgrenciCinsiyeti, type YurtOgrencisi } from "@/lib/yurt-listesi";

export type YoklamaOturumu = "aksam1" | "aksam2" | "etut1" | "etut2" | "etut3";
export type YoklamaDurumu = "var" | "yok" | "izinli";

export const GRUPLAR: OgrenciCinsiyeti[] = ["kiz", "erkek"];
export const OTURUM_BILGISI: Record<YoklamaOturumu, { ad: string; kisa: string }> = {
  aksam1: { ad: "1. Akşam Yoklaması", kisa: "A1" },
  aksam2: { ad: "2. Akşam Yoklaması", kisa: "A2" },
  etut1: { ad: "1. Etüt", kisa: "E1" },
  etut2: { ad: "2. Etüt", kisa: "E2" },
  etut3: { ad: "3. Etüt", kisa: "E3" },
};
export const DURUM_BILGISI: Record<YoklamaDurumu, { ad: string; isaret: string }> = {
  var: { ad: "Var", isaret: "✓" },
  yok: { ad: "Yok", isaret: "Y" },
  izinli: { ad: "İzinli", isaret: "İ" },
};
export const NOT_SINIRI = 60;

export const tarihGecerliMi = (t: unknown): t is string =>
  typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T12:00:00Z`)) && tarihEkle(t, 0) === t;

/** Her gün 2 akşam yoklaması; etüt 3, cumartesi 2, cuma yok. */
export function gununOturumlari(tarih: string): YoklamaOturumu[] {
  const gun = new Date(`${tarih}T12:00:00Z`).getUTCDay();
  const etutler: YoklamaOturumu[] = gun === 5 ? [] : gun === 6 ? ["etut1", "etut2"] : ["etut1", "etut2", "etut3"];
  return ["aksam1", "aksam2", ...etutler];
}

/** Yurt günü sabah 06:00'da değişir: gece yarısından sonra alınan yoklama önceki güne yazılır. */
export function yurtGunu(simdi: Date = new Date()): string {
  return new Date(simdi.getTime() + (3 - 6) * 3600e3).toISOString().slice(0, 10);
}

export interface YoklamaKaydi {
  anahtar: string; ad: string; okulNo: string; sinif: string; oda: string; durum: YoklamaDurumu; not: string;
}
export interface YoklamaDegisikligi { an: string; kim: string; ad: string; eski: YoklamaDurumu | null; yeni: YoklamaDurumu }
export interface AlinanYoklama {
  grup: OgrenciCinsiyeti; oturum: YoklamaOturumu; kayitlar: YoklamaKaydi[];
  alanId: string | null; alanAdi: string; alindiAt: string;
  duzeltenAdi: string | null; degisiklikler: YoklamaDegisikligi[]; surum: number;
}
export type YoklamaOgrencisi = Omit<YoklamaKaydi, "durum" | "not">;
export interface YurtGunu {
  tarih: string;
  yoklamalar: AlinanYoklama[];
  /** Bugünkü yurt listesi, oda sırasıyla. */
  ogrenciler: Record<OgrenciCinsiyeti, YoklamaOgrencisi[]>;
  arsiv: { adi: string; an: string } | null;
}

export function yoklamaListesi(ogrenciler: YurtOgrencisi[], grup: OgrenciCinsiyeti): YoklamaOgrencisi[] {
  return ogrenciler.filter((o) => o.cinsiyet === grup).sort(yurtOdaSirala)
    .map((o) => ({ anahtar: o.anahtar, ad: o.ad, okulNo: o.okulNo ?? "", sinif: o.sinif ?? "", oda: o.oda ?? "" }));
}

export interface IsaretGirdisi { anahtar: string; durum: string; not?: string }

/**
 * Gelen işaretleri sunucudaki listeyle birleştirir: ad, oda, sınıf istemciden
 * alınmaz. İşaretlenmemiş öğrenci kalırsa yoklama kabul edilmez (kimse
 * sessizce "var" sayılmaz). Eski kayıtta olup bugün listede olmayan öğrenci
 * düzeltmede korunur.
 */
export function kayitlariKur(liste: YoklamaOgrencisi[], eski: YoklamaKaydi[], isaretler: IsaretGirdisi[]): { error: string } | { error: null; kayitlar: YoklamaKaydi[] } {
  if (!Array.isArray(isaretler) || isaretler.length > 600) return { error: "Yoklama geçersiz." };
  const isaret = new Map(isaretler.map((i) => [i?.anahtar, i]));
  const listede = new Set(liste.map((o) => o.anahtar));
  const hepsi: YoklamaOgrencisi[] = [...liste, ...eski.filter((k) => !listede.has(k.anahtar))];
  if (hepsi.length === 0) return { error: "Bu grupta yurt öğrencisi yok." };
  const kayitlar: YoklamaKaydi[] = [];
  let eksik = 0;
  for (const o of hepsi) {
    const i = isaret.get(o.anahtar);
    if (!i) { eksik++; continue; }
    if (!(i.durum in DURUM_BILGISI)) return { error: "Yoklama geçersiz." };
    kayitlar.push({
      anahtar: o.anahtar, ad: o.ad, okulNo: o.okulNo, sinif: o.sinif, oda: o.oda,
      durum: i.durum as YoklamaDurumu, not: i.durum === "var" ? "" : String(i.not ?? "").trim().slice(0, NOT_SINIRI),
    });
  }
  return eksik > 0 ? { error: `${eksik} öğrenci işaretlenmedi.` } : { error: null, kayitlar };
}

/** Durumu değişen öğrenciler (not değişikliği iz bırakmaz). */
export function degisiklikleriBul(eski: YoklamaKaydi[], yeni: YoklamaKaydi[], kim: string, an: string): YoklamaDegisikligi[] {
  const once = new Map(eski.map((k) => [k.anahtar, k.durum]));
  return yeni.filter((k) => once.get(k.anahtar) !== k.durum)
    .map((k) => ({ an, kim, ad: k.ad, eski: once.get(k.anahtar) ?? null, yeni: k.durum }));
}

export function yoklamaOzeti(kayitlar: Pick<YoklamaKaydi, "durum">[]): Record<YoklamaDurumu, number> {
  const s: Record<YoklamaDurumu, number> = { var: 0, yok: 0, izinli: 0 };
  for (const k of kayitlar) s[k.durum]++;
  return s;
}

export interface TabloSatiri extends YoklamaOgrencisi { hucreler: Partial<Record<YoklamaOturumu, { durum: YoklamaDurumu; not: string }>> }

/**
 * Günün tek sayfası için bir grubun satırları. O gün yoklama alındıysa
 * satırlar alınan kayıtlardan kurulur; bugünkü liste yalnız hiç kayıt
 * yokken kullanılır (eski gün, sonradan yurda giren öğrenciyle değişmez).
 */
export function grupTablosu(gun: YurtGunu, grup: OgrenciCinsiyeti): TabloSatiri[] {
  const satirlar = new Map<string, TabloSatiri>();
  const alinan = gun.yoklamalar.filter((y) => y.grup === grup);
  for (const y of alinan) {
    for (const k of y.kayitlar) {
      const { durum, not, ...ogrenci } = k;
      const satir = satirlar.get(k.anahtar) ?? { ...ogrenci, hucreler: {} };
      satir.hucreler[y.oturum] = { durum, not };
      satirlar.set(k.anahtar, satir);
    }
  }
  if (alinan.length === 0) return gun.ogrenciler[grup].map((o) => ({ ...o, hucreler: {} }));
  // Oda içi sıra bugünkü listeden; listede olmayan odasının sonunda ada göre.
  const sira = new Map(gun.ogrenciler[grup].map((o, i) => [o.anahtar, i + 1]));
  return [...satirlar.values()].sort((a, b) => yurtOdaSirala(
    { oda: a.oda || null, sira: sira.get(a.anahtar) ?? null, ad: a.ad }, { oda: b.oda || null, sira: sira.get(b.anahtar) ?? null, ad: b.ad }));
}

/** O gün henüz gelmeyen yoklamalar. Öğrencisi olmayan gruptan yoklama beklenmez. */
export function eksikYoklamalar(gun: YurtGunu): { grup: OgrenciCinsiyeti; oturum: YoklamaOturumu }[] {
  return GRUPLAR.filter((g) => gun.ogrenciler[g].length > 0).flatMap((grup) => gununOturumlari(gun.tarih)
    .filter((oturum) => !gun.yoklamalar.some((y) => y.grup === grup && y.oturum === oturum)).map((oturum) => ({ grup, oturum })));
}

/** Yeni yoklamada ön işaret: aynı gün daha önce izinli yazılan öğrenci izinli gelir. */
export function izinliOnIsaretleri(gun: YurtGunu, grup: OgrenciCinsiyeti): Record<string, { durum: YoklamaDurumu; not: string }> {
  const sonuc: Record<string, { durum: YoklamaDurumu; not: string }> = {};
  for (const y of gun.yoklamalar) if (y.grup === grup) for (const k of y.kayitlar) if (k.durum === "izinli") sonuc[k.anahtar] = { durum: "izinli", not: k.not };
  return sonuc;
}
