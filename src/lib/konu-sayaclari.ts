// "Hakim olduğun konu / toplam konu" sayacı (yenilikler_1.txt §1). Payda,
// öğrencinin KENDİ listesindeki seçilebilir konulardır: ana konunun alt başlığı
// varsa alt başlıklar, yoksa ana konu. Ana konuya "hakimim" denmişse altındakiler
// de tamamlanmış sayılır. Eski adlar öğrencinin programındaki karşılığıyla sayılır.
import type { KonuProgrami, OgrenciKonusu } from "@/lib/mufredat-konulari";
import { havuzHedefleri, programKonuCozucuOlustur } from "@/lib/program-konu-eslesme";

export function konuSayaclariHesapla(
  program: KonuProgrami, konular: readonly OgrenciKonusu[], hakimler: readonly { ders: string; konu: string }[],
  altKonular: readonly { ders: string; ustKonu: string; altBaslik: string }[],
): Record<string, { tamamlanan: number; toplam: number }> {
  const cozucu = programKonuCozucuOlustur(havuzHedefleri(altKonular.map((a) => ({ ders: a.ders, ust_konu: a.ustKonu, alt_baslik: a.altBaslik }))), []);
  const tamam = new Set(hakimler.flatMap((h) => {
    const hedef = cozucu.konu(program, h.ders, h.konu);
    return hedef ? [`${hedef.ders}|${hedef.konu}`] : [];
  }));
  const altiOlan = new Set(konular.flatMap((k) => (k.ustKonu ? [`${k.ders}|${k.ustKonu}`] : [])));
  const sayaclar: Record<string, { tamamlanan: number; toplam: number }> = {};
  for (const k of konular) {
    const sayac = (sayaclar[k.ders] ??= { tamamlanan: 0, toplam: 0 });
    if (altiOlan.has(`${k.ders}|${k.konu}`)) continue;
    sayac.toplam++;
    if (tamam.has(`${k.ders}|${k.konu}`) || (k.ustKonu && tamam.has(`${k.ders}|${k.ustKonu}`))) sayac.tamamlanan++;
  }
  return sayaclar;
}
