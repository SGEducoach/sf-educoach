import { expect, it } from "vitest";
import { dizinle, sayfala, type Filtre, type Ozet } from "./yonetici-arama";

const kisi: Ozet = { id: "1", ad: "Işıl İpek", kullaniciKodu: "EB-12", email: "test@okul.tr",
  okulNo: "0234", role: "ogrenci", aktif: true, brans: null, siniflar: ["a"] };
const filtre: Filtre = { sorgu: "", rol: "hepsi", siniflar: null, brans: "", sayfa: 1, boyut: 20 };

it("ilk harf, Türkçe ad, e-posta, okul numarası ve kodu düz metin olarak arar", () => {
  const d = dizinle([kisi, { ...kisi, id: "2", ad: "Ece", email: null }]);
  for (const sorgu of ["ş", "IŞIL   iPEK", "işil", "TEST@", "0234", "eb-12", "%", "xxx"]) {
    expect(sayfala(d, { ...filtre, sorgu }).toplam).toBe(
      ["%", "xxx"].includes(sorgu) ? 0 : ["0234", "eb-12"].includes(sorgu) ? 2 : 1);
  }
});

it("veli ve öğretmenin tüm sınıflarını, branşı ve mezun rolünü ayırır", () => {
  const d = dizinle([kisi, { ...kisi, id: "2", role: "veli", siniflar: ["a", "b"] },
    { ...kisi, id: "3", role: "ogretmen", siniflar: ["a", "b"], brans: "Müzik" },
    { ...kisi, id: "4", role: "mezun", siniflar: [] }]);
  expect(sayfala(d, { ...filtre, siniflar: ["b"] }).toplam).toBe(2);
  expect(sayfala(d, { ...filtre, siniflar: ["a", "b"], rol: "veli" }).toplam).toBe(1);
  expect(sayfala(d, { ...filtre, rol: "ogretmen", brans: "Fizik" }).toplam).toBe(0);
  expect(sayfala(d, { ...filtre, rol: "ogrenci" }).toplam).toBe(1);
  expect(sayfala(d, { ...filtre, rol: "mezun" }).sayfadakiler[0].id).toBe("4");
});

it("1000 sonrası sonuçları bulur ve son sayfayı sınırlar", () => {
  const d = dizinle(Array.from({ length: 2501 }, (_, i) => ({ ...kisi, id: String(i), ad: "Kişi " + i })));
  for (const boyut of [20, 50, 100]) {
    expect(sayfala(d, { ...filtre, boyut }).sayfadakiler.length).toBe(boyut);
    expect(sayfala(d, { ...filtre, boyut, sayfa: 999 }).ilkSira).toBe(2500);
  }
  expect(sayfala(d, { ...filtre, sorgu: "Kişi 2500" }).toplam).toBe(1);
});
