"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip,
  ResponsiveContainer, BarChart, Bar, Legend, LabelList,
} from "recharts";
import { dersGrafigiHazirla, netEkseni } from "@/lib/deneme-ders-ozeti";
import { Clock, Target, TrendingUp, TrendingDown, Minus, Printer, Gauge, Lightbulb, Flag, ShieldAlert, CalendarPlus, Timer } from "lucide-react";
import type { AnalizVerisi, RaporDonemi } from "@/lib/analiz";
import { RAPOR_DONEMI_ETIKET } from "@/lib/analiz";
import { HEDEFE_YAKINLIK_ETIKET } from "@/lib/types";
import type { AytAlan, HedefeYakinlik } from "@/lib/types";
import type { KonuHakimiyetiSatiri } from "@/lib/konu-hakimiyeti";
import { oncelikSiralamasiOlustur, icgoruMetinleriOlustur, riskSkoruHesapla, GRAFIK_TURU_ETIKET } from "@/lib/analiz-motoru";
import type { GrafikTuru, TrendSonucu, HizDogrulukKategorisi, MakasTeshisi, OncelikSatiri, RiskDuzeyi, RiskSonucu } from "@/lib/analiz-motoru";
import type { KohortKarsilastirmaSatiri } from "@/lib/analiz-kohort";
import type { DenemeKarsilastirmasi } from "@/lib/deneme-karsilastirma";
import { DenemeKarsilastirmaKarti } from "@/components/dashboard/DenemeKarsilastirmaKarti";
import { DersGrubuCizgileri, dersCubukRengi, grupCizgisiUstBosluk } from "@/components/dashboard/DersGrubuCizgileri";
import { hedefNetGuncelle } from "@/app/dashboard/veri-actions";
import {
  BG0, BG1, BG1_ALT, BORDER, BORDER_STRONG, TEXT, TEXT_MUTED, MINT, MINT_BG, MINT_ON,
  SKY, SKY_BG, BUTTER, BUTTER_BG, BLUSH, BLUSH_BG, LILAC,
} from "@/lib/theme";

function tarihFormat(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
}

function IstatKart({ icon: Icon, etiket, deger, altYazi, renk, bg }: {
  icon: typeof Target; etiket: string; deger: string | number; altYazi?: string; renk: string; bg: string;
}) {
  return (
    <div className="sfec-fade rounded-3xl p-4 flex-1 min-w-0" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: bg }}>
          <Icon size={14} color={renk} />
        </div>
        <span style={{ color: TEXT_MUTED }} className="text-[11px] font-semibold uppercase tracking-wider">{etiket}</span>
      </div>
      <div style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[28px] font-bold leading-none">{deger}</div>
      {altYazi && <div style={{ color: TEXT_MUTED }} className="text-xs mt-1.5">{altYazi}</div>}
    </div>
  );
}
const HEDEF_RENK: Record<HedefeYakinlik, string> = { yakin: MINT, belirsiz: BUTTER, uzak: BLUSH };

type DersKaynagi = GrafikTuru | "SORU";
const DERS_KAYNAGI_ETIKET: Record<DersKaynagi, string> = { ...GRAFIK_TURU_ETIKET, SORU: "Soru çözümü" };

/** Net ekseni: her 5 nette kılavuz çizgisi; etiket çizgi sıklığına göre seyreltilir. */
function netYEkseniAyarlari(eksen: ReturnType<typeof netEkseni>) {
  return {
    domain: [0, eksen.ust] as [number, number],
    ticks: eksen.ticks,
    interval: 0 as const,
    tickFormatter: (v: number) => (v % eksen.etiketAdimi === 0 ? String(v) : ""),
    tick: { fontSize: 11, fill: TEXT_MUTED },
    axisLine: false,
    tickLine: false,
  };
}

export function AnalizPaneli({
  veri, ogrenciAdi, konuHakimiyetiSatirlari = [], hedefDuzenlenebilir = false,
  ogretmenGorunumu = false, kohortKarsilastirma = [], denemeKarsilastirma = null,
}: {
  veri: AnalizVerisi; ogrenciAdi?: string; konuHakimiyetiSatirlari?: KonuHakimiyetiSatiri[]; konuHakimiyetiTamGorunum?: boolean; konuHakimiyetiAytAlan?: AytAlan;
  // Analiz Motoru Faz A4 — hedef net'i öğrenci KENDİ girer; AnalizPaneli 4
  // farklı bağlamda (öğrenci/öğretmen-müdür/veli/admin) kullanıldığından bu
  // SADECE öğrencinin kendi dashboard'ından render edilirken true geçilir
  // (bkz. dashboard/page.tsx) — başka birinin verisine bakarken düzenleme
  // kontrolü hiç gösterilmez.
  hedefDuzenlenebilir?: boolean;
  // Analiz Motoru Faz A5 — Katman 6 (kohort) + Katman 7 (risk skoru).
  // Kullanıcı kararı (25.08.2026, açık soru 2): "öğretmen tarafı yeterli" —
  // bu SADECE öğretmen/müdür/admin çağrı noktalarından true geçilir,
  // öğrencinin/velinin kendi görünümünde HİÇ gösterilmez (motivasyon riski).
  ogretmenGorunumu?: boolean;
  kohortKarsilastirma?: KohortKarsilastirmaSatiri[];
  // Deneme karşılaştırması (10.12.2026, rehberlik isteği): kendine/sınıfına/
  // okuluna göre üç grafik. Aynı karar: yalnız öğretmen görünümünde.
  denemeKarsilastirma?: DenemeKarsilastirmasi | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const denemeChartData = veri.denemeTrend.map((d) => ({ tarih: tarihFormat(d.tarih), [d.tur]: d.net }));
  // Y ekseni: kılavuz çizgileri 5 netlik aralıkla (kullanıcı isteği 10.12.2026),
  // tepede pay bırakılır; çizgi çoksa etiketler 10'ar/20'şer yazılır.
  const denemeEkseni = netEkseni(veri.denemeTrend.map((d) => d.net));
  // 9-10. sınıf: tek Branş çizgisi, TYT/AYT hedef girişi yok (bkz. analiz.ts).
  const bransKapsami = veri.denemeKapsami === "brans";
  const turTrendi = (tur: GrafikTuru): TrendSonucu => (tur === "BRANS" ? veri.bransTrendYonu : veri.denemeTrendYonuTur[tur]);
  const toplamKonuDakika = veri.konuCalismaGunluk.reduce((toplam, kayit) => toplam + kayit.dakika, 0);
  const toplamSoruSayisi = veri.soruCozumuGunluk.reduce((toplam, kayit) => toplam + kayit.soru, 0);

  const hedefToplam = veri.hedefeYakinlikDagilimi.yakin + veri.hedefeYakinlikDagilimi.belirsiz + veri.hedefeYakinlikDagilimi.uzak;
  // Analiz Motoru Faz A3 — Katman 8 (öncelik motoru) + Katman 9 (kural
  // bazlı içgörü metni). Katman 2'nin çıktısını (konuHakimiyetiSatirlari,
  // zaten prop olarak geliyor) ve Katman 3/4'ün çıktısını (veri.*) girdi
  // alan, YENİ bir sorgu gerektirmeyen saf dönüşümler.
  const oncelikSiralamasi = useMemo(() => oncelikSiralamasiOlustur(konuHakimiyetiSatirlari), [konuHakimiyetiSatirlari]);
  // Kullanıcı bulgusu (25.08.2026) — hiçbir konuda verisi olmayan bir
  // öğrenci için TÜM konular eşit (masterySkoru=null) zayıflıkta sayılır;
  // "ilk 3" listesi bu durumda yanıltıcı bir kesinlik verir (sadece ders
  // ağırlığına göre sıralanmış, gerçek bir öncelik değil) — bu yüzden
  // gösterilmiyor, yerine icgoruMetinleriOlustur'un ürettiği genel/nötr
  // mesaj tek başına kalıyor.
  const hicVeriYok = oncelikSiralamasi.length > 0 && oncelikSiralamasi.every((s) => s.masterySkoru === null);
  const icgoruler = useMemo(() => icgoruMetinleriOlustur({
    denemeTrend: veri.denemeTrendYonu,
    denemeTrendTur: veri.denemeKapsami === "brans" ? undefined
      : Object.fromEntries(veri.grafikTurleri.map((t) => [t, t === "BRANS" ? veri.bransTrendYonu : veri.denemeTrendYonuTur[t]])),
    dersTrendleri: veri.dersTrendYonu,
    hizDogruluk: veri.dersHizDogruluk,
    oncelikSiralamasi,
    hedefProjeksiyonlari: veri.hedefProjeksiyonlari,
  }), [veri.denemeTrendYonu, veri.denemeKapsami, veri.grafikTurleri, veri.bransTrendYonu, veri.denemeTrendYonuTur, veri.dersTrendYonu, veri.dersHizDogruluk, oncelikSiralamasi, veri.hedefProjeksiyonlari]);

  // Analiz Motoru Faz A5 — Katman 7 (risk skoru) girdisi: Konu Hakimiyeti'nde
  // BEYAN EDİLMİŞ konular arasında bayatlamış (90+ gün) olanların oranı.
  // Hiç beyan yoksa (henüz bu konuda veri girmemiş) null — "bayatlamış"
  // kavramı henüz anlamlı değil.
  const bayatKonuOrani = useMemo(() => {
    const beyanEdilmis = konuHakimiyetiSatirlari.filter((s) => s.hakimiyetSeviyesi !== null);
    return beyanEdilmis.length > 0 ? beyanEdilmis.filter((s) => s.bayat).length / beyanEdilmis.length : null;
  }, [konuHakimiyetiSatirlari]);
  const riskSonucu = useMemo(() => riskSkoruHesapla({
    sonAktiviteGunFarki: veri.sonAktiviteGunFarki,
    denemeTrendYonu: veri.denemeTrendYonu.yon,
    verimlilikTrendYonu: veri.verimlilikTrendYonu.yon,
    bayatKonuOrani,
  }), [veri.sonAktiviteGunFarki, veri.denemeTrendYonu.yon, veri.verimlilikTrendYonu.yon, bayatKonuOrani]);

  // Ders bazlı ortalama net grafiği (yan grafik). Kaynak: deneme türleri
  // (TYT/AYT/Branş, deneme ders sonuçlarından) ve soru çözümü. Kullanıcı
  // bulgusu (10.12.2026): grafik yalnız soru çözümünden beslendiği için
  // yalnız denemesi olan öğrencilerde boş kalıyordu. Tekil ders seçilince
  // o dersin net trendi çizilir (§1, yenilikler_1.txt).
  const dersKaynaklari: DersKaynagi[] = [
    ...veri.grafikTurleri.filter((t) => veri.denemeDersOzeti[t]),
    ...(veri.dersNetOrtalama.length > 0 ? ["SORU" as const] : []),
  ];
  const [secilenKaynak, setSecilenKaynak] = useState<DersKaynagi | null>(null);
  const dersKaynagi = secilenKaynak && dersKaynaklari.includes(secilenKaynak) ? secilenKaynak : dersKaynaklari[0] ?? null;
  const dersOrtalamaVerisi = dersKaynagi === null ? [] : dersKaynagi === "SORU" ? veri.dersNetOrtalama : veri.denemeDersOzeti[dersKaynagi]!.ortalama;
  const dersGunlukVerisi = dersKaynagi === null ? {} : dersKaynagi === "SORU" ? veri.dersGunlukNet : veri.denemeDersOzeti[dersKaynagi]!.gunluk;
  const dersSecenekleri = dersOrtalamaVerisi.map((d) => d.ders);
  const [secilenDers, setSecilenDers] = useState<string | null>(null);
  const seciliDers = secilenDers && dersSecenekleri.includes(secilenDers) ? secilenDers : null;
  const dersTrendChartData = seciliDers ? dersGunlukVerisi[seciliDers].map((d) => ({ gun: tarihFormat(d.tarih), net: d.net })) : [];
  // Soru çözümünde Fen/Sosyal toplamı yok: kayıtlar tek tek ders oturumlarıdır,
  // aynı denemenin parçaları değildir.
  const { cubuklar, cizgiler: grupCizgileri } = dersGrafigiHazirla({
    ortalama: dersOrtalamaVerisi,
    gruplar: dersKaynagi === null || dersKaynagi === "SORU" ? [] : veri.denemeDersOzeti[dersKaynagi]!.gruplar,
  });
  const dersCubuklari = cubuklar.map((d) => ({ ...d, fill: dersCubukRengi(d.ders) }));
  const birlesikGruplar = grupCizgileri.filter((c) => c.birlesikDeneme > 0);
  const dersEkseni = netEkseni(seciliDers ? dersTrendChartData.map((d) => d.net) : cubuklar.map((d) => d.net));
  const dersDonemEki = dersKaynagi === "SORU" ? (veri.donem !== "tum" ? ` — ${RAPOR_DONEMI_ETIKET[veri.donem]}` : "") : (veri.donem !== "tum" ? " — tüm denemeler" : "");

  // Kullanıcı bulgusu (27.08.2026): "dersi seçince sayfa yukarıdan
  // başlıyor" — router.push varsayılan olarak sayfayı en başa kaydırıyor;
  // bu sadece bir query param güncellemesi (aynı sayfada kalınıyor), scroll
  // konumu korunmalı.
  function donemDegistir(donem: RaporDonemi) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("donem", donem);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  // Yazdırma: "Kısa özet" grafik ve ayrıntı kartlarını çıktıdan çıkarır
  // (sayılar + içgörüler kalır); "Ayrıntılı" eskisi gibi her şeyi basar.
  // Öğretmen risk kartı zaten print:hidden — iki modda da çıktıya girmez.
  const [yazdirmaModu, setYazdirmaModu] = useState<"ayrinti" | "ozet">("ayrinti");
  useEffect(() => {
    const geri = () => setYazdirmaModu("ayrinti");
    window.addEventListener("afterprint", geri);
    return () => window.removeEventListener("afterprint", geri);
  }, []);
  function yazdir(mod: "ayrinti" | "ozet") {
    setYazdirmaModu(mod);
    // Durum DOM'a yansıdıktan sonra yazdır (veri-yazdir niteliği CSS'i belirler).
    setTimeout(() => window.print(), 50);
  }

  const raporTarihi = new Date().toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" });

  return (
    <div className="flex flex-col gap-6" id="rapor-icerigi" data-yazdir={yazdirmaModu}>
      <div className="hidden print:block mb-2">
        <div style={{ color: "#111" }} className="text-lg font-bold">{ogrenciAdi ?? "Öğrenci"} — {RAPOR_DONEMI_ETIKET[veri.donem]} Rapor</div>
        <div style={{ color: "#555" }} className="text-xs">Oluşturulma tarihi: {raporTarihi}{veri.donemBaslangic ? ` · Başlangıç: ${tarihFormat(veri.donemBaslangic)}` : ""}</div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-3 print:hidden">
        <nav aria-label="Analiz dönemi" className="grid w-full grid-cols-4 gap-1 rounded-2xl p-1 sm:w-auto sm:min-w-[28rem]" style={{ background: "rgba(255,255,255,0.06)", border: `2px solid ${BORDER}` }}>
          {(Object.entries(RAPOR_DONEMI_ETIKET) as [RaporDonemi, string][]).map(([k, v]) => (
            <button key={k} type="button" onClick={() => donemDegistir(k)}
              aria-pressed={veri.donem === k}
              className="sfec-btn whitespace-nowrap rounded-xl px-2 py-2 text-[11px] font-bold sm:px-3"
              style={{ background: veri.donem === k ? MINT : "transparent", color: veri.donem === k ? MINT_ON : TEXT_MUTED }}>
              {v}
            </button>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {ogretmenGorunumu && (() => {
            const ogrenciId = searchParams.get("ogrenci");
            const sinifId = searchParams.get("sinif");
            if (!ogrenciId) return null;
            return (
              <button type="button"
                onClick={() => router.push(`/dashboard?bolum=planlar&sinif=${sinifId ?? ""}&ogrenci=${ogrenciId}`)}
                className="sfec-btn flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full"
                style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
                <CalendarPlus size={13} /> Programını gör
              </button>
            );
          })()}
          <button type="button" onClick={() => yazdir("ozet")}
            className="sfec-btn flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full"
            style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
            <Printer size={13} /> Kısa özet yazdır
          </button>
          <button type="button" onClick={() => yazdir("ayrinti")}
            className="sfec-btn flex items-center gap-1.5 text-xs font-bold px-3.5 py-1.5 rounded-full"
            style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
            <Printer size={13} /> Ayrıntılı yazdır / PDF
          </button>
        </div>
      </div>

      {veri.donem !== "tum" && <DonemOzeti veri={veri} onGenel={() => donemDegistir("tum")} />}

      {veri.donem === "tum" && <>
      {ogretmenGorunumu && <OgretmenGorunumuKarti risk={riskSonucu} kohort={kohortKarsilastirma} />}

      <IcgorulerKarti icgoruler={icgoruler} oncelikSiralamasi={hicVeriYok ? [] : oncelikSiralamasi.slice(0, 3)}
        hedefNetTyt={veri.hedefNetTyt} hedefNetAyt={veri.hedefNetAyt} duzenlenebilir={hedefDuzenlenebilir && !bransKapsami} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <IstatKart icon={Clock} etiket="Toplam konu çalışması" deger={`${toplamKonuDakika} dk`} renk={BUTTER} bg={BUTTER_BG} />
        <IstatKart icon={Target} etiket="Toplam çözülen soru" deger={`${toplamSoruSayisi} soru`} renk={SKY} bg={SKY_BG} />
        <IstatKart icon={TrendingUp} etiket="Toplam deneme" deger={`${veri.denemeTrend.length} deneme`} renk={MINT} bg={MINT_BG} />
      </div>
      </>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sfec-grafik-karti sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
            <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Deneme net trendi{veri.donem !== "tum" ? " — tüm denemeler" : ""}</span>
            {bransKapsami ? <TrendRozeti trend={veri.denemeTrendYonu} /> : (
              <span className="flex items-center gap-1.5 flex-wrap">
                {veri.grafikTurleri.map((tur) => <TrendRozeti key={tur} trend={turTrendi(tur)} onEk={GRAFIK_TURU_ETIKET[tur]} />)}
              </span>
            )}
          </div>
          {denemeChartData.length === 0 ? (
            <BosDurum />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={denemeChartData} margin={{ left: -20, right: 10, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={BORDER} vertical={false} />
                <XAxis dataKey="tarih" tick={{ fontSize: 11, fill: TEXT_MUTED }} axisLine={{ stroke: BORDER }} tickLine={false} />
                {/* Kullanıcı bulgusu (09.11.2026): 99,5 netlik nokta eksenin tam 100 tepesine
                    yapışıp "net 100'de duruyor" gibi görünüyordu; tepede pay bırakılır. */}
                <YAxis {...netYEkseniAyarlari(denemeEkseni)} />
                <RTooltip cursor={false} contentStyle={{ fontSize: 12, borderRadius: 12, border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT }} labelStyle={{ color: TEXT_MUTED }} itemStyle={{ color: TEXT }} />
                <Legend wrapperStyle={{ fontSize: 11, color: TEXT_MUTED }} />
                {veri.grafikTurleri.map((tur) => {
                  // 9-10'da tek çizgi (Branş) eskisi gibi mavi; 11'de Branş TYT'den ayrışsın diye sarı.
                  const renk = tur === "TYT" ? SKY : tur === "AYT" ? MINT : bransKapsami ? SKY : BUTTER;
                  return <Line key={tur} type="monotone" dataKey={tur} name={GRAFIK_TURU_ETIKET[tur]} stroke={renk} strokeWidth={2.25} dot={{ r: 3.5, fill: renk, strokeWidth: 2, stroke: BG1 }} connectNulls />;
                })}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="sfec-grafik-karti sfec-grafik-karti--sag sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="flex items-center justify-between gap-2 mb-4 flex-wrap print:hidden">
            <div className="flex items-center gap-2 flex-wrap">
              <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Ders bazlı {seciliDers ? "net trendi" : "ortalama net"}{dersDonemEki}</span>
              {seciliDers && dersKaynagi === "SORU" && <TrendRozeti trend={veri.dersTrendYonu[seciliDers] ?? { yon: null, haftalikDegisim: null }} />}
            </div>
            {dersSecenekleri.length > 0 && (
              <select value={seciliDers ?? ""} onChange={(e) => setSecilenDers(e.target.value || null)} aria-label="Ders"
                className="text-xs font-semibold px-2.5 py-1.5 rounded-xl outline-none"
                style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                <option value="">Tüm dersler</option>
                {dersSecenekleri.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
          </div>
          {dersKaynaklari.length > 1 && (
            <div role="group" aria-label="Ders ortalaması kaynağı" className="-mt-2 mb-3 flex flex-wrap gap-1.5 print:hidden">
              {dersKaynaklari.map((k) => (
                <button key={k} type="button" aria-pressed={dersKaynagi === k} onClick={() => { setSecilenKaynak(k); setSecilenDers(null); }}
                  className="sfec-btn rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{ background: dersKaynagi === k ? MINT : "transparent", color: dersKaynagi === k ? MINT_ON : TEXT_MUTED, border: `2px solid ${dersKaynagi === k ? MINT : BORDER_STRONG}` }}>
                  {DERS_KAYNAGI_ETIKET[k]}{k === "SORU" ? "" : " denemeleri"}
                </button>
              ))}
            </div>
          )}
          {dersKaynaklari.length === 1 && dersKaynagi && (
            <p className="-mt-2 mb-3 text-[11px] font-semibold print:hidden" style={{ color: TEXT_MUTED }}>{DERS_KAYNAGI_ETIKET[dersKaynagi]}{dersKaynagi === "SORU" ? "" : " denemeleri"}</p>
          )}
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold mb-4 hidden print:block">Ders bazlı ortalama net{dersKaynagi ? ` — ${DERS_KAYNAGI_ETIKET[dersKaynagi]}` : ""}</span>
          {seciliDers ? (
            dersTrendChartData.length === 0 ? <BosDurum /> : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={dersTrendChartData} margin={{ left: -20, right: 10, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={BORDER} vertical={false} />
                  <XAxis dataKey="gun" tick={{ fontSize: 11, fill: TEXT_MUTED }} axisLine={{ stroke: BORDER }} tickLine={false} />
                  <YAxis {...netYEkseniAyarlari(dersEkseni)} />
                  <RTooltip cursor={false} reverseDirection={{ x: true }} wrapperStyle={{ zIndex: 30 }} contentStyle={{ fontSize: 12, borderRadius: 12, border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT }} labelStyle={{ color: TEXT_MUTED }} itemStyle={{ color: TEXT }} formatter={(deger) => [deger, seciliDers]} />
                  <Line type="monotone" dataKey="net" stroke={SKY} strokeWidth={2.25} dot={{ r: 3.5, fill: SKY, strokeWidth: 2, stroke: BG1 }} />
                </LineChart>
              </ResponsiveContainer>
            )
          ) : dersOrtalamaVerisi.length === 0 ? (
            <BosDurum />
          ) : (
            <>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={dersCubuklari} margin={{ left: -20, right: 10, top: grupCizgileri.length > 0 ? grupCizgisiUstBosluk(Math.max(...grupCizgileri.map((c) => c.enYuksek)), dersEkseni.ust) : 18 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={BORDER} vertical={false} />
                <XAxis dataKey="ders" tick={{ fontSize: 10, fill: TEXT_MUTED }} axisLine={{ stroke: BORDER }} tickLine={false} interval={0} angle={-25} textAnchor="end" height={50} />
                <YAxis {...netYEkseniAyarlari(dersEkseni)} />
                <RTooltip shared={false} cursor={false} reverseDirection={{ x: true }} wrapperStyle={{ zIndex: 30 }} contentStyle={{ fontSize: 12, borderRadius: 12, border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT }} labelStyle={{ color: TEXT_MUTED }} itemStyle={{ color: TEXT }} />
                <Bar dataKey="net" name="Ortalama net" fill={SKY} activeBar={false} radius={[5, 5, 0, 0]} maxBarSize={34}>
                  {/* Ortalama çubuğun üstünde yazılı: dokunmatik ekranda tooltip açmadan okunur. */}
                  <LabelList dataKey="net" position="top" formatter={(v: unknown) => (typeof v === "number" ? v.toLocaleString("tr-TR", { maximumFractionDigits: 1 }) : "")} style={{ fontSize: 10, fontWeight: 700, fill: TEXT }} />
                </Bar>
                <DersGrubuCizgileri cizgiler={grupCizgileri} />
              </BarChart>
            </ResponsiveContainer>
            {birlesikGruplar.length > 0 && (
              <p className="mt-2 text-[11px]" style={{ color: TEXT_MUTED }}>
                {birlesikGruplar.map((c) => c.ad).join(" ve ")} toplamına, neti derslere ayrılmadan gelen {Math.max(...birlesikGruplar.map((c) => c.birlesikDeneme))} deneme de dahildir.
              </p>
            )}
            </>
          )}
        </div>

        {ogretmenGorunumu && denemeKarsilastirma && (
          <div className="lg:col-span-2"><DenemeKarsilastirmaKarti veri={denemeKarsilastirma} /></div>
        )}

        {veri.donem === "tum" && <>
        <div className="sfec-yazdir-ayrinti sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold mb-4 block">Hedefe yakınlık dağılımı</span>
          {hedefToplam === 0 ? (
            <BosDurum />
          ) : (
            <div className="flex flex-col gap-3">
              {(Object.entries(veri.hedefeYakinlikDagilimi) as [HedefeYakinlik, number][]).map(([k, v]) => {
                const yuzde = Math.round((v / hedefToplam) * 100);
                return (
                  <div key={k}>
                    <div className="flex justify-between text-xs mb-1">
                      <span style={{ color: TEXT }} className="font-semibold">{HEDEFE_YAKINLIK_ETIKET[k]}</span>
                      <span style={{ color: TEXT_MUTED }}>%{yuzde} ({v})</span>
                    </div>
                    <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.07)" }}>
                      <div style={{ width: `${yuzde}%`, background: HEDEF_RENK[k], height: "100%", transition: "width .6s ease" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>


        <div className="sfec-yazdir-ayrinti contents"><HizDogrulukKarti satirlar={veri.dersHizDogruluk} /></div>

        <div className="sfec-yazdir-ayrinti contents"><SinavSaatiKarti projeksiyon={veri.sinavProjeksiyonu} yetisme={veri.dersYetisme} bransKapsami={bransKapsami} /></div>
        </>}
      </div>
    </div>
  );
}

function DonemOzeti({ veri, onGenel }: { veri: AnalizVerisi; onGenel: () => void }) {
  const konuDakika = veri.konuCalismaGunluk.reduce((toplam, kayit) => toplam + kayit.dakika, 0);
  const soruSayisi = veri.soruCozumuGunluk.reduce((toplam, kayit) => toplam + kayit.soru, 0);
  // Deneme listesi dönemden bağımsız gelir (bkz. analiz.ts); özet yalnız dönem içindekileri sayar.
  const donemDenemeleri = veri.donemBaslangic ? veri.denemeTrend.filter((d) => d.tarih >= veri.donemBaslangic!) : veri.denemeTrend;
  const denemeSayisi = donemDenemeleri.length;
  // TYT ve AYT netleri farklı ölçekte: ortalama her tür için ayrı verilir.
  const turEtiketi: Record<string, string> = { TYT: "TYT", AYT: "AYT", BRANS: "Branş" };
  const denemeOrtalamasi = denemeSayisi > 0
    ? (["TYT", "AYT", "BRANS"] as const)
      .map((tur) => {
        const liste = donemDenemeleri.filter((d) => d.tur === tur);
        if (liste.length === 0) return null;
        const ort = Math.round((liste.reduce((t, d) => t + d.net, 0) / liste.length) * 100) / 100;
        return `${turEtiketi[tur]} ${ort.toLocaleString("tr-TR")}`;
      })
      .filter(Boolean)
      .join(" · ")
    : null;
  const donemEtiketi = RAPOR_DONEMI_ETIKET[veri.donem];

  return (
    <section className="flex flex-col gap-4" aria-label={`${donemEtiketi} istatistikleri`}>
      <div>
        <h3 className="text-lg font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>{donemEtiketi} özeti</h3>
        <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>Bu dönemde girilen soru, konu çalışma ve deneme verileri. Deneme grafikleri tüm denemeleri, ders bazlı soru çözümü grafiği yalnız bu dönemi gösterir.</p>
        <p className="mt-1 text-xs print:hidden" style={{ color: TEXT_MUTED }}>
          Hedef, içgörü, hız ve sınav saati kartları sabit zaman pencereleriyle hesaplandığı için yalnız{" "}
          <button type="button" onClick={onGenel} className="sfec-btn font-bold underline" style={{ color: TEXT }}>Genel görünümde</button> yer alır.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <IstatKart icon={Target} etiket="Çözülen soru" deger={`${soruSayisi} soru`} altYazi={`${veri.soruCozumuGunluk.length} gün veri girildi`} renk={SKY} bg={SKY_BG} />
        <IstatKart icon={Clock} etiket="Konu çalışması" deger={`${konuDakika} dk`} altYazi={`${veri.konuCalismaGunluk.length} gün veri girildi`} renk={BUTTER} bg={BUTTER_BG} />
        <IstatKart icon={TrendingUp} etiket="Deneme" deger={`${denemeSayisi} deneme`} altYazi={denemeOrtalamasi === null ? "Henüz deneme verisi yok" : `Ortalama net: ${denemeOrtalamasi}`} renk={MINT} bg={MINT_BG} />
      </div>
    </section>
  );
}

function BosDurum() {
  return <p style={{ color: TEXT_MUTED }} className="text-sm py-10 text-center">Henüz veri yok.</p>;
}

const RISK_ETIKET: Record<RiskDuzeyi, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek" };
const RISK_RENK: Record<RiskDuzeyi, string> = { dusuk: MINT, orta: BUTTER, yuksek: BLUSH };
const RISK_BG: Record<RiskDuzeyi, string> = { dusuk: MINT_BG, orta: BUTTER_BG, yuksek: BLUSH_BG };

// Analiz Motoru Faz A5 — Katman 6 (kohort karşılaştırması) + Katman 7
// (risk skoru) vitrin bileşeni. Kullanıcı kararı (25.08.2026, açık soru
// 2): "öğretmen tarafı yeterli" — bu kart SADECE ogretmenGorunumu true
// iken render edilir (öğrenci/veli görünümünde hiç çağrılmaz bile, bkz.
// AnalizPaneli). Bu yüzden içerik boş olsa (risk düşük + kohort verisi
// yok) bile kart GİZLENMİYOR — "risk: düşük" göstermek de bir bilgi
// (öğretmen için güvence), IcgorulerKarti'nin aksine burada "hiçbir şey
// yoksa gizle" mantığı uygulanmıyor.
function OgretmenGorunumuKarti({ risk, kohort }: { risk: RiskSonucu; kohort: KohortKarsilastirmaSatiri[] }) {
  return (
    <div className="sfec-fade rounded-3xl p-5 print:hidden" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: RISK_BG[risk.duzey] }}>
          <ShieldAlert size={14} color={RISK_RENK[risk.duzey]} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Öğretmen Görünümü</span>
        <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold ml-auto">öğrenciye gösterilmez</span>
      </div>
      <div className="flex items-center gap-2 mb-1">
        <span style={{ color: TEXT_MUTED }} className="text-xs font-semibold">Erken uyarı riski:</span>
        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: RISK_BG[risk.duzey], color: RISK_RENK[risk.duzey] }}>
          {RISK_ETIKET[risk.duzey]}
        </span>
      </div>
      {risk.nedenler.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1" style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {risk.nedenler.map((n, i) => (
            <li key={i} className="text-xs flex items-start gap-1.5" style={{ color: TEXT_MUTED }}>
              <span className="mt-0.5 shrink-0">•</span><span>{n}</span>
            </li>
          ))}
        </ul>
      )}
      {kohort.length > 0 && (
        <div className="mt-3 pt-3 flex flex-col gap-1.5" style={{ borderTop: `1px solid ${BORDER}` }}>
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Sınıf içi karşılaştırma</span>
          {kohort.map((k) => (
            <div key={k.tur} className="text-xs" style={{ color: TEXT }}>
              <span className="font-semibold">{k.tur === "BRANS" ? "Branş" : k.tur}</span> · son net {k.kendiNet}
              {k.persentil.persentil !== null
                ? k.temel === "ortak-deneme"
                  ? <> — aynı denemeye giren sınıf arkadaşlarının <span className="font-semibold">%{k.persentil.persentil}</span>&apos;inin üzerinde ({k.persentil.kohortBuyuklugu} kişiyle karşılaştırıldı)</>
                  : <> — <span style={{ color: TEXT_MUTED }}>yaklaşık konum, farklı denemelere göre:</span> sınıfının <span className="font-semibold">%{k.persentil.persentil}</span>&apos;inin üzerinde ({k.persentil.kohortBuyuklugu} sınıf arkadaşının son denemesiyle; denemeler aynı olmayabilir)</>
                : <span style={{ color: TEXT_MUTED }}> — karşılaştırma için sınıfta yeterli veri yok</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
// Analiz Motoru Faz A3 — Katman 8+9'un vitrin bileşeni. "Yapay Zeka
// Analizi" vaadinin (bkz. plan, silinmiş YapayZekaAnaliziPromosu.tsx)
// fiilî karşılığı — ama tamamen kural bazlı, hiçbir LLM çağrısı yok.
// Hiç içerik yoksa (yeterli veri henüz birikmemiş) kart hiç render
// edilmiyor, boş bir kutu göstermiyoruz.
function IcgorulerKarti({ icgoruler, oncelikSiralamasi, hedefNetTyt, hedefNetAyt, duzenlenebilir }: {
  icgoruler: string[]; oncelikSiralamasi: OncelikSatiri[];
  hedefNetTyt: number | null; hedefNetAyt: number | null; duzenlenebilir: boolean;
}) {
  // Düzenlenebilir DEĞİLSE (öğretmen/veli/admin görünümü) ve hiç içerik
  // yoksa kart tamamen gizleniyor. Düzenlenebilirse (öğrencinin kendi
  // görünümü) hedef belirleme her zaman sunuluyor — henüz veri yoksa bile.
  if (!duzenlenebilir && icgoruler.length === 0 && oncelikSiralamasi.length === 0) return null;
  return (
    <div className="sfec-fade rounded-3xl p-5 print:hidden" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(199,182,255,0.15)" }}>
          <Lightbulb size={14} color={LILAC} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">İçgörüler</span>
      </div>
      {icgoruler.length > 0 && (
        <ul className="flex flex-col gap-2" style={{ margin: 0, padding: 0, listStyle: "none" }}>
          {icgoruler.map((metin, i) => (
            <li key={i} className="text-sm flex items-start gap-2" style={{ color: TEXT }}>
              <span style={{ color: LILAC }} className="mt-0.5 shrink-0">•</span>
              <span>{metin}</span>
            </li>
          ))}
        </ul>
      )}
      {icgoruler.length === 0 && duzenlenebilir && (
        <p style={{ color: TEXT_MUTED }} className="text-sm">
          Yeterli veri biriktikçe (deneme/konu/soru girişleri) burada sana özel içgörüler görünecek.
        </p>
      )}
      {oncelikSiralamasi.length > 0 && (
        <div className={`flex flex-col gap-1.5 ${icgoruler.length > 0 ? "mt-4 pt-3" : ""}`} style={icgoruler.length > 0 ? { borderTop: `1px solid ${BORDER}` } : undefined}>
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide mb-0.5">Öncelik sıralaması</span>
          {oncelikSiralamasi.map((s, i) => (
            <div key={`${s.ders}|${s.konu}`} className="flex items-center justify-between gap-2 text-xs">
              <span style={{ color: TEXT }} className="truncate">{i + 1}. {s.konu} <span style={{ color: TEXT_MUTED }}>· {s.ders}</span></span>
              {s.masterySkoru !== null && <span style={{ color: TEXT_MUTED }} className="shrink-0">{s.masterySkoru}/100</span>}
            </div>
          ))}
        </div>
      )}
      {duzenlenebilir && (
        <div className="mt-4 pt-3" style={{ borderTop: `1px solid ${BORDER}` }}>
          <HedefDuzenleyici hedefNetTyt={hedefNetTyt} hedefNetAyt={hedefNetAyt} />
        </div>
      )}
    </div>
  );
}

// Analiz Motoru Faz A4 — öğrenci kendi hedef net'ini burada (Analiz
// Paneli'nin İçgörüler kartı içinde) girer/düzenler. Sadece öğrencinin
// kendi görünümünde render edilir (bkz. hedefDuzenlenebilir).
function HedefDuzenleyici({ hedefNetTyt, hedefNetAyt }: { hedefNetTyt: number | null; hedefNetAyt: number | null }) {
  const router = useRouter();
  const [acik, setAcik] = useState(false);
  const [tyt, setTyt] = useState(hedefNetTyt !== null ? String(hedefNetTyt) : "");
  const [ayt, setAyt] = useState(hedefNetAyt !== null ? String(hedefNetAyt) : "");
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function kaydet() {
    setHata(null);
    startTransition(async () => {
      const res = await hedefNetGuncelle(tyt.trim() === "" ? null : Number(tyt), ayt.trim() === "" ? null : Number(ayt));
      if (res.error) setHata(res.error);
      else { setAcik(false); router.refresh(); }
    });
  }

  if (!acik) {
    return (
      <button type="button" onClick={() => setAcik(true)}
        className="sfec-btn text-[11px] font-bold px-3 py-1.5 rounded-full inline-flex items-center gap-1.5"
        style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
        <Flag size={12} />
        {hedefNetTyt === null && hedefNetAyt === null
          ? "Hedef net belirle"
          : `Hedefin: ${hedefNetTyt !== null ? `TYT ${hedefNetTyt}` : ""}${hedefNetTyt !== null && hedefNetAyt !== null ? " · " : ""}${hedefNetAyt !== null ? `AYT ${hedefNetAyt}` : ""} (düzenle)`}
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1"><span className="text-[10px] font-semibold" style={{ color: TEXT_MUTED }}>Hedef net (TYT)</span>
          <input type="number" min={0} max={120} value={tyt} onChange={(e) => setTyt(e.target.value)}
            className="rounded-lg px-2.5 py-1.5 text-xs outline-none" style={{ background: BG0, color: TEXT, border: `2px solid ${BORDER_STRONG}` }} />
        </label>
        <label className="flex flex-col gap-1"><span className="text-[10px] font-semibold" style={{ color: TEXT_MUTED }}>Hedef net (AYT)</span>
          <input type="number" min={0} max={160} value={ayt} onChange={(e) => setAyt(e.target.value)}
            className="rounded-lg px-2.5 py-1.5 text-xs outline-none" style={{ background: BG0, color: TEXT, border: `2px solid ${BORDER_STRONG}` }} />
        </label>
      </div>
      {hata && <p style={{ color: BLUSH }} className="text-[11px] font-semibold">{hata}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => setAcik(false)} disabled={pending}
          className="sfec-btn flex-1 text-xs font-bold py-1.5 rounded-xl disabled:opacity-60"
          style={{ background: "transparent", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
          Vazgeç
        </button>
        <button type="button" onClick={kaydet} disabled={pending}
          className="sfec-btn flex-1 text-xs font-bold py-1.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
          {pending ? "Kaydediliyor..." : "Kaydet"}
        </button>
      </div>
    </div>
  );
}

// Analiz Motoru Faz A2, Katman 3 — doğrusal regresyonla çıkarılan net
// trendi (genel veya tek ders) için küçük bir yön rozeti. Trend hesaplanamıyorsa
// (2'den az veri noktası) hiçbir şey göstermez.
function TrendRozeti({ trend, onEk }: { trend: TrendSonucu; onEk?: string }) {
  if (trend.yon === null) return null;
  const Icon = trend.yon === "yukselen" ? TrendingUp : trend.yon === "dusen" ? TrendingDown : Minus;
  const renk = trend.yon === "yukselen" ? MINT : trend.yon === "dusen" ? BLUSH : TEXT_MUTED;
  const bg = trend.yon === "yukselen" ? MINT_BG : trend.yon === "dusen" ? BLUSH_BG : BG1_ALT;
  const etiket = trend.yon === "yukselen" ? "Yükseliyor" : trend.yon === "dusen" ? "Düşüyor" : "Durgun";
  return (
    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full inline-flex items-center gap-1 shrink-0" style={{ background: bg, color: renk }}>
      <Icon size={12} />
      {onEk ? `${onEk} ${etiket.toLocaleLowerCase("tr-TR")}` : etiket}
    </span>
  );
}

const HIZ_DOGRULUK_ETIKET: Record<HizDogrulukKategorisi, string> = {
  "hizli-dogru": "Hızlı ve doğru",
  "hizli-hatali": "Hızlı ama hatalı — dikkatsizlik olabilir",
  "yavas-dogru": "Doğru ama yavaş — hız çalış",
  "yavas-hatali": "Yavaş ve hatalı — temel eksik olabilir",
};
const HIZ_DOGRULUK_RENK: Record<HizDogrulukKategorisi, string> = {
  "hizli-dogru": MINT, "hizli-hatali": BUTTER, "yavas-dogru": SKY, "yavas-hatali": BLUSH,
};
const HIZ_DOGRULUK_BG: Record<HizDogrulukKategorisi, string> = {
  "hizli-dogru": MINT_BG, "hizli-hatali": BUTTER_BG, "yavas-dogru": SKY_BG, "yavas-hatali": BLUSH_BG,
};

// Analiz Motoru Faz A2, Katman 4 — ders bazlı hız-doğruluk matrisi.
// 28.09.2026: eşik artık ders bazlı dış referans (popülasyon medyanı ya da
// sınav bütçesi) — öğrencinin kendi ortalaması değil (bkz. analiz-motoru.ts).
function HizDogrulukKarti({ satirlar }: { satirlar: AnalizVerisi["dersHizDogruluk"] }) {
  return (
    <div className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-1">
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: SKY_BG }}>
          <Gauge size={14} color={SKY} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Hız-Doğruluk Analizi</span>
      </div>
      <p style={{ color: TEXT_MUTED }} className="text-xs mb-4">
        Her dersin kendi eşiği var: yeterli veri olan derslerde tüm öğrencilerin ortanca temposu, diğerlerinde sınav bütçesi.
      </p>
      {satirlar.length === 0 ? (
        <BosDurum />
      ) : (
        <div className="sfec-liste">
          {satirlar.map((s) => (
            <div key={s.ders} className="sfec-liste-satiri flex items-center justify-between gap-2 px-2 py-3">
              <div className="min-w-0">
                <div style={{ color: TEXT }} className="text-sm font-semibold">{s.ders}</div>
                <div style={{ color: TEXT_MUTED }} className="text-[11px] mt-0.5">
                  Soru başı ~{s.ortSureDakika} dk (eşik {s.referansDakika} dk) · Doğruluk %{Math.round(s.dogrulukOrani * 100)}
                  {s.sinavButcesi !== null && <> · Sınavda {s.sinavButcesi} dk ayırabilirsin</>}
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-1 rounded-full shrink-0" style={{ background: HIZ_DOGRULUK_BG[s.kategori], color: HIZ_DOGRULUK_RENK[s.kategori] }}>
                {HIZ_DOGRULUK_ETIKET[s.kategori]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============ Sınav Saati (Katman 9, 28.09.2026) ============
//
// Kullanıcı isteği: "normal bir öğrencinin 165 dakikayı kullanarak tüm
// soruları yetiştirdiği sistem". İki şey gösteriyor:
//   * öğrencinin kendi temposu gerçek bir sınava yansıtıldığında kaç dakika
//     açık/fazla veriyor, kaç soru yetişiyor,
//   * denemede işaretlenmeyen soru oranı. Bu oran tek başına süre sorunu
//     sayılmaz (bkz. makasTeshisiBelirle).
const MAKAS_ETIKET: Record<MakasTeshisi, string> = {
  "yetisemiyor": "Biliyorsun ama yetiştiremiyorsun",
  "bos-yuksek": "Boş oranı yüksek — süre nedeni belirsiz",
  "bilgi": "Önce konu — hız çalışması erken",
  "sinavda-dusus": "Çalışmada daha iyisin — sınav koşulu",
  "saglam": "Tempo ve doğruluk yerinde",
};
const MAKAS_RENK: Record<MakasTeshisi, string> = {
  "yetisemiyor": BUTTER, "bos-yuksek": SKY, "bilgi": BLUSH, "sinavda-dusus": SKY, "saglam": MINT,
};
const MAKAS_BG: Record<MakasTeshisi, string> = {
  "yetisemiyor": BUTTER_BG, "bos-yuksek": SKY_BG, "bilgi": BLUSH_BG, "sinavda-dusus": SKY_BG, "saglam": MINT_BG,
};

function SinavSaatiKarti({ projeksiyon, yetisme, bransKapsami }: {
  projeksiyon: AnalizVerisi["sinavProjeksiyonu"];
  yetisme: AnalizVerisi["dersYetisme"];
  bransKapsami: boolean;
}) {
  return (
    <div className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-1">
        <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: BUTTER_BG }}>
          <Timer size={14} color={BUTTER} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Sınav Saati</span>
      </div>
      <p style={{ color: TEXT_MUTED }} className="text-xs mb-4">
        {bransKapsami ? "Branş denemesi" : "TYT"} 120 soru / 165 dakika. Üstteki hesap kendi çalışma temponla yapılır. Boş oranı tek başına süre sorunu anlamına gelmez; süre yorumu yalnızca ayrı bir zaman kanıtı varsa yapılır.
      </p>

      {projeksiyon === null && yetisme.length === 0 ? (
        <BosDurum />
      ) : (
        <div className="flex flex-col gap-4">
          {projeksiyon && (
            <div className="rounded-2xl p-3.5" style={{ background: BG1_ALT, border: `2px solid ${BORDER_STRONG}` }}>
              <div style={{ color: TEXT }} className="text-sm font-semibold">
                Bu tempoyla {projeksiyon.sureDakika} dakikada{" "}
                <span style={{ color: projeksiyon.yetisenSoru >= projeksiyon.toplamSoru ? MINT : BUTTER }}>
                  {projeksiyon.yetisenSoru} / {projeksiyon.toplamSoru} soru
                </span>{" "}
                yetişir.
              </div>
              <div style={{ color: TEXT_MUTED }} className="text-[11px] mt-1">
                {projeksiyon.farkDakika >= 0
                  ? `Tüm soruları ${projeksiyon.gerekenDakika} dakikada bitirir, ${projeksiyon.farkDakika} dakika artırırsın.`
                  : `Tümünü bitirmek ${projeksiyon.gerekenDakika} dakika sürerdi — ${Math.abs(projeksiyon.farkDakika)} dakika açık veriyorsun.`}
                {projeksiyon.olculenDers < projeksiyon.toplamDers && (
                  <> Veri girdiğin {projeksiyon.olculenDers} ders kendi temponla, kalanı hedef tempoyla hesaplandı.</>
                )}
              </div>
            </div>
          )}

          {yetisme.length > 0 && (
            <div>
              <div style={{ color: TEXT_MUTED }} className="text-[11px] mb-1 font-semibold">Denemelerde işaretlemediğin sorular</div>
              <div className="sfec-liste">
                {yetisme.map((y) => (
                  <div key={y.ders} className="sfec-liste-satiri flex items-center justify-between gap-2 px-2 py-3">
                    <div className="min-w-0">
                      <div style={{ color: TEXT }} className="text-sm font-semibold">{y.ders}</div>
                      <div style={{ color: TEXT_MUTED }} className="text-[11px] mt-0.5">
                        Boş %{Math.round(y.bosOrani * 100)} · Cevapladığında %{Math.round(y.sinavDogrulukOrani * 100)} doğru
                        {y.calismaDogrulukOrani !== null && <> · Çalışırken %{Math.round(y.calismaDogrulukOrani * 100)}</>}
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-1 rounded-full shrink-0 text-right" style={{ background: MAKAS_BG[y.teshis], color: MAKAS_RENK[y.teshis] }}>
                      {MAKAS_ETIKET[y.teshis]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
