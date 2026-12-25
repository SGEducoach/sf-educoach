// Analiz paneli yan grafiği: deneme türü başına ders bazlı ortalama net
// (kullanıcı bulgusu 10.12.2026). Grafik eskiden yalnız soru çözümünden
// besleniyordu; denemesi olan 401 öğrencinin 324'ünün hiç soru çözümü
// kaydı olmadığından çoğu öğrencide boş kalıyordu. Aynı ders adı TYT, AYT
// ve Branş'ta farklı soru sayısıyla geçtiği için türler ayrı tutulur.
import { netHesapla } from "@/lib/types";
import type { GrafikTuru } from "@/lib/analiz-motoru";

export interface DenemeDersGirdisi {
  tarih: string;
  tur: string;
  dersler: { ders: string; dogru: number; yanlis: number }[];
}

export interface DenemeDersOzeti {
  ortalama: { ders: string; net: number }[];
  /** Ders → tarihe göre sıralı deneme netleri (ders seçilince çizilen trend). */
  gunluk: Record<string, { tarih: string; net: number }[]>;
  /** Fen ve Sosyal toplam netlerinin deneme ortalaması (kullanıcı isteği 25.12.2026). */
  gruplar: DersGrubuOzeti[];
}

export type DersGrubu = "Fen" | "Sosyal";
export interface DersGrubuOzeti {
  ad: DersGrubu;
  net: number;
  denemeSayisi: number;
  /** Fen/Sosyal'i derslere ayırmadan tek net veren deneme sayısı. */
  birlesikDeneme: number;
}

const GRUP_DERSLERI: Record<DersGrubu, string[]> = {
  Fen: ["Fizik", "Kimya", "Biyoloji"],
  Sosyal: ["Tarih", "Coğrafya", "Felsefe", "Din Kültürü"],
};
const DERS_GRUPLARI = Object.keys(GRUP_DERSLERI) as DersGrubu[];

/** AYT bölüm adları: "Tarih-1" → "Tarih", "Felsefe Grubu" → "Felsefe". */
const anaDers = (ad: string) => ad.replace(/-\d+$/, "").replace(/ Grubu$/, "");

/** Dersin (ya da "Fen"/"Sosyal" birleşik netinin) grubu; Türkçe, Matematik, Edebiyat → null. */
export function dersGrubu(ders: string): DersGrubu | null {
  const ad = anaDers(ders);
  return DERS_GRUPLARI.find((g) => ad === g || GRUP_DERSLERI[g].includes(ad)) ?? null;
}

/**
 * Ortalama net grafiğinin çubukları ve üstlerindeki toplam çizgileri. Grubun
 * en az iki dersi varsa çizgi çizilir; o zaman birleşik "Fen"/"Sosyal" çubuğu
 * gösterilmez (o denemelerin neti zaten çizginin toplamında).
 */
export function dersGrafigiHazirla(ozet: Pick<DenemeDersOzeti, "ortalama" | "gruplar">): {
  cubuklar: { ders: string; net: number }[];
  cizgiler: (DersGrubuOzeti & { ilk: string; son: string; enYuksek: number })[];
} {
  const cizgiler = ozet.gruplar.flatMap((g) => {
    const dersler = ozet.ortalama.filter((o) => dersGrubu(o.ders) === g.ad && o.ders !== g.ad);
    if (dersler.length < 2) return [];
    return [{ ...g, ilk: dersler[0].ders, son: dersler[dersler.length - 1].ders, enYuksek: Math.max(0, ...dersler.map((x) => x.net)) }];
  });
  return { cubuklar: ozet.ortalama.filter((o) => !cizgiler.some((c) => c.ad === o.ders)), cizgiler };
}

const DERS_SIRASI = ["Türkçe", "Edebiyat", "Matematik", "Fen", "Fizik", "Kimya", "Biyoloji", "Sosyal", "Tarih", "Coğrafya", "Felsefe", "Din Kültürü"];

/** "TYT Matematik" gibi birleşik adlar türün içinde zaten TYT'dir: önek atılır. */
export function denemeDersAdi(ders: string): string {
  return ders.replace(/^(TYT|AYT)\s+/i, "").trim();
}

const yuvarla = (n: number) => Math.round(n * 100) / 100;

export function denemeDersOzetiOlustur(denemeler: DenemeDersGirdisi[], turler: GrafikTuru[]): Partial<Record<GrafikTuru, DenemeDersOzeti>> {
  const sonuc: Partial<Record<GrafikTuru, DenemeDersOzeti>> = {};
  for (const tur of turler) {
    const gunluk: Record<string, { tarih: string; net: number }[]> = {};
    const grupNetleri: Record<DersGrubu, number[]> = { Fen: [], Sosyal: [] };
    const birlesik: Record<DersGrubu, number> = { Fen: 0, Sosyal: 0 };
    for (const d of denemeler) {
      if (d.tur !== tur) continue;
      // Aynı denemede aynı ad iki kez geçerse (ör. "Matematik" + "TYT Matematik") tek net sayılır.
      const buDeneme = new Map<string, number>();
      for (const s of d.dersler) {
        const ad = denemeDersAdi(s.ders);
        if (!ad) continue;
        buDeneme.set(ad, (buDeneme.get(ad) ?? 0) + netHesapla(s.dogru, s.yanlis));
      }
      for (const [ad, net] of buDeneme) (gunluk[ad] ??= []).push({ tarih: d.tarih, net: yuvarla(net) });
      // Toplam deneme deneme alınır: ders ortalamalarını toplamak, Fen'i tek
      // net veren denemelerle ders ders verenler karışınca yanlış sonuç verirdi.
      for (const grup of DERS_GRUPLARI) {
        const dersler = [...buDeneme].filter(([ad]) => ad !== grup && dersGrubu(ad) === grup);
        if (dersler.length > 0) grupNetleri[grup].push(dersler.reduce((t, [, net]) => t + net, 0));
        else if (buDeneme.has(grup)) { grupNetleri[grup].push(buDeneme.get(grup)!); birlesik[grup]++; }
      }
    }
    const dersler = Object.keys(gunluk);
    if (dersler.length === 0) continue;
    for (const ad of dersler) gunluk[ad].sort((a, b) => a.tarih.localeCompare(b.tarih));
    const sira = (ad: string) => { const i = DERS_SIRASI.indexOf(anaDers(ad)); return i < 0 ? DERS_SIRASI.length : i; };
    const ortalama = dersler
      .sort((a, b) => sira(a) - sira(b) || a.localeCompare(b, "tr"))
      .map((ders) => ({ ders, net: yuvarla(gunluk[ders].reduce((t, x) => t + x.net, 0) / gunluk[ders].length) }));
    const gruplar = DERS_GRUPLARI.filter((g) => grupNetleri[g].length > 0).map((ad) => ({
      ad, net: yuvarla(grupNetleri[ad].reduce((t, n) => t + n, 0) / grupNetleri[ad].length),
      denemeSayisi: grupNetleri[ad].length, birlesikDeneme: birlesik[ad],
    }));
    sonuc[tur] = { ortalama, gunluk, gruplar };
  }
  return sonuc;
}

/**
 * Net ekseni (kullanıcı isteği 10.12.2026): kılavuz çizgileri 5 netlik
 * aralıkla. Tepe en yüksek değerin bir aralık üstü (99,5 → 105, 111,5 → 120).
 * Etiketler çizgi çoksa seyreltilir ki yazılar üst üste binmesin.
 */
export function netEkseni(degerler: number[]): { ust: number; ticks: number[]; etiketAdimi: number } {
  const enBuyuk = Math.max(0, ...degerler);
  let ust = Math.max(5, Math.ceil(enBuyuk / 5) * 5);
  // Nokta eksenin tepesine yapışmasın (eski "net 100'de duruyor" bulgusu).
  if (enBuyuk > ust - 1.5) ust += 5;
  const ticks: number[] = [];
  for (let t = 0; t <= ust; t += 5) ticks.push(t);
  const etiketAdimi = ust <= 50 ? 5 : ust <= 100 ? 10 : 20;
  return { ust, ticks, etiketAdimi };
}
