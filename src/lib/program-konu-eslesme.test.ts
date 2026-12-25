import { describe, expect, test } from "vitest";
import veri from "./program-konu-eslesme-verisi.json";
import { konuSayaclariHesapla } from "./konu-sayaclari";
import { tasinanBeyanlar } from "./konu-hakimiyeti";
import { MUFREDAT_KONULARI, havuzKonusu, konuProgramdaMi, ogrenciKonuListesi } from "./mufredat-konulari";
import { havuzHedefleri, konuMetniniSadelestir, programKonuCozucuOlustur } from "./program-konu-eslesme";

const cozucu = programKonuCozucuOlustur(havuzHedefleri([
  { ders: "Matematik", ust_konu: "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler", alt_baslik: "Üs Kuralları Alt" },
]), []);
const PROGRAMLAR = ["yks", "maarif"] as const;

describe("hazır eşleştirme tablosu", () => {
  test("her satırın hedefi havuzda, kendi programında ve metin tek hedefe bağlı", () => {
    for (const program of PROGRAMLAR) {
      for (const tur of ["kazanim", "konu"] as const) {
        const gorulen = new Map<string, string>();
        for (const [ders, konular] of Object.entries(veri[program][tur] as Record<string, Record<string, string[]>>)) {
          for (const [konu, metinler] of Object.entries(konular)) {
            // Maarif tablosunun bazı hedefleri veritabanındaki alt başlıklardır
            // (mufredat_alt_konular); 25.12.2026'da canlı veriyle doğrulandı.
            const hedef = havuzKonusu(ders, konu);
            expect(hedef ? konuProgramdaMi(hedef, program) : program === "maarif", `${program} ${ders} › ${konu}`).toBe(true);
            for (const metin of metinler) {
              const anahtar = `${ders}|${konuMetniniSadelestir(metin)}`;
              expect(gorulen.get(anahtar) ?? konu, anahtar).toBe(konu);
              gorulen.set(anahtar, konu);
            }
          }
        }
      }
    }
  });

  test("12'nin göremediği her Maarif konusunun TYT/AYT karşılığı var (eski kayıt açıkta kalmaz)", () => {
    const acik = MUFREDAT_KONULARI.filter((k) => !cozucu.konu("yks", k.ders, k.konu)).map((k) => `${k.ders} › ${k.konu}`);
    expect(acik).toEqual([]);
  });
});

describe("programKonuCozucu", () => {
  test("aynı metin programına göre ayrı konuya gider; yazım farkı önemsizdir", () => {
    expect(cozucu.kazanim("yks", "Matematik", "TRİGONOMETRİ")?.konu).toBe("Dik Üçgen ve Trigonometri");
    expect(cozucu.kazanim("maarif", "Matematik", "TRİGONOMETRİ")?.konu).toBe("Trigonometri (Dik Üçgen, Alan, Sinüs-Kosinüs Teoremi)");
    expect(cozucu.konu("yks", "Tarih", "  MİLLİ   MÜCADELE ")?.konu).toBe("Millî Mücadele");
  });
  test("yöneticinin programa uygun kararı hazır tablodan önce gelir", () => {
    expect(cozucu.kazanim("yks", "Matematik", "ÜSLÜ SAYILAR", "Köklü Sayılar")?.konu).toBe("Köklü Sayılar");
  });
  test("yanlışlığı bilinen eski kayıt tabloyla düzelir, yöneticinin yeni kararı yine geçerlidir", () => {
    const [ders, metinler] = Object.entries(veri.yks.eski as Record<string, Record<string, string[]>>)[0];
    const [metin, eskiler] = Object.entries(metinler)[0];
    const hedef = cozucu.kazanim("yks", ders, metin)!.konu;
    expect(eskiler).not.toContain(hedef);
    expect(cozucu.kazanim("yks", ders, metin, eskiler[0])?.konu).toBe(hedef);
    const baska = MUFREDAT_KONULARI.find((k) => k.ders === ders && konuProgramdaMi(k, "yks") && k.konu !== hedef && !eskiler.includes(k.konu))!.konu;
    expect(cozucu.kazanim("yks", ders, metin, baska)?.konu).toBe(baska);
  });
  test("bilinmeyen metin, yöneticinin öteki programdaki kararının karşılığına düşer; o da yoksa açıkta kalır", () => {
    expect(cozucu.kazanim("yks", "Matematik", "Hiç görülmemiş başlık", "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler")?.konu).toBe("Temel Kavramlar ve Sayı Kümeleri");
    expect(cozucu.kazanim("yks", "Matematik", "Hiç görülmemiş başlık")).toBeNull();
    expect(cozucu.konu("maarif", "Matematik", "Branş Denemesi")).toBeNull();
  });
  test("AYT denemesindeki başlık AYT konusuna gider", () => {
    expect(cozucu.kazanim("yks", "Matematik", "TRİGONOMETRİ", null, "TYT")?.konu).toBe("Dik Üçgen ve Trigonometri");
    expect(cozucu.kazanim("yks", "Matematik", "TRİGONOMETRİ", null, "AYT")?.konu).toBe("Trigonometri");
    const denge = "ULUSLARARASI İLİŞKİLERDE DENGE STRATEJİSİ (1774-1914)";
    expect(cozucu.kazanim("yks", "Tarih", denge, null, "TYT")?.konu).toBe("Değişim Çağında Osmanlı (1683-1914)");
    expect(cozucu.kazanim("yks", "Tarih", denge, null, "AYT")?.konu).toBe("Uluslararası İlişkilerde Denge Stratejisi (1774-1914)");
  });
  test("alt başlık üst konusunun programında geçerlidir; başka dersin adı kullanılmaz", () => {
    expect(cozucu.konu("maarif", "Matematik", "Üs Kuralları Alt")?.ustKonu).toBe("Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler");
    expect(cozucu.konu("yks", "Matematik", "Üs Kuralları Alt")).toBeNull();
    expect(cozucu.konu("yks", "Kimya", "Ses Bilgisi")).toBeNull();
  });
  test("yöneticinin ad eşleştirmesi uygulanır", () => {
    const c = programKonuCozucuOlustur(havuzHedefleri([]), [{ ders: "Türkçe", kaynak_konu: "parag", hedef_konu: "Paragrafta Yapı (Paragraf Tamamlama, Giriş-Gelişme-Sonuç)" }]);
    expect(c.konu("yks", "Türkçe", "PARAG")?.konu).toBe("Paragrafta Yapı (Paragraf Tamamlama, Giriş-Gelişme-Sonuç)");
  });
});

describe("12'ye geçen öğrencinin eski kayıtları", () => {
  const beyan = (konu: string, seviye: "uzak" | "belirsiz" | "yakin", tarih: string, tekrar: "gerek_yok" | null = null) =>
    ({ ders: "Matematik", konu, hakimiyet_seviyesi: seviye, tekrar_durumu: tekrar, guncellenme_tarihi: tarih });
  const hedef = () => ({ ders: "Matematik", konu: "Üslü Sayılar" });
  test("birkaç eski beyan tek konuya düşerse en düşüğü, eşitlikte en yenisi alınır; gerek yok onayı taşınmaz", () => {
    const tasinan = tasinanBeyanlar([beyan("a", "yakin", "2026-10-03", "gerek_yok"), beyan("b", "uzak", "2026-10-01"), beyan("c", "uzak", "2026-10-02")], hedef);
    expect(tasinan.get("Matematik|Üslü Sayılar")?.konu).toBe("c");
    expect(tasinanBeyanlar([beyan("a", "yakin", "2026-10-03", "gerek_yok")], hedef).get("Matematik|Üslü Sayılar")?.tekrar_durumu).toBeNull();
    expect(tasinanBeyanlar([beyan("a", "yakin", "2026-10-03")], () => null).size).toBe(0);
  });
  test("konu sayacı öğrencinin kendi listesine göre sayar", () => {
    const liste = ogrenciKonuListesi("12", "SAY", []).filter((k) => k.ders === "Matematik");
    const sayac = konuSayaclariHesapla("yks", liste, [
      { ders: "Matematik", konu: "Üslü-Köklü Sayılar, Sayı Kümeleri, Özdeşlikler" }, { ders: "Matematik", konu: "Temel Kavramlar ve Sayı Kümeleri" }, { ders: "Matematik", konu: "Karışık" },
    ], []);
    expect(sayac).toEqual({ Matematik: { tamamlanan: 1, toplam: liste.length } });
  });
  test("alt başlığı olan ana konu paydada alt başlıklarıyla sayılır", () => {
    const altlar = ["Laiklik", "Halkçılık"].map((altBaslik) => ({ ders: "Tarih", ustKonu: "Atatürk İlkeleri", altBaslik }));
    const liste = ogrenciKonuListesi("12", "EA", altlar).filter((k) => k.konu === "Atatürk İlkeleri" || k.ustKonu);
    expect(konuSayaclariHesapla("yks", liste, [{ ders: "Tarih", konu: "Laiklik" }], altlar)).toEqual({ Tarih: { tamamlanan: 1, toplam: 2 } });
    expect(konuSayaclariHesapla("yks", liste, [{ ders: "Tarih", konu: "Atatürk İlkeleri" }], altlar)).toEqual({ Tarih: { tamamlanan: 2, toplam: 2 } });
  });
});

test("AYT Tarih ve Coğrafya başlıkları yalnız 12/mezunun eşit ağırlık ve sözel listesinde", () => {
  const yeni = ["Değişim Çağında Avrupa ve Osmanlı", "XIX ve XX. Yüzyılda Değişen Sosyo-Ekonomik Hayat",
    "Geçmişten Geleceğe Şehir ve Ekonomi", "Ekonomik Faaliyetler ve Doğal Kaynaklar"];
  const gorunen = (sinif: string, alan: "SAY" | "EA" | "SOZ") => {
    const liste = new Set(ogrenciKonuListesi(sinif, alan, []).map((k) => k.konu));
    return yeni.filter((k) => liste.has(k)).length;
  };
  expect([gorunen("12", "EA"), gorunen("12", "SOZ"), gorunen("12", "SAY"), gorunen("11", "SOZ")]).toEqual([4, 4, 0, 0]);
});
