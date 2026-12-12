// Yurt yoklama listelerinde kız ve erkek gruplarının ikisini de hazırlama
// yetkisi (kullanıcı isteği 12.12.2026). Öğretmen yalnız kendi cinsiyetinin
// grubunu hazırlar; müdür, yurt sorumlusu müdür yardımcısı ve kurum
// moderatörü ikisini de hazırlar. Admin kurum seçerek girer (ayrı yol).
import type { SupabaseClient } from "@supabase/supabase-js";
import { mudurYardimcisiUyeligiGetir } from "@/lib/mudur-yardimcisi";

export async function yurtIkiGrupYetkisi(admin: SupabaseClient, userId: string, rol: string | null | undefined, schoolId: string): Promise<boolean> {
  if (rol === "mudur") return true;
  if (rol !== "ogretmen") return false;
  const [uyelik, { data: moderator }] = await Promise.all([
    mudurYardimcisiUyeligiGetir(admin, userId),
    admin.from("school_moderators").select("school_id").eq("profile_id", userId).eq("school_id", schoolId).maybeSingle(),
  ]);
  return (uyelik?.yurt === true && uyelik.schoolId === schoolId) || !!moderator;
}
