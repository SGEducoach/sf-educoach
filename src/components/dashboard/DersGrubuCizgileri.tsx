"use client";

// Ders bazlı ortalama net grafiğinde Fen ve Sosyal çubuklarının üstündeki
// kapsayan çizgi ve toplam net ortalaması (kullanıcı isteği 25.12.2026).
// Recharts grafiğinin İÇİNE konur; konumunu grafiğin kendi ölçeklerinden alır.
import { useXAxisScale, useYAxisScale } from "recharts";
import { dersGrubu, type DersGrubu, type dersGrafigiHazirla } from "@/lib/deneme-ders-ozeti";
import { BG1, SKY, TEXT } from "@/lib/theme";

// Koyu ve açık zeminde renk körlüğü ayrımı ve karşıtlığı ölçülerek seçildi (SKY ile birlikte).
const GRUP_RENGI: Record<DersGrubu, string> = { Fen: "#0F9F8F", Sosyal: "#A855F7" };
export function dersCubukRengi(ders: string): string {
  const grup = dersGrubu(ders);
  return grup ? GRUP_RENGI[grup] : SKY;
}

/**
 * Grafiğin üst kenar boşluğu. Çubuk değeri + çizgi + yazı 46 px ister; grup
 * çubukları alçaksa bu yer çizim alanında zaten vardır, boşluk büyütülmez.
 */
export function grupCizgisiUstBosluk(enYuksek: number, eksenUstu: number): number {
  return Math.max(18, Math.ceil(46 - (1 - enYuksek / eksenUstu) * 150));
}
const UC = 6;
const KENAR = 4;

export function DersGrubuCizgileri({ cizgiler }: { cizgiler: ReturnType<typeof dersGrafigiHazirla>["cizgiler"] }) {
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (!x || !y || cizgiler.length === 0) return null;
  // İki çizgi aynı hizada: en yüksek grup çubuğunun değer yazısının üstünde.
  const tepe = y(Math.max(...cizgiler.map((c) => c.enYuksek)));
  if (tepe === undefined) return null;
  const cizgiY = tepe - 24;
  return (
    <g className="sfec-ders-toplami">
      {cizgiler.map((c) => {
        const bas = x(c.ilk, { position: "start" });
        const son = x(c.son, { position: "end" });
        if (bas === undefined || son === undefined) return null;
        const sol = bas + KENAR;
        const sag = son - KENAR;
        const net = c.net.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
        return (
          <g key={c.ad}>
            <title>{`${c.ad} toplam net ortalaması: ${net} (${c.denemeSayisi} deneme)`}</title>
            <path d={`M${sol},${cizgiY + UC} V${cizgiY + 4} Q${sol},${cizgiY} ${sol + 4},${cizgiY} H${sag - 4} Q${sag},${cizgiY} ${sag},${cizgiY + 4} V${cizgiY + UC}`}
              fill="none" stroke={GRUP_RENGI[c.ad]} strokeWidth={2} strokeLinecap="round" />
            <text x={(sol + sag) / 2} y={cizgiY - 7} textAnchor="middle" fill={TEXT} fontSize={11} fontWeight={600}
              stroke={BG1} strokeWidth={5} strokeLinejoin="round" paintOrder="stroke">
              {c.ad} <tspan fontSize={13} fontWeight={800}>{net}</tspan> net
            </text>
          </g>
        );
      })}
    </g>
  );
}
