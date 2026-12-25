import { describe, expect, test } from "vitest";
import { MUFREDAT_KONULARI, havuzKonusu, konuOgrenciyeUygunMu, konuSinavi, konuSinifiSecenekleri, ogrenciKonuListesi, ogrenciProgrami } from "./mufredat-konulari";
import { TYT_DERSLERI } from "./types";

const konu = (ders: string, ad: string) => havuzKonusu(ders, ad)!;

describe("ortak konu kapsamı", () => {
  test("11. sınıf için TYT seçimi 11. sınıf AYT konularını göstermez", () => {
    expect(konuSinifiSecenekleri(11, "TYT")).toEqual([9, 10]);
    expect(konuSinifiSecenekleri(11, "AYT")).toEqual([11]);
    expect(konuSinifiSecenekleri(11, null)).toEqual([9, 10, 11]);
  });
  test("taslak Türkçe Maarif dersi ortak listede yer almaz", () => {
    expect(MUFREDAT_KONULARI.some((k) => k.ders === "Türkçe (Maarif)")).toBe(false);
    expect(MUFREDAT_KONULARI.some((k) => k.ders === "Türkçe" && k.seviye === "TYT")).toBe(true);
  });
  test("Türkçe: klasik TYT konuları her sınıfta ortak, Maarif denemelerinin başlıkları yalnız 9-11'de", () => {
    const turkce = MUFREDAT_KONULARI.filter((k) => k.ders === "Türkçe");
    const maarifBasliklari = turkce.filter((k) => k.yalnizMaarif);
    expect(maarifBasliklari.map((k) => k.konu)).toEqual([
      "Metinden Çıkarım ve Yorumlama", "Metnin Yapısı, Dili ve Anlatımı", "Metinleri Karşılaştırma", "Metin Türleri ve Edebî Metin İnceleme",
    ]);
    for (const alan of ["SAY", "EA", "SOZ"] as const) {
      for (const sinif of ["9", "10", "11"]) expect(turkce.every((k) => konuOgrenciyeUygunMu(k, sinif, alan))).toBe(true);
      expect(turkce.filter((k) => konuOgrenciyeUygunMu(k, "12", alan))).toHaveLength(turkce.length - maarifBasliklari.length);
    }
    const edebiyat = MUFREDAT_KONULARI.filter((k) => k.ders === "Edebiyat");
    expect(edebiyat.every((k) => konuOgrenciyeUygunMu(k, "12", "EA") && konuOgrenciyeUygunMu(k, "12", "SOZ"))).toBe(true);
    expect(edebiyat.some((k) => konuOgrenciyeUygunMu(k, "12", "SAY"))).toBe(false);
  });
  test("Hazırlık adları korunup 9. sınıfa taşınır", () => {
    const konu = MUFREDAT_KONULARI.find((k) => k.konu === "Doğrusal İlişkiler ve Problemler");
    expect(konu?.seviye).toBe("9. Sınıf");
    expect(konuSinavi(konu!)).toBe("TYT");
    expect(konuOgrenciyeUygunMu(konu!, "9", "SAY")).toBe(true);
    expect(MUFREDAT_KONULARI.some((k) => k.seviye === "Hazırlık")).toBe(false);
  });

  test("Maarif'te 9-10 TYT, 11 AYT sayılır; alan süzgeci uygulanır", () => {
    const temel = konu("Matematik", "Trigonometri (Dik Üçgen, Alan, Sinüs-Kosinüs Teoremi)");
    const ileri = MUFREDAT_KONULARI.find((k) => k.ders === "Matematik" && k.seviye === "11. Sınıf")!;
    const tarih = MUFREDAT_KONULARI.find((k) => k.ders === "Tarih" && k.seviye === "11. Sınıf")!;
    expect(konuSinavi(temel)).toBe("TYT");
    expect(konuSinavi(ileri)).toBe("AYT");
    expect(konuOgrenciyeUygunMu(ileri, "10", "SAY")).toBe(false);
    expect(konuOgrenciyeUygunMu(ileri, "11", "SAY")).toBe(true);
    expect(konuOgrenciyeUygunMu(tarih, "12", "SAY")).toBe(false);
    expect(konuOgrenciyeUygunMu(tarih, "12", "EA")).toBe(true);
    const aytEdebiyat = MUFREDAT_KONULARI.find((k) => k.ders === "Edebiyat")!;
    expect(konuOgrenciyeUygunMu(aytEdebiyat, "10", "EA")).toBe(false);
    expect(konuOgrenciyeUygunMu(aytEdebiyat, "11", "EA")).toBe(true);
    expect(konuOgrenciyeUygunMu(aytEdebiyat, "11", "SOZ")).toBe(true);
    expect(konuOgrenciyeUygunMu(aytEdebiyat, "11", "SAY")).toBe(false);
  });

  test("12 ve mezun TYT/AYT, 9-11 Maarif listesini görür; listeler karışmaz", () => {
    expect(["9", "10", "11", "12", null].map(ogrenciProgrami)).toEqual(["maarif", "maarif", "maarif", "yks", "yks"]);
    for (const alan of ["SAY", "EA", "SOZ"] as const) {
      const on2 = ogrenciKonuListesi("12", alan, []);
      expect(ogrenciKonuListesi(null, alan, [])).toEqual(on2);
      expect(new Set(on2.map((k) => k.seviye))).toEqual(new Set(["TYT", "AYT"]));
      expect(on2.findLastIndex((k) => k.seviye === "TYT")).toBeLessThan(on2.findIndex((k) => k.seviye === "AYT"));
      expect(on2.some((k) => k.konu === "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler")).toBe(false);
      for (const sinif of ["9", "10", "11"]) {
        const liste = ogrenciKonuListesi(sinif, alan, []);
        expect(liste.filter((k) => !/^\d+\. Sınıf$/.test(k.seviye) && k.ders !== "Türkçe" && k.ders !== "Edebiyat")).toEqual([]);
        expect(liste.every((k) => Number(k.seviye.match(/^\d+/)?.[0] ?? 0) <= Number(sinif))).toBe(true);
      }
    }
    expect(konuSinifiSecenekleri(12, null)).toEqual([]);
  });

  test("hiçbir TYT dersi 10'da ve 12'de konusuz kalmaz (Felsefe 10'da başlar)", () => {
    const dersler = (sinif: string) => new Set(ogrenciKonuListesi(sinif, "SAY", []).filter((k) => konuSinavi(k) === "TYT").map((k) => k.ders));
    for (const ders of TYT_DERSLERI) expect([dersler("10").has(ders), dersler("12").has(ders)]).toEqual([true, true]);
  });

  test("ders + konu adı tektir (kayıt anahtarı); 12. sınıfın Maarif'e özgü konuları dışında hiçbir konu sahipsiz değildir", () => {
    expect(new Set(MUFREDAT_KONULARI.map((k) => `${k.ders}|${k.konu}`)).size).toBe(MUFREDAT_KONULARI.length);
    const sahipsiz = MUFREDAT_KONULARI.filter((k) => !["9", "10", "11", "12"].some((s) => (["SAY", "EA", "SOZ"] as const).some((a) => konuOgrenciyeUygunMu(k, s, a))));
    expect([...new Set(sahipsiz.map((k) => k.seviye))]).toEqual(["12. Sınıf"]);
  });

  test("alt başlık yalnız görünen ana konuyla gelir, ana konu adıyla çakışırsa yinelenmez", () => {
    const altlar = [
      { ders: "Tarih", ustKonu: "Atatürk İlkeleri", altBaslik: "Laiklik" },
      { ders: "Tarih", ustKonu: "Atatürk İlkeleri", altBaslik: "Millî Mücadele" },
      { ders: "Matematik", ustKonu: "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler", altBaslik: "Üs Kuralları" },
    ];
    expect(ogrenciKonuListesi("12", "EA", altlar).filter((k) => k.ustKonu)).toEqual([
      { ders: "Tarih", konu: "Laiklik", seviye: "AYT", ustKonu: "Atatürk İlkeleri" },
    ]);
  });
});
