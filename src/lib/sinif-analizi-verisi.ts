import type { SupabaseClient } from "@supabase/supabase-js";
import { bugununTarihiTR } from "@/lib/tarih";
import { kademeBul } from "@/lib/kademe";
import { denemeToplamNeti, yayineviAnahtari, TREND_PENCERESI, AKTIFLIK_PENCERESI, type AnalizOgrencisi } from "@/lib/sinif-analizi";
import { ortaokulHareketiniEkle } from "@/lib/ortaokul-aktivite-ekle";
import { sinifAnalizOzetleriGetir } from "@/lib/sinif-analiz-ozeti";
import { kimlikParcaliCek } from "@/lib/sayfali-sorgu";

// Sınıf Analizi veri katmanı — rehber-kapsam-listesi.ts ile AYNI desen:
// öğrenci başına sorgu YOK, birkaç toplu in() sorgusu + JS'de eşleştirme.
//
// Trend ve aktiflik `tarih` (çalışma günü) üzerinden ölçülüyor, created_at
// değil. Gerekçe: "son hareket" tanımı projede zaten `tarih` ile kurulu
// (bkz. rehber-kapsam-listesi.ts) ve öğrencinin geçmiş bir güne toplu kayıt
// girmesi "o gün çalıştı" demektir. Canlı veride iki ölçüt AYNI sonucu
// veriyor (09.10.2026: 6 gerileyen, 3 bırakan, her iki ölçütte de), bu
// yüzden anlamca doğru olan seçildi.

// Projedeki diğer veri modülleriyle aynı imza (bkz. rehber-kapsam-listesi.ts):
// createAdminClient() jenerik parametreleri `any` ile dönüyor.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Istemci = SupabaseClient<any, "public", any>;

export interface DenemeSecenegi {
  anahtar: string; // "yayinevi|tarih|tur"
  yayinevi: string;
  tarih: string;
  tur: string;
  katilan: number;
}

export interface KayipNesilKaydi {
  adSoyad: string;
  okulNo: string | null;
  sinifAdi: string;
  hesabiVarMi: boolean;
  /** okul_ogrenci_listesi.id — hesapsız öğrencinin kimliği. */
  listeId: string;
  /**
   * Hesapsız öğrencinin yüklü (henüz hesaba bağlanmamış) denemeleri, aynı
   * "yayinevi|tarih|tur" anahtarıyla → toplam net (migration 0179).
   */
  denemeNetleri: Record<string, number>;
}

/**
 * Öğrencinin TÜM denemelerindeki toplam netleri (anahtar → net). Tek net
 * yerine harita dönüyor çünkü deneme seçimi, sınıf filtresi ve sayfalama
 * istemcide yapılıyor: altı görünüm arasında gezinmek için sunucuya
 * dönülmesi gerekmiyor (kurum geneli en fazla ~200 öğrenci).
 */
export interface AnalizOgrencisiHam extends Omit<AnalizOgrencisi, "secilenDenemeNeti"> {
  denemeNetleri: Record<string, number>;
}

export interface SinifAnaliziVerisi {
  ogrenciler: AnalizOgrencisiHam[];
  denemeSecenekleri: DenemeSecenegi[];
  kayipNesil: KayipNesilKaydi[];
}

// Gömülü ilişki çalışma anında NESNE döner, tipte dizi görünür (proje notu).
const tekil = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

export async function sinifAnaliziGetir(
  admin: Istemci,
  params: {
    schoolId: string;
    /** null = kurumun tamamı. Boş dizi = hiçbir şey (yetkisiz kapsam). */
    sinifIdleri: string[] | null;
  },
): Promise<SinifAnaliziVerisi> {
  const bos: SinifAnaliziVerisi = { ogrenciler: [], denemeSecenekleri: [], kayipNesil: [] };
  if (params.sinifIdleri !== null && params.sinifIdleri.length === 0) return bos;

  let ogrenciSorgusu = admin
    .from("students")
    .select("id, okul_no, class_id, profiles!students_id_fkey!inner(ad), classes(id, seviye, sube)")
      .not("class_id", "is", null).eq("profiles.role", "ogrenci")
    .eq("school_id", params.schoolId);
  if (params.sinifIdleri !== null) ogrenciSorgusu = ogrenciSorgusu.in("class_id", params.sinifIdleri);
  const { data: ogrencilerHam } = await ogrenciSorgusu;

  type OgrenciRow = {
    id: string; okul_no: string | null; class_id: string | null;
    profiles: { ad: string } | { ad: string }[] | null;
    classes: { id: string; seviye: string; sube: string } | { id: string; seviye: string; sube: string }[] | null;
  };

  // İlkokul (1-4) öğrencisi sisteme girmediği için aktiflik ve çalışma
  // ölçüleri ona anlamsız; analiz dışında (16.10.2026). Gelişim Raporu'nda izlenir.
  const ogrenciSatirlari = ((ogrencilerHam ?? []) as unknown as OgrenciRow[])
    .filter((o) => kademeBul(tekil(o.classes)?.seviye) !== "ilkokul");
  const temel = ogrenciSatirlari.map((o) => {
    const sinif = tekil(o.classes);
    return {
      ogrenciId: o.id,
      ad: tekil(o.profiles)?.ad ?? "İsimsiz",
      okulNo: o.okul_no,
      sinifId: sinif?.id ?? o.class_id ?? null,
      sinifAdi: sinif ? `${sinif.seviye}-${sinif.sube}` : "—",
      // Ortaokul kapsama alındı: yanlış katsayısı farklı, kademe ŞART.
      kademe: (kademeBul(sinif?.seviye) === "ortaokul" ? "ortaokul" : "lise") as AnalizOgrencisi["kademe"],
    };
  });
  if (temel.length === 0) return bos;

  const idler = temel.map((o) => o.ogrenciId);

  // Aktiflik/dönem sayıları (soru + konu), tüm zaman görev dağılımı ve "hiç
  // verisi var mı" veritabanında hesaplanır (migration 0175, Faz 1 · Adım 5).
  // Eskiden bu satırlar toplu in() sorgularıyla çekilip JS'te sayılıyordu;
  // PostgREST max_rows = 1000 olduğundan kurumun tamamında (en büyük kurumda
  // 1464 görev satırı) sayılar sessizce kesiliyordu. "Verisi var mı" tarih
  // penceresinden bağımsızdır (RPC içinde tüm satırlara bakılır).
  const [ozetler, denemeler, girisler, resmiListe] = await Promise.all([
    sinifAnalizOzetleriGetir(admin, idler, bugununTarihiTR(), AKTIFLIK_PENCERESI, TREND_PENCERESI),
    // max_rows = 1000: okul geneli deneme satırları sayfalı okunur (bkz. sayfali-sorgu.ts).
    kimlikParcaliCek(idler, (p, bas, son) => admin.from("denemeler").select("id, student_id, tarih, tur, yayinevi, deneme_ders_sonuclari(dogru, yanlis)").in("student_id", p).order("id").range(bas, son))
      .then((data) => ({ data }), (e) => { console.error("sınıf analizi denemeleri okunamadı", e); return { data: [] }; }),
    admin.from("kullanici_aktif_gunler").select("user_id").in("user_id", idler),
    // Mezunların liste satırı sınıfsız kalır (migration 0188); sınıf analizine girmez.
    admin.from("okul_ogrenci_listesi").select("id, ad_soyad, okul_no, student_id, classes(seviye, sube)").eq("school_id", params.schoolId).not("class_id", "is", null),
  ]);

  // Denemeler: hem seçenek listesi hem seçili denemenin netleri.
  type DenemeRow = {
    student_id: string; tarih: string; tur: string; yayinevi: string | null;
    deneme_ders_sonuclari: { dogru: number; yanlis: number }[] | null;
  };
  const denemeSatirlari = (denemeler.data ?? []) as unknown as DenemeRow[];
  const kademeMap = new Map(temel.map((o) => [o.ogrenciId, o.kademe]));

  const secenekSayaci = new Map<string, DenemeSecenegi>();
  for (const d of denemeSatirlari) {
    const yayinevi = d.yayinevi ?? "—";
    const anahtar = `${yayineviAnahtari(d.yayinevi)}|${d.tarih}|${d.tur}`;
    const mevcut = secenekSayaci.get(anahtar);
    if (mevcut) mevcut.katilan += 1;
    else secenekSayaci.set(anahtar, { anahtar, yayinevi, tarih: d.tarih, tur: d.tur, katilan: 1 });
  }
  // Her öğrenci için TÜM denemelerin netleri — seçim istemcide yapılıyor.
  const netler = new Map<string, Record<string, number>>();
  for (const d of denemeSatirlari) {
    const anahtar = `${yayineviAnahtari(d.yayinevi)}|${d.tarih}|${d.tur}`;
    const kademe = kademeMap.get(d.student_id) ?? "lise";
    const mevcut = netler.get(d.student_id) ?? {};
    mevcut[anahtar] = denemeToplamNeti(d.deneme_ders_sonuclari ?? [], kademe);
    netler.set(d.student_id, mevcut);
  }

  const girisYapanlar = new Set(((girisler.data ?? []) as { user_id: string }[]).map((g) => g.user_id));
  const denemesiOlanlar = new Set(denemeSatirlari.map((d) => d.student_id));

  type ListeRow = {
    id: string; ad_soyad: string; okul_no: string | number | null; student_id: string | null;
    classes: { seviye: string; sube: string } | { seviye: string; sube: string }[] | null;
  };
  const gorunenSiniflar = params.sinifIdleri === null ? null : new Set(temel.map((o) => o.sinifAdi));
  const kayipNesilTaslak = ((resmiListe.data ?? []) as unknown as ListeRow[])
    .map((l) => {
      const s = tekil(l.classes);
      return {
        listeId: l.id,
        adSoyad: l.ad_soyad,
        okulNo: l.okul_no === null ? null : String(l.okul_no),
        sinifAdi: s ? `${s.seviye}-${s.sube}` : "—",
        seviye: s?.seviye,
        hesabiVarMi: l.student_id !== null,
      };
    })
    // Kapsam dışı sınıflar sızmasın: sınıf öğretmeni yalnız kendi sınıfını görür.
    .filter((k) => gorunenSiniflar === null || gorunenSiniflar.has(k.sinifAdi));

  // Hesapsız öğrencinin yüklü denemeleri (migration 0179): numarayla listeye
  // bağlanmış, henüz hesaba aktarılmamış sonuçlar. Aynı deneme anahtarı
  // ("yayinevi|tarih|tur") kullanılır; seçenek sayacına katılımcı olarak girer.
  const hesapsizSeviyesi = new Map(kayipNesilTaslak.filter((k) => !k.hesabiVarMi).map((k) => [k.listeId, k.seviye]));
  const hesapsizDenemeleri = new Map<string, Record<string, number>>();
  if (hesapsizSeviyesi.size > 0) {
    const { data: bekleyenler } = await admin
      .from("pdf_deneme_eslesme_bekleyenler")
      .select("liste_ogrenci_id, tarih, tur, yayinevi, ders_sonuclari")
      .eq("durum", "bekliyor")
      .in("liste_ogrenci_id", [...hesapsizSeviyesi.keys()]);
    for (const b of (bekleyenler ?? []) as { liste_ogrenci_id: string; tarih: string; tur: string; yayinevi: string | null; ders_sonuclari: unknown }[]) {
      const anahtar = `${yayineviAnahtari(b.yayinevi)}|${b.tarih}|${b.tur}`;
      const kademe = kademeBul(hesapsizSeviyesi.get(b.liste_ogrenci_id)) === "ortaokul" ? "ortaokul" as const : "lise" as const;
      const net = denemeToplamNeti(Array.isArray(b.ders_sonuclari) ? b.ders_sonuclari as { dogru: number; yanlis: number }[] : [], kademe);
      const harita = hesapsizDenemeleri.get(b.liste_ogrenci_id) ?? {};
      harita[anahtar] = net;
      hesapsizDenemeleri.set(b.liste_ogrenci_id, harita);
      const mevcut = secenekSayaci.get(anahtar);
      if (mevcut) mevcut.katilan += 1;
      else secenekSayaci.set(anahtar, { anahtar, yayinevi: b.yayinevi ?? "—", tarih: b.tarih, tur: b.tur, katilan: 1 });
    }
  }
  const kayipNesil: KayipNesilKaydi[] = kayipNesilTaslak.map((k) => ({
    listeId: k.listeId, adSoyad: k.adSoyad, okulNo: k.okulNo, sinifAdi: k.sinifAdi, hesabiVarMi: k.hesabiVarMi,
    denemeNetleri: hesapsizDenemeleri.get(k.listeId) ?? {},
  }));

  const denemeSecenekleri = [...secenekSayaci.values()]
    // En yeni önce; aynı günde birden çok deneme varsa katılımı yüksek olan.
    .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.katilan - a.katilan);

  // RPC yalnız soru + konu sayıyor; ortaokul öğrencisinin çalışması (migration
  // 0132) üstüne eklenir. Ortaokul öğrencisi azdır, tüm geçmişi tek sorguyla alınır.
  const ortaokulTarihleri = new Map<string, string[]>();
  const ortaokulIdleri = temel.filter((o) => o.kademe === "ortaokul").map((o) => o.ogrenciId);
  if (ortaokulIdleri.length > 0) {
    const { data: ortaokulSatirlari } = await admin.from("ortaokul_calismalar").select("student_id, tarih").in("student_id", ortaokulIdleri);
    for (const r of ((ortaokulSatirlari ?? []) as { student_id: string; tarih: string | null }[])) {
      if (!r.tarih) continue;
      const liste = ortaokulTarihleri.get(r.student_id) ?? [];
      liste.push(r.tarih);
      ortaokulTarihleri.set(r.student_id, liste);
    }
  }
  const bugun = bugununTarihiTR();

  const ogrenciler: AnalizOgrencisiHam[] = temel.map((o) => {
    const ozet = ortaokulHareketiniEkle(ozetler.get(o.ogrenciId), o.ogrenciId, ortaokulTarihleri.get(o.ogrenciId) ?? [], bugun, AKTIFLIK_PENCERESI, TREND_PENCERESI);
    return {
      ...o,
      denemeNetleri: netler.get(o.ogrenciId) ?? {},
      denemeSayisi: Object.keys(netler.get(o.ogrenciId) ?? {}).length,
      aktiflik: ozet?.aktiflik ?? 0,
      gorevToplam: ozet?.gorevToplam ?? 0,
      gorevTamamlanan: ozet?.gorevTamamlanan ?? 0,
      gorevBekleyen: ozet?.gorevBekleyen ?? 0,
      gorevTamamlanmayan: ozet?.gorevTamamlanmayan ?? 0,
      sonDonem: ozet?.sonDonem ?? 0,
      oncekiDonem: ozet?.oncekiDonem ?? 0,
      girisYapmisMi: girisYapanlar.has(o.ogrenciId),
      verisiVarMi: (ozet?.verisiVarMi ?? false) || denemesiOlanlar.has(o.ogrenciId),
    };
  });

  return { ogrenciler, denemeSecenekleri, kayipNesil };
}
