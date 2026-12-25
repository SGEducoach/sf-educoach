// Konu Çalışma ve Soru Çözümü'nde konu yalnız listeden seçilir (25.12.2026;
// önceden Soru Çözümü'nde elle yazılabiliyordu). Liste Ödev Ver'le aynı
// düzende: ana konu, varsa altında alt başlık.
import { odevKonuGruplari, type OdevAnaKonu, type OdevKonuAdayi, type OdevKonuGrubu } from "@/lib/odev-konu-secimi";

export function dersKonuGruplari(konuOnerileri: readonly OdevKonuAdayi[], ders: string): OdevKonuGrubu[] {
  // 0: öğrencinin kendi girişinde "(Tekrar)" etiketi gösterilmez.
  return ders ? odevKonuGruplari(konuOnerileri.filter((k) => k.ders === ders), 0) : [];
}

// Seçili konu ana konuysa kendisi, alt başlıksa bağlı olduğu ana konu.
export function seciliAnaKonu(gruplar: readonly OdevKonuGrubu[], konu: string): OdevAnaKonu | null {
  if (!konu) return null;
  const konular = gruplar.flatMap((g) => g.konular);
  return konular.find((k) => k.konu === konu) ?? konular.find((k) => k.altBasliklar.includes(konu)) ?? null;
}
