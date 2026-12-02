import { describe, expect, test } from "vitest";
import type { GenisMetin } from "@/lib/deneme-sinif-listesi";
import { karneDersAdi, karneyiCoz, sinavAdiSadelestir } from "./karne-deneme";

const oge = (str: string, x: number, y: number, w = str.length * 5): GenisMetin => ({ str, x, y, w });
// Sütun merkezleri gerçek karnedekine yakın: SORU 343, DOĞRU 390, YANLIŞ 440, BOŞ 480, NET 515, ek sütun 555.
const SUTUN = { soru: 343, dogru: 390, yanlis: 440, bos: 480, net: 515 };
type Satir = [ad: string, soru: number, d: number, y: number, girinti?: boolean];

function karne(satirlar: Satir[], ust: { ad?: string; tarih?: string; sinavAdi?: string } = {}): GenisMetin[] {
  const o: GenisMetin[] = [
    oge("Ad Soyad", 189, 774, 40), oge(ust.ad ?? "DENEME ÖĞRENCİ", 261, 774), oge("Numara", 457, 774, 30), oge("1234", 533, 774),
    oge(ust.sinavAdi ?? "ÖRNEK YAYIN TYT-1(ÖRNEK YAYIN", 261, 754), oge("Sınav Adı", 189, 749, 40), oge("Kitapçık", 457, 749, 30), oge("A", 540, 749),
    oge("TYT-1)", 261, 745),
    oge("Sınav Tarihi", 189, 724, 45), oge(ust.tarih ?? "28.11.2026", 261, 724), oge("Sınıf", 457, 724, 20), oge("11-A", 527, 724),
    oge("DERS", 130, 696, 20), oge("SORU", 333, 696, 20), oge("DOĞRU", 375, 696, 30), oge("YANLIŞ", 427, 696, 26), oge("BOŞ", 471, 696, 18), oge("NET", 507, 696, 16), oge("ORT.", 547, 696, 16),
  ];
  let y = 684;
  const yaz = (ad: string, soru: number, d: number, yy: number, girinti: boolean) => {
    const bos = soru - d - yy;
    o.push(oge(ad, girinti ? 131 : 118, y));
    o.push(oge(String(soru), SUTUN.soru - 5, y, 10));
    if (d) o.push(oge(String(d), SUTUN.dogru - 5, y, 10));
    if (yy) o.push(oge(String(yy), SUTUN.yanlis - 3, y, 6));
    if (bos) o.push(oge(String(bos), SUTUN.bos - 3, y, 6));
    o.push(oge((d - yy / 4).toFixed(2).replace(".", ","), SUTUN.net - 10, y, 20));
    o.push(oge("9,99", 545, y, 20)); // ek sütun (sınav ortalaması) karışmamalı
    y -= 13;
  };
  for (const [ad, soru, d, yy, girinti] of satirlar) yaz(ad, soru, d, yy, !!girinti);
  return o;
}

const TYT: Satir[] = [
  ["TYT-TÜRKÇE", 40, 35, 5],
  ["TARİH", 5, 2, 0, true], ["COĞRAFYA", 5, 3, 0, true], ["FELSEFE", 5, 4, 1, true], ["DİN KÜLTÜRÜ", 5, 5, 0, true],
  ["TYT-SOSYAL BİLİMLER", 20, 14, 1],
  ["TYT-MATEMATİK", 40, 18, 3],
  ["FİZİK", 7, 7, 0, true], ["KİMYA", 7, 6, 1, true], ["BİYOLOJİ", 6, 5, 1, true],
  ["TYT-FEN BİLİMLERİ", 20, 18, 2],
  ["TOPLAM", 120, 85, 11],
];

describe("karneyiCoz", () => {
  test("TYT karnesi: başlık, tarih, dokuz ders; boş hücreler 0 sayılır, ek sütun karışmaz", () => {
    const r = karneyiCoz([karne(TYT)]);
    expect(r.hata).toBeNull();
    const k = r.karne!;
    expect(k.tur).toBe("TYT");
    expect(k.tarih).toBe("2026-11-28");
    expect(k.adSoyad).toBe("DENEME ÖĞRENCİ");
    expect(k.sinavAdi).toBe("ÖRNEK YAYIN TYT-1");
    expect(k.dersler.map((d) => [d.ders, d.dogru, d.yanlis])).toEqual([
      ["Türkçe", 35, 5], ["Matematik", 18, 3], ["Fizik", 7, 0], ["Kimya", 6, 1], ["Biyoloji", 5, 1],
      ["Tarih", 2, 0], ["Coğrafya", 3, 0], ["Felsefe", 4, 1], ["Din Kültürü", 5, 0],
    ]);
    expect(k.toplam).toEqual({ soru: 120, dogru: 85, yanlis: 11, net: 82.25 });
  });

  test("Branş dağılımlı (11. sınıf AYT başlıklı) karne Branş olur; Edebiyat-Sosyal Türkçe'ye yazılır", () => {
    const r = karneyiCoz([karne([
      ["AYT-EDEBİYAT-SOSYAL", 30, 23, 7],
      ["TARİH", 10, 8, 2, true], ["COĞRAFYA", 10, 10, 0, true], ["DİN KÜLTÜRÜ", 5, 4, 1, true], ["FELSEFE", 5, 4, 1, true],
      ["AYT-SOSYAL BİLİMLER -2", 30, 26, 4],
      ["AYT-MATEMATİK", 30, 28, 2],
      ["FİZİK", 10, 7, 3, true], ["KİMYA", 10, 10, 0, true], ["BİYOLOJİ", 10, 8, 2, true],
      ["AYT-FEN BİLİMLERİ", 30, 25, 5],
      ["TOPLAM", 120, 102, 18],
    ])]);
    expect(r.hata).toBeNull();
    expect(r.karne!.tur).toBe("BRANS");
    expect(r.karne!.dersler.find((d) => d.ders === "Türkçe")).toMatchObject({ soru: 30, dogru: 23, yanlis: 7 });
  });

  test("alt derslerin toplamı bölümü ya da TOPLAM'ı tutmazsa kaydedilmez", () => {
    const bozukBolum = TYT.map((s): Satir => (s[0] === "TYT-SOSYAL BİLİMLER" ? [s[0], 20, 15, 0] : s));
    expect(karneyiCoz([karne(bozukBolum)]).hata).toMatch(/bölüm toplamını tutmuyor/);
    const bozukToplam = TYT.map((s): Satir => (s[0] === "TOPLAM" ? ["TOPLAM", 120, 86, 10] : s));
    expect(karneyiCoz([karne(bozukToplam)]).hata).toMatch(/TOPLAM/);
  });

  test("TYT ya da Branş dağılımına uymayan karne reddedilir", () => {
    const farkli = TYT.map((s): Satir => (s[0] === "TYT-MATEMATİK" ? ["TYT-MATEMATİK", 30, 18, 3] : s[0] === "TOPLAM" ? ["TOPLAM", 110, 85, 11] : s));
    expect(karneyiCoz([karne(farkli)]).hata).toMatch(/uymuyor/);
  });

  test("ders tablosu ya da sınav tarihi olmayan sayfa (konu karnesi) reddedilir", () => {
    const konuKarnesi = [oge("ÖĞRENCİ", 353, 789), oge("Ad Soyad", 167, 773, 40), oge("DENEME ÖĞRENCİ", 229, 773), oge("Konu Adı", 109, 649, 40)];
    expect(karneyiCoz([konuKarnesi]).hata).toMatch(/tek bir denemenin karnesi değil/);
  });
});

describe("yardımcılar", () => {
  test("ders adları sitedeki derslere çevrilir", () => {
    expect(karneDersAdi("TYT-TÜRKÇE")).toBe("Türkçe");
    expect(karneDersAdi("AYT-EDEBİYAT-SOSYAL")).toBe("Türkçe");
    expect(karneDersAdi("GEOMETRİ")).toBe("Matematik");
    expect(karneDersAdi("DİN KÜLTÜRÜ VE AHLAK BİLGİSİ")).toBe("Din Kültürü");
    expect(karneDersAdi("İNGİLİZCE")).toBeNull();
  });
  test("iki kez yazılan sınav adı teke iner", () => {
    expect(sinavAdiSadelestir("A YAYIN TYT-1(A YAYIN TYT-1)")).toBe("A YAYIN TYT-1");
    expect(sinavAdiSadelestir("11 SINIF MATEMATİK 1")).toBe("11 SINIF MATEMATİK 1");
    expect(sinavAdiSadelestir(undefined)).toBe("Dershane denemesi");
  });
});
