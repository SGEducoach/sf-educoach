import { describe, expect, test } from "vitest";
import { dersKonuGruplari, seciliAnaKonu } from "./konu-liste-secimi";
import { ogrenciKonuListesi } from "./mufredat-konulari";

const altlar = [{ ders: "Matematik", ustKonu: "Türev", altBaslik: "Türev Alma Kuralları" }];

describe("konu listesi seçimi", () => {
  const gruplar = dersKonuGruplari(ogrenciKonuListesi("12", "SAY", altlar), "Matematik");

  test("yalnız seçilen dersin konuları, sınava göre gruplu gelir", () => {
    expect(gruplar.map((g) => g.baslik)).toEqual(["TYT Konuları", "AYT Konuları"]);
    expect(gruplar.flatMap((g) => g.konular).some((k) => k.konu === "Millî Mücadele")).toBe(false);
    expect(dersKonuGruplari(ogrenciKonuListesi("10", "SAY", []), "Matematik").map((g) => g.baslik))
      .toEqual(["10. Sınıf Konuları", "9. Sınıf Konuları"]);
    expect(dersKonuGruplari(ogrenciKonuListesi("12", "SAY", []), "")).toEqual([]);
  });

  test("alt başlık ana konusuyla birlikte seçili görünür; liste dışı ad seçilemez", () => {
    expect(seciliAnaKonu(gruplar, "Türev")?.altBasliklar).toEqual(["Türev Alma Kuralları"]);
    expect(seciliAnaKonu(gruplar, "Türev Alma Kuralları")?.konu).toBe("Türev");
    expect(seciliAnaKonu(gruplar, "türev karışık")).toBeNull();
    expect(seciliAnaKonu(gruplar, "")).toBeNull();
  });
});
