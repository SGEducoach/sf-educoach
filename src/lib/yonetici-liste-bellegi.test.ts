import { expect, it } from "vitest";
import { bellekBagla, bellekOku, guncelMi, listeDegisti, listeTemizle, oturumTemizle, SURE } from "./yonetici-liste-bellegi";

function hazirla() {
  oturumTemizle();
  const b = bellekOku("oturum-a");
  bellekBagla(b, () => {})();
  b.liste = { kurum: "okul", parametre: "", zaman: 1000, veri: { tur: "yerel", liste: [], branslar: [] } };
  b.gorunum = { schoolId: "okul", rol: "ogretmen", sinifId: "", sorgu: "ışık", sayfaBoyutu: 50, sayfa: 2, brans: "Müzik" };
  b.donus = { id: "x", y: 601 };
  return b;
}

it("profil dönüşünde aynı liste ve konum korunur, beş dakikada güncelliği dolar", () => {
  const b = hazirla();
  expect(bellekOku("oturum-a")).toBe(b);
  expect(guncelMi(b, "okul", "", 1000 + SURE - 1)).toBe(true);
  expect(guncelMi(b, "okul", "", 1000 + SURE)).toBe(false);
  expect(b.donus?.y).toBe(601);
  expect(b.gorunum?.sayfa).toBe(2);
  expect(b.gorunum?.brans).toBe("Müzik");
});

it("değişiklik sonrası mevcut liste görünür kalır, yeni istek gerekir", () => {
  const b = hazirla();
  const eski = b.liste;
  listeDegisti();
  expect(guncelMi(b, "okul", "", 1100)).toBe(false);
  expect(b.liste).toBe(eski);
  expect(b.surum).toBe(1);
});

it("başka kapsam ve sonuç sayfası aynı önbelleği kullanamaz", () => {
  const b = hazirla();
  expect(guncelMi(b, "diger", "", 1100)).toBe(false);
  expect(guncelMi(b, "okul", "sayfa2", 1100)).toBe(false);
  listeTemizle(b);
  expect(b.liste).toBe(null);
  expect(b.donus).toBe(null);
  expect(b.gorunum).toBe(null);
});

it("yeni oturum önceki verileri devralmaz ve çıkışta eski referans temizlenir", () => {
  const b = hazirla();
  expect(bellekOku("oturum-b").liste).toBe(null);
  oturumTemizle();
  expect(b.liste).toBe(null);
  expect(b.gorunum).toBe(null);
  expect(bellekOku("oturum-a").liste).toBe(null);
});
