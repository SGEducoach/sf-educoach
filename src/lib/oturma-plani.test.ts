import { describe, expect, it } from "vitest";
import {
  acikYerler, arkadaMi, ayEkle, ayrilariOku, donemEtiketi, donemGecerliMi, oturmaBildirimi, pazartesisi, sutunTarifi, tarihinDonemi, yerTarifi, boyuEksikOlanlar, kapasiteUyarilari, kriterleriOku, kriterleriSuz, kuraCek, ondeMi,
  planUyarilari, tohumluRastgele, ikiliEsler, yanYanaMi, yerCoz, yerlesimiDuzeneUyarla, yerlesimiTemizle,
  type Boy, type KuraOgrencisi, type OgrenciKriteri, type OturmaAyarlari, type Yerlesim,
} from "./oturma-plani";
import { dashboardMenusu } from "./dashboard-navigation";

// Kurmaca sınıf: gerçek öğrenci verisi yok.
function ogrenciler(n: number, cinsiyetli = false): KuraOgrencisi[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `o${i}`, ad: `Öğrenci ${i + 1}`,
    cinsiyet: cinsiyetli ? (i % 2 === 0 ? "kiz" : "erkek") : null,
    basari: i * 2,
  }));
}

// Herkes "orta"; verilenler üzerine yazılır.
function kriter(n: number, ek: Record<string, OgrenciKriteri> = {}): Record<string, OgrenciKriteri> {
  const k: Record<string, OgrenciKriteri> = {};
  for (let i = 0; i < n; i++) k[`o${i}`] = { boy: "orta" };
  for (const [id, v] of Object.entries(ek)) k[id] = { ...k[id], ...v };
  return k;
}

function ayar(n: number, ek: Partial<OturmaAyarlari> = {}, kriterEk: Record<string, OgrenciKriteri> = {}): OturmaAyarlari {
  return {
    duzen: { sutun: 3, sira: 6, kisi: 2, kapali: [] },
    cinsiyetKurali: "farketmez", basariDengesi: false, kriterler: kriter(n, kriterEk), ayrilar: [], ...ek,
  };
}

function masa(yerlesim: Yerlesim, id: string): string {
  const yer = Object.entries(yerlesim).find(([, o]) => o === id)?.[0];
  if (!yer) throw new Error(`${id} yerleşmedi`);
  const y = yerCoz(yer)!;
  return `${y.sira}-${y.sutun}`;
}

function sirasi(yerlesim: Yerlesim, id: string): number {
  const yer = Object.entries(yerlesim).find(([, o]) => o === id)![0];
  return yerCoz(yer)!.sira;
}

describe("oturma planı kurası", () => {
  it("herkesi bir kez ve yalnız açık yerlere yerleştirir", () => {
    const a = ayar(30, { duzen: { sutun: 3, sira: 6, kisi: 2, kapali: ["0-0-0", "5-2-1"] } });
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(30) }, tohumluRastgele(1));
    expect(new Set(Object.values(s.yerlesim)).size).toBe(30);
    expect(s.yerlesemeyenler).toEqual([]);
    expect(s.yerlesim["0-0-0"]).toBeUndefined();
    expect(s.yerlesim["5-2-1"]).toBeUndefined();
    const acik = new Set(acikYerler(a.duzen));
    expect(Object.keys(s.yerlesim).every((y) => acik.has(y))).toBe(true);
  });

  it("kısaları ilk iki sıraya, uzunları son üç sıraya koyar", () => {
    const boylar: Record<string, OgrenciKriteri> = {};
    ["o1", "o4", "o9", "o13", "o20"].forEach((id) => { boylar[id] = { boy: "kisa" }; });
    ["o2", "o6", "o15", "o22", "o27"].forEach((id) => { boylar[id] = { boy: "uzun" }; });
    const a = ayar(30, {}, boylar);
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(30) }, tohumluRastgele(t));
      for (const [id, k] of Object.entries(boylar)) {
        const r = sirasi(s.yerlesim, id);
        if (k.boy === "kisa") expect(r).toBeLessThan(2);
        else expect(r).toBeGreaterThanOrEqual(3);
      }
      expect(planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(30) }, s.yerlesim)).toEqual([]);
    }
  });

  it("ön bölge doluyken sağlık nedeniyle önde oturan kısa boyludan önce gelir", () => {
    // İlk iki sırada 12 yer; 2 sağlık + 12 kısa = 14 aday.
    const ek: Record<string, OgrenciKriteri> = { o0: { on: true }, o1: { on: true } };
    for (let i = 2; i < 14; i++) ek[`o${i}`] = { boy: "kisa" };
    const a = ayar(30, {}, ek);
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(30) }, tohumluRastgele(7));
    expect(ondeMi(a.duzen, sirasi(s.yerlesim, "o0"))).toBe(true);
    expect(ondeMi(a.duzen, sirasi(s.yerlesim, "o1"))).toBe(true);
    expect(kapasiteUyarilari(a, ogrenciler(30))[0]).toBe("İlk iki sırada 12 yer var ama 14 öğrencinin orada oturması gerekiyor (kısa boylu, sağlık nedeniyle önde oturanlar ve ikili eşleri).");
  });

  it("uzun boylu yerinden fazlaysa açıkça söyler", () => {
    const ek: Record<string, OgrenciKriteri> = {};
    for (let i = 0; i < 19; i++) ek[`o${i}`] = { boy: "uzun" };
    const a = ayar(20, {}, ek);
    expect(kapasiteUyarilari(a, ogrenciler(20))).toEqual(["Son üç sırada 18 yer var ama 19 öğrencinin orada oturması gerekiyor (uzun boylular ve ikili eşleri)."]);
  });

  it("boyu belirlenmemiş öğrencileri bulur", () => {
    const k = kriter(5);
    delete k.o2;
    k.o4 = { on: true };
    expect(boyuEksikOlanlar(ogrenciler(5), k)).toEqual(["o2", "o4"]);
  });

  it("sabit yerdeki öğrenciye dokunmaz", () => {
    const a = ayar(30, {}, { o5: { sabit: "3-1-0" }, o9: { sabit: "0-2-1", boy: "uzun" } });
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(30) }, tohumluRastgele(t));
      expect(s.yerlesim["3-1-0"]).toBe("o5");
      expect(s.yerlesim["0-2-1"]).toBe("o9");
    }
  });

  it("yan yana oturmasın denilenleri aynı sıraya ve bitişiğe koymaz", () => {
    const a = ayar(34, { ayrilar: [["o1", "o2"], ["o3", "o4"], ["o1", "o5"]] });
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(34) }, tohumluRastgele(t));
      expect(masa(s.yerlesim, "o1")).not.toBe(masa(s.yerlesim, "o2"));
      expect(masa(s.yerlesim, "o3")).not.toBe(masa(s.yerlesim, "o4"));
      expect(masa(s.yerlesim, "o1")).not.toBe(masa(s.yerlesim, "o5"));
      expect(planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(34) }, s.yerlesim)).toEqual([]);
    }
  });

  it("karışık oturma kuralında sıra arkadaşları farklı cinsiyetten olur", () => {
    const a = ayar(36, { cinsiyetKurali: "karisik" });
    const liste = ogrenciler(36, true);
    const s = kuraCek({ ayarlar: a, ogrenciler: liste }, tohumluRastgele(3));
    const cins = new Map(liste.map((o) => [o.id, o.cinsiyet]));
    const masalar = new Map<string, string[]>();
    for (const [yer, id] of Object.entries(s.yerlesim)) {
      const y = yerCoz(yer)!;
      masalar.set(`${y.sira}-${y.sutun}`, [...(masalar.get(`${y.sira}-${y.sutun}`) ?? []), id]);
    }
    for (const grup of masalar.values()) {
      if (grup.length === 2) expect(cins.get(grup[0])).not.toBe(cins.get(grup[1]));
    }
  });

  it("öğretmenin cinsiyet kriteri hesaptaki bilgiden önce gelir", () => {
    const a = ayar(4, { duzen: { sutun: 2, sira: 1, kisi: 2, kapali: [] }, cinsiyetKurali: "ayni" },
      { o0: { cinsiyet: "kiz" }, o1: { cinsiyet: "erkek" }, o2: { cinsiyet: "kiz" }, o3: { cinsiyet: "erkek" } });
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(4) }, tohumluRastgele(9));
    expect(masa(s.yerlesim, "o0")).toBe(masa(s.yerlesim, "o2"));
    expect(masa(s.yerlesim, "o1")).toBe(masa(s.yerlesim, "o3"));
  });

  it("haftalık kurada geçen haftanın sıra arkadaşını tekrar yan yana getirmez", () => {
    const boylar: Record<string, OgrenciKriteri> = {};
    for (let i = 0; i < 36; i++) boylar[`o${i}`] = { boy: (["kisa", "orta", "orta", "uzun"] as Boy[])[i % 4] };
    // 9 kısa (ön 12 yer), 9 uzun (arka 12 yer): bölgeler sıkışık değil.
    const a = ayar(36, {}, boylar);
    const liste = ogrenciler(36);
    const gecen = kuraCek({ ayarlar: a, ogrenciler: liste }, tohumluRastgele(11)).yerlesim;
    const bu = kuraCek({ ayarlar: a, ogrenciler: liste, gecmis: [gecen] }, tohumluRastgele(12)).yerlesim;
    let tekrar = 0;
    for (const o of liste) {
      const arkadasGecen = liste.find((x) => x.id !== o.id && masa(gecen, x.id) === masa(gecen, o.id))?.id;
      const arkadasBu = liste.find((x) => x.id !== o.id && masa(bu, x.id) === masa(bu, o.id))?.id;
      if (arkadasGecen && arkadasGecen === arkadasBu) tekrar++;
    }
    expect(tekrar).toBe(0);
    expect(planUyarilari({ ayarlar: a, ogrenciler: liste }, bu)).toEqual([]);
  });

  it("öğrenci sayısı yerden fazlaysa fazlası yerleşemez ve uyarı verilir", () => {
    const a = ayar(10, { duzen: { sutun: 2, sira: 2, kisi: 2, kapali: [] } });
    const liste = ogrenciler(10);
    const s = kuraCek({ ayarlar: a, ogrenciler: liste }, tohumluRastgele(2));
    expect(Object.keys(s.yerlesim)).toHaveLength(8);
    expect(s.yerlesemeyenler).toHaveLength(2);
    expect(kapasiteUyarilari(a, liste)[0]).toBe("Sınıfta 10 öğrenci var ama 8 açık yer var. Sınıf Düzeni'nden yer ekleyin.");
    expect(planUyarilari({ ayarlar: a, ogrenciler: liste }, s.yerlesim).some((u) => u.startsWith("2 öğrenciye yer verilmedi"))).toBe(true);
  });

  it("boş yerler arkada kalır", () => {
    const a = ayar(24);
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(24) }, tohumluRastgele(5));
    const dolu = new Set(Object.keys(s.yerlesim));
    const bos = acikYerler(a.duzen).filter((y) => !dolu.has(y));
    expect(bos.every((y) => arkadaMi(a.duzen, yerCoz(y)!.sira))).toBe(true);
  });
});

describe("oturma planı doğrulama", () => {
  const d = { sutun: 2, sira: 2, kisi: 2, kapali: ["1-1-1"] };
  const idler = new Set(["a", "b", "c"]);

  it("geçerli yerleşimi kabul eder", () => {
    expect(yerlesimiTemizle(d, { "0-0-0": "a", "1-1-0": "b" }, idler)).toEqual({ "0-0-0": "a", "1-1-0": "b" });
  });

  it("kapalı yeri, düzen dışını, yabancı öğrenciyi ve aynı öğrenciyi iki yerde reddeder", () => {
    expect(yerlesimiTemizle(d, { "1-1-1": "a" }, idler)).toBeNull();
    expect(yerlesimiTemizle(d, { "2-0-0": "a" }, idler)).toBeNull();
    expect(yerlesimiTemizle(d, { "0-0-0": "x" }, idler)).toBeNull();
    expect(yerlesimiTemizle(d, { "0-0-0": "a", "0-0-1": "a" }, idler)).toBeNull();
    expect(yerlesimiTemizle(d, ["a"], idler)).toBeNull();
  });

  it("düzen küçülünce dışarıda kalan yerleri plandan atar", () => {
    expect(yerlesimiDuzeneUyarla(d, { "0-0-0": "a", "1-1-1": "b", "3-0-0": "c" })).toEqual({ "0-0-0": "a" });
  });

  it("kriterleri okurken bilinmeyen alanları ve geçersiz değerleri atar", () => {
    expect(kriterleriOku({ a: { boy: "uzun", on: true, cinsiyet: "x", sabit: "zz", not: "gizli" }, b: { boy: "dev" } }))
      .toEqual({ a: { boy: "uzun", on: true } });
    expect(ayrilariOku([["a", "b"], ["b", "a"], ["a", "a"], ["a"], "x"])).toEqual([["a", "b"]]);
  });

  it("kriter süzgeci sınıf dışı öğrenciyi, kapalı sabit yeri ve çakışan sabiti ayıklar", () => {
    const s = kriterleriSuz({
      a: { sabit: "1-1-1" }, b: { sabit: "0-0-0", boy: "kisa" }, c: { sabit: "0-0-0" }, x: { boy: "uzun" },
    }, d, idler);
    expect(s).toEqual({ b: { sabit: "0-0-0", boy: "kisa" } });
  });
});

describe("oturma planı dönemleri ve öğrenci bildirimi", () => {
  it("haftalık dönem pazartesi, aylık dönem pazartesinin ayı", () => {
    // 19.12.2026 cumartesi; gelecek pazartesi 21.12.2026.
    expect(pazartesisi("2026-12-19")).toBe("2026-12-14");
    expect(tarihinDonemi("haftalik", "2026-12-21")).toBe("2026-12-21");
    // 28.12.2026 pazartesi: o hafta Aralık planına aittir (1 Ocak cuma olsa da).
    expect(tarihinDonemi("aylik", "2027-01-01")).toBe("2026-12-01");
    expect(tarihinDonemi("aylik", "2027-01-04")).toBe("2027-01-01");
    expect(tarihinDonemi("sabit", "2027-01-04")).toBeNull();
  });

  it("dönemi doğrular", () => {
    expect(donemGecerliMi("haftalik", "2026-12-21")).toBe(true);
    expect(donemGecerliMi("haftalik", "2026-12-22")).toBe(false);
    expect(donemGecerliMi("aylik", "2027-01-01")).toBe(true);
    expect(donemGecerliMi("aylik", "2027-01-04")).toBe(false);
    expect(donemGecerliMi("aylik", "2027-02-30")).toBe(false);
    expect(donemGecerliMi("sabit", null)).toBe(true);
    expect(donemGecerliMi("sabit", "2027-01-01")).toBe(false);
    expect(ayEkle("2026-12-01", 1)).toBe("2027-01-01");
    expect(donemEtiketi("haftalik", "2026-12-21")).toBe("21 Aralık – 25 Aralık haftası");
    expect(donemEtiketi("aylik", "2027-01-01")).toBe("Ocak 2027");
  });

  it("sütunu kapı / orta / pencere diye tarif eder", () => {
    expect(sutunTarifi(3, "sol", 0)).toBe("kapı tarafında");
    expect(sutunTarifi(3, "sol", 1)).toBe("ortada");
    expect(sutunTarifi(3, "sol", 2)).toBe("pencere tarafında");
    expect(sutunTarifi(3, "sag", 0)).toBe("pencere tarafında");
    expect(sutunTarifi(2, "sag", 1)).toBe("kapı tarafında");
    expect(sutunTarifi(4, "sol", 2)).toBe("kapıdan 3. sütunda");
    expect(sutunTarifi(1, "sol", 0)).toBe("");
    const d = { sutun: 3, sira: 6, kisi: 2, kapali: [] };
    expect(yerTarifi(d, "sol", "2-2-1")).toBe("pencere tarafında 3. sırada");
    expect(yerTarifi({ ...d, sutun: 1 }, "sol", "0-0-0")).toBe("1. sırada");
  });

  it("bildirim metni plan türüne göre", () => {
    expect(oturmaBildirimi("haftalik", "2026-12-21", "pencere tarafında 3. sırada"))
      .toEqual({ baslik: "Oturma planı", mesaj: "Yeni haftada (21 Aralık'tan itibaren) pencere tarafında 3. sırada oturacaksın." });
    expect(oturmaBildirimi("haftalik", "2027-10-04", "ortada 1. sırada").mesaj).toBe("Yeni haftada (4 Ekim'den itibaren) ortada 1. sırada oturacaksın.");
    expect(oturmaBildirimi("aylik", "2027-01-01", "kapı tarafında 2. sırada").mesaj).toBe("Ocak ayında kapı tarafında 2. sırada oturacaksın.");
    expect(oturmaBildirimi("sabit", null, "ortada 4. sırada", true))
      .toEqual({ baslik: "Oturma yerin değişti", mesaj: "Oturma planında ortada 4. sırada oturacaksın." });
  });
});

describe("boş yerler", () => {
  it("uzunlar son üç sıradayken boş yerler sınıfın ortasında kalmaz", () => {
    // Önizlemede görülen durum: 28 öğrenci, 35 açık yer, 5 uzun, 4 kısa.
    const ek: Record<string, OgrenciKriteri> = {};
    for (let i = 0; i < 28; i++) ek[`o${i}`] = { boy: i % 7 === 0 ? "kisa" : i % 5 === 0 ? "uzun" : "orta" };
    const a = ayar(28, { duzen: { sutun: 3, sira: 6, kisi: 2, kapali: ["5-2-1"] } }, ek);
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(28) }, tohumluRastgele(t));
      const dolu = new Set(Object.keys(s.yerlesim));
      const bos = acikYerler(a.duzen).filter((y) => !dolu.has(y));
      // 5 uzun + 7 boş yer son üç sıraya sığar; boşluk daha öne kaymaz.
      expect(bos.every((y) => yerCoz(y)!.sira >= 3)).toBe(true);
      expect(planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(28) }, s.yerlesim)).toEqual([]);
    }
  });
});

describe("oturma planı menüsü", () => {
  const bolumler = (...a: Parameters<typeof dashboardMenusu>) => dashboardMenusu(...a).map((o) => o.bolum);
  it("sınıf öğretmeni ve okul müdürü görür, branş öğretmeni ve dershane müdürü görmez", () => {
    expect(bolumler("ogretmen", "okul", "Matematik", false, "lise", false, null, undefined, false, true)).toContain("oturma-plani");
    expect(bolumler("ogretmen", "okul", "Matematik", false, "lise", false, null, undefined, false, false)).not.toContain("oturma-plani");
    expect(bolumler("mudur", "okul")).toContain("oturma-plani");
    expect(bolumler("mudur", "dershane")).not.toContain("oturma-plani");
    expect(bolumler("ogrenci", "okul")).not.toContain("oturma-plani");
  });
  it("İdare panelinde görünmez", () => {
    expect(bolumler("ogretmen", "okul", "Matematik", false, "lise", false, { yurt: false, yalnizYurt: false }, undefined, false, true)).not.toContain("oturma-plani");
  });
});

describe("tekli / ikili eşleme", () => {
  const es = (a: string, b: string): Record<string, OgrenciKriteri> => ({ [a]: { es: b }, [b]: { es: a } });
  const yanYana = (a: OturmaAyarlari, y: Yerlesim, x: string, z: string) => {
    const yer = (id: string) => yerCoz(Object.entries(y).find(([, o]) => o === id)![0])!;
    return yanYanaMi(a.duzen, yer(x), yer(z));
  };

  it("ikililer her kurada yan yana oturur, yeri kuradan kuraya değişir", () => {
    const a = ayar(24, {}, { ...es("o1", "o2"), ...es("o5", "o9"), ...es("o10", "o20") });
    const masalar = new Set<string>();
    for (let t = 1; t <= 8; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(24) }, tohumluRastgele(t));
      expect(yanYana(a, s.yerlesim, "o1", "o2")).toBe(true);
      expect(yanYana(a, s.yerlesim, "o5", "o9")).toBe(true);
      expect(yanYana(a, s.yerlesim, "o10", "o20")).toBe(true);
      expect(planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(24) }, s.yerlesim)).toEqual([]);
      masalar.add(masa(s.yerlesim, "o1"));
    }
    expect(masalar.size).toBeGreaterThan(1);
  });

  it("haftalıkta ikili birlikte gezer: geçen haftanın masası tekrar etmez, eşler ayrılmaz", () => {
    const a = ayar(24, {}, es("o3", "o4"));
    const ogr = ogrenciler(24);
    const gecmis: Yerlesim[] = [];
    for (let h = 0; h < 4; h++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogr, gecmis }, tohumluRastgele(100 + h));
      expect(yanYana(a, s.yerlesim, "o3", "o4")).toBe(true);
      if (gecmis[0]) expect(sirasi(s.yerlesim, "o3")).not.toBe(sirasi(gecmis[0], "o3"));
      gecmis.unshift(s.yerlesim);
    }
  });

  it("eşlerden biri kısaysa ikili ilk iki sırada, biri uzunsa son üç sırada", () => {
    const a = ayar(24, {}, { ...es("o1", "o2"), o1: { boy: "kisa", es: "o2" }, ...es("o7", "o8"), o8: { boy: "uzun", es: "o7" } });
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(24) }, tohumluRastgele(t));
      expect(yanYana(a, s.yerlesim, "o1", "o2")).toBe(true);
      expect(sirasi(s.yerlesim, "o2")).toBeLessThan(2);
      expect(yanYana(a, s.yerlesim, "o7", "o8")).toBe(true);
      expect(sirasi(s.yerlesim, "o7")).toBeGreaterThanOrEqual(3);
    }
  });

  it("kısa ile uzun eşlenirse uzuna göre: ikili son üç sırada, öğretmen uyarılır", () => {
    const a = ayar(12, {}, { o1: { boy: "kisa", es: "o2" }, o2: { boy: "uzun", es: "o1" } });
    for (let t = 1; t <= 5; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(12) }, tohumluRastgele(t));
      expect(yanYana(a, s.yerlesim, "o1", "o2")).toBe(true);
      expect(sirasi(s.yerlesim, "o1")).toBeGreaterThanOrEqual(3);
      const u = planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(12) }, s.yerlesim);
      expect(u.some((x) => x.includes("ilk iki sırada oturmalı") || x.includes("son üç sırada oturmalı"))).toBe(false);
    }
    expect(kapasiteUyarilari(a, ogrenciler(12)).some((u) => u.includes("ikisi birlikte son üç sırada"))).toBe(true);
  });

  it("uzun ile sağlık nedeniyle önde oturan eşlenirse ikili önde", () => {
    const a = ayar(12, {}, { o1: { boy: "orta", on: true, es: "o2" }, o2: { boy: "uzun", es: "o1" } });
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(12) }, tohumluRastgele(2));
    expect(sirasi(s.yerlesim, "o2")).toBeLessThan(2);
    expect(kapasiteUyarilari(a, ogrenciler(12)).some((u) => u.includes("ikisi birlikte ilk iki sırada"))).toBe(true);
  });

  it("sırada tek kişi oturuyorsa ikili yan yana iki sıraya konur", () => {
    const a = ayar(12, { duzen: { sutun: 4, sira: 4, kisi: 1, kapali: [] } }, es("o0", "o11"));
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(12) }, tohumluRastgele(9));
    expect(yanYana(a, s.yerlesim, "o0", "o11")).toBe(true);
  });

  it("eşi sabit olan öğrenci sabit eşinin yanına gelir", () => {
    const a = ayar(20, {}, { o4: { es: "o5", sabit: "2-1-0" }, o5: { es: "o4" } });
    const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(20) }, tohumluRastgele(4));
    expect(s.yerlesim["2-1-0"]).toBe("o4");
    expect(s.yerlesim["2-1-1"]).toBe("o5");
  });

  it("tek taraflı, sınıf dışı ya da 'yan yana oturmasın' ile çelişen eşleme yok sayılır", () => {
    const idler = new Set(ogrenciler(10).map((o) => o.id));
    expect(ikiliEsler({ kriterler: { o1: { es: "o2" } }, ayrilar: [] }, idler)).toEqual([]);
    expect(ikiliEsler({ kriterler: { o1: { es: "x9" }, x9: { es: "o1" } }, ayrilar: [] }, idler)).toEqual([]);
    expect(ikiliEsler({ kriterler: es("o1", "o2"), ayrilar: [["o2", "o1"]] }, idler)).toEqual([]);
    expect(ikiliEsler({ kriterler: es("o2", "o1"), ayrilar: [] }, idler)).toEqual([["o1", "o2"]]);
  });

  it("kayıtta eş okunur, karşılıksız eş süzülür", () => {
    const k = kriterleriOku({ o1: { boy: "orta", es: "o2" }, o2: { boy: "orta", es: "o1" }, o3: { boy: "kisa", es: "o4" }, o5: { es: "o5" } });
    expect(k.o1.es).toBe("o2");
    expect(k.o5).toBeUndefined();
    const t = kriterleriSuz(k, { sutun: 3, sira: 6, kisi: 2, kapali: [] }, new Set(["o1", "o2", "o3", "o4"]));
    expect(t.o1.es).toBe("o2");
    expect(t.o2.es).toBe("o1");
    expect(t.o3.es).toBeUndefined();
  });

  it("elle ayrılan ikili için uyarı verilir", () => {
    const a = ayar(6, {}, es("o0", "o1"));
    const y: Yerlesim = { "0-0-0": "o0", "3-2-1": "o1", "0-0-1": "o2", "1-0-0": "o3", "1-0-1": "o4", "2-0-0": "o5" };
    expect(planUyarilari({ ayarlar: a, ogrenciler: ogrenciler(6) }, y).some((u) => u.includes("ikili ama yan yana oturmuyor"))).toBe(true);
  });
});

describe("uzunların son üç sıraya dağılımı", () => {
  it("uzunlar tek sıraya toplanmaz, son üç sıraya eşit dağılır", () => {
    const ek: Record<string, OgrenciKriteri> = {};
    for (const i of [2, 5, 9, 14, 18, 23]) ek[`o${i}`] = { boy: "uzun" };
    const a = ayar(28, {}, ek);
    for (let t = 1; t <= 6; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(28) }, tohumluRastgele(t));
      const say = [3, 4, 5].map((r) => Object.keys(ek).filter((id) => sirasi(s.yerlesim, id) === r).length);
      expect(say).toEqual([2, 2, 2]);
    }
  });

  it("uzun ikilisi de dağılıma katılır, eşler yine yan yana", () => {
    const ek: Record<string, OgrenciKriteri> = { o1: { boy: "uzun", es: "o2" }, o2: { es: "o1" } };
    for (const i of [7, 11, 15, 19]) ek[`o${i}`] = { boy: "uzun" };
    const a = ayar(24, {}, ek);
    for (let t = 1; t <= 4; t++) {
      const s = kuraCek({ ayarlar: a, ogrenciler: ogrenciler(24) }, tohumluRastgele(t));
      const say = [3, 4, 5].map((r) => Object.keys(ek).filter((id) => sirasi(s.yerlesim, id) === r).length);
      expect(say).toEqual([2, 2, 2]);
      expect(masa(s.yerlesim, "o1")).toBe(masa(s.yerlesim, "o2"));
    }
  });
});
