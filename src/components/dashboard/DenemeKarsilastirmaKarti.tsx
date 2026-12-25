"use client";

// Deneme karşılaştırması (kullanıcı isteği 10.12.2026, rehberlik servisi):
// üç grafik — kendine göre, sınıfına göre, okuluna göre — ve tıklanan
// denemenin tarih + yayınevi + konum dökümü. Veri: lib/deneme-karsilastirma.ts.
// Yalnız öğretmen/rehber/müdür/admin görünümünde gösterilir.
import { useRef, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer, LabelList } from "recharts";
import { netEkseni } from "@/lib/deneme-ders-ozeti";
import { GRAFIK_TURU_ETIKET, type GrafikTuru } from "@/lib/analiz-motoru";
import type { AytAlan } from "@/lib/types";
import type { DenemeKarsilastirmasi, DenemeKonumu, KarsilastirmaNoktasi } from "@/lib/deneme-karsilastirma";
import { BG1, BG1_ALT, BORDER, BORDER_STRONG, TEXT, TEXT_MUTED, SKY, SKY_BG, BUTTER, LILAC, MINT, BLUSH } from "@/lib/theme";

const TUR_SIRASI: GrafikTuru[] = ["TYT", "AYT", "BRANS"];
const sayi = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 2 });
const isaretli = (n: number) => `${n > 0 ? "+" : ""}${sayi(n)}`;
const kisaTarih = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
const uzunTarih = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });

type Olcut = "kendi" | "sinif" | "okul";

// Branş denemesinde "Alana Göre" seçeneği (kullanıcı isteği 25.12.2026); yalnız 11. sınıf.
const ALAN_BILGISI: Record<AytAlan, { ad: string; dersler: string }> = {
  SAY: { ad: "Sayısal", dersler: "Matematik ve Fen" },
  EA: { ad: "Eşit Ağırlık", dersler: "Türkçe, Matematik ve Sosyal" },
  SOZ: { ad: "Sözel", dersler: "Türkçe ve Sosyal" },
};

// Her deneme türü kendi bölümünde, alt alta (rehberlik servisi isteği
// 25.12.2026): AYT eskiden sağ üstteki tür düğmesinin arkasındaydı ve kart hep
// TYT ile açıldığı için görülmüyordu. Netler karışmaz; her türün grafiği,
// seçili denemesi ve dökümü ayrıdır.
export function DenemeKarsilastirmaKarti({ veri }: { veri: DenemeKarsilastirmasi }) {
  const turler = TUR_SIRASI.filter((t) => (veri.turler[t]?.length ?? 0) > 0);
  if (turler.length === 0) return null;
  const okulEtiketi = `${veri.seviye}. sınıflar`;
  const aytYok = veri.seviye === "12" && !turler.includes("AYT");

  return (
    <div className="sfec-grafik-karti sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold mb-1 block">Deneme Karşılaştırması</span>
      <p className="text-xs mb-4" style={{ color: TEXT_MUTED }}>
        Her deneme kendine, sınıfına ve okuluna ({okulEtiketi}) göre. Grafiklerin sağ üstünde seçili denemedeki sıra, noktaların üstünde her denemedeki sıra (21/26: 26 kişi içinde 21.). Başka bir deneme için grafikte üzerine gelin, noktaya ya da grafiklerin altındaki denemelerden birine tıklayın.
      </p>
      <div className="flex flex-col gap-6">
        {turler.map((t) => <TurBolumu key={t} tur={t} tumNoktalar={veri.turler[t]!} bransAlan={t === "BRANS" ? veri.bransAlan : null} okulEtiketi={okulEtiketi} />)}
        {aytYok && (
          <section aria-label="AYT Denemeleri">
            <h3 className="text-sm font-bold mb-1" style={{ color: TEXT }}>AYT Denemeleri</h3>
            <p className="text-xs" style={{ color: TEXT_MUTED }}>Bu öğrencinin girilmiş AYT denemesi yok.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function TurBolumu({ tur, tumNoktalar, bransAlan, okulEtiketi: tumOkulEtiketi }: {
  tur: GrafikTuru; tumNoktalar: KarsilastirmaNoktasi[]; bransAlan: DenemeKarsilastirmasi["bransAlan"]; okulEtiketi: string;
}) {
  const [alanaGore, setAlanaGore] = useState(false);
  // Seçim anahtarla tutulur: Alana Göre/Tüm Dersler değişince aynı deneme seçili kalır.
  const [secilenAnahtar, setSecilenAnahtar] = useState<string | null>(null);
  const ayrintiRef = useRef<HTMLDivElement>(null);
  const alan = alanaGore && bransAlan ? ALAN_BILGISI[bransAlan.alan] : null;
  const noktalar = alan ? bransAlan!.noktalar : tumNoktalar;
  const okulEtiketi = alan ? `${tumOkulEtiketi}, ${alan.ad}` : tumOkulEtiketi;
  const bulunan = noktalar.findIndex((n) => n.anahtar === secilenAnahtar);
  const indeks = bulunan >= 0 ? bulunan : noktalar.length - 1;
  const baslik = `${GRAFIK_TURU_ETIKET[tur]} Denemeleri`;

  // Kullanıcı isteği (17.12.2026): grafikte bir denemenin üzerine gelmek
  // (mobilde dokunmak) alttaki kendine/sınıfına/okuluna göre dökümü o
  // denemeye çevirir ve fare grafikten çıkınca da öyle kalır — kullanıcı
  // aşağıya inip okuyabilsin. Tıklamak ayrıca dökümü görünür alana getirir.
  const sec = (i: number) => setSecilenAnahtar(noktalar[i].anahtar);
  const tikla = (i: number) => {
    sec(i);
    const kutu = ayrintiRef.current;
    if (!kutu) return;
    const { top, bottom } = kutu.getBoundingClientRect();
    if (top < 80 || bottom > window.innerHeight) kutu.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  return (
    <section aria-label={baslik}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mb-2">
        <h3 className="text-sm font-bold" style={{ color: TEXT }}>{baslik}</h3>
        {bransAlan && (
          <div className="flex gap-1.5 print:hidden" role="group" aria-label="Net hesabı">
            {[{ deger: true, ad: "Alana Göre" }, { deger: false, ad: "Tüm Dersler" }].map((s) => (
              <button key={s.ad} type="button" aria-pressed={alanaGore === s.deger} onClick={() => setAlanaGore(s.deger)}
                className="sfec-btn text-xs font-semibold px-3 py-1 rounded-full"
                style={{ border: `2px solid ${alanaGore === s.deger ? SKY : BORDER}`, background: alanaGore === s.deger ? SKY_BG : BG1_ALT, color: TEXT }}>
                {s.ad}
              </button>
            ))}
          </div>
        )}
      </div>
      {bransAlan && (
        <p className="text-xs mb-3" style={{ color: TEXT_MUTED }}>
          {alan
            ? <><strong style={{ color: TEXT }}>{alan.ad}:</strong> netler yalnız {alan.dersler} derslerinden, sıra yalnız aynı alandaki öğrenciler arasında.</>
            : "Netler ve sıra tüm derslerin toplamına göre."}
        </p>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <OlcutGrafigi olcut="kendi" baslik="Kendine göre" noktalar={noktalar} secili={indeks} onSec={sec} onTikla={tikla} />
        <OlcutGrafigi olcut="sinif" baslik="Sınıfına göre" noktalar={noktalar} secili={indeks} onSec={sec} onTikla={tikla} />
        <OlcutGrafigi olcut="okul" baslik={`Okuluna göre (${okulEtiketi})`} noktalar={noktalar} secili={indeks} onSec={sec} onTikla={tikla} />
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5 print:hidden" aria-label={`${baslik} listesi`}>
        {noktalar.map((n, i) => (
          <button key={n.anahtar} type="button" aria-pressed={i === indeks} onClick={() => sec(i)}
            className="sfec-btn text-xs px-2.5 py-1 rounded-xl"
            style={{ border: `2px solid ${i === indeks ? SKY : BORDER}`, background: i === indeks ? SKY_BG : BG1_ALT, color: TEXT }}>
            <span className="font-semibold">{kisaTarih(n.tarih)}</span> · {n.yayinevi || "Yayınevi yok"}
          </button>
        ))}
      </div>

      <div ref={ayrintiRef} style={{ scrollMarginTop: 90 }}>
        <DenemeAyrintisi nokta={noktalar[indeks]} onceki={indeks > 0 ? noktalar[indeks - 1] : null} okulEtiketi={okulEtiketi} tur={tur} />
      </div>
    </section>
  );
}

// Recharts olayından fare altındaki denemenin sırası (yoksa null).
function olayIndeksi(s: unknown): number | null {
  const ham = (s as { activeTooltipIndex?: unknown } | null)?.activeTooltipIndex;
  if (ham === null || ham === undefined || ham === "") return null;
  const i = Number(ham);
  return Number.isInteger(i) && i >= 0 ? i : null;
}

function OlcutGrafigi({ olcut, baslik, noktalar, secili, onSec, onTikla }: {
  olcut: Olcut; baslik: string; noktalar: KarsilastirmaNoktasi[]; secili: number;
  onSec: (i: number) => void; onTikla: (i: number) => void;
}) {
  const konumu = (n: KarsilastirmaNoktasi): DenemeKonumu | null => (olcut === "sinif" ? n.sinif : olcut === "okul" ? n.okul : null);
  const veri = noktalar.map((n, i) => {
    const k = konumu(n);
    return { i, etiket: kisaTarih(n.tarih), net: n.net, netEtiket: sayi(n.net), ortalama: k?.ortalama ?? null, sira: k ? `${k.sira}/${k.kisi}` : "" };
  });
  // Dokunmatik ekranda tıklama olayında activeTooltipIndex boş geliyor;
  // son üzerinde olunan deneme kullanılır.
  const sonUzerinde = useRef<number | null>(null);
  const eksen = netEkseni([...veri.map((v) => v.net), ...veri.flatMap((v) => (v.ortalama === null ? [] : [v.ortalama]))]);
  const ortalamaRengi = olcut === "sinif" ? BUTTER : LILAC;
  const ortalamaAdi = olcut === "sinif" ? "Sınıf ortalaması" : "Okul ortalaması";
  const ortalamaVar = veri.some((v) => v.ortalama !== null);

  // Grafiğin yanında seçili denemedeki sıra (kullanıcı isteği 10.12.2026:
  // "o denemede kaçıncı olduğu, 78. ya da 80. gibi") — önceki denemeye göre
  // kaç basamak çıktığı/indiği okla. Kendine göre grafikte net ve farkı.
  const seciliNokta = noktalar[secili];
  const oncekiNokta = secili > 0 ? noktalar[secili - 1] : null;
  const seciliKonum = seciliNokta ? konumu(seciliNokta) : null;
  const oncekiKonum = oncekiNokta ? konumu(oncekiNokta) : null;

  return (
    <div className="rounded-2xl p-3" style={{ border: `2px solid ${BORDER}`, background: BG1_ALT }}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <div className="text-[13px] font-bold" style={{ color: TEXT }}>{baslik}</div>
          {seciliNokta && <div className="text-[11px]" style={{ color: TEXT_MUTED }}>{kisaTarih(seciliNokta.tarih)} · {seciliNokta.yayinevi || "Yayınevi yok"}</div>}
        </div>
        {olcut === "kendi" && seciliNokta && (
          <div className="text-right leading-tight">
            <div><span className="text-xl font-bold" style={{ color: TEXT }}>{sayi(seciliNokta.net)}</span><span className="text-xs" style={{ color: TEXT_MUTED }}> net</span></div>
            {seciliNokta.oncekiFark !== null && <Ok deger={seciliNokta.oncekiFark} metin={`${sayi(Math.abs(seciliNokta.oncekiFark))} net`} />}
          </div>
        )}
        {olcut !== "kendi" && seciliKonum && (
          <div className="text-right leading-tight" aria-label={`${seciliKonum.kisi} kişi içinde ${seciliKonum.sira}.`}>
            <div><span className="text-xl font-bold" style={{ color: TEXT }}>{seciliKonum.sira}.</span><span className="text-xs" style={{ color: TEXT_MUTED }}> / {seciliKonum.kisi} kişi</span></div>
            {oncekiKonum && <Ok deger={oncekiKonum.sira - seciliKonum.sira} metin={`${Math.abs(oncekiKonum.sira - seciliKonum.sira)} sıra`} onceki={`önceki denemede ${oncekiKonum.sira}.`} />}
          </div>
        )}
      </div>
      {olcut !== "kendi" && !ortalamaVar ? (
        <div className="text-xs py-10 text-center" style={{ color: TEXT_MUTED }}>Bu denemelerde karşılaştırılacak başka öğrenci yok.</div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={veri} margin={{ left: -20, right: 12, top: 16 }} style={{ cursor: "pointer" }}
            onMouseMove={(s) => { const i = olayIndeksi(s); if (i !== null && i < veri.length) { sonUzerinde.current = i; onSec(i); } }}
            onClick={(s) => {
              const i = olayIndeksi(s);
              if (i !== null) { if (i < veri.length) onTikla(i); return; }
              // Recharts fare hareketini kare başına bir işliyor; dokunmada
              // tıklama ondan önce geliyor. Hareket işlendikten sonra oku.
              window.setTimeout(() => { const j = sonUzerinde.current; if (j !== null && j < veri.length) onTikla(j); }, 80);
            }}>
            <CartesianGrid strokeDasharray="3 3" stroke={BORDER} vertical={false} />
            <XAxis dataKey="i" type="category" padding={{ left: 16, right: 16 }} tickFormatter={(i: number) => veri[i]?.etiket ?? ""} tick={{ fontSize: 10, fill: TEXT_MUTED }} axisLine={{ stroke: BORDER }} tickLine={false} />
            <YAxis domain={[0, eksen.ust]} ticks={eksen.ticks} interval={0}
              tickFormatter={(v: number) => (v % eksen.etiketAdimi === 0 ? String(v) : "")}
              tick={{ fontSize: 10, fill: TEXT_MUTED }} axisLine={false} tickLine={false} />
            <RTooltip cursor={false} labelFormatter={(i) => veri[Number(i)]?.etiket ?? ""}
              formatter={(deger, ad) => [typeof deger === "number" ? sayi(deger) : String(deger), ad]}
              contentStyle={{ fontSize: 12, borderRadius: 12, border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT }} labelStyle={{ color: TEXT_MUTED }} itemStyle={{ color: TEXT }} />
            {olcut !== "kendi" && (
              <Line type="monotone" dataKey="ortalama" name={ortalamaAdi} stroke={ortalamaRengi} strokeWidth={2} strokeDasharray="5 4" dot={{ r: 2.5, fill: ortalamaRengi }} connectNulls isAnimationActive={false} />
            )}
            <Line type="monotone" dataKey="net" name="Öğrencinin neti" stroke={SKY} strokeWidth={2.25} isAnimationActive={false}
              dot={(p: { cx?: number; cy?: number; index?: number }) => (
                <circle key={`n-${p.index}`} cx={p.cx} cy={p.cy} r={p.index === secili ? 5.5 : 3.5} fill={p.index === secili ? TEXT : SKY} stroke={BG1} strokeWidth={2} />
              )}
              activeDot={{ r: 6, onClick: (_e: unknown, d: unknown) => { const i = (d as { index?: number })?.index; if (typeof i === "number") onTikla(i); } }}>
              {/* Kendine göre: net; sınıf/okul: o denemedeki sıra. */}
              <LabelList dataKey={olcut === "kendi" ? "netEtiket" : "sira"} position="top" style={{ fontSize: 10, fill: TEXT_MUTED, fontWeight: 600 }} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      )}
      <div className="flex items-center gap-3 text-[11px] mt-1" style={{ color: TEXT_MUTED }}>
        <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5" style={{ background: SKY }} />Öğrencinin neti</span>
        {olcut !== "kendi" && <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5" style={{ background: ortalamaRengi }} />{ortalamaAdi}</span>}
      </div>
    </div>
  );
}

// deger > 0 iyiye gidiş (net arttı / sıra yükseldi), < 0 gerileme.
function Ok({ deger, metin, onceki }: { deger: number; metin: string; onceki?: string }) {
  const renk = deger === 0 ? TEXT_MUTED : deger > 0 ? MINT : BLUSH;
  return (
    <div className="text-[11px] font-semibold" style={{ color: renk }}>
      <div className="whitespace-nowrap">{deger === 0 ? "değişmedi" : `${deger > 0 ? "▲" : "▼"} ${metin}`}</div>
      {onceki && <div className="font-normal whitespace-nowrap" style={{ color: TEXT_MUTED }}>{onceki}</div>}
    </div>
  );
}

function Degisim({ deger }: { deger: number }) {
  const renk = deger === 0 ? TEXT_MUTED : deger > 0 ? MINT : BLUSH;
  return <span className="font-semibold" style={{ color: renk }}>{deger === 0 ? "±0" : isaretli(deger)} net</span>;
}

function KonumSatiri({ baslik, kendiNet, konum, oncekiKonum }: { baslik: string; kendiNet: number; konum: DenemeKonumu | null; oncekiKonum: DenemeKonumu | null }) {
  return (
    <div className="rounded-2xl p-3" style={{ border: `2px solid ${BORDER}`, background: BG1_ALT }}>
      <div className="text-xs font-bold mb-1" style={{ color: TEXT }}>{baslik}</div>
      {konum === null ? (
        <div className="text-xs" style={{ color: TEXT_MUTED }}>Bu denemede karşılaştırılacak başka öğrenci yok.</div>
      ) : (
        <div className="text-xs space-y-0.5" style={{ color: TEXT_MUTED }}>
          <div>Sıra: <strong style={{ color: TEXT }}>{konum.sira}. / {konum.kisi} kişi</strong>
            {oncekiKonum && <> · önceki denemede {oncekiKonum.sira}. / {oncekiKonum.kisi}</>}</div>
          <div>Ortalama: <strong style={{ color: TEXT }}>{sayi(konum.ortalama)} net</strong> · ortalamaya göre <Degisim deger={Math.round((kendiNet - konum.ortalama) * 100) / 100} /></div>
        </div>
      )}
    </div>
  );
}

function DenemeAyrintisi({ nokta, onceki, okulEtiketi, tur }: { nokta: KarsilastirmaNoktasi; onceki: KarsilastirmaNoktasi | null; okulEtiketi: string; tur: GrafikTuru }) {
  return (
    <div className="mt-3 rounded-2xl p-4" style={{ border: `2px solid ${SKY}`, background: BG1 }}>
      <div className="text-sm font-bold mb-3" style={{ color: TEXT }}>
        {uzunTarih(nokta.tarih)} · {nokta.yayinevi || "Yayınevi yok"} · {GRAFIK_TURU_ETIKET[tur]}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl p-3" style={{ border: `2px solid ${BORDER}`, background: BG1_ALT }}>
          <div className="text-xs font-bold mb-1" style={{ color: TEXT }}>Kendine göre</div>
          <div className="text-xs space-y-0.5" style={{ color: TEXT_MUTED }}>
            <div>Net: <strong style={{ color: TEXT }}>{sayi(nokta.net)}</strong></div>
            <div>{nokta.oncekiFark === null || !onceki ? "İlk denemesi" : <>Önceki denemeye ({kisaTarih(onceki.tarih)}) göre <Degisim deger={nokta.oncekiFark} /></>}</div>
          </div>
        </div>
        <KonumSatiri baslik="Sınıfına göre" kendiNet={nokta.net} konum={nokta.sinif} oncekiKonum={onceki?.sinif ?? null} />
        <KonumSatiri baslik={`Okuluna göre (${okulEtiketi})`} kendiNet={nokta.net} konum={nokta.okul} oncekiKonum={onceki?.okul ?? null} />
      </div>
    </div>
  );
}
