// Karne metni / serbest konu adı → öğrencinin PROGRAMINDAKİ konu (25.12.2026).
// 12. sınıf ve mezun TYT/AYT, 9-10-11 Maarif konularını görür (ogrenciProgrami).
// Aynı karne metni iki programda farklı konuya düşebildiği için tek sütunlu
// yönetici eşleştirmesi (kazanim_konu_eslesmeleri) tek başına yetmiyordu.
//
// Sıra: 1) yöneticinin eşleştirmesi, hedefi öğrencinin programındaysa;
// 2) aşağıdaki hazır tablo; 3) metnin kendisi programda bir konu adıysa;
// 4) yöneticinin hedefi öteki programdaysa onun bu programdaki karşılığı.
// Hiçbiri tutmazsa null döner ve metin yönetici listesinde "açık" kalır.
// Benzerlik tahmini burada KULLANILMAZ (yanlış konuya yanlış veri yazmasın).
//
// Veri dosyasındaki "eski" listesi, elle incelenip yanlış ya da genel bulunan
// kayıtlardır ("UZAY GEOMETRİ" → "Diziler" gibi). Kayıt hâlâ o yanlış değeri
// taşıyorsa tablo öne geçer; yönetici başka bir konu kaydederse o geçerlidir.
//
// Türkçede resmî Maarif programı kaynak değildir (kullanıcı kararı
// 25.12.2026): klasik TYT konuları + Maarif denemelerinin karne başlıkları.
import veri from "./program-konu-eslesme-verisi.json";
import type { KonuAdEslesmesi, KonuHedefi } from "./konu-ad-eslesmesi";
import { MUFREDAT_KONULARI, havuzKonusu, konuProgramdaMi, konuSinavi, type KonuProgrami } from "./mufredat-konulari";

type HedefTablosu = Record<string, Record<string, string[]>>;
type EskiTablosu = Record<string, Record<string, string[]>>;
interface HazirKayit { konu: string; eski: string[] }
type HazirTablo = Map<string, HazirKayit>;

// Büyük/küçük harf, kesme işareti, şapka ve tire farkları aynı başlığı ikiye
// bölmesin ("MİLLİ MÜCADELE" = "Millî Mücadele").
export function konuMetniniSadelestir(metin: string): string {
  return metin.normalize("NFKC").toLocaleLowerCase("tr-TR")
    .replace(/[’'‘`´]/g, "'")
    .replace(/â/g, "a").replace(/î/g, "i").replace(/û/g, "u")
    .replace(/\s*[-–—]\s*/g, "-").replace(/\s+/g, " ").trim();
}

const anahtarla = (ders: string, metin: string) => `${ders}|${konuMetniniSadelestir(metin)}`;

function tabloKur(hedefler: HedefTablosu, eskiler: EskiTablosu): HazirTablo {
  const tablo: HazirTablo = new Map();
  for (const [ders, konular] of Object.entries(hedefler)) {
    for (const [konu, metinler] of Object.entries(konular)) {
      for (const metin of metinler) tablo.set(anahtarla(ders, metin), { konu, eski: eskiler[ders]?.[metin] ?? [] });
    }
  }
  return tablo;
}

let hazir: Record<KonuProgrami, { kazanim: HazirTablo; konu: HazirTablo }> | null = null;
function hazirTablolar() {
  return (hazir ??= {
    yks: { kazanim: tabloKur(veri.yks.kazanim, veri.yks.eski), konu: tabloKur(veri.yks.konu, veri.yks.eski) },
    maarif: { kazanim: tabloKur(veri.maarif.kazanim, veri.maarif.eski), konu: tabloKur(veri.maarif.konu, veri.maarif.eski) },
  });
}

// "Coğrafya-1" → Coğrafya; lise dersi "Türk Dili ve Edebiyatı" iki derse ayrılır.
function dersAdaylari(ders: string): string[] {
  const sade = ders.trim().replace(/-\d+$/, "");
  return sade === "Türk Dili ve Edebiyatı" ? ["Türkçe", "Edebiyat"] : [sade];
}

// Havuzun ana konuları + verilen alt başlıklar; ana konu adı önce gelir.
export function havuzHedefleri(altKonular: readonly { ders: string; ust_konu: string; alt_baslik: string }[]): KonuHedefi[] {
  return [
    ...MUFREDAT_KONULARI.map((k) => ({ ders: k.ders, konu: k.konu, ustKonu: k.konu })),
    ...altKonular.map((a) => ({ ders: a.ders, konu: a.alt_baslik, ustKonu: a.ust_konu })),
  ];
}

export interface ProgramKonuCozucu {
  /** Karne metni. ders: müfredat ders adı; kayitliKonu: yönetici eşleştirmesi. */
  kazanim(program: KonuProgrami, ders: string, metin: string, kayitliKonu?: string | null, sinav?: "TYT" | "AYT" | null): KonuHedefi | null;
  /** Öğrencinin/öğretmenin kayıtta kullandığı konu adı. */
  konu(program: KonuProgrami, ders: string, konu: string): KonuHedefi | null;
}

// Havuzdaki ana konular üzerinden tek adın programdaki karşılığı.
let havuzCozucu: ProgramKonuCozucu | null = null;
export function programdakiKonu(program: KonuProgrami, ders: string, konu: string): KonuHedefi | null {
  return (havuzCozucu ??= programKonuCozucuOlustur(havuzHedefleri([]), [])).konu(program, ders, konu);
}

export function programKonuCozucuOlustur(
  hedefler: readonly KonuHedefi[],
  adEslesmeleri: readonly KonuAdEslesmesi[],
): ProgramKonuCozucu {
  const hedefMap: Record<KonuProgrami, Map<string, KonuHedefi>> = { yks: new Map(), maarif: new Map() };
  for (const h of hedefler) {
    const ust = havuzKonusu(h.ders, h.ustKonu);
    for (const program of ["yks", "maarif"] as const) {
      // Havuzda olmayan üst konu (kuruma özel) iki programda da geçerli sayılır.
      if (ust && !konuProgramdaMi(ust, program)) continue;
      const anahtar = anahtarla(h.ders, h.konu);
      if (!hedefMap[program].has(anahtar)) hedefMap[program].set(anahtar, h);
    }
  }
  const adMap = new Map(adEslesmeleri.map((e) => [anahtarla(e.ders, e.kaynak_konu), e.hedef_konu]));
  const onbellek = new Map<string, KonuHedefi | null>();
  const hatirla = (anahtar: string, hesapla: () => KonuHedefi | null) => {
    const once = onbellek.get(anahtar);
    if (once !== undefined) return once;
    const sonuc = hesapla();
    onbellek.set(anahtar, sonuc);
    return sonuc;
  };
  const bul = (program: KonuProgrami, ders: string, konu: string) => hedefMap[program].get(anahtarla(ders, konu)) ?? null;
  const kopru = (program: KonuProgrami, ders: string, konu: string) => {
    const kayit = hazirTablolar()[program].konu.get(anahtarla(ders, konu));
    return kayit ? bul(program, ders, kayit.konu) : null;
  };

  const tekDerste = (program: KonuProgrami, ders: string, konu: string): KonuHedefi | null => {
    const dogrudan = bul(program, ders, konu);
    if (dogrudan) return dogrudan;
    const yonetici = adMap.get(anahtarla(ders, konu));
    const kayit = hazirTablolar()[program].konu.get(anahtarla(ders, konu));
    if (yonetici && !kayit?.eski.includes(yonetici)) {
      const hedef = bul(program, ders, yonetici) ?? kopru(program, ders, yonetici);
      if (hedef) return hedef;
    }
    return kopru(program, ders, konu);
  };
  const konu = (program: KonuProgrami, ders: string, ad: string) => hatirla(`k|${program}|${ders}|${ad}`, () => {
    for (const aday of dersAdaylari(ders)) {
      const hedef = tekDerste(program, aday, ad);
      if (hedef) return hedef;
    }
    return null;
  });

  return {
    konu,
    kazanim: (program, ders, metin, kayitliKonu, sinav) =>
      hatirla(`m|${program}|${sinav ?? ""}|${ders}|${metin}|${kayitliKonu ?? ""}`, () => {
        const kayit = hazirTablolar()[program].kazanim.get(anahtarla(ders, metin));
        // Hazır tablo TYT karnelerinden çıktı; AYT denemesindeki "TRİGONOMETRİ"
        // TYT'nin dik üçgenine değil AYT konusuna gitsin.
        const aytMi = program === "yks" && sinav === "AYT";
        const sinavaUygun = (h: KonuHedefi | null) => {
          const ust = h && havuzKonusu(h.ders, h.ustKonu);
          return h && !(aytMi && ust && konuSinavi(ust) === "TYT") ? h : null;
        };
        if (aytMi) {
          const ayni = sinavaUygun(bul(program, ders, metin));
          if (ayni) return ayni;
        }
        if (kayitliKonu && !kayit?.eski.includes(kayitliKonu)) {
          const hedef = bul(program, ders, kayitliKonu);
          if (hedef) return hedef;
        }
        const hazirHedef = kayit ? sinavaUygun(bul(program, ders, kayit.konu)) : null;
        return hazirHedef ?? sinavaUygun(konu(program, ders, metin))
          ?? (kayitliKonu ? konu(program, ders, kayitliKonu) : null);
      }),
  };
}
