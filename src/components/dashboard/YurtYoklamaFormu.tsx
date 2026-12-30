"use client";

// Bir grubun tek yoklaması: öğrenciler oda oda. Hepsi işaretsiz başlar;
// işaretlenmeyen öğrenci kaldıkça gönderilemez (kimse sessizce var sayılmaz).
import { CheckCheck, Send } from "lucide-react";
import { DURUM_BILGISI, NOT_SINIRI, type AlinanYoklama, type YoklamaDurumu, type YoklamaOgrencisi } from "@/lib/yurt-yoklamasi";
import { BG0, BG1, BLUSH, BORDER, BORDER_STRONG, BUTTER, BUTTER_BG, MINT, MINT_ON, TEXT, TEXT_MUTED } from "@/lib/theme";

export type Isaretler = Record<string, { durum: YoklamaDurumu; not: string }>;
export const DURUM_RENGI: Record<YoklamaDurumu, { zemin: string; yazi: string }> = {
  var: { zemin: MINT, yazi: MINT_ON }, yok: { zemin: BLUSH, yazi: "#fff" }, izinli: { zemin: BUTTER, yazi: "#fff" },
};
const DURUMLAR = Object.keys(DURUM_BILGISI) as YoklamaDurumu[];

export function YurtYoklamaFormu({ ogrenciler, kayit, isaretler, degistir, kaydet, pending, kilit }: {
  ogrenciler: YoklamaOgrencisi[]; kayit: AlinanYoklama | null; isaretler: Isaretler; degistir: (yeni: Isaretler) => void;
  kaydet: (i: Isaretler) => void; pending: boolean; kilit: string | null;
}) {
  // Kayıtta olup bugün listede olmayan öğrenci düzeltmede de görünür.
  const listede = new Set(ogrenciler.map((o) => o.anahtar));
  const hepsi: YoklamaOgrencisi[] = [...ogrenciler, ...(kayit?.kayitlar ?? []).filter((k) => !listede.has(k.anahtar))];
  const odalar = new Map<string, YoklamaOgrencisi[]>();
  for (const o of hepsi) odalar.set(o.oda, [...(odalar.get(o.oda) ?? []), o]);
  const kalan = hepsi.filter((o) => !isaretler[o.anahtar]).length;
  const sayi = (d: YoklamaDurumu) => hepsi.filter((o) => isaretler[o.anahtar]?.durum === d).length;
  const kalanlariVarYap = (liste: YoklamaOgrencisi[]) =>
    degistir({ ...isaretler, ...Object.fromEntries(liste.filter((o) => !isaretler[o.anahtar]).map((o) => [o.anahtar, { durum: "var" as const, not: "" }])) });
  const kapali = pending || kilit !== null;

  if (hepsi.length === 0) {
    return <p className="rounded-3xl p-6 text-center text-sm" style={{ background: BG1, border: `1px solid ${BORDER}`, color: TEXT_MUTED }}>Bu grupta yurt öğrencisi yok.</p>;
  }
  return (
    <section className="flex flex-col gap-3 print:hidden">
      {kilit && <p className="rounded-2xl px-3 py-2 text-sm font-semibold" style={{ background: BUTTER_BG, color: TEXT }}>{kilit}</p>}
      <div className="grid gap-3 xl:grid-cols-2">
        {[...odalar].map(([oda, liste]) => {
          const odaKalan = liste.some((o) => !isaretler[o.anahtar]);
          return (
            <div key={oda} className="rounded-2xl p-3" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
              <div className="mb-1 flex min-h-9 items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold" style={{ color: TEXT }}>{oda ? `Oda ${oda}` : "Odası Yazılmamış"}</h2>
                {odaKalan && !kapali && (
                  <button type="button" onClick={() => kalanlariVarYap(liste)} className="sfec-btn rounded-lg px-3 py-1.5 text-xs font-bold"
                    style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER_STRONG}` }}>Oda Tam</button>
                )}
              </div>
              <ul className="flex flex-col">
                {liste.map((o) => {
                  const i = isaretler[o.anahtar];
                  return (
                    <li key={o.anahtar} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5" style={{ borderTop: `1px solid ${BORDER}` }}>
                      <span className="min-w-0 flex-1 basis-32 text-sm font-semibold" style={{ color: TEXT }}>
                        {o.ad} <span className="text-xs font-normal" style={{ color: TEXT_MUTED }}>{o.sinif}</span>
                      </span>
                      <span className="flex gap-1" role="group" aria-label={o.ad}>
                        {DURUMLAR.map((d) => (
                          <button key={d} type="button" disabled={kapali} aria-pressed={i?.durum === d}
                            onClick={() => degistir({ ...isaretler, [o.anahtar]: { durum: d, not: d === "var" ? "" : i?.not ?? "" } })}
                            className="min-h-10 min-w-12 rounded-lg px-2 text-xs font-bold disabled:cursor-default"
                            style={i?.durum === d ? { background: DURUM_RENGI[d].zemin, color: DURUM_RENGI[d].yazi, border: "1px solid transparent" }
                              : { background: BG0, color: TEXT_MUTED, border: `1px solid ${BORDER_STRONG}` }}>{DURUM_BILGISI[d].ad}</button>
                        ))}
                      </span>
                      {i && i.durum !== "var" && (
                        <input value={i.not} disabled={kapali} maxLength={NOT_SINIRI} placeholder="Not (isteğe bağlı): revir, evci…" aria-label={`${o.ad} için not`}
                          onChange={(e) => degistir({ ...isaretler, [o.anahtar]: { ...i, not: e.target.value } })}
                          className="w-full rounded-lg px-2 py-1.5 text-sm" style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER}` }} />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      {!kilit && (
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-2 rounded-2xl p-2.5 shadow-lg sm:p-3 lg:bottom-3" style={{ background: BG1, border: `1px solid ${BORDER_STRONG}` }}>
          <p className="flex w-full items-baseline justify-between gap-2 text-sm font-semibold sm:block sm:w-auto sm:flex-1" style={{ color: TEXT }} aria-live="polite">
            {kalan > 0 ? `${kalan} öğrenci kaldı` : "Hepsi işaretlendi"}
            <span className="text-xs font-normal sm:block" style={{ color: TEXT_MUTED }}>{sayi("var")} var · {sayi("yok")} yok · {sayi("izinli")} izinli</span>
          </p>
          {kalan > 0 && (
            <button type="button" disabled={kapali} onClick={() => kalanlariVarYap(hepsi)} className="sfec-btn inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2.5 text-xs font-bold sm:flex-none sm:px-3 sm:text-sm"
              style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER_STRONG}` }}><CheckCheck size={15} aria-hidden="true" /> Kalanlar Var</button>
          )}
          <button type="button" disabled={kapali || kalan > 0} onClick={() => kaydet(isaretler)}
            className="sfec-btn inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2.5 text-xs font-bold disabled:opacity-50 sm:flex-none sm:px-4 sm:text-sm" style={{ background: MINT, color: MINT_ON }}>
            <Send size={15} aria-hidden="true" /> {pending ? "Gönderiliyor…" : kayit ? "Güncelle" : "Yoklamayı Gönder"}
          </button>
        </div>
      )}
    </section>
  );
}
