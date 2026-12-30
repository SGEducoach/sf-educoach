import { describe, expect, it } from "vitest";
import {
  degisiklikleriBul, eksikYoklamalar, grupTablosu, gununOturumlari, izinliOnIsaretleri, kayitlariKur, tarihGecerliMi, yoklamaOzeti, yurtGunu,
  type AlinanYoklama, type YoklamaKaydi, type YoklamaOgrencisi, type YurtGunu,
} from "./yurt-yoklamasi";

const o = (anahtar: string, oda = "101"): YoklamaOgrencisi => ({ anahtar, ad: `Öğrenci ${anahtar}`, okulNo: anahtar, sinif: "10-A", oda });
const k = (anahtar: string, durum: YoklamaKaydi["durum"], oda = "101", not = ""): YoklamaKaydi => ({ ...o(anahtar, oda), durum, not });
const y = (oturum: AlinanYoklama["oturum"], kayitlar: YoklamaKaydi[], grup: AlinanYoklama["grup"] = "kiz"): AlinanYoklama =>
  ({ grup, oturum, kayitlar, alanId: "t", alanAdi: "Nöbetçi", alindiAt: "", duzeltenAdi: null, degisiklikler: [], surum: 1 });
const gun = (tarih: string, yoklamalar: AlinanYoklama[], kiz = [o("1"), o("2")], erkek = [o("9")]): YurtGunu =>
  ({ tarih, yoklamalar, ogrenciler: { kiz, erkek }, arsiv: null });

describe("günün yoklamaları", () => {
  it("2 akşam her gün; etüt 3, cumartesi 2, cuma yok", () => {
    const sayi = (t: string) => gununOturumlari(t).map((x) => x.slice(0, 4)).reduce((s, x) => ({ ...s, [x]: (s[x] ?? 0) + 1 }), {} as Record<string, number>);
    expect(sayi("2026-12-31")).toEqual({ aksa: 2, etut: 3 }); // perşembe
    expect(sayi("2027-01-01")).toEqual({ aksa: 2 });          // cuma
    expect(sayi("2027-01-02")).toEqual({ aksa: 2, etut: 2 }); // cumartesi
    expect(sayi("2027-01-03")).toEqual({ aksa: 2, etut: 3 }); // pazar
  });

  it("gece yarısından sonra 06:00'ya kadar önceki güne yazılır (Türkiye saati)", () => {
    expect(yurtGunu(new Date("2026-12-31T20:30:00Z"))).toBe("2026-12-31"); // 23:30
    expect(yurtGunu(new Date("2026-12-31T22:00:00Z"))).toBe("2026-12-31"); // 01:00
    expect(yurtGunu(new Date("2027-01-01T02:59:00Z"))).toBe("2026-12-31"); // 05:59
    expect(yurtGunu(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01"); // 06:00
  });

  it("geçersiz tarihi reddeder", () => {
    expect(["2026-12-31", "2026-02-30", "31.12.2026", "", null].map(tarihGecerliMi)).toEqual([true, false, false, false, false]);
  });
});

describe("kayitlariKur", () => {
  it("işaretlenmemiş öğrenci varsa kabul etmez, kimseyi var saymaz", () => {
    expect(kayitlariKur([o("1"), o("2")], [], [{ anahtar: "1", durum: "var" }])).toEqual({ error: "1 öğrenci işaretlenmedi." });
  });
  it("ad ve odayı sunucu listesinden alır, listede olmayan anahtarı yok sayar, varın notunu siler", () => {
    const r = kayitlariKur([o("1")], [], [{ anahtar: "1", durum: "var", not: "x" }, { anahtar: "yabanci", durum: "yok" }]);
    expect(r).toEqual({ error: null, kayitlar: [k("1", "var")] });
  });
  it("geçersiz durumu ve boş grubu reddeder", () => {
    expect(kayitlariKur([o("1")], [], [{ anahtar: "1", durum: "belki" }]).error).toBe("Yoklama geçersiz.");
    expect(kayitlariKur([], [], []).error).toBe("Bu grupta yurt öğrencisi yok.");
  });
  it("yurttan ayrılmış öğrencinin eski kaydını düzeltmede korur", () => {
    const r = kayitlariKur([o("1")], [k("1", "var"), k("eski", "yok")], [{ anahtar: "1", durum: "yok", not: " revir " }, { anahtar: "eski", durum: "yok" }]);
    expect(r).toEqual({ error: null, kayitlar: [k("1", "yok", "101", "revir"), k("eski", "yok")] });
  });
});

describe("günün tek sayfası", () => {
  it("yoklamaları öğrenci satırında birleştirir, oda sırasıyla", () => {
    const g = gun("2026-12-31", [y("aksam1", [k("2", "var", "205"), k("1", "yok", "101", "revir")]), y("etut1", [k("1", "var"), k("2", "izinli", "205")])], [o("1"), o("2", "205")]);
    const t = grupTablosu(g, "kiz");
    expect(t.map((s) => s.anahtar)).toEqual(["1", "2"]);
    expect(t[0].hucreler).toEqual({ aksam1: { durum: "yok", not: "revir" }, etut1: { durum: "var", not: "" } });
  });
  it("yoklaması olan eski gün, sonradan yurda giren öğrenciyle değişmez", () => {
    const g = gun("2026-12-01", [y("aksam1", [k("1", "var")])], [o("1"), o("yeni")]);
    expect(grupTablosu(g, "kiz").map((s) => s.anahtar)).toEqual(["1"]);
    expect(grupTablosu(g, "erkek").map((s) => s.anahtar)).toEqual(["9"]);
  });
  it("eksik yoklamaları sayar; öğrencisi olmayan gruptan beklemez", () => {
    expect(eksikYoklamalar(gun("2026-12-31", [y("aksam1", [k("1", "var")])]))).toHaveLength(9);
    expect(eksikYoklamalar(gun("2027-01-01", [], [o("1")], []))).toHaveLength(2);
  });
  it("özet, düzeltme izi ve izinli ön işareti", () => {
    expect(yoklamaOzeti([k("1", "var"), k("2", "yok"), k("3", "var")])).toEqual({ var: 2, yok: 1, izinli: 0 });
    expect(degisiklikleriBul([k("1", "yok"), k("2", "var")], [k("1", "var"), k("2", "var")], "MY", "an")).toEqual([{ an: "an", kim: "MY", ad: "Öğrenci 1", eski: "yok", yeni: "var" }]);
    const g = gun("2026-12-31", [y("aksam1", [k("1", "izinli", "101", "evci"), k("2", "yok")]), y("aksam1", [k("9", "izinli")], "erkek")]);
    expect(izinliOnIsaretleri(g, "kiz")).toEqual({ "1": { durum: "izinli", not: "evci" } });
  });
});
