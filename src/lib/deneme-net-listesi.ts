// Net listesi PDF'leri için saf kurallar (Ulti TYT, 01.12.2026).

/** "12-A SINIFI ... NET LİSTESİ" sayfası. Öğeler boşluksuz birleşmiş de gelebiliyor. */
export function sinifNetListesiSayfasiMi(metin: string): boolean {
  return /SINIFI\s*.*NET\s*L[İI]STES[İI]/i.test(metin);
}

/**
 * Metin içeren HER sayfa net listesi mi (okul ya da sınıf)? Öyleyse dosyada
 * kişisel karne yoktur. Tek bir farklı sayfa bile varsa false: karne olabilir.
 */
export function yalnizNetListesiSayfalariMi(sayfaMetinleri: readonly string[]): boolean {
  const dolu = sayfaMetinleri.filter((m) => m.trim() !== "");
  return dolu.length > 0 && dolu.every((m) => /NET\s*L[İI]STES[İI]/i.test(m));
}

export interface PuansizSatir {
  dersler: { dogru: number; yanlis: number; net: number }[];
  toplam: { dogru: number; yanlis: number; net: number };
}

const NET_TOLERANSI = 0.011;

/**
 * Puan ve derece sütunları tamamen BOŞ bırakılmış satır: ders blokları +
 * toplam, başka sayı yok. Sayı adedi, iki dersi eksik ama puanlı bir satırla
 * aynı olabildiğinden (2 blok = 6 sayı = Puan+Sn+Okul+İlçe+İl+Genel) adet
 * yetmez: her blokta net = D − Y/4 ve ders D/Y toplamlarının toplam sütunuyla
 * birebir tutması şart. Tutmazsa null; çağıran eski yoldan devam eder.
 */
export function puansizSatirCoz(sayilar: readonly number[], dersSayisi: number): PuansizSatir | null {
  if (dersSayisi < 1 || sayilar.length !== dersSayisi * 3 + 3) return null;
  const bloklar = Array.from({ length: dersSayisi + 1 }, (_, i) => ({
    dogru: sayilar[i * 3], yanlis: sayilar[i * 3 + 1], net: sayilar[i * 3 + 2],
  }));
  for (const b of bloklar) {
    if (![b.dogru, b.yanlis].every((n) => Number.isInteger(n) && n >= 0)) return null;
    if (Math.abs(b.dogru - b.yanlis / 4 - b.net) > NET_TOLERANSI) return null;
  }
  const dersler = bloklar.slice(0, dersSayisi);
  const toplam = bloklar[dersSayisi];
  if (dersler.reduce((t, d) => t + d.dogru, 0) !== toplam.dogru) return null;
  if (dersler.reduce((t, d) => t + d.yanlis, 0) !== toplam.yanlis) return null;
  return { dersler, toplam };
}
