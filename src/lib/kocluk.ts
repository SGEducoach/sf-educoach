import { tarihEkle } from "@/lib/tarih";

// Koçluğum (kullanıcı isteği 14.12.2026, migration 0193): öğretmenin en
// fazla 5 öğrenciyle yürüttüğü bireysel koçluk. Bu dosya SAF: veritabanı
// erişimi yok (bkz. kocluk-verisi.ts), yalnız doğrulama ve hesaplama.

export const KOCLUK_KAPASITESI = 5;
// "Öncesi" penceresi: koçluk başlangıcından önceki 14 gün. "Şimdi" penceresi:
// son 14 gün; koçluk daha yeni başladıysa başlangıçtan bugüne.
export const KARSILASTIRMA_GUNU = 14;

export interface KoclukGorusmesi {
  id: string;
  tarih: string;
  planaUyum: number | null;
  kazanim: string | null;
  engel: string | null;
  oncelik: string;
  egerPlani: string | null;
  guven: number | null;
  yonlendirme: boolean;
  kocNotu: string | null;
}

// Öğrenciye giden kısım: koç notu, engel ve güven gibi alanlar yok.
export interface OgrenciyeGorunenGorusme {
  tarih: string;
  oncelik: string;
  egerPlani: string | null;
}

export interface GorusmeGirdisi {
  tarih: string;
  planaUyum: string | number | null;
  kazanim: string | null;
  engel: string | null;
  oncelik: string;
  egerPlani: string | null;
  guven: string | number | null;
  yonlendirme: boolean;
  kocNotu: string | null;
}

export interface GorusmeSatiri {
  tarih: string;
  plana_uyum: number | null;
  kazanim: string | null;
  engel: string | null;
  oncelik: string;
  eger_plani: string | null;
  guven: number | null;
  yonlendirme: boolean;
  koc_notu: string | null;
}

const TARIH = /^\d{4}-\d{2}-\d{2}$/;

function metin(deger: string | null | undefined, sinir: number, ad: string): { deger: string | null; hata: string | null } {
  const temiz = (deger ?? "").trim();
  if (!temiz) return { deger: null, hata: null };
  if (temiz.length > sinir) return { deger: null, hata: `${ad} en fazla ${sinir} karakter olabilir.` };
  return { deger: temiz, hata: null };
}

function tamSayi(deger: string | number | null | undefined, alt: number, ust: number, ad: string): { deger: number | null; hata: string | null } {
  if (deger === null || deger === undefined || deger === "") return { deger: null, hata: null };
  const sayi = typeof deger === "number" ? deger : Number(String(deger).trim());
  if (!Number.isInteger(sayi) || sayi < alt || sayi > ust) return { deger: null, hata: `${ad} ${alt} ile ${ust} arasında bir tam sayı olmalı.` };
  return { deger: sayi, hata: null };
}

// Görüşme formunu doğrular; geçerliyse veritabanı satırını döndürür.
// Bugünden ileri tarihli görüşme kaydedilmez.
export function gorusmeDogrula(girdi: GorusmeGirdisi, bugun: string): { hata: string | null; satir: GorusmeSatiri | null } {
  if (!TARIH.test(girdi.tarih) || Number.isNaN(Date.parse(`${girdi.tarih}T12:00:00Z`))) return { hata: "Görüşme tarihi geçersiz.", satir: null };
  if (girdi.tarih > bugun) return { hata: "Görüşme tarihi bugünden sonra olamaz.", satir: null };
  const oncelik = (girdi.oncelik ?? "").trim();
  if (oncelik.length < 3) return { hata: "Bu haftanın önceliğini yazın (en az 3 karakter).", satir: null };
  if (oncelik.length > 200) return { hata: "Öncelik en fazla 200 karakter olabilir.", satir: null };
  const uyum = tamSayi(girdi.planaUyum, 0, 100, "Plana uyum");
  const guven = tamSayi(girdi.guven, 1, 10, "Güven");
  const kazanim = metin(girdi.kazanim, 500, "Kazanım");
  const engel = metin(girdi.engel, 500, "Engel");
  const eger = metin(girdi.egerPlani, 300, "Eğer-o zaman planı");
  const not = metin(girdi.kocNotu, 2000, "Koç notu");
  const hata = uyum.hata ?? guven.hata ?? kazanim.hata ?? engel.hata ?? eger.hata ?? not.hata;
  if (hata) return { hata, satir: null };
  return {
    hata: null,
    satir: {
      tarih: girdi.tarih, plana_uyum: uyum.deger, kazanim: kazanim.deger, engel: engel.deger,
      oncelik, eger_plani: eger.deger, guven: guven.deger, yonlendirme: !!girdi.yonlendirme, koc_notu: not.deger,
    },
  };
}

// ---------------------------------------------------------------------------
// Öncesi / sonrası

export interface CalismaKaydi { tarih: string; soru: number; dogru: number; sureDakika: number }
export interface ProgramKaydi { tarih: string; tamamlandi: boolean }
export interface DenemeKaydi { tarih: string; tur: string; net: number }

export interface OncesiSonrasiGirdisi {
  baslangic: string;
  bugun: string;
  calismalar: CalismaKaydi[];
  programlar: ProgramKaydi[];
  denemeler: DenemeKaydi[];
}

export interface PencereOzeti {
  baslangic: string;
  bitis: string;
  gunSayisi: number;
  // 7 günde kaç gün kayıt var (pencere 7'den kısaysa orantılanır).
  kayitGunuHaftada: number;
  gunlukSoru: number;
  // Doğru / toplam soru, yüzde. Soru yoksa null.
  dogruluk: number | null;
  gunlukSureDakika: number;
  // Programa eklenmiş ve günü geçmiş işlerin yüzde kaçı tamamlandı. İş yoksa null.
  planaUyum: number | null;
  planliIs: number;
}

export interface DenemeKarsilastirmasi {
  tur: string;
  oncesi: { tarih: string; net: number } | null;
  sonrasi: { tarih: string; net: number } | null;
}

export interface OncesiSonrasi {
  baslangic: string;
  gecenGun: number;
  oncesi: PencereOzeti;
  simdi: PencereOzeti;
  deneme: DenemeKarsilastirmasi | null;
}

function gunFarki(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

const yuvarla = (sayi: number, basamak = 0) => {
  const k = 10 ** basamak;
  return Math.round(sayi * k) / k;
};

function pencereOzeti(girdi: OncesiSonrasiGirdisi, baslangic: string, bitis: string): PencereOzeti {
  const gunSayisi = Math.max(1, gunFarki(baslangic, bitis) + 1);
  const icinde = (t: string) => t >= baslangic && t <= bitis;
  const kayitGunleri = new Set<string>();
  let soru = 0, dogru = 0, sure = 0;
  for (const c of girdi.calismalar) {
    if (!icinde(c.tarih)) continue;
    kayitGunleri.add(c.tarih);
    soru += c.soru;
    dogru += c.dogru;
    sure += c.sureDakika;
  }
  for (const d of girdi.denemeler) if (icinde(d.tarih)) kayitGunleri.add(d.tarih);
  // Bugünün programı henüz bitmedi: yalnız geçmiş günler sayılır.
  const planlar = girdi.programlar.filter((p) => icinde(p.tarih) && p.tarih < girdi.bugun);
  const tamamlanan = planlar.filter((p) => p.tamamlandi).length;
  return {
    baslangic, bitis, gunSayisi,
    kayitGunuHaftada: yuvarla((kayitGunleri.size / gunSayisi) * 7, 1),
    gunlukSoru: yuvarla(soru / gunSayisi),
    dogruluk: soru > 0 ? yuvarla((dogru / soru) * 100) : null,
    gunlukSureDakika: yuvarla(sure / gunSayisi),
    planaUyum: planlar.length > 0 ? yuvarla((tamamlanan / planlar.length) * 100) : null,
    planliIs: planlar.length,
  };
}

// Deneme karşılaştırması: başlangıçtan sonraki EN SON deneme ile, aynı
// türden başlangıç öncesi en son deneme. Farklı türleri (TYT ↔ AYT)
// karşılaştırmak yanıltıcı olurdu.
function denemeKarsilastir(girdi: OncesiSonrasiGirdisi): DenemeKarsilastirmasi | null {
  const sirali = [...girdi.denemeler].filter((d) => d.tarih <= girdi.bugun)
    .sort((a, b) => (a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0));
  const sonrasi = sirali.find((d) => d.tarih >= girdi.baslangic) ?? null;
  const tur = sonrasi?.tur ?? sirali.find((d) => d.tarih < girdi.baslangic)?.tur;
  if (!tur) return null;
  const oncesi = sirali.find((d) => d.tarih < girdi.baslangic && d.tur === tur) ?? null;
  return {
    tur,
    oncesi: oncesi ? { tarih: oncesi.tarih, net: yuvarla(oncesi.net, 2) } : null,
    sonrasi: sonrasi ? { tarih: sonrasi.tarih, net: yuvarla(sonrasi.net, 2) } : null,
  };
}

export function oncesiSonrasiHesapla(girdi: OncesiSonrasiGirdisi): OncesiSonrasi {
  const { baslangic, bugun } = girdi;
  const oncesi = pencereOzeti(girdi, tarihEkle(baslangic, -KARSILASTIRMA_GUNU), tarihEkle(baslangic, -1));
  const gecenGun = Math.max(0, gunFarki(baslangic, bugun) + 1);
  const simdiBaslangic = gecenGun >= KARSILASTIRMA_GUNU ? tarihEkle(bugun, -(KARSILASTIRMA_GUNU - 1)) : baslangic;
  const simdi = pencereOzeti(girdi, simdiBaslangic, bugun < baslangic ? baslangic : bugun);
  return { baslangic, gecenGun, oncesi, simdi, deneme: denemeKarsilastir(girdi) };
}

export type Degisim = "artis" | "azalis" | "ayni" | "yok";

// Hepsinde "yüksek = iyi". Küçük oynamalar (eşik altı) "aynı" sayılır.
export function degisimYonu(oncesi: number | null, simdi: number | null, esik = 0): Degisim {
  if (oncesi === null || simdi === null) return "yok";
  const fark = simdi - oncesi;
  if (Math.abs(fark) <= esik) return "ayni";
  return fark > 0 ? "artis" : "azalis";
}
