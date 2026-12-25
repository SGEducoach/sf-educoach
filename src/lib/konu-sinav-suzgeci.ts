// Konu Hakimiyeti ekranının TYT/AYT sekmeleri. İstemcide de kullanıldığı için
// ayrı dosyada: konu-hakimiyeti.ts eşleştirme tablosunu (JSON) içeri alıyor.
import { konuSinavi } from "@/lib/mufredat-konulari";
import { AYT_MUFREDAT_DERSLERI } from "@/lib/types";
import type { AytAlan } from "@/lib/types";

interface SinavSatiri { ders: string; seviye: string }

// 9-10 (ve "TYT" etiketli) konular TYT, 11-12 (ve "AYT" etiketli) konular AYT.
export function satirTytdeGosterilsinMi(satir: SinavSatiri): boolean {
  return konuSinavi(satir) === "TYT";
}
// Kullanıcı geri bildirimi (24.08.2026): "bir SAY öğrencisi AYT İnkılap Tarihi
// görmesin" — AYT sekmesi öğrencinin gerçek alanına göre daraltılır.
export function satirAytdeGosterilsinMi(satir: SinavSatiri, aytAlan: AytAlan): boolean {
  return konuSinavi(satir) === "AYT" && (AYT_MUFREDAT_DERSLERI[aytAlan] ?? []).includes(satir.ders);
}
