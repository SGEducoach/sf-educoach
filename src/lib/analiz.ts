import type { createClient } from "@/lib/supabase/server";
import { netHesapla } from "@/lib/types";
import { denemeDersOzetiOlustur, type DenemeDersOzeti } from "@/lib/deneme-ders-ozeti";
import type { DenemeTuru, HedefeYakinlik, VerimlilikDuzeyi } from "@/lib/types";
import { TYT_DERSLERI, BRANS_DENEMESI_DERSLERI, dersSoruSayisi, dokuzOnSinifMi } from "@/lib/types";
import { bugununTarihiTR, tarihEkle } from "@/lib/tarih";
import { trendHesapla, turTrendleriniBirlestir, grafikTurleriBelirle, hizDogrulukKategorisiBelirle, hedefProjeksiyonuHesapla, makasTeshisiBelirle } from "@/lib/analiz-motoru";
import type { GrafikTuru, TrendSonucu, HizDogrulukKategorisi, RegresyonNoktasi, HedefProjeksiyonuSonucu, MakasTeshisi } from "@/lib/analiz-motoru";
import {
  CALISMA_KATSAYISI, DOGRULUK_ESIGI_CALISMA, dersTempoButcesi, olcumGecerliMi, sinavProjeksiyonu,
} from "@/lib/sinav-tempo";
import type { SinavProjeksiyonu } from "@/lib/sinav-tempo";

// Analiz Motoru Faz A2 — iki "tarih" string'i (YYYY-MM-DD) arasındaki gün
// farkı; regresyon noktalarının x eksenini (gunOffset) üretmek için.
function tarihGunFarki(tarih: string, referansTarih: string): number {
  return (new Date(tarih).getTime() - new Date(referansTarih).getTime()) / (1000 * 3600 * 24);
}

export type RaporDonemi = "bugun" | "haftalik" | "aylik" | "tum";

export const RAPOR_DONEMI_ETIKET: Record<RaporDonemi, string> = {
  tum: "Genel",
  bugun: "Bugün",
  haftalik: "Bu hafta",
  aylik: "Bu ay",
};

export interface AnalizVerisi {
  // Kullanıcı kararı (17.10.2026): 9 ve 10. sınıfların deneme grafiği ve
  // analizi yalnızca Branş denemesine dayanır; TYT/AYT ve onların hedef
  // netleri bu öğrencilerde hiç kullanılmaz. 11-12 ("yks") eskisi gibi.
  denemeKapsami: "brans" | "yks";
  // Deneme net trendi grafiğinde çizilen türler (kullanıcı kararı 13.11.2026):
  // 9-10 → Branş; 11 → TYT + Branş (öğrencinin AYT denemesi varsa AYT de);
  // 12 → TYT + AYT. Rozetler ve trend cümleleri de bu türlerle kurulur.
  grafikTurleri: GrafikTuru[];
  denemeTrend: { tarih: string; net: number; tur: DenemeTuru }[];
  konuCalismaGunluk: { tarih: string; dakika: number }[];
  soruCozumuGunluk: { tarih: string; soru: number }[];
  dersNetOrtalama: { ders: string; net: number }[];
  // Ders bazlı, tarihe göre sıralı net listesi — Analiz panelindeki ders
  // seçim dropdown'u bir ders seçince (§1) o dersin trendini göstermek için.
  dersGunlukNet: Record<string, { tarih: string; net: number }[]>;
  // Yan grafikte deneme türü başına ders ortalaması (10.12.2026): grafikTurleri
  // içinden verisi olan türler. Denemeler dönem süzgecine girmez.
  denemeDersOzeti: Partial<Record<GrafikTuru, DenemeDersOzeti>>;
  hedefeYakinlikDagilimi: Record<HedefeYakinlik, number>;
  haftalikVerimlilik: { tarih: string; puan: number; duzey: VerimlilikDuzeyi }[];
  sonDenemeNet: number | null;
  buHaftaKonuDakika: number;
  buHaftaSoru: number;
  donem: RaporDonemi;
  donemBaslangic: string | null;
  // Analiz Motoru Faz A2 — Katman 3: doğrusal regresyonla yorumlanmış net
  // trendi (genel + ders bazlı). Katman 4: ders bazlı hız-doğruluk matrisi.
  // Bkz. src/lib/analiz-motoru.ts.
  denemeTrendYonu: TrendSonucu;
  dersTrendYonu: Record<string, TrendSonucu>;
  dersHizDogruluk: { ders: string; ortSureDakika: number; dogrulukOrani: number; kategori: HizDogrulukKategorisi; referansDakika: number; sinavButcesi: number | null }[];
  // Analiz Motoru Katman 9 (28.09.2026) — yetişme/makas. Denemede işaretlenmeyen
  // soru oranı resmî soru sayısından türetilir; serbest çalışma doğruluğuyla
  // karşılaştırılınca "bilmiyor" ile "yetiştiremiyor" ayrışır.
  dersYetisme: {
    ders: string; bosOrani: number; sinavDogrulukOrani: number;
    calismaDogrulukOrani: number | null; teshis: MakasTeshisi; denemeSayisi: number;
  }[];
  // 165 dakikalık sınav bütçesinin öğrencinin kendi temposuyla projeksiyonu.
  sinavProjeksiyonu: SinavProjeksiyonu | null;
  // Analiz Motoru Faz A4 — Katman 5: hedefe uzaklık/projeksiyon. TYT/AYT
  // ayrı trend (denemeTrendYonu'nun TYT+AYT'yi KARIŞTIRAN hâlinden farklı
  // olarak, sadece o türün kendi denemeleri) + öğrencinin (varsa) kendi
  // belirlediği hedef net'ten türetilen projeksiyon.
  denemeTrendYonuTur: Record<"TYT" | "AYT", TrendSonucu>;
  /** Yalnız Branş denemelerinin trendi (11. sınıf grafiğindeki Branş rozeti). */
  bransTrendYonu: TrendSonucu;
  hedefNetTyt: number | null;
  hedefNetAyt: number | null;
  hedefProjeksiyonlari: { tur: "TYT" | "AYT"; sonuc: HedefProjeksiyonuSonucu }[];
  // Analiz Motoru Faz A5 — Katman 7'nin (risk skoru, SADECE öğretmen/
  // müdür/admin görünümünde kullanılır — bkz. analiz-motoru.ts) girdisi.
  // Haftalık verimlilik puanının trendi Katman 3'ün AYNI regresyon
  // motoruyla, yeni bir sinyale (verimlilik) uygulanması. Son aktivite
  // gün farkı, zaten çekilmiş üç aktivite listesinin (deneme/konu/soru)
  // en son tarihinden türetilir — YENİ bir sorgu gerekmez.
  verimlilikTrendYonu: TrendSonucu;
  sonAktiviteGunFarki: number | null;
}

const VERIMLILIK_PUAN: Record<VerimlilikDuzeyi, number> = {
  cok_dusuk: 1, dusuk: 2, orta: 3, iyi: 4, cok_iyi: 5,
};

function donemBaslangicHesapla(donem: RaporDonemi): string | null {
  if (donem === "tum") return null;
  const bugun = bugununTarihiTR();
  if (donem === "bugun") return bugun;
  if (donem === "aylik") return `${bugun.slice(0, 7)}-01`;
  const tarih = new Date(`${bugun}T12:00:00Z`);
  const haftaninGunu = tarih.getUTCDay();
  return tarihEkle(bugun, haftaninGunu === 0 ? -6 : 1 - haftaninGunu);
}

export async function analizVerisiGetir(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
  donem: RaporDonemi = "tum",
): Promise<AnalizVerisi> {
  const baslangic = donemBaslangicHesapla(donem);

  const denemeQuery = supabase.from("denemeler").select("id, tarih, tur, hedefe_yakinlik, deneme_ders_sonuclari(ders, dogru, yanlis)").eq("student_id", studentId).order("tarih");
  let konuQuery = supabase.from("konu_calismalar").select("tarih, sure_dakika, hedefe_yakinlik").eq("student_id", studentId);
  let soruQuery = supabase.from("soru_cozumleri").select("tarih, sure_dakika, ders, dogru, yanlis, bos").eq("student_id", studentId);
  let verimlilikQuery = supabase.from("haftalik_verimlilikler").select("created_at, duzey").eq("student_id", studentId).order("created_at");
  // Faz A4 — hedef net, tarih aralığı filtresi UYGULANMAZ (profil alanı,
  // aktivite kaydı değil).
  const hedefQuery = supabase.from("students").select("hedef_net_tyt, hedef_net_ayt, classes(seviye)").eq("id", studentId).single();
  // Faz A5, Katman 7 girdisi — en son aktivite tarihi, donem filtresinden
  // BAĞIMSIZ (hedefQuery ile aynı gerekçe): "Haftalık" rapor görünümünde
  // bir öğrencinin son 7 günde veri girmemiş olması, denemeTrend/konuCalisma/
  // soruCozumu listeleri o pencereye göre filtrelendiğinde "hiç aktivite
  // yok → null → risk cezası YOK" gibi YANLIŞ bir sonuca yol açardı — oysa
  // "erken uyarı" tam olarak bu durumu yakalamalı. Bu yüzden üç ayrı, hafif
  // (sadece en son tarih) sorgu HER ZAMAN tüm zamanlar üzerinden çalışır.
  const sonDenemeTarihiQuery = supabase.from("denemeler").select("tarih").eq("student_id", studentId).order("tarih", { ascending: false }).limit(1);
  const sonKonuTarihiQuery = supabase.from("konu_calismalar").select("tarih").eq("student_id", studentId).order("tarih", { ascending: false }).limit(1);
  const sonSoruTarihiQuery = supabase.from("soru_cozumleri").select("tarih").eq("student_id", studentId).order("tarih", { ascending: false }).limit(1);
  // Ders bazlı hız referansı (popülasyon medyanı, migration 0126). Küçük bir
  // tablo, dönem filtresinden bağımsız.
  const hizReferansQuery = supabase.from("ders_hiz_referanslari").select("ders, medyan_dk_soru");

  // Denemeler dönem süzgecine GİRMEZ (kullanıcı bulgusu 13.11.2026): varsayılan
  // "Aylık" ayın 1'inden başladığı için ayın ilk haftalarında öğrenci, yöneticinin
  // gördüğü 7 denemenin yalnız bu aydaki 2'sini görüyordu. Denemeler seyrek
  // (haftada 1-2) olduğundan net trendi her dönemde tüm denemelerle çizilir;
  // dönem özetindeki deneme sayısı/ortalaması ve hedefe yakınlık dağılımı
  // aşağıda dönem içindekilerle sınırlanır.
  if (baslangic) {
    konuQuery = konuQuery.gte("tarih", baslangic);
    soruQuery = soruQuery.gte("tarih", baslangic);
    verimlilikQuery = verimlilikQuery.gte("created_at", baslangic);
  }

  const [
    { data: denemeler },
    { data: konular },
    { data: sorular },
    { data: verimlilikler },
    { data: hedefSatiri },
    { data: sonDenemeTarihiSatir },
    { data: sonKonuTarihiSatir },
    { data: sonSoruTarihiSatir },
    { data: hizReferanslari },
  ] = await Promise.all([
    denemeQuery, konuQuery, soruQuery, verimlilikQuery, hedefQuery,
    sonDenemeTarihiQuery, sonKonuTarihiQuery, sonSoruTarihiQuery, hizReferansQuery,
  ]);

  type DenemeRow = { id: string; tarih: string; tur: DenemeTuru; hedefe_yakinlik: HedefeYakinlik; deneme_ders_sonuclari: { ders: string; dogru: number; yanlis: number }[] };
  type KonuRow = { tarih: string; sure_dakika: number; hedefe_yakinlik: HedefeYakinlik };
  type SoruRow = { tarih: string; sure_dakika: number; ders: string; dogru: number; yanlis: number; bos: number };

  const hedefRow = hedefSatiri as unknown as { hedef_net_tyt: number | null; hedef_net_ayt: number | null; classes: { seviye: string } | null } | null;
  const denemeKapsami: AnalizVerisi["denemeKapsami"] = dokuzOnSinifMi(hedefRow?.classes?.seviye) ? "brans" : "yks";
  // 9-10'da yalnız Branş denemeleri; eskiden girilmiş TYT/AYT kayıtları
  // grafiğe, trende ve yetişme analizine karışmaz (silinmez, yalnız görünmez).
  const denemeListesi = ((denemeler as unknown as DenemeRow[]) ?? [])
    .filter((d) => denemeKapsami === "yks" || d.tur === "BRANS");
  const konuListesi = (konular as unknown as KonuRow[]) ?? [];
  const soruListesi = (sorular as unknown as SoruRow[]) ?? [];
  const verimlilikListesi = (verimlilikler as unknown as { created_at: string; duzey: VerimlilikDuzeyi }[]) ?? [];
  const hedefNetTyt = denemeKapsami === "brans" ? null : hedefRow?.hedef_net_tyt ?? null;
  const hedefNetAyt = denemeKapsami === "brans" ? null : hedefRow?.hedef_net_ayt ?? null;

  const denemeTrend = denemeListesi.map((d) => ({
    tarih: d.tarih,
    // 11-12'de BRANS denemeleri TYT/AYT projeksiyon filtrelerinin hiçbirine
    // girmiyor (bkz. denemeTrendYonuTur).
    tur: d.tur,
    net: Math.round(d.deneme_ders_sonuclari.reduce((t, s) => t + netHesapla(s.dogru, s.yanlis), 0) * 100) / 100,
  }));

  // Rozet kategorileriyle aynı sınırlar korunur: konu, soru ve deneme
  // birbirine eklenmez; her biri kendi doğal birimiyle raporlanır.
  const konuGunMap = new Map<string, number>();
  for (const k of konuListesi) konuGunMap.set(k.tarih, (konuGunMap.get(k.tarih) ?? 0) + k.sure_dakika);
  const konuCalismaGunluk = Array.from(konuGunMap.entries())
    .map(([tarih, dakika]) => ({ tarih, dakika }))
    .sort((a, b) => a.tarih.localeCompare(b.tarih));

  const soruGunMap = new Map<string, number>();
  for (const s of soruListesi) soruGunMap.set(s.tarih, (soruGunMap.get(s.tarih) ?? 0) + s.dogru + s.yanlis);
  const soruCozumuGunluk = Array.from(soruGunMap.entries())
    .map(([tarih, soru]) => ({ tarih, soru }))
    .sort((a, b) => a.tarih.localeCompare(b.tarih));

  // Ders bazlı ortalama net (sadece soru çözümlerinden)
  const dersMap = new Map<string, { toplam: number; adet: number }>();
  for (const s of soruListesi) {
    const mevcut = dersMap.get(s.ders) ?? { toplam: 0, adet: 0 };
    mevcut.toplam += netHesapla(s.dogru, s.yanlis);
    mevcut.adet += 1;
    dersMap.set(s.ders, mevcut);
  }
  const dersNetOrtalama = Array.from(dersMap.entries()).map(([ders, v]) => ({
    ders, net: Math.round((v.toplam / v.adet) * 100) / 100,
  }));

  // Ders bazlı günlük net — Analiz panelinde tekil ders seçilince gösterilen
  // trend grafiği için (bkz. AnalizPaneli ders dropdown'u).
  const dersGunlukNet: Record<string, { tarih: string; net: number }[]> = {};
  for (const s of soruListesi) {
    (dersGunlukNet[s.ders] ??= []).push({ tarih: s.tarih, net: netHesapla(s.dogru, s.yanlis) });
  }
  for (const ders of Object.keys(dersGunlukNet)) dersGunlukNet[ders].sort((a, b) => a.tarih.localeCompare(b.tarih));

  // Hedefe yakınlık dağılımı — sadece konu çalışma ve deneme'den (soru
  // çözümünde "Az/Orta/Çok" self-rating kaldırıldı, migration 0044).
  const hedefeYakinlikDagilimi: Record<HedefeYakinlik, number> = { yakin: 0, belirsiz: 0, uzak: 0 };
  for (const d of denemeListesi) if (!baslangic || d.tarih >= baslangic) hedefeYakinlikDagilimi[d.hedefe_yakinlik]++;
  for (const k of konuListesi) hedefeYakinlikDagilimi[k.hedefe_yakinlik]++;

  const haftalikVerimlilik = verimlilikListesi.map((v) => ({
    tarih: v.created_at, duzey: v.duzey, puan: VERIMLILIK_PUAN[v.duzey],
  }));

  // Faz A2, Katman 3 — genel deneme net trendi. denemeTrend zaten tarih'e
  // göre artan sıralı (denemeQuery .order("tarih")) — ilk kayıt referans.
  const denemeTrendNoktalari: RegresyonNoktasi[] = denemeTrend.map((d) => ({
    gunOffset: tarihGunFarki(d.tarih, denemeTrend[0]?.tarih ?? d.tarih),
    deger: d.net,
  }));
  // 9-10'da tek tür (Branş) var; 11-12'de TYT/AYT karışmasın diye genel yön
  // aşağıda türlerin kendi trendlerinden kurulur (turTrendleriniBirlestir).
  const bransGenelTrend = trendHesapla(denemeTrendNoktalari);

  // Ders bazlı net trendi — dersGunlukNet zaten tarih'e göre artan sıralı.
  const dersTrendYonu: Record<string, TrendSonucu> = {};
  for (const [ders, liste] of Object.entries(dersGunlukNet)) {
    if (liste.length === 0) continue;
    const noktalar: RegresyonNoktasi[] = liste.map((d) => ({
      gunOffset: tarihGunFarki(d.tarih, liste[0].tarih),
      deger: d.net,
    }));
    dersTrendYonu[ders] = trendHesapla(noktalar);
  }

  // Faz A4, Katman 5 — TYT/AYT AYRI trend (denemeTrendYonu'nun aksine,
  // ikisini KARIŞTIRMAZ) — hedef projeksiyonu için şart, farklı türlerin
  // netleri farklı ölçekte.
  const denemeTrendYonuTur = { TYT: { yon: null, haftalikDegisim: null } as TrendSonucu, AYT: { yon: null, haftalikDegisim: null } as TrendSonucu };
  const sonNetTur: Record<"TYT" | "AYT", number | null> = { TYT: null, AYT: null };
  for (const tur of ["TYT", "AYT"] as const) {
    const turListesi = denemeTrend.filter((d) => d.tur === tur);
    if (turListesi.length === 0) continue;
    sonNetTur[tur] = turListesi[turListesi.length - 1].net;
    const noktalar: RegresyonNoktasi[] = turListesi.map((d) => ({
      gunOffset: tarihGunFarki(d.tarih, turListesi[0].tarih),
      deger: d.net,
    }));
    denemeTrendYonuTur[tur] = trendHesapla(noktalar);
  }
  const bransListesi = denemeTrend.filter((d) => d.tur === "BRANS");
  const bransTrendYonu = trendHesapla(bransListesi.map((d) => ({ gunOffset: tarihGunFarki(d.tarih, bransListesi[0].tarih), deger: d.net })));
  const grafikTurleri = grafikTurleriBelirle(hedefRow?.classes?.seviye, denemeTrend.map((d) => d.tur));
  const turTrendi = (tur: GrafikTuru) => (tur === "BRANS" ? bransTrendYonu : denemeTrendYonuTur[tur]);
  const denemeTrendYonu = denemeKapsami === "brans"
    ? bransGenelTrend
    : turTrendleriniBirlestir(grafikTurleri.map(turTrendi));

  const hedefProjeksiyonlari: AnalizVerisi["hedefProjeksiyonlari"] = [];
  if (hedefNetTyt !== null) {
    hedefProjeksiyonlari.push({
      tur: "TYT",
      sonuc: hedefProjeksiyonuHesapla({ guncelNet: sonNetTur.TYT, hedefNet: hedefNetTyt, haftalikEgim: denemeTrendYonuTur.TYT.haftalikDegisim }),
    });
  }
  if (hedefNetAyt !== null) {
    hedefProjeksiyonlari.push({
      tur: "AYT",
      sonuc: hedefProjeksiyonuHesapla({ guncelNet: sonNetTur.AYT, hedefNet: hedefNetAyt, haftalikEgim: denemeTrendYonuTur.AYT.haftalikDegisim }),
    });
  }

  // Faz A2, Katman 4 — ders bazlı hız-doğruluk matrisi.
  //
  // 28.09.2026: tempo artık "cevaplanan soru" değil TOPLAM soru (boş dahil)
  // üzerinden ölçülüyor — boş bırakılan soru da okunup düşünüldüğü için
  // süreden pay alır (soru_cozumleri süre kısıtıyla aynı ilke, migration
  // 0125). Ölçüm bandı dışındaki kayıtlar (öz beyanda 25 saniyeye bir soru
  // gibi) analize girmez.
  const dersSureMap = new Map<string, { toplamSure: number; toplamSoru: number; toplamDogru: number; toplamYanlis: number }>();
  for (const s of soruListesi) {
    const soru = s.dogru + s.yanlis + (s.bos ?? 0);
    if (soru <= 0 || !olcumGecerliMi(s.sure_dakika / soru)) continue;
    const mevcut = dersSureMap.get(s.ders) ?? { toplamSure: 0, toplamSoru: 0, toplamDogru: 0, toplamYanlis: 0 };
    mevcut.toplamSure += s.sure_dakika;
    mevcut.toplamSoru += soru;
    mevcut.toplamDogru += s.dogru;
    mevcut.toplamYanlis += s.yanlis;
    dersSureMap.set(s.ders, mevcut);
  }

  // Ders bazlı dış referans: popülasyon medyanı (migration 0126), yoksa
  // sınav bütçesinin çalışma katsayılı hâli (bkz. sinav-tempo.ts).
  const referansHaritasi = new Map(
    ((hizReferanslari ?? []) as { ders: string; medyan_dk_soru: number | string }[])
      .map((r) => [r.ders, Number(r.medyan_dk_soru)] as const),
  );
  const dersReferansi = (ders: string): { referans: number; butce: number | null } => {
    const butce = dersTempoButcesi("TYT", ders) ?? null;
    const medyan = referansHaritasi.get(ders);
    if (medyan !== undefined && medyan > 0) return { referans: medyan, butce };
    return { referans: (butce ?? 1.4) * CALISMA_KATSAYISI, butce };
  };

  const dersHizDogruluk: AnalizVerisi["dersHizDogruluk"] = [];
  const calismaDogrulugu = new Map<string, number>();
  for (const [ders, v] of dersSureMap.entries()) {
    const cevaplanan = v.toplamDogru + v.toplamYanlis;
    if (cevaplanan === 0 || v.toplamSoru === 0) continue; // hep "boş" geçilmişse kategori anlamsız
    const ortSureDakika = v.toplamSure / v.toplamSoru;
    const dogrulukOrani = v.toplamDogru / cevaplanan;
    calismaDogrulugu.set(ders, dogrulukOrani);
    const { referans, butce } = dersReferansi(ders);
    dersHizDogruluk.push({
      ders,
      ortSureDakika: Math.round(ortSureDakika * 100) / 100,
      dogrulukOrani: Math.round(dogrulukOrani * 100) / 100,
      kategori: hizDogrulukKategorisiBelirle({
        ders, ortSureDakika, dogrulukOrani,
        referansDakika: referans,
        dogrulukEsigi: DOGRULUK_ESIGI_CALISMA,
      }),
      referansDakika: Math.round(referans * 100) / 100,
      sinavButcesi: butce,
    });
  }

  // Katman 9 — yetişme/makas. Denemede işaretlenmeyen soru, resmî soru
  // sayısından türetilir (yeni veri toplanmasına gerek yok).
  const yetismeMap = new Map<string, { soru: number; dogru: number; yanlis: number; deneme: number }>();
  for (const d of denemeListesi) {
    for (const sonuc of d.deneme_ders_sonuclari) {
      const resmiSoru = dersSoruSayisi(d.tur, sonuc.ders);
      if (!resmiSoru) continue;
      const mevcut = yetismeMap.get(sonuc.ders) ?? { soru: 0, dogru: 0, yanlis: 0, deneme: 0 };
      mevcut.soru += resmiSoru;
      mevcut.dogru += sonuc.dogru;
      mevcut.yanlis += sonuc.yanlis;
      mevcut.deneme += 1;
      yetismeMap.set(sonuc.ders, mevcut);
    }
  }
  const dersYetisme: AnalizVerisi["dersYetisme"] = [];
  for (const [ders, v] of yetismeMap.entries()) {
    const cevaplanan = v.dogru + v.yanlis;
    if (cevaplanan === 0) continue;
    const bosOrani = Math.max(0, (v.soru - cevaplanan) / v.soru);
    const sinavDogrulukOrani = v.dogru / cevaplanan;
    const calisma = calismaDogrulugu.get(ders) ?? null;
    dersYetisme.push({
      ders,
      bosOrani: Math.round(bosOrani * 100) / 100,
      sinavDogrulukOrani: Math.round(sinavDogrulukOrani * 100) / 100,
      calismaDogrulukOrani: calisma === null ? null : Math.round(calisma * 100) / 100,
      teshis: makasTeshisiBelirle({ bosOrani, sinavDogrulukOrani, calismaDogrulukOrani: calisma }),
      denemeSayisi: v.deneme,
    });
  }
  dersYetisme.sort((a, b) => b.bosOrani - a.bosOrani);

  // 165 dakikalık bütçenin projeksiyonu. AYT alan bilgisi bu katmana
  // gelmediği için şimdilik yalnızca 120 soruluk sınav (TYT/Branş).
  const projeksiyon = sinavProjeksiyonu(
    denemeKapsami === "brans" ? "BRANS" : "TYT",
    denemeKapsami === "brans" ? BRANS_DENEMESI_DERSLERI : TYT_DERSLERI,
    dersHizDogruluk.map((d) => ({ ders: d.ders, ortSureDakika: d.ortSureDakika, soru: 0 })),
  );

  // Faz A5, Katman 7 girdisi — haftalık verimlilik puanının trendi.
  // verimlilikListesi zaten created_at'e göre artan sıralı (verimlilikQuery
  // .order("created_at")).
  const verimlilikNoktalari: RegresyonNoktasi[] = haftalikVerimlilik.map((v) => ({
    gunOffset: tarihGunFarki(v.tarih, haftalikVerimlilik[0]?.tarih ?? v.tarih),
    deger: v.puan,
  }));
  const verimlilikTrendYonu = trendHesapla(verimlilikNoktalari);

  // Faz A5, Katman 7 girdisi — en son HERHANGİ bir aktivite (deneme/konu/
  // soru) tarihinden bugüne gün farkı (yukarıdaki donem'den BAĞIMSIZ üç
  // sorgudan — bkz. yukarıdaki not).
  const sonAktiviteTarihleri = [sonDenemeTarihiSatir, sonKonuTarihiSatir, sonSoruTarihiSatir]
    .map((satir) => (satir as { tarih: string }[] | null)?.[0]?.tarih)
    .filter((t): t is string => t !== undefined);
  const sonAktiviteTarihi = sonAktiviteTarihleri.length > 0
    ? sonAktiviteTarihleri.reduce((en, t) => (t > en ? t : en))
    : null;
  const sonAktiviteGunFarki = sonAktiviteTarihi === null ? null : (Date.now() - new Date(sonAktiviteTarihi).getTime()) / (1000 * 3600 * 24);

  const buHaftaBaslangic = donemBaslangicHesapla("haftalik")!;
  const buHaftaKonuDakika = konuCalismaGunluk
    .filter((c) => c.tarih >= buHaftaBaslangic)
    .reduce((t, c) => t + c.dakika, 0);
  const buHaftaSoru = soruCozumuGunluk
    .filter((c) => c.tarih >= buHaftaBaslangic)
    .reduce((t, c) => t + c.soru, 0);

  return {
    denemeKapsami,
    grafikTurleri,
    denemeTrend,
    konuCalismaGunluk,
    soruCozumuGunluk,
    dersNetOrtalama,
    dersGunlukNet,
    denemeDersOzeti: denemeDersOzetiOlustur(
      denemeListesi.map((d) => ({ tarih: d.tarih, tur: d.tur, dersler: d.deneme_ders_sonuclari })),
      grafikTurleri,
    ),
    hedefeYakinlikDagilimi,
    haftalikVerimlilik,
    sonDenemeNet: denemeTrend.length > 0 ? denemeTrend[denemeTrend.length - 1].net : null,
    buHaftaKonuDakika,
    buHaftaSoru,
    donem,
    donemBaslangic: baslangic,
    denemeTrendYonu,
    dersTrendYonu,
    dersHizDogruluk,
    dersYetisme,
    sinavProjeksiyonu: projeksiyon,
    denemeTrendYonuTur,
    bransTrendYonu,
    hedefNetTyt,
    hedefNetAyt,
    hedefProjeksiyonlari,
    verimlilikTrendYonu,
    sonAktiviteGunFarki,
  };
}
