// AYT kişisel karneleri (kullanıcı isteği 10.12.2026, "FEN AYT" yüklemesi).
// AYT için yapay zekâsız okuyucu yoktu; okul listesi yalnız dört birleşik
// test veriyor (Edebiyat-Sosyal-1, Sosyal-2, Matematik, Fen Bilimleri) ve
// Fen Bilimleri'nden Fizik/Kimya/Biyoloji ayrılamıyor. Aynı dosyadaki
// öğrenci başına bir sayfalık karne ise ders ders soru/doğru/yanlış/net
// veriyor; sonuçlar buradan okunur.
//
// Karne tablosu (sol blok, x < 300): "Ders | Soru | Doğru | Yanlış | Net".
// Alt dersler testin satırından ÖNCE gelir (Matematik-2, Geometri →
// Matematik). Her satırda D+Y ≤ soru ve net = D − Y/4; her testte alt
// derslerin toplamı test satırına eşit olmalı. Uymayan karne okunmaz.
import type { GenisMetin } from "@/lib/deneme-sinif-listesi";

export interface AytKarneDersi { ders: string; dogru: number; yanlis: number }

export interface AytKarneOgrencisi {
  isimHam: string;
  ogrenciNo: string;
  sinif: string;
  dersler: AytKarneDersi[];
  /** Girilen testlerin net toplamı (okul listesiyle çapraz doğrulama için). */
  toplamNet: number;
}

export interface AytKarneSonucu {
  basarili: boolean;
  hata?: string;
  ogrenciler: AytKarneOgrencisi[];
  okunamayan: { isimHam: string; ogrenciNo: string; neden: string }[];
}

const NET_TOLERANSI = 0.011;
const SOL_BLOK = 300;

interface Satir { y: number; ogeler: GenisMetin[] }
function satirlar(ogeler: GenisMetin[]): Satir[] {
  const sonuc: Satir[] = [];
  for (const o of ogeler) {
    if (!o.str.trim() || o.x >= SOL_BLOK) continue;
    const s = sonuc.find((r) => Math.abs(r.y - o.y) <= 2);
    if (s) s.ogeler.push(o); else sonuc.push({ y: o.y, ogeler: [o] });
  }
  for (const s of sonuc) s.ogeler.sort((a, b) => a.x - b.x);
  return sonuc.sort((a, b) => b.y - a.y);
}

const ust = (t: string) => t.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
const merkez = (o: GenisMetin) => o.x + o.w / 2;
const sayi = (t: string) => Number(t.trim().replace(",", "."));
const tamSayiMi = (t: string) => /^\d+$/.test(t.trim());
const ondalikMi = (t: string) => /^-?\d+(,\d+)?$/.test(t.trim());
const yuvarla = (n: number) => Math.round(n * 100) / 100;

/** Testler ve alt dersleri (karnedeki yazımla, büyük harf). */
const TESTLER: Record<string, string[]> = {
  "MATEMATİK": ["MATEMATİK-2", "GEOMETRİ"],
  "FEN BİLİMLERİ": ["FİZİK", "KİMYA", "BİYOLOJİ"],
  "EDEBİYAT-SOSYAL-1": ["TÜRKÇE", "EDEBİYAT", "TARİH-1", "COĞRAFYA-1"],
  "SOSYAL-2": ["TARİH-2", "COĞRAFYA-2", "FELSEFE", "FELSEFE GRUBU", "DİN KÜL. VE AHL. BİL.", "FELSEFE (SEÇMELİ)"],
};
const BILINEN = new Set([...Object.keys(TESTLER), ...Object.values(TESTLER).flat()]);

interface Okunan { soru: number; dogru: number; yanlis: number; net: number }

/** Karne sayfası mı: "Öğrenci | Numara | Sınıf" başlığı ve ders tablosu başlığı. */
function basliklar(s: Satir[]) {
  const ogrenciBasligi = s.find((r) => {
    const m = r.ogeler.map((o) => ust(o.str));
    return m.includes("ÖĞRENCİ") && m.includes("NUMARA") && m.includes("SINIF");
  });
  const tabloBasligi = s.find((r) => {
    const m = r.ogeler.map((o) => ust(o.str));
    return m.includes("DOĞRU") && m.includes("YANLIŞ") && m.includes("NET");
  });
  return { ogrenciBasligi, tabloBasligi };
}

function enYakin(ogeler: GenisMetin[], x: number): GenisMetin | undefined {
  let iyi: GenisMetin | undefined;
  for (const o of ogeler) if (!iyi || Math.abs(merkez(o) - x) < Math.abs(merkez(iyi) - x)) iyi = o;
  return iyi && Math.abs(merkez(iyi) - x) <= 16 ? iyi : undefined;
}

function karneSayfasiniCoz(ogeler: GenisMetin[]): { ogrenci: AytKarneOgrencisi | null; isimHam: string; ogrenciNo: string; hata: string | null } | null {
  const s = satirlar(ogeler);
  const { ogrenciBasligi, tabloBasligi } = basliklar(s);
  if (!ogrenciBasligi || !tabloBasligi) return null;

  // Öğrenci satırı: başlığın hemen altındaki, numara sütununda tam sayı olan satır.
  const numaraBasligi = ogrenciBasligi.ogeler.find((o) => ust(o.str) === "NUMARA")!;
  const sinifBasligi = ogrenciBasligi.ogeler.find((o) => ust(o.str) === "SINIF")!;
  const bilgi = s.find((r) => r.y < ogrenciBasligi.y && ogrenciBasligi.y - r.y <= 30 &&
    r.ogeler.some((o) => Math.abs(o.x - numaraBasligi.x) <= 14 && tamSayiMi(o.str)));
  if (!bilgi) return { ogrenci: null, isimHam: "", ogrenciNo: "", hata: "Öğrenci adı/numarası okunamadı." };
  const isimHam = bilgi.ogeler.filter((o) => o.x < numaraBasligi.x - 4).map((o) => o.str).join("").replace(/\s+/g, " ").trim();
  const ogrenciNo = bilgi.ogeler.find((o) => Math.abs(o.x - numaraBasligi.x) <= 14 && tamSayiMi(o.str))!.str.trim();
  const sinif = bilgi.ogeler.find((o) => o.x >= sinifBasligi.x - 4 && /\d/.test(o.str))?.str.trim() ?? "";

  // Sütun merkezleri tablo başlığından.
  const kol = (ad: string) => tabloBasligi.ogeler.find((o) => ust(o.str) === ad);
  const [kSoru, kDogru, kYanlis, kNet] = ["SORU", "DOĞRU", "YANLIŞ", "NET"].map(kol);
  if (!kDogru || !kYanlis || !kNet) return { ogrenci: null, isimHam, ogrenciNo, hata: "Ders tablosu başlığı okunamadı." };

  const okunan = new Map<string, Okunan>();
  for (const r of s) {
    if (r.y >= tabloBasligi.y) continue;
    const etiketOgeleri = r.ogeler.filter((o) => merkez(o) < (kSoru ? kSoru.x : kDogru.x) - 4);
    const etiket = ust(etiketOgeleri.map((o) => o.str).join(""));
    if (!BILINEN.has(etiket) || okunan.has(etiket)) continue;
    const sayilar = r.ogeler.filter((o) => !etiketOgeleri.includes(o));
    const soruO = kSoru ? enYakin(sayilar, merkez(kSoru)) : sayilar[0];
    const dO = enYakin(sayilar, merkez(kDogru));
    const yO = enYakin(sayilar, merkez(kYanlis));
    const nO = enYakin(sayilar, merkez(kNet));
    if (!soruO || !dO || !yO || !nO || ![soruO, dO, yO].every((o) => tamSayiMi(o.str)) || !ondalikMi(nO.str)) continue;
    okunan.set(etiket, { soru: sayi(soruO.str), dogru: sayi(dO.str), yanlis: sayi(yO.str), net: sayi(nO.str) });
  }
  if (okunan.size === 0) return { ogrenci: null, isimHam, ogrenciNo, hata: "Ders sonuçları okunamadı." };

  for (const [etiket, o] of okunan) {
    if (o.dogru + o.yanlis > o.soru) return { ogrenci: null, isimHam, ogrenciNo, hata: `${etiket}: doğru + yanlış soru sayısını aşıyor.` };
    if (Math.abs(o.dogru - o.yanlis / 4 - o.net) > NET_TOLERANSI) return { ogrenci: null, isimHam, ogrenciNo, hata: `${etiket}: net doğru/yanlışla uyuşmuyor.` };
  }

  const al = (e: string) => okunan.get(e) ?? { soru: 0, dogru: 0, yanlis: 0, net: 0 };
  const girilen = (test: string) => okunan.has(test) && al(test).dogru + al(test).yanlis > 0;
  // Alt dersler test satırıyla tutmalı.
  for (const [test, altlar] of Object.entries(TESTLER)) {
    if (!okunan.has(test)) continue;
    const t = al(test);
    const varOlan = altlar.filter((a) => okunan.has(a));
    if (varOlan.length === 0) continue;
    const toplam = varOlan.reduce((acc, a) => ({ soru: acc.soru + al(a).soru, dogru: acc.dogru + al(a).dogru, yanlis: acc.yanlis + al(a).yanlis }), { soru: 0, dogru: 0, yanlis: 0 });
    if (toplam.soru !== t.soru || toplam.dogru !== t.dogru || toplam.yanlis !== t.yanlis) {
      return { ogrenci: null, isimHam, ogrenciNo, hata: `${test}: alt derslerin toplamı test satırıyla uyuşmuyor.` };
    }
  }

  const dersler: AytKarneDersi[] = [];
  const ekle = (ders: string, ...kaynak: string[]) => {
    const dogru = kaynak.reduce((t, k) => t + al(k).dogru, 0);
    const yanlis = kaynak.reduce((t, k) => t + al(k).yanlis, 0);
    dersler.push({ ders, dogru, yanlis });
  };
  if (girilen("MATEMATİK")) ekle("Matematik", "MATEMATİK");
  if (girilen("FEN BİLİMLERİ")) { ekle("Fizik", "FİZİK"); ekle("Kimya", "KİMYA"); ekle("Biyoloji", "BİYOLOJİ"); }
  const sozel = girilen("SOSYAL-2");
  if (girilen("EDEBİYAT-SOSYAL-1")) {
    // Türkçe (6) + Edebiyat (18) = AYT Türk Dili ve Edebiyatı (24).
    ekle("Edebiyat", "TÜRKÇE", "EDEBİYAT");
    // EA'da Tarih/Coğrafya, Sözel'de Tarih-1/Coğrafya-1 (bkz. AYT_DERSLERI).
    ekle(sozel ? "Tarih-1" : "Tarih", "TARİH-1");
    ekle(sozel ? "Coğrafya-1" : "Coğrafya", "COĞRAFYA-1");
  }
  if (sozel) {
    ekle("Tarih-2", "TARİH-2");
    ekle("Coğrafya-2", "COĞRAFYA-2");
    ekle("Felsefe Grubu", "FELSEFE", "FELSEFE GRUBU");
    // Din Kültürü yerine seçmeli Felsefe çözülebilir (aynı 6 soru).
    const din = al("DİN KÜL. VE AHL. BİL.");
    ekle("Din Kültürü", din.dogru + din.yanlis > 0 ? "DİN KÜL. VE AHL. BİL." : "FELSEFE (SEÇMELİ)");
  }
  if (dersler.length === 0) return { ogrenci: null, isimHam, ogrenciNo, hata: "Karnede çözülmüş test yok." };

  const toplamNet = yuvarla(Object.keys(TESTLER).filter(girilen).reduce((t, test) => t + al(test).net, 0));
  return { ogrenci: { isimHam, ogrenciNo, sinif, dersler, toplamNet }, isimHam, ogrenciNo, hata: null };
}

/** Dosyadaki bütün AYT karnelerini okur. Karne sayfası yoksa basarili: false. */
export function aytKarneleriniCoz(sayfalar: GenisMetin[][]): AytKarneSonucu {
  const ogrenciler: AytKarneOgrencisi[] = [];
  const okunamayan: AytKarneSonucu["okunamayan"] = [];
  let karneSayfasi = 0;
  for (const sayfa of sayfalar) {
    const r = karneSayfasiniCoz(sayfa);
    if (!r) continue;
    karneSayfasi++;
    if (r.ogrenci) ogrenciler.push(r.ogrenci);
    else okunamayan.push({ isimHam: r.isimHam, ogrenciNo: r.ogrenciNo, neden: r.hata ?? "okunamadı" });
  }
  if (karneSayfasi === 0) return { basarili: false, hata: "AYT karnesi bulunamadı.", ogrenciler, okunamayan };
  // Aynı öğrencinin ikinci sayfası (devam) varsa ilk okunan esas alınır.
  const gorulen = new Set<string>();
  const tekil = ogrenciler.filter((o) => { const k = `${o.ogrenciNo}|${o.isimHam}`; if (gorulen.has(k)) return false; gorulen.add(k); return true; });
  return { basarili: tekil.length > 0, hata: tekil.length > 0 ? undefined : "Karnelerin hiçbiri okunamadı.", ogrenciler: tekil, okunamayan };
}
