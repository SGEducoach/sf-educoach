"use server";

// Yurt oda numarası (kullanıcı isteği 12.12.2026, migration 0192): dijital
// yoklama listesi kâğıt listedeki gibi oda sırasıyla gelir. Kurum müdürü ya
// da yurt sorumlusu müdür yardımcısı girer; kayıt service-role ile, hedefin
// aynı kuruma ait olduğu doğrulanarak yapılır. Anahtar "r:<resmî liste id>"
// ya da "s:<öğrenci id>" (bkz. yurt-cinsiyet-actions.ts). Oda değişince oda
// içindeki sıra silinir; öğrenci yeni odasının sonunda ada göre yer alır.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mudurYardimcisiUyeligiGetir } from "@/lib/mudur-yardimcisi";
import { yurtOdaTemizle } from "@/lib/yurt-listesi";

const UUID = /^[0-9a-f-]{36}$/i;

export async function yurtOdaKaydet(anahtar: string, odaHam: string): Promise<{ error: string | null; oda: string | null }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const admin = createAdminClient();
  const [{ data: profil }, { data: ogretmen }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    admin.from("teachers").select("school_id").eq("id", user.id).maybeSingle(),
  ]);
  let okul: string | null = profil?.role === "mudur" ? ogretmen?.school_id ?? null : null;
  if (!okul && profil?.role === "ogretmen") {
    const uyelik = await mudurYardimcisiUyeligiGetir(admin, user.id);
    if (uyelik?.yurt) okul = uyelik.schoolId;
  }
  if (!okul) return { error: "Oda numarasını yalnız kurum müdürü ya da yurt sorumlusu müdür yardımcısı girebilir.", oda: null };

  const oda = yurtOdaTemizle(String(odaHam ?? ""));
  if (oda === undefined) return { error: "Oda numarası en çok 10 karakter; harf, rakam ya da tire olmalı.", oda: null };
  const tablo = anahtar.startsWith("r:") ? "resmi_ogrenci_listesi" : anahtar.startsWith("s:") ? "students" : null;
  const id = anahtar.slice(2);
  if (!tablo || !UUID.test(id)) return { error: "Seçim geçersiz.", oda: null };

  const { data: mevcut, error: okuma } = await admin.from(tablo).select("yurt_oda").eq("id", id).eq("school_id", okul).maybeSingle();
  if (okuma) return { error: "Oda bilgisi okunamadı (veritabanı güncellemesi bekleniyor olabilir).", oda: null };
  if (!mevcut) return { error: "Öğrenci bulunamadı.", oda: null };
  if ((mevcut as { yurt_oda: string | null }).yurt_oda === oda) return { error: null, oda };
  const { error } = await admin.from(tablo).update({ yurt_oda: oda, yurt_sira: null }).eq("id", id).eq("school_id", okul);
  if (error) return { error: error.message, oda: null };
  revalidatePath("/dashboard", "layout");
  return { error: null, oda };
}
