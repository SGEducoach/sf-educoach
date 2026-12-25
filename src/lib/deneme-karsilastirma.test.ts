import { describe, expect, it } from "vitest";
import { bransAlanNeti, denemeKarsilastirmasiOlustur, type KarsilastirmaKaydi } from "./deneme-karsilastirma";

const k = (student_id: string, class_id: string, tarih: string, net: number, yayinevi = "3D", tur = "TYT"): KarsilastirmaKaydi =>
  ({ student_id, class_id, tarih, tur, yayinevi, net });

describe("denemeKarsilastirmasiOlustur", () => {
  const kayitlar = [
    // 1. deneme: öğrenci 60, sınıfta 2. (70 > 60), okulda 3.
    k("ben", "A", "2026-10-16", 60), k("a1", "A", "2026-10-16", 70), k("a2", "A", "2026-10-16", 50),
    k("b1", "B", "2026-10-16", 80),
    // 2. deneme: öğrenci 65'e çıktı ama herkes daha çok yükseldi.
    k("ben", "A", "2026-11-06", 65, "Bilgi Sarmalı"), k("a1", "A", "2026-11-06", 75, "BİLGİ SARMALI"),
    k("a2", "A", "2026-11-06", 68, "bilgi sarmalı"), k("b1", "B", "2026-11-06", 90, "Bilgi Sarmalı"),
  ];

  it("kendine göre yükselişi, sınıf ve okulda gerilemeyi gösterir", () => {
    const r = denemeKarsilastirmasiOlustur("ben", "A", "12", ["TYT", "AYT"], kayitlar);
    expect(r.seviye).toBe("12");
    expect(r.turler.AYT).toBeUndefined();
    const [ilk, son] = r.turler.TYT!;
    expect(ilk).toMatchObject({ tarih: "2026-10-16", yayinevi: "3D", net: 60, oncekiFark: null,
      sinif: { ortalama: 60, sira: 2, kisi: 3 }, okul: { ortalama: 65, sira: 3, kisi: 4 } });
    // Yayınevi farklı yazılsa da aynı deneme sayılır.
    expect(son).toMatchObject({ net: 65, oncekiFark: 5,
      sinif: { ortalama: 69.33, sira: 3, kisi: 3 }, okul: { ortalama: 74.5, sira: 4, kisi: 4 } });
  });

  it("aynı gün farklı yayınevi ayrı denemedir; tek başına girilen denemede konum yok", () => {
    const r = denemeKarsilastirmasiOlustur("ben", "A", "12", ["TYT"], [
      k("ben", "A", "2026-10-16", 60, "3D"), k("a1", "A", "2026-10-16", 70, "Limit"),
    ]);
    expect(r.turler.TYT).toHaveLength(1);
    expect(r.turler.TYT![0]).toMatchObject({ sinif: null, okul: null });
  });

  it("eşit netler aynı sırayı paylaşır", () => {
    const r = denemeKarsilastirmasiOlustur("ben", "A", "12", ["TYT"], [
      k("ben", "A", "2026-10-16", 60), k("a1", "A", "2026-10-16", 60), k("a2", "A", "2026-10-16", 40),
    ]);
    expect(r.turler.TYT![0].sinif).toEqual({ ortalama: 53.33, sira: 1, kisi: 3 });
  });
});

describe("Branş denemesi alana göre", () => {
  const d = (ders: string, dogru: number, yanlis = 0) => ({ ders, dogru, yanlis });
  const b = (id: string, sinif: string, net: number, alanNet: number | null, alan: "SAY" | "EA" | "SOZ" = "SAY"): KarsilastirmaKaydi =>
    ({ ...k(id, sinif, "2026-12-01", net, "3D", "BRANS"), alan, alanNet });

  it("alan neti yalnız alan derslerini toplar; birleşik Fen/Sosyal da sayılır", () => {
    const ayri = [d("Türkçe", 20), d("Matematik", 25, 4), d("Fizik", 8), d("Kimya", 7), d("Biyoloji", 9), d("Tarih", 5), d("Coğrafya", 4), d("Felsefe", 3), d("Din Kültürü", 2)];
    expect(bransAlanNeti("SAY", ayri)).toBe(48);
    expect(bransAlanNeti("EA", ayri)).toBe(58);
    expect(bransAlanNeti("SOZ", ayri)).toBe(34);
    const birlesik = [d("TYT Türkçe", 20), d("TYT Matematik", 24), d("TYT Fen", 24), d("TYT Sosyal", 14)];
    expect(["SAY", "EA", "SOZ"].map((a) => bransAlanNeti(a as "SAY", birlesik))).toEqual([48, 58, 34]);
    expect(bransAlanNeti("SAY", [d("Türkçe", 20)])).toBeNull();
  });

  it("yalnız alanından çözen öğrenci alana göre doğru sıraya gelir, tüm dersler değişmez", () => {
    const r = denemeKarsilastirmasiOlustur("ben", "A", "11", ["TYT", "BRANS"], [
      b("ben", "A", 55, 55), b("a1", "A", 95, 45), b("b1", "B", 100, 50),
      b("ea", "A", 90, 80, "EA"), b("bos", "A", 20, null),
    ], "SAY");
    expect(r.turler.BRANS![0]).toMatchObject({ net: 55, sinif: { sira: 3, kisi: 4 }, okul: { sira: 4, kisi: 5 } });
    expect(r.bransAlan).toMatchObject({ alan: "SAY", noktalar: [{ net: 55, sinif: { sira: 1, kisi: 2 }, okul: { sira: 1, kisi: 3, ortalama: 50 } }] });
  });

  it("9 ve 10. sınıf bütün derslerden sorumludur: alana göre seçeneği çıkmaz", () => {
    const kayitlar = [b("ben", "A", 55, 55), b("a1", "A", 95, 45)];
    for (const seviye of ["9", "10"]) {
      const r = denemeKarsilastirmasiOlustur("ben", "A", seviye, ["BRANS"], kayitlar, "SAY");
      expect(r.bransAlan).toBeNull();
      expect(r.turler.BRANS![0].sinif).toMatchObject({ sira: 2, kisi: 2 });
    }
    expect(denemeKarsilastirmasiOlustur("ben", "A", "11", ["BRANS"], kayitlar, "SAY").bransAlan).not.toBeNull();
  });

  it("alanı bilinmeyende, Branş'ı olmayan sınıfta ya da alan dersi yoksa seçenek çıkmaz", () => {
    expect(denemeKarsilastirmasiOlustur("ben", "A", "11", ["BRANS"], [b("ben", "A", 55, 55)]).bransAlan).toBeNull();
    expect(denemeKarsilastirmasiOlustur("ben", "A", "12", ["TYT", "AYT"], [b("ben", "A", 55, 55)], "SAY").bransAlan).toBeNull();
    expect(denemeKarsilastirmasiOlustur("ben", "A", "11", ["BRANS"], [b("ben", "A", 55, null)], "SAY").bransAlan).toBeNull();
  });
});
