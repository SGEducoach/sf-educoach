"use client";

// Günün tek sayfası: kız ve erkek yan yana, satırlar oda sırasıyla öğrenci,
// sütunlar o günün yoklamaları. Yazdır, yalnız bu sayfayı tek A4'e basar.
import { useState } from "react";
import { Archive, ArchiveRestore, CalendarOff, ChevronLeft, ChevronRight, Lock, Printer, RefreshCw } from "lucide-react";
import type { AyGunu } from "@/lib/yurt-yoklamasi-verisi";
import { grupEtiketi, type OgrenciCinsiyeti } from "@/lib/yurt-listesi";
import { tarihEkle } from "@/lib/tarih";
import {
  DURUM_BILGISI, GRUPLAR, NOT_SINIRI, OTURUM_BILGISI, eksikYoklamalar, grupTablosu, gununOturumlari, yoklamaOzeti,
  type TabloSatiri, type YoklamaDurumu, type YoklamaOturumu, type YurtGunu,
} from "@/lib/yurt-yoklamasi";
import { DURUM_RENGI } from "@/components/dashboard/YurtYoklamaFormu";
import { BG0, BG1, BLUSH, BLUSH_BG, BORDER, BORDER_STRONG, BUTTER_BG, MINT, MINT_ON, SKY, TEXT, TEXT_MUTED } from "@/lib/theme";

type Hedef = { grup: OgrenciCinsiyeti; oturum: YoklamaOturumu };
const tarihYaz = (t: string, s: Intl.DateTimeFormatOptions) => new Date(`${t}T12:00:00Z`).toLocaleDateString("tr-TR", { ...s, timeZone: "UTC" });
const an = (t: string, tarihli = false) => new Date(t).toLocaleString("tr-TR", { ...(tarihli ? { day: "2-digit", month: "2-digit", year: "numeric" } : {}), hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
const dugme = { background: BG0, color: TEXT, border: `1px solid ${BORDER_STRONG}` } as const;
const dugmeSinifi = "sfec-btn inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50";

export function YurtYoklamaGunu({ gun, bugun, ay, ayGunleri, kurumAdi, pending, mesaj, form, hedef, hedefSec, tarihAc, ayAc, duzelt, arsivle }: {
  gun: YurtGunu; bugun: string; ay: string; ayGunleri: AyGunu[]; kurumAdi: string; pending: boolean; mesaj: React.ReactNode;
  form: React.ReactNode; hedef: Hedef | null; hedefSec: (h: Hedef | null) => void; tarihAc: (t: string) => void; ayAc: (ay: string) => void;
  duzelt: (h: Hedef, surum: number, anahtar: string, durum: YoklamaDurumu, not: string) => void; arsivle: (a: boolean) => void;
}) {
  const [onayTarihi, setOnayTarihi] = useState<string | null>(null);
  const [hucre, setHucre] = useState<(Hedef & { anahtar: string }) | null>(null);
  const oturumlar = gununOturumlari(gun.tarih);
  // Yoklama hiç gelmeden kapatılan gün: yurt kapalı (tatil).
  const bosGun = gun.yoklamalar.length === 0;
  const eksik = eksikYoklamalar(gun);
  const eksikMetni = GRUPLAR.map((g) => ({ g, l: eksik.filter((e) => e.grup === g) })).filter((x) => x.l.length > 0)
    .map((x) => `${x.g === "kiz" ? "Kız" : "Erkek"}: ${x.l.map((e) => OTURUM_BILGISI[e.oturum].ad).join(", ")}`).join(" · ");
  const tablolar = GRUPLAR.map((grup) => ({ grup, satirlar: grupTablosu(gun, grup) }));

  // Çıktı tek A4 dikey sayfaya sığar: satır yüksekliği (en çok 5,6 mm)
  // öğrenci sayısına ve tablo altındaki not/alan satırlarına göre küçülür.
  const notlar = (satirlar: TabloSatiri[]) => satirlar.flatMap((s) => {
    const notlu = oturumlar.filter((o) => s.hucreler[o]?.not);
    return [...new Set(notlu.map((o) => s.hucreler[o]!.not))].map((n) => `${s.ad} (${notlu.filter((o) => s.hucreler[o]!.not === n).map((o) => OTURUM_BILGISI[o].kisa).join(", ")}): ${n}`);
  });
  const alanlar = (grup: OgrenciCinsiyeti) => gun.yoklamalar.filter((y) => y.grup === grup).sort((a, b) => oturumlar.indexOf(a.oturum) - oturumlar.indexOf(b.oturum))
    .map((y) => `${OTURUM_BILGISI[y.oturum].kisa} ${y.alanAdi} ${an(y.alindiAt)}${y.duzeltenAdi ? ` (düzelten ${y.duzeltenAdi})` : ""}`).join(" · ");
  const satirSayisi = (metin: string) => Math.ceil((metin.length + 8) / 62);
  const satirMm = Math.min(5.6, ...tablolar.map((t) =>
    (212 - (satirSayisi(notlar(t.satirlar).join("; ")) + satirSayisi(alanlar(t.grup))) * 2.8) / (t.satirlar.length + 3))).toFixed(2);

  const ayKaydir = (n: number) => { const [y, a] = ay.split("-").map(Number); ayAc(new Date(Date.UTC(y, a - 1 + n, 1)).toISOString().slice(0, 7)); };
  const acikSatir = hucre && tablolar.find((t) => t.grup === hucre.grup)?.satirlar.find((s) => s.anahtar === hucre.anahtar);
  const acikYoklama = hucre && gun.yoklamalar.find((y) => y.grup === hucre.grup && y.oturum === hucre.oturum);

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl p-4 sm:p-5 print:hidden" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-xl font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Yurt Yoklaması</h1>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={pending} onClick={() => tarihAc(tarihEkle(gun.tarih, -1))} className={dugmeSinifi} style={dugme} aria-label="Önceki gün"><ChevronLeft size={16} /></button>
            <input type="date" value={gun.tarih} max={bugun} disabled={pending} aria-label="Yoklama tarihi" onChange={(e) => { if (e.target.value && e.target.value <= bugun) tarihAc(e.target.value); }}
              className="min-h-10 rounded-xl px-3 text-sm font-semibold" style={dugme} />
            <button type="button" disabled={pending || gun.tarih >= bugun} onClick={() => tarihAc(tarihEkle(gun.tarih, 1))} className={dugmeSinifi} style={dugme} aria-label="Sonraki gün"><ChevronRight size={16} /></button>
            {gun.tarih !== bugun && <button type="button" disabled={pending} onClick={() => tarihAc(bugun)} className={dugmeSinifi} style={dugme}>Bugün</button>}
            <button type="button" disabled={pending} onClick={() => tarihAc(gun.tarih)} className={dugmeSinifi} style={dugme} aria-label="Yenile"><RefreshCw size={15} /></button>
          </div>
        </div>
        {gun.arsiv ? (
          <p className="flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold" style={{ background: BG0, color: TEXT }}>
            <Lock size={15} aria-hidden="true" /> {bosGun ? "Yurt Kapalı (Tatil)" : "Arşivlendi"}: {gun.arsiv.adi}, {an(gun.arsiv.an, true)}</p>
        ) : eksik.length > 0 && (
          <p className="rounded-2xl px-3 py-2 text-sm" style={{ background: BUTTER_BG, color: TEXT }}><b>Gelmeyen yoklama:</b> {eksikMetni}</p>
        )}
        <div className="flex flex-wrap gap-2">
          {gun.arsiv ? (
            <button type="button" disabled={pending} onClick={() => arsivle(false)} className={dugmeSinifi} style={dugme}><ArchiveRestore size={15} aria-hidden="true" /> {bosGun ? "Yurt Kapalı İşaretini Kaldır" : "Arşivi Aç"}</button>
          ) : bosGun ? (
            <button type="button" disabled={pending} onClick={() => arsivle(true)} className={dugmeSinifi} style={dugme}><CalendarOff size={15} aria-hidden="true" /> Yurt Kapalı (Tatil)</button>
          ) : onayTarihi === gun.tarih ? (
            <>
              <button type="button" disabled={pending} onClick={() => { setOnayTarihi(null); arsivle(true); }} className={dugmeSinifi} style={{ background: BLUSH, color: "#fff" }}>
                {eksik.length} Yoklama Eksik, Yine de Arşivle</button>
              <button type="button" onClick={() => setOnayTarihi(null)} className={dugmeSinifi} style={dugme}>Vazgeç</button>
            </>
          ) : (
            <button type="button" disabled={pending} onClick={() => { if (eksik.length > 0) setOnayTarihi(gun.tarih); else arsivle(true); }}
              className={dugmeSinifi} style={{ background: MINT, color: MINT_ON }}><Archive size={15} aria-hidden="true" /> Günü Arşivle</button>
          )}
          <button type="button" onClick={() => window.print()} className={dugmeSinifi} style={{ background: SKY, color: "#fff" }}><Printer size={15} aria-hidden="true" /> Yazdır</button>
        </div>
        {mesaj}
      </section>

      {hedef && form ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <h2 className="text-base font-extrabold" style={{ color: TEXT }}>{grupEtiketi(hedef.grup)} · {OTURUM_BILGISI[hedef.oturum].ad}</h2>
            <button type="button" onClick={() => hedefSec(null)} className={dugmeSinifi} style={dugme}>Günün Sayfasına Dön</button>
          </div>
          {form}
        </>
      ) : (
        <section className="sfec-yoklama-yazdir rounded-3xl p-3 sm:p-5" style={{ background: BG1, border: `1px solid ${BORDER}`, ["--yoklama-satir" as string]: `${satirMm}mm` }}>
          <header className="mb-3 text-center">
            <p className="hidden text-sm font-bold print:block">{kurumAdi}</p>
            <h2 className="text-base font-extrabold" style={{ color: TEXT }}><span className="hidden print:inline">Yurt Yoklaması · </span>{tarihYaz(gun.tarih, { day: "numeric", month: "long", year: "numeric", weekday: "long" })}</h2>
          </header>
          <div className="sfec-yoklama-gruplar grid items-start gap-5 xl:grid-cols-2">
            {tablolar.map(({ grup, satirlar }) => {
              const alinan = gun.yoklamalar.filter((y) => y.grup === grup);
              const bul = (o: YoklamaOturumu) => alinan.find((y) => y.oturum === o);
              const grupNotlari = notlar(satirlar);
              return (
                <div key={grup} className="min-w-0">
                  <h3 className="mb-2 text-sm font-extrabold" style={{ color: TEXT }}>{grupEtiketi(grup)} <span className="font-semibold" style={{ color: TEXT_MUTED }}>({satirlar.length})</span></h3>
                  {satirlar.length === 0 ? <p className="text-sm" style={{ color: TEXT_MUTED }}>Bu grupta yurt öğrencisi yok.</p> : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-xs sm:text-sm" style={{ color: TEXT }}>
                        <thead>
                          <tr>
                            <th scope="col" className="h-10 w-8 px-0.5 py-1 text-left text-xs sm:w-10 sm:px-1" style={{ color: TEXT_MUTED }}>Oda</th>
                            <th scope="col" className="px-1 py-1 text-left text-xs" style={{ color: TEXT_MUTED }}>Öğrenci</th>
                            {oturumlar.map((o) => (
                              <th key={o} scope="col" className="w-7 px-px py-1 text-center text-xs sm:w-9 sm:px-0.5">
                                {bul(o) || gun.arsiv ? <abbr title={OTURUM_BILGISI[o].ad} className="no-underline">{OTURUM_BILGISI[o].kisa}</abbr> : (
                                  <button type="button" onClick={() => hedefSec({ grup, oturum: o })} title={`${OTURUM_BILGISI[o].ad} gelmedi; siz alın`} aria-label={`${OTURUM_BILGISI[o].ad} gelmedi; siz alın`}
                                    className="min-h-8 w-7 rounded-lg font-bold sm:w-8" style={{ border: `1px dashed ${BORDER_STRONG}`, color: SKY }}>{OTURUM_BILGISI[o].kisa}</button>
                                )}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {satirlar.map((s, i) => {
                            const yeniOda = i === 0 || satirlar[i - 1].oda !== s.oda;
                            return (
                              <tr key={s.anahtar} style={{ borderTop: `1px solid ${yeniOda ? BORDER_STRONG : BORDER}` }}>
                                <td className="px-0.5 font-bold sm:px-1">{yeniOda ? s.oda || "–" : ""}</td>
                                <th scope="row" className="sfec-yoklama-ad px-1 py-1 text-left font-semibold"><div><span style={{ ["--yoklama-ad" as string]: Math.min(1, 31 / s.ad.length).toFixed(2) }}>{s.ad}</span> <span className="text-xs font-normal" style={{ color: TEXT_MUTED }}>{s.sinif}</span></div></th>
                                {oturumlar.map((o) => {
                                  const h = s.hucreler[o];
                                  const renk = h && h.durum !== "var" ? { background: DURUM_RENGI[h.durum].zemin, color: DURUM_RENGI[h.durum].yazi } : { color: h ? MINT : TEXT_MUTED };
                                  return (
                                    <td key={o} className="px-px py-0.5 text-center sm:px-0.5">
                                      {h ? (
                                        <button type="button" disabled={pending} onClick={() => setHucre({ grup, oturum: o, anahtar: s.anahtar })}
                                          aria-label={`${s.ad}, ${OTURUM_BILGISI[o].ad}: ${DURUM_BILGISI[h.durum].ad}${h.not ? `, ${h.not}` : ""}`} title={h.not || undefined}
                                          className="h-9 w-7 rounded-lg text-sm font-extrabold sm:h-8 sm:w-8" style={renk}>{DURUM_BILGISI[h.durum].isaret}</button>
                                      ) : <span aria-label="Yoklama yok" style={renk}>·</span>}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                          {(["yok", "izinli"] as const).map((d) => (
                            <tr key={d} style={{ borderTop: `1px solid ${BORDER_STRONG}` }}>
                              <td /><th scope="row" className="px-1 py-1 text-left text-xs font-bold" style={{ color: TEXT_MUTED }}>{DURUM_BILGISI[d].ad} sayısı</th>
                              {oturumlar.map((o) => <td key={o} className="text-center text-xs font-extrabold">{bul(o) ? yoklamaOzeti(bul(o)!.kayitlar)[d] : "–"}</td>)}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="sfec-yoklama-dip mt-2 text-xs leading-snug" style={{ color: TEXT_MUTED }}>
                    {grupNotlari.length > 0 && <p><b>Notlar:</b> {grupNotlari.join("; ")}</p>}
                    {alinan.length > 0 && <p><b>Alan:</b> {alanlar(grup)}</p>}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="sfec-yoklama-dip mt-3 text-xs" style={{ color: TEXT_MUTED }}>✓ var · Y yok · İ izinli · A akşam yoklaması · E etüt{oturumlar.length < 5 ? (oturumlar.length === 2 ? " · Cuma günü etüt yok" : " · Cumartesi iki etüt") : ""}</p>
          <div className="sfec-yoklama-imza mt-4 hidden justify-end text-center text-xs print:flex">
            <p>Yurt Sorumlusu Müdür Yardımcısı<br /><b>{gun.arsiv?.adi ?? ""}</b>{gun.arsiv ? <><br />Arşiv: {an(gun.arsiv.an, true)}</> : null}</p>
          </div>
        </section>
      )}

      <section className="rounded-3xl p-4 sm:p-5 print:hidden" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold" style={{ color: TEXT }}>Arşiv · {tarihYaz(`${ay}-01`, { month: "long", year: "numeric" })}</h2>
          <div className="flex gap-2">
            <button type="button" disabled={pending} onClick={() => ayKaydir(-1)} className={dugmeSinifi} style={dugme} aria-label="Önceki ay"><ChevronLeft size={16} /></button>
            <button type="button" disabled={pending || ay >= bugun.slice(0, 7)} onClick={() => ayKaydir(1)} className={dugmeSinifi} style={dugme} aria-label="Sonraki ay"><ChevronRight size={16} /></button>
          </div>
        </div>
        {ayGunleri.length === 0 ? <p className="text-sm" style={{ color: TEXT_MUTED }}>Bu ayda yoklama yok.</p> : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {ayGunleri.map((g) => (
              <li key={g.tarih}>
                <button type="button" disabled={pending} aria-current={g.tarih === gun.tarih ? "date" : undefined} onClick={() => tarihAc(g.tarih)} className="w-full rounded-xl px-3 py-2 text-left text-sm font-bold"
                  style={{ background: BG0, color: TEXT, border: `1px solid ${g.tarih === gun.tarih ? MINT : BORDER}` }}>
                  <span className="flex items-center justify-between gap-1">{tarihYaz(g.tarih, { day: "numeric", month: "short", weekday: "short" })}{g.arsiv && <Lock size={13} aria-label="Arşivlendi" />}</span>
                  <span className="block text-xs font-normal" style={{ color: TEXT_MUTED }}>{g.gelen === 0 && g.arsiv ? "Yurt kapalı" : `${g.gelen}/${g.beklenen} yoklama · ${g.yok} yok`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hucre && acikSatir && acikYoklama && (
        <HucrePenceresi key={`${hucre.oturum}${hucre.anahtar}`} satir={acikSatir} oturum={hucre.oturum} arsivli={gun.arsiv !== null}
          izler={acikYoklama.degisiklikler.filter((d) => d.ad === acikSatir.ad)} kapat={() => setHucre(null)}
          kaydet={(durum, not) => { setHucre(null); duzelt({ grup: hucre.grup, oturum: hucre.oturum }, acikYoklama.surum, hucre.anahtar, durum, not); }} />
      )}
    </>
  );
}

function HucrePenceresi({ satir, oturum, arsivli, izler, kapat, kaydet }: {
  satir: TabloSatiri; oturum: YoklamaOturumu; arsivli: boolean; izler: YurtGunu["yoklamalar"][number]["degisiklikler"];
  kapat: () => void; kaydet: (d: YoklamaDurumu, not: string) => void;
}) {
  const [durum, setDurum] = useState<YoklamaDurumu>(satir.hucreler[oturum]!.durum);
  const [not, setNot] = useState(satir.hucreler[oturum]!.not);
  return (
    <dialog ref={(d) => { if (d && !d.open) d.showModal(); }} onClose={kapat} aria-label={`${satir.ad} yoklama düzeltmesi`}
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-3xl p-5 backdrop:bg-black/60 print:hidden" style={{ background: BG1, color: TEXT, border: `1px solid ${BORDER_STRONG}` }}>
      <h2 className="text-base font-extrabold">{satir.ad}</h2>
      <p className="text-sm" style={{ color: TEXT_MUTED }}>{[satir.sinif, satir.oda && `Oda ${satir.oda}`, OTURUM_BILGISI[oturum].ad].filter(Boolean).join(" · ")}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(Object.keys(DURUM_BILGISI) as YoklamaDurumu[]).map((d) => (
          <button key={d} type="button" disabled={arsivli} aria-pressed={durum === d} onClick={() => setDurum(d)} className="min-h-11 rounded-xl text-sm font-bold"
            style={durum === d ? { background: DURUM_RENGI[d].zemin, color: DURUM_RENGI[d].yazi } : dugme}>{DURUM_BILGISI[d].ad}</button>
        ))}
      </div>
      {durum !== "var" && (
        <input value={not} disabled={arsivli} maxLength={NOT_SINIRI} onChange={(e) => setNot(e.target.value)} placeholder="Not (isteğe bağlı): revir, evci…" aria-label="Not"
          className="mt-3 w-full rounded-xl px-3 py-2 text-sm" style={dugme} />
      )}
      {izler.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 rounded-xl px-3 py-2 text-xs" style={{ background: BLUSH_BG }}>
          {izler.map((d, i) => <li key={i}>{an(d.an, true)} · {d.kim}: {d.eski ? DURUM_BILGISI[d.eski].ad : "–"} → {DURUM_BILGISI[d.yeni].ad}</li>)}
        </ul>
      )}
      {arsivli && <p className="mt-3 text-sm" style={{ color: TEXT_MUTED }}>Gün arşivlendi. Düzeltmek için önce arşivi açın.</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={kapat} className={dugmeSinifi} style={dugme}>{arsivli ? "Kapat" : "Vazgeç"}</button>
        {!arsivli && <button type="button" onClick={() => kaydet(durum, not)} className={dugmeSinifi} style={{ background: MINT, color: MINT_ON }}>Kaydet</button>}
      </div>
    </dialog>
  );
}
