import { describe, expect, it } from "vitest";
import { adParcalari, kisaAd, ogrenciAdiTutuyorMu } from "./veli-kayit";

describe("adParcalari", () => {
  it("Türkçe harfleri ve büyük harfi sadeleştirir", () => {
    expect(adParcalari("  ŞAHİN  Çağlar-Öz ")).toEqual(["sahin", "caglar", "oz"]);
    expect(adParcalari("İlayda")).toEqual(["ilayda"]);
  });
});

describe("ogrenciAdiTutuyorMu", () => {
  const kayit = ["Ahmet Can Yılmaz"];
  it("tam ad tutar (harf ve büyüklük farkı önemsiz)", () => {
    expect(ogrenciAdiTutuyorMu("ahmet can yilmaz", kayit)).toBe(true);
    expect(ogrenciAdiTutuyorMu("YILMAZ AHMET CAN", kayit)).toBe(true);
  });
  it("ikinci ad yazılmasa da tutar", () => expect(ogrenciAdiTutuyorMu("Ahmet Yılmaz", kayit)).toBe(true));
  it("soyadı yoksa tutmaz", () => expect(ogrenciAdiTutuyorMu("Ahmet Can", kayit)).toBe(false));
  it("tek sözcük tutmaz", () => expect(ogrenciAdiTutuyorMu("Yılmaz", kayit)).toBe(false));
  it("fazladan ya da farklı sözcük tutmaz", () => {
    expect(ogrenciAdiTutuyorMu("Ahmet Ali Yılmaz", kayit)).toBe(false);
    expect(ogrenciAdiTutuyorMu("Mehmet Yılmaz", kayit)).toBe(false);
  });
  it("kayıtlı adlardan herhangi biri yeter", () => expect(ogrenciAdiTutuyorMu("Ayşe Kaya", [null, "Ayse Kaya"])).toBe(true));
});

describe("kisaAd", () => {
  it("soyadının baş harfini bırakır", () => expect(kisaAd("Ayşe Nur kaya")).toBe("Ayşe Nur K."));
  it("tek sözcük olduğu gibi kalır", () => expect(kisaAd("Ayşe")).toBe("Ayşe"));
});
