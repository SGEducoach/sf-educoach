// Deneme karşılaştırması (kullanıcı isteği 10.12.2026, rehberlik servisi):
// öğrencinin her denemesi üç ölçütle — kendine göre (önceki denemesine göre
// fark), sınıfına göre ve okuluna göre (aynı sınıf düzeyindeki öğrenciler)
// ortalama ve sıra. "Öğrenci kendi içinde yükselmiş ama o denemeye göre
// sıralamada gerilemiş" durumu böyle görünür.
//
// Aynı deneme = aynı yayınevi (sadeleştirilmiş) + tarih + tür (analiz-kohort
// ile aynı anahtar). Ders sonucu olmayan (boş) deneme kayıtları sayılmaz;
// yoksa 0 net ortalamayı ve sırayı bozar.
//
// Gösterim: yalnız öğretmen/rehber/müdür/admin görünümü (kohort kararı
// 25.08.2026 ile aynı) — öğrencinin/velinin kendi görünümünden çağrılmaz.
// Rehber görünümünde istemci service-role olabildiği için okul ve sınıf
// düzeyi sorguda AÇIKÇA süzülür.
import type { createClient } from "@/lib/supabase/server";
import { dokuzOnSinifMi, netHesapla, type AytAlan } from "@/lib/types";
import { denemeDersAdi, dersGrubu } from "@/lib/deneme-ders-ozeti";
import { yayineviAnahtari } from "@/lib/sinif-analizi";
import { kohortTurleri } from "@/lib/analiz-kohort";
import { kimlikParcaliCek } from "@/lib/sayfali-sorgu";
import type { GrafikTuru } from "@/lib/analiz-motoru";

export interface DenemeKonumu {
  ortalama: number;
  /** 1 = en yüksek net; eşit netler aynı sırayı paylaşır. */
  sira: number;
  /** Bu denemeye giren kişi sayısı (öğrencinin kendisi dahil). */
  kisi: number;
}

export interface KarsilastirmaNoktasi {
  anahtar: string;
  tarih: string;
  yayinevi: string | null;
  net: number;
  /** Aynı türdeki bir önceki denemesine göre net farkı; ilk denemede null. */
  oncekiFark: number | null;
  /** Sınıfından en az bir kişi daha girmediyse null. */
  sinif: DenemeKonumu | null;
  okul: DenemeKonumu | null;
}

export interface DenemeKarsilastirmasi {
  /** Okul karşılaştırmasının kapsamı, örn. "12". */
  seviye: string;
  turler: Partial<Record<GrafikTuru, KarsilastirmaNoktasi[]>>;
  /**
   * Branş denemelerinin yalnız alan dersleriyle ve yalnız aynı alandaki
   * öğrenciler arasında karşılaştırması. Öğrencinin alanı yoksa null.
   * 9 ve 10. sınıfta her zaman null: bütün derslerden sorumlular (kullanıcı
   * kararı 25.12.2026), sıraları yalnız tüm derslere göre verilir.
   */
  bransAlan: { alan: AytAlan; noktalar: KarsilastirmaNoktasi[] } | null;
}

/**
 * Branş denemesinde alan dersleri (kullanıcı isteği 25.12.2026): yalnız
 * alanından çözen öğrenci, boş bıraktığı dersler yüzünden sırada geri
 * kalmasın. Sosyal ayrılmaz, çünkü bazı yayınlar tek "Sosyal" neti verir;
 * aynı denemede ayrı ve birleşik kayıtlar böylece aynı ölçüyle kıyaslanır.
 */
export function bransAlanDersiMi(alan: AytAlan, ders: string): boolean {
  const ad = denemeDersAdi(ders);
  const grup = dersGrubu(ad);
  if (ad === "Matematik") return alan !== "SOZ";
  if (ad === "Türkçe") return alan !== "SAY";
  return alan === "SAY" ? grup === "Fen" : grup === "Sosyal";
}

/** Alan derslerinin toplam neti; denemede alan dersi hiç yoksa null (0 sayılmaz). */
export function bransAlanNeti(alan: AytAlan, dersler: { ders: string; dogru: number; yanlis: number }[]): number | null {
  const alanDersleri = dersler.filter((x) => bransAlanDersiMi(alan, x.ders));
  return alanDersleri.length === 0 ? null : yuvarla(alanDersleri.reduce((t, x) => t + netHesapla(x.dogru, x.yanlis), 0));
}

export interface KarsilastirmaKaydi {
  student_id: string;
  class_id: string | null;
  tarih: string;
  tur: string;
  yayinevi: string | null;
  net: number;
  alan?: AytAlan | null;
  /** Yalnız Branş: öğrencinin kendi alan derslerinin neti. */
  alanNet?: number | null;
}

const yuvarla = (n: number) => Math.round(n * 100) / 100;

function konum(kendi: number, netler: number[]): DenemeKonumu | null {
  if (netler.length < 2) return null;
  return {
    ortalama: yuvarla(netler.reduce((t, n) => t + n, 0) / netler.length),
    sira: 1 + netler.filter((n) => n > kendi).length,
    kisi: netler.length,
  };
}

export function denemeKarsilastirmasiOlustur(
  ogrenciId: string,
  sinifId: string,
  seviye: string,
  turler: readonly GrafikTuru[],
  kayitlar: KarsilastirmaKaydi[],
  alan: AytAlan | null = null,
): DenemeKarsilastirmasi {
  const alanKayitlari = alan === null || dokuzOnSinifMi(seviye) ? [] : kayitlar.flatMap((k) =>
    k.tur === "BRANS" && k.alan === alan && typeof k.alanNet === "number" ? [{ ...k, net: k.alanNet }] : []);
  const alanNoktalari = noktalariOlustur(ogrenciId, sinifId, ["BRANS"], alanKayitlari).BRANS ?? [];
  return {
    seviye,
    turler: noktalariOlustur(ogrenciId, sinifId, turler, kayitlar),
    bransAlan: alan !== null && turler.includes("BRANS") && alanNoktalari.length > 0 ? { alan, noktalar: alanNoktalari } : null,
  };
}

function noktalariOlustur(
  ogrenciId: string,
  sinifId: string,
  turler: readonly GrafikTuru[],
  kayitlar: KarsilastirmaKaydi[],
): DenemeKarsilastirmasi["turler"] {
  // anahtar → öğrenci → { net, sınıf }  (aynı öğrencinin çift kaydında sonuncusu)
  const denemeler = new Map<string, Map<string, { net: number; classId: string | null }>>();
  const kendi = new Map<string, KarsilastirmaKaydi>();
  for (const k of kayitlar) {
    const anahtar = `${yayineviAnahtari(k.yayinevi)}|${k.tarih}|${k.tur}`;
    if (!denemeler.has(anahtar)) denemeler.set(anahtar, new Map());
    denemeler.get(anahtar)!.set(k.student_id, { net: k.net, classId: k.class_id });
    if (k.student_id === ogrenciId) kendi.set(anahtar, k);
  }

  const sonuc: DenemeKarsilastirmasi["turler"] = {};
  for (const tur of turler) {
    const liste = [...kendi.entries()]
      .filter(([, k]) => k.tur === tur)
      .sort(([a, x], [b, y]) => x.tarih.localeCompare(y.tarih) || a.localeCompare(b));
    if (liste.length === 0) continue;
    let onceki: number | null = null;
    sonuc[tur] = liste.map(([anahtar, k]) => {
      const katilanlar = [...denemeler.get(anahtar)!.values()];
      const nokta: KarsilastirmaNoktasi = {
        anahtar, tarih: k.tarih, yayinevi: k.yayinevi, net: k.net,
        oncekiFark: onceki === null ? null : yuvarla(k.net - onceki),
        sinif: konum(k.net, katilanlar.filter((x) => x.classId === sinifId).map((x) => x.net)),
        okul: konum(k.net, katilanlar.map((x) => x.net)),
      };
      onceki = k.net;
      return nokta;
    });
  }
  return sonuc;
}

export async function denemeKarsilastirmasiGetir(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
): Promise<DenemeKarsilastirmasi | null> {
  const { data: ogrenciRow } = await supabase.from("students").select("school_id, class_id, ayt_alan, classes(seviye)").eq("id", studentId).maybeSingle();
  const ogrenci = ogrenciRow as unknown as { school_id: string | null; class_id: string | null; ayt_alan: AytAlan | null; classes: { seviye: string } | null } | null;
  const seviye = ogrenci?.classes?.seviye;
  if (!ogrenci?.school_id || !ogrenci.class_id || !seviye) return null;
  const turler = kohortTurleri(seviye);

  // Öğrencinin kendi deneme tarihleri: okul sorgusunu yalnız o günlere daraltır.
  const { data: kendiDenemeleri } = await supabase.from("denemeler").select("tarih").eq("student_id", studentId).in("tur", [...turler]);
  const tarihler = [...new Set(((kendiDenemeleri ?? []) as { tarih: string }[]).map((d) => d.tarih))];
  if (tarihler.length === 0) return null;

  const { data: okulOgrencileri } = await supabase.from("students")
    .select("id, class_id, ayt_alan, classes!inner(seviye)")
    .eq("school_id", ogrenci.school_id).eq("classes.seviye", seviye);
  const okulListesi = (okulOgrencileri ?? []) as { id: string; class_id: string | null; ayt_alan: AytAlan | null }[];
  const sinifMap = new Map(okulListesi.map((s) => [s.id, s.class_id]));
  sinifMap.set(studentId, ogrenci.class_id);
  const alanMap = new Map(okulListesi.map((s) => [s.id, s.ayt_alan]));
  alanMap.set(studentId, ogrenci.ayt_alan);

  type Satir = { student_id: string; tarih: string; tur: string; yayinevi: string | null; deneme_ders_sonuclari: { ders: string; dogru: number; yanlis: number }[] };
  const satirlar = await kimlikParcaliCek<Satir>([...sinifMap.keys()], (parca, bas, son) => supabase.from("denemeler")
    .select("student_id, tarih, tur, yayinevi, deneme_ders_sonuclari(ders, dogru, yanlis)")
    .in("student_id", parca).in("tur", [...turler]).in("tarih", tarihler)
    .order("id").range(bas, son));

  const kayitlar: KarsilastirmaKaydi[] = satirlar
    .filter((s) => s.deneme_ders_sonuclari.length > 0)
    .map((s) => {
      const alan = alanMap.get(s.student_id) ?? null;
      return {
        student_id: s.student_id, class_id: sinifMap.get(s.student_id) ?? null, tarih: s.tarih, tur: s.tur, yayinevi: s.yayinevi,
        net: yuvarla(s.deneme_ders_sonuclari.reduce((t, d) => t + netHesapla(d.dogru, d.yanlis), 0)),
        alan, alanNet: s.tur === "BRANS" && alan ? bransAlanNeti(alan, s.deneme_ders_sonuclari) : null,
      };
    });
  return denemeKarsilastirmasiOlustur(studentId, ogrenci.class_id, seviye, turler, kayitlar, ogrenci.ayt_alan);
}
