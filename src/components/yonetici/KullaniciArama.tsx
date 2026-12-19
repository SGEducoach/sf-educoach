"use client";

import { useState, useEffect, useLayoutEffect, useMemo, useTransition } from "react";
import { bellekBagla, bellekOku, guncelMi, listeDegisti, listeTemizle, SURE, type Liste } from "@/lib/yonetici-liste-bellegi";
import { dizinle, sayfala, type Filtre, type Ozet } from "@/lib/yonetici-arama";
import Link from "next/link";
import { Search, Users, KeyRound, EyeOff, Eye, Copy, Check, ArrowRightLeft, Trash2, Settings, Building2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MailWarning } from "lucide-react";
import { BG0, BG1, BG1_ALT, BORDER, BORDER_STRONG, MINT, MINT_BG, MINT_ON, TEXT, TEXT_MUTED, BLUSH, LILAC, LILAC_TEXT } from "@/lib/theme";
import { kurumDizini, yonetimDetayi, sifreSifirla, sifreBelirle, kullaniciEpostaKaydet, hesapAktiflikDegistir, hesapSil, okulSiniflari, ogrenciSinifTasi, ogretmenBransDegistir, yonetimOkullariGetir, type KullaniciSonuc, type YonetimOkulu } from "@/app/yonetici/actions";
import { kurumBransListesi } from "@/lib/types";
import type { KurumTuru, UserRole } from "@/lib/types";
import { KullaniciDetayYonetimi } from "@/components/yonetici/KullaniciDetayYonetimi";
import { teslimEdilebilirEpostaMi } from "@/lib/validators";

const ROL_SEKME: { id: UserRole | "hepsi"; ad: string }[] = [
  { id: "hepsi", ad: "Tümü" },
  { id: "ogrenci", ad: "Öğrenci" },
  { id: "ogretmen", ad: "Öğretmen" },
  { id: "veli", ad: "Veli" },
  { id: "mudur", ad: "Müdür" },
  // Mezun (migration 0188): öğrenci kaydını koruyan ayrı tür.
  { id: "mezun", ad: "Mezun" },
];

const ROL_ETIKET: Record<UserRole, string> = {
  ogrenci: "Öğrenci", ogretmen: "Öğretmen", veli: "Veli", mudur: "Müdür", admin: "Admin", mezun: "Mezun",
};

const SAYFA_BOYUTLARI = [20, 50, 100] as const;
const VARSAYILAN_SAYFA_BOYUTU = 20;

// 2026-08-26 kullanıcı isteği: "admin sayfasında filtreleri kurumdan
// başlat" — artık ilk ve zorunlu adım kurum (okul/dershane) seçimi.
// Ondan sonra rol (mevcut büyük kart davranışı), öğrenci seçilirse de
// sınıf filtresi geliyor.
export function KullaniciArama({ oturum }: { oturum: string }) {
  const [bellek] = useState(() => bellekOku(oturum));
  const [kayitli] = useState(() => bellek.gorunum);
  const [donus] = useState(() => bellek.donus);
  const [okullar, setOkullar] = useState<YonetimOkulu[]>(() => bellek.okullar);
  const [schoolId, setSchoolId] = useState<string | null>(kayitli?.schoolId ?? null);
  const [sinifId, setSinifId] = useState(kayitli?.sinifId ?? "");
  const [sorgu, setSorgu] = useState(kayitli?.sorgu ?? "");
  // Kullanıcı geri bildirimi (2026-08-25): "Tümü seçili geliyor ama hiçbir
  // şey listelemiyor" — kök neden ayrıydı (mount'ta hiç arama tetiklenmiyordu,
  // aşağıya bkz.) ama kullanıcı ayrıca hiçbir kategorinin baştan seçili
  // GELMEMESİNİ istedi: ilk girişte kategoriler büyük kartlar halinde
  // listelensin, seçim yapılınca mevcut küçük sekme haline dönsün.
  const [rol, setRol] = useState<UserRole | "hepsi" | null>(kayitli?.rol ?? null);
  const [veri, setVeri] = useState<Liste | null>(() =>
    bellek.liste?.kurum === kayitli?.schoolId ? bellek.liste?.veri ?? null : null);
  const [surum, setSurum] = useState(0);
  const [sonIstek, setSonIstek] = useState(() => bellek.liste
    ? JSON.stringify([bellek.liste.kurum, bellek.liste.parametre]) : "");
  const yenile = listeDegisti;
  const [hata, setHata] = useState<string | null>(null);
  const [sayfaBoyutu, setSayfaBoyutu] = useState<number>(kayitli?.sayfaBoyutu ?? VARSAYILAN_SAYFA_BOYUTU);
  const [sayfa, setSayfa] = useState(kayitli?.sayfa ?? 1);
  const [brans, setBrans] = useState(kayitli?.brans ?? "");
  const [kapali, setKapali] = useState(false);

  useLayoutEffect(() => bellekBagla(bellek, () => {
    if (bellekOku(oturum) !== bellek) {
      setKapali(true);
      setVeri(null);
      setOkullar([]);
    } else setSurum(s => s + 1);
  }), [bellek, oturum]);

  useLayoutEffect(() => {
    if (kapali) return;
    bellek.gorunum = { schoolId, rol, sinifId, sorgu, sayfaBoyutu, sayfa, brans };
  }, [bellek, kapali, schoolId, rol, sinifId, sorgu, sayfaBoyutu, sayfa, brans]);

  useLayoutEffect(() => {
    const konum = bellek.donus;
    if (!konum) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: konum.y, behavior: "instant" });
      bellek.donus = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [bellek]);

  useEffect(() => {
    if (kapali) return;
    let gecerli = true;
    let zaman: number;
    async function yukle() {
      const kalan = bellek.okulZamani + SURE - Date.now();
      if (kalan > 0) {
        zaman = window.setTimeout(yukle, kalan);
        return;
      }
      try {
        const r = await yonetimOkullariGetir();
        if (!gecerli || bellekOku(oturum) !== bellek) return;
        if (r.error) throw new Error();
        bellek.okullar = r.okullar;
        bellek.okulZamani = Date.now();
        setOkullar(r.okullar);
        if (schoolId && !r.okullar.some(o => o.id === schoolId)) {
          listeTemizle(bellek);
          setVeri(null);
          setSchoolId(null);
          setRol(null);
          setSinifId(""); setSorgu(""); setBrans(""); setSayfa(1);
        }
      } catch {
        if (gecerli) setHata("Kurumlar yüklenemedi. Lütfen tekrar deneyin.");
      }
      if (gecerli) zaman = window.setTimeout(yukle, SURE);
    }
    void yukle();
    return () => { gecerli = false; window.clearTimeout(zaman); };
  }, [bellek, oturum, kapali, schoolId, surum]);

  const seciliOkul = okullar.find((o) => o.id === schoolId) ?? null;

  // Sınıf süzgeci "seviye:11" (düzey) ya da şube kimliği taşır.
  const seviyeler = [...new Set((seciliOkul?.siniflar ?? []).map((s) => s.ad.split("-")[0]))];
  const filtre: Filtre = {
    sorgu, rol: rol ?? "hepsi", brans, sayfa, boyut: sayfaBoyutu,
    siniflar: !sinifId ? null : sinifId.startsWith("seviye:")
      ? (seciliOkul?.siniflar ?? []).filter(s => s.ad.split("-")[0] === sinifId.slice(7)).map(s => s.id)
      : [sinifId],
  };
  // Yerel modda sorgu, rol, sınıf ve sayfa değişiklikleri isteği tetiklemez.
  const uzak = veri?.tur === "buyuk" || veri?.tur === "sayfa";
  const parametre = uzak ? JSON.stringify(filtre) : "";
  const kurum = rol && seciliOkul ? seciliOkul.id : null;
  const istek = JSON.stringify([kurum, parametre]);
  useEffect(() => {
    if (!kurum || kapali) return;
    const okul = kurum;
    const baslangic = bellek.surum;
    let gecerli = true;
    let zaman: number;
    const aktif = () => gecerli && baslangic === bellek.surum && bellekOku(oturum) === bellek;
    async function yukle() {
      if (!aktif()) return;
      if (guncelMi(bellek, okul, parametre, Date.now())) {
        zaman = window.setTimeout(yukle, Math.max(1, bellek.liste!.zaman + SURE - Date.now()));
        return;
      }
      try {
        const yanit = await kurumDizini(okul, parametre ? JSON.parse(parametre) : undefined);
        if (!aktif()) return;
        if (yanit.tur !== "buyuk") {
          bellek.liste = { kurum: okul, parametre, veri: yanit, zaman: Date.now() };
        }
        setVeri(yanit);
        setHata(null);
      } catch {
        if (aktif()) setHata("Kullanıcı listesi yüklenemedi.");
      } finally {
        if (aktif()) {
          setSonIstek(istek);
          zaman = window.setTimeout(yukle, SURE);
        }
      }
    }
    zaman = window.setTimeout(yukle, parametre ? 300 : 0);
    return () => { gecerli = false; window.clearTimeout(zaman); };
  }, [bellek, oturum, kapali, kurum, parametre, istek, surum]);

  const dizin = useMemo(() => dizinle(veri?.tur === "yerel" ? veri.liste : []), [veri]);
  const bransSecenekleri = veri && veri.tur !== "buyuk" ? veri.branslar : [];
  const { toplam, sayfaSayisi, aktifSayfa, ilkSira, sayfadakiler } =
    veri?.tur === "sayfa" ? veri.sonuc : sayfala(dizin, filtre);
  const bekliyor = sonIstek !== istek || veri?.tur === "buyuk";

  function kurumDegistir() {
    listeTemizle(bellek);
    setSchoolId(null);
    setRol(null);
    setSinifId("");
    setSorgu("");
    setVeri(null);
    setHata(null);
    setSonIstek("");
    setBrans("");
    setSayfa(1);
  }

  if (kapali) return null;
  return (
    <div className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-4">
        <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(199,182,255,0.15)" }}>
          <Users size={13} color={LILAC} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Kullanıcı Ara / Çıkar / Yönet</span>
      </div>

      {schoolId === null ? (
        <>
          <div className="flex items-center gap-1.5 mb-3">
            <Building2 size={13} color={TEXT_MUTED} />
            <span style={{ color: TEXT_MUTED }} className="text-xs font-semibold">Önce bir kurum seçin</span>
          </div>
          {okullar.length === 0 ? (
            <p style={{ color: hata ? BLUSH : TEXT_MUTED }} className="text-sm py-3 text-center">{hata ?? "Yükleniyor..."}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {okullar.map((o) => (
                <button key={o.id} type="button"
                  onClick={() => setSchoolId(o.id)}
                  className="sfec-btn rounded-2xl py-4 px-3 text-sm font-bold"
                  style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
                  {o.ad}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-4">
            <button type="button" onClick={kurumDegistir}
              className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full"
              style={{ background: "rgba(255,255,255,0.06)", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
              <ChevronLeft size={12} /> Kurum değiştir
            </button>
            <span style={{ color: TEXT }} className="text-xs font-bold flex items-center gap-1"><Building2 size={12} color={TEXT_MUTED} /> {seciliOkul?.ad}</span>
          </div>

          {rol === null ? (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
              {ROL_SEKME.map((r) => (
                <button key={r.id} type="button"
                  onClick={() => { setRol(r.id); setSayfa(1); }}
                  className="sfec-btn rounded-2xl py-4 text-sm font-bold"
                  style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
                  {r.ad}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <div className="relative flex-1 min-w-[180px]">
                  <Search size={14} color={TEXT_MUTED} className="absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={sorgu}
                    onChange={(e) => { setSorgu(e.target.value); setSayfa(1); }}
                    placeholder="Ad, e-posta veya kullanıcı koduyla ara..."
                    className="text-sm pl-9 pr-3 py-2 rounded-xl outline-none w-full"
                    style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}
                  />
                </div>
                {(rol === "ogrenci" || rol === "veli" || rol === "ogretmen") && (
                  <select value={sinifId} onChange={(e) => { setSinifId(e.target.value); setSayfa(1); }}
                    aria-label={rol === "ogretmen" ? "Girdiği sınıf düzeyi" : "Sınıf"}
                    className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                    <option value="">{rol === "ogretmen" ? "Tüm düzeyler" : "Tüm sınıflar"}</option>
                    <optgroup label={rol === "ogretmen" ? "Girdiği sınıf düzeyi" : "Sınıf düzeyi"}>
                      {seviyeler.map((s) => <option key={s} value={`seviye:${s}`}>{/^\d+$/.test(s) ? `${s}. sınıf` : s}</option>)}
                    </optgroup>
                    {rol !== "ogretmen" && (
                      <optgroup label="Şube">
                        {seciliOkul?.siniflar.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
                      </optgroup>
                    )}
                  </select>
                )}
                {rol === "ogretmen" && bransSecenekleri.length > 0 && (
                  <select value={brans} onChange={(e) => { setBrans(e.target.value); setSayfa(1); }} aria-label="Branş"
                    className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                    <option value="">Tüm branşlar</option>
                    {bransSecenekleri.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                )}
              </div>

              <div className="flex gap-1 flex-wrap mb-4">
                {ROL_SEKME.map((r) => {
                  const aktif = rol === r.id;
                  return (
                    <button key={r.id} type="button"
                      onClick={() => { setRol(r.id); setSinifId(""); setBrans(""); setSayfa(1); }}
                      className="sfec-btn text-[11px] font-bold px-3 py-1.5 rounded-full"
                      style={{ background: aktif ? MINT : "rgba(255,255,255,0.06)", color: aktif ? MINT_ON : TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                      {r.ad}
                    </button>
                  );
                })}
              </div>

              {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold mb-2">{hata} <button type="button" onClick={yenile}>Tekrar dene</button></div>}
              {bekliyor && !hata && <p role="status" style={{ color: TEXT_MUTED }} className="text-xs py-1">Liste güncelleniyor…</p>}
              {!bekliyor && !hata && toplam === 0 ? (
                <p style={{ color: TEXT_MUTED }} className="text-sm py-3 text-center">Sonuç bulunamadı.</p>
              ) : toplam > 0 && seciliOkul ? (
                <>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span style={{ color: TEXT_MUTED }} className="text-[11px] font-semibold">
                      {toplam} kullanıcı · {ilkSira + 1}-{ilkSira + sayfadakiler.length} arası gösteriliyor
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Sayfa başına</span>
                      {SAYFA_BOYUTLARI.map((n) => {
                        const aktif = sayfaBoyutu === n;
                        return (
                          <button key={n} type="button" onClick={() => { setSayfaBoyutu(n); setSayfa(1); }}
                            aria-pressed={aktif}
                            className="sfec-btn text-[11px] font-bold px-2.5 py-1.5 rounded-full"
                            style={{ background: aktif ? MINT : "rgba(255,255,255,0.06)", color: aktif ? MINT_ON : TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sfec-liste">
                    {sayfadakiler.map(k => <KullaniciSatiri key={JSON.stringify([k.id, k.role, k.aktif, k.email])}
                      ozet={k} okul={seciliOkul} yenile={yenile} baslangictaAcik={donus?.id === k.id}
                      profileGit={() => { bellek.donus = { id: k.id, y: window.scrollY }; }} />)}
                  </div>

                  {sayfaSayisi > 1 && (
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button type="button" disabled={aktifSayfa <= 1} onClick={() => setSayfa(aktifSayfa - 1)}
                        className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-full disabled:opacity-40"
                        style={{ background: "rgba(255,255,255,0.06)", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                        <ChevronLeft size={12} /> Önceki
                      </button>
                      <span style={{ color: TEXT }} className="text-[11px] font-bold tabular-nums">Sayfa {aktifSayfa} / {sayfaSayisi}</span>
                      <button type="button" disabled={aktifSayfa >= sayfaSayisi} onClick={() => setSayfa(aktifSayfa + 1)}
                        className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-3 py-1.5 rounded-full disabled:opacity-40"
                        style={{ background: "rgba(255,255,255,0.06)", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                        Sonraki <ChevronRight size={12} />
                      </button>
                    </div>
                  )}
                </>
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}

function YonetimDetayPaneli({ id, schoolId, yenile }: { id: string; schoolId: string; yenile: () => void }) {
  const [detay, setDetay] = useState<KullaniciSonuc | null | undefined>();
  useEffect(() => {
    let gecerli = true;
    yonetimDetayi(schoolId, id).then(d => { if (gecerli) setDetay(d); })
      .catch(() => { if (gecerli) setDetay(null); });
    return () => { gecerli = false; };
  }, [id, schoolId]);
  if (!detay) return <p className="text-xs">{detay === null ? "Ayrıntılar yüklenemedi." : "Ayrıntılar yükleniyor…"}</p>;
  return <KullaniciDetayYonetimi kullanici={detay} onSaved={yenile} />;
}

function KullaniciSatiri({ ozet, okul, yenile, baslangictaAcik, profileGit }: {
  ozet: Ozet; okul: YonetimOkulu; yenile: () => void; baslangictaAcik: boolean; profileGit: () => void;
}) {
  const sinifId = ozet.role === "ogrenci" || ozet.role === "mezun" ? ozet.siniflar[0] ?? null : null;
  const kullanici = { ...ozet, sinifId, sinifAdi: okul.siniflar.find(s => s.id === sinifId)?.ad,
    okulId: okul.id, okulAdi: okul.ad, kurumTuru: okul.kurumTuru };
  const [silindi, setSilindi] = useState(false);
  const [aktif, setAktif] = useState(kullanici.aktif);
  const [yeniSifre, setYeniSifre] = useState<string | null>(null);
  const [kopyalandi, setKopyalandi] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [sifrePending, startSifreTransition] = useTransition();
  const [aktiflikPending, startAktiflikTransition] = useTransition();
  const [silmePending, startSilmeTransition] = useTransition();
  const [duzenleAcik, setDuzenleAcik] = useState(false);
  const [detayAcik, setDetayAcik] = useState(false);
  const [elleSifreAcik, setElleSifreAcik] = useState(false);
  const [elleSifre, setElleSifre] = useState("");
  const [elleSifrePending, startElleSifreTransition] = useTransition();
  const [epostaKayitli, setEpostaKayitli] = useState(teslimEdilebilirEpostaMi(kullanici.email));
  const [eposta, setEposta] = useState(teslimEdilebilirEpostaMi(kullanici.email) ? kullanici.email ?? "" : "");
  const [epostaPending, startEpostaTransition] = useTransition();
  const [satirAcik, setSatirAcik] = useState(baslangictaAcik);
  const sadeSatirMi = true;

  function epostaKaydet() {
    setHata(null);
    startEpostaTransition(async () => {
      const res = await kullaniciEpostaKaydet(kullanici.id, eposta);
      if (res.error) return setHata(res.error);
      setEpostaKayitli(true);
      yenile();
    });
  }

  function sifreSifirlaTikla() {
    if (!window.confirm(`${kullanici.ad} için yeni bir şifre oluşturulsun mu? Eski şifre geçersiz olacak.`)) return;
    setHata(null);
    startSifreTransition(async () => {
      const res = await sifreSifirla(kullanici.id);
      if (res.error) return setHata(res.error);
      setYeniSifre(res.sifre);
    });
  }

  function elleSifreKaydet() {
    setHata(null);
    startElleSifreTransition(async () => {
      const res = await sifreBelirle(kullanici.id, elleSifre);
      if (res.error) return setHata(res.error);
      setElleSifre("");
      setElleSifreAcik(false);
    });
  }

  function aktiflikTikla() {
    const hedefAktif = !aktif;
    if (!hedefAktif && !window.confirm(`${kullanici.ad} pasifleştirilsin mi? Giriş yapamayacak.`)) return;
    setHata(null);
    startAktiflikTransition(async () => {
      const res = await hesapAktiflikDegistir(kullanici.id, hedefAktif);
      if (res.error) return setHata(res.error);
      setAktif(hedefAktif);
      yenile();
    });
  }

  function sifreKopyala() {
    if (!yeniSifre) return;
    navigator.clipboard?.writeText(yeniSifre).then(() => {
      setKopyalandi(true);
      setTimeout(() => setKopyalandi(false), 2000);
    });
  }

  function silTikla() {
    if (!window.confirm(`${kullanici.ad} kalıcı olarak silinsin mi? Hesap ve bağlı veriler geri alınamaz.`)) return;
    setHata(null);
    startSilmeTransition(async () => {
      const res = await hesapSil(kullanici.id);
      if (res.error) return setHata(res.error);
      setSilindi(true);
      yenile();
    });
  }

  if (silindi) return null;

  return (
    <div className={sadeSatirMi ? "sfec-liste-satiri flex flex-col px-2 py-1" : "rounded-xl px-3.5 py-2.5 flex flex-col gap-2"}
      style={sadeSatirMi ? { opacity: aktif ? 1 : 0.6 } : { background: BG1_ALT, border: `2px solid ${BORDER_STRONG}`, opacity: aktif ? 1 : 0.6 }}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        {sadeSatirMi ? (
          <button type="button" onClick={() => setSatirAcik((v) => !v)} aria-expanded={satirAcik}
            className="group flex min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left">
            <span className="min-w-0 truncate text-sm font-semibold transition-colors group-hover:font-bold" style={{ color: TEXT }}>
              {kullanici.ad}<span style={{ color: LILAC_TEXT }} className="ml-1 text-[10px] font-bold">{ROL_ETIKET[kullanici.role]}</span><span style={{ color: TEXT_MUTED }} className="ml-1 text-[10px] font-semibold">{kullanici.kullaniciKodu}</span>{!aktif && <span style={{ color: BLUSH }} className="ml-1 text-[10px] font-bold">Pasif</span>}
            </span>
            <span className="flex shrink-0 items-center gap-2 text-xs" style={{ color: TEXT_MUTED }}>
              {kullanici.okulNo && `#${kullanici.okulNo}`}{satirAcik ? <ChevronUp size={15} color={MINT} /> : <ChevronDown size={15} />}
            </span>
          </button>
        ) : <Link onNavigate={profileGit} href={`/yonetici/kullanici/${kullanici.id}`} className="min-w-0 flex-1 cursor-pointer group" title={`${kullanici.ad} kullanıcısının sayfasını görüntüle`}>
          <div style={{ color: TEXT }} className="text-sm font-semibold underline-offset-2 group-hover:underline transition-colors">
            {kullanici.ad} <span style={{ color: LILAC_TEXT }} className="text-[10px] font-bold ml-1">{ROL_ETIKET[kullanici.role]}</span>
            {!aktif && <span style={{ color: BLUSH }} className="text-[10px] font-bold ml-1">Pasif</span>}
          </div>
          <div style={{ color: TEXT_MUTED }} className="text-xs mt-0.5">
            {[kullanici.kullaniciKodu, kullanici.email, kullanici.okulAdi, kullanici.sinifAdi, kullanici.okulNo && `#${kullanici.okulNo}`, kullanici.brans].filter(Boolean).join(" · ")}
          </div>
        </Link>}
        {(!sadeSatirMi || satirAcik) && <div className="flex items-center gap-1.5 flex-wrap">
          {sadeSatirMi && <Link onNavigate={profileGit} href={`/yonetici/kullanici/${kullanici.id}`} className="sfec-btn rounded-full px-2.5 py-1.5 text-[11px] font-bold"
            style={{ background: MINT_BG, color: TEXT }}>Kullanıcı bilgileri</Link>}
          <button type="button" onClick={sifreSifirlaTikla} disabled={sifrePending || !epostaKayitli} title={epostaKayitli ? "Rastgele yeni şifre oluştur" : "Önce e-posta kaydedin"}
            className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full disabled:opacity-60"
            style={{ background: "rgba(255,255,255,0.06)", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
            <KeyRound size={11} /> Rastgele şifre
          </button>
          <button type="button" onClick={() => setElleSifreAcik((v) => !v)} disabled={!epostaKayitli} title={epostaKayitli ? "Şifreyi elle belirle" : "Önce e-posta kaydedin"}
            className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full"
            style={{ background: elleSifreAcik ? MINT : "rgba(255,255,255,0.06)", color: elleSifreAcik ? MINT_ON : TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
            <KeyRound size={11} /> Şifre belirle
          </button>
          <button type="button" onClick={aktiflikTikla} disabled={aktiflikPending} title={aktif ? "Pasifleştir" : "Aktifleştir"}
            className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full disabled:opacity-60"
            style={{ background: "rgba(255,255,255,0.06)", color: aktif ? BLUSH : MINT, border: `2px solid ${BORDER_STRONG}` }}>
            {aktif ? <><EyeOff size={11} /> Pasifleştir</> : <><Eye size={11} /> Aktifleştir</>}
          </button>
          {(kullanici.role === "ogrenci" || kullanici.role === "ogretmen" || kullanici.role === "mudur") && (
            <button type="button" onClick={() => setDuzenleAcik((v) => !v)} title={kullanici.role === "ogrenci" ? "Sınıf taşı" : "Branş değiştir"}
              className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full"
              style={{ background: duzenleAcik ? MINT : "rgba(255,255,255,0.06)", color: duzenleAcik ? MINT_ON : TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
              <ArrowRightLeft size={11} /> {kullanici.role === "ogrenci" ? "Sınıf taşı" : "Branş"}
            </button>
          )}
          <button type="button" onClick={silTikla} disabled={silmePending} title="Kullanıcıyı kalıcı sil"
            className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full disabled:opacity-60"
            style={{ background: "rgba(225,29,72,0.08)", color: BLUSH, border: `1px solid ${BLUSH}` }}>
            <Trash2 size={11} /> {silmePending ? "Siliniyor..." : "Sil"}
          </button>
          <button type="button" onClick={() => setDetayAcik((v) => !v)} title="Detaylı kullanıcı yönetimi"
            className="sfec-btn flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full"
            style={{ background: detayAcik ? MINT : "rgba(13,148,136,0.08)", color: detayAcik ? MINT_ON : TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
            <Settings size={11} /> Yönet
          </button>
        </div>}
      </div>

      {sadeSatirMi && satirAcik && <div className="px-1 text-xs" style={{ color: TEXT_MUTED }}>
        {[kullanici.email, kullanici.okulAdi, kullanici.sinifAdi].filter(Boolean).join(" · ")}
      </div>}

      {(!sadeSatirMi || satirAcik) && !epostaKayitli && (
        <div className="flex flex-col gap-2 rounded-xl p-3 sm:flex-row sm:items-end" style={{ background: "rgba(225,29,72,0.08)", border: `1px solid ${BLUSH}` }}>
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <MailWarning size={15} className="mt-0.5 shrink-0" color={BLUSH} />
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-[11px] font-semibold" style={{ color: BLUSH }}>Şifre işlemi için önce kullanıcının e-posta adresini kaydedin.</span>
              <input type="email" value={eposta} onChange={(e) => setEposta(e.target.value)} placeholder="kullanici@ornek.com"
                className="rounded-lg px-2.5 py-2 text-xs outline-none" style={{ background: BG0, color: TEXT, border: `2px solid ${BORDER_STRONG}` }} />
            </label>
          </div>
          <button type="button" onClick={epostaKaydet} disabled={epostaPending || !eposta.trim()}
            className="sfec-btn rounded-lg px-3 py-2 text-[11px] font-bold disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
            {epostaPending ? "Kaydediliyor..." : "E-postayı kaydet"}
          </button>
        </div>
      )}

      {(!sadeSatirMi || satirAcik) && hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}

      {(!sadeSatirMi || satirAcik) && duzenleAcik && kullanici.role === "ogrenci" && (
        <OgrenciSinifTasiFormu studentId={kullanici.id} okulId={kullanici.okulId} suankiSinifId={kullanici.sinifId} onDone={() => { setDuzenleAcik(false); yenile(); }} />
      )}
      {duzenleAcik && (kullanici.role === "ogretmen" || kullanici.role === "mudur") && (
        <OgretmenBransFormu teacherId={kullanici.id} suankiBrans={kullanici.brans} kurumTuru={kullanici.kurumTuru} onDone={() => { setDuzenleAcik(false); yenile(); }} />
      )}

      {(!sadeSatirMi || satirAcik) && elleSifreAcik && (
        <div className="rounded-xl p-2.5 flex items-center gap-2 flex-wrap" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
          <input type="text" value={elleSifre} onChange={(e) => setElleSifre(e.target.value)} placeholder="Yeni şifre (en az 8, harf+rakam+özel işaret)"
            className="min-w-0 flex-1 rounded-lg px-2.5 py-2 text-xs outline-none" style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }} />
          <button type="button" disabled={elleSifrePending || !elleSifre} onClick={elleSifreKaydet}
            className="sfec-btn shrink-0 rounded-lg px-3 py-2 text-[11px] font-bold disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
            {elleSifrePending ? "Kaydediliyor..." : "Kaydet"}
          </button>
        </div>
      )}
      {(!sadeSatirMi || satirAcik) && yeniSifre && (
        <div className="rounded-xl p-2.5 flex items-center justify-between gap-2 flex-wrap" style={{ background: MINT_BG, border: `1px solid ${MINT}` }}>
          <div className="text-xs" style={{ color: TEXT }}>
            Yeni şifre: <strong>{yeniSifre}</strong>
            <div style={{ color: TEXT_MUTED }} className="mt-0.5">Bu şifreyi ilgili kişiye iletin, tekrar gösterilmeyecek.</div>
          </div>
          <button type="button" onClick={sifreKopyala}
            className="sfec-btn shrink-0 flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full"
            style={{ background: MINT, color: MINT_ON }}>
            {kopyalandi ? <><Check size={12} /> Kopyalandı</> : <><Copy size={12} /> Kopyala</>}
          </button>
        </div>
      )}
      {(!sadeSatirMi || satirAcik) && detayAcik && <YonetimDetayPaneli id={kullanici.id} schoolId={okul.id} yenile={yenile} />}
    </div>
  );
}

function OgrenciSinifTasiFormu({ studentId, okulId, suankiSinifId, onDone }: { studentId: string; okulId: string | null; suankiSinifId: string | null; onDone: () => void }) {
  const [siniflar, setSiniflar] = useState<{ id: string; seviye: string; sube: string }[] | null>(null);
  const [seciliSinifId, setSeciliSinifId] = useState(suankiSinifId ?? "");
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!okulId) return;
    okulSiniflari(okulId).then((res) => {
      if (res.error) return setHata(res.error);
      setSiniflar(res.siniflar);
    });
  }, [okulId]);

  function tasi() {
    if (!seciliSinifId || seciliSinifId === suankiSinifId) return;
    setHata(null);
    startTransition(async () => {
      const res = await ogrenciSinifTasi(studentId, seciliSinifId);
      if (res.error) return setHata(res.error);
      onDone();
    });
  }

  return (
    <div className="rounded-xl p-2.5 flex items-center gap-2 flex-wrap" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
      {siniflar === null ? (
        <span style={{ color: TEXT_MUTED }} className="text-xs">Sınıflar yükleniyor...</span>
      ) : siniflar.length === 0 ? (
        <span style={{ color: TEXT_MUTED }} className="text-xs">Bu okulda kayıtlı sınıf yok.</span>
      ) : (
        <>
          <select value={seciliSinifId} onChange={(e) => setSeciliSinifId(e.target.value)}
            className="text-xs font-bold px-2.5 py-1.5 rounded-full outline-none" style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
            {siniflar.map((s) => <option key={s.id} value={s.id}>{s.seviye}-{s.sube}</option>)}
          </select>
          <button type="button" onClick={tasi} disabled={pending || !seciliSinifId || seciliSinifId === suankiSinifId}
            className="sfec-btn text-[11px] font-bold px-3 py-1.5 rounded-full disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
            {pending ? "Taşınıyor..." : "Taşı"}
          </button>
        </>
      )}
      {hata && <span style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</span>}
    </div>
  );
}

function OgretmenBransFormu({ teacherId, suankiBrans, kurumTuru, onDone }: { teacherId: string; suankiBrans: string | null; kurumTuru: KurumTuru | null; onDone: () => void }) {
  const branslar = kurumBransListesi(kurumTuru);
  const [brans, setBrans] = useState(suankiBrans ?? branslar[0]);
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function kaydet() {
    if (brans === suankiBrans) return;
    setHata(null);
    startTransition(async () => {
      const res = await ogretmenBransDegistir(teacherId, brans);
      if (res.error) return setHata(res.error);
      onDone();
    });
  }

  return (
    <div className="rounded-xl p-2.5 flex items-center gap-2 flex-wrap" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
      <select value={brans} onChange={(e) => setBrans(e.target.value)}
        className="text-xs font-bold px-2.5 py-1.5 rounded-full outline-none" style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
        {branslar.map((b) => <option key={b} value={b}>{b}</option>)}
      </select>
      <button type="button" onClick={kaydet} disabled={pending || brans === suankiBrans}
        className="sfec-btn text-[11px] font-bold px-3 py-1.5 rounded-full disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
        {pending ? "Kaydediliyor..." : "Kaydet"}
      </button>
      {hata && <span style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</span>}
    </div>
  );
}
