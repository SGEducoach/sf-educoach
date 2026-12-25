// Konu adı eşleştirmesinin ortak türleri ve ölçüm kuralları. Eşlemenin kendisi
// öğrencinin programına göre program-konu-eslesme.ts'te yapılır.
export interface KonuHedefi {
  ders: string;
  konu: string;
  ustKonu: string;
}

export interface KonuAdEslesmesi {
  ders: string;
  kaynak_konu: string;
  hedef_konu: string;
}

export function konuAdiniNormalizeEt(ad: string): string {
  return ad.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

export function konuAdAnahtari(ders: string, konu: string): string {
  return `${konuAdiniNormalizeEt(ders)}|${konuAdiniNormalizeEt(konu)}`;
}

export const MIN_OLCUM_SORUSU = 10;
export const MIN_OLCUM_KAYDI = 2;

export function konuOlcumuYeterliMi(dogru: number, yanlis: number, kayitSayisi: number): boolean {
  return dogru + yanlis >= MIN_OLCUM_SORUSU && kayitSayisi >= MIN_OLCUM_KAYDI;
}

export function beyanOlcumOnerisi(
  beyan: "uzak" | "belirsiz" | "yakin" | null,
  dogru: number,
  yanlis: number,
  kayitSayisi: number,
): "gozden_gecir" | "ilerleme" | null {
  if (!konuOlcumuYeterliMi(dogru, yanlis, kayitSayisi)) return null;
  const oran = dogru / (dogru + yanlis);
  if (beyan === "yakin" && oran <= 0.5) return "gozden_gecir";
  if (beyan === "uzak" && oran >= 0.8) return "ilerleme";
  return null;
}

type ProgramAdi = "yks" | "maarif";

// Metin/ad, geçtiği programlardan en az birinde karşılıksız mı?
export function programAciktaMi(programlar: readonly { konu: string | null }[]): boolean {
  return programlar.some((p) => p.konu === null);
}

// Yöneticinin seçebileceği konular: metnin geçtiği programınkiler. İki programda
// da geçiyorsa Maarif konuları gösterilir; TYT/AYT karşılığı hazır tabloda vardır.
export function programaUygunAdaylar<T extends { programlar: readonly ProgramAdi[] }>(adaylar: readonly T[], programlar: readonly { program: ProgramAdi }[]): T[] {
  const program = programlar.some((p) => p.program === "maarif") ? "maarif" : programlar.length > 0 ? "yks" : null;
  return adaylar.filter((a) => program === null || a.programlar.includes(program));
}
