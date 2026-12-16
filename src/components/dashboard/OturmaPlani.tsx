"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Dices, Link2, Pin, Printer, Save, Settings2, Undo2, UserX } from "lucide-react";
import {
  acikYerler, ayEkle, oncekiPlanlar, BOY_ETIKETI, boyuEksikOlanlar, donemEtiketi, gunEkle, kapasiteUyarilari, kuraCek,
  PLAN_TURU_ETIKETI, planUyarilari, tarihinDonemi, yerAnahtari, yerlesimiDuzeneUyarla, DUZEN_SINIRLARI,
  type Boy, type CinsiyetKurali, type KayitliPlan, type KapiTarafi, type OgrenciKriteri, type OturmaAyarlari, type PlanTuru, type Yerlesim,
} from "@/lib/oturma-plani";
import type { OturmaImzalari, OturmaOgrencisi, OturmaSinifi, SinifOturmaVerisi } from "@/lib/oturma-plani-verisi";
import { gecerliPlanTuruKaydet, oturmaDuzeniKaydet, oturmaPlaniKaydet } from "@/app/dashboard/oturma-plani-actions";
import {
  BG0, BG1, BG1_ALT, BLUSH, BLUSH_BG, BORDER, BORDER_STRONG, BUTTER, BUTTER_BG, LILAC, LILAC_BG, MINT, MINT_BG, MINT_ON, SKY, SKY_BG, TEXT, TEXT_MUTED,
} from "@/lib/theme";

// Oturma Planı (kullanıcı isteği 16.12.2026, migration 0195). Sınıf öğretmeni
// kendi sınıfında kura çeker, yerleri elle değiştirir, kaydeder; müdür ve
// rehberlik servisi yalnız planı görür (kriterler onlara gönderilmez).
// Plan sabit, aylık ya da haftalık; geçerli türün planı her cumartesi
// öğrencilere bildirilir.

const TURLER: PlanTuru[] = ["haftalik", "aylik", "sabit"];
const alanStili = { background: BG0, color: TEXT, border: `1px solid ${BORDER_STRONG}` } as const;

function kisaAd(ad: string): string {
  const p = ad.trim().split(/\s+/);
  return p.length <= 2 ? ad : `${p[0]} ${p[p.length - 1]}`;
}

// Çıktı tek A4 yatay sayfaya sığar (kullanıcı isteği 16.12.2026): sıralar
// sayfa yüksekliğini, yerler genişliği paylaşır. Ad soyad tam yazılır; yazı
// boyu (mm) en büyük değerden küçülerek, her adın sözcük bölünmeden yerine
// sığdığı ilk boy seçilir. Genişlikler yaklaşık (Montserrat kalın ≈ 0,7 em, payıyla
// harf genişliği) ve payla hesaplanır.
// En küçük boyda da sığmayan (çok kalabalık düzen) adlar için bolme=true: o
// zaman uzun sözcük yerin içinde bölünür, sayfa dışına taşmaz.
function ciktiAdBoyu(d: { sutun: number; sira: number; kisi: number }, adlar: string[]): { boy: string; bolme: boolean } {
  const yerGenisligi = (249 - (d.sutun - 1) * 5 - d.sutun * (1.8 + 0.6 * (d.kisi - 1))) / (d.sutun * d.kisi) - 2.4;
  const siraYuksekligi = (186 - 52 - (d.sira - 1) * 1.5) / d.sira - 3;
  const harf = 0.7, satirAraligi = 1.12;
  const sigar = (f: number, bol: boolean) => adlar.every((ad) => {
    let satir = 1, dolu = 0;
    for (const sozcuk of ad.trim().split(/\s+/)) {
      const g = sozcuk.length * harf * f;
      if (g > yerGenisligi) {
        if (!bol) return false;
        // Sözcük yerin içinde bölünür: yeni satırdan başlar, taşan kısım alt satırlara.
        satir += (dolu > 0 ? 1 : 0) + Math.ceil(g / yerGenisligi) - 1;
        dolu = g % yerGenisligi || yerGenisligi;
        continue;
      }
      const bosluk = dolu > 0 ? harf * f : 0;
      if (dolu + bosluk + g <= yerGenisligi) dolu += bosluk + g;
      else { satir++; dolu = g; }
    }
    return satir * satirAraligi * f + 0.82 * f * 1.1 <= siraYuksekligi;
  });
  for (let f = 3.6; f >= 1.6; f -= 0.1) if (sigar(f, false)) return { boy: `${f.toFixed(2)}mm`, bolme: false };
  let f = 3.6;
  while (f > 1.1 && !sigar(f, true)) f -= 0.1;
  return { boy: `${f.toFixed(2)}mm`, bolme: true };
}

function tarihTR(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

function zamanTR(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
}

type Secim = { tur: "yer"; yer: string } | { tur: "ogrenci"; id: string } | null;

export function OturmaPlani({ sinif, siniflar, duzenleyebilir, veri, bugun, imzalar }: {
  sinif: OturmaSinifi;
  siniflar: OturmaSinifi[];
  duzenleyebilir: boolean;
  veri: SinifOturmaVerisi;
  bugun: string;
  imzalar: OturmaImzalari;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mesaj, setMesaj] = useState<{ tur: "ok" | "hata"; metin: string } | null>(null);
  const [sekme, setSekme] = useState<"plan" | "duzen">("plan");
  const [ayarlar, setAyarlar] = useState<OturmaAyarlari>(veri.ayarlar);
  const [kapiTarafi, setKapiTarafi] = useState<KapiTarafi>(veri.kapiTarafi);
  const [gecerliTur, setGecerliTur] = useState<PlanTuru>(veri.gecerliTur);
  const [planlar, setPlanlar] = useState<KayitliPlan[]>(veri.planlar);
  const [tur, setTur] = useState<PlanTuru>(veri.gecerliTur);
  // Hafta sonu açılınca gelecek dönem öne gelir (cumartesi bildirimi onu duyurur).
  const haftaSonu = [0, 6].includes(new Date(`${bugun}T12:00:00Z`).getUTCDay());
  const referans = haftaSonu ? gunEkle(bugun, 7) : bugun;
  const [donemler, setDonemler] = useState<Record<PlanTuru, string | null>>({
    haftalik: tarihinDonemi("haftalik", referans), aylik: tarihinDonemi("aylik", referans), sabit: null,
  });
  const donem = donemler[tur];
  const [taslak, setTaslak] = useState<Yerlesim | null>(null);
  const [secim, setSecim] = useState<Secim>(null);

  const ogrenciler = veri.ogrenciler;
  const ogrenciBilgisi = useMemo(() => new Map(ogrenciler.map((o) => [o.id, o])), [ogrenciler]);
  const ciktiAd = useMemo(() => ciktiAdBoyu(ayarlar.duzen, ogrenciler.map((o) => o.ad)), [ayarlar.duzen, ogrenciler]);
  const kayitli = planlar.find((p) => p.tur === tur && p.donem === donem) ?? null;
  const gorunen = useMemo(
    () => yerlesimiDuzeneUyarla(ayarlar.duzen, taslak ?? kayitli?.yerlesim ?? {}),
    [ayarlar.duzen, taslak, kayitli],
  );
  const yerlesenler = useMemo(() => new Set(Object.values(gorunen)), [gorunen]);
  const yerSiz = ogrenciler.filter((o) => !yerlesenler.has(o.id));
  const boyEksik = boyuEksikOlanlar(ogrenciler, ayarlar.kriterler);
  const uyarilar = duzenleyebilir && Object.keys(gorunen).length > 0
    ? planUyarilari({ ayarlar, ogrenciler }, gorunen)
    : duzenleyebilir ? kapasiteUyarilari(ayarlar, ogrenciler) : [];

  // Dönem seçenekleri: bu ve gelecek dönem + kayıtlı dönemler.
  const donemSecenekleri = useMemo(() => {
    if (tur === "sabit") return [];
    const bu = tarihinDonemi(tur, bugun)!;
    const sonraki = tur === "haftalik" ? gunEkle(bu, 7) : ayEkle(bu, 1);
    const kumeler = new Set([bu, sonraki, ...planlar.filter((p) => p.tur === tur && p.donem).map((p) => p.donem!)]);
    return [...kumeler].sort((a, b) => b.localeCompare(a)).map((d) => ({
      deger: d, etiket: `${donemEtiketi(tur, d)}${d === bu ? (tur === "haftalik" ? " (bu hafta)" : " (bu ay)") : d === sonraki ? (tur === "haftalik" ? " (gelecek hafta)" : " (gelecek ay)") : ""}`,
    }));
  }, [tur, bugun, planlar]);

  const calistir = <T extends { error: string | null }>(is: () => Promise<T>, sonra: (r: T) => void) => {
    setMesaj(null);
    startTransition(async () => {
      const r = await is();
      if (r.error) { setMesaj({ tur: "hata", metin: r.error }); return; }
      sonra(r);
    });
  };

  const turSec = (t: PlanTuru) => {
    if (taslak && !confirm("Kaydedilmemiş değişiklikler silinecek. Devam edilsin mi?")) return;
    setTur(t); setTaslak(null); setSecim(null);
  };
  const donemSec = (d: string) => {
    if (taslak && !confirm("Kaydedilmemiş değişiklikler silinecek. Devam edilsin mi?")) return;
    setDonemler((x) => ({ ...x, [tur]: d })); setTaslak(null); setSecim(null);
  };

  const kura = () => {
    const sonuc = kuraCek({ ayarlar, ogrenciler, gecmis: oncekiPlanlar(planlar, tur, donem) });
    setTaslak(sonuc.yerlesim);
    setSecim(null);
    setMesaj({ tur: "ok", metin: "Kura çekildi. İsterseniz iki yere sırayla tıklayarak yerleri değiştirin, sonra Kaydet'e basın." });
  };

  const kaydet = () => {
    if (!taslak) return;
    const yerlesim = taslak;
    calistir(() => oturmaPlaniKaydet(sinif.id, tur, donem, yerlesim), (r) => {
      const yeni: KayitliPlan = {
        tur, donem, yerlesim, guncelleme: r.guncelleme ?? new Date().toISOString(),
        bildirildi: r.bildirilen ? new Date().toISOString() : kayitli?.bildirildi ?? null, otomatik: false,
      };
      setPlanlar((ps) => [...ps.filter((p) => !(p.tur === tur && p.donem === donem)), yeni]);
      setTaslak(null);
      setMesaj({
        tur: "ok",
        metin: r.bildirilen
          ? `Plan kaydedildi. Yeri değişen ${r.bildirilen} öğrenciye bildirim gönderildi.`
          : tur === gecerliTur ? "Plan kaydedildi. Öğrencilere cumartesi saat 10.00'da bildirilecek." : "Plan kaydedildi.",
      });
    });
  };

  const yereTikla = (yer: string) => {
    if (!duzenleyebilir) return;
    const mevcut = { ...gorunen };
    if (!secim) {
      if (mevcut[yer]) setSecim({ tur: "yer", yer });
      return;
    }
    if (secim.tur === "yer") {
      if (secim.yer === yer) { setSecim(null); return; }
      const a = mevcut[secim.yer], b = mevcut[yer];
      if (b) mevcut[secim.yer] = b; else delete mevcut[secim.yer];
      if (a) mevcut[yer] = a; else delete mevcut[yer];
    } else {
      // Yeri olmayan öğrenci boş ya da dolu bir yere; doludaki öğrenci yersiz kalır.
      mevcut[yer] = secim.id;
    }
    setTaslak(mevcut);
    setSecim(null);
  };

  const yerdenCikar = (yer: string) => {
    const mevcut = { ...gorunen };
    delete mevcut[yer];
    setTaslak(mevcut);
    setSecim(null);
  };

  const ayarlariKaydet = (yeni: OturmaAyarlari, yeniKapi: KapiTarafi, basari: string, sonra?: () => void) => {
    calistir(() => oturmaDuzeniKaydet(sinif.id, { ...yeni, kapiTarafi: yeniKapi }), () => {
      setAyarlar(yeni);
      setKapiTarafi(yeniKapi);
      setMesaj({ tur: "ok", metin: basari });
      sonra?.();
    });
  };

  const sabitle = (yer: string, id: string, ac: boolean) => {
    const kriterler: Record<string, OgrenciKriteri> = {};
    for (const [k, v] of Object.entries(ayarlar.kriterler)) {
      // Bu yere sabitli başka öğrenci varsa sabitlemesi kalkar.
      kriterler[k] = ac && v.sabit === yer && k !== id ? { ...v, sabit: null } : { ...v };
    }
    kriterler[id] = { ...kriterler[id], sabit: ac ? yer : null };
    ayarlariKaydet({ ...ayarlar, kriterler }, kapiTarafi, ac ? "Öğrenci bu yere sabitlendi; kura ona dokunmaz." : "Sabitleme kaldırıldı.");
    setSecim(null);
  };

  const gecerliTuruDegistir = (t: PlanTuru) => {
    calistir(() => gecerliPlanTuruKaydet(sinif.id, t), () => {
      setGecerliTur(t);
      setMesaj({ tur: "ok", metin: `Sınıfta geçerli plan artık ${PLAN_TURU_ETIKETI[t].toLocaleLowerCase("tr-TR")}. Öğrencilere cumartesi bu türün planı bildirilir.` });
    });
  };

  const seciliYer = secim?.tur === "yer" ? secim.yer : null;
  const seciliOgrenci = seciliYer ? gorunen[seciliYer] : null;

  return (
    <div className="sfec-fade flex flex-col gap-5">
      <section className="rounded-3xl p-5 print:hidden" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Oturma Planı · {sinif.ad}</h1>
            <p className="mt-1 text-sm" style={{ color: TEXT_MUTED }}>
              {duzenleyebilir
                ? "Kurallara göre kura çekin, gerekirse yerleri elle değiştirin. Geçerli plan her cumartesi 10.00'da öğrencilere bildirilir; aylık ve haftalık planda dönemin planı yoksa kura cumartesi kendiliğinden çekilir."
                : "Sınıfın oturma planını görüntülüyorsunuz. Planı sınıf öğretmeni hazırlar."}
            </p>
          </div>
          {siniflar.length > 1 && (
            <select value={sinif.id} onChange={(e) => router.push(`/dashboard/oturma-plani?sinif=${e.target.value}`)}
              className="rounded-xl px-3 py-2 text-sm font-semibold" style={alanStili} aria-label="Sınıf">
              {siniflar.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
            </select>
          )}
        </div>

        {duzenleyebilir && (
          <div className="mt-4 flex flex-wrap gap-2" role="tablist">
            {([["plan", "Plan"], ["duzen", "Sınıf Düzeni ve Kriterler"]] as const).map(([k, etiket]) => (
              <button key={k} type="button" role="tab" aria-selected={sekme === k} onClick={() => setSekme(k)}
                className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold"
                style={{ background: sekme === k ? MINT : BG0, color: sekme === k ? MINT_ON : TEXT, border: `1px solid ${sekme === k ? MINT : BORDER}` }}>
                {k === "duzen" && <Settings2 size={14} />}{etiket}
                {k === "duzen" && boyEksik.length > 0 && (
                  <span className="rounded-full px-1.5 text-[11px]" style={{ background: BLUSH, color: "#fff" }}>{boyEksik.length}</span>
                )}
              </button>
            ))}
          </div>
        )}

        {mesaj && (
          <p role="status" className="mt-3 rounded-2xl px-3 py-2 text-sm font-semibold"
            style={{ background: mesaj.tur === "ok" ? MINT_BG : BLUSH_BG, color: mesaj.tur === "ok" ? MINT : BLUSH }}>
            {mesaj.metin}
          </p>
        )}
      </section>

      {sekme === "duzen" && duzenleyebilir ? (
        <DuzenSekmesi key={JSON.stringify(ayarlar) + kapiTarafi} ayarlar={ayarlar} kapiTarafi={kapiTarafi} ogrenciler={ogrenciler} pending={pending}
          kaydet={(a, k) => ayarlariKaydet(a, k, "Sınıf düzeni ve kriterler kaydedildi.")} />
      ) : (
        <section className="sfec-oturma-yazdir rounded-3xl p-5" data-bolme={ciktiAd.bolme ? "" : undefined}
          style={{ background: BG1, border: `1px solid ${BORDER}`, ["--oturma-ad" as string]: ciktiAd.boy }}>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <div className="flex gap-1 rounded-xl p-1" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
              {TURLER.map((t) => (
                <button key={t} type="button" onClick={() => turSec(t)}
                  className="sfec-btn rounded-lg px-3 py-1.5 text-sm font-bold"
                  style={{ background: tur === t ? MINT : "transparent", color: tur === t ? MINT_ON : TEXT }}>
                  {PLAN_TURU_ETIKETI[t]}{t === gecerliTur ? " ✓" : ""}
                </button>
              ))}
            </div>
            {tur !== "sabit" && (
              <select value={donem ?? ""} onChange={(e) => donemSec(e.target.value)} className="rounded-xl px-3 py-2 text-sm" style={alanStili} aria-label="Dönem">
                {donemSecenekleri.map((d) => <option key={d.deger} value={d.deger}>{d.etiket}</option>)}
              </select>
            )}
            <div className="ml-auto flex flex-wrap gap-2">
              {duzenleyebilir && (
                <button type="button" disabled={pending || boyEksik.length > 0 || ogrenciler.length === 0} onClick={kura}
                  className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50"
                  style={{ background: SKY, color: "#fff" }}>
                  <Dices size={15} /> Kura Çek
                </button>
              )}
              {duzenleyebilir && taslak && (
                <>
                  <button type="button" disabled={pending} onClick={kaydet}
                    className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold" style={{ background: MINT, color: MINT_ON }}>
                    <Save size={15} /> Kaydet
                  </button>
                  <button type="button" disabled={pending} onClick={() => { setTaslak(null); setSecim(null); setMesaj(null); }}
                    className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold" style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER}` }}>
                    <Undo2 size={15} /> Vazgeç
                  </button>
                </>
              )}
              <button type="button" onClick={() => window.print()} disabled={Object.keys(gorunen).length === 0}
                className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50" style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER}` }}>
                <Printer size={15} /> Yazdır
              </button>
            </div>
          </div>

          {duzenleyebilir && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs print:hidden" style={{ color: TEXT_MUTED }}>
              <label className="inline-flex items-center gap-2">
                Sınıfta geçerli plan:
                <select value={gecerliTur} disabled={pending} onChange={(e) => gecerliTuruDegistir(e.target.value as PlanTuru)}
                  className="rounded-lg px-2 py-1 text-xs font-bold" style={alanStili}>
                  {TURLER.map((t) => <option key={t} value={t}>{PLAN_TURU_ETIKETI[t]}</option>)}
                </select>
              </label>
              {kayitli && !taslak && (
                <span>
                  {kayitli.otomatik ? "Cumartesi kendiliğinden çekildi" : `Kaydedildi: ${zamanTR(kayitli.guncelleme)}`}
                  {" · "}{kayitli.bildirildi ? `Öğrencilere bildirildi: ${zamanTR(kayitli.bildirildi)}` : "Henüz bildirilmedi"}
                </span>
              )}
              {taslak && <span className="font-bold" style={{ color: BUTTER }}>Kaydedilmemiş taslak</span>}
            </div>
          )}

          {duzenleyebilir && boyEksik.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold print:hidden" style={{ background: BLUSH_BG, color: BLUSH }}>
              <AlertTriangle size={15} />
              {boyEksik.length} öğrencinin boyu belirlenmedi. Plan öncesi her öğrencinin boyu (kısa / orta / uzun) zorunludur.
              <button type="button" onClick={() => setSekme("duzen")} className="underline">Boyları gir</button>
            </div>
          )}

          {uyarilar.length > 0 && (
            <ul className="mt-3 flex flex-col gap-1 rounded-2xl px-3 py-2 text-sm print:hidden" style={{ background: BUTTER_BG, color: BUTTER }}>
              {uyarilar.map((u) => <li key={u} className="flex gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{u}</li>)}
            </ul>
          )}

          <div className="hidden shrink-0 print:block">
            <h2 className="text-center text-lg font-bold">{imzalar.okulAdi ? `${imzalar.okulAdi} · ` : ""}{sinif.ad} Sınıfı Oturma Planı</h2>
            <p className="mb-1 text-center text-sm">{donemEtiketi(tur, donem)}</p>
          </div>

          {Object.keys(gorunen).length === 0 && !taslak ? (
            <p className="mt-6 text-center text-sm print:hidden" style={{ color: TEXT_MUTED }}>
              {tur === "sabit" ? "Henüz sabit plan yok." : `${donemEtiketi(tur, donem)} için henüz plan yok.`}
              {duzenleyebilir ? " Kura Çek'e basın." : ""}
            </p>
          ) : (
            <PlanIzgarasi ayarlar={ayarlar} kapiTarafi={kapiTarafi} yerlesim={gorunen} ogrenciBilgisi={ogrenciBilgisi}
              duzenleyebilir={duzenleyebilir} seciliYer={seciliYer} yereTikla={yereTikla} />
          )}

          {duzenleyebilir && seciliYer && seciliOgrenci && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-sm print:hidden" style={{ background: SKY_BG, color: TEXT }}>
              <b>{ogrenciBilgisi.get(seciliOgrenci)?.ad}</b>
              <span style={{ color: TEXT_MUTED }}>seçildi. Yer değiştirmek için başka bir yere tıklayın.</span>
              {ayarlar.kriterler[seciliOgrenci]?.sabit === seciliYer ? (
                <button type="button" disabled={pending} onClick={() => sabitle(seciliYer, seciliOgrenci, false)}
                  className="sfec-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
                  <Pin size={12} /> Sabitlemeyi kaldır
                </button>
              ) : (
                <button type="button" disabled={pending} onClick={() => sabitle(seciliYer, seciliOgrenci, true)}
                  className="sfec-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
                  <Pin size={12} /> Bu yere sabitle
                </button>
              )}
              <button type="button" onClick={() => yerdenCikar(seciliYer)}
                className="sfec-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
                <UserX size={12} /> Yerden çıkar
              </button>
            </div>
          )}

          {duzenleyebilir && yerSiz.length > 0 && Object.keys(gorunen).length > 0 && (
            <div className="mt-3 rounded-2xl p-3 print:hidden" style={{ background: BG0, border: `1px dashed ${BORDER_STRONG}` }}>
              <p className="text-xs font-bold" style={{ color: TEXT_MUTED }}>Yer verilmeyen öğrenciler: birine, sonra bir yere tıklayın.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {yerSiz.map((o) => {
                  const secili = secim?.tur === "ogrenci" && secim.id === o.id;
                  return (
                    <button key={o.id} type="button" onClick={() => setSecim(secili ? null : { tur: "ogrenci", id: o.id })}
                      className="sfec-btn rounded-lg px-2 py-1 text-xs font-semibold"
                      style={{ background: secili ? SKY : BG1, color: secili ? "#fff" : TEXT, border: `1px solid ${BORDER}` }}>
                      {o.okulNo ? `${o.okulNo} · ` : ""}{o.ad}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Çıktının imza bloğu (kullanıcı isteği 16.12.2026). */}
          <div className="sfec-oturma-imza mt-10 hidden shrink-0 grid-cols-2 gap-8 text-sm print:grid">
            <div className="text-center">
              <p className="h-5">&nbsp;</p>
              <p className="font-semibold">{imzalar.ogretmen ?? " "}</p>
              <p>Sınıf Rehber Öğretmeni</p>
            </div>
            <div className="text-center">
              <p className="h-5">{tarihTR(bugun)}</p>
              <p className="font-semibold">{imzalar.mudur ?? " "}</p>
              <p>Okul Müdürü</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function PlanIzgarasi({ ayarlar, kapiTarafi, yerlesim, ogrenciBilgisi, duzenleyebilir, seciliYer, yereTikla }: {
  ayarlar: OturmaAyarlari; kapiTarafi: KapiTarafi; yerlesim: Yerlesim; ogrenciBilgisi: Map<string, OturmaOgrencisi>;
  duzenleyebilir: boolean; seciliYer: string | null; yereTikla: (yer: string) => void;
}) {
  const d = ayarlar.duzen;
  const kapali = new Set(d.kapali);
  const kenar = (yan: KapiTarafi) => (
    <div className="flex w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tracking-widest"
      style={{ writingMode: "vertical-rl", background: BG1_ALT, color: TEXT_MUTED, transform: yan === "sol" ? "rotate(180deg)" : undefined }}>
      {kapiTarafi === yan ? "KAPI" : "PENCERE"}
    </div>
  );
  return (
    <div className="sfec-oturma-izgara mt-4 overflow-x-auto">
      <div className="sfec-oturma-ic mx-auto flex w-max min-w-full flex-col gap-3">
        <div className="mx-auto rounded-xl px-10 py-2 text-center text-xs font-extrabold tracking-[0.3em]" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `1px solid ${BORDER}` }}>
          TAHTA
        </div>
        <div className="sfec-oturma-govde flex gap-2">
          {kenar("sol")}
          <div className="sfec-oturma-siralar flex flex-1 flex-col gap-2">
            {Array.from({ length: d.sira }, (_, r) => (
              <div key={r} className="sfec-oturma-satir flex items-stretch gap-2">
                <span className="flex w-5 shrink-0 items-center justify-end text-[11px] font-bold" style={{ color: TEXT_MUTED }}>{r + 1}</span>
                <div className="sfec-oturma-masalar flex flex-1 justify-between gap-5">
                  {Array.from({ length: d.sutun }, (_, c) => (
                    <div key={c} className="sfec-oturma-masa flex gap-1 rounded-xl p-1" style={{ background: BG1_ALT, border: `1px solid ${BORDER}` }}>
                      {Array.from({ length: d.kisi }, (_, k) => {
                        const yer = yerAnahtari(r, c, k);
                        if (kapali.has(yer)) {
                          return <div key={k} className="sfec-oturma-kapali w-24 rounded-lg" style={{ background: "repeating-linear-gradient(45deg, transparent 0 6px, rgba(127,127,127,.15) 6px 12px)" }} aria-label="Kullanılmayan yer" />;
                        }
                        const id = yerlesim[yer];
                        const o = id ? ogrenciBilgisi.get(id) : undefined;
                        const kr = id ? ayarlar.kriterler[id] : undefined;
                        const secili = seciliYer === yer;
                        return (
                          <button key={k} type="button" onClick={() => yereTikla(yer)} disabled={!duzenleyebilir}
                            title={o ? `${o.ad}${o.okulNo ? ` · ${o.okulNo}` : ""}` : "Boş yer"}
                            className="sfec-oturma-yer relative flex min-h-14 w-24 flex-col items-center justify-center rounded-lg px-1 py-1 text-center disabled:cursor-default"
                            style={{ background: secili ? SKY_BG : BG0, border: `${secili ? 2 : 1}px solid ${secili ? SKY : BORDER}` }}>
                            {o ? (
                              <>
                                <span className="line-clamp-2 text-[11px] font-bold leading-tight print:hidden" style={{ color: TEXT }}>{kisaAd(o.ad)}</span>
                                <span className="sfec-oturma-ad hidden font-bold print:block">{o.ad}</span>
                                {o.okulNo && <span className="sfec-oturma-no text-[10px]" style={{ color: TEXT_MUTED }}>{o.okulNo}</span>}
                                {duzenleyebilir && kr && (
                                  <span className="absolute right-0.5 top-0.5 flex gap-0.5 print:hidden">
                                    {kr.sabit === yer && <Pin size={10} color={LILAC} aria-label="Sabit yer" />}
                                    {kr.es && ayarlar.kriterler[kr.es]?.es === id && <Link2 size={10} color={SKY} aria-label="İkili" />}
                                    {kr.on && <span className="rounded px-0.5 text-[9px] font-bold" style={{ background: LILAC_BG, color: LILAC }} title="Sağlık nedeniyle önde">S</span>}
                                    {kr.boy && kr.boy !== "orta" && (
                                      <span className="rounded px-0.5 text-[9px] font-bold" style={{ background: BUTTER_BG, color: BUTTER }} title={BOY_ETIKETI[kr.boy]}>
                                        {kr.boy === "kisa" ? "K" : "U"}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="sfec-oturma-no text-[10px]" style={{ color: TEXT_MUTED }}>boş</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {kenar("sag")}
        </div>
        <p className="text-center text-[11px] print:hidden" style={{ color: TEXT_MUTED }}>Sınıfa arkadan, tahtaya bakılmış gibi gösterilir.</p>
      </div>
    </div>
  );
}

function DuzenSekmesi({ ayarlar, kapiTarafi, ogrenciler, pending, kaydet }: {
  ayarlar: OturmaAyarlari; kapiTarafi: KapiTarafi; ogrenciler: OturmaOgrencisi[]; pending: boolean;
  kaydet: (a: OturmaAyarlari, kapi: KapiTarafi) => void;
}) {
  const [a, setA] = useState<OturmaAyarlari>(ayarlar);
  const [kapi, setKapi] = useState<KapiTarafi>(kapiTarafi);
  const [ciftA, setCiftA] = useState("");
  const [ciftB, setCiftB] = useState("");
  const d = a.duzen;
  const ad = new Map(ogrenciler.map((o) => [o.id, o]));
  const basariVerisi = ogrenciler.filter((o) => o.basari !== null).length;
  const eksik = boyuEksikOlanlar(ogrenciler, a.kriterler);
  const uyarilar = kapasiteUyarilari(a, ogrenciler);
  const toplamYer = acikYerler(d).length;

  const kriter = (id: string, deg: Partial<OgrenciKriteri>) =>
    setA((x) => ({ ...x, kriterler: { ...x.kriterler, [id]: { ...x.kriterler[id], ...deg } } }));
  const duzenDegis = (alan: "sutun" | "sira" | "kisi", v: number) =>
    setA((x) => {
      const yeni = { ...x.duzen, [alan]: v };
      return { ...x, duzen: { ...yeni, kapali: x.duzen.kapali.filter((y) => { const [r, c, k] = y.split("-").map(Number); return r < yeni.sira && c < yeni.sutun && k < yeni.kisi; }) } };
    });
  const kapaliDegis = (yer: string) =>
    setA((x) => ({ ...x, duzen: { ...x.duzen, kapali: x.duzen.kapali.includes(yer) ? x.duzen.kapali.filter((y) => y !== yer) : [...x.duzen.kapali, yer] } }));
  const eksikleriOrtaYap = () =>
    setA((x) => {
      const kriterler = { ...x.kriterler };
      for (const o of ogrenciler) if (!kriterler[o.id]?.boy) kriterler[o.id] = { ...kriterler[o.id], boy: "orta" };
      return { ...x, kriterler };
    });
  // Tekli / ikili: eşleme iki tarafa da yazılır; eski eşler tekliye döner.
  const ikiliYap = (id: string, es: string | null) =>
    setA((x) => {
      const kriterler = { ...x.kriterler };
      const coz = (o: string | null | undefined) => {
        if (!o) return;
        const eski = kriterler[o]?.es;
        if (eski && kriterler[eski]?.es === o) kriterler[eski] = { ...kriterler[eski], es: null };
        kriterler[o] = { ...kriterler[o], es: null };
      };
      coz(id);
      if (es) {
        coz(es);
        kriterler[id] = { ...kriterler[id], es };
        kriterler[es] = { ...kriterler[es], es: id };
      }
      return { ...x, kriterler };
    });
  const ayriMi = (x: string, y: string) => a.ayrilar.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
  const ikiliSayisi = ogrenciler.filter((o) => { const e = a.kriterler[o.id]?.es; return e && a.kriterler[e]?.es === o.id; }).length / 2;
  const ciftEkle = () => {
    if (!ciftA || !ciftB || ciftA === ciftB) return;
    if (a.kriterler[ciftA]?.es === ciftB) return;
    if (a.ayrilar.some(([x, y]) => (x === ciftA && y === ciftB) || (x === ciftB && y === ciftA))) return;
    setA((x) => ({ ...x, ayrilar: [...x.ayrilar, [ciftA, ciftB]] }));
    setCiftA(""); setCiftB("");
  };
  const sayiSecici = (etiket: string, alan: "sutun" | "sira" | "kisi") => (
    <label className="flex flex-col gap-1 text-xs font-bold" style={{ color: TEXT_MUTED }}>
      {etiket}
      <select value={d[alan]} onChange={(e) => duzenDegis(alan, Number(e.target.value))} className="rounded-xl px-3 py-2 text-sm" style={alanStili}>
        {Array.from({ length: DUZEN_SINIRLARI[alan][1] }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );
  const kart = "rounded-3xl p-5";
  const kartStili = { background: BG1, border: `1px solid ${BORDER}` };

  return (
    <div className="flex flex-col gap-5">
      <section className={kart} style={kartStili}>
        <h2 className="font-extrabold" style={{ color: TEXT }}>Sıra Düzeni</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          {sayiSecici("Sıra dizisi (sütun)", "sutun")}
          {sayiSecici("Sıra sayısı (önden arkaya)", "sira")}
          {sayiSecici("Sırada kişi", "kisi")}
          <fieldset className="flex flex-col gap-1 text-xs font-bold" style={{ color: TEXT_MUTED }}>
            <legend className="mb-1">Kapı hangi tarafta (arkadan tahtaya bakınca)</legend>
            <div className="flex gap-1">
              {(["sol", "sag"] as const).map((y) => (
                <button key={y} type="button" onClick={() => setKapi(y)} className="sfec-btn rounded-xl px-3 py-2 text-sm font-bold"
                  style={{ background: kapi === y ? MINT : BG0, color: kapi === y ? MINT_ON : TEXT, border: `1px solid ${kapi === y ? MINT : BORDER}` }}>
                  {y === "sol" ? "Solda" : "Sağda"}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <p className="mt-3 text-xs" style={{ color: TEXT_MUTED }}>
          Kullanılmayan ya da kırık yerlere tıklayıp kapatın. {toplamYer} açık yer · {ogrenciler.length} öğrenci.
        </p>
        <div className="mt-2 overflow-x-auto">
          <div className="flex w-max flex-col gap-1">
            {Array.from({ length: d.sira }, (_, r) => (
              <div key={r} className="flex gap-3">
                {Array.from({ length: d.sutun }, (_, c) => (
                  <div key={c} className="flex gap-0.5">
                    {Array.from({ length: d.kisi }, (_, k) => {
                      const yer = yerAnahtari(r, c, k);
                      const kapaliMi = d.kapali.includes(yer);
                      return (
                        <button key={k} type="button" onClick={() => kapaliDegis(yer)} aria-label={`${r + 1}. sıra ${c + 1}. dizi ${k + 1}. yer ${kapaliMi ? "kapalı" : "açık"}`}
                          className="h-6 w-7 rounded" style={{ background: kapaliMi ? BLUSH_BG : MINT_BG, border: `1px solid ${kapaliMi ? BLUSH : MINT}` }} />
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={kart} style={kartStili}>
        <h2 className="font-extrabold" style={{ color: TEXT }}>Sınıf Kuralları</h2>
        <div className="mt-3 flex flex-col gap-3 text-sm" style={{ color: TEXT }}>
          <label className="flex flex-wrap items-center gap-2">
            Sıra arkadaşı cinsiyeti:
            <select value={a.cinsiyetKurali} onChange={(e) => setA((x) => ({ ...x, cinsiyetKurali: e.target.value as CinsiyetKurali }))} className="rounded-xl px-3 py-1.5 text-sm" style={alanStili}>
              <option value="farketmez">Fark etmez</option>
              <option value="karisik">Kız-erkek karışık otursun</option>
              <option value="ayni">Aynı cinsiyet yan yana otursun</option>
            </select>
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={a.basariDengesi} disabled={basariVerisi < 4}
              onChange={(e) => setA((x) => ({ ...x, basariDengesi: e.target.checked }))} className="mt-1" />
            <span>
              Başarı dengesi: güçlü ve desteğe ihtiyacı olan öğrenci yan yana gelsin.
              <span className="block text-xs" style={{ color: TEXT_MUTED }}>
                Son TYT denemelerinin net ortalamasına göre. {basariVerisi < 4 ? "Bu sınıfta yeterli deneme verisi yok." : `${basariVerisi} öğrencinin verisi var; verisi olmayanlar dengeye katılmaz.`}
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className={kart} style={kartStili}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-extrabold" style={{ color: TEXT }}>Öğrenci Kriterleri</h2>
          {eksik.length > 0 && (
            <button type="button" onClick={eksikleriOrtaYap} className="sfec-btn rounded-xl px-3 py-1.5 text-xs font-bold" style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER}` }}>
              Boyu girilmeyen {eksik.length} öğrenciyi “Orta” yap
            </button>
          )}
        </div>
        <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>
          Boy zorunludur: kısa öğrenciler ilk iki sırada, uzunlar son üç sırada oturur. “Sağlık” görme, işitme ya da dikkat nedeniyle önde oturması gerekenler içindir ve kısa boydan önce gelir.
          “Tekli / İkili”: tekli öğrenciye kurallar tek tek işler; ikili eşlenen iki öğrenci kurada birlikte gezer ve her planda yan yana oturur
          (eşlerden biri sağlık nedeniyle öndeyse ikisi önde; değilse biri uzunsa ikisi son üç sırada, kısa-uzun eşleşmesi de uzuna göre; biri kısaysa ikisi önde).{ikiliSayisi > 0 ? ` Şu an ${ikiliSayisi} ikili var.` : ""}{" "}
          Bu bilgileri yalnız siz görürsünüz; öğrenci yalnız kendi yerini öğrenir.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm" style={{ color: TEXT }}>
            <thead>
              <tr className="text-left text-xs" style={{ color: TEXT_MUTED }}>
                <th className="py-1 pr-2">No</th><th className="py-1 pr-2">Ad Soyad</th><th className="py-1 pr-2">Boy</th>
                <th className="py-1 pr-2">Tekli / İkili</th><th className="py-1 pr-2">Sağlık (önde)</th><th className="py-1 pr-2">Cinsiyet</th><th className="py-1">Sabit yer</th>
              </tr>
            </thead>
            <tbody>
              {ogrenciler.map((o) => {
                const k = a.kriterler[o.id] ?? {};
                const es = k.es && a.kriterler[k.es]?.es === o.id ? k.es : "";
                return (
                  <tr key={o.id} style={{ borderTop: `1px solid ${BORDER}` }}>
                    <td className="py-1.5 pr-2 text-xs" style={{ color: TEXT_MUTED }}>{o.okulNo}</td>
                    <td className="py-1.5 pr-2 font-semibold">{o.ad}</td>
                    <td className="py-1.5 pr-2">
                      <div className="flex gap-1 rounded-lg p-0.5" style={{ border: `1px solid ${k.boy ? BORDER : BLUSH}`, width: "max-content" }}>
                        {(["kisa", "orta", "uzun"] as Boy[]).map((b) => (
                          <button key={b} type="button" onClick={() => kriter(o.id, { boy: b })} className="rounded-md px-2 py-0.5 text-xs font-bold"
                            style={{ background: k.boy === b ? MINT : "transparent", color: k.boy === b ? MINT_ON : TEXT }}>{BOY_ETIKETI[b]}</button>
                        ))}
                      </div>
                    </td>
                    <td className="py-1.5 pr-2">
                      <select value={es} onChange={(e) => ikiliYap(o.id, e.target.value || null)} aria-label={`${o.ad} tekli ya da ikili`}
                        className="max-w-[190px] rounded-lg px-2 py-1 text-xs" style={{ ...alanStili, ...(es ? { border: `1px solid ${SKY}`, color: SKY } : {}) }}>
                        <option value="">Tekli</option>
                        {ogrenciler.filter((x) => x.id !== o.id && !ayriMi(o.id, x.id)).map((x) => {
                          const xEs = a.kriterler[x.id]?.es;
                          const bosta = !xEs || a.kriterler[xEs]?.es !== x.id || xEs === o.id;
                          return <option key={x.id} value={x.id}>İkili: {x.okulNo ? `${x.okulNo} · ` : ""}{x.ad}{bosta ? "" : " (eşini bırakır)"}</option>;
                        })}
                      </select>
                    </td>
                    <td className="py-1.5 pr-2">
                      <input type="checkbox" checked={k.on === true} onChange={(e) => kriter(o.id, { on: e.target.checked })} aria-label={`${o.ad} sağlık nedeniyle önde`} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <select value={k.cinsiyet ?? ""} onChange={(e) => kriter(o.id, { cinsiyet: (e.target.value || null) as OgrenciKriteri["cinsiyet"] })}
                        className="rounded-lg px-2 py-1 text-xs" style={alanStili}>
                        <option value="">{o.cinsiyet ? `Hesaptan: ${o.cinsiyet === "kiz" ? "Kız" : "Erkek"}` : "Belirtilmedi"}</option>
                        <option value="kiz">Kız</option>
                        <option value="erkek">Erkek</option>
                      </select>
                    </td>
                    <td className="py-1.5 text-xs">
                      {k.sabit ? (
                        <span className="inline-flex items-center gap-1">
                          <Pin size={11} color={LILAC} /> {Number(k.sabit.split("-")[0]) + 1}. sıra, {Number(k.sabit.split("-")[1]) + 1}. dizi
                          <button type="button" onClick={() => kriter(o.id, { sabit: null })} className="underline" style={{ color: BLUSH }}>kaldır</button>
                        </span>
                      ) : <span style={{ color: TEXT_MUTED }}>Plan ekranında öğrenciye tıklayıp sabitleyin</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={kart} style={kartStili}>
        <h2 className="font-extrabold" style={{ color: TEXT }}>Yan Yana Oturmasın</h2>
        <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>Bu öğrenciler aynı sıraya ve bitişik (yan dizi, hemen ön/arka) yerlere konmaz. İkili eşlenen iki öğrenci buraya eklenemez.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[ciftA, ciftB].map((deger, i) => (
            <select key={i} value={deger} onChange={(e) => (i === 0 ? setCiftA : setCiftB)(e.target.value)} className="rounded-xl px-3 py-2 text-sm" style={alanStili}>
              <option value="">Öğrenci seçin</option>
              {ogrenciler.map((o) => <option key={o.id} value={o.id}>{o.okulNo ? `${o.okulNo} · ` : ""}{o.ad}</option>)}
            </select>
          ))}
          <button type="button" onClick={ciftEkle} disabled={!ciftA || !ciftB || ciftA === ciftB || a.kriterler[ciftA]?.es === ciftB}
            className="sfec-btn rounded-xl px-3 py-2 text-sm font-bold disabled:opacity-50" style={{ background: SKY, color: "#fff" }}>Ekle</button>
        </div>
        {a.ayrilar.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {a.ayrilar.map(([x, y]) => (
              <li key={`${x}|${y}`} className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold" style={{ background: BG0, color: TEXT, border: `1px solid ${BORDER}` }}>
                {ad.get(x)?.ad} ↔ {ad.get(y)?.ad}
                <button type="button" onClick={() => setA((s) => ({ ...s, ayrilar: s.ayrilar.filter(([p, q]) => !(p === x && q === y)) }))}
                  style={{ color: BLUSH }} aria-label="Çifti kaldır">✕</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-3xl p-4 lg:bottom-4" style={{ background: BG1, border: `1px solid ${BORDER_STRONG}` }}>
        {uyarilar.length > 0 ? (
          <ul className="flex-1 text-xs" style={{ color: BUTTER }}>{uyarilar.map((u) => <li key={u}>{u}</li>)}</ul>
        ) : (
          <span className="flex-1 text-xs" style={{ color: eksik.length ? BLUSH : TEXT_MUTED }}>
            {eksik.length ? `${eksik.length} öğrencinin boyu belirlenmedi; kura çekilemez.` : "Kriterler tamam. Kaydedip Plan sekmesinde kura çekebilirsiniz."}
          </span>
        )}
        <button type="button" disabled={pending} onClick={() => kaydet(a, kapi)}
          className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold" style={{ background: MINT, color: MINT_ON }}>
          <Save size={15} /> Kaydet
        </button>
      </section>
    </div>
  );
}
