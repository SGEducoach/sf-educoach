"use server";

// Yurt dijital yoklaması eylemleri (kullanıcı isteği 31.12.2026, migration
// 0199). Öğretmen kendi grubunun bugünkü yoklamasını alır; müdür ve yurt
// sorumlusu müdür yardımcısı her günü görür, düzeltir, arşivler. Admin aynı
// yetkiyi seçtiği kurumda kullanır (1.1.2027): okulId'yi admin verir, diğer
// rollerde yok sayılır. Adminin her değişikliği işlem geçmişine yazılır.
//
// revalidatePath çağrılmıyor: her eylem günün son halini döndürür; sayfa
// yeniden çizilirse yarım kalmış işaretler silinirdi (bkz. oturma-plani-actions).
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bildirimGonder } from "@/lib/bildirim-gonder";
import { pushGonderProfile } from "@/lib/push-send";
import { yurtSorumlulari } from "@/lib/mudur-yardimcisi";
import { grupEtiketi, type OgrenciCinsiyeti } from "@/lib/yurt-listesi";
import {
  DURUM_BILGISI, GRUPLAR, NOT_SINIRI, OTURUM_BILGISI, degisiklikleriBul, gununOturumlari, kayitlariKur, tarihGecerliMi, yoklamaOzeti, yurtGunu,
  type IsaretGirdisi, type YoklamaKaydi, type YoklamaOturumu, type YurtGunu,
} from "@/lib/yurt-yoklamasi";
import { yurtAyiGetir, yurtErisimiGetir, yurtGunuGetir, type AyGunu } from "@/lib/yurt-yoklamasi-verisi";

type GunSonucu = { error: string | null; gun: YurtGunu | null };
const hata = (error: string, gun: YurtGunu | null = null): GunSonucu => ({ error, gun });
const ESKI_SURUM = "Bu yoklama siz açtıktan sonra değişti. Son hali getirildi; değişikliğinizi yeniden yapın.";
const KAPALI = "Bu gün arşivlendi. Değişiklik için önce arşivi açın.";

async function baglam(okulId?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Oturumunuz bulunamadı. Yeniden giriş yapın." } as const;
  const admin = createAdminClient();
  const erisim = await yurtErisimiGetir(admin, user.id, okulId);
  if (!erisim) return { error: "Yurt yoklamasına erişiminiz yok." } as const;
  const gruplar = erisim.yonetici ? GRUPLAR : erisim.gruplar;
  const getir = (tarih: string) => yurtGunuGetir(admin, erisim.schoolId, user.id, tarih, gruplar);
  return { error: null, admin, userId: user.id, erisim, getir } as const;
}

export async function yurtGunuAc(tarih: string, okulId?: string): Promise<GunSonucu> {
  const b = await baglam(okulId);
  if (b.error !== null) return hata(b.error);
  if (!tarihGecerliMi(tarih) || tarih > yurtGunu()) return hata("Geçersiz tarih.");
  if (!b.erisim.yonetici && tarih !== yurtGunu()) return hata("Geçmiş günleri yurt sorumlusu müdür yardımcısı açabilir.");
  const gun = await b.getir(tarih);
  return gun ? { error: null, gun } : hata("Yoklama okunamadı.");
}

export async function yurtAyiAc(ay: string, okulId?: string): Promise<{ error: string | null; gunler: AyGunu[] }> {
  const b = await baglam(okulId);
  if (b.error !== null) return { error: b.error, gunler: [] };
  if (!b.erisim.yonetici) return { error: "Arşivi yurt sorumlusu müdür yardımcısı açabilir.", gunler: [] };
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ay)) return { error: "Geçersiz ay.", gunler: [] };
  try { return { error: null, gunler: await yurtAyiGetir(b.admin, b.erisim.schoolId, ay) }; }
  catch { return { error: "Arşiv okunamadı.", gunler: [] }; }
}

/** surum: düzeltilen kaydın sürümü; yeni yoklamada null. */
export async function yurtYoklamasiKaydet(girdi: { tarih: string; grup: OgrenciCinsiyeti; oturum: YoklamaOturumu; surum: number | null; isaretler: IsaretGirdisi[] }, okulId?: string): Promise<GunSonucu> {
  const b = await baglam(okulId);
  if (b.error !== null) return hata(b.error);
  const { admin, erisim, userId } = b;
  const { tarih, grup, oturum, surum } = girdi;
  if (!tarihGecerliMi(tarih) || tarih > yurtGunu()) return hata("Geçersiz tarih.");
  if (!GRUPLAR.includes(grup) || !gununOturumlari(tarih).includes(oturum)) return hata("Bu günde böyle bir yoklama yok.");
  if (!erisim.yonetici && tarih !== yurtGunu()) return hata("Gün değişti; sayfayı yenileyip bugünün yoklamasını alın.");
  if (!erisim.yonetici && !erisim.gruplar.includes(grup)) return hata("Bu grubun yoklamasını alma yetkiniz yok.");

  const gun = await b.getir(tarih);
  if (!gun) return hata("Yoklama okunamadı.");
  if (gun.arsiv) return hata(erisim.yonetici ? KAPALI : "Bu gün arşivlendi; değiştirilemez.", gun);
  const eski = gun.yoklamalar.find((y) => y.grup === grup && y.oturum === oturum) ?? null;
  if ((eski?.surum ?? null) !== surum) return hata(eski && surum === null ? `Bu yoklamayı ${eski.alanAdi} az önce aldı.` : ESKI_SURUM, gun);
  if (eski?.duzeltenAdi && !erisim.yonetici) return hata(`Bu yoklamayı ${eski.duzeltenAdi} düzeltti; değişikliği ona bildirin.`, gun);

  const sonuc = kayitlariKur(gun.ogrenciler[grup], eski?.kayitlar ?? [], girdi.isaretler);
  if (sonuc.error !== null) return hata(sonuc.error);
  const satir = { school_id: erisim.schoolId, tarih, grup, oturum };
  if (!eski) {
    const { error } = await admin.from("yurt_yoklama_oturumlari").insert({ ...satir, kayitlar: sonuc.kayitlar, alan_id: userId, alan_adi: erisim.ad });
    if (error) return hata(error.code === "23505" ? "Bu yoklama az önce alındı. Son hali getirildi." : "Yoklama kaydedilemedi.", await b.getir(tarih));
    if (!erisim.yonetici) await sorumlularaBildir(b.admin, erisim.schoolId, userId, erisim.ad, grup, oturum, sonuc.kayitlar);
  } else {
    const r = await guncelle(b, satir, eski, sonuc.kayitlar);
    if (r) return hata(r, await b.getir(tarih));
  }
  await adminIzi(b, eski ? "yurt_yoklama_duzelt" : "yurt_yoklama_al", satir);
  return { error: null, gun: await b.getir(tarih) };
}

/** Müdür yardımcısı tablodan tek öğrencinin tek yoklamasını düzeltir. */
export async function yurtKaydiDuzelt(girdi: { tarih: string; grup: OgrenciCinsiyeti; oturum: YoklamaOturumu; surum: number; anahtar: string; durum: string; not: string }, okulId?: string): Promise<GunSonucu> {
  const b = await baglam(okulId);
  if (b.error !== null) return hata(b.error);
  if (!b.erisim.yonetici) return hata("Düzeltmeyi yurt sorumlusu müdür yardımcısı yapabilir.");
  if (!tarihGecerliMi(girdi.tarih) || !(girdi.durum in DURUM_BILGISI)) return hata("Geçersiz düzeltme.");
  const gun = await b.getir(girdi.tarih);
  if (!gun) return hata("Yoklama okunamadı.");
  if (gun.arsiv) return hata(KAPALI, gun);
  const eski = gun.yoklamalar.find((y) => y.grup === girdi.grup && y.oturum === girdi.oturum);
  if (!eski?.kayitlar.some((k) => k.anahtar === girdi.anahtar)) return hata("Kayıt bulunamadı.", gun);
  if (eski.surum !== girdi.surum) return hata(ESKI_SURUM, gun);
  const durum = girdi.durum as YoklamaKaydi["durum"];
  const kayitlar = eski.kayitlar.map((k) => (k.anahtar === girdi.anahtar ? { ...k, durum, not: durum === "var" ? "" : String(girdi.not ?? "").trim().slice(0, NOT_SINIRI) } : k));
  const satir = { school_id: b.erisim.schoolId, tarih: girdi.tarih, grup: girdi.grup, oturum: girdi.oturum };
  const r = await guncelle(b, satir, eski, kayitlar);
  if (!r) await adminIzi(b, "yurt_yoklama_duzelt", satir);
  return { error: r, gun: await b.getir(girdi.tarih) };
}

export async function yurtGunuArsivle(tarih: string, arsivle: boolean, okulId?: string): Promise<GunSonucu> {
  const b = await baglam(okulId);
  if (b.error !== null) return hata(b.error);
  if (!b.erisim.yonetici) return hata("Günü yurt sorumlusu müdür yardımcısı arşivleyebilir.");
  if (!tarihGecerliMi(tarih) || tarih > yurtGunu()) return hata("Geçersiz tarih.");
  const okul = b.erisim.schoolId;
  if (arsivle) {
    // Hiç yoklama yokken arşivlenen gün "yurt kapalı" (tatil) demektir.
    const { error } = await b.admin.from("yurt_yoklama_arsivi").upsert({ school_id: okul, tarih, arsivleyen_id: b.userId, arsivleyen_adi: b.erisim.ad }, { onConflict: "school_id,tarih", ignoreDuplicates: true });
    if (error) return hata("Gün arşivlenemedi.");
  } else {
    const { error } = await b.admin.from("yurt_yoklama_arsivi").delete().eq("school_id", okul).eq("tarih", tarih);
    if (error) return hata("Arşiv açılamadı.");
  }
  await b.admin.from("admin_audit_log").insert({ actor_id: b.userId, eylem: arsivle ? "yurt_yoklama_arsivle" : "yurt_yoklama_arsiv_ac", detay: { school_id: okul, tarih } });
  return { error: null, gun: await b.getir(tarih) };
}

type Baglam = Extract<Awaited<ReturnType<typeof baglam>>, { error: null }>;

async function adminIzi(b: Baglam, eylem: string, detay: Record<string, string>) {
  if (b.erisim.adminMi) await b.admin.from("admin_audit_log").insert({ actor_id: b.userId, eylem, detay });
}

// Sürüm eşleşmezse hiçbir satır güncellenmez: eşzamanlı iki düzeltmeden
// ikincisi birinciyi sessizce ezmez.
async function guncelle(b: Baglam, satir: { school_id: string; tarih: string; grup: string; oturum: string }, eski: YurtGunu["yoklamalar"][number], kayitlar: YoklamaKaydi[]): Promise<string | null> {
  const an = new Date().toISOString();
  const baskasi = b.erisim.yonetici && eski.alanId !== b.userId;
  const { data, error } = await b.admin.from("yurt_yoklama_oturumlari").update({
    kayitlar, surum: eski.surum + 1, updated_at: an,
    degisiklikler: [...eski.degisiklikler, ...degisiklikleriBul(eski.kayitlar, kayitlar, b.erisim.ad, an)].slice(-500),
    ...(baskasi ? { duzelten_id: b.userId, duzelten_adi: b.erisim.ad } : {}),
  }).match(satir).eq("surum", eski.surum).select("id");
  if (error) return "Değişiklik kaydedilemedi.";
  return (data ?? []).length === 0 ? ESKI_SURUM : null;
}

// Bildirim gitmezse yoklama yine kayıtlıdır; hata kullanıcıya yansıtılmaz.
// Öğrenci adı bildirime yazılmaz.
async function sorumlularaBildir(admin: Baglam["admin"], schoolId: string, gonderenId: string, ad: string, grup: OgrenciCinsiyeti, oturum: YoklamaOturumu, kayitlar: YoklamaKaydi[]) {
  try {
    const s = yoklamaOzeti(kayitlar);
    const baslik = `Yurt yoklaması: ${grupEtiketi(grup)}, ${OTURUM_BILGISI[oturum].ad}`;
    const mesaj = `${ad} gönderdi: ${s.var} var, ${s.yok} yok, ${s.izinli} izinli.`;
    const alicilar = (await yurtSorumlulari(admin, schoolId)).filter((id) => id !== gonderenId);
    await Promise.all(alicilar.map(async (id) => {
      await bildirimGonder(admin, id, "yoklama", baslik, mesaj);
      await pushGonderProfile(admin, id, baslik, mesaj, "/dashboard/yurt-yoklamasi");
    }));
  } catch (e) { console.warn("Yurt yoklaması bildirimi gönderilemedi:", e); }
}
