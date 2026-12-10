import type { SupabaseClient } from "@supabase/supabase-js";
import { adNormalize } from "@/lib/validators";
import { AYT_ALAN_ETIKET, AYT_DERSLERI, type AytAlan, type DenemeTuru } from "@/lib/types";
import type { KarneBirinciSayfa } from "@/lib/karne-birinci-sayfa";
import { bransKazanimBasligi } from "@/lib/kazanim-konu-oneri";

export interface DenemeDersSonucu {
  ders: string;
  dogru: number;
  yanlis: number;
}

// Faz P4 (Deneme Net Dağıtımı raporu) — karnenin kazanım (konu bazlı)
// dökümü, deneme_kazanim_sonuclari'ne HAM olarak yazılır (ders adı burada
// TYT_DERSLERI'nin kanonik hali DEĞİL, karnenin kendi alt-ders adı —
// dersAdiNormalize buna uygulanmıyor). Şu an sadece TYT/BRANŞ için
// dolduruluyor (bkz. deneme-pdf-ayristirici.ts P4 notu, AYT taksonomisi
// netleşmedi).
export interface DenemeKazanimSonucu {
  ders: string;
  kazanimMetni: string;
  soru: number;
  dogru: number;
  yanlis: number;
}

function dersAdiNormalize(ad: string): string {
  return ad.trim().replace(/-\d$/, "").replace(/^Felsefe Grubu$/i, "Felsefe");
}

// AYT'de öğrencinin KENDİ ALANININ dersleri kaydedilir (kullanıcı kararı
// 10.12.2026: "aytde sözelcide sayısal sayısalcıda sözel verisi olmasın").
// Öğrenci karnede başka alanın testini de çözmüş olsa o dersler atlanır.
// Adlar AYT_DERSLERI'ndeki kanonik hale çevrilir (elle girişle aynı): EA'da
// Tarih/Coğrafya, Sözel'de Tarih-1/Coğrafya-1. Okuyucular Sözel'i bazen
// "Tarih", EA'yı bazen "Tarih-1" diye verir — ikisi de kabul edilir.
// Eskiden adlar sadeleştiriliyordu (Tarih-1 + Tarih-2 → "Tarih"); Sözel'de
// aynı ders iki kez gidip kayıt düşüyordu (6 Kasım: 12 satır, 9 boş deneme).
// Bütün PDF yolları (yükleme, kuyruk ataması, ön kayıtlı aktarım) buradan geçer.
const AYT_ESDEGER: Record<AytAlan, Record<string, string>> = {
  SAY: {},
  EA: { "Tarih-1": "Tarih", "Coğrafya-1": "Coğrafya" },
  SOZ: { "Tarih": "Tarih-1", "Coğrafya": "Coğrafya-1", "Felsefe": "Felsefe Grubu" },
};
export function aytAlanDersleri(alan: AytAlan, sonuclar: DenemeDersSonucu[]): DenemeDersSonucu[] {
  const izinli = new Set(AYT_DERSLERI[alan]);
  const sonuc = new Map<string, DenemeDersSonucu>();
  for (const s of sonuclar) {
    const ad = s.ders.trim();
    const kanonik = AYT_ESDEGER[alan][ad] ?? ad;
    if (izinli.has(kanonik) && !sonuc.has(kanonik)) sonuc.set(kanonik, { ders: kanonik, dogru: s.dogru, yanlis: s.yanlis });
  }
  return [...sonuc.values()];
}

// Aynı gün + tür için iki yayınevi adı aynı denemeyi mi gösteriyor?
// Büyük/küçük harf, boşluk ve noktalama yok sayılır; biri diğerini içeriyorsa
// ("DUBLÖR" ⊂ "LİMİT(DUBLÖR)") da aynı sayılır. 18.09 denemesi "orbital" ve
// "ORBİTAL" diye iki ayrı kayıt olmuştu — bunu önlemek için.
function yayineviSadelestir(s: string): string {
  return s.toLocaleUpperCase("tr-TR").replace(/[^\p{L}\d]/gu, "");
}

export function yayineviAyniMi(a: string, b: string): boolean {
  const x = yayineviSadelestir(a);
  const y = yayineviSadelestir(b);
  if (x === y) return true;
  if (x.length < 4 || y.length < 4) return false;
  return x.includes(y) || y.includes(x);
}

// Okulun (kaynak='ogretmen') deneme kaydını bulur; yoksa açar. Kullanıcı
// kararı (25.09.2026, "üst üste binmesin"): öğrenci aynı denemeyi (aynı
// tarih + tür) daha önce KENDİSİ girmişse ikinci bir kayıt açılmaz — o kayıt
// silinmeden okul kaydına dönüştürülür ve okulun sonuçları geçerli olur.
// Ters yön zaten kapalı: okul yüklediyse öğrenci/rehber aynı denemeyi
// giremiyor (bkz. veri-actions.ts denemeEkle, rehber-ogrenci-actions.ts).
export async function okulDenemeKaydiniHazirla(
  admin: SupabaseClient,
  input: {
    studentId: string;
    tarih: string;
    tur: DenemeTuru;
    yayinevi?: string;
    yeniKayitAlanlari: Record<string, unknown>;
    pdfAktoruId?: string;
  },
): Promise<{ error: string | null; denemeId: string | null; devralindi: boolean }> {
  const { data: okulKayitlari, error: aramaHatasi } = await admin
    .from("denemeler")
    .select("id, yayinevi")
    .eq("student_id", input.studentId)
    .eq("tarih", input.tarih)
    .eq("tur", input.tur)
    .eq("kaynak", "ogretmen")
    .order("created_at", { ascending: false });
  if (aramaHatasi) return { error: aramaHatasi.message, denemeId: null, devralindi: false };
  // Kullanıcı isteği (25.09.2026, "ikinci ayrı bir net verisi oluşmasın"):
  // yayınevi birebir aynı yazılmasa da ("LİMİT(DUBLÖR)" / "Limit Dublör")
  // aynı deneme sayılır — bkz. yayineviAyniMi.
  // Aynı gün iki farklı deneme olabilir (24.09: LİMİT(DUBLÖR) ve
  // LİMİT(ORBİTAL)). Önce sadeleştirilmiş adı birebir aynı olan; yoksa
  // benzeyen TEK kayıt. Birden çok kayıt benziyorsa ("Limit" ikisinde de
  // geçer) hiçbirine yazılmaz, yeni kayıt açılır — yanlış denemeyi ezmekten iyi.
  const kayitlar = (okulKayitlari ?? []) as { id: string; yayinevi: string | null }[];
  const hedefYayinevi = input.yayinevi;
  const okulKaydi = hedefYayinevi === undefined
    ? kayitlar[0]
    : kayitlar.find((k) => yayineviSadelestir(k.yayinevi ?? "") === yayineviSadelestir(hedefYayinevi))
      ?? (() => {
        const benzeyenler = kayitlar.filter((k) => yayineviAyniMi(k.yayinevi ?? "", hedefYayinevi));
        return benzeyenler.length === 1 ? benzeyenler[0] : undefined;
      })();
  if (okulKaydi) return { error: null, denemeId: okulKaydi.id, devralindi: false };

  const { data: ogrenciKaydi, error: ogrenciAramaHatasi } = await admin
    .from("denemeler")
    .select("id")
    .eq("student_id", input.studentId)
    .eq("tarih", input.tarih)
    .eq("tur", input.tur)
    .eq("kaynak", "ogrenci")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (ogrenciAramaHatasi) return { error: ogrenciAramaHatasi.message, denemeId: null, devralindi: false };
  if (ogrenciKaydi) {
    const guncelleme: Record<string, unknown> = { kaynak: "ogretmen" };
    if (input.yayinevi !== undefined) guncelleme.yayinevi = input.yayinevi;
    const { error: devirHatasi } = await admin.from("denemeler").update(guncelleme).eq("id", ogrenciKaydi.id);
    if (devirHatasi) return { error: devirHatasi.message, denemeId: null, devralindi: false };
    return { error: null, denemeId: ogrenciKaydi.id as string, devralindi: true };
  }

  // Yalnızca PDF yükleme/eşleştirme için yetkili admin veya moderatörün
  // eski tarihli kaydı DB'deki sınırlı RPC üzerinden açılır. Diğer girişler
  // normal 7 günlük tetikleyiciden geçmeye devam eder.
  if (input.pdfAktoruId && input.yayinevi !== undefined) {
    const { data: yeniId, error: olusturmaHatasi } = await admin.rpc("pdf_deneme_eski_tarih_olustur", {
      p_actor_id: input.pdfAktoruId,
      p_student_id: input.studentId,
      p_tarih: input.tarih,
      p_tur: input.tur,
      p_yayinevi: input.yayinevi,
    });
    return { error: olusturmaHatasi?.message ?? null, denemeId: yeniId as string | null, devralindi: false };
  }

  const { data: yeniDeneme, error: olusturmaHatasi } = await admin
    .from("denemeler")
    .insert({ ...input.yeniKayitAlanlari, student_id: input.studentId, tarih: input.tarih, tur: input.tur, kaynak: "ogretmen" })
    .select("id")
    .single();
  if (olusturmaHatasi || !yeniDeneme) {
    return { error: olusturmaHatasi?.message ?? "Deneme oluşturulamadı.", denemeId: null, devralindi: false };
  }
  return { error: null, denemeId: yeniDeneme.id as string, devralindi: false };
}

export async function ogretmenDenemeSonucuKaydet(
  admin: SupabaseClient,
  input: {
    studentId: string;
    tarih: string;
    tur: DenemeTuru;
    yayinevi: string;
    dersSonuclari: DenemeDersSonucu[];
    kazanimSonuclari?: DenemeKazanimSonucu[];
    karneOzeti?: KarneBirinciSayfa;
    pdfAktoruId?: string;
  },
): Promise<{ error: string | null; denemeId: string | null }> {
  // Deneme kaydı açılmadan önce: kaydedilecek ders yoksa boş deneme kalmasın.
  let dersSonuclari = input.dersSonuclari;
  if (input.tur === "AYT") {
    const { data: ogrenci, error: alanHatasi } = await admin.from("students").select("ayt_alan").eq("id", input.studentId).maybeSingle();
    if (alanHatasi) return { error: alanHatasi.message, denemeId: null };
    // Alanı boş (ortaokuldan kalma) öğrencide varsayılan Sayısal.
    const alan = ((ogrenci?.ayt_alan as AytAlan | null) ?? "SAY");
    dersSonuclari = aytAlanDersleri(alan, input.dersSonuclari);
    if (dersSonuclari.length === 0) {
      return { error: `AYT sonucunda öğrencinin alanına (${AYT_ALAN_ETIKET[alan]}) ait ders yok; kaydedilmedi.`, denemeId: null };
    }
  }
  const hazirlik = await okulDenemeKaydiniHazirla(admin, {
    studentId: input.studentId,
    tarih: input.tarih,
    tur: input.tur,
    yayinevi: input.yayinevi,
    pdfAktoruId: input.pdfAktoruId,
    yeniKayitAlanlari: { hedefe_yakinlik: "belirsiz", zorluk: "orta", yayinevi: input.yayinevi },
  });
  if (hazirlik.error || !hazirlik.denemeId) return { error: hazirlik.error ?? "Deneme oluşturulamadı.", denemeId: null };
  const denemeId = hazirlik.denemeId;

  // AYT adları yukarıda kanonik hale getirildi; sadeleştirme Sözel'i bozar.
  const dersAdi = (ad: string) => (input.tur === "AYT" ? ad : dersAdiNormalize(ad));
  const okulDersleri = [...new Set(dersSonuclari.map((sonuc) => dersAdi(sonuc.ders)))];
  const { error: dersHatasi } = await admin.from("deneme_ders_sonuclari").upsert(
    dersSonuclari.map((sonuc) => ({
      deneme_id: denemeId,
      ders: dersAdi(sonuc.ders),
      dogru: sonuc.dogru,
      yanlis: sonuc.yanlis,
    })),
    { onConflict: "deneme_id,ders" },
  );
  if (dersHatasi) return { error: dersHatasi.message, denemeId };

  // Öğrencinin kaydı devralındıysa, okul sonucunda olmayan (öğrencinin
  // girdiği) ders satırları kalmasın — deneme tamamen okulun sonucu olsun.
  if (hazirlik.devralindi) {
    const { data: mevcutDersler } = await admin.from("deneme_ders_sonuclari").select("ders").eq("deneme_id", denemeId);
    const fazlaDersler = (mevcutDersler ?? []).map((d) => d.ders as string).filter((d) => !okulDersleri.includes(d));
    if (fazlaDersler.length > 0) {
      const { error: silmeHatasi } = await admin.from("deneme_ders_sonuclari").delete().eq("deneme_id", denemeId).in("ders", fazlaDersler);
      if (silmeHatasi) console.warn("Devralınan denemede öğrencinin fazla ders satırları silinemedi:", silmeHatasi.message);
    }
  }

  // Faz P4 — kazanım dökümü SUPPLEMENTARY: yoksa/yazılamazsa asıl kayıt
  // (yukarıdaki dersSonuclari) hiç etkilenmesin diye hata döndürülmüyor,
  // sadece konsola loglanıyor. Yeniden yükleme/güncelleme idempotent olsun
  // diye önce bu deneme_id'nin eski kazanım satırları silinip yeniden
  // yazılıyor (deneme_ders_sonuclari'nin aksine benzersiz kısıtı yok —
  // aynı kazanım metni birden fazla soruya karşılık gelebiliyor, bkz.
  // migration 0063).
  if (input.kazanimSonuclari && input.kazanimSonuclari.length > 0) {
    const { error: silmeHatasi } = await admin.from("deneme_kazanim_sonuclari").delete().eq("deneme_id", denemeId);
    if (silmeHatasi) {
      console.warn("Deneme kazanım verisi silinemedi (asıl kayıt etkilenmiyor):", silmeHatasi.message);
    } else {
      const { error: kazanimHatasi } = await admin.from("deneme_kazanim_sonuclari").insert(
        input.kazanimSonuclari.map((k) => ({
          deneme_id: denemeId,
          // Branş denemesi kazanımları müfredata bağlanmaz (bkz. kazanim-konu-oneri.ts).
          ders: input.tur === "BRANS" ? bransKazanimBasligi(k.ders) : k.ders,
          kazanim_metni: k.kazanimMetni,
          soru: k.soru,
          dogru: k.dogru,
          yanlis: k.yanlis,
        })),
      );
      if (kazanimHatasi) console.warn("Deneme kazanım verisi kaydedilemedi (asıl kayıt etkilenmiyor):", kazanimHatasi.message);
    }
  }

  // Karnenin 1. sayfası (puan/sıralama, ders ortalamaları, cevaplar —
  // migration 0123). Kazanım gibi EK veri: yazılamazsa (ör. migration henüz
  // uygulanmadıysa) asıl kayıt etkilenmesin diye yalnızca loglanıyor.
  if (input.karneOzeti && (input.karneOzeti.puanlar.length > 0 || input.karneOzeti.testler.length > 0)) {
    const { error: karneHatasi } = await admin.from("deneme_karne_ozetleri").upsert({
      deneme_id: denemeId,
      puanlar: input.karneOzeti.puanlar,
      ders_ortalamalari: input.karneOzeti.dersler,
      cevaplar: input.karneOzeti.testler,
      updated_at: new Date().toISOString(),
    }, { onConflict: "deneme_id" });
    if (karneHatasi) console.warn("Deneme karne özeti kaydedilemedi (asıl kayıt etkilenmiyor):", karneHatasi.message);
  }

  return { error: null, denemeId };
}

// Müdür PDF'yi öğrenci hesabı açılmadan önce yükleyebilir. Sonuçlar
// eşleştirme kuyruğunda tutulur ve ön kayıt, gerçek hesaba dönüştüğü anda
// aynı manuel deneme kayıt biçimiyle öğrenciye aktarılır.
export async function bekleyenPdfSonuclariniOgrenciyeAktar(
  admin: SupabaseClient,
  input: { schoolId: string; pendingId: string; studentId: string; ad: string },
): Promise<{ aktarilan: number; atlanan: number; error: string | null }> {
  const [{ data: onKayitlar, error: onKayitHatasi }, { data: aktifler, error: aktifHatasi }, { data: bekleyenler, error: bekleyenHatasi }] = await Promise.all([
    admin.from("pending_dershane_ogrenciler").select("id, ad").eq("school_id", input.schoolId).is("kullanildi_at", null),
    // Mezunlar (class_id boş, migration 0188) yeni denemeyle eşleşmez.
    admin.from("students").select("id, profiles!students_id_fkey(ad)").eq("school_id", input.schoolId).not("class_id", "is", null),
    admin.from("pdf_deneme_eslesme_bekleyenler").select("id, ad_soyad_ham, ders_sonuclari, yayinevi, tarih, tur, olusturan_mudur_id")
      .eq("school_id", input.schoolId).eq("durum", "bekliyor"),
  ]);

  const sorguHatasi = onKayitHatasi ?? aktifHatasi ?? bekleyenHatasi;
  if (sorguHatasi) return { aktarilan: 0, atlanan: 0, error: sorguHatasi.message };

  const adNorm = adNormalize(input.ad);
  const adaUyanOnKayitlar = (onKayitlar ?? []).filter((satir) => adNormalize(String(satir.ad)) === adNorm);
  type AktifSatir = { id: string; profiles: { ad: string } | null };
  const adaUyanAktifler = ((aktifler ?? []) as unknown as AktifSatir[])
    .filter((satir) => satir.profiles && adNormalize(satir.profiles.ad) === adNorm);
  const adaUyanBekleyenler = (bekleyenler ?? []).filter((satir) => adNormalize(String(satir.ad_soyad_ham)) === adNorm);

  // Aynı isimli birden fazla ön kayıt/aktif öğrenci varsa ad-soyad tek başına
  // güvenli değildir. Yanlış öğrenciye yazmak yerine yönetici kuyruğunda bırak.
  const guvenliEslesme = adaUyanOnKayitlar.length === 1 &&
    adaUyanOnKayitlar[0].id === input.pendingId &&
    adaUyanAktifler.length === 1 &&
    adaUyanAktifler[0].id === input.studentId;
  if (!guvenliEslesme) {
    return { aktarilan: 0, atlanan: adaUyanBekleyenler.length, error: null };
  }

  let aktarilan = 0;
  let atlanan = 0;
  for (const bekleyen of adaUyanBekleyenler) {
    const sonuc = await ogretmenDenemeSonucuKaydet(admin, {
      studentId: input.studentId,
      tarih: String(bekleyen.tarih),
      tur: String(bekleyen.tur) as DenemeTuru,
      yayinevi: String(bekleyen.yayinevi),
      pdfAktoruId: bekleyen.olusturan_mudur_id ? String(bekleyen.olusturan_mudur_id) : undefined,
      dersSonuclari: bekleyen.ders_sonuclari as unknown as DenemeDersSonucu[],
    });
    if (sonuc.error) {
      atlanan++;
      continue;
    }

    const { error: guncellemeHatasi } = await admin.from("pdf_deneme_eslesme_bekleyenler")
      .update({ durum: "atandi", atanan_student_id: input.studentId })
      .eq("id", bekleyen.id).eq("durum", "bekliyor");
    if (guncellemeHatasi) atlanan++;
    else aktarilan++;
  }

  return { aktarilan, atlanan, error: null };
}
