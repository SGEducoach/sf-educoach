// Konu Hakimiyeti (Faz H) — öğrencinin müfredattaki HER konu için kalıcı
// hakimiyet beyanı verebildiği ekranın veri katmanı. Konu Çalışma'daki
// (hedefe_yakinlik, bir oturumun o anki değerlendirmesi) ile karıştırılmasın
// diye ayrı bir tablodan (ogrenci_konu_hakimiyeti, migration 0055) besleniyor.
import type { createClient } from "@/lib/supabase/server";
import { konuGosterimSeviyesi, ogrenciProgrami, ogrencininAnaKonulari, type KonuProgrami } from "@/lib/mufredat-konulari";
import { dokuzOnSinifMi } from "@/lib/types";
import type { AytAlan, HedefeYakinlik, OgrenmeSekli, TekrarDurumu } from "@/lib/types";
import { oturumOrtalamasiHesapla, dogrulukOraniHesapla, bilesikMasterySkoruHesapla } from "@/lib/analiz-motoru";
import type { MasteryKaynagi } from "@/lib/analiz-motoru";
import { kazanimDersiniKanoniklestir } from "@/lib/kazanim-konu-oneri";
import { beyanOlcumOnerisi, konuOlcumuYeterliMi } from "@/lib/konu-ad-eslesmesi";
import type { KonuAdEslesmesi } from "@/lib/konu-ad-eslesmesi";
import { havuzHedefleri, programKonuCozucuOlustur, type ProgramKonuCozucu } from "@/lib/program-konu-eslesme";

type SupabaseC = Awaited<ReturnType<typeof createClient>>;

export interface KonuHakimiyetiSatiri {
  ders: string;
  // Hiyerarşisi olan (9-10-11. sınıf, Türkçe hariç) dersler için alt
  // başlıkları gruplamada kullanılıyor — hiyerarşisi olmayan derslerde
  // ustKonu === konu (kendi kendinin grubu).
  ustKonu: string;
  konu: string;
  seviye: string;
  hakimiyetSeviyesi: HedefeYakinlik | null;
  ogrenmeSekli: OgrenmeSekli[];
  tekrarDurumu: TekrarDurumu | null;
  guncellenmeTarihi: string | null;
  // Sunucuda hesaplanıyor (client'ta Date.now() çağırmak render'ı
  // saf-olmayan yapardı) — 90+ gündür güncellenmemiş bir hakimiyet
  // beyanı "gözden geçir" rozetiyle işaretlenir.
  bayat: boolean;
  // Analiz Motoru Faz A1 (Katman 2) — konu_calismalar (oturum), soru_cozumleri
  // (ölçüm) ve ogrenci_konu_hakimiyeti (kalıcı beyan) sinyallerinin ağırlıklı
  // bileşimi, 0-100. Hiçbir sinyal yoksa null (bu konuya hiç dokunulmamış).
  // Bkz. src/lib/analiz-motoru.ts. "hakim/toplam" yüzdesi hâlâ öğrencinin
  // beyanına dayanır. Ekran skoru yalnız yeterli doğrudan ölçüm varken
  // gösterir; mevcut planlama motorunun ham skoru değişmez.
  masterySkoru: number | null;
  masteryKaynaklari: MasteryKaynagi[];
  olcumSoruSayisi: number;
  olcumKayitSayisi: number;
  olcumYeterli: boolean;
  olcumOnerisi: "gozden_gecir" | "ilerleme" | null;
}

const BAYATLAMA_GUN_SINIRI = 90;

// Öğrencinin sınıfı veritabanında "9"/"10"/"11"/"12" olarak tutulur.
// Sınıfsız mezun profillerinde tam YKS kapsamı gösterilir.
function ogrenciSinifNumarasi(sinifSeviyesi: string | null): number {
  if (!sinifSeviyesi) return 12;
  const sayi = Number(sinifSeviyesi);
  return Number.isFinite(sayi) ? sayi : 12;
}

// Eski ekran çağıranlarının kullandığı bayrak; kurum türü kapsamı değiştirmez.
export function tamGorunumMu(sinifSeviyesi: string | null, dershaneMi: boolean): boolean {
  void dershaneMi;
  return ogrenciSinifNumarasi(sinifSeviyesi) >= 12;
}

interface KonuOlcumu { ders: string; konu: string; dogru: number; yanlis: number }

// Deneme konu sonuçlarını (deneme_kazanim_sonuclari) yönetici eşleştirmesi ve
// hazır program tablosuyla öğrencinin programındaki konuya çevirir. Karşılığı
// bulunmayan kazanımlar atlanır.
async function denemeKonuOlcumleriGetir(
  supabase: SupabaseC, studentId: string, program: KonuProgrami, cozucuPromise: Promise<ProgramKonuCozucu>,
): Promise<KonuOlcumu[]> {
  const cozucu = await cozucuPromise;
  const { data: eslesmelerHam } = await supabase.from("kazanim_konu_eslesmeleri").select("ders, kazanim_metni, konu");
  const eslesmeler = new Map(((eslesmelerHam as { ders: string; kazanim_metni: string; konu: string }[]) ?? [])
    .map((e) => [`${e.ders}|${e.kazanim_metni}`, e.konu]));

  const sonuc: KonuOlcumu[] = [];
  for (let bas = 0; ; bas += 1000) {
    const { data, error } = await supabase.from("deneme_kazanim_sonuclari")
      .select("ders, kazanim_metni, dogru, yanlis, denemeler!inner(student_id, tur)")
      .eq("denemeler.student_id", studentId).order("id").range(bas, bas + 999);
    if (error) return sonuc;
    type Row = { ders: string; kazanim_metni: string; dogru: number; yanlis: number; denemeler: { tur: string } | { tur: string }[] };
    for (const r of (data as unknown as Row[]) ?? []) {
      const ders = kazanimDersiniKanoniklestir(r.ders);
      if (!ders) continue;
      const tur = (Array.isArray(r.denemeler) ? r.denemeler[0] : r.denemeler)?.tur;
      const hedef = cozucu.kazanim(program, ders, r.kazanim_metni, eslesmeler.get(`${ders}|${r.kazanim_metni}`),
        tur === "TYT" || tur === "AYT" ? tur : null);
      if (hedef) sonuc.push({ ders: hedef.ders, konu: hedef.konu, dogru: r.dogru, yanlis: r.yanlis });
    }
    if ((data ?? []).length < 1000) return sonuc;
  }
}

async function konuCalismalariniGetir(supabase: SupabaseC, studentId: string) {
  const satirlar: { ders: string; konu: string; hedefe_yakinlik: HedefeYakinlik }[] = [];
  for (let bas = 0; ; bas += 1000) {
    const { data, error } = await supabase.from("konu_calismalar")
      .select("ders, konu, hedefe_yakinlik").eq("student_id", studentId).order("id").range(bas, bas + 999);
    if (error) return satirlar;
    satirlar.push(...((data as typeof satirlar) ?? []));
    if ((data ?? []).length < 1000) return satirlar;
  }
}

async function soruCozumleriniGetir(supabase: SupabaseC, studentId: string) {
  const satirlar: { ders: string; konu: string | null; dogru: number; yanlis: number }[] = [];
  for (let bas = 0; ; bas += 1000) {
    const { data, error } = await supabase.from("soru_cozumleri")
      .select("ders, konu, dogru, yanlis").eq("student_id", studentId).order("id").range(bas, bas + 999);
    if (error) return satirlar;
    satirlar.push(...((data as typeof satirlar) ?? []));
    if ((data ?? []).length < 1000) return satirlar;
  }
}

interface TasinabilirBeyan { hakimiyet_seviyesi: HedefeYakinlik; tekrar_durumu: TekrarDurumu | null; guncellenme_tarihi: string }

// Öğrencinin listesinden çıkan adla verilmiş beyanları (12. sınıfın Maarif
// adları) bugünkü konusuna taşır; veritabanı değişmez. Birkaç eski başlık tek
// konuya düşerse en düşük beyan, eşitlikte en yenisi geçerlidir: parçanın
// "hakimim"i bütünü hakim göstermesin. Aynı nedenle "gerek yok" onayı taşınmaz.
export function tasinanBeyanlar<T extends TasinabilirBeyan>(
  satirlar: readonly T[], hedefBul: (satir: T) => { ders: string; konu: string } | null,
): Map<string, T> {
  const sira: Record<HedefeYakinlik, number> = { uzak: 0, belirsiz: 1, yakin: 2 };
  const sonuc = new Map<string, T>();
  for (const r of satirlar) {
    const hedef = hedefBul(r);
    if (!hedef) continue;
    const anahtar = `${hedef.ders}|${hedef.konu}`;
    const once = sonuc.get(anahtar);
    const fark = once ? sira[r.hakimiyet_seviyesi] - sira[once.hakimiyet_seviyesi] : -1;
    if (fark > 0 || (once && fark === 0 && r.guncellenme_tarihi <= once.guncellenme_tarihi)) continue;
    sonuc.set(anahtar, { ...r, tekrar_durumu: r.tekrar_durumu === "gerek_yok" ? null : r.tekrar_durumu });
  }
  return sonuc;
}

export async function konuHakimiyetiGetir(
  supabase: SupabaseC,
  studentId: string,
  sinifSeviyesi: string | null,
  aytAlan: AytAlan,
  dokuzOnMu: boolean,
  dershaneMi: boolean,
): Promise<KonuHakimiyetiSatiri[]> {
  void dokuzOnMu;
  void dershaneMi;

  // Bu sorgular birbirinin sonucuna bağlı değil. Birlikte başlatılmaları,
  // Konu Hâkimiyeti sayfasındaki veritabanı bekleme zincirini kısaltır.
  const ogrenciPromise = supabase.from("students").select("school_id").eq("id", studentId).single();
  const kurumAltKonulariPromise = (async () => {
    const { data: ogrenci } = await ogrenciPromise;
    if (!ogrenci?.school_id) return [];
    const { data } = await supabase.from("kurum_mufredat_alt_konulari")
      .select("ders, ust_konu, alt_baslik").eq("school_id", ogrenci.school_id);
    return data ?? [];
  })();
  type AltKonuRow = { ders: string; ust_konu: string; alt_baslik: string };
  const program = ogrenciProgrami(sinifSeviyesi);
  const altKonularPromise = Promise.all([
    supabase.from("mufredat_alt_konular").select("ders, ust_konu, alt_baslik").order("sira"),
    kurumAltKonulariPromise,
  ]).then(([{ data }, kurum]) => [...(data ?? []), ...kurum] as AltKonuRow[]);
  const cozucuPromise = Promise.all([
    altKonularPromise,
    supabase.from("konu_ad_eslesmeleri").select("ders, kaynak_konu, hedef_konu"),
  ]).then(([altlar, { data }]) => programKonuCozucuOlustur(havuzHedefleri(altlar), (data as KonuAdEslesmesi[] | null) ?? []));
  const [altKonular, cozucu, { data: hakimiyetHam }, oturumHam, olcumHam, denemeOlcumleri] = await Promise.all([
    altKonularPromise,
    cozucuPromise,
    supabase.from("ogrenci_konu_hakimiyeti")
      .select("ders, konu, hakimiyet_seviyesi, ogrenme_sekli, tekrar_durumu, guncellenme_tarihi")
      .eq("student_id", studentId),
    konuCalismalariniGetir(supabase, studentId),
    soruCozumleriniGetir(supabase, studentId),
    denemeKonuOlcumleriGetir(supabase, studentId, program, cozucuPromise),
  ]);
  const altKonularMap = new Map<string, string[]>();
  for (const r of altKonular) {
    const anahtar = `${r.ders}|${r.ust_konu}`;
    const liste = altKonularMap.get(anahtar) ?? [];
    if (!liste.includes(r.alt_baslik)) liste.push(r.alt_baslik);
    altKonularMap.set(anahtar, liste);
  }

  const yaprakListesi: { ders: string; ustKonu: string; konu: string; seviye: string }[] = [];
  const anaKonular = ogrencininAnaKonulari(sinifSeviyesi, aytAlan);
  const anaAnahtarlar = new Set(anaKonular.map((k) => `${k.ders}|${k.konu}`));
  for (const k of anaKonular) {
    const seviye = konuGosterimSeviyesi(k, sinifSeviyesi);
    yaprakListesi.push({ ders: k.ders, ustKonu: k.konu, konu: k.konu, seviye });
    const altBasliklar = altKonularMap.get(`${k.ders}|${k.konu}`);
    for (const alt of altBasliklar ?? []) {
      // Kendisi de ana konu olan alt başlık ikinci kez yazılmaz (kayıt anahtarı ders+konu).
      if (!anaAnahtarlar.has(`${k.ders}|${alt}`)) yaprakListesi.push({ ders: k.ders, ustKonu: k.konu, konu: alt, seviye });
    }
  }

  type HakimiyetRow = {
    ders: string; konu: string; hakimiyet_seviyesi: HedefeYakinlik;
    ogrenme_sekli: OgrenmeSekli[]; tekrar_durumu: TekrarDurumu | null; guncellenme_tarihi: string;
  };
  const hakimiyetMap = new Map<string, HakimiyetRow>();
  for (const r of (hakimiyetHam as HakimiyetRow[]) ?? []) hakimiyetMap.set(`${r.ders}|${r.konu}`, r);
  const yaprakAnahtarlari = new Set(yaprakListesi.map((l) => `${l.ders}|${l.konu}`));
  for (const [anahtar, r] of tasinanBeyanlar(
    ((hakimiyetHam as HakimiyetRow[]) ?? []).filter((r) => !yaprakAnahtarlari.has(`${r.ders}|${r.konu}`)),
    (r) => cozucu.konu(program, r.ders, r.konu),
  )) if (!hakimiyetMap.has(anahtar)) hakimiyetMap.set(anahtar, r);

  // Analiz Motoru Faz A1 (Katman 2) — bileşik skor için iki EK sinyal:
  // "oturum" (konu_calismalar'daki tüm hedefe_yakinlik'lerin ortalaması)
  // ve "ölçüm" (soru_cozumleri'ndeki gerçek dogru/yanlis oranı). İkisi de
  // TARİH SINIRI OLMADAN, öğrencinin o konudaki tüm geçmişini kapsar —
  // bkz. analiz-motoru.ts'teki formül gerekçesi.
  // Hedef, öğrencinin kendi listesinde (sınıf + alan) yoksa kayıt sayılmaz.
  const hedefBul = (ders: string, konu: string) => {
    const hedef = cozucu.konu(program, ders, konu);
    return hedef && yaprakAnahtarlari.has(`${hedef.ders}|${hedef.konu}`) ? hedef : null;
  };
  const oturumSeviyeleriMap = new Map<string, HedefeYakinlik[]>();
  for (const r of oturumHam) {
    const hedef = hedefBul(r.ders, r.konu);
    if (!hedef) continue;
    const anahtar = `${hedef.ders}|${hedef.konu}`;
    const liste = oturumSeviyeleriMap.get(anahtar) ?? [];
    liste.push(r.hedefe_yakinlik);
    oturumSeviyeleriMap.set(anahtar, liste);
  }
  const olcumToplamMap = new Map<string, { dogru: number; yanlis: number; kayitSayisi: number }>();
  for (const r of olcumHam) {
    if (!r.konu) continue; // soru_cozumleri'nde konu zorunlu değil — boşsa katkı veremez
    const hedef = hedefBul(r.ders, r.konu);
    if (!hedef) continue;
    const anahtar = `${hedef.ders}|${hedef.konu}`;
    const mevcut = olcumToplamMap.get(anahtar) ?? { dogru: 0, yanlis: 0, kayitSayisi: 0 };
    mevcut.dogru += r.dogru;
    mevcut.yanlis += r.yanlis;
    if (r.dogru + r.yanlis > 0) mevcut.kayitSayisi++;
    olcumToplamMap.set(anahtar, mevcut);
  }
  // Üst konu kazanımını bütün alt başlıklara dağıtmak, ölçülmemiş alt
  // başlıklarda sahte bir hâkimiyet üretir. Yalnız doğrudan yaprak konuya
  // eşlenen deneme sonuçları bu öneriye kanıt sayılır.
  for (const o of denemeOlcumleri) {
    const anahtar = `${o.ders}|${o.konu}`;
    if (!yaprakAnahtarlari.has(anahtar)) continue;
    const mevcut = olcumToplamMap.get(anahtar) ?? { dogru: 0, yanlis: 0, kayitSayisi: 0 };
    mevcut.dogru += o.dogru;
    mevcut.yanlis += o.yanlis;
    if (o.dogru + o.yanlis > 0) mevcut.kayitSayisi++;
    olcumToplamMap.set(anahtar, mevcut);
  }

  const simdi = Date.now();
  return yaprakListesi.map((l) => {
    const anahtar = `${l.ders}|${l.konu}`;
    const h = hakimiyetMap.get(anahtar);
    const guncellenmeTarihi = h?.guncellenme_tarihi ?? null;
    const gunFarkiSonGuncelleme = guncellenmeTarihi === null
      ? null
      : (simdi - new Date(guncellenmeTarihi).getTime()) / (1000 * 3600 * 24);
    const bayat = gunFarkiSonGuncelleme !== null && gunFarkiSonGuncelleme > BAYATLAMA_GUN_SINIRI;

    const olcumToplam = olcumToplamMap.get(anahtar);
    const olcumYeterli = olcumToplam ? konuOlcumuYeterliMi(olcumToplam.dogru, olcumToplam.yanlis, olcumToplam.kayitSayisi) : false;
    const { skor, kaynaklar: masteryKaynaklari } = bilesikMasterySkoruHesapla({
      olcumDogrulukOrani: olcumToplam ? dogrulukOraniHesapla(olcumToplam.dogru, olcumToplam.yanlis) : null,
      kaliciBeyan: h?.hakimiyet_seviyesi ?? null,
      oturumOrtalamasi: oturumOrtalamasiHesapla(oturumSeviyeleriMap.get(anahtar) ?? []),
      gunFarkiSonGuncelleme,
    });

    return {
      ders: l.ders, ustKonu: l.ustKonu, konu: l.konu, seviye: l.seviye,
      hakimiyetSeviyesi: h?.hakimiyet_seviyesi ?? null,
      ogrenmeSekli: h?.ogrenme_sekli ?? [],
      tekrarDurumu: h?.tekrar_durumu ?? null,
      guncellenmeTarihi,
      bayat,
      masterySkoru: skor,
      masteryKaynaklari,
      olcumSoruSayisi: (olcumToplam?.dogru ?? 0) + (olcumToplam?.yanlis ?? 0),
      olcumKayitSayisi: olcumToplam?.kayitSayisi ?? 0,
      olcumYeterli,
      olcumOnerisi: olcumToplam
        ? beyanOlcumOnerisi(h?.hakimiyet_seviyesi ?? null, olcumToplam.dogru, olcumToplam.yanlis, olcumToplam.kayitSayisi)
        : null,
    };
  });
}

// Analiz Paneli'nde (öğrenci/öğretmen-müdür/veli/admin — 4 ayrı çağrı
// noktası) Konu Hakimiyeti özetini göstermek için — çağıranın öğrencinin
// sınıf/ayt_alan/kurum türü bilgisini ZATEN elinde bulundurmasını
// beklemeden, kendi içinde küçük bir sorguyla çekip konuHakimiyetiGetir'i
// çağırır. Öğrencinin kendi dashboard'ında (H2 ekranının kendisi) bu
// bilgiler zaten sayfa genelinde mevcut olduğundan orada konuHakimiyetiGetir
// doğrudan çağrılmaya devam ediyor — bu sarmalayıcı sadece DİĞER 3 çağrı
// noktası (öğretmen/müdür, veli, admin) için.
export async function konuHakimiyetiOzetiGetir(
  supabase: SupabaseC,
  studentId: string,
): Promise<{ satirlar: KonuHakimiyetiSatiri[]; tamGorunum: boolean; aytAlan: AytAlan }> {
  const { data } = await supabase
    .from("students")
    .select("ayt_alan, classes(seviye), schools(tur)")
    .eq("id", studentId)
    .single();
  type Row = { ayt_alan: AytAlan | null; classes: { seviye: string } | null; schools: { tur: string } | null };
  const s = data as unknown as Row | null;
  if (!s) return { satirlar: [], tamGorunum: false, aytAlan: "SAY" };
  // Ortaokul ve ilkokulda YKS alanı boş (0148, 0157); boş alan konu
  // listesinde çökme yapıyordu (16.10.2026). Varsayılan SAY.
  const aytAlan: AytAlan = s.ayt_alan ?? "SAY";
  const dokuzOnMu = dokuzOnSinifMi(s.classes?.seviye ?? null);
  const dershaneMi = s.schools?.tur === "dershane";
  const satirlar = await konuHakimiyetiGetir(supabase, studentId, s.classes?.seviye ?? null, aytAlan, dokuzOnMu, dershaneMi);
  return { satirlar, tamGorunum: tamGorunumMu(s.classes?.seviye ?? null, dershaneMi), aytAlan };
}

// "Gerek yok" onayı (Faz H3, Plan Yap + Konu Çalışma girişi) için —
// sadece tekrar_durumu='gerek_yok' işaretli (ders,konu) çiftlerinin
// hafif bir haritası, tam satır listesini taşımaya gerek yok.
export async function gerekYokHaritasiGetir(supabase: SupabaseC, studentId: string): Promise<Set<string>> {
  const { data } = await supabase
    .from("ogrenci_konu_hakimiyeti")
    .select("ders, konu")
    .eq("student_id", studentId)
    .eq("tekrar_durumu", "gerek_yok");
  return new Set(((data as { ders: string; konu: string }[]) ?? []).map((r) => `${r.ders}|${r.konu}`));
}
