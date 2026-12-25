import { describe, expect, it } from "vitest";
import { beyanOlcumOnerisi, konuOlcumuYeterliMi, programAciktaMi, programaUygunAdaylar } from "./konu-ad-eslesmesi";

describe("yönetici eşleştirme listesi", () => {
  it("geçtiği programlardan birinde karşılığı olmayan metin açıkta sayılır", () => {
    expect(programAciktaMi([{ konu: "A" }, { konu: null }])).toBe(true);
    expect(programAciktaMi([{ konu: "A" }])).toBe(false);
  });
  it("adaylar metnin programına göre süzülür; iki programda geçende Maarif listesi gelir", () => {
    const adaylar = [{ konu: "T", programlar: ["yks"] as const }, { konu: "M", programlar: ["maarif"] as const }];
    expect(programaUygunAdaylar(adaylar, [{ program: "yks" }]).map((a) => a.konu)).toEqual(["T"]);
    expect(programaUygunAdaylar(adaylar, [{ program: "yks" }, { program: "maarif" }]).map((a) => a.konu)).toEqual(["M"]);
    expect(programaUygunAdaylar(adaylar, [])).toHaveLength(2);
  });
});

describe("ölçüm kanıtı ve beyan önerisi", () => {
  it("tek kayıttaki yüksek doğruluğu yeterli kanıt saymaz", () => {
    expect(konuOlcumuYeterliMi(20, 0, 1)).toBe(false);
    expect(beyanOlcumOnerisi("uzak", 20, 0, 1)).toBeNull();
  });

  it("az soruya kesin yargı üretmez", () => {
    expect(konuOlcumuYeterliMi(9, 0, 3)).toBe(false);
  });

  it("yeterli ölçüm ile çelişen beyana yalnız öneri döndürür", () => {
    expect(beyanOlcumOnerisi("yakin", 4, 6, 2)).toBe("gozden_gecir");
    expect(beyanOlcumOnerisi("uzak", 8, 2, 2)).toBe("ilerleme");
    expect(beyanOlcumOnerisi("belirsiz", 8, 2, 2)).toBeNull();
  });
});
