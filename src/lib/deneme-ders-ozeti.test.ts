import { describe, expect, it } from "vitest";
import { denemeDersAdi, denemeDersOzetiOlustur, netEkseni } from "./deneme-ders-ozeti";

describe("denemeDersOzetiOlustur", () => {
  const denemeler = [
    { tarih: "2026-11-20", tur: "TYT", dersler: [{ ders: "Türkçe", dogru: 30, yanlis: 4 }, { ders: "Matematik", dogru: 20, yanlis: 8 }] },
    { tarih: "2026-11-01", tur: "TYT", dersler: [{ ders: "TYT Türkçe", dogru: 26, yanlis: 8 }, { ders: "TYT Matematik", dogru: 10, yanlis: 0 }] },
    { tarih: "2026-11-10", tur: "AYT", dersler: [{ ders: "Matematik", dogru: 15, yanlis: 4 }] },
  ];

  it("türleri ayrı tutar ve TYT önekini birleştirir", () => {
    const o = denemeDersOzetiOlustur(denemeler, ["TYT", "AYT"]);
    expect(o.TYT!.ortalama).toEqual([{ ders: "Türkçe", net: 26.5 }, { ders: "Matematik", net: 14 }]);
    expect(o.AYT!.ortalama).toEqual([{ ders: "Matematik", net: 14 }]);
    expect(o.TYT!.gunluk["Türkçe"].map((x) => x.tarih)).toEqual(["2026-11-01", "2026-11-20"]);
  });

  it("verisi olmayan türü atlar", () => {
    expect(denemeDersOzetiOlustur(denemeler, ["BRANS"]).BRANS).toBeUndefined();
  });

  it("ders adından tür önekini atar", () => {
    expect(denemeDersAdi("TYT Fen")).toBe("Fen");
    expect(denemeDersAdi("Din Kültürü")).toBe("Din Kültürü");
  });
});

describe("netEkseni", () => {
  it("5'erli çizgi, tepede pay", () => {
    expect(netEkseni([99.5]).ust).toBe(105);
    expect(netEkseni([111.5]).ust).toBe(115);
    expect(netEkseni([42]).ticks).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45]);
    expect(netEkseni([]).ust).toBe(5);
  });
  it("çok çizgide etiket seyrelir", () => {
    expect(netEkseni([30]).etiketAdimi).toBe(5);
    expect(netEkseni([80]).etiketAdimi).toBe(10);
    expect(netEkseni([111.5]).etiketAdimi).toBe(20);
  });
});
