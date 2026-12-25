import { describe, expect, test } from "vitest";
import { MUFREDAT_KONULARI, ogretmenOdevKonuAdayi, ogretmenOdevKonulari } from "./mufredat-konulari";

describe("ogretmenOdevKonuAdayi (öğretmen 'Ödev ver' konu listesi)", () => {
  test("10. sınıfa 9. sınıf konusu (açıortay-kenarortay) görünür — tekrar ödevi", () => {
    expect(ogretmenOdevKonuAdayi("9. Sınıf", ["10"], false)).toBe(true);
    expect(ogretmenOdevKonuAdayi("10. Sınıf", ["10"], false)).toBe(true);
  });

  test("üst sınıfın konusu görünmez", () => {
    expect(ogretmenOdevKonuAdayi("11. Sınıf", ["10"], false)).toBe(false);
    expect(ogretmenOdevKonuAdayi("12. Sınıf", ["9"], false)).toBe(false);
  });

  test("birden çok hedef sınıfta en üst sınıf esas alınır (toplu ödev)", () => {
    expect(ogretmenOdevKonuAdayi("10. Sınıf", ["9", "10"], false)).toBe(true);
    expect(ogretmenOdevKonuAdayi("11. Sınıf", ["9", "10"], false)).toBe(false);
  });

  test("Hazırlık konusu 9. sınıf sayılır", () => {
    expect(ogretmenOdevKonuAdayi("Hazırlık", ["10"], false)).toBe(true);
  });

  test("TYT/AYT etiketli, seviyesiz konular ve hedef seviyesi belirsiz durumda hep listelenir", () => {
    expect(ogretmenOdevKonuAdayi("TYT", ["10"], false)).toBe(true);
    expect(ogretmenOdevKonuAdayi("AYT", ["9"], false)).toBe(true);
    expect(ogretmenOdevKonuAdayi(null, ["10"], false)).toBe(true);
    expect(ogretmenOdevKonuAdayi("11. Sınıf", [], false)).toBe(true);
  });

  test("ortaokulda yalnız tam eşleşen seviye (davranış değişmedi)", () => {
    expect(ogretmenOdevKonuAdayi("6. Sınıf", ["6"], true)).toBe(true);
    expect(ogretmenOdevKonuAdayi("5. Sınıf", ["6"], true)).toBe(false);
    expect(ogretmenOdevKonuAdayi("7. Sınıf", ["6"], true)).toBe(false);
  });
});

describe("ogretmenOdevKonulari (program ayrımı)", () => {
  const seviyeler = (hedef: string[]) => new Set(ogretmenOdevKonulari(MUFREDAT_KONULARI.filter((k) => k.ders === "Matematik"), hedef, false).map((k) => k.seviye));
  test("12'ye TYT/AYT, 10'a yalnız Maarif 9-10, ikisine birden her iki liste", () => {
    expect(seviyeler(["12"])).toEqual(new Set(["TYT", "AYT"]));
    expect(seviyeler(["10"])).toEqual(new Set(["9. Sınıf", "10. Sınıf"]));
    expect(seviyeler(["10", "12"])).toEqual(new Set(["9. Sınıf", "10. Sınıf", "TYT", "AYT"]));
  });
  test("alt başlık ana konusunun programını izler; kuruma özel başlık hep kalır", () => {
    const altlar = [
      { ders: "Matematik", konu: "Üs Kuralları", seviye: "9. Sınıf", ustKonu: "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler" },
      { ders: "Matematik", konu: "Özel", seviye: null, ustKonu: "Okulun Başlığı" },
    ];
    expect(ogretmenOdevKonulari(altlar, ["12"], false).map((k) => k.konu)).toEqual(["Özel"]);
    expect(ogretmenOdevKonulari(altlar, ["9"], false).map((k) => k.konu)).toEqual(["Üs Kuralları", "Özel"]);
  });
  test("Türkçenin Maarif başlıkları 12'ye çıkmaz", () => {
    const turkce = MUFREDAT_KONULARI.filter((k) => k.ders === "Türkçe");
    expect(ogretmenOdevKonulari(turkce, ["12"], false).some((k) => k.yalnizMaarif)).toBe(false);
    expect(ogretmenOdevKonulari(turkce, ["11"], false)).toHaveLength(turkce.length);
  });
});
