"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAnthropicClient } from "@/lib/anthropic";
import { MUFREDAT_KONULARI } from "@/lib/mufredat-konulari";
import { konuCalismaKonusuGecerliMi, soruKonusuGecerliMi } from "@/lib/konu-calisma-secimi";
import { KONU_ANLATIMI_SISTEM_PROMPTU, icerikTemizle } from "@/lib/konu-anlatimi";
import { SURE_UST_SINIR, SORU_SAYISI_UST_SINIR, GOREV_GERIYE_DONUK_GUN, KATEGORI_GERIYE_DONUK_SINIR, TAKIP_SORUSU, dersSoruSayisi } from "@/lib/types";
import type { DenemeTuru, DenemeZorlugu, HedefeYakinlik, TakipCevabi, VerimlilikDuzeyi } from "@/lib/types";
import { bugununTarihiTR, tarihEkle } from "@/lib/tarih";
import { manipulasyonGirisimiKaydet } from "@/lib/manipulasyon-takip";
import { veriHatasiCevir } from "@/lib/veri-hata-mesaji";

// Faz F — bir veri girişi server-side bir SAYISAL SINIRI aştığı için
// reddedildiğinde (boş alan gibi masum hatalarda DEĞİL) çağrılır; sayaç
// 4'e ulaşınca normal hata mesajının SONUNA bir uyarı eklenir, 5'e
// ulaşınca hesap otomatik askıya alınır (bkz. manipulasyon-takip.ts).
async function manipulasyonliHataMesaji(userId: string, detay: string, normalMesaj: string): Promise<string> {
  const sonuc = await manipulasyonGirisimiKaydet(createAdminClient(), userId, detay);
  if (sonuc.banlandi) {
    return "Hesabınız, tekrarlanan geçersiz veri girişi nedeniyle askıya alındı. Kurumunuzun yetkilisiyle iletişime geçin.";
  }
  if (sonuc.uyariGoster) {
    return `${normalMesaj} Uyarı: Tekrarlanan geçersiz girişler hesabınızın askıya alınmasına yol açabilir.`;
  }
  return normalMesaj;
}

async function requireStudent() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

// Öğrenci "geçmiş tarih için gir" ile bir tarih seçebiliyor — bugünden ileri
// bir tarih ya da bozuk bir değer olmasın diye doğrulanıyor. Boşsa bugün
// kullanılır. geriyeMaksGun, rozet sistemi v2 ile birlikte eklendi: her
// kategorinin kendi geriye dönük sınırı var (bkz. KATEGORI_GERIYE_DONUK_SINIR)
// — sınırsız backdating, rozet/seri sayımını manipüle etmeye açık kapı
// bırakıyordu. DB'de de aynı sınır check constraint olarak duruyor
// (migration 0029) — bu, savunma katmanı.
function tarihDogrula(
  ham: FormDataEntryValue | string | null,
  geriyeMaksGun: number,
): { tarih: string; error: string | null } {
  // bugununTarihiTR(): sunucu (Vercel, UTC) hangi saat diliminde çalışırsa
  // çalışsın "bugün" Türkiye saatine göre hesaplanır — naif
  // `new Date().toISOString()` gece yarısı ile sabah ~03:00 arası bir
  // önceki günü verip geçerli girişleri "ileri tarih" diye reddediyordu.
  const bugun = bugununTarihiTR();
  const deger = (ham ?? "").toString().trim();
  if (!deger) return { tarih: bugun, error: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deger)) return { tarih: bugun, error: "Tarih geçersiz." };
  if (deger > bugun) return { tarih: bugun, error: "İleri bir tarih girilemez." };
  const enEskiTarih = tarihEkle(bugun, -geriyeMaksGun);
  if (deger < enEskiTarih) {
    return { tarih: bugun, error: `En fazla ${geriyeMaksGun} gün geriye dönük giriş yapabilirsin.` };
  }
  return { tarih: deger, error: null };
}

// ============ AI destekli konu anlatımı ============
// Bir ders+konu kombinasyonu için anlatım tek sefer üretilip
// konu_anlatimlari tablosuna kaydediliyor; sonraki her istek oradan
// okunuyor — aynı konu için tekrar Claude API çağrısı yapılmıyor.
// Prompt/temizleme mantığı @/lib/konu-anlatimi'de — admin panelindeki
// "yeniden üret" akışıyla ortak.

export async function konuAnlatimiGetir(ders: string, konu: string) {
  const { supabase } = await requireStudent();
  const dersT = ders.trim();
  const konuT = konu.trim();
  if (!dersT || !konuT) return { icerik: null, seviye: null, error: "Ders/konu bilgisi eksik." };

  const { data: mevcut } = await supabase
    .from("konu_anlatimlari")
    .select("icerik, seviye")
    .eq("ders", dersT)
    .eq("konu", konuT)
    .maybeSingle();

  if (mevcut) return { icerik: mevcut.icerik as string, seviye: mevcut.seviye as string | null, error: null };

  // Öğrencinin yazdığı konu, resmî müfredat listesindeki bir konuyla birebir
  // eşleşiyorsa (aynı ders+konu) sınıf/seviye etiketini oradan alıyoruz.
  const resmiEslesme = MUFREDAT_KONULARI.find((k) => k.ders === dersT && k.konu === konuT);
  const seviye = resmiEslesme?.seviye ?? null;

  let icerik: string;
  try {
    const anthropic = getAnthropicClient();
    const yanit = await anthropic.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 2000,
      system: KONU_ANLATIMI_SISTEM_PROMPTU,
      messages: [{ role: "user", content: `${dersT} dersinden "${konuT}" konusunu anlat.` }],
    });
    const metinBlogu = yanit.content.find((b) => b.type === "text");
    icerik = metinBlogu && "text" in metinBlogu ? icerikTemizle(metinBlogu.text) : "";
    if (!icerik) return { icerik: null, seviye: null, error: "İçerik üretilemedi, lütfen tekrar deneyin." };
  } catch (e) {
    console.error("konu anlatımı üretme hatası:", e);
    return { icerik: null, seviye: null, error: "Konu anlatımı şu anda üretilemedi. Lütfen daha sonra tekrar deneyin." };
  }

  // Önbelleğe yaz — service-role, RLS'i bypass eder (normal kullanıcılar bu
  // tabloya yazamaz, sadece okuyabilir). Yazma başarısız olsa bile üretilen
  // içerik kullanıcıya döner; bir dahaki istekte tekrar üretilir.
  const admin = createAdminClient();
  const { error: kayitHatasi } = await admin
    .from("konu_anlatimlari")
    .upsert({ ders: dersT, konu: konuT, icerik, seviye }, { onConflict: "ders,konu" });
  if (kayitHatasi) console.error("konu anlatımı kaydedilemedi:", kayitHatasi.message);

  return { icerik, seviye, error: null };
}

// Veri giriş sıklığı sistemi kaldırıldı (öğrenciler artık geçmiş tarih için
// de girebiliyor) — haftalık verimlilik anketi artık herkes için aynı, sabit
// bir kurala göre soruluyor: her 3 girişte bir.
async function verimlilikSorulsunMu(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
): Promise<boolean> {
  const { data: sayi } = await supabase.rpc("ogrenci_giris_sayisi", { p_student_id: studentId });
  const count = (sayi as number) ?? 0;
  return count > 0 && count % 3 === 0;
}

// Görev ataması gerçekten bu öğrencinin mi — başkasının atama kimliğiyle
// geriye dönük sınır genişletilemesin diye (bkz. migration 0121, aynı
// kontrol veritabanında da var). Kendi ataması değilse görev bağı hiç
// kurulmaz, normal serbest giriş sınırı uygulanır.
async function gorevAtamasiDogrula(
  supabase: Awaited<ReturnType<typeof createClient>>,
  studentId: string,
  atamaId: string | null,
): Promise<string | null> {
  if (!atamaId) return null;
  const { data } = await supabase.from("gorev_atamalari").select("id").eq("id", atamaId).eq("student_id", studentId).maybeSingle();
  return data ? atamaId : null;
}

// Ödevin kendi konusu öğrencinin listesinde olmasa da (karma sınıfa verilen
// ödev, eski program adı) o ödevin karşılığı olarak kaydedilebilir.
async function gorevinKonusuMu(
  supabase: Awaited<ReturnType<typeof createClient>>, atamaId: string | null, ders: string, konu: string,
): Promise<boolean> {
  if (!atamaId) return false;
  const { data } = await supabase.from("gorev_atamalari").select("gorevler(ders, konu)").eq("id", atamaId).maybeSingle();
  const gorev = (data as unknown as { gorevler: { ders: string; konu: string | null } | null } | null)?.gorevler;
  return gorev?.ders === ders && gorev.konu === konu;
}

// Görev karşılığı girişlerde geriye dönük sınır (bkz. GOREV_GERIYE_DONUK_GUN).
function geriyeSinir(kategori: "konu" | "soru" | "deneme", gorevAtamaId: string | null): number {
  return gorevAtamaId ? Math.max(KATEGORI_GERIYE_DONUK_SINIR[kategori], GOREV_GERIYE_DONUK_GUN) : KATEGORI_GERIYE_DONUK_SINIR[kategori];
}

// Bir veri girişi bir görevin karşılığıysa (gorevAtamaId formData'da geldiyse),
// o görev ataması "tamamlandı" işaretlenir. Hata olsa bile asıl veri girişini
// engellemez — sadece konsola düşer (görev sistemi, veri girişinin üstüne
// kurulu ek bir katman, tersi değil).
async function gorevTamamlaIsaretle(
  supabase: Awaited<ReturnType<typeof createClient>>,
  gorevAtamaId: string,
  studentId: string,
) {
  const { error } = await supabase.from("gorev_atamalari")
    .update({ durum: "tamamlandi" })
    .eq("id", gorevAtamaId)
    .eq("student_id", studentId);
  if (error) console.error("görev tamamlama işaretlenemedi:", error.message);
}

export async function konuCalismaEkle(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const ders = String(formData.get("ders"));
  const konu = String(formData.get("konu") ?? "").trim();
  const sureDakika = Number(formData.get("sureDakika"));
  const hedefeYakinlik = String(formData.get("hedefeYakinlik")) as HedefeYakinlik;
  const takipCevabi = String(formData.get("takipCevabi") ?? "") as TakipCevabi;
  const yayinevi = String(formData.get("yayinevi") ?? "").trim();
  const gorevAtamaId = await gorevAtamasiDogrula(supabase, user.id, String(formData.get("gorevAtamaId") ?? "").trim() || null);
  const { tarih, error: tarihHatasi } = tarihDogrula(formData.get("tarih"), geriyeSinir("konu", gorevAtamaId));

  if (!ders || !konu || !sureDakika || sureDakika <= 0 || !hedefeYakinlik || !yayinevi) {
    return { error: "Lütfen tüm alanları doldurun.", verimlilikSorulsunMu: false };
  }
  // takipCevabi, 1. aşama (hedefeYakinlik) seçimine özel bir soru setinden
  // geliyor (bkz. TAKIP_SORUSU, konu bilme/bilmeme göstergesi) — eşleşme
  // kontrolü hem eksik gönderimi hem de sette olmayan bir kodu yakalıyor.
  if (!TAKIP_SORUSU[hedefeYakinlik]?.secenekler.some(([kod]) => kod === takipCevabi)) {
    return { error: "Lütfen ikinci soruyu da işaretle.", verimlilikSorulsunMu: false };
  }
  if (tarihHatasi) return { error: tarihHatasi, verimlilikSorulsunMu: false };
  if (sureDakika > SURE_UST_SINIR) {
    const mesaj = await manipulasyonliHataMesaji(user.id, `konuCalismaEkle: sureDakika=${sureDakika}`,
      `Süre en fazla ${SURE_UST_SINIR} dakika olabilir (tek oturum için) — haftalık/günlük toplamı buraya girme.`);
    return { error: mesaj, verimlilikSorulsunMu: false };
  }

  const { data: ogrenci } = await supabase.from("students").select("school_id").eq("id", user.id).maybeSingle();
  if (!ogrenci?.school_id || !(await konuCalismaKonusuGecerliMi(supabase, ogrenci.school_id, ders, konu, user.id)
    || await gorevinKonusuMu(supabase, gorevAtamaId, ders, konu))) {
    return { error: "Lütfen konu listesinden geçerli bir konu seçin.", verimlilikSorulsunMu: false };
  }

  const { error } = await supabase.from("konu_calismalar").insert({
    student_id: user.id, ders, konu, sure_dakika: sureDakika, hedefe_yakinlik: hedefeYakinlik,
    takip_cevabi: takipCevabi, yayinevi, tarih, gorev_atama_id: gorevAtamaId,
  });
  if (error) return { error: veriHatasiCevir(error.message), verimlilikSorulsunMu: false };
  if (gorevAtamaId) await gorevTamamlaIsaretle(supabase, gorevAtamaId, user.id);

  const sorulsunMu = await verimlilikSorulsunMu(supabase, user.id);
  revalidatePath("/dashboard");
  return { error: null, verimlilikSorulsunMu: sorulsunMu };
}

export async function soruCozumuEkle(formData: FormData) {
  const { supabase, user } = await requireStudent();
  const ders = String(formData.get("ders"));
  const dogru = Number(formData.get("dogru"));
  const yanlis = Number(formData.get("yanlis"));
  const bos = Number(formData.get("bos") ?? 0);
  const konu = String(formData.get("konu") ?? "").trim();
  const sureDakika = Number(formData.get("sureDakika"));
  const yayinevi = String(formData.get("yayinevi") ?? "").trim();
  const gorevAtamaId = String(formData.get("gorevAtamaId") ?? "").trim() || null;
  const { tarih, error: tarihHatasi } = tarihDogrula(formData.get("tarih"), geriyeSinir("soru", gorevAtamaId));

  if (
    !ders || Number.isNaN(dogru) || Number.isNaN(yanlis) || Number.isNaN(bos) ||
    dogru < 0 || yanlis < 0 || bos < 0 || !sureDakika || sureDakika <= 0 || !yayinevi
  ) {
    return { error: "Lütfen tüm alanları doldurun.", verimlilikSorulsunMu: false };
  }
  if (tarihHatasi) return { error: tarihHatasi, verimlilikSorulsunMu: false };
  // Deneme formunun aksine (dersSoruSayisi ile derse özel bir tavan var)
  // Soru Çözümü'nde serbest metin girişi olduğundan tek, genel bir üst
  // sınır uygulanıyor — bkz. SORU_SAYISI_UST_SINIR yorumu.
  if (dogru > SORU_SAYISI_UST_SINIR || yanlis > SORU_SAYISI_UST_SINIR || bos > SORU_SAYISI_UST_SINIR) {
    const mesaj = await manipulasyonliHataMesaji(user.id, `soruCozumuEkle: dogru=${dogru} yanlis=${yanlis} bos=${bos}`,
      `Tek bir alan için en fazla ${SORU_SAYISI_UST_SINIR} soru girebilirsiniz.`);
    return { error: mesaj, verimlilikSorulsunMu: false };
  }
  // Süre, toplam soru sayısının (doğru+yanlış+boş) iki katını geçemez — soru
  // başına makul bir üst sınır koyup "günlük toplamı tek oturuma girme"
  // hatasını (bkz. SURE_UST_SINIR yorumu) burada da yakalıyor.
  const toplamSoru = dogru + yanlis + bos;
  if (sureDakika > toplamSoru * 2) {
    const mesaj = await manipulasyonliHataMesaji(user.id, `soruCozumuEkle: sureDakika=${sureDakika} toplamSoru=${toplamSoru}`,
      `Süre, toplam soru sayısının (${toplamSoru}) iki katı olan ${toplamSoru * 2} dakikayı geçemez.`);
    return { error: mesaj, verimlilikSorulsunMu: false };
  }

  if (konu) {
    const { data: ogrenci } = await supabase.from("students").select("school_id").eq("id", user.id).maybeSingle();
    if (!ogrenci?.school_id || !(await soruKonusuGecerliMi(supabase, ogrenci.school_id, ders, konu, user.id)
      || await gorevinKonusuMu(supabase, gorevAtamaId, ders, konu))) {
      return { error: "Lütfen konuyu listeden seçin.", verimlilikSorulsunMu: false };
    }
  }

  // kaynak: bu bir görevin karşılığıysa 'ogretmen', öğrencinin kendi
  // inisiyatifiyle girdiyse 'ogrenci' (bkz. Görevler alt sistemi, Faz 3).
  const { error } = await supabase.from("soru_cozumleri").insert({
    student_id: user.id, ders, dogru, yanlis, bos, konu: konu || null, sure_dakika: sureDakika, yayinevi,
    kaynak: gorevAtamaId ? "ogretmen" : "ogrenci", tarih, gorev_atama_id: gorevAtamaId,
  });
  if (error) return { error: veriHatasiCevir(error.message), verimlilikSorulsunMu: false };
  if (gorevAtamaId) await gorevTamamlaIsaretle(supabase, gorevAtamaId, user.id);

  const sorulsunMu = await verimlilikSorulsunMu(supabase, user.id);
  revalidatePath("/dashboard");
  return { error: null, verimlilikSorulsunMu: sorulsunMu };
}

export async function denemeEkle(
  tur: DenemeTuru,
  yayinevi: string,
  hedefeYakinlik: HedefeYakinlik,
  zorluk: DenemeZorlugu,
  dersSonuclari: { ders: string; dogru: number; yanlis: number }[],
  tarihGirdisi?: string,
  zorla = false,
  gorevAtamaId?: string,
): Promise<{ error: string | null; verimlilikSorulsunMu: boolean; benzerUyari?: boolean }> {
  const { supabase, user } = await requireStudent();
  const dogrulanmisAtamaId = await gorevAtamasiDogrula(supabase, user.id, gorevAtamaId ?? null);
  const { tarih, error: tarihHatasi } = tarihDogrula(tarihGirdisi ?? null, geriyeSinir("deneme", dogrulanmisAtamaId));

  if (!yayinevi.trim() || !hedefeYakinlik || !zorluk || dersSonuclari.length === 0) {
    return { error: "Lütfen tüm alanları doldurun.", verimlilikSorulsunMu: false };
  }
  if (tarihHatasi) return { error: tarihHatasi, verimlilikSorulsunMu: false };
  // Ders başına resmî/branş soru sayısı üst sınırı sunucu tarafında da
  // doğrulanıyor (bkz. 9_10_sinif_ekleme_senaryosu.pdf 7.5 — Branş Denemesi
  // sınırlarının sunucuda doğrulanması istendi; TYT/AYT için de aynı kontrol
  // ücretsiz bir ek güvence).
  for (const d of dersSonuclari) {
    const maksSoru = dersSoruSayisi(tur, d.ders);
    if (maksSoru !== undefined && d.dogru + d.yanlis > maksSoru) {
      const mesaj = await manipulasyonliHataMesaji(user.id, `denemeEkle: ${d.ders} dogru=${d.dogru} yanlis=${d.yanlis} maksSoru=${maksSoru}`,
        `${d.ders} için doğru+yanlış toplamı ${maksSoru} soruyu aşamaz.`);
      return { error: mesaj, verimlilikSorulsunMu: false };
    }
  }

  // Okul bu tarih+tür için sonuçları zaten toplu girdiyse (kaynak='ogretmen'),
  // öğrencinin aynı denemeyi bir de kendisinin girip mükerrer/çelişkili kayıt
  // oluşturması engelleniyor — istatistikler ve rozetler tek kaynaktan beslensin.
  const { data: okulKaydi } = await supabase
    .from("denemeler")
    .select("id")
    .eq("student_id", user.id)
    .eq("tarih", tarih)
    .eq("tur", tur)
    .eq("kaynak", "ogretmen")
    .maybeSingle();
  if (okulKaydi) {
    return {
      error: `Bu tarihteki ${tur} denemenin sonucu okul tarafından sisteme yüklendi, tekrar giremezsin.`,
      verimlilikSorulsunMu: false,
    };
  }

  // Benzerlik uyarısı: öğrenci aynı tarih+tür için kendi girişini tekrar mı
  // ekliyor? `zorla` true ise (kullanıcı uyarıyı görüp devam ettiyse) bu
  // kontrol atlanır.
  // (24.08.2026: BRANS artık TYT/AYT ile aynı yapıda — TEK dersten değil,
  // TYT_DERSLERI'nin TAMAMINDAN oluşan tek bir deneme kaydı. Önceki "aynı
  // branş mı" özel kontrolü [dersSonuclari[0]'a bakan] bu yüzden kaldırıldı
  // — artık diğer türlerle birebir aynı, sadece tarih+tür bazlı kontrol var.)
  if (!zorla) {
    const { data: kendiKayitlari } = await supabase
      .from("denemeler")
      .select("id")
      .eq("student_id", user.id)
      .eq("tarih", tarih)
      .eq("tur", tur)
      .eq("kaynak", "ogrenci");
    if ((kendiKayitlari?.length ?? 0) > 0) {
      return { error: null, verimlilikSorulsunMu: false, benzerUyari: true };
    }
  }

  const { data: deneme, error } = await supabase
    .from("denemeler")
    .insert({ student_id: user.id, tur, hedefe_yakinlik: hedefeYakinlik, zorluk, yayinevi, kaynak: "ogrenci", tarih, gorev_atama_id: dogrulanmisAtamaId })
    .select("id")
    .single();

  if (error || !deneme) return { error: error ? veriHatasiCevir(error.message) : "Deneme kaydedilemedi.", verimlilikSorulsunMu: false };

  const { error: sonucError } = await supabase.from("deneme_ders_sonuclari").insert(
    dersSonuclari.map((d) => ({ deneme_id: deneme.id, ders: d.ders, dogru: d.dogru, yanlis: d.yanlis }))
  );
  if (sonucError) return { error: veriHatasiCevir(sonucError.message), verimlilikSorulsunMu: false };
  if (dogrulanmisAtamaId) await gorevTamamlaIsaretle(supabase, dogrulanmisAtamaId, user.id);

  const sorulsunMu = await verimlilikSorulsunMu(supabase, user.id);
  revalidatePath("/dashboard");
  return { error: null, verimlilikSorulsunMu: sorulsunMu };
}

export async function haftalikVerimlilikEkle(duzey: VerimlilikDuzeyi) {
  const { supabase, user } = await requireStudent();
  const { error } = await supabase.from("haftalik_verimlilikler").insert({ student_id: user.id, duzey });
  if (error) return { error: veriHatasiCevir(error.message) };
  revalidatePath("/dashboard");
  return { error: null };
}

// Analiz Motoru Faz A4 — öğrenci kendi hedef net'ini kendi girer (kullanıcı
// kararı, 25.08.2026, açık soru 1). Admin de hedef_bolum deseniyle tutarlı
// olarak düzeltebilir (bkz. yonetici/actions.ts kullaniciProfilGuncelle).
export async function hedefNetGuncelle(hedefNetTyt: number | null, hedefNetAyt: number | null): Promise<{ error: string | null }> {
  const { supabase, user } = await requireStudent();
  for (const [etiket, deger, maks] of [["TYT", hedefNetTyt, 120], ["AYT", hedefNetAyt, 160]] as const) {
    if (deger !== null && (deger < 0 || deger > maks)) return { error: `${etiket} hedef net 0-${maks} arasında olmalı.` };
  }
  const { error } = await supabase.from("students").update({ hedef_net_tyt: hedefNetTyt, hedef_net_ayt: hedefNetAyt }).eq("id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/dashboard");
  return { error: null };
}

