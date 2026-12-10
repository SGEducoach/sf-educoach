import { describe, expect, it } from "vitest";
import { denemeKarsilastirmasiOlustur, type KarsilastirmaKaydi } from "./deneme-karsilastirma";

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
