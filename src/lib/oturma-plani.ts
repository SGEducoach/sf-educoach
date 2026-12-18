// Oturma Planı (kullanıcı isteği 16.12.2026, migration 0195): sınıf
// öğretmeninin kriterlere göre kurayla hazırladığı sabit ya da haftalık plan.
//
// Bu dosya SAF: veritabanına dokunmaz, istemcide (kura önizlemesi) ve
// sunucuda (kayıt doğrulaması) aynı kurallar çalışır. Rastgelelik dışarıdan
// verilir (testlerde tohumlu üreteç).
//
// Yer anahtarı "sira-sutun-kisi" (0'dan başlar). Sıra 0 tahtaya en yakın sıra;
// sütun 0 sınıfa arkadan bakınca soldaki sıra dizisi; kişi 0 sıranın solu.
//
// BOY ZORUNLU (kullanıcı kararı 16.12.2026): plan öncesi her öğrencinin boyu
// (kısa / orta / uzun) belirlenir; eksik varsa kura çekilmez, plan kaydedilmez.
// Kısa öğrenciler İLK İKİ sırada, uzunlar SON ÜÇ sırada oturur (kullanıcı
// kararı 16.12.2026) ve bu üç sıraya dağıtılır, tek sıraya toplanmaz
// (19.12.2026). O sıraların içinde hangi yere düştüğü serbesttir: "herhangi bir kısa ve uzunun o sırada
// oturması sınırlama için yeterli". "Önde oturmalı" ayrıca sağlık (görme,
// işitme, dikkat) içindir ve kısa öğrenciden de önceliklidir.
//
// TEKLİ / İKİLİ (kullanıcı isteği 16.12.2026): kura öncesi öğrenci tekli ya da
// bir arkadaşıyla ikili eşlenir. Tekli öğrenciye bütün kurallar tek tek
// işler; ikili eşler kurada BİRLİKTE gezer: her planda aynı sırada yan yana
// (sırada tek kişi oturuyorsa yan yana iki sırada) otururlar. Eşlerden biri
// önde/arkada oturmalıysa ikili o bölgeye gider. Eşleme kriterlerde iki
// tarafa da yazılır ("es"); tek taraflı ya da "yan yana oturmasın" listesiyle
// çelişen eşleme yok sayılır.

export type CinsiyetKurali = "farketmez" | "karisik" | "ayni";
export type Cinsiyet = "kiz" | "erkek";
export type Boy = "kisa" | "orta" | "uzun";
export type PlanTuru = "sabit" | "aylik" | "haftalik";
export type KapiTarafi = "sol" | "sag";

export const PLAN_TURU_ETIKETI: Record<PlanTuru, string> = { sabit: "Sabit", aylik: "Aylık", haftalik: "Haftalık" };

export const BOY_ETIKETI: Record<Boy, string> = { kisa: "Kısa", orta: "Orta", uzun: "Uzun" };

export interface SinifDuzeni {
  sutun: number;
  sira: number;
  kisi: number;
  kapali: string[];
}

export interface OgrenciKriteri {
  boy?: Boy;
  // Sağlık nedeniyle önde oturmalı.
  on?: boolean;
  cinsiyet?: Cinsiyet | null;
  sabit?: string | null;
  // İkili eşi (liste öğrenci id). Yoksa tekli.
  es?: string | null;
}

export interface OturmaAyarlari {
  duzen: SinifDuzeni;
  cinsiyetKurali: CinsiyetKurali;
  basariDengesi: boolean;
  kriterler: Record<string, OgrenciKriteri>;
  ayrilar: [string, string][];
}

export interface KuraOgrencisi {
  id: string;
  ad: string;
  // Hesaptaki cinsiyet (öğretmenin kriteri yoksa bu kullanılır).
  cinsiyet: Cinsiyet | null;
  // Son denemelerin net ortalaması; veri yoksa null.
  basari: number | null;
}

// yer anahtarı → öğrenci (liste satırı) id
export type Yerlesim = Record<string, string>;

export const DUZEN_SINIRLARI = { sutun: [1, 6], sira: [1, 12], kisi: [1, 3] } as const;
export const VARSAYILAN_DUZEN: SinifDuzeni = { sutun: 3, sira: 6, kisi: 2, kapali: [] };
// Kısa öğrencilerin ön bölgesi ilk iki sıra, uzunların arka bölgesi son üç sıra.
export const ON_BOLGE_SIRA_SAYISI = 2;
export const ARKA_BOLGE_SIRA_SAYISI = 3;
// Haftalık kurada geriye doğru bakılan hafta sayısı.
export const GECMIS_HAFTA_SAYISI = 4;

export function yerAnahtari(sira: number, sutun: number, kisi: number): string {
  return `${sira}-${sutun}-${kisi}`;
}

export function yerCoz(anahtar: string): { sira: number; sutun: number; kisi: number } | null {
  const m = /^(\d{1,2})-(\d)-(\d)$/.exec(anahtar);
  if (!m) return null;
  return { sira: Number(m[1]), sutun: Number(m[2]), kisi: Number(m[3]) };
}

export function duzenGecerliMi(d: SinifDuzeni): boolean {
  const ici = (v: number, [a, b]: readonly [number, number]) => Number.isInteger(v) && v >= a && v <= b;
  return ici(d.sutun, DUZEN_SINIRLARI.sutun) && ici(d.sira, DUZEN_SINIRLARI.sira) && ici(d.kisi, DUZEN_SINIRLARI.kisi);
}

export function yerDuzendeMi(d: SinifDuzeni, anahtar: string): boolean {
  const y = yerCoz(anahtar);
  return !!y && y.sira < d.sira && y.sutun < d.sutun && y.kisi < d.kisi;
}

// Kullanılabilir (kapalı olmayan) bütün yerler, tahtadan arkaya doğru.
export function acikYerler(d: SinifDuzeni): string[] {
  const kapali = new Set(d.kapali);
  const yerler: string[] = [];
  for (let r = 0; r < d.sira; r++) {
    for (let c = 0; c < d.sutun; c++) {
      for (let k = 0; k < d.kisi; k++) {
        const a = yerAnahtari(r, c, k);
        if (!kapali.has(a)) yerler.push(a);
      }
    }
  }
  return yerler;
}

export function ondeMi(_d: SinifDuzeni, sira: number): boolean {
  return sira < ON_BOLGE_SIRA_SAYISI;
}

export function arkadaMi(d: SinifDuzeni, sira: number): boolean {
  return sira >= d.sira - ARKA_BOLGE_SIRA_SAYISI;
}

export function ogrenciCinsiyeti(o: KuraOgrencisi, kriter: OgrenciKriteri | undefined): Cinsiyet | null {
  return kriter?.cinsiyet ?? o.cinsiyet ?? null;
}

// Önde oturması gerekenler: sağlık nedeni ya da kısa boy.
function ondeOturmali(k: OgrenciKriteri | undefined): boolean {
  return !!k && (k.on === true || k.boy === "kisa");
}

function arkadaOturmali(k: OgrenciKriteri | undefined): boolean {
  return !!k && !ondeOturmali(k) && k.boy === "uzun";
}

// Geçerli ikili eşler: iki tarafta da yazılı, ikisi de sınıfta, "yan yana
// oturmasın" listesinde değil. Her çift bir kez, [küçük id, büyük id].
export function ikiliEsler(ayarlar: Pick<OturmaAyarlari, "kriterler" | "ayrilar">, idler: Set<string>): [string, string][] {
  const ayri = new Set(ayarlar.ayrilar.map(([a, b]) => ciftAnahtari(a, b)));
  const sonuc: [string, string][] = [];
  for (const [a, k] of Object.entries(ayarlar.kriterler)) {
    const b = k.es;
    if (!b || a >= b || !idler.has(a) || !idler.has(b)) continue;
    if (ayarlar.kriterler[b]?.es !== a || ayri.has(ciftAnahtari(a, b))) continue;
    sonuc.push([a, b]);
  }
  return sonuc;
}

// Öğrencinin oturması gereken bölge, ikili eşi hesaba katılarak. Tekli
// öğrencide sağlık/kısa önde, uzun arkada. İkilide: eşlerden biri sağlık
// nedeniyle önde oturmalıysa ikisi önde; değilse biri uzunsa ikisi arkada
// (kısa-uzun eşleşmesinde uzuna göre: kullanıcı kararı 16.12.2026); değilse
// biri kısaysa ikisi önde.
export type Bolge = "on" | "arka";
export function bolgeleriBul(ayarlar: Pick<OturmaAyarlari, "kriterler" | "ayrilar">, idler: Set<string>): Map<string, Bolge> {
  const k = ayarlar.kriterler;
  const es = new Map<string, string>();
  for (const [a, b] of ikiliEsler(ayarlar, idler)) { es.set(a, b); es.set(b, a); }
  const sonuc = new Map<string, Bolge>();
  for (const id of idler) {
    const e = es.get(id);
    if (!e) {
      if (ondeOturmali(k[id])) sonuc.set(id, "on");
      else if (arkadaOturmali(k[id])) sonuc.set(id, "arka");
      continue;
    }
    const ikisi = [k[id], k[e]];
    if (ikisi.some((x) => x?.on === true)) sonuc.set(id, "on");
    else if (ikisi.some((x) => x?.boy === "uzun")) sonuc.set(id, "arka");
    else if (ikisi.some((x) => x?.boy === "kisa")) sonuc.set(id, "on");
  }
  return sonuc;
}

// İki yer "yan yana" mı: aynı sıranın bitişik iki yeri; sırada tek kişi
// oturuyorsa aynı hizada bitişik iki sıra.
export function yanYanaMi(d: SinifDuzeni, x: { sira: number; sutun: number; kisi: number }, y: { sira: number; sutun: number; kisi: number }): boolean {
  if (x.sira !== y.sira) return false;
  if (d.kisi === 1) return Math.abs(x.sutun - y.sutun) === 1;
  return x.sutun === y.sutun && Math.abs(x.kisi - y.kisi) === 1;
}

// Boyu belirlenmemiş öğrenciler — kura ve kayıt bunlar varken yapılmaz.
export function boyuEksikOlanlar(ogrenciler: { id: string }[], kriterler: Record<string, OgrenciKriteri>): string[] {
  return ogrenciler.filter((o) => !kriterler[o.id]?.boy).map((o) => o.id);
}

// --- Ağırlıklar -----------------------------------------------------------
// Zorunlu kurallar (sağlık/boy bölgesi, yan yana oturmasın) tercih
// kurallarından (cinsiyet, başarı, haftalık dönüşüm) çok daha ağır: tercih,
// zorunluyu hiçbir zaman geçemez. Sağlık nedeniyle önde, kısa boydan önce gelir.
const A = {
  saglikOnde: 1500,
  kisaOnde: 1000,
  uzunArkada: 1000,
  ayniSira: 1000,
  ikiliAyri: 1000,
  komsu: 150,
  cinsiyet: 30,
  basari: 12,
  gecmisArkadas: [60, 30, 15, 8],
  gecmisSiraTekrari: 18,
  gecmisSiraYakin: 6,
  bosOnde: 2,
  yalnizKalan: 4,
  // Uzunlar son üç sıraya dağılsın (kullanıcı isteği 19.12.2026): payına
  // düşenden fazla ya da eksik her uzun için.
  uzunDagilim: 60,
} as const;

export interface KuraGirdisi {
  ayarlar: OturmaAyarlari;
  ogrenciler: KuraOgrencisi[];
  // Haftalık kura için önceki haftaların planları, en yeniden eskiye.
  gecmis?: Yerlesim[];
}

interface Hazirlik {
  yerler: string[];
  koordinat: Map<string, { sira: number; sutun: number; kisi: number }>;
  ogrenciIndeksi: Map<string, KuraOgrencisi>;
  sabitler: Map<string, string>; // yer → öğrenci
  ayriKume: Map<string, Set<string>>;
  esler: Map<string, string>; // ikili eşler, iki yönlü
  bolge: Map<string, Bolge>;
  gecmisArkadas: Map<string, number>; // "a|b" → ceza
  gecmisSira: Map<string, number[]>; // öğrenci → önceki haftaların sıraları
  basariMedyani: number | null;
}

function ciftAnahtari(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function sirayaGoreGrupla(yerlesim: Yerlesim): Map<string, string[]> {
  // "sira-sutun" → o sıradaki öğrenciler
  const masalar = new Map<string, string[]>();
  for (const [yer, id] of Object.entries(yerlesim)) {
    const y = yerCoz(yer);
    if (!y) continue;
    const m = `${y.sira}-${y.sutun}`;
    masalar.set(m, [...(masalar.get(m) ?? []), id]);
  }
  return masalar;
}

function hazirla({ ayarlar, ogrenciler, gecmis = [] }: KuraGirdisi): Hazirlik {
  const yerler = acikYerler(ayarlar.duzen);
  const koordinat = new Map(yerler.map((y) => [y, yerCoz(y)!]));
  const ogrenciIndeksi = new Map(ogrenciler.map((o) => [o.id, o]));

  const sabitler = new Map<string, string>();
  for (const o of ogrenciler) {
    const yer = ayarlar.kriterler[o.id]?.sabit;
    if (yer && koordinat.has(yer) && !sabitler.has(yer)) sabitler.set(yer, o.id);
  }

  const ayriKume = new Map<string, Set<string>>();
  for (const [a, b] of ayarlar.ayrilar) {
    if (!ogrenciIndeksi.has(a) || !ogrenciIndeksi.has(b) || a === b) continue;
    ayriKume.set(a, (ayriKume.get(a) ?? new Set()).add(b));
    ayriKume.set(b, (ayriKume.get(b) ?? new Set()).add(a));
  }

  const esler = new Map<string, string>();
  for (const [a, b] of ikiliEsler(ayarlar, new Set(ogrenciIndeksi.keys()))) { esler.set(a, b); esler.set(b, a); }
  const bolge = bolgeleriBul(ayarlar, new Set(ogrenciIndeksi.keys()));

  const gecmisArkadas = new Map<string, number>();
  const gecmisSira = new Map<string, number[]>();
  gecmis.slice(0, GECMIS_HAFTA_SAYISI).forEach((plan, i) => {
    for (const grup of sirayaGoreGrupla(plan).values()) {
      for (let x = 0; x < grup.length; x++) {
        for (let z = x + 1; z < grup.length; z++) {
          const k = ciftAnahtari(grup[x], grup[z]);
          gecmisArkadas.set(k, (gecmisArkadas.get(k) ?? 0) + A.gecmisArkadas[i]);
        }
      }
    }
    if (i < 2) {
      for (const [yer, id] of Object.entries(plan)) {
        const y = yerCoz(yer);
        if (y) gecmisSira.set(id, [...(gecmisSira.get(id) ?? []), y.sira]);
      }
    }
  });

  const basarilar = ogrenciler.map((o) => o.basari).filter((b): b is number => b !== null).sort((a, b) => a - b);
  const basariMedyani = basarilar.length >= 4 ? basarilar[Math.floor(basarilar.length / 2)] : null;

  return { yerler, koordinat, ogrenciIndeksi, sabitler, ayriKume, esler, bolge, gecmisArkadas, gecmisSira, basariMedyani };
}

// Bir yerleşimin toplam cezası (küçük daha iyi).
export function yerlesimCezasi(girdi: KuraGirdisi, yerlesim: Yerlesim, h: Hazirlik = hazirla(girdi)): number {
  const { ayarlar } = girdi;
  const d = ayarlar.duzen;
  let ceza = 0;
  const ogrenciYeri = new Map<string, { sira: number; sutun: number; kisi: number }>();

  for (const [yer, id] of Object.entries(yerlesim)) {
    const y = h.koordinat.get(yer);
    if (!y) continue;
    ogrenciYeri.set(id, y);
    const k = ayarlar.kriterler[id];
    const b = h.bolge.get(id);
    if (b === "on" && !ondeMi(d, y.sira)) {
      ceza += (k?.on ? A.saglikOnde : A.kisaOnde) + (y.sira - ON_BOLGE_SIRA_SAYISI + 1) * 10;
    }
    if (b === "arka" && !arkadaMi(d, y.sira)) ceza += A.uzunArkada + (d.sira - ARKA_BOLGE_SIRA_SAYISI - y.sira) * 10;
    const onceki = h.gecmisSira.get(id);
    if (onceki && !k?.sabit) {
      if (onceki[0] === y.sira) ceza += A.gecmisSiraTekrari;
      else if (Math.abs(onceki[0] - y.sira) === 1) ceza += A.gecmisSiraYakin;
      if (onceki[1] === y.sira) ceza += A.gecmisSiraTekrari / 2;
    }
  }

  // Uzunlar (ve arkada oturan ikili eşleri) son üç sıraya, sıraların açık yer
  // sayısıyla orantılı dağılsın; hepsi tek sıraya toplanmasın.
  const arkaSiralar = new Map<number, { yer: number; uzun: number }>();
  for (const yer of h.yerler) {
    const r = h.koordinat.get(yer)!.sira;
    if (!arkadaMi(d, r)) continue;
    const x = arkaSiralar.get(r) ?? { yer: 0, uzun: 0 };
    x.yer++;
    arkaSiralar.set(r, x);
  }
  let arkadaki = 0;
  for (const [id, y] of ogrenciYeri) {
    const x = h.bolge.get(id) === "arka" ? arkaSiralar.get(y.sira) : undefined;
    if (x) { x.uzun++; arkadaki++; }
  }
  if (arkadaki > 1 && arkaSiralar.size > 1) {
    const toplamYer = [...arkaSiralar.values()].reduce((t, x) => t + x.yer, 0);
    for (const x of arkaSiralar.values()) {
      const pay = (arkadaki * x.yer) / toplamYer;
      ceza += A.uzunDagilim * (Math.max(0, x.uzun - Math.ceil(pay)) + Math.max(0, Math.floor(pay) - x.uzun));
    }
  }

  // Boş yerler mümkünse arkada kalsın.
  const dolu = new Set(Object.keys(yerlesim));
  for (const yer of h.yerler) {
    // Arkadan uzaklığın karesi: ortada boş kalan sıra, arkada iki boş yerden pahalı.
    if (!dolu.has(yer)) ceza += A.bosOnde * (d.sira - 1 - h.koordinat.get(yer)!.sira) ** 2;
  }

  // Sıra (masa) içi kurallar.
  for (const grup of sirayaGoreGrupla(yerlesim).values()) {
    if (d.kisi > 1 && grup.length === 1) ceza += A.yalnizKalan;
    for (let x = 0; x < grup.length; x++) {
      for (let z = x + 1; z < grup.length; z++) {
        const a = grup[x], b = grup[z];
        if (h.ayriKume.get(a)?.has(b)) ceza += A.ayniSira;
        // İkili eşler her zaman birlikte: geçmiş, cinsiyet, başarı onlara işlemez.
        if (h.esler.get(a) === b) continue;
        ceza += h.gecmisArkadas.get(ciftAnahtari(a, b)) ?? 0;
        if (ayarlar.cinsiyetKurali !== "farketmez") {
          const ca = ogrenciCinsiyeti(h.ogrenciIndeksi.get(a)!, ayarlar.kriterler[a]);
          const cb = ogrenciCinsiyeti(h.ogrenciIndeksi.get(b)!, ayarlar.kriterler[b]);
          if (ca && cb && (ayarlar.cinsiyetKurali === "karisik" ? ca === cb : ca !== cb)) ceza += A.cinsiyet;
        }
        if (ayarlar.basariDengesi && h.basariMedyani !== null) {
          const ba = h.ogrenciIndeksi.get(a)!.basari, bb = h.ogrenciIndeksi.get(b)!.basari;
          if (ba !== null && bb !== null && (ba >= h.basariMedyani) === (bb >= h.basariMedyani)) ceza += A.basari;
        }
      }
    }
  }

  // Yan yana oturmasın: aynı sırada değilse de bitişik (aynı sıradaki komşu
  // sıra dizisi ya da hemen önü/arkası) olmasın.
  for (const [a, digerleri] of h.ayriKume) {
    const ya = ogrenciYeri.get(a);
    if (!ya) continue;
    for (const b of digerleri) {
      if (a > b) continue;
      const yb = ogrenciYeri.get(b);
      if (!yb || (ya.sira === yb.sira && ya.sutun === yb.sutun)) continue;
      const yanSira = ya.sira === yb.sira && Math.abs(ya.sutun - yb.sutun) === 1;
      const onArka = ya.sutun === yb.sutun && Math.abs(ya.sira - yb.sira) === 1;
      if (yanSira || onArka) ceza += A.komsu;
    }
  }

  // İkili eşler yan yana oturmalı.
  for (const [a, b] of h.esler) {
    if (a > b) continue;
    const ya = ogrenciYeri.get(a), yb = ogrenciYeri.get(b);
    if (ya && yb && !yanYanaMi(d, ya, yb)) ceza += A.ikiliAyri + (Math.abs(ya.sira - yb.sira) + Math.abs(ya.sutun - yb.sutun)) * 10;
  }
  return ceza;
}

export type Rastgele = () => number;

// Tohumlu üreteç (mulberry32) — testler ve tekrarlanabilir kura için.
export function tohumluRastgele(tohum: number): Rastgele {
  let t = tohum >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function karistir<T>(dizi: T[], rnd: Rastgele): T[] {
  const a = [...dizi];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface KuraSonucu {
  yerlesim: Yerlesim;
  // Yer bulunamayan öğrenciler (öğrenci sayısı açık yerden fazlaysa).
  yerlesemeyenler: string[];
  ceza: number;
}

// Kura: önce sabit yerler, sonra önde/arkada oturması gerekenler kendi
// bölgelerine (ikililer yan yana bir yer çiftine), kalanlar rastgele; ardından
// yer değiştirmelerle ceza düşürülür. Birkaç bağımsız denemenin en iyisi seçilir.
export function kuraCek(girdi: KuraGirdisi, rnd: Rastgele = Math.random, deneme = 6, adim = 3000): KuraSonucu {
  const h = hazirla(girdi);
  const k = girdi.ayarlar.kriterler;
  const d = girdi.ayarlar.duzen;
  const sabitOgrenciler = new Set(h.sabitler.values());
  const serbestYerler = h.yerler.filter((y) => !h.sabitler.has(y));
  const serbestOgrenciler = girdi.ogrenciler.map((o) => o.id).filter((id) => !sabitOgrenciler.has(id));
  const serbestSet = new Set(serbestOgrenciler);

  // Birlikte gezen ikililer: iki eş de serbestse. Eşlerden biri sabitse
  // öteki tekli gibi yerleşir, ceza onu sabit eşinin yanına çeker.
  const ikililer: [string, string][] = [];
  const ikilide = new Set<string>();
  for (const [a, b] of h.esler) {
    if (a < b && serbestSet.has(a) && serbestSet.has(b)) { ikililer.push([a, b]); ikilide.add(a); ikilide.add(b); }
  }
  const tekliler = serbestOgrenciler.filter((id) => !ikilide.has(id));
  const ikiliOnde = (c: [string, string]) => h.bolge.get(c[0]) === "on";
  const ikiliArkada = (c: [string, string]) => h.bolge.get(c[0]) === "arka";

  // Yan yana yer çiftleri (ikili yuvası) — ikililer bunlarla birlikte taşınır.
  const koord = (y: string) => h.koordinat.get(y)!;
  const yuvalar: [string, string][] = [];
  for (let i = 0; i < serbestYerler.length; i++) {
    for (let j = i + 1; j < serbestYerler.length; j++) {
      const x = serbestYerler[i], y = serbestYerler[j];
      const a = koord(x), b = koord(y);
      if (!yanYanaMi(d, a, b)) continue;
      const solda = d.kisi === 1 ? a.sutun < b.sutun : a.kisi < b.kisi;
      yuvalar.push(solda ? [x, y] : [y, x]);
    }
  }

  let enIyi: KuraSonucu | null = null;
  for (let t = 0; t < deneme; t++) {
    // Yerler önden arkaya (sıra içi rastgele).
    const sirali = karistir(serbestYerler, rnd).sort((x, y) => koord(x).sira - koord(y).sira);
    const yuvaSirali = karistir(yuvalar, rnd).sort((x, y) => koord(x[0]).sira - koord(y[0]).sira);
    const bos = new Set(sirali);
    const yerlesim: Yerlesim = Object.fromEntries(h.sabitler);
    const yerlesemeyenler: string[] = [];
    const ata = (yer: string, id: string) => { yerlesim[yer] = id; bos.delete(yer); };
    const tekYerlestir = (id: string, bastan: boolean) => {
      const yer = bastan ? sirali.find((y) => bos.has(y)) : [...sirali].reverse().find((y) => bos.has(y));
      if (yer) ata(yer, id); else yerlesemeyenler.push(id);
    };
    const ikiliYerlestir = (c: [string, string], bastan: boolean) => {
      const uygun = (yv: [string, string]) => bos.has(yv[0]) && bos.has(yv[1]);
      const yuva = bastan ? yuvaSirali.find(uygun) : [...yuvaSirali].reverse().find(uygun);
      if (!yuva) { tekYerlestir(c[0], bastan); tekYerlestir(c[1], bastan); return; }
      const [p, q] = rnd() < 0.5 ? c : [c[1], c[0]];
      ata(yuva[0], p); ata(yuva[1], q);
    };

    // Sıra: önce zorunlu bölgesi olanlar (önde: sağlık > kısa; arkada: uzun),
    // ikililer tekillerden önce (yan yana boş yer bulabilsinler); en son
    // diğerleri önden. Yer yetmezse en son gelenler yerleşemez.
    const ondeIkili = karistir(ikililer.filter(ikiliOnde), rnd);
    const arkadaIkili = karistir(ikililer.filter(ikiliArkada), rnd);
    const digerIkili = karistir(ikililer.filter((c) => !ikiliOnde(c) && !ikiliArkada(c)), rnd);
    const saglik = karistir(tekliler.filter((id) => k[id]?.on), rnd);
    const kisa = karistir(tekliler.filter((id) => !k[id]?.on && k[id]?.boy === "kisa"), rnd);
    const uzun = karistir(tekliler.filter((id) => arkadaOturmali(k[id])), rnd);
    const diger = karistir(tekliler.filter((id) => !ondeOturmali(k[id]) && !arkadaOturmali(k[id])), rnd);
    for (const c of ondeIkili) ikiliYerlestir(c, true);
    for (const id of [...saglik, ...kisa]) tekYerlestir(id, true);
    for (const c of arkadaIkili) ikiliYerlestir(c, false);
    for (const id of uzun) tekYerlestir(id, false);
    for (const c of digerIkili) ikiliYerlestir(c, true);
    for (const id of diger) tekYerlestir(id, true);

    // Tavlama: küçük cezalı geri adımlar kabul edilir (boş yerlerin arkaya
    // toplanması gibi çok adımlı düzeltmeler takılmasın); sıcaklık 8'den
    // sıfıra iner, zorunlu kural cezaları (≥1000) pratikte hiç kabul edilmez.
    // Hamle: iki yerin takası ya da (ikililer birlikte gezsin diye) iki yan
    // yana yer çiftinin takası.
    const takas = (x: string, y: string) => {
      const ox = yerlesim[x], oy = yerlesim[y];
      if (oy) yerlesim[x] = oy; else delete yerlesim[x];
      if (ox) yerlesim[y] = ox; else delete yerlesim[y];
    };
    let ceza = yerlesimCezasi(girdi, yerlesim, h);
    let enIyiYerlesim = { ...yerlesim }, enIyiCeza = ceza;
    if (sirali.length > 1) {
      for (let s = 0; s < adim && enIyiCeza > 0; s++) {
        let hamle: [string, string][];
        if (yuvalar.length > 1 && (ikililer.length > 0 ? rnd() < 0.4 : rnd() < 0.1)) {
          const i = Math.floor(rnd() * yuvalar.length);
          let j = Math.floor(rnd() * (yuvalar.length - 1));
          if (j >= i) j++;
          const yi = yuvalar[i], yj = yuvalar[j];
          if (yi.some((y) => yj.includes(y))) continue;
          hamle = rnd() < 0.5 ? [[yi[0], yj[0]], [yi[1], yj[1]]] : [[yi[0], yj[1]], [yi[1], yj[0]]];
        } else {
          const i = Math.floor(rnd() * sirali.length);
          let j = Math.floor(rnd() * (sirali.length - 1));
          if (j >= i) j++;
          hamle = [[sirali[i], sirali[j]]];
        }
        if (hamle.every(([x, y]) => !yerlesim[x] && !yerlesim[y])) continue;
        for (const [x, y] of hamle) takas(x, y);
        const yeni = yerlesimCezasi(girdi, yerlesim, h);
        const sicaklik = 8 * (1 - s / adim);
        if (yeni <= ceza || (sicaklik > 0.05 && rnd() < Math.exp(-(yeni - ceza) / sicaklik))) {
          ceza = yeni;
          if (ceza < enIyiCeza) { enIyiCeza = ceza; enIyiYerlesim = { ...yerlesim }; }
        } else {
          for (const [x, y] of [...hamle].reverse()) takas(x, y);
        }
      }
    }
    if (!enIyi || enIyiCeza < enIyi.ceza) enIyi = { yerlesim: enIyiYerlesim, yerlesemeyenler, ceza: enIyiCeza };
    if (enIyiCeza === 0) break;
  }
  return enIyi ?? { yerlesim: {}, yerlesemeyenler: serbestOgrenciler, ceza: 0 };
}

// Yer kapasitesi uyarıları — kuradan önce de gösterilir.
export function kapasiteUyarilari(ayarlar: OturmaAyarlari, ogrenciler: { id: string; ad?: string }[]): string[] {
  const d = ayarlar.duzen;
  const yerler = acikYerler(d).map((y) => yerCoz(y)!);
  const onYer = yerler.filter((y) => ondeMi(d, y.sira)).length;
  const arkaYer = yerler.filter((y) => arkadaMi(d, y.sira) && !ondeMi(d, y.sira)).length;
  const k = ayarlar.kriterler;
  const idler = new Set(ogrenciler.map((o) => o.id));
  const bolge = bolgeleriBul(ayarlar, idler);
  const onde = ogrenciler.filter((o) => bolge.get(o.id) === "on").length;
  const arkada = ogrenciler.filter((o) => bolge.get(o.id) === "arka").length;
  const ad = new Map(ogrenciler.map((o) => [o.id, o.ad ?? "Bir öğrenci"]));
  const uyarilar: string[] = [];
  for (const [a, b] of ikiliEsler(ayarlar, idler)) {
    const [uzun, diger] = k[a]?.boy === "uzun" ? [a, b] : k[b]?.boy === "uzun" ? [b, a] : [null, null];
    if (!uzun || !diger) continue;
    if (k[uzun]?.on || k[diger]?.on) {
      uyarilar.push(`${ad.get(a)} ile ${ad.get(b)} ikili: ${ad.get(uzun)} uzun boylu ama ${k[uzun]?.on ? "sağlık nedeniyle" : "eşi sağlık nedeniyle"} önde oturmalı; ikisi birlikte ilk iki sırada oturur.`);
    } else if (k[diger]?.boy === "kisa") {
      uyarilar.push(`${ad.get(a)} ile ${ad.get(b)} ikili: ${ad.get(diger)} kısa boylu ama eşi uzun; ikisi birlikte son üç sırada oturur.`);
    }
  }
  if (d.kisi === 1 && idler.size > 0 && ikiliEsler(ayarlar, idler).length > 0) {
    uyarilar.push("Sırada tek kişi oturuyor: ikililer yan yana iki sıraya konur.");
  }
  if (yerler.length < ogrenciler.length) {
    uyarilar.push(`Sınıfta ${ogrenciler.length} öğrenci var ama ${yerler.length} açık yer var. Sınıf Düzeni'nden yer ekleyin.`);
  }
  if (onde > onYer) {
    uyarilar.push(`İlk iki sırada ${onYer} yer var ama ${onde} öğrencinin orada oturması gerekiyor (kısa boylu, sağlık nedeniyle önde oturanlar ve ikili eşleri).`);
  }
  if (arkada > arkaYer) {
    uyarilar.push(`Son üç sırada ${arkaYer} yer var ama ${arkada} öğrencinin orada oturması gerekiyor (uzun boylular ve ikili eşleri).`);
  }
  return uyarilar;
}

// Planın kurallara uymayan yanları — öğretmene açıkça söylenir.
export function planUyarilari(girdi: KuraGirdisi, yerlesim: Yerlesim): string[] {
  const { ayarlar, ogrenciler } = girdi;
  const d = ayarlar.duzen;
  const ad = new Map(ogrenciler.map((o) => [o.id, o.ad]));
  const uyarilar: string[] = kapasiteUyarilari(ayarlar, ogrenciler).filter((u) => !u.startsWith("Sınıfta "));
  const yerler = new Set(acikYerler(d));
  const yeri = new Map<string, { sira: number; sutun: number; kisi: number }>();
  const bolge = bolgeleriBul(ayarlar, new Set(ogrenciler.map((o) => o.id)));
  for (const [yer, id] of Object.entries(yerlesim)) {
    if (!yerler.has(yer)) continue;
    const y = yerCoz(yer)!;
    yeri.set(id, y);
    const k = ayarlar.kriterler[id];
    const kim = ad.get(id) ?? "Bir öğrenci";
    if (k?.on && !ondeMi(d, y.sira)) uyarilar.push(`${kim} sağlık nedeniyle önde oturmalı ama ${y.sira + 1}. sırada.`);
    else if (!k?.on && k?.boy === "kisa" && bolge.get(id) === "on" && !ondeMi(d, y.sira)) uyarilar.push(`${kim} kısa boylu, ilk iki sırada oturmalı ama ${y.sira + 1}. sırada.`);
    else if (arkadaOturmali(k) && bolge.get(id) === "arka" && !arkadaMi(d, y.sira)) uyarilar.push(`${kim} uzun boylu, son üç sırada oturmalı ama ${y.sira + 1}. sırada.`);
    if (k?.sabit && k.sabit !== yer) uyarilar.push(`${kim} sabit yerinde değil.`);
  }
  const gorulen = new Set<string>();
  for (const [a, b] of ayarlar.ayrilar) {
    const ya = yeri.get(a), yb = yeri.get(b);
    const c = ciftAnahtari(a, b);
    if (!ya || !yb || gorulen.has(c)) continue;
    gorulen.add(c);
    if (ya.sira === yb.sira && ya.sutun === yb.sutun) {
      uyarilar.push(`${ad.get(a) ?? "?"} ile ${ad.get(b) ?? "?"} aynı sırada oturuyor.`);
    } else if ((ya.sira === yb.sira && Math.abs(ya.sutun - yb.sutun) === 1) || (ya.sutun === yb.sutun && Math.abs(ya.sira - yb.sira) === 1)) {
      uyarilar.push(`${ad.get(a) ?? "?"} ile ${ad.get(b) ?? "?"} bitişik oturuyor.`);
    }
  }
  for (const [a, b] of ikiliEsler(ayarlar, new Set(ogrenciler.map((o) => o.id)))) {
    const ya = yeri.get(a), yb = yeri.get(b);
    if (ya && yb && !yanYanaMi(d, ya, yb)) uyarilar.push(`${ad.get(a) ?? "?"} ile ${ad.get(b) ?? "?"} ikili ama yan yana oturmuyor.`);
  }
  const disarida = ogrenciler.filter((o) => !yeri.has(o.id));
  if (disarida.length > 0) {
    uyarilar.push(`${disarida.length} öğrenciye yer verilmedi: ${disarida.map((o) => o.ad).join(", ")}.`);
  }
  return uyarilar;
}

// Kayıt doğrulaması: yerler düzende ve açık olmalı, her öğrenci en fazla bir
// yerde, öğrenciler sınıfın listesinden olmalı.
export function yerlesimiTemizle(d: SinifDuzeni, yerlesim: unknown, gecerliIdler: Set<string>): Yerlesim | null {
  if (!yerlesim || typeof yerlesim !== "object" || Array.isArray(yerlesim)) return null;
  const kapali = new Set(d.kapali);
  const temiz: Yerlesim = {};
  const kullanilan = new Set<string>();
  for (const [yer, id] of Object.entries(yerlesim as Record<string, unknown>)) {
    if (typeof id !== "string" || !yerDuzendeMi(d, yer) || kapali.has(yer)) return null;
    if (!gecerliIdler.has(id) || kullanilan.has(id)) return null;
    kullanilan.add(id);
    temiz[yer] = id;
  }
  return temiz;
}

// Veritabanından gelen jsonb alanları güvenle okumak için.
export function kriterleriOku(ham: unknown): Record<string, OgrenciKriteri> {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) return {};
  const sonuc: Record<string, OgrenciKriteri> = {};
  for (const [id, v] of Object.entries(ham as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const k = v as Record<string, unknown>;
    const kriter: OgrenciKriteri = {};
    if (k.boy === "kisa" || k.boy === "orta" || k.boy === "uzun") kriter.boy = k.boy;
    if (k.on === true) kriter.on = true;
    if (k.cinsiyet === "kiz" || k.cinsiyet === "erkek") kriter.cinsiyet = k.cinsiyet;
    if (typeof k.sabit === "string" && yerCoz(k.sabit)) kriter.sabit = k.sabit;
    if (typeof k.es === "string" && k.es && k.es !== id) kriter.es = k.es;
    if (Object.keys(kriter).length > 0) sonuc[id] = kriter;
  }
  return sonuc;
}

export function ayrilariOku(ham: unknown): [string, string][] {
  if (!Array.isArray(ham)) return [];
  const gorulen = new Set<string>();
  const sonuc: [string, string][] = [];
  for (const c of ham) {
    if (!Array.isArray(c) || c.length !== 2 || typeof c[0] !== "string" || typeof c[1] !== "string" || c[0] === c[1]) continue;
    const k = ciftAnahtari(c[0], c[1]);
    if (gorulen.has(k)) continue;
    gorulen.add(k);
    sonuc.push([c[0], c[1]]);
  }
  return sonuc;
}

export function yerlesimiOku(ham: unknown): Yerlesim {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) return {};
  return Object.fromEntries(Object.entries(ham as Record<string, unknown>).filter(([y, id]) => typeof id === "string" && !!yerCoz(y))) as Yerlesim;
}

// Yerleşimden düzende olmayan ya da kapalı yerleri atar (düzen küçültülünce).
export function yerlesimiDuzeneUyarla(d: SinifDuzeni, yerlesim: Yerlesim): Yerlesim {
  const acik = new Set(acikYerler(d));
  return Object.fromEntries(Object.entries(yerlesim).filter(([y]) => acik.has(y)));
}

// Kriterlerde sınıfta olmayan öğrencileri ve düzende olmayan sabit yerleri ayıklar.
export function kriterleriSuz(kriterler: Record<string, OgrenciKriteri>, d: SinifDuzeni, idler: Set<string>): Record<string, OgrenciKriteri> {
  const kapali = new Set(d.kapali);
  const tutulanSabit = new Set<string>();
  const sonuc: Record<string, OgrenciKriteri> = {};
  for (const [id, k] of Object.entries(kriterler)) {
    if (!idler.has(id)) continue;
    const temiz: OgrenciKriteri = {};
    if (k.boy === "kisa" || k.boy === "orta" || k.boy === "uzun") temiz.boy = k.boy;
    if (k.on) temiz.on = true;
    if (k.cinsiyet === "kiz" || k.cinsiyet === "erkek") temiz.cinsiyet = k.cinsiyet;
    // Aynı sabit yere iki öğrenci düşmesin: ilk gelen kalır.
    if (k.sabit && yerDuzendeMi(d, k.sabit) && !kapali.has(k.sabit) && !tutulanSabit.has(k.sabit)) {
      temiz.sabit = k.sabit;
      tutulanSabit.add(k.sabit);
    }
    // İkili eş: iki tarafta da yazılı ve ikisi de sınıfta olmalı.
    if (k.es && k.es !== id && idler.has(k.es) && kriterler[k.es]?.es === id) temiz.es = k.es;
    if (Object.keys(temiz).length > 0) sonuc[id] = temiz;
  }
  return sonuc;
}

// Kayıtlı plan (veritabanından okunmuş, düzene uyarlanmamış).
export interface KayitliPlan {
  tur: PlanTuru;
  // sabit: null; aylik: ayın 1'i; haftalik: pazartesi.
  donem: string | null;
  yerlesim: Yerlesim;
  guncelleme: string;
  bildirildi: string | null;
  // Cumartesi görevi çektiyse true.
  otomatik: boolean;
}

// Bir türün, verilen dönemden ÖNCEKİ planları (en yeniden eskiye) — haftalık ve
// aylık kurada "geçen dönemin sıra arkadaşı tekrar gelmesin" için.
export function oncekiPlanlar(planlar: KayitliPlan[], tur: PlanTuru, donem: string | null): Yerlesim[] {
  if (tur === "sabit" || !donem) return [];
  return planlar.filter((p) => p.tur === tur && p.donem && p.donem < donem)
    .sort((a, b) => b.donem!.localeCompare(a.donem!)).map((p) => p.yerlesim);
}

// --- Dönemler ---------------------------------------------------------------
// Haftalık planın dönemi haftanın pazartesisi, aylık planınki ayın 1'i. Bir
// haftanın ayı, pazartesisinin ayıdır.

const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
// Ayrılma hâli (ses ve ünlü uyumu ay adına göre): "21 Aralık'tan itibaren".
const AYLARDAN = ["Ocak'tan", "Şubat'tan", "Mart'tan", "Nisan'dan", "Mayıs'tan", "Haziran'dan", "Temmuz'dan", "Ağustos'tan", "Eylül'den", "Ekim'den", "Kasım'dan", "Aralık'tan"];

function utcOglen(tarih: string): Date {
  return new Date(`${tarih}T12:00:00Z`);
}

export function gunEkle(tarih: string, gun: number): string {
  const d = utcOglen(tarih);
  d.setUTCDate(d.getUTCDate() + gun);
  return d.toISOString().slice(0, 10);
}

export function pazartesisi(tarih: string): string {
  return gunEkle(tarih, -((utcOglen(tarih).getUTCDay() + 6) % 7));
}

export function ayBasi(tarih: string): string {
  return `${tarih.slice(0, 7)}-01`;
}

export function ayEkle(ayBasiTarihi: string, ay: number): string {
  const d = utcOglen(ayBasiTarihi);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + ay);
  return d.toISOString().slice(0, 10);
}

export function donemGecerliMi(tur: PlanTuru, donem: string | null): boolean {
  if (tur === "sabit") return donem === null;
  if (!donem || !/^\d{4}-\d{2}-\d{2}$/.test(donem) || Number.isNaN(utcOglen(donem).getTime())) return false;
  if (utcOglen(donem).toISOString().slice(0, 10) !== donem) return false;
  return tur === "haftalik" ? utcOglen(donem).getUTCDay() === 1 : donem.endsWith("-01");
}

// Bir tarihin içinde bulunduğu dönem (aylıkta haftanın pazartesisinin ayı).
export function tarihinDonemi(tur: PlanTuru, tarih: string): string | null {
  if (tur === "sabit") return null;
  const pzt = pazartesisi(tarih);
  return tur === "haftalik" ? pzt : ayBasi(pzt);
}

function gunAy(tarih: string): string {
  const d = utcOglen(tarih);
  return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]}`;
}

export function donemEtiketi(tur: PlanTuru, donem: string | null): string {
  if (tur === "sabit" || !donem) return "Sabit plan";
  const d = utcOglen(donem);
  if (tur === "aylik") return `${AYLAR[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${gunAy(donem)} – ${gunAy(gunEkle(donem, 4))} haftası`;
}

// --- Öğrenciye yer tarifi -----------------------------------------------------
// Sütunlar kapıdan pencereye: "kapı tarafında", "ortada", "pencere tarafında";
// dörtten fazla sütunda aradakiler "kapıdan 2. sütunda".
export function sutunTarifi(sutunSayisi: number, kapi: KapiTarafi, sutun: number): string {
  if (sutunSayisi <= 1) return "";
  const kapidan = kapi === "sol" ? sutun : sutunSayisi - 1 - sutun;
  if (kapidan === 0) return "kapı tarafında";
  if (kapidan === sutunSayisi - 1) return "pencere tarafında";
  if (sutunSayisi === 3) return "ortada";
  return `kapıdan ${kapidan + 1}. sütunda`;
}

export function yerTarifi(d: SinifDuzeni, kapi: KapiTarafi, yer: string): string | null {
  const y = yerCoz(yer);
  if (!y) return null;
  const sutun = sutunTarifi(d.sutun, kapi, y.sutun);
  return `${sutun ? `${sutun} ` : ""}${y.sira + 1}. sırada`;
}

export function oturmaBildirimi(tur: PlanTuru, donem: string | null, tarif: string, degisiklik = false): { baslik: string; mesaj: string } {
  const baslik = degisiklik ? "Oturma yerin değişti" : "Oturma planı";
  if (tur === "haftalik" && donem) {
    const d = utcOglen(donem);
    return { baslik, mesaj: `Yeni haftada (${d.getUTCDate()} ${AYLARDAN[d.getUTCMonth()]} itibaren) ${tarif} oturacaksın.` };
  }
  if (tur === "aylik" && donem) return { baslik, mesaj: `${AYLAR[utcOglen(donem).getUTCMonth()]} ayında ${tarif} oturacaksın.` };
  return { baslik, mesaj: `Oturma planında ${tarif} oturacaksın.` };
}
