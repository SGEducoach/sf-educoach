import { describe, expect, it } from "vitest";
import type { GenisMetin } from "./deneme-sinif-listesi";
import { aytKarneleriniCoz } from "./deneme-ayt-karne";

// Kurgu karne sayfası: gerçek dosyadaki konumlarla (ad x=26, numara x=219,
// sınıf x=266; ders tablosu Ders/Soru/Doğru/Yanlış/Net sütunları).
const o = (str: string, x: number, y: number, w = str.length * 4): GenisMetin => ({ str, x, y, w });
function sayfa(ad: string, no: string, satirlar: [string, number, number, number, string][]): GenisMetin[] {
  const ogeler: GenisMetin[] = [
    o("Öğrenci", 26, 775), o("Numara", 211, 775), o("Sınıf", 266, 775),
    o(ad, 26, 761), o(no, 219, 761, 12), o("12-A", 266, 761, 16),
    o("Ders", 51, 633), o("Soru", 101, 633, 16), o("Doğru", 121, 633, 20), o("Yanlış", 144, 633, 22), o("Net", 173, 633, 12),
    // Sağdaki kazanım listesi aynı satırlarda: okunmamalı.
    o("Matematik", 309, 614), o("1", 542, 614, 4),
  ];
  let y = 614;
  for (const [ders, soru, d, yan, net] of satirlar) {
    ogeler.push(o(ders, 26, y), o(String(soru), 103, y, 8), o(String(d), 126, y, 8), o(String(yan), 151, y, 8), o(net, 169, y, 16));
    y -= 14;
  }
  ogeler.push(o("Toplam:", 63, y), o("286", 101, y, 12));
  return ogeler;
}

const SAYISAL: [string, number, number, number, string][] = [
  ["Matematik-2", 30, 16, 4, "15,00"], ["Geometri", 10, 5, 1, "4,75"], ["Matematik", 40, 21, 5, "19,75"],
  ["Fizik", 14, 4, 3, "3,25"], ["Kimya", 13, 7, 1, "6,75"], ["Biyoloji", 13, 4, 3, "3,25"], ["Fen Bilimleri", 40, 15, 7, "13,25"],
];

describe("aytKarneleriniCoz", () => {
  it("sayısal karneyi ders ders okur", () => {
    const r = aytKarneleriniCoz([[o("OKUL SAYISAL NET LİSTESİ", 264, 557)], sayfa("DENEME ÖĞRENCİ", "290", SAYISAL)]);
    expect(r.basarili).toBe(true);
    expect(r.ogrenciler).toEqual([{
      isimHam: "DENEME ÖĞRENCİ", ogrenciNo: "290", sinif: "12-A", toplamNet: 33,
      dersler: [
        { ders: "Matematik", dogru: 21, yanlis: 5 }, { ders: "Fizik", dogru: 4, yanlis: 3 },
        { ders: "Kimya", dogru: 7, yanlis: 1 }, { ders: "Biyoloji", dogru: 4, yanlis: 3 },
      ],
    }]);
  });

  it("sözel testleri AYT ders adlarına çevirir", () => {
    const r = aytKarneleriniCoz([sayfa("SÖZEL ÖĞRENCİ", "12", [
      ["Türkçe", 6, 2, 0, "2,00"], ["Edebiyat", 18, 6, 2, "5,50"], ["Tarih-1", 10, 5, 0, "5,00"], ["Coğrafya-1", 6, 2, 3, "1,25"],
      ["Edebiyat-Sosyal-1", 40, 15, 5, "13,75"],
      ["Tarih-2", 11, 8, 1, "7,75"], ["Coğrafya-2", 11, 9, 1, "8,75"], ["Felsefe", 6, 4, 1, "3,75"], ["Felsefe Grubu", 6, 5, 1, "4,75"],
      ["Din Kül. ve Ahl. Bil.", 6, 0, 0, "0,00"], ["Felsefe (Seçmeli)", 6, 4, 0, "4,00"], ["Sosyal-2", 46, 30, 4, "29,00"],
    ])]);
    expect(r.okunamayan).toEqual([]);
    expect(r.ogrenciler[0].dersler).toEqual([
      { ders: "Edebiyat", dogru: 8, yanlis: 2 }, { ders: "Tarih-1", dogru: 5, yanlis: 0 }, { ders: "Coğrafya-1", dogru: 2, yanlis: 3 },
      { ders: "Tarih-2", dogru: 8, yanlis: 1 }, { ders: "Coğrafya-2", dogru: 9, yanlis: 1 },
      { ders: "Felsefe Grubu", dogru: 9, yanlis: 2 }, { ders: "Din Kültürü", dogru: 4, yanlis: 0 },
    ]);
    expect(r.ogrenciler[0].toplamNet).toBe(42.75);
  });

  it("EA öğrencisinde Tarih/Coğrafya adları", () => {
    const r = aytKarneleriniCoz([sayfa("EA ÖĞRENCİ", "13", [
      ...SAYISAL.slice(0, 3),
      ["Türkçe", 6, 2, 0, "2,00"], ["Edebiyat", 18, 6, 2, "5,50"], ["Tarih-1", 10, 5, 0, "5,00"], ["Coğrafya-1", 6, 2, 3, "1,25"],
      ["Edebiyat-Sosyal-1", 40, 15, 5, "13,75"],
    ])]);
    expect(r.ogrenciler[0].dersler.map((d) => d.ders)).toEqual(["Matematik", "Edebiyat", "Tarih", "Coğrafya"]);
  });

  it("alt ders toplamı tutmayan karneyi okumaz", () => {
    const bozuk = SAYISAL.map((s) => (s[0] === "Fizik" ? ["Fizik", 14, 5, 3, "4,25"] : s)) as typeof SAYISAL;
    const r = aytKarneleriniCoz([sayfa("BOZUK ÖĞRENCİ", "5", bozuk)]);
    expect(r.ogrenciler).toHaveLength(0);
    expect(r.okunamayan[0].neden).toMatch(/FEN BİLİMLERİ/);
  });

  it("net formülü tutmayan satırı reddeder", () => {
    const bozuk = SAYISAL.map((s) => (s[0] === "Kimya" ? ["Kimya", 13, 7, 1, "7,00"] : s)) as typeof SAYISAL;
    expect(aytKarneleriniCoz([sayfa("X Y", "6", bozuk)]).okunamayan[0].neden).toMatch(/KİMYA/);
  });

  it("karne sayfası yoksa tanımaz", () => {
    expect(aytKarneleriniCoz([[o("OKUL SAYISAL NET LİSTESİ", 264, 557)]]).basarili).toBe(false);
  });
});
