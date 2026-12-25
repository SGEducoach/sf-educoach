import { describe, expect, test } from "vitest";
import { MUFREDAT_KONULARI, konuProgramdaMi, type KonuProgrami } from "./mufredat-konulari";
import { bransKazanimBasligi, bransKazanimBasligiMi, kazanimDersiniKanoniklestir, konuOnerileri, konuOnerisi, type KonuAdayi } from "./kazanim-konu-oneri";

// Yönetici ekranı adayları metnin programına göre süzer; varsayılan Maarif.
function adaylar(ders: string, program: KonuProgrami = "maarif"): KonuAdayi[] {
  return MUFREDAT_KONULARI.filter((k) => k.ders === ders && konuProgramdaMi(k, program)).map((k) => ({ konu: k.konu, etiket: k.konu }));
}

describe("kazanimDersiniKanoniklestir", () => {
  test.each([
    ["Tarih-1", "Tarih"], ["Matematik-1", "Matematik"], ["Geometri", "Matematik"], ["Coğrafya-1", "Coğrafya"],
    ["Din Kül. ve Ahl. Bil.", "Din Kültürü"], ["Felsefe (Seçmeli)", "Felsefe"], ["Türkçe", "Türkçe"],
  ])("%s → %s", (ham, beklenen) => expect(kazanimDersiniKanoniklestir(ham)).toBe(beklenen));

  test("müfredatta olmayan ders → null", () => {
    expect(kazanimDersiniKanoniklestir("TYT Sosyal")).toBeNull();
  });

  test("Branş denemesi başlığı müfredata hiç bağlanmaz", () => {
    expect(kazanimDersiniKanoniklestir("Türkçe_Branş_Deneme")).toBeNull();
    expect(kazanimDersiniKanoniklestir("Tarih_Branş_Deneme")).toBeNull();
  });
});

describe("bransKazanimBasligi", () => {
  test.each([
    ["Türkçe", "Türkçe_Branş_Deneme"], ["Tarih-1", "Tarih_Branş_Deneme"], ["Matematik-1", "Matematik_Branş_Deneme"],
    ["Din Kül. ve Ahl. Bil.", "Din Kültürü_Branş_Deneme"], ["Felsefe (Seçmeli)", "Felsefe_Branş_Deneme"],
    ["Türkçe_Branş_Deneme", "Türkçe_Branş_Deneme"],
  ])("%s → %s", (ham, beklenen) => expect(bransKazanimBasligi(ham)).toBe(beklenen));
  test("başlık tanınır", () => {
    expect(bransKazanimBasligiMi("Fizik_Branş_Deneme")).toBe(true);
    expect(bransKazanimBasligiMi("Fizik")).toBe(false);
  });
});

describe("konuOnerisi (gerçek müfredat adaylarıyla)", () => {
  test("kısa konu adı doğru müfredat konusuna gider", () => {
    expect(konuOnerisi("OPTİK", adaylar("Fizik"))?.konu).toMatch(/Optik/);
  });
  test("yalnızca bir kelimesi tutan ilgisiz konu önerilmez (Rasyonel Sayılar ≠ Rasyonel Fonksiyonlar)", () => {
    expect(konuOnerisi("RASYONEL SAYILAR", adaylar("Matematik"))).toBeNull();
  });
  test("12'nin TYT listesinde aynı metin doğru konuya önerilir", () => {
    expect(konuOnerisi("RASYONEL SAYILAR", adaylar("Matematik", "yks"))?.konu).toBe("Rasyonel ve Ondalık Sayılar");
  });
  test("uzun kazanım cümlesi (Orbital) alt başlığa önerilir", () => {
    const altBaslik = { konu: "Periyodik sistem ve periyodik özellikler", etiket: "Kimya Bilimine Giriş, Atom Teorileri ve Periyodik Sistem › Periyodik sistem ve periyodik özellikler" };
    const o = konuOnerisi("Periyodik özelliklerin değişme eğilimlerini açıklar.", [...adaylar("Kimya"), { konu: altBaslik.konu, etiket: altBaslik.konu }]);
    expect(o?.konu).toBe(altBaslik.konu);
  });
  test("ilgisiz metin öneri üretmez", () => {
    expect(konuOnerisi("Tamamen alakasız bir cümle", adaylar("Fizik"))).toBeNull();
  });
});

// Kullanıcı geri bildirimi (25.09.2026): eşleşmeden kalan başlıklara da aday
// gösterilsin. Ek tolerans (önek eşleşmesi) ve zayıf aday listesi.
describe("konuOnerileri (zayıf adaylar)", () => {
  test("ek farkı olan başlık aday olarak gelir", () => {
    const adaylar: KonuAdayi[] = [
      { konu: "Üslü sayılar ve işlemler", etiket: "Üslü sayılar ve işlemler" },
      { konu: "Hücre organelleri ve görevleri", etiket: "Hücre organelleri ve görevleri" },
    ];
    const liste = konuOnerileri("Üslü ifadeler", adaylar);
    expect(liste[0]?.konu).toBe("Üslü sayılar ve işlemler");
    expect(liste.some((o) => o.konu.startsWith("Hücre"))).toBe(false);
  });
  test("tekil güçlü öneri davranışı değişmedi", () => {
    expect(konuOnerisi("RASYONEL SAYILAR", adaylar("Matematik"))).toBeNull();
    expect(konuOnerisi("OPTİK", adaylar("Fizik"))?.konu).toMatch(/Optik/);
  });
  test("en fazla istenen sayıda aday döner", () => {
    expect(konuOnerileri("Sayı Problemleri", adaylar("Matematik"), 2).length).toBeLessThanOrEqual(2);
  });
});
