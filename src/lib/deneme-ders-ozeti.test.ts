import { describe, expect, it } from "vitest";
import { denemeDersAdi, denemeDersOzetiOlustur, dersGrafigiHazirla, dersGrubu, netEkseni } from "./deneme-ders-ozeti";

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

describe("Fen ve Sosyal toplamı", () => {
  const ders = (ad: string, dogru: number) => ({ ders: ad, dogru, yanlis: 0 });
  const ayri = { tarih: "2026-11-01", tur: "TYT", dersler: [ders("Türkçe", 30), ders("Fizik", 3), ders("Kimya", 4), ders("Biyoloji", 5), ders("Tarih", 2), ders("Coğrafya", 3), ders("Felsefe", 1), ders("Din Kültürü", 4)] };
  const birlesik = { tarih: "2026-11-08", tur: "TYT", dersler: [ders("TYT Türkçe", 30), ders("TYT Fen", 18), ders("TYT Sosyal", 14)] };

  it("toplam, o denemedeki derslerin toplamıdır; çizgi ilk dersten son derse uzanır", () => {
    const o = denemeDersOzetiOlustur([ayri], ["TYT"]).TYT!;
    expect(o.gruplar.map((g) => [g.ad, g.net])).toEqual([["Fen", 12], ["Sosyal", 10]]);
    const { cubuklar, cizgiler } = dersGrafigiHazirla(o);
    expect(cizgiler.map((c) => [c.ad, c.ilk, c.son, c.enYuksek])).toEqual([["Fen", "Fizik", "Biyoloji", 5], ["Sosyal", "Tarih", "Din Kültürü", 4]]);
    expect(cubuklar).toHaveLength(8);
  });

  it("Fen'i tek net veren deneme toplama bir kez girer, çubuğu ayrıca çizilmez", () => {
    const o = denemeDersOzetiOlustur([ayri, birlesik], ["TYT"]).TYT!;
    expect(o.gruplar).toEqual([
      { ad: "Fen", net: 15, denemeSayisi: 2, birlesikDeneme: 1 },
      { ad: "Sosyal", net: 12, denemeSayisi: 2, birlesikDeneme: 1 },
    ]);
    expect(dersGrafigiHazirla(o).cubuklar.map((c) => c.ders)).not.toContain("Fen");
    expect(o.gunluk["Fen"]).toHaveLength(1);
  });

  it("yalnız birleşik net varsa çubuk kalır, çizgi çizilmez", () => {
    const { cubuklar, cizgiler } = dersGrafigiHazirla(denemeDersOzetiOlustur([birlesik], ["TYT"]).TYT!);
    expect(cubuklar.map((c) => c.ders)).toEqual(["Türkçe", "Fen", "Sosyal"]);
    expect(cizgiler).toEqual([]);
  });

  it("AYT bölüm adları gruplanır ve yan yana durur; Edebiyat gruba girmez", () => {
    const o = denemeDersOzetiOlustur([{ tarih: "2026-11-01", tur: "AYT", dersler: ["Felsefe Grubu", "Coğrafya-2", "Tarih-1", "Din Kültürü", "Coğrafya-1", "Tarih-2", "Edebiyat"].map((ad) => ders(ad, 2)) }], ["AYT"]).AYT!;
    expect(o.ortalama.map((x) => x.ders)).toEqual(["Edebiyat", "Tarih-1", "Tarih-2", "Coğrafya-1", "Coğrafya-2", "Felsefe Grubu", "Din Kültürü"]);
    expect(o.gruplar.map((g) => [g.ad, g.net])).toEqual([["Sosyal", 12]]);
    expect([dersGrubu("Edebiyat"), dersGrubu("Matematik")]).toEqual([null, null]);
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
