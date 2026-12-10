import { describe, expect, it } from "vitest";
import { dersSonuclariniBirlestir } from "./deneme-sonucu-kaydet";

describe("dersSonuclariniBirlestir", () => {
  it("sadeleşince aynı derse düşen AYT satırlarını toplar", () => {
    expect(dersSonuclariniBirlestir([
      { ders: "Edebiyat", dogru: 8, yanlis: 2 },
      { ders: "Tarih-1", dogru: 5, yanlis: 0 }, { ders: "Coğrafya-1", dogru: 2, yanlis: 3 },
      { ders: "Tarih-2", dogru: 8, yanlis: 1 }, { ders: "Coğrafya-2", dogru: 9, yanlis: 1 },
      { ders: "Felsefe Grubu", dogru: 9, yanlis: 2 },
    ])).toEqual([
      { ders: "Edebiyat", dogru: 8, yanlis: 2 },
      { ders: "Tarih", dogru: 13, yanlis: 1 }, { ders: "Coğrafya", dogru: 11, yanlis: 4 },
      { ders: "Felsefe", dogru: 9, yanlis: 2 },
    ]);
  });
  it("tekil dersleri olduğu gibi bırakır", () => {
    expect(dersSonuclariniBirlestir([{ ders: " Matematik ", dogru: 1, yanlis: 0 }])).toEqual([{ ders: "Matematik", dogru: 1, yanlis: 0 }]);
  });
});
