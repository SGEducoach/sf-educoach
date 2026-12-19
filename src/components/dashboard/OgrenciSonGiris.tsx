import { createAdminClient } from "@/lib/supabase/admin";
import { sonGirisMetni } from "@/lib/ogrenci-son-giris";
import { TEXT, TEXT_MUTED } from "@/lib/theme";

export async function OgrenciSonGiris({ rol, studentId }: {
  rol: "ogretmen" | "mudur" | "veli" | "admin";
  studentId: string;
}) {
  const metin = await sonGirisMetni(createAdminClient(), rol, studentId);
  if (!metin) return null;
  return (
    <span className="inline-flex flex-wrap gap-x-1 text-xs print:hidden" style={{ color: TEXT_MUTED }}>
      Son giriş <strong style={{ color: TEXT }} title="Türkiye saati">{metin}</strong>
    </span>
  );
}
