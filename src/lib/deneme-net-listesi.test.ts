import { describe, expect, test } from "vitest";
import { puansizSatirCoz, sinifNetListesiSayfasiMi, yalnizNetListesiSayfalariMi } from "./deneme-net-listesi";

describe("puansizSatirCoz", () => {
  const TAM = [37, 3, 36.25, 19, 1, 18.75, 39, 1, 38.75, 20, 0, 20, 115, 5, 113.75];
  test("puanı ve dereceleri boş satır okunur", () => {
    const r = puansizSatirCoz(TAM, 4)!;
    expect(r.dersler.map((d) => [d.dogru, d.yanlis])).toEqual([[37, 3], [19, 1], [39, 1], [20, 0]]);
    expect(r.toplam).toEqual({ dogru: 115, yanlis: 5, net: 113.75 });
  });
  test("iki dersi eksik ama PUANLI satır (aynı sayıda sayı) puansız sanılmaz", () => {
    expect(puansizSatirCoz([37, 3, 36.25, 19, 1, 18.75, 56, 4, 55, 310.25, 12, 9, 40, 88, 950], 4)).toBeNull();
  });
  test("toplam ya da net tutmazsa, sayı eksik/fazlaysa reddedilir", () => {
    expect(puansizSatirCoz(TAM.map((n, i) => (i === 12 ? 114 : n)), 4)).toBeNull();
    expect(puansizSatirCoz(TAM.map((n, i) => (i === 2 ? 30 : n)), 4)).toBeNull();
    expect(puansizSatirCoz(TAM.slice(0, 12), 4)).toBeNull();
    expect(puansizSatirCoz([...TAM, 480.1], 4)).toBeNull();
  });
});

describe("sayfa türü", () => {
  test("sınıf net listesi boşluklu ve bitişik metinde tanınır; okul listesi sınıf sayılmaz", () => {
    expect(sinifNetListesiSayfasiMi("12-A SINIFI TEST BAZLI NET LİSTESİ (TYT sıralı)")).toBe(true);
    expect(sinifNetListesiSayfasiMi("11-ASINIFITYTNETLİSTESİ")).toBe(true);
    expect(sinifNetListesiSayfasiMi("OKUL TEST BAZLI NET LİSTESİ (TYT sıralı)")).toBe(false);
  });
  test("karne sayfası varsa yalnız liste değildir; boş sayfa sayılmaz", () => {
    expect(yalnizNetListesiSayfalariMi(["OKUL TYT NET LİSTESİ", "12-A SINIFI TYT NET LİSTESİ", " "])).toBe(true);
    expect(yalnizNetListesiSayfalariMi(["OKUL TYT NET LİSTESİ", "ÖĞRENCİ SINAV SONUÇ BELGESİ"])).toBe(false);
    expect(yalnizNetListesiSayfalariMi([])).toBe(false);
  });
});
