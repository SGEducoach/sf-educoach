"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { gorusmeDogrula, KOCLUK_KAPASITESI, type GorusmeGirdisi } from "@/lib/kocluk";
import { koclukErisimi, koclukKaydiGetir } from "@/lib/kocluk-verisi";
import { bugununTarihiTR } from "@/lib/tarih";

// Koçluğum sunucu eylemleri (migration 0193). Tablolarda RLS politikası yok;
// her eylem kullanıcıyı oturumdan çözer, koç yetkisini ve kaydın sahipliğini
// burada denetler, yazmayı servis anahtarıyla yapar.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YETKI_MESAJI = "Koçluğum yalnız öğretmen hesaplarına açıktır.";

async function baglam() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Oturumunuz bulunamadı. Yeniden giriş yapın." } as const;
  const admin = createAdminClient();
  const erisim = await koclukErisimi(admin, user.id);
  if (!erisim) return { error: YETKI_MESAJI } as const;
  return { error: null, admin, erisim } as const;
}

function yenile() {
  revalidatePath("/dashboard/kocluk");
}

export async function koclugaEkle(studentId: string): Promise<{ error: string | null }> {
  if (!UUID.test(studentId)) return { error: "Öğrenci bulunamadı." };
  const b = await baglam();
  if (b.error) return { error: b.error };
  const { admin, erisim } = b;

  const { data: ogrenci } = await admin.from("students").select("id, school_id").eq("id", studentId).maybeSingle();
  if (!ogrenci || ogrenci.school_id !== erisim.schoolId) return { error: "Yalnız kendi kurumunuzun öğrencisini ekleyebilirsiniz." };

  const { count } = await admin.from("kocluk_ogrencileri").select("id", { count: "exact", head: true })
    .eq("koc_id", erisim.kocId).eq("aktif", true);
  if ((count ?? 0) >= KOCLUK_KAPASITESI) return { error: `Kapasite dolu: aynı anda en fazla ${KOCLUK_KAPASITESI} öğrenci.` };

  const { error } = await admin.from("kocluk_ogrencileri").insert({
    koc_id: erisim.kocId, student_id: studentId, school_id: erisim.schoolId, baslangic: bugununTarihiTR(),
  });
  if (error) {
    if (error.code === "23505") return { error: "Bu öğrenci zaten bir koçla çalışıyor." };
    if (error.code === "23514") return { error: `Kapasite dolu: aynı anda en fazla ${KOCLUK_KAPASITESI} öğrenci.` };
    return { error: "Öğrenci eklenemedi." };
  }
  yenile();
  return { error: null };
}

export async function koclukBitir(koclukId: string): Promise<{ error: string | null }> {
  if (!UUID.test(koclukId)) return { error: "Kayıt bulunamadı." };
  const b = await baglam();
  if (b.error) return { error: b.error };
  const kayit = await koclukKaydiGetir(b.admin, b.erisim.kocId, koclukId);
  if (!kayit || !kayit.aktif) return { error: "Kayıt bulunamadı." };
  const bugun = bugununTarihiTR();
  const { error } = await b.admin.from("kocluk_ogrencileri")
    .update({ aktif: false, bitis: bugun < kayit.baslangic ? kayit.baslangic : bugun })
    .eq("id", koclukId).eq("koc_id", b.erisim.kocId);
  if (error) return { error: "Koçluk sonlandırılamadı." };
  yenile();
  return { error: null };
}

export async function gorusmeKaydet(girdi: { koclukId: string; id: string | null } & GorusmeGirdisi): Promise<{ error: string | null }> {
  if (!UUID.test(girdi.koclukId) || (girdi.id !== null && !UUID.test(girdi.id))) return { error: "Kayıt bulunamadı." };
  const b = await baglam();
  if (b.error) return { error: b.error };
  const kayit = await koclukKaydiGetir(b.admin, b.erisim.kocId, girdi.koclukId);
  if (!kayit || !kayit.aktif) return { error: "Bu öğrenciyle koçluk aktif değil." };

  const { hata, satir } = gorusmeDogrula(girdi, bugununTarihiTR());
  if (hata || !satir) return { error: hata ?? "Görüşme kaydedilemedi." };

  if (girdi.id) {
    const { data, error } = await b.admin.from("kocluk_gorusmeleri")
      .update({ ...satir, updated_at: new Date().toISOString() })
      .eq("id", girdi.id).eq("kocluk_id", kayit.id)
      .select("id");
    if (error || !data?.length) return { error: "Görüşme güncellenemedi." };
  } else {
    const { error } = await b.admin.from("kocluk_gorusmeleri").insert({ ...satir, kocluk_id: kayit.id });
    if (error) return { error: "Görüşme kaydedilemedi." };
  }
  yenile();
  return { error: null };
}

export async function gorusmeSil(koclukId: string, gorusmeId: string): Promise<{ error: string | null }> {
  if (!UUID.test(koclukId) || !UUID.test(gorusmeId)) return { error: "Kayıt bulunamadı." };
  const b = await baglam();
  if (b.error) return { error: b.error };
  const kayit = await koclukKaydiGetir(b.admin, b.erisim.kocId, koclukId);
  if (!kayit) return { error: "Kayıt bulunamadı." };
  const { error } = await b.admin.from("kocluk_gorusmeleri").delete().eq("id", gorusmeId).eq("kocluk_id", kayit.id);
  if (error) return { error: "Görüşme silinemedi." };
  yenile();
  return { error: null };
}
