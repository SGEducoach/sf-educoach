// "Kendi denemeni yükle": dershane karnesinden TEK deneme okuma (kullanıcı
// isteği 02.12.2026). SAF modül; PDF'ten öğe çıkarma pdfSayfaOgeleri ile.
//
// Desteklenen biçim (örnek karneler: TYT ve 11. sınıf AYT/Branş): 1. sayfada
// "Ad Soyad / Numara / Sınav Adı / Kitapçık / Sınav Tarihi / Sınıf" başlığı,
// altında "DERS SORU DOĞRU YANLIŞ BOŞ NET" tablosu. Tabloda alt dersler
// (TARİH, COĞRAFYA…) kendi bölüm satırlarından ("TYT-SOSYAL BİLİMLER") ÖNCE
// gelir; alt dersi olmayan bölüm ("TYT-TÜRKÇE", "TYT-MATEMATİK") kendisi derstir.
// Tablo "TOPLAM" satırıyla biter. Boş hücreler (0) PDF'te hiç yazılmaz; bu
// yüzden sayılar sıraya göre değil başlıktaki sütun konumuna göre okunur.
//
// Tür ders/soru dağılımından çıkarılır (kullanıcı kararı): sitedeki TYT
// dağılımına uyan karne TYT, Branş dağılımına (Türkçe/Edebiyat 30, Mat 30,
// Fen 10'ar, Tarih/Coğ 10, Felsefe/Din 5) uyan karne Branş sayılır.

import type { GenisMetin } from "@/lib/deneme-sinif-listesi";
import { dersSoruSayisi, TYT_DERSLERI } from "@/lib/types";

export interface KarneDersi { ders: string; soru: number; dogru: number; yanlis: number; bos: number; net: number }

export interface OkunanKarne {
  adSoyad: string;
  numara: string | null;
  sinavAdi: string;
  /** YYYY-AA-GG */
  tarih: string;
  sinif: string | null;
  tur: "TYT" | "BRANS";
  /** Sitedeki ders adlarıyla (Türkçe, Matematik, …), dokuz ders. */
  dersler: KarneDersi[];
  toplam: { soru: number; dogru: number; yanlis: number; net: number };
}

export type KarneOkumaSonucu = { karne: OkunanKarne; hata: null } | { karne: null; hata: string };

const NET_TOLERANSI = 0.011;
const SUTUN_TOLERANSI = 18;

interface Satir { y: number; ogeler: GenisMetin[] }
function satirlar(ogeler: GenisMetin[]): Satir[] {
  const sonuc: Satir[] = [];
  for (const o of ogeler) {
    if (!o.str.trim()) continue;
    const s = sonuc.find((r) => Math.abs(r.y - o.y) <= 2);
    if (s) s.ogeler.push(o); else sonuc.push({ y: o.y, ogeler: [o] });
  }
  for (const s of sonuc) s.ogeler.sort((a, b) => a.x - b.x);
  return sonuc.sort((a, b) => b.y - a.y);
}

const ust = (t: string) => t.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
const merkez = (o: GenisMetin) => o.x + o.w / 2;
const sayiMi = (t: string) => /^\d+(,\d+)?$/.test(t.trim());
const sayi = (t: string) => Number(t.trim().replace(",", "."));

const ETIKETLER = ["AD SOYAD", "NUMARA", "SINAV ADI", "KİTAPÇIK", "SINAV TARİHİ", "SINIF"] as const;
type Etiket = (typeof ETIKETLER)[number];

function baslikAlanlari(ogeler: GenisMetin[]): Partial<Record<Etiket, string>> {
  const etiketler = ogeler
    .map((o) => ({ o, e: ETIKETLER.find((e) => ust(o.str) === e) }))
    .filter((x): x is { o: GenisMetin; e: Etiket } => !!x.e);
  const sonuc: Partial<Record<Etiket, string>> = {};
  for (const { o, e } of etiketler) {
    // Değer: etiketin sağında, aynı satırda ya da (çok satırlı sınav adı) ±9 pt
    // içinde, bir sonraki etiket sütunundan önce.
    const sagdakiEtiket = etiketler
      .filter((x) => x.o !== o && Math.abs(x.o.y - o.y) <= 9 && x.o.x > o.x)
      .sort((a, b) => a.o.x - b.o.x)[0];
    const sinirX = sagdakiEtiket ? sagdakiEtiket.o.x - 2 : Infinity;
    const parcalar = ogeler
      .filter((d) => d !== o && !etiketler.some((x) => x.o === d) && d.str.trim()
        && d.x > o.x + o.w && d.x < sinirX && Math.abs(d.y - o.y) <= 9)
      .sort((a, b) => b.y - a.y || a.x - b.x);
    if (parcalar.length > 0) sonuc[e] = parcalar.map((d) => d.str.trim()).join(" ").replace(/\s+/g, " ").trim();
  }
  return sonuc;
}

function tarihCevir(t: string | undefined): string | null {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec((t ?? "").trim());
  if (!m) return null;
  const [g, a, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(y, a - 1, g));
  if (d.getUTCFullYear() !== y || d.getUTCMonth() !== a - 1 || d.getUTCDate() !== g) return null;
  return `${y}-${String(a).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
}

/** Karnedeki ders adını sitedeki derse çevirir; tanınmazsa null. */
export function karneDersAdi(ham: string): string | null {
  const ad = ust(ham).replace(/^(TYT|AYT)\s*-\s*/, "");
  if (/^TÜRKÇE$|^TÜRK DİLİ( VE EDEBİYATI)?$|^EDEBİYAT( ?- ?SOSYAL( BİLİMLER)?( ?-? ?1)?)?$/.test(ad)) return "Türkçe";
  if (/^MATEMATİK( ?-? ?\d)?$|^GEOMETRİ$/.test(ad)) return "Matematik";
  if (/^TARİH( ?-? ?\d)?$/.test(ad)) return "Tarih";
  if (/^COĞRAFYA( ?-? ?\d)?$/.test(ad)) return "Coğrafya";
  if (/^FELSEFE( GRUBU)?$/.test(ad)) return "Felsefe";
  if (/^DİN KÜLTÜRÜ/.test(ad)) return "Din Kültürü";
  if (ad === "FİZİK") return "Fizik";
  if (ad === "KİMYA") return "Kimya";
  if (ad === "BİYOLOJİ") return "Biyoloji";
  return null;
}

/** Karne sınav adını iki kez yazıyor: "X YAYIN TYT-1(X YAYIN TYT-1)" → "X YAYIN TYT-1". */
export function sinavAdiSadelestir(ham: string | undefined): string {
  const ad = (ham ?? "").replace(/\s+/g, " ").trim();
  const m = /^(.+?)\s*\((.+)\)$/.exec(ad);
  const sade = m && ust(m[1]) === ust(m[2]) ? m[1].trim() : ad;
  return (sade || "Dershane denemesi").slice(0, 120);
}

interface TabloSatiri { ad: string; soru: number; dogru: number; yanlis: number; bos: number | null; net: number }

export function karneyiCoz(sayfalar: GenisMetin[][]): KarneOkumaSonucu {
  const hata = (h: string): KarneOkumaSonucu => ({ karne: null, hata: h });
  const ilk = sayfalar[0] ?? [];
  const alanlar = baslikAlanlari(ilk);
  const tarih = tarihCevir(alanlar["SINAV TARİHİ"]);
  const sat = satirlar(ilk);
  const baslik = sat.find((s) => ["DERS", "SORU", "DOĞRU", "YANLIŞ", "BOŞ", "NET"].every((b) => s.ogeler.some((o) => ust(o.str) === b)));
  if (!alanlar["SINAV TARİHİ"] || !baslik) {
    return hata("Bu dosya tek bir denemenin karnesi değil ya da biçimi tanınmadı. Sınavın kendi sonuç karnesini (ders, soru, doğru, yanlış tablosu olan sayfa) yükleyin.");
  }
  if (!alanlar["AD SOYAD"]) return hata("Karnede öğrenci adı okunamadı.");
  if (!tarih) return hata("Karnedeki sınav tarihi okunamadı.");

  const sutun = (b: string) => merkez(baslik.ogeler.find((o) => ust(o.str) === b)!);
  const sutunlar = { soru: sutun("SORU"), dogru: sutun("DOĞRU"), yanlis: sutun("YANLIŞ"), bos: sutun("BOŞ"), net: sutun("NET") };
  const adSiniri = sutunlar.soru - 30;
  // Başlıkta adı olmayan ek sütunlar (sınav ortalaması gibi) da sütun sayılır ki değerleri karışmasın.
  const ekSutunlar = baslik.ogeler.filter((o) => merkez(o) > sutunlar.net + 15).map(merkez);

  const tablo: TabloSatiri[] = [];
  let toplam: TabloSatiri | null = null;
  for (const s of sat.filter((r) => r.y < baslik.y)) {
    const ad = s.ogeler.filter((o) => o.x < adSiniri).map((o) => o.str.trim()).join(" ").trim();
    if (!ad) continue;
    const hucre: Partial<Record<keyof typeof sutunlar, number>> = {};
    for (const o of s.ogeler.filter((d) => d.x >= adSiniri)) {
      if (!sayiMi(o.str)) continue;
      const m = merkez(o);
      if (ekSutunlar.some((e) => Math.abs(e - m) < Math.abs(sutunlar.net - m))) continue;
      const [anahtar, fark] = (Object.entries(sutunlar) as [keyof typeof sutunlar, number][])
        .map(([k, x]) => [k, Math.abs(x - m)] as const).sort((a, b) => a[1] - b[1])[0];
      if (fark > SUTUN_TOLERANSI) continue;
      if (hucre[anahtar] !== undefined) return hata(`Karne tablosu okunamadı (${ad}).`);
      hucre[anahtar] = sayi(o.str);
    }
    if (hucre.soru === undefined || hucre.net === undefined) {
      if (tablo.length > 0 || toplam) break; // tablo bitti
      continue;
    }
    const satir: TabloSatiri = { ad, soru: hucre.soru, dogru: hucre.dogru ?? 0, yanlis: hucre.yanlis ?? 0, bos: hucre.bos ?? null, net: hucre.net };
    if (ust(ad) === "TOPLAM") { toplam = satir; break; }
    tablo.push(satir);
  }
  if (!toplam || tablo.length === 0) return hata("Karnenin ders tablosu ya da TOPLAM satırı okunamadı.");

  // Her satırın kendi içinde tutarlılığı.
  for (const r of [...tablo, toplam]) {
    if (![r.soru, r.dogru, r.yanlis].every(Number.isInteger)) return hata(`${r.ad}: sayılar okunamadı.`);
    const bos = r.bos ?? r.soru - r.dogru - r.yanlis;
    if (bos < 0 || r.dogru + r.yanlis + bos !== r.soru) return hata(`${r.ad}: doğru + yanlış + boş soru sayısını tutmuyor.`);
    if (Math.abs(r.dogru - r.yanlis / 4 - r.net) > NET_TOLERANSI) return hata(`${r.ad}: net, doğru − yanlış/4 ile tutmuyor.`);
  }

  // Bölümler ve yapraklar: alt dersler kendi bölüm satırından önce gelir.
  const yapraklar: TabloSatiri[] = [];
  let bekleyen: TabloSatiri[] = [];
  for (const r of tablo) {
    if (/^(TYT|AYT)\s*-/.test(ust(r.ad))) {
      if (bekleyen.length > 0) {
        const t = (k: "soru" | "dogru" | "yanlis") => bekleyen.reduce((s, b) => s + b[k], 0);
        if (t("soru") !== r.soru || t("dogru") !== r.dogru || t("yanlis") !== r.yanlis) return hata(`${r.ad}: alt derslerin toplamı bölüm toplamını tutmuyor.`);
        yapraklar.push(...bekleyen);
        bekleyen = [];
      } else {
        yapraklar.push(r);
      }
    } else {
      bekleyen.push(r);
    }
  }
  if (bekleyen.length > 0) return hata("Karne tablosunda bölümü belirsiz dersler var.");
  const genel = (k: "soru" | "dogru" | "yanlis") => yapraklar.reduce((s, b) => s + b[k], 0);
  if (genel("soru") !== toplam.soru || genel("dogru") !== toplam.dogru || genel("yanlis") !== toplam.yanlis) {
    return hata("Derslerin toplamı karnenin TOPLAM satırını tutmuyor.");
  }

  // Sitedeki derslere çevir (Matematik + Geometri gibi aynı derse düşenler toplanır).
  const birlesik = new Map<string, KarneDersi>();
  for (const r of yapraklar) {
    const ders = karneDersAdi(r.ad);
    if (!ders) return hata(`Karnedeki "${r.ad}" dersi tanınmadı.`);
    const bos = r.bos ?? r.soru - r.dogru - r.yanlis;
    const m = birlesik.get(ders) ?? { ders, soru: 0, dogru: 0, yanlis: 0, bos: 0, net: 0 };
    birlesik.set(ders, { ders, soru: m.soru + r.soru, dogru: m.dogru + r.dogru, yanlis: m.yanlis + r.yanlis, bos: m.bos + bos, net: Math.round((m.net + r.net) * 100) / 100 });
  }
  const dersler = TYT_DERSLERI.map((d) => birlesik.get(d)).filter((d): d is KarneDersi => !!d);
  if (dersler.length !== birlesik.size) return hata("Karnede sitede olmayan bir ders var.");
  const uyar = (tur: "TYT" | "BRANS") => dersler.length === TYT_DERSLERI.length && dersler.every((d) => dersSoruSayisi(tur, d.ders) === d.soru);
  const tur = uyar("TYT") ? "TYT" : uyar("BRANS") ? "BRANS" : null;
  if (!tur) {
    return hata("Bu karnenin ders ve soru dağılımı TYT ya da Branş denemesine uymuyor. Şimdilik yalnız bu iki tür yüklenebiliyor.");
  }

  return {
    hata: null,
    karne: {
      adSoyad: alanlar["AD SOYAD"]!, numara: alanlar.NUMARA ?? null, sinavAdi: sinavAdiSadelestir(alanlar["SINAV ADI"]),
      tarih, sinif: alanlar.SINIF ?? null, tur, dersler,
      toplam: { soru: toplam.soru, dogru: toplam.dogru, yanlis: toplam.yanlis, net: toplam.net },
    },
  };
}
