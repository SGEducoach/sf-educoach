import type { KonuProgrami } from "@/lib/mufredat-konulari";
import { BLUSH, MINT, TEXT_MUTED } from "@/lib/theme";

export const PROGRAM_ADI: Record<KonuProgrami, string> = { yks: "12 ve mezun (TYT/AYT)", maarif: "9-10-11 (Maarif)" };

// Bir karne metninin / konu adının her programda ekranlarda kullanılan karşılığı.
export function ProgramKarsiliklari({ programlar }: { programlar: { program: KonuProgrami; konu: string | null }[] }) {
  if (programlar.length === 0) return null;
  return <div className="mt-1 flex flex-col gap-0.5 text-[11px]" style={{ color: TEXT_MUTED }}>
    {programlar.map((p) => <span key={p.program}>
      {PROGRAM_ADI[p.program]}:{" "}
      <span className="font-semibold" style={{ color: p.konu ? MINT : BLUSH }}>{p.konu ?? "Açıkta"}</span>
    </span>)}
  </div>;
}
