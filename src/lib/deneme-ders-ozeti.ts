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
    }
    const dersler = Object.keys(gunluk);
    if (dersler.length === 0) continue;
    for (const ad of dersler) gunluk[ad].sort((a, b) => a.tarih.localeCompare(b.tarih));
    const sira = (ad: string) => { const i = DERS_SIRASI.indexOf(ad); return i < 0 ? DERS_SIRASI.length : i; };
    const ortalama = dersler
      .sort((a, b) => sira(a) - sira(b) || a.localeCompare(b, "tr"))
      .map((ders) => ({ ders, net: yuvarla(gunluk[ders].reduce((t, x) => t + x.net, 0) / gunluk[ders].length) }));
    sonuc[tur] = { ortalama, gunluk };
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
