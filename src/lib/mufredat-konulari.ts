// SeFu Koç — resmi müfredat (2024 Maarif Modeli) konu listesi.
// Kaynak: kullanıcının sağladığı çerçeve programları (Coğrafya, Din Kültürü,
// Felsefe, Fizik, Kimya, Matematik, Biyoloji, Tarih 9-10-11, T.C. İnkılap
// Tarihi ve Atatürkçülük 12, Türk Dili ve Edebiyatı). Türkçe/Edebiyat için
// Maarif Modeli ayrı konu başlığı vermediğinden (tema/beceri bazlı) klasik
// ÖSYM TYT Türkçe / AYT Edebiyat konu listesi kullanıldı.
//
// İki program (kullanıcı kararı 25.12.2026): 12. sınıf ve mezun YKS'ye 2018
// programından girer → "TYT"/"AYT" etiketli konular; 9-10-11 Maarif okur →
// "N. Sınıf" etiketli konular. Aynı konu iki programda da varsa ikinci kez
// yazılmaz, Maarif kaydına `yks: true` konur (kayıt anahtarı ders+konu adıdır,
// öğrencinin eski kayıtları böylece yerinde kalır). `yalnizMaarif`: Maarif
// denemelerinin karne başlıklarından gelen, klasik TYT'de karşılığı olmayan
// Türkçe konuları. `maarifSinifi`: etiketinden önceki sınıfta da sorulan konu.
//
// Gerçek veri mufredat-konulari.json'da duruyor — hem burada (uygulama
// kodu, TS) hem scripts/preload-konu-anlatimlari.mjs'de (Node script, build
// adımı olmadan çalışır) tek kaynaktan okunuyor.
import konular from "./mufredat-konulari.json";
import type { AytAlan } from "./types";
import { TYT_DERSLERI, AYT_DERSLERI, AYT_MUFREDAT_DERSLERI } from "./types";

export interface MufredatKonusu {
  ders: string;
  konu: string;
  seviye: string;
  yks?: boolean;
  yalnizMaarif?: boolean;
  maarifSinifi?: number;
}

export const MUFREDAT_KONULARI: MufredatKonusu[] = konular;

// Maarif'le okuyan en üst sınıf. 2027-2028'de 12. sınıflar da Maarif'e geçince
// 12 yapılır; mezunlar TYT/AYT'de kalır.
export const MAARIF_SON_SINIF = 11;

export type KonuProgrami = "maarif" | "yks";

export function ogrenciProgrami(sinifSeviyesi: string | null | undefined): KonuProgrami {
  const sinif = Number(sinifSeviyesi);
  return Number.isInteger(sinif) && sinif >= 9 && sinif <= MAARIF_SON_SINIF ? "maarif" : "yks";
}

const HAVUZ = new Map(MUFREDAT_KONULARI.map((k) => [`${k.ders}|${k.konu}`, k]));
export function havuzKonusu(ders: string, konu: string): MufredatKonusu | null {
  return HAVUZ.get(`${ders}|${konu}`) ?? null;
}

export function konuProgramdaMi(konu: MufredatKonusu, program: KonuProgrami): boolean {
  const sinavEtiketli = konu.seviye === "TYT" || konu.seviye === "AYT";
  if (program === "yks") return !konu.yalnizMaarif && (konu.yks === true || sinavEtiketli);
  if (sinavEtiketli) return konu.ders === "Türkçe" || konu.ders === "Edebiyat";
  return (konu.maarifSinifi ?? konuSinifi(konu.seviye) ?? 9) <= MAARIF_SON_SINIF;
}

// Konu adı kayıtların anahtarıdır; sınav ve sınıf kapsamı yalnız seviye
// etiketinden türetilir. Hazırlık konuları 9. sınıfın parçasıdır.
export function konuSinifi(seviye: string): number | null {
  if (seviye === "Hazırlık") return 9;
  const eslesme = /^(\d+)\. Sınıf$/.exec(seviye);
  return eslesme ? Number(eslesme[1]) : null;
}

export function konuSeviyesi(seviye: string): string {
  return seviye === "Hazırlık" ? "9. Sınıf" : seviye;
}

export function konuSinifiSecenekleri(ogrenciSinifi: number, sinav: "TYT" | "AYT" | null): number[] {
  // TYT/AYT programında konular sınıfa bölünmez; sınıf süzgeci boş kalır.
  if (ogrenciProgrami(String(ogrenciSinifi)) !== "maarif") return [];
  return [9, 10, 11, 12].filter((sinif) => sinif <= ogrenciSinifi &&
    (sinav === null || (sinav === "TYT" ? sinif <= 10 : sinif >= 11)));
}

export function konuSinavi(konu: Pick<MufredatKonusu, "ders" | "seviye">): "TYT" | "AYT" {
  if (konu.seviye === "AYT" || konu.ders === "Edebiyat") return "AYT";
  if (konu.seviye === "TYT" || konu.ders === "Türkçe") return "TYT";
  return (konuSinifi(konu.seviye) ?? 9) >= 11 ? "AYT" : "TYT";
}

export function konuOgrenciyeUygunMu(
  konu: MufredatKonusu,
  sinifSeviyesi: string | null,
  aytAlan: AytAlan,
): boolean {
  const program = ogrenciProgrami(sinifSeviyesi);
  if (!konuProgramdaMi(konu, program)) return false;
  const sinif = program === "maarif" ? Number(sinifSeviyesi) : 12;
  const konuSinif = konu.maarifSinifi ?? konuSinifi(konu.seviye);
  if (konuSinif !== null && konuSinif > sinif) return false;
  // AYT Edebiyat EA/SÖZ sınıfının 11'inde de başlar (kullanıcı kararı 24.10.2026).
  if (konu.seviye === "AYT" && sinif < 11) return false;
  // `?? []`: YKS alanı boş öğrenci (ortaokul/ilkokul) çökme yapmasın (16.10.2026).
  return konuSinavi(konu) === "TYT" || (sinif >= 11 && (AYT_MUFREDAT_DERSLERI[aytAlan] ?? []).includes(konu.ders));
}

// Öğrencinin gördüğü seviye etiketi: 12/mezunda "TYT"/"AYT", 9-11'de sınıf.
export function konuGosterimSeviyesi(konu: MufredatKonusu, sinifSeviyesi: string | null): string {
  if (ogrenciProgrami(sinifSeviyesi) === "yks") return konuSinavi(konu);
  return konu.maarifSinifi ? `${konu.maarifSinifi}. Sınıf` : konuSeviyesi(konu.seviye);
}

// Öğrencinin ana konuları, gösterim sırasıyla: 12/mezunda önce TYT, sonra AYT.
export function ogrencininAnaKonulari(sinifSeviyesi: string | null, aytAlan: AytAlan): MufredatKonusu[] {
  const konular = MUFREDAT_KONULARI.filter((k) => konuOgrenciyeUygunMu(k, sinifSeviyesi, aytAlan));
  if (ogrenciProgrami(sinifSeviyesi) !== "yks") return konular;
  return [...konular.filter((k) => konuSinavi(k) === "TYT"), ...konular.filter((k) => konuSinavi(k) === "AYT")];
}

export interface OgrenciKonusu { ders: string; konu: string; seviye: string; ustKonu?: string }

// Konu seçim listesi: ana konular, ardından görünen ana konuların alt başlıkları.
export function ogrenciKonuListesi(
  sinifSeviyesi: string | null, aytAlan: AytAlan,
  altKonular: readonly { ders: string; ustKonu: string; altBaslik: string }[],
): OgrenciKonusu[] {
  const seviyeler = new Map<string, string>();
  const liste: OgrenciKonusu[] = ogrencininAnaKonulari(sinifSeviyesi, aytAlan).map((k) => {
    const seviye = konuGosterimSeviyesi(k, sinifSeviyesi);
    seviyeler.set(`${k.ders}|${k.konu}`, seviye);
    return { ders: k.ders, konu: k.konu, seviye };
  });
  const gorulen = new Set(seviyeler.keys());
  for (const alt of altKonular) {
    const seviye = seviyeler.get(`${alt.ders}|${alt.ustKonu}`);
    const anahtar = `${alt.ders}|${alt.altBaslik}`;
    if (!seviye || gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    liste.push({ ders: alt.ders, konu: alt.altBaslik, seviye, ustKonu: alt.ustKonu });
  }
  return liste;
}

const TUM_ALANLAR: AytAlan[] = ["SAY", "EA", "SOZ"];

// AYT_DERSLERI (types.ts) bazı dersleri sınav yapısına özgü alt-adlarla
// tutuyor ("Tarih-1"/"Tarih-2", "Felsefe Grubu") — müfredattaki düz ders
// adlarıyla (Tarih, Felsefe) eşleştirmek için normalize ediyoruz.
function dersAdiNormalize(ad: string): string {
  return ad.replace(/-\d$/, "").replace("Felsefe Grubu", "Felsefe");
}

// Bir dersin hangi AYT alan(lar)ına ait olduğunu döndürür. TYT_DERSLERI'ndeki
// dersler herkese ortaktır (TYT'yi SAY/EA/SÖZ fark etmeksizin tüm öğrenciler
// girer) — bu yüzden üç alana da dahil edilir. Ayrıca AYT_DERSLERI'nde o
// alana özgü olarak geçiyorsa (örn. Matematik → SAY+EA, Edebiyat → EA+SÖZ)
// zaten TYT_DERSLERI kontrolüyle kapsanmış olur; TYT_DERSLERI'nde olmayıp
// sadece belirli alan(lar)ın AYT'sinde geçen bir ders yoksa (mevcut veride
// hepsi TYT_DERSLERI'nde olduğundan) bu fonksiyon pratikte hep üç alanı da
// dönebilir — ileride TYT'de olmayan yeni bir AYT-özel ders eklenirse doğru
// şekilde daralır.
export function dersinAlanlari(ders: string): AytAlan[] {
  if ((TYT_DERSLERI as readonly string[]).includes(ders)) return TUM_ALANLAR;
  return TUM_ALANLAR.filter((alan) =>
    (AYT_DERSLERI[alan] as readonly string[]).some((d) => dersAdiNormalize(d) === ders)
  );
}

export interface MufredatKonusuAlanli extends MufredatKonusu {
  alanlar: AytAlan[];
}

// "Bütün konular SAY/EA/SÖZ'e göre etiketlenmiş" hali — her konu, hangi
// AYT alan(lar)ına ait olduğunu `alanlar` alanında taşır.
export const MUFREDAT_KONULARI_ALANLI: MufredatKonusuAlanli[] = MUFREDAT_KONULARI.map((k) => ({
  ...k,
  alanlar: dersinAlanlari(k.ders),
}));

// Seçilen alanın (TYT ortak + o alanın AYT'si) tüm konularını döndürür.
export function alanaGoreKonular(alan: AytAlan): MufredatKonusuAlanli[] {
  return MUFREDAT_KONULARI_ALANLI.filter((k) => k.alanlar.includes(alan));
}

// Öğretmenin "Ödev ver" konu listesi: lisede hedef sınıfın KENDİ konuları ve
// ALT sınıfların konuları (10. sınıfa 9. sınıf konusundan tekrar ödevi
// verilebilir — öğrenci tarafındaki konuSinifiSecenekleri ile aynı kural);
// üst sınıfın konuları gösterilmez. Ortaokulda yalnız tam eşleşen seviye.
// "TYT"/"AYT" etiketli (Türkçe/Edebiyat) ve seviyesiz konular hep listelenir.
// Havuz konularında program ayrımını ogretmenOdevKonulari yapar.
export function ogretmenOdevKonuAdayi(
  konuSeviyesiEtiketi: string | null | undefined,
  hedefSeviyeler: string[],
  ortaokul: boolean,
): boolean {
  if (hedefSeviyeler.length === 0 || !konuSeviyesiEtiketi || konuSeviyesiEtiketi === "TYT" || konuSeviyesiEtiketi === "AYT") return true;
  const tamEslesme = hedefSeviyeler.some((seviye) => konuSeviyesiEtiketi === `${seviye}. Sınıf`);
  if (ortaokul) return tamEslesme;
  const konuSinif = konuSinifi(konuSeviyesiEtiketi);
  if (konuSinif === null) return tamEslesme;
  const enUst = Math.max(0, ...hedefSeviyeler.map(Number).filter(Number.isFinite));
  return konuSinif <= enUst;
}

export interface OdevKonusu { ders: string; konu: string; seviye?: string | null; ustKonu?: string }

// Öğretmenin ödev konu listesi, hedef sınıfların programına göre: 12 → TYT/AYT,
// 9-11 → Maarif; ikisine birden ödev verilirse iki liste birlikte. Edebiyat
// başlıkları eskisi gibi her sınıfa verilebilir.
export function ogretmenOdevKonulari<T extends OdevKonusu>(konular: readonly T[], hedefSeviyeler: string[], ortaokul: boolean): T[] {
  const gorulen = new Set<string>();
  const ekle = (k: T): T[] => {
    const anahtar = `${k.ders}|${k.konu}`;
    if (gorulen.has(anahtar)) return [];
    gorulen.add(anahtar);
    return [k];
  };
  const maarifSiniflari = hedefSeviyeler.filter((s) => ogrenciProgrami(s) === "maarif");
  // 5-8 hedefi (karma kurum) TYT/AYT açmaz.
  const yksVar = hedefSeviyeler.some((s) => ogrenciProgrami(s) === "yks" && !(Number(s) < 9));
  return konular.flatMap((k) => {
    const ana = ortaokul ? null : havuzKonusu(k.ders, k.ustKonu ?? k.konu);
    if (!ana || hedefSeviyeler.length === 0) return ogretmenOdevKonuAdayi(k.seviye, hedefSeviyeler, ortaokul) ? ekle(k) : [];
    if (maarifSiniflari.length > 0 && konuProgramdaMi(ana, "maarif")
      && ogretmenOdevKonuAdayi(ana.maarifSinifi ? `${ana.maarifSinifi}. Sınıf` : ana.seviye, maarifSiniflari, false)) return ekle(k);
    return yksVar && konuProgramdaMi(ana, "yks") ? ekle({ ...k, seviye: konuSinavi(ana) }) : [];
  });
}
