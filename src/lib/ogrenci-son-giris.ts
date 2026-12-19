import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/types";

type Admin = ReturnType<typeof createAdminClient>;

const tarih = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit",
  year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

// Yalnız oturum ve öğrenci kapsamı kontrol edilmiş sunucu kodundan çağrılır.
export async function sonGirisMetni(admin: Admin, rol: UserRole, studentId: string) {
  if (!["ogretmen", "mudur", "veli", "admin"].includes(rol)) return null;
  try {
    const { data, error } = await admin.from("ogrenci_son_giris")
      .select("giris_at, eski_kayit").eq("student_id", studentId).maybeSingle();
    if (error) return "Bilgi alınamadı";
    if (!data) return "Giriş kaydı yok";
    const zaman = tarih.format(new Date(data.giris_at));
    return data.eski_kayit ? zaman + " (geçmiş kimlik doğrulaması)" : zaman;
  } catch {
    return "Bilgi alınamadı";
  }
}

// Kayıt hatası kullanıcının geçerli oturumunu engellemesin.
export async function sonGirisiKaydet(admin: Admin, studentId: string) {
  try {
    const { error } = await admin.from("ogrenci_son_giris").upsert({
      student_id: studentId, giris_at: new Date().toISOString(), eski_kayit: false,
    }, { onConflict: "student_id" });
    if (!error) return;
  } catch {
    // Ağ hatasında da kişisel veri içermeyen aynı uyarıyı kullan.
  }
  console.error("Öğrenci son giriş zamanı kaydedilemedi.");
}
