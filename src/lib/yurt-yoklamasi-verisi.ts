// Yurt dijital yoklamasının sunucu verisi ve yetkisi (migration 0199).
// Tablolarda RLS politikası yok: okuma/yazma servis anahtarıyla, yalnız
// buradaki erişim çözüldükten sonra yapılır.
import type { SupabaseClient } from "@supabase/supabase-js";
import { mudurYardimcisiUyeligiGetir } from "@/lib/mudur-yardimcisi";
import { yurtIkiGrupYetkisi } from "@/lib/yurt-yetki";
import { yurtVerisiGetir } from "@/lib/yurt-listesi-verisi";
import { ogretmeninGrubu, type OgrenciCinsiyeti, type OgretmenCinsiyeti } from "@/lib/yurt-listesi";
import { GRUPLAR, gununOturumlari, yoklamaListesi, yoklamaOzeti, type AlinanYoklama, type YoklamaDegisikligi, type YoklamaKaydi, type YoklamaOturumu, type YurtGunu } from "@/lib/yurt-yoklamasi";
import { tarihEkle } from "@/lib/tarih";

export interface YurtErisimi {
  schoolId: string;
  ad: string;
  /** Müdür, yurt sorumlusu müdür yardımcısı ya da admin: her günü görür, düzeltir, arşivler. */
  yonetici: boolean;
  /** Yoklamasını alabildiği gruplar: kadın öğretmen kız, erkek öğretmen erkek. */
  gruplar: OgrenciCinsiyeti[];
  /** Admin seçtiği kurumda işlem yapar (kullanıcı isteği 1.1.2027). */
  adminMi?: boolean;
}

/** okulId yalnız adminde geçerlidir; diğer rollerde yok sayılır, kendi kurumu kullanılır. */
export async function yurtErisimiGetir(admin: SupabaseClient, userId: string, okulId?: string): Promise<YurtErisimi | null> {
  const [{ data: profil }, { data: ogretmen }] = await Promise.all([
    admin.from("profiles").select("role, ad, aktif").eq("id", userId).maybeSingle(),
    admin.from("teachers").select("school_id, cinsiyet, schools(yurtlu)").eq("id", userId).maybeSingle(),
  ]);
  if (profil?.role === "admin") {
    if (profil.aktif === false || !okulId || !/^[0-9a-f-]{36}$/i.test(okulId)) return null;
    const { data: okul } = await admin.from("schools").select("yurtlu").eq("id", okulId).maybeSingle();
    return okul?.yurtlu === true ? { schoolId: okulId, ad: "Yönetici", yonetici: true, gruplar: [...GRUPLAR], adminMi: true } : null;
  }
  const t = ogretmen as unknown as { school_id: string | null; cinsiyet: string | null; schools: { yurtlu: boolean | null } | null } | null;
  if (!t?.school_id || !t.schools?.yurtlu || profil?.aktif === false || (profil?.role !== "ogretmen" && profil?.role !== "mudur")) return null;
  const [uyelik, ikiGrup] = await Promise.all([
    profil.role === "ogretmen" ? mudurYardimcisiUyeligiGetir(admin, userId) : null,
    yurtIkiGrupYetkisi(admin, userId, profil.role as string, t.school_id),
  ]);
  const kendi = ogretmeninGrubu((t.cinsiyet as OgretmenCinsiyeti | null) ?? null);
  return {
    schoolId: t.school_id, ad: (profil.ad as string | null) ?? "Öğretmen",
    yonetici: profil.role === "mudur" || (uyelik?.yurt === true && uyelik.schoolId === t.school_id),
    gruplar: ikiGrup ? [...GRUPLAR] : kendi ? [kendi] : [],
  };
}

interface OturumSatiri {
  grup: OgrenciCinsiyeti; oturum: YoklamaOturumu; kayitlar: YoklamaKaydi[]; alan_id: string | null; alan_adi: string; created_at: string;
  duzelten_adi: string | null; degisiklikler: YoklamaDegisikligi[] | null; surum: number;
}

/** Tablo yoksa (migration bekliyor) null. gruplar: kullanıcıya gönderilecek gruplar. */
export async function yurtGunuGetir(admin: SupabaseClient, schoolId: string, userId: string, tarih: string, gruplar: OgrenciCinsiyeti[]): Promise<YurtGunu | null> {
  const [oturumlar, arsiv, yurt] = await Promise.all([
    admin.from("yurt_yoklama_oturumlari").select("grup, oturum, kayitlar, alan_id, alan_adi, created_at, duzelten_adi, degisiklikler, surum").eq("school_id", schoolId).eq("tarih", tarih),
    admin.from("yurt_yoklama_arsivi").select("arsivleyen_adi, arsivlendi_at").eq("school_id", schoolId).eq("tarih", tarih).maybeSingle(),
    yurtVerisiGetir(admin, schoolId, userId, false),
  ]);
  if (oturumlar.error || arsiv.error) return null;
  const liste = (g: OgrenciCinsiyeti) => (gruplar.includes(g) ? yoklamaListesi(yurt.ogrenciler, g) : []);
  return {
    tarih,
    yoklamalar: ((oturumlar.data ?? []) as unknown as OturumSatiri[]).filter((s) => gruplar.includes(s.grup)).map((s): AlinanYoklama => ({
      grup: s.grup, oturum: s.oturum, kayitlar: s.kayitlar, alanId: s.alan_id, alanAdi: s.alan_adi, alindiAt: s.created_at,
      duzeltenAdi: s.duzelten_adi, degisiklikler: s.degisiklikler ?? [], surum: s.surum,
    })),
    ogrenciler: { kiz: liste("kiz"), erkek: liste("erkek") },
    arsiv: arsiv.data ? { adi: arsiv.data.arsivleyen_adi as string, an: arsiv.data.arsivlendi_at as string } : null,
  };
}

export interface AyGunu { tarih: string; gelen: number; beklenen: number; yok: number; arsiv: boolean }

/** Arşiv listesi: bir ayın (YYYY-MM) yoklaması ya da arşivi olan günleri. */
export async function yurtAyiGetir(admin: SupabaseClient, schoolId: string, ay: string): Promise<AyGunu[]> {
  const bas = `${ay}-01`;
  const son = `${tarihEkle(bas, 31).slice(0, 7)}-01`;
  const [{ data: oturumlar, error }, { data: arsivler }] = await Promise.all([
    // Ayda en çok 31 × 10 satır; sorgu sınırına (1000) takılmaz.
    admin.from("yurt_yoklama_oturumlari").select("tarih, kayitlar").eq("school_id", schoolId).gte("tarih", bas).lt("tarih", son),
    admin.from("yurt_yoklama_arsivi").select("tarih").eq("school_id", schoolId).gte("tarih", bas).lt("tarih", son),
  ]);
  if (error) throw new Error(error.message);
  const gunler = new Map<string, AyGunu>();
  const gun = (tarih: string) => {
    const g = gunler.get(tarih) ?? { tarih, gelen: 0, beklenen: gununOturumlari(tarih).length * GRUPLAR.length, yok: 0, arsiv: false };
    gunler.set(tarih, g);
    return g;
  };
  for (const o of (oturumlar ?? []) as { tarih: string; kayitlar: YoklamaKaydi[] }[]) { const g = gun(o.tarih); g.gelen++; g.yok += yoklamaOzeti(o.kayitlar).yok; }
  for (const a of (arsivler ?? []) as { tarih: string }[]) gun(a.tarih).arsiv = true;
  return [...gunler.values()].sort((a, b) => b.tarih.localeCompare(a.tarih));
}
