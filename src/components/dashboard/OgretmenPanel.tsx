"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { kademeBul, kurumSeviyeleri, panelBransListesi, seviyeEtiketi } from "@/lib/kademe";
import { ogretmenOdevKonulari } from "@/lib/mufredat-konulari";
import { odevKonuGruplari } from "@/lib/odev-konu-secimi";
import { ortaokulDersKarsilastir } from "@/lib/ortaokul-ders-sirasi";
import type { KurumKademesi } from "@/lib/types";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { UserPlus, Check, Users, Eye, Plus, X, BookMarked, BedDouble, ClipboardCheck, ListChecks, ArrowRightLeft, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, CalendarPlus } from "lucide-react";
import { BG0, BG1, BG1_ALT, BORDER, BORDER_STRONG, MINT, MINT_BG, MINT_ON, PEACH, PEACH_BG, SKY, SKY_BG, TEXT, TEXT_MUTED, BLUSH, BLUSH_BG } from "@/lib/theme";
import {
  veliTalepOnayla, veliTalepSil, sinifEkle, ogretmenDuyuruGonder, gonderilenDuyurularGetir,
  ogretmenDersEkle, ogretmenDersSil, ogrenciSinifTasi, ogrenciYurtDurumuGuncelle, soruCozumuOnayla, soruCozumleriniTopluOnayla,
} from "@/app/dashboard/actions";
import { gorevVer, verdigimGoreviSil } from "@/app/dashboard/gorev-actions";
import { DuyuruFormu } from "@/components/dashboard/DuyuruFormu";
import { DuyuruTuruSekmeleri } from "@/components/dashboard/DuyuruTuruSekmeleri";
import { seciliDuyuruAlani, type DuyuruSecenekleri } from "@/lib/duyuru-alanlari";
import { MudurYardimcisiAtamalari } from "@/components/yonetici/MudurYardimcisiAtamalari";
import { SinifKarti } from "@/components/dashboard/SinifKarti";
import { MesajKartiOlusturucu } from "@/components/dashboard/MesajKartiOlusturucu";
import type { MesajKartiGorevi } from "@/lib/mesaj-karti";
import type { SinifKartOzeti } from "@/lib/sinif-kart-ozeti";
import {
  BRANS_LISTESI, GOREV_DURUMU_ETIKET, GOREV_TURU_ETIKET, sinifSiraKarsilastir,
  type GorevDurumu, type GorevTuru, type SinifSeviyesi, type VeliLinkRequest,
} from "@/lib/types";
import { bugununTarihiTR } from "@/lib/tarih";
import type { DashboardBolumu } from "@/lib/dashboard-navigation";
import { DersProgramiGrid } from "@/components/dashboard/DersProgramiGrid";
import { YurtNobetlerimKutusu } from "@/components/dashboard/NobetDevirPaneli";
import { programGunleri } from "@/lib/ders-programi";
import type { DersProgramiSatiri, OkulNobeti, YurtNobetGorevi } from "@/lib/ders-programi";
import { Takvim } from "@/components/dashboard/Takvim";
import { SosyalEtkinlikler } from "@/components/dashboard/SosyalEtkinlikler";
import { YaziliAnaliziSekmesi } from "@/components/dashboard/YaziliAnaliziSekmesi";
import { ON_KAYIT_BEKLEME_GUNU, ON_KAYIT_ETIKETI, bekleyenKalanGun, davetMetni, type KayitsizOgrenciSatiri } from "@/lib/on-kayitli";

export interface OgrenciSatiri {
  id: string;
  ad: string;
  okul_no: string;
  yurtOgrencisi: boolean;
}
interface SinifSatiri {
  id: string;
  seviye: string;
  sube: string;
}
interface OgretmenDersiSatiri {
  id: string;
  classId: string;
  ders: string;
  sinifAdi: string;
}
interface BekleyenOnaySatiri {
  id: string;
  studentId: string;
  ders: string;
  dogru: number;
  yanlis: number;
  bos: number;
  tarih: string;
  ogrenciAd: string;
}
// Verdiğim Görevler (2026-08-25 kullanıcı isteği — "öğretmenin verdiği
// görevleri takip ekranı yok" bulgusuna karşılık, "Bekleyen Onaylar"
// sekmesine eklendi). Tamamlanma öğrencinin kendi veri girişiyle otomatik
// işaretlenir; öğretmen kendi verdiği görevi buradan kaldırabilir.
interface VerdigimGorevSatiri {
  id: string;
  tur: GorevTuru;
  ders: string;
  konu: string | null;
  tarih: string;
  sonTarih: string;
  atamalar: { id: string; durum: GorevDurumu; ogrenciAd: string }[];
  /** Ödevin verildiği zaman (10 günlük saklama süresi buradan sayılır). */
  verilmeTarihi?: string;
  /** Sisteme üye olmamış, ödevi bekleyen öğrencilerin adları (migration 0179). */
  bekleyenler?: string[];
}
interface OgrenciProgramSatiri {
  id: string; ogrenci_tarih: string | null; ogrenci_baslangic_saat: string | null; ogrenci_bitis_saat: string | null;
  programa_eklendi_mi: boolean; gorevler: { tur: string; ders: string; konu: string | null; tarih: string; son_tarih: string } | null;
}

// Okul numarası sahibi öğrenciler numara sırasına göre dizilir (metin
// olarak saklanan okul_no'yu sayısal karşılaştırır, örn. "9" "10"dan önce
// gelir); numeric:true, dershanenin ileride alfasayısal kullanıcı adı
// kullanması durumunda da doğal sırayla (a1, a2, a10 gibi) çalışmaya devam eder.
function ogrencilerOkulNoSirali(ogrenciler: OgrenciSatiri[]): OgrenciSatiri[] {
  return [...ogrenciler].sort((a, b) => a.okul_no.localeCompare(b.okul_no, "tr", { numeric: true }));
}

export function OgretmenPanel({
  role, bekleyenTalepler, ogrenciler, kayitsizOgrenciler = [], sinifAdi, siniflar, atanabilirSiniflar, sinifSecildiMi = false, sinifKartOzetleri, gorunecekSinifId, kendiSinifId, kendiSinifiMi,
  ogretmenDersleri, bekleyenOnaylar, verdigimGorevler, mesajKartiGorevleri, ogretmenAdi, konuOnerileri, kademe, aktifBolum,
  dersProgramiSatirlari, okulNobetleri, yurtNobetGorevleri, dershaneMi, yurtlu = false,
  nobetDevirOgretmenleri,
  okulOgretmenleri, secilenOgretmenId, secilenOgretmenProgrami, secilenOgretmenNobetleri, rehberOgretmenMi = false, idareModu = false, duyuruSecenekleri, duyuruAlani, grupMu = false,
  secilenOgrenciId, secilenOgrenciProgrami,
  secilenOgrenciAdi,
}: {
  role: "ogretmen" | "mudur";
  bekleyenTalepler: (VeliLinkRequest & { ogrenci_ad: string })[];
  ogrenciler: OgrenciSatiri[];
  // Okul listesinde olup sisteme üye olmamış öğrenciler (migration 0179): ödev ve
  // duyuru 10 gün saklanır, üye olurlarsa eklenir. Görünen sınıfa aittir.
  kayitsizOgrenciler?: KayitsizOgrenciSatiri[];
  sinifAdi: string | null;
  siniflar: SinifSatiri[];
  // "Ders Programım"da öğretmen HANGİ SINIFLARA GİRDİĞİNİ BEYAN EDER, bu
  // yüzden orada okulun TÜM sınıfları gerekir. `siniflar` ise öğretmenin
  // ZATEN erişebildiği sınıflar; o liste beyan formuna verilince
  // tavuk-yumurta oluyordu — ataması olmayan öğretmende liste BOŞ kalıyor,
  // 11-A'sı olan 11-B'yi hiç ekleyemiyordu (kullanıcı bildirimi 08.10.2026:
  // "öğretmenlerin girdiği sınıfları seçerken şube seçimi aktif değil").
  atanabilirSiniflar?: SinifSatiri[];
  // Adres çubuğunda ?sinif= var mı. Yoksa öğretmen panele İLK GİRİŞTEDİR ve
  // öğrenci listesi yerine sınıf kartları gösterilir (kullanıcı isteği
  // 08.10.2026: "liste kalabalığı giderilir").
  sinifSecildiMi?: boolean;
  // Sınıflarım kartlarının sınıf başına özeti (bkz. sinif-kart-ozeti.ts).
  sinifKartOzetleri?: Record<string, SinifKartOzeti>;
  gorunecekSinifId: string | null;
  kendiSinifId: string | null;
  kendiSinifiMi: boolean;
  ogretmenDersleri: OgretmenDersiSatiri[];
  bekleyenOnaylar: BekleyenOnaySatiri[];
  // Verdiğim Görevler (2026-08-25) — "Bekleyen Onaylar" sekmesinde, sadece
  // o bölümde kullanılıyor, diğer bölümlerde boş dizi gelir.
  verdigimGorevler?: VerdigimGorevSatiri[];
  // Mesaj kartı için son 3 haftanın ödevleri ve öğretmenin adı (yalnız Ödev ver bölümünde).
  mesajKartiGorevleri?: MesajKartiGorevi[];
  ogretmenAdi?: string | null;
  konuOnerileri: { ders: string; konu: string; seviye?: string | null; ustKonu?: string }[];
  // Kurumun kademesi: ortaokulda ödev formunun ders/konu havuzu ortaokul
  // müfredatından gelir (kullanıcı bildirimi 02.10.2026).
  kademe?: "ortaokul" | "lise" | "ikisi" | null;
  aktifBolum: DashboardBolumu;
  // Ders Programı + Yurt Nöbeti (2026-08-25) — sadece "dersler" bölümünde
  // kullanılıyor, diğer bölümlerde boş dizi/false gelir.
  dersProgramiSatirlari?: DersProgramiSatiri[];
  // PDF ile yüklenen nöbetler (17.09.2026): okul nöbeti programın
  // başlığında, yurt nöbeti görevleri programın altında listelenir.
  okulNobetleri?: OkulNobeti[];
  yurtNobetGorevleri?: YurtNobetGorevi[];
  // Kurumun yurdu var mı (migration 0133). false ise yurt nöbeti, nöbet
  // devri ve "yurt öğrencisi" işareti HİÇ çizilmiyor — yurtsuz kurumlar bu
  // alanları boşuna görüyordu (kullanıcı isteği 02.10.2026).
  yurtlu?: boolean;
  nobetDevirOgretmenleri?: { id: string; ad: string; brans: string }[];
  dershaneMi?: boolean;
  // Okul müdürünün "Öğretmenler" bölümü (2026-08-25) — salt-okunur ders
  // programı görüntüleme, sadece role==="mudur" + "ogretmenler" bölümünde.
  okulOgretmenleri?: { id: string; ad: string; brans: string }[];
  secilenOgretmenId?: string;
  secilenOgretmenProgrami?: DersProgramiSatiri[];
  secilenOgretmenNobetleri?: OkulNobeti[];
  rehberOgretmenMi?: boolean;
  // İdare panelindeki müdür yardımcısı (migration 0163): kapsamı sorumlu olduğu sınıflar.
  idareModu?: boolean;
  // Duyurular sekmeleri (Site İçi / WhatsApp, Genel / Yurt) ve seçili bölüm
  // (?alan=). Yurt sorumlusu müdür yardımcısının bölümleri de buradan gelir.
  duyuruSecenekleri: DuyuruSecenekleri;
  duyuruAlani?: string;
  // Grup Koçluk koçu (kurum dışı koç): metinler "okul/sınıf" yerine "grup"
  // diliyle gösterilir (denetim, 27.09.2026).
  grupMu?: boolean;
  secilenOgrenciId?: string;
  secilenOgrenciProgrami?: OgrenciProgramSatiri[] | null;
  secilenOgrenciAdi?: string | null;
}) {
  const router = useRouter();
  const [uretilenKodlar, setUretilenKodlar] = useState<Record<string, string>>({});
  // Onaylanınca sunucu listesi (bekleyenTalepler) yenilenip o talep listeden
  // düşüyor — kodu kaybetmemek için bu oturumda onaylananları ayrıca tutuyoruz.
  const [oturumdaOnaylanan, setOturumdaOnaylanan] = useState<(VeliLinkRequest & { ogrenci_ad: string })[]>([]);
  // Kullanıcı bulgusu (29.08.2026): yanlış/tanınmayan bir talep ("bildiğim
  // bir öğrenci numarasıyla kod talep ettim, ismi salladım") öğretmen
  // ekranına düşebiliyor — öğretmen artık kendi silebiliyor (bkz.
  // veliTalepSil, RLS ile korunuyor).
  const [oturumdaSilinen, setOturumdaSilinen] = useState<Set<string>>(new Set());
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [silPending, startSilTransition] = useTransition();
  const [acikSinifOgrenciId, setAcikSinifOgrenciId] = useState<string | null>(null);
  const [davetKopyalandi, setDavetKopyalandi] = useState(false);
  async function davetMetniniKopyala() {
    try {
      await navigator.clipboard.writeText(davetMetni(ogretmenAdi));
      setDavetKopyalandi(true);
      window.setTimeout(() => setDavetKopyalandi(false), 2500);
    } catch { /* pano izni yoksa WhatsApp bağlantısı yine çalışır */ }
  }

  function onayla(talep: VeliLinkRequest & { ogrenci_ad: string }) {
    setHata(null);
    startTransition(async () => {
      const res = await veliTalepOnayla(talep.id);
      if (res.error) setHata(res.error);
      else if (res.kod) {
        setUretilenKodlar((k) => ({ ...k, [talep.id]: res.kod! }));
        setOturumdaOnaylanan((list) => [...list, talep]);
      }
    });
  }

  function sil(talep: VeliLinkRequest & { ogrenci_ad: string }) {
    if (!window.confirm(`${talep.veli_ad} adlı velinin talebi silinsin mi? Bu işlem geri alınamaz.`)) return;
    setHata(null);
    startSilTransition(async () => {
      const res = await veliTalepSil(talep.id);
      if (res.error) setHata(res.error);
      else setOturumdaSilinen((set) => new Set(set).add(talep.id));
    });
  }

  const onaylananIdSeti = new Set(oturumdaOnaylanan.map((t) => t.id));
  const gosterilecekBekleyenler = bekleyenTalepler.filter((t) => !onaylananIdSeti.has(t.id) && !oturumdaSilinen.has(t.id));

  // Görev verilebilir mi: kendi sınıfı veya ogretmen_dersleri ile ilişkili
  // olduğu bir sınıf görüntüleniyorsa (bkz. migration 0047 RLS kuralı).
  const gorevVerilebilirMi = kendiSinifiMi || ogretmenDersleri.some((d) => d.classId === gorunecekSinifId);

  // İlk girişte (adreste ?sinif= yokken) öğrenci listesi yerine sınıf
  // kartları. Yalnız ÖĞRETMEN için: müdürün akışı değiştirilmedi. Tek sınıfı
  // olan öğretmene kart göstermek fazladan tıklama olurdu, onda doğrudan
  // liste açılır.
  const sinifKartlariGoster = role === "ogretmen" && !sinifSecildiMi && siniflar.length > 1;
  // Site içi duyuru: Genel ya da Yurt bölümü (duyuruSecenekleri, 19.10.2026).
  const duyuruBolumu = seciliDuyuruAlani(duyuruSecenekleri.site, duyuruAlani);
  // Müdür kapsamı seçebiliyor: tüm okul / seviye / belirli şube. Öğretmende
  // kapsam sabit (kendi sınıfı) olduğu için seçici hiç gösterilmiyor. Yurt
  // öğrencileri kapsamı artık ayrı Yurt Duyuruları bölümünde.
  const duyuruKapsamSecenekleri = grupMu
    ? [
        { deger: "okul", etiket: "Tüm grup" },
        ...siniflar.map((s) => ({ deger: s.id, etiket: `Sadece ${s.seviye}. sınıflar` })),
      ]
    : role === "mudur" || rehberOgretmenMi
    ? [
        { deger: "okul", etiket: idareModu || (rehberOgretmenMi && !dershaneMi && (kademe === "lise" || kademe === "ikisi")) ? "Sorumlu olduğum sınıflar" : "Tüm okul" },
        ...(idareModu || (rehberOgretmenMi && !dershaneMi && (kademe === "lise" || kademe === "ikisi"))
          ? [...new Set(siniflar.map((s) => s.seviye))]
          : ["9", "10", "11", "12"]).map((seviye) => ({ deger: seviye, etiket: `${seviye}. Sınıflar` })),
        ...siniflar.map((s) => ({ deger: s.id, etiket: `Sadece ${s.seviye}-${s.sube}` })),
      ]
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      {/* Kullanıcı isteği (27.08.2026): "Müdür panelindeki Öğrenciler
          kısmındaki hoş geldin hocam yazısı kaldırılacak" — müdür için bu
          karşılama afişi hiç gösterilmiyor artık; öğretmen için aynen kalıyor. */}
      {aktifBolum === "ozet" && role === "ogretmen" && (
        <section className="sfec-dashboard-hero sfec-fade rounded-3xl px-6 py-5 sm:px-7 print:hidden">
          <div className="relative z-10 flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl" style={{ background: MINT_BG, border: `1px solid ${BORDER_STRONG}` }}>
              <span className="sfec-hosgeldin-kapi h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: TEXT_MUTED }}>{grupMu ? "Koç paneli" : idareModu ? "Müdür yardımcısı paneli" : rehberOgretmenMi ? "Rehber öğretmen paneli" : "Eğitimci paneli"}</div>
              <h1 className="mt-0.5 text-xl font-extrabold sm:text-2xl" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Hoş geldin hocam</h1>
            </div>
          </div>
        </section>
      )}

      {aktifBolum === "duyurular" && duyuruBolumu === "yurt" && (
        <section id="duyurular" className="sfec-section">
          <DuyuruTuruSekmeleri tur="site" alan="yurt" secenekler={duyuruSecenekleri} />
          <DuyuruFormu
            key="yurt"
            baslik="Yurt Öğrencilerine Duyuru Gönder"
            aciklama="Duyuru yalnız yurt öğrencilerine gider; öğrenciye, veliye ya da ikisine birden gönderebilirsiniz."
            gonder={ogretmenDuyuruGonder}
            kapsamSecenekleri={[{ deger: "yurt", etiket: "Yurt öğrencileri" }]}
            aliciTuruSecilebilir
            gecmisGetir={gonderilenDuyurularGetir}
          /></section>
      )}

      {aktifBolum === "duyurular" && duyuruBolumu === "genel" && (
        <section id="duyurular" className="sfec-section">
          <DuyuruTuruSekmeleri tur="site" alan="genel" secenekler={duyuruSecenekleri} />
          <DuyuruFormu
          key="genel"
          baslik={grupMu ? "Grubuna Duyuru Gönder" : idareModu ? "Okul Yönetimi Duyurusu Gönder" : rehberOgretmenMi ? "Rehber Öğretmen Duyurusu Gönder" : role === "mudur" ? "Okula Duyuru Gönder" : "Sınıfınıza Duyuru Gönder"}
          aciklama={grupMu
            ? "Duyuru tüm gruba ya da seçtiğiniz sınıf düzeyine gider; öğrenciye, veliye ya da ikisine birden gönderebilirsiniz."
            : role === "mudur" || rehberOgretmenMi
            ? "Okul veya sınıf kapsamını ve duyurunun öğrenciye, veliye ya da ikisine birden gideceğini seçebilirsiniz."
            : "Kendi sınıfınız için duyurunun öğrenciye, veliye ya da ikisine birden gideceğini seçebilirsiniz."}
          gonder={ogretmenDuyuruGonder}
          kapsamSecenekleri={duyuruKapsamSecenekleri}
          aliciTuruSecilebilir
          gecmisGetir={gonderilenDuyurularGetir}
        /></section>
      )}

      {aktifBolum === "talepler" && kendiSinifId && (
        <div id="veli-talepleri" className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: MINT_BG }}>
              <UserPlus size={13} color={MINT} />
            </div>
            <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Bekleyen veli talepleri</span>
            <span style={{ color: TEXT_MUTED }} className="text-xs">(kendi sınıfınız)</span>
          </div>

          {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold mb-3">{hata}</div>}

          {gosterilecekBekleyenler.length === 0 && oturumdaOnaylanan.length === 0 ? (
            <p style={{ color: TEXT_MUTED }} className="text-sm py-4 text-center">Bekleyen talep yok.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {oturumdaOnaylanan.map((t) => (
                <div key={t.id} className="rounded-2xl p-3.5 flex items-center justify-between flex-wrap gap-2" style={{ background: BG1_ALT, border: `2px solid ${BORDER}` }}>
                  <div>
                    <div style={{ color: TEXT }} className="text-sm font-semibold">{t.veli_ad}{t.veli_telefon && <span style={{ color: TEXT_MUTED }} className="font-normal"> · {t.veli_telefon}</span>}</div>
                    <div style={{ color: TEXT_MUTED }} className="text-xs mt-0.5">Öğrenci: {t.ogrenci_ad}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: MINT_BG, color: MINT }}>
                    <Check size={13} /> Kod: {uretilenKodlar[t.id]}
                  </div>
                </div>
              ))}
              {gosterilecekBekleyenler.map((t) => (
                <div key={t.id} className="rounded-2xl p-3.5 flex items-center justify-between flex-wrap gap-2" style={{ background: BG1_ALT, border: `2px solid ${BORDER}` }}>
                  <div>
                    <div style={{ color: TEXT }} className="text-sm font-semibold">{t.veli_ad}{t.veli_telefon && <span style={{ color: TEXT_MUTED }} className="font-normal"> · {t.veli_telefon}</span>}</div>
                    <div style={{ color: TEXT_MUTED }} className="text-xs mt-0.5">Öğrenci: {t.ogrenci_ad}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button onClick={() => onayla(t)} disabled={pending || silPending}
                      className="sfec-btn text-xs font-bold px-3.5 py-1.5 rounded-full disabled:opacity-60"
                      style={{ background: MINT, color: MINT_ON }}>
                      Onayla ve kod üret
                    </button>
                    <button onClick={() => sil(t)} disabled={pending || silPending}
                      className="sfec-btn flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full disabled:opacity-60"
                      style={{ background: "rgba(255,255,255,0.06)", color: BLUSH, border: `2px solid ${BORDER_STRONG}` }}>
                      <X size={12} /> Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {aktifBolum === "onaylar" && role === "ogretmen" && (
        <VerdigimGorevlerBolumu gorevler={verdigimGorevler ?? []} />
      )}
      {aktifBolum === "onaylar" && role === "ogretmen" && <BekleyenOnaylarBolumu onaylar={bekleyenOnaylar} />}

      {aktifBolum === "gorevler" && role === "ogretmen" && (
        <div className="sfec-fade rounded-2xl p-3 flex items-center justify-between gap-3 flex-wrap" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div>
            <div className="text-sm font-bold" style={{ color: TEXT }}>Tek öğrenci seçimi için sınıf</div>
            <div className="text-[11px]" style={{ color: TEXT_MUTED }}>Aşağıdaki formdan seçili derse girdiğiniz tüm sınıflara da doğrudan gönderebilirsiniz.</div>
          </div>
          <select value={gorunecekSinifId ?? ""} onChange={(e) => router.push(`/dashboard/odev-ver?sinif=${e.target.value}`)}
            className="text-xs font-bold px-3 py-2 rounded-xl outline-none"
            style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
            {siniflar.map((s) => <option key={s.id} value={s.id}>{s.seviye}-{s.sube}{s.id === kendiSinifId ? " (sınıfınız)" : ""}</option>)}
          </select>
        </div>
      )}

      {/* Mesaj kartı (18.10.2026): verilen ödevlerden WhatsApp görseli; tarayıcıda çizilir, saklanmaz. */}
      {aktifBolum === "gorevler" && role === "ogretmen" && mesajKartiGorevleri && (
        <MesajKartiOlusturucu gorevler={mesajKartiGorevleri} ogretmenAdi={ogretmenAdi ?? null} />
      )}

      {aktifBolum === "gorevler" && role === "ogretmen" && (gorevVerilebilirMi || ogretmenDersleri.length > 0) && (ogrenciler.length > 0 || kayitsizOgrenciler.length > 0 || ogretmenDersleri.length > 0) && (
        <GorevVerBolumu ogrenciler={ogrenciler} kayitsizOgrenciler={kayitsizOgrenciler} konuOnerileri={konuOnerileri} topluSiniflar={ogretmenDersleri}
          kademe={kademe}
          sinifSeviyesi={siniflar.find((sinif) => sinif.id === gorunecekSinifId)?.seviye} />
      )}

      {(aktifBolum === "takvim" || aktifBolum === "dersler") && <AjandamBolumu atanabilirSiniflar={atanabilirSiniflar} role={role} dersler={ogretmenDersleri} siniflar={siniflar} dersProgramiSatirlari={dersProgramiSatirlari ?? []} okulNobetleri={okulNobetleri ?? []} yurtNobetGorevleri={yurtNobetGorevleri ?? []} nobetDevirOgretmenleri={nobetDevirOgretmenleri ?? []} dershaneMi={!!dershaneMi} yurtlu={yurtlu} />}

      {aktifBolum === "ogretmenler" && role === "mudur" && <MudurYardimcisiAtamalari />}
      {aktifBolum === "ogretmenler" && (role === "mudur" || rehberOgretmenMi) && (
        <OgretmenProgramlariBolumu
          ogretmenler={okulOgretmenleri ?? []}
          secilenOgretmenId={secilenOgretmenId}
          program={secilenOgretmenProgrami ?? []}
          nobetler={secilenOgretmenNobetleri ?? []}
          dershaneMi={!!dershaneMi}
        />
      )}

      {aktifBolum === "planlar" && secilenOgrenciId && <OgrenciAylikProgrami ogrenciAdi={secilenOgrenciAdi} program={secilenOgrenciProgrami} sinifId={gorunecekSinifId} />}

      {/* Sınıf kartları — öğretmen panele ilk girdiğinde (henüz sınıf
          seçmemişken) öğrenci listesi yerine bunlar çıkar. Kullanıcı kararı
          (18.10.2026): "Nabız + Seviye tonu" harmanı — seviye renkli zemin,
          SeFu filigranı, son 7 günde veri giren öğrenci halkası ve bekleyen
          onay (bkz. SinifKarti.tsx). Sıra her zaman seviye (sayısal) +
          şube (alfabetik); kendi sınıfı yalnız etiketle ayrılır, öne alınmaz
          (kullanıcı kararı 18.10.2026).
          Müdür bilinçli olarak DIŞARIDA: onun akışı değiştirilmedi. */}
      {aktifBolum === "ozet" && sinifKartlariGoster && (
        <div className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: MINT_BG }}>
              <Users size={13} color={MINT} />
            </div>
            <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Sınıflarım</span>
            <span className="text-xs" style={{ color: TEXT_MUTED }}>· {siniflar.length} sınıf</span>
            {sinifKartOzetleri && (
              <span className="ml-auto text-[11px]" style={{ color: TEXT_MUTED }}>Halka: son 7 günde veri giren öğrenci oranı</span>
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
            {[...siniflar].sort(sinifSiraKarsilastir).map((s) => (
              <SinifKarti key={s.id} id={s.id} seviye={s.seviye} sube={s.sube} benim={s.id === kendiSinifId} ozet={sinifKartOzetleri?.[s.id]} />
            ))}
          </div>
        </div>
      )}

      {aktifBolum === "ozet" && !sinifKartlariGoster && <div className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: kendiSinifiMi ? MINT_BG : SKY_BG }}>
              {kendiSinifiMi ? <Users size={13} color={MINT} /> : <Eye size={13} color={SKY} />}
            </div>
            <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">
              {kendiSinifiMi ? "Öğrencileriniz" : "Sınıf görüntüleme"}
            </span>
            {!kendiSinifiMi && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: SKY_BG, color: SKY }}>salt okunur</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={gorunecekSinifId ?? ""}
              onChange={(e) => router.push(`/dashboard?bolum=ozet&sinif=${e.target.value}`)}
              className="text-xs font-bold px-3 py-1.5 rounded-full outline-none"
              style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
              {siniflar.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.seviye}-{s.sube}{s.id === kendiSinifId ? " (sınıfınız)" : ""}
                </option>
              ))}
            </select>
            <span style={{ color: TEXT_MUTED }} className="text-xs">{sinifAdi ?? "—"} · {ogrenciler.length} kişi</span>
            {role === "ogretmen" && siniflar.length > 1 && (
              <Link href="/dashboard?bolum=ozet"
                className="sfec-btn inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                style={{ color: TEXT, border: `1px solid ${BORDER_STRONG}` }}>
                <ChevronLeft size={13} /> Sınıflarım
              </Link>
            )}
          </div>
        </div>
        {ogrenciler.length === 0 ? (
          <p style={{ color: TEXT_MUTED }} className="text-sm py-4 text-center">Bu sınıfta kayıtlı öğrenci yok.</p>
        ) : (
          <div>
            {ogrencilerOkulNoSirali(ogrenciler).map((o) => {
              const acik = acikSinifOgrenciId === o.id;
              return <div key={o.id} className="transition-all duration-200" style={{ borderBottom: `1px solid ${BORDER}` }}>
                <button type="button" onClick={() => setAcikSinifOgrenciId(acik ? null : o.id)} aria-expanded={acik}
                  className="group flex w-full items-center justify-between gap-3 px-2 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:px-3"
                  style={{ background: acik ? BG1_ALT : "transparent" }}>
                  <span className="min-w-0 truncate text-sm font-semibold transition-colors group-hover:font-bold" style={{ color: TEXT }}>{o.ad}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs" style={{ color: TEXT_MUTED }}>#{o.okul_no}{acik ? <ChevronUp size={15} color={MINT} /> : <ChevronDown size={15} />}</span>
                </button>
                {acik && <div className="sfec-fade flex flex-wrap items-center gap-2 px-2 pb-3 pt-1">
                  <button type="button" onClick={() => router.push(`/dashboard?bolum=ozet&sinif=${gorunecekSinifId}&ogrenci=${o.id}`)}
                    className="sfec-btn rounded-full px-3 py-1.5 text-xs font-bold" style={{ background: SKY_BG, color: SKY }}>
                    Öğrenci bilgileri
                  </button>
                  {kendiSinifiMi && <>
                    <button type="button" onClick={() => router.push(`/dashboard/planlar?sinif=${gorunecekSinifId}&ogrenci=${o.id}`)}
                      className="sfec-btn flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold" style={{ background: MINT_BG, color: MINT }}>
                      <CalendarPlus size={13} /> Aylık program
                    </button>
                    {yurtlu && <YurtOgrencisiButonu ogrenciId={o.id} yurtOgrencisi={o.yurtOgrencisi} />}
                    <OgrenciTasiButonu ogrenciId={o.id} kendiSinifId={kendiSinifId} siniflar={siniflar} />
                  </>}
                </div>}
              </div>;
            })}
          </div>
        )}
        {kayitsizOgrenciler.length > 0 && (
          <div className="mt-4 rounded-2xl p-3" style={{ border: `2px dashed ${BORDER_STRONG}` }}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: BLUSH_BG, color: BLUSH }}>{ON_KAYIT_ETIKETI}</span>
              <span className="text-xs font-semibold" style={{ color: TEXT }}>{kayitsizOgrenciler.length} öğrenci</span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: TEXT_MUTED }}>
              Sınıf listesinde var, henüz üye olmamış. Verdiğiniz ödev ve duyurular {ON_KAYIT_BEKLEME_GUNU} gün saklanır; bu sürede üye olurlarsa kendilerine eklenir.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <a href={`https://wa.me/?text=${encodeURIComponent(davetMetni(ogretmenAdi))}`} target="_blank" rel="noopener noreferrer"
                className="sfec-btn rounded-full px-3 py-1.5 text-xs font-bold" style={{ background: MINT_BG, color: MINT }}>
                WhatsApp&apos;ta giriş daveti gönder
              </a>
              <button type="button" onClick={davetMetniniKopyala}
                className="sfec-btn rounded-full px-3 py-1.5 text-xs font-bold" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                {davetKopyalandi ? "Kopyalandı" : "Davet metnini kopyala"}
              </button>
              <span className="text-[11px]" style={{ color: TEXT_MUTED }}>Mesaj otomatik gitmez; alıcıyı siz seçersiniz.</span>
            </div>
            <div className="mt-2">
              {[...kayitsizOgrenciler].sort((a, b) => (a.okulNo ?? "").localeCompare(b.okulNo ?? "", "tr", { numeric: true })).map((k) => (
                <div key={k.id} className="flex items-center justify-between gap-3 px-2 py-1.5 text-xs" style={{ borderBottom: `1px solid ${BORDER}`, color: TEXT_MUTED }}>
                  <span className="min-w-0 truncate font-semibold">{k.ad}</span>
                  <span className="shrink-0">{k.okulNo ? `#${k.okulNo}` : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {secilenOgrenciId && secilenOgrenciProgrami && secilenOgrenciProgrami.length > 0 && (
          <div className="mt-6 sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
            <div className="mb-3 flex items-center gap-2">
              <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: MINT_BG }}>
                <BookMarked size={13} color={MINT} />
              </div>
              <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Seçilen öğrencinin programı</span>
            </div>
            <div className="sfec-liste">
              {secilenOgrenciProgrami.map((p) => (
                <div key={p.id} className="sfec-liste-satiri px-2 py-3">
                  <div style={{ color: TEXT }} className="text-sm font-semibold">{p.gorevler?.ders ?? "—"} · {p.gorevler?.konu ?? "—"}</div>
                  <div style={{ color: TEXT_MUTED }} className="text-xs">{p.ogrenci_tarih} {p.ogrenci_baslangic_saat}-{p.ogrenci_bitis_saat} · {p.gorevler?.tur}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>}

    </div>
  );
}

// "Öğrenci ekle/çıkar" — kullanıcı kararı: sınıf transferi. Sadece kendi
// sınıfınızdaki bir öğrenciyi aynı okuldaki başka bir sınıfa taşıyabilirsiniz
// (bkz. migration 0045, students_update_sinif_ogretmeni policy).
// Yurt öğrencisi işareti — sadece sınıf öğretmeni (kendiSinifiMi) kendi
// öğrencisini işaretleyebilir. Hafta içi telefonuna erişemeyen öğrenciler
// için "sisteme girmedi" hatırlatmaları hafta sonuna
// göre esnetiliyor (bkz. migration 0053).
function YurtOgrencisiButonu({ ogrenciId, yurtOgrencisi }: { ogrenciId: string; yurtOgrencisi: boolean }) {
  const router = useRouter();
  const [yurt, setYurt] = useState(yurtOgrencisi);
  const [pending, startTransition] = useTransition();

  function degistir() {
    const yeni = !yurt;
    startTransition(async () => {
      const res = await ogrenciYurtDurumuGuncelle(ogrenciId, yeni);
      if (!res.error) { setYurt(yeni); router.refresh(); }
    });
  }

  return (
    <button type="button" onClick={degistir} disabled={pending}
      title={yurt ? "Yurt öğrencisi (kaldırmak için tıkla)" : "Yurt öğrencisi olarak işaretle"}
      className="sfec-btn shrink-0 w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-60"
      style={{ background: yurt ? MINT : "rgba(255,255,255,0.06)", border: `2px solid ${yurt ? MINT : BORDER_STRONG}` }}>
      <BedDouble size={13} color={yurt ? MINT_ON : TEXT_MUTED} />
    </button>
  );
}

function OgrenciTasiButonu({ ogrenciId, kendiSinifId, siniflar }: {
  ogrenciId: string; kendiSinifId: string | null; siniflar: SinifSatiri[];
}) {
  const [acik, setAcik] = useState(false);
  const [hedefSinif, setHedefSinif] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const digerSiniflar = siniflar.filter((s) => s.id !== kendiSinifId);
  if (digerSiniflar.length === 0) return null;

  function tasi() {
    setHata(null);
    if (!hedefSinif) return setHata("Sınıf seçin.");
    startTransition(async () => {
      const res = await ogrenciSinifTasi(ogrenciId, hedefSinif);
      if (res.error) setHata(res.error);
      else setAcik(false);
    });
  }

  if (!acik) {
    return (
      <button type="button" onClick={() => setAcik(true)} title="Başka sınıfa taşı"
        className="sfec-btn shrink-0 w-8 h-8 rounded-full flex items-center justify-center"
        style={{ background: "rgba(255,255,255,0.06)", border: `2px solid ${BORDER_STRONG}` }}>
        <ArrowRightLeft size={13} color={TEXT_MUTED} />
      </button>
    );
  }

  return (
    <div className="shrink-0 flex items-center gap-1">
      <select value={hedefSinif} onChange={(e) => setHedefSinif(e.target.value)}
        className="text-[11px] font-bold px-2 py-1.5 rounded-full outline-none"
        style={{ background: BG0, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
        <option value="">Sınıf seç</option>
        {digerSiniflar.map((s) => <option key={s.id} value={s.id}>{s.seviye}-{s.sube}</option>)}
      </select>
      <button type="button" onClick={tasi} disabled={pending}
        className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-60"
        style={{ background: MINT, color: MINT_ON }}>
        <Check size={12} />
      </button>
      <button type="button" onClick={() => { setAcik(false); setHata(null); }} disabled={pending}
        className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center disabled:opacity-60"
        style={{ background: "rgba(255,255,255,0.06)", border: `2px solid ${BORDER_STRONG}` }}>
        <X size={12} color={TEXT_MUTED} />
      </button>
      {hata && <span style={{ color: BLUSH }} className="text-[10px] font-semibold">{hata}</span>}
    </div>
  );
}

// Görevlendirme dışı (öğrencinin kendi girdiği) soru çözümlerine öğretmenin
// "gördüm" damgası basması — onaylanana kadar bekleyen iş sayısı olarak
// gösteriliyor (bkz. migration 0045).
// Aynı öğrencinin farklı derslerdeki bekleyen soru çözümleri tek satırda
// toplanıyor — satıra basınca o öğrencinin tüm bekleyen kayıtları sıralanıyor.
// "Gördüm" onaylanınca kayıt listeden kaybolmuyor, butonu pasifleşip renk
// değiştiriyor (görsel onay izi).
const DURUM_RENK: Record<GorevDurumu, { bg: string; renk: string }> = {
  bekliyor: { bg: PEACH_BG, renk: PEACH },
  tamamlandi: { bg: MINT_BG, renk: MINT },
  tamamlanmadi: { bg: BLUSH_BG, renk: BLUSH },
};

// Son görevler, her biri altında öğrenci başına durum rozeti.
function VerdigimGorevlerBolumu({ gorevler }: { gorevler: VerdigimGorevSatiri[] }) {
  const [acikId, setAcikId] = useState<string | null>(null);
  const [gosterilenSayi, setGosterilenSayi] = useState(15);
  const [silinenIdler, setSilinenIdler] = useState<Set<string>>(new Set());
  const [silinenIslemId, setSilinenIslemId] = useState<string | null>(null);
  const [silmeHatasi, setSilmeHatasi] = useState<string | null>(null);
  const router = useRouter();

  async function goreviSil(gorev: VerdigimGorevSatiri) {
    if (!window.confirm(`${gorev.ders} çalışmasını ve öğrencilere yapılan atamalarını silmek istiyor musunuz? Öğrencilerin tamamladığı çalışma ve deneme kayıtları korunur.`)) return;
    setSilmeHatasi(null);
    setSilinenIslemId(gorev.id);
    try {
      const sonuc = await verdigimGoreviSil(gorev.id);
      if (sonuc.error) setSilmeHatasi(sonuc.error);
      else {
        setSilinenIdler((onceki) => new Set([...onceki, gorev.id]));
        router.refresh();
      }
    } catch {
      setSilmeHatasi("Çalışma silinemedi. Lütfen tekrar deneyin.");
    } finally {
      setSilinenIslemId(null);
    }
  }

  const gorunenGorevler = gorevler.filter((g) => !silinenIdler.has(g.id));

  return (
    <div className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: SKY_BG }}>
          <ListChecks size={13} color={SKY} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Verdiğim ödevler</span>
      </div>
      {silmeHatasi && <p role="alert" className="mb-3 text-sm" style={{ color: BLUSH }}>{silmeHatasi}</p>}
      {gorunenGorevler.length === 0 ? (
        <p style={{ color: TEXT_MUTED }} className="py-4 text-center text-sm">Henüz ödev vermediniz.</p>
      ) : (
        <div className="sfec-liste">
          {gorunenGorevler.slice(0, gosterilenSayi).map((g) => {
            const acik = acikId === g.id;
            const tamamlanan = g.atamalar.filter((a) => a.durum === "tamamlandi").length;
            return (
              <div key={g.id} className="sfec-liste-satiri overflow-hidden">
                <div className="flex items-center gap-1">
                <button type="button" onClick={() => setAcikId(acik ? null : g.id)}
                  className="sfec-btn flex min-w-0 flex-1 items-center justify-between gap-3 p-3.5 text-left">
                  <div className="min-w-0">
                    <div style={{ color: TEXT }} className="text-sm font-bold">{GOREV_TURU_ETIKET[g.tur]} · {g.ders}</div>
                    <div style={{ color: TEXT_MUTED }} className="mt-0.5 text-xs">
                      {g.konu ? `${g.konu} · ` : ""}{g.tarih}{g.sonTarih !== g.tarih ? `–${g.sonTarih}` : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: MINT_BG, color: MINT }}>
                      {tamamlanan}/{g.atamalar.length}
                    </span>
                    {(g.bekleyenler?.length ?? 0) > 0 && g.verilmeTarihi && bekleyenKalanGun(g.verilmeTarihi) > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: BLUSH_BG, color: BLUSH }}
                        title={`${ON_KAYIT_ETIKETI}: üye olurlarsa ödev eklenir`}>
                        +{g.bekleyenler!.length} kayıtsız · {bekleyenKalanGun(g.verilmeTarihi)} gün
                      </span>
                    )}
                    {acik ? <ChevronUp size={14} color={TEXT_MUTED} /> : <ChevronDown size={14} color={TEXT_MUTED} />}
                  </div>
                </button>
                <button type="button" disabled={silinenIslemId !== null} onClick={() => void goreviSil(g)}
                  aria-label={`${g.ders} çalışmasını sil`}
                  className="sfec-btn mr-2 shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                  style={{ color: BLUSH, border: `1px solid ${BORDER}` }}>
                  {silinenIslemId === g.id ? "Siliniyor…" : "Sil"}
                </button>
                </div>
                {acik && (
                  <div className="flex flex-wrap gap-1.5 border-t px-3.5 py-3" style={{ borderColor: BORDER }}>
                    {g.verilmeTarihi && bekleyenKalanGun(g.verilmeTarihi) > 0 && (g.bekleyenler ?? []).map((ad, i) => (
                      <span key={`kayitsiz-${i}`} className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ border: `1px dashed ${BORDER_STRONG}`, color: TEXT_MUTED }}
                        title={`${ON_KAYIT_ETIKETI} — ${bekleyenKalanGun(g.verilmeTarihi!)} gün içinde üye olursa ödev eklenir`}>
                        {ad} · {ON_KAYIT_ETIKETI.toLowerCase()}
                      </span>
                    ))}
                    {g.atamalar.map((a) => {
                      const renk = DURUM_RENK[a.durum];
                      return (
                        <span key={a.id} className="text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background: renk.bg, color: renk.renk }}>
                          {a.ogrenciAd} · {GOREV_DURUMU_ETIKET[a.durum]}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {gorunenGorevler.length > gosterilenSayi && (
            <button type="button" onClick={() => setGosterilenSayi((sayi) => sayi + 15)}
              className="sfec-btn w-full rounded-xl px-3 py-2 text-sm font-semibold"
              style={{ color: SKY, border: `1px solid ${BORDER}` }}>
              Daha eski çalışmaları göster
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function BekleyenOnaylarBolumu({ onaylar }: { onaylar: BekleyenOnaySatiri[] }) {
  const [onaylanan, setOnaylanan] = useState<Set<string>>(new Set());
  const [onaylanıyorId, setOnaylanıyorId] = useState<string | null>(null);
  const [acikOgrenciId, setAcikOgrenciId] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [bilgi, setBilgi] = useState<string | null>(null);
  const [topluOnaylaniyor, setTopluOnaylaniyor] = useState(false);
  const [, startTransition] = useTransition();

  function onayla(id: string) {
    setHata(null);
    setOnaylanıyorId(id);
    startTransition(async () => {
      const res = await soruCozumuOnayla(id);
      setOnaylanıyorId(null);
      if (res.error) setHata(res.error);
      else setOnaylanan((s) => new Set(s).add(id));
    });
  }

  const gruplar = new Map<string, { ogrenciAd: string; kayitlar: BekleyenOnaySatiri[] }>();
  for (const o of onaylar) {
    const grup = gruplar.get(o.studentId) ?? { ogrenciAd: o.ogrenciAd, kayitlar: [] };
    grup.kayitlar.push(o);
    gruplar.set(o.studentId, grup);
  }
  const ogrenciListesi = Array.from(gruplar.entries()).map(([studentId, g]) => ({ studentId, ...g }));
  const bekleyenIdler = onaylar.filter((o) => !onaylanan.has(o.id)).map((o) => o.id);
  const toplamBekleyen = bekleyenIdler.length;

  // Kullanıcı isteği (18.10.2026): tek tıkla hepsini onayla. Sunucu her
  // kaydı aynı yetki kuralıyla denetler; yetkisizler atlanır ve bildirilir.
  function hepsiniOnayla() {
    if (toplamBekleyen === 0) return;
    if (!window.confirm(`${toplamBekleyen} soru çözümü kaydının hepsi onaylansın mı?`)) return;
    setHata(null);
    setBilgi(null);
    setTopluOnaylaniyor(true);
    startTransition(async () => {
      const res = await soruCozumleriniTopluOnayla(bekleyenIdler);
      setTopluOnaylaniyor(false);
      if (res.error) { setHata(res.error); return; }
      setOnaylanan((s) => new Set([...s, ...res.onaylananIdler]));
      setBilgi(res.atlanan > 0
        ? `${res.onaylananIdler.length} kayıt onaylandı; ${res.atlanan} kayıt ilgili branş ya da sınıf öğretmeninin onayını beklediği için atlandı.`
        : `${res.onaylananIdler.length} kayıt onaylandı.`);
    });
  }

  return (
    <div className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-4">
        <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: SKY_BG }}>
          <ClipboardCheck size={13} color={SKY} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Bekleyen onaylar</span>
        {toplamBekleyen > 0 && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: SKY_BG, color: SKY }}>{toplamBekleyen}</span>
        )}
        {toplamBekleyen > 1 && (
          <button type="button" onClick={hepsiniOnayla} disabled={topluOnaylaniyor}
            className="sfec-btn ml-auto flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-60"
            style={{ background: MINT, color: MINT_ON }}>
            <Check size={12} aria-hidden="true" /> {topluOnaylaniyor ? "Onaylanıyor…" : `Hepsini onayla (${toplamBekleyen})`}
          </button>
        )}
      </div>
      {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold mb-3">{hata}</div>}
      {bilgi && <div style={{ color: MINT }} className="text-xs font-semibold mb-3">{bilgi}</div>}
      {ogrenciListesi.length === 0 ? (
        <p style={{ color: TEXT_MUTED }} className="text-sm py-4 text-center">Onay bekleyen soru çözümü yok.</p>
      ) : (
        <div className="sfec-liste">
          {ogrenciListesi.map((g) => {
            const acik = acikOgrenciId === g.studentId;
            const bekleyenSayisi = g.kayitlar.filter((k) => !onaylanan.has(k.id)).length;
            return (
              <div key={g.studentId} className="sfec-liste-satiri overflow-hidden">
                <button type="button" onClick={() => setAcikOgrenciId(acik ? null : g.studentId)}
                  className="sfec-btn w-full flex items-center justify-between gap-2 p-3 text-left">
                  <span style={{ color: TEXT }} className="text-sm font-semibold">{g.ogrenciAd}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {bekleyenSayisi > 0 ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: SKY_BG, color: SKY }}>{bekleyenSayisi} bekliyor</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: MINT_BG, color: MINT }}>tamamlandı</span>
                    )}
                    {acik ? <ChevronUp size={15} color={TEXT_MUTED} /> : <ChevronDown size={15} color={TEXT_MUTED} />}
                  </div>
                </button>
                {acik && (
                  <div className="sfec-liste px-3 pb-3">
                    {g.kayitlar.map((o) => {
                      const onaylandi = onaylanan.has(o.id);
                      return (
                        <div key={o.id} className="sfec-liste-satiri flex items-center justify-between gap-2 px-2 py-3">
                          <div>
                            <div style={{ color: TEXT }} className="text-xs font-semibold">{o.ders}</div>
                            <div style={{ color: TEXT_MUTED }} className="text-[11px] mt-0.5">D:{o.dogru} Y:{o.yanlis} B:{o.bos} · {o.tarih}</div>
                          </div>
                          <button onClick={() => onayla(o.id)} disabled={onaylandi || onaylanıyorId === o.id}
                            className="sfec-btn flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full disabled:opacity-100"
                            style={onaylandi
                              ? { background: MINT_BG, color: MINT, cursor: "default" }
                              : { background: MINT, color: MINT_ON }}>
                            <Check size={13} /> {onaylandi ? "Onaylandı" : "Gördüm"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Öğretmenin branş dersi verdiği sınıflar (çoklu, homeroom'dan bağımsız) —
// kendi ekleyip çıkarabildiği self-servis liste (bkz. migration 0045).
// Okul müdürünün "Öğretmenler" bölümü (2026-08-25 kullanıcı isteği:
// "dershane ve okul müdürü öğretmenlerin programlarını görsün") —
// salt-okunur: sadece admin ve dershane müdürü elle ekleyebiliyor
// (kullanıcı kararı, bkz. migration 0066 yorumu), okul müdürü sadece görür.
function OgretmenProgramlariBolumu({ ogretmenler, secilenOgretmenId, program, nobetler, dershaneMi }: {
  ogretmenler: { id: string; ad: string; brans: string }[];
  secilenOgretmenId?: string;
  program: DersProgramiSatiri[];
  nobetler: OkulNobeti[];
  dershaneMi: boolean;
}) {
  const router = useRouter();
  const secilen = ogretmenler.find((o) => o.id === secilenOgretmenId) ?? ogretmenler[0];

  return (
    <div className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="mb-4 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: MINT_BG }}>
            <BookMarked size={13} color={MINT} />
          </div>
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Öğretmenler</span>
        </div>
        {ogretmenler.length > 0 && (
          <select value={secilen?.id ?? ""} onChange={(e) => router.push(`/dashboard/ogretmenler?ogretmen=${e.target.value}`)}
            className="text-xs font-bold px-3 py-2 rounded-xl outline-none"
            style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
            {ogretmenler.map((o) => <option key={o.id} value={o.id}>{o.ad} · {o.brans}</option>)}
          </select>
        )}
      </div>

      {ogretmenler.length === 0 ? (
        <p style={{ color: TEXT_MUTED }} className="py-4 text-center text-sm">Okulda kayıtlı başka öğretmen yok.</p>
      ) : (
        <>
          <div className="mb-3" style={{ color: TEXT_MUTED }}>
            <span className="text-xs font-semibold">{secilen?.ad}</span> <span className="text-xs">· {secilen?.brans}</span>
          </div>
          <DersProgramiGrid gunler={programGunleri(dershaneMi)} satirlar={program} nobetler={nobetler} />
        </>
      )}
    </div>
  );
}

function AjandamBolumu({ role, dersler, siniflar, atanabilirSiniflar, dersProgramiSatirlari, okulNobetleri, yurtNobetGorevleri, nobetDevirOgretmenleri, dershaneMi, yurtlu }: {
  role: "ogretmen" | "mudur"; dersler: OgretmenDersiSatiri[]; siniflar: SinifSatiri[];
  // Beyan formu okulun TÜM sınıflarını ister (bkz. OgretmenPanel propu).
  atanabilirSiniflar?: SinifSatiri[];
  dersProgramiSatirlari: DersProgramiSatiri[];
  okulNobetleri: OkulNobeti[]; yurtNobetGorevleri: YurtNobetGorevi[]; yurtlu: boolean;
  nobetDevirOgretmenleri: { id: string; ad: string; brans: string }[]; dershaneMi: boolean;
}) {
  type Sekme = "ders" | "takvim" | "sosyal" | "yazili";
  const sekmeler: { id: Sekme; ad: string }[] = [
    ...(role === "ogretmen" ? [{ id: "ders" as const, ad: "Derslerim" }] : []),
    { id: "takvim", ad: "Takvim" },
    { id: "sosyal", ad: "Görevler" },
    ...(role === "ogretmen" ? [{ id: "yazili" as const, ad: "Yazılı Analizi" }] : []),
  ];
  // Açık sekme adreste (?sekme=) tutulur: yazılı raporundan "Geri" ile
  // dönünce varsayılan sekmeye (Derslerim) düşmesin. replaceState sunucuya
  // gitmeden adresi günceller (Next docs: linking-and-navigating).
  const searchParams = useSearchParams();
  const adrestekiSekme = sekmeler.find((s) => s.id === searchParams.get("sekme"))?.id;
  const [sekme, setSekme] = useState<Sekme>(adrestekiSekme ?? (role === "ogretmen" ? "ders" : "takvim"));
  const sekmeSec = (id: Sekme) => {
    setSekme(id);
    const params = new URLSearchParams(window.location.search);
    params.set("sekme", id);
    window.history.replaceState(null, "", `?${params.toString()}`);
  };
  const yaziliSiniflari = siniflar.map((s) => ({ id: s.id, ad: `${s.seviye}-${s.sube}` }));
  const yaziliDersleri = Array.from(new Set(dersler.map((ders) => ders.ders))).sort((a, b) => a.localeCompare(b, "tr"));
  return <section id="takvim" className="sfec-section sfec-fade rounded-3xl p-4 sm:p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><div className="grid h-8 w-8 place-items-center rounded-full" style={{ background: MINT_BG }}><CalendarPlus size={15} color={MINT}/></div><h1 className="text-xl font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Okul İşlemleri</h1></div><div className="flex max-w-full gap-1 overflow-x-auto rounded-2xl p-1" style={{ background: BG0, border: `1px solid ${BORDER}` }}>{sekmeler.map(s => <button key={s.id} type="button" onClick={() => sekmeSec(s.id)} className="shrink-0 rounded-xl px-3 py-2 text-xs font-bold" style={{ background: sekme === s.id ? MINT : "transparent", color: sekme === s.id ? MINT_ON : TEXT_MUTED }}>{s.ad}</button>)}</div></div>
    {sekme === "takvim" && <Takvim yurtNobetleri={yurtlu ? yurtNobetGorevleri : []} okulNobetleri={okulNobetleri}/>}
    {sekme === "ders" && role === "ogretmen" && <DerslerimBolumu dersler={dersler} siniflar={atanabilirSiniflar ?? siniflar} dersProgramiSatirlari={dersProgramiSatirlari} okulNobetleri={okulNobetleri} yurtNobetGorevleri={yurtNobetGorevleri} nobetDevirOgretmenleri={nobetDevirOgretmenleri} dershaneMi={dershaneMi} yurtlu={yurtlu}/>}
    {sekme === "sosyal" && <SosyalEtkinlikler/>}
    {sekme === "yazili" && role === "ogretmen" && <YaziliAnaliziSekmesi sinifOptions={yaziliSiniflari} dersOptions={yaziliDersleri}/>}
  </section>;
}

function OgrenciAylikProgrami({ ogrenciAdi, program, sinifId }: { ogrenciAdi?: string | null; program?: OgrenciProgramSatiri[] | null; sinifId?: string | null }) {
  const router = useRouter();
  const [ay, setAy] = useState(bugununTarihiTR().slice(0, 7));
  const [seciliGun, setSeciliGun] = useState<string | null>(null);
  const [ortadakiGun, setOrtadakiGun] = useState(bugununTarihiTR());
  const mobilAkisRef = useRef<HTMLDivElement>(null);
  const [yil, ayNo] = ay.split("-").map(Number);
  const ilk = `${ay}-01`;
  const bos = (new Date(`${ilk}T12:00:00`).getDay() + 6) % 7;
  const sonGun = new Date(yil, ayNo, 0).getDate();
  const gunler = [
    ...Array.from({ length: bos }, (_, i) => { const d = new Date(yil, ayNo - 1, 1 - bos + i); return d.toISOString().slice(0, 10); }),
    ...Array.from({ length: sonGun }, (_, i) => `${ay}-${String(i + 1).padStart(2, "0")}`),
  ];
  while (gunler.length % 7) { const d = new Date(`${gunler.at(-1)}T12:00:00`); d.setDate(d.getDate() + 1); gunler.push(d.toISOString().slice(0, 10)); }
  const degistir = (yon: number) => {
    const d = new Date(yil, ayNo - 1 + yon, 1);
    const yeniAy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    setSeciliGun(null);
    setOrtadakiGun(`${yeniAy}-01`);
    setAy(yeniAy);
  };
  const buguneGit = () => {
    const bugun = bugununTarihiTR();
    setSeciliGun(null);
    setOrtadakiGun(bugun);
    setAy(bugun.slice(0, 7));
  };
  const map = new Map<string, OgrenciProgramSatiri[]>();
  for (const p of program ?? []) if (p.ogrenci_tarih) map.set(p.ogrenci_tarih, [...(map.get(p.ogrenci_tarih) ?? []), p]);

  useEffect(() => {
    const hedef = gunler.includes(bugununTarihiTR()) ? bugununTarihiTR() : `${ay}-01`;
    const kimlik = window.requestAnimationFrame(() => {
      mobilAkisRef.current?.querySelector<HTMLElement>(`[data-program-gunu="${hedef}"]`)?.scrollIntoView({ inline: "center", block: "nearest" });
    });
    return () => window.cancelAnimationFrame(kimlik);
  // Ay değiştiğinde oluşturulan gün dizisi de yenilenir; ay bağımlılığı yeterlidir.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ay]);

  function mobilOrtayiBul() {
    const alan = mobilAkisRef.current;
    if (!alan) return;
    const orta = alan.getBoundingClientRect().left + alan.clientWidth / 2;
    let enYakin = { gun: ortadakiGun, fark: Number.POSITIVE_INFINITY };
    for (const eleman of alan.querySelectorAll<HTMLElement>("[data-program-gunu]")) {
      const kutu = eleman.getBoundingClientRect();
      const fark = Math.abs(kutu.left + kutu.width / 2 - orta);
      if (fark < enYakin.fark) enYakin = { gun: eleman.dataset.programGunu ?? ortadakiGun, fark };
    }
    if (enYakin.gun !== ortadakiGun) setOrtadakiGun(enYakin.gun);
  }

  const gunIcerigi = (g: string, ayrintili = false) => {
    const kayitlar = (map.get(g) ?? []).sort((a, b) => (a.ogrenci_baslangic_saat ?? "").localeCompare(b.ogrenci_baslangic_saat ?? ""));
    const gorunenler = ayrintili ? kayitlar : kayitlar.slice(0, 2);
    return <>
      <div className="space-y-1">{gorunenler.map(p => <div key={p.id} className="overflow-hidden rounded-lg px-2 py-1.5 text-[11px] leading-4" style={{ background: BG1_ALT, border: `1px solid ${BORDER_STRONG}`, color: TEXT }}><strong className="block truncate">{p.gorevler?.ders ?? "Program"}</strong>{p.ogrenci_baslangic_saat && <span className="block truncate" style={{ color: MINT }}>{p.ogrenci_baslangic_saat.slice(0, 5)}{p.ogrenci_bitis_saat ? `–${p.ogrenci_bitis_saat.slice(0, 5)}` : ""}</span>}{p.gorevler?.konu && <span className={`block ${ayrintili ? "break-words" : "truncate"}`} style={{ color: TEXT_MUTED }}>{p.gorevler.konu}</span>}</div>)}</div>
      {!ayrintili && kayitlar.length > 2 && <span className="mt-1 block text-[10px] font-bold" style={{ color: MINT }}>+{kayitlar.length - 2} kayıt · Günü aç</span>}
      {ayrintili && kayitlar.length === 0 && <p className="py-8 text-center text-sm" style={{ color: TEXT_MUTED }}>Bu gün için program yok.</p>}
    </>;
  };

  const ogrenciListesineDon = () => router.push(`/dashboard?bolum=ozet${sinifId ? `&sinif=${encodeURIComponent(sinifId)}` : ""}`);
  const listeyeDonButonu = <button type="button" onClick={ogrenciListesineDon} className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold" style={{ border: `1px solid ${BORDER_STRONG}`, color: TEXT }}><ChevronLeft size={15}/>Öğrenci listesine dön</button>;

  if (program === null) return <div className="rounded-3xl p-6" style={{ background: BG1, border: `2px solid ${BORDER}` }}><div className="mb-5">{listeyeDonButonu}</div><p className="text-center text-sm font-semibold" style={{ color: BLUSH }}>Yalnızca sınıf öğretmeni kendi sınıfındaki öğrencilerin programını görüntüleyebilir.</p></div>;
  return <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
    <div className="mb-3">{listeyeDonButonu}</div>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-lg font-extrabold" style={{ color: TEXT }}>{ogrenciAdi ?? "Öğrenci"} · {seciliGun ? "Günlük program" : "Aylık program"}</h1><p className="text-xs" style={{ color: TEXT_MUTED }}>{seciliGun ? new Date(`${seciliGun}T12:00:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : "Öğrencinin “Program yap” alanındaki aylık görünümü."}</p></div>{seciliGun ? <button type="button" onClick={() => setSeciliGun(null)} className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold" style={{ border: `1px solid ${BORDER_STRONG}`, color: TEXT }}><ChevronLeft size={15}/>Aylık takvime dön</button> : <div className="flex items-center gap-2"><button aria-label="Önceki ay" onClick={() => degistir(-1)} className="grid h-9 w-9 place-items-center rounded-full" style={{ border: `1px solid ${BORDER_STRONG}` }}><ChevronLeft size={16}/></button><button onClick={buguneGit} className="min-w-36 text-sm font-extrabold" style={{ color: TEXT }}>{new Date(`${ilk}T12:00:00`).toLocaleDateString("tr-TR", { month: "long", year: "numeric" })}</button><button aria-label="Sonraki ay" onClick={() => degistir(1)} className="grid h-9 w-9 place-items-center rounded-full" style={{ border: `1px solid ${BORDER_STRONG}` }}><ChevronRight size={16}/></button></div>}</div>
    {seciliGun ? <div className="rounded-2xl p-3" style={{ background: BG0, border: `1px solid ${BORDER}` }}>{gunIcerigi(seciliGun, true)}</div> : <>
      <div className="hidden grid-cols-7 gap-1 sm:grid">{["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].map(g => <div key={g} className="py-2 text-center text-xs font-bold" style={{ color: TEXT_MUTED }}>{g}</div>)}{gunler.map(g => <button type="button" key={g} onClick={() => setSeciliGun(g)} className="h-32 min-w-0 overflow-hidden rounded-xl p-2 text-left align-top" style={{ background: g === bugununTarihiTR() ? MINT_BG : BG0, border: `1px solid ${BORDER}`, opacity: g.startsWith(ay) ? 1 : .35 }} aria-label={`${g} gününün programını aç`}><div className="mb-1 text-xs font-bold" style={{ color: TEXT }}>{Number(g.slice(-2))}</div>{gunIcerigi(g)}</button>)}</div>
      <div ref={mobilAkisRef} onScroll={mobilOrtayiBul} className="sfec-mobil-aylik-akis sm:hidden" aria-label="Aylık program günleri">{gunler.filter(g => g.startsWith(ay)).map(g => <button type="button" key={g} data-program-gunu={g} onClick={() => setSeciliGun(g)} className={`sfec-mobil-aylik-gun ${g === ortadakiGun ? "sfec-mobil-aylik-gun--aktif" : ""}`} style={{ background: g === bugununTarihiTR() ? MINT_BG : BG0, border: `1px solid ${g === ortadakiGun ? MINT : BORDER}` }}><span className="mb-3 block text-center text-xs font-bold" style={{ color: TEXT }}>{new Date(`${g}T12:00:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long" })}</span>{gunIcerigi(g)}</button>)}</div>
      <p className="mt-2 text-center text-[10px] sm:hidden" style={{ color: TEXT_MUTED }}>Günler arasında kaydırın. Ortadaki güne dokunarak günlük görünümü açın.</p>
    </>}
  </section>;
}

function DerslerimBolumu({ dersler, siniflar, dersProgramiSatirlari, okulNobetleri, yurtNobetGorevleri, nobetDevirOgretmenleri, dershaneMi, yurtlu }: {
  dersler: OgretmenDersiSatiri[];
  siniflar: SinifSatiri[];
  dersProgramiSatirlari: DersProgramiSatiri[];
  okulNobetleri: OkulNobeti[];
  yurtNobetGorevleri: YurtNobetGorevi[];
  nobetDevirOgretmenleri: { id: string; ad: string; brans: string }[];
  dershaneMi: boolean;
  yurtlu: boolean;
}) {
  const [sinifId, setSinifId] = useState(siniflar[0]?.id ?? "");
  // "Ders Programım" branş listesi SEÇİLEN SINIFIN kademesinden gelir
  // (08.10.2026 ortaokul taraması): burada doğrudan BRANS_LISTESI (lise)
  // kullanılıyordu, yani ortaokul öğretmeni kendi ders atamasını yaparken
  // Fizik/Kimya/Biyoloji/Felsefe görüyordu.
  //
  // Bu yalnız görsel bir hata DEĞİLDİ: ogretmen_dersleri.ders aşağı akıyor —
  // "Ödev ver"deki atanmış dersler, onay yönlendirmesi ve yardım isteği
  // yönlendirmesi bundan besleniyor; yanlış branş doğru çalışan ortaokul
  // akışlarını bozardı.
  //
  // Karar SINIFTAN türetiliyor, kurumdan değil: "ikisi" okulunda aynı form
  // hem 5-A hem 11-B için açılabiliyor.
  const [secilenDers, setSecilenDers] = useState<string>("");
  const [hata, setHata] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [silinenler, setSilinenler] = useState<Set<string>>(new Set());

  function ekle(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    startTransition(async () => {
      const res = await ogretmenDersEkle(sinifId, ders);
      if (res.error) setHata(res.error);
    });
  }

  function sil(id: string) {
    setHata(null);
    startTransition(async () => {
      const res = await ogretmenDersSil(id);
      if (res.error) setHata(res.error);
      else setSilinenler((s) => new Set(s).add(id));
    });
  }

  // Türetilmiş değer — effect içinde setState lint kuralına takılmasın ve
  // sınıf değişince seçim kendiliğinden geçerli listeye oturaklansın.
  const bransSecenekleri = panelBransListesi(
    dershaneMi ? "dershane" : "okul",
    // İlkokul sınıfı ortaokul branş listesini kullanır (Sınıf Öğretmeni orada).
    ((k) => (k === "ilkokul" ? "ortaokul" : k))(kademeBul(siniflar.find((s) => s.id === sinifId)?.seviye)),
  );
  const ders = bransSecenekleri.includes(secilenDers) ? secilenDers : bransSecenekleri[0];

  const gosterilecekler = dersler.filter((d) => !silinenler.has(d.id));

  return (
    <div className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-4">
        <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: MINT_BG }}>
          <BookMarked size={13} color={MINT} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Ders Programım</span>
      </div>

      {/* Ders Programı (2026-08-25 kullanıcı isteği) — salt-okunur, admin/
          dershane müdürü elle doldurur. Öğretmen sadece kendi haftalık
          programını görür. */}
      <DersProgramiGrid gunler={programGunleri(dershaneMi)} satirlar={dersProgramiSatirlari} nobetler={okulNobetleri} />

      {/* Yurt nöbetleri okulun yüklediği belletmen listesinden gelir; eski
          elle doldurulan 2×6'lık defter kaldırıldı (18.09.2026). Takvime
          geçmiş nöbetler de gider, burada yalnızca bugünden sonrası. */}
      {!dershaneMi && yurtlu && (
        <YurtNobetlerimKutusu
          yurtNobetleri={yurtNobetGorevleri.filter((n) => n.tarih >= bugununTarihiTR())}
          ogretmenler={nobetDevirOgretmenleri}
        />
      )}

      <div className="mt-6 border-t pt-5" style={{ borderColor: BORDER }}>
        <h2 style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="mb-4 text-[15px] font-bold">Girdiğim Sınıflar ve Derslerim</h2>

        {gosterilecekler.length === 0 ? (
          <p style={{ color: TEXT_MUTED }} className="text-sm mb-3">Henüz eklenmiş bir branş dersiniz yok.</p>
        ) : (
          <div className="flex flex-wrap gap-2 mb-4">
            {gosterilecekler.map((d) => (
              <div key={d.id} className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: BG1_ALT, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
                {d.sinifAdi} · {d.ders}
                <button type="button" onClick={() => sil(d.id)} disabled={pending} title="Kaldır" className="sfec-btn disabled:opacity-60">
                  <X size={12} color={TEXT_MUTED} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={ekle} className="flex flex-wrap items-end gap-2.5">
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Sınıf</span>
            <select value={sinifId} onChange={(e) => setSinifId(e.target.value)}
              className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
              {siniflar.map((s) => <option key={s.id} value={s.id}>{s.seviye}-{s.sube}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Ders</span>
            <select value={ders} onChange={(e) => setSecilenDers(e.target.value)}
              className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
              {bransSecenekleri.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <button type="submit" disabled={pending || !sinifId}
            className="sfec-btn flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full disabled:opacity-60"
            style={{ background: MINT, color: MINT_ON }}>
            <Plus size={13} /> {pending ? "Ekleniyor..." : "Ekle"}
          </button>
          {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
        </form>
      </div>
    </div>
  );
}

// Seviye seçenekleri kurumun kademesine göre daralır (kullanıcı isteği
// 01.10.2026: "ortaokulda boş yere 9-12 gözükmesin"). Kademe verilmezse
// eskisi gibi lise seviyeleri gelir.
export function SinifEkleFormu({ schoolId, kademe }: { schoolId: string; kademe?: KurumKademesi }) {
  const seviyeler = kurumSeviyeleri(kademe);
  const [seciliSeviye, setSeviye] = useState<SinifSeviyesi>(seviyeler[0] as SinifSeviyesi);
  // HATA (16.10.2026): kurum değişince seçim eski kurumun düzeyinde ("9")
  // kalıyordu; listede 1-8 görünürken arkada 9 gönderiliyor, ortaokulda 9-A
  // açılıyordu. Seçim listede yoksa ilk geçerli düzey kullanılır.
  const seviye = (seviyeler.includes(seciliSeviye) ? seciliSeviye : seviyeler[0]) as SinifSeviyesi;
  const [sube, setSube] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function ekle(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    setBasari(null);
    if (!sube.trim()) return setHata("Şube adı girin (örn. E).");
    startTransition(async () => {
      const res = await sinifEkle(schoolId, seviye, sube);
      if (res.error) setHata(res.error);
      else {
        setBasari(`${seviye}-${sube.trim().toUpperCase()} eklendi.`);
        setSube("");
      }
    });
  }

  return (
    <form onSubmit={ekle} className="flex flex-wrap items-end gap-2.5">
      <label className="flex flex-col gap-1">
        <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Seviye</span>
        <select value={seviye} onChange={(e) => setSeviye(e.target.value as SinifSeviyesi)}
          className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
          {seviyeler.map((sv: string) => <option key={sv} value={sv}>{sv}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Şube</span>
        <input value={sube} onChange={(e) => setSube(e.target.value)} placeholder="örn. E" maxLength={2}
          className="text-sm px-2.5 py-1.5 rounded-xl outline-none w-20" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
      </label>
      <button type="submit" disabled={pending}
        className="sfec-btn flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full disabled:opacity-60"
        style={{ background: MINT, color: MINT_ON }}>
        <Plus size={13} /> {pending ? "Ekleniyor..." : "Sınıf ekle"}
      </button>
      {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
      {basari && <div style={{ color: MINT }} className="text-xs font-semibold">{basari}</div>}
    </form>
  );
}

// Görev ver / toplu görev — tek bir form: bir veya birden çok öğrenci
// (checkbox ile, "Tümünü seç" toplu görev karşılığı) seçilip aynı görev
// hepsine birden atanıyor. Öğrenci tarafında bu görev, ilgili mevcut veri
// giriş formundan (Konu/Soru/Deneme) tamamlanıyor (bkz. Gorevlerim.tsx).
export function GorevVerBolumu({ ogrenciler, kayitsizOgrenciler = [], konuOnerileri, topluSiniflar = [], sinifSeviyesi, kademe, gorevVerEylemi = gorevVer }: {
  ogrenciler: OgrenciSatiri[]; konuOnerileri: { ders: string; konu: string; seviye?: string | null; ustKonu?: string }[];
  // Sisteme üye olmamış öğrenciler: ödev 10 gün saklanır, üye olurlarsa eklenir (migration 0179).
  kayitsizOgrenciler?: KayitsizOgrenciSatiri[];
  // Ortaokulda ders listesi LISE brans listesinden gelmez; konu havuzunun
  // kendi ders adlari kullanilir (kullanici bildirimi 02.10.2026).
  kademe?: "ortaokul" | "lise" | "ikisi" | null;
  topluSiniflar?: OgretmenDersiSatiri[];
  sinifSeviyesi?: string;
  // Dershane rehberi kendi yetki kontrolüyle ödev verir (bkz. rehber-ogrenci-actions.ts rehberGorevVer).
  gorevVerEylemi?: (input: Parameters<typeof gorevVer>[0]) => Promise<{ error: string | null; ogrenciSayisi?: number; bekleyenSayisi?: number }>;
}) {
  const [secili, setSecili] = useState<Set<string>>(new Set());
  const [seciliKayitsiz, setSeciliKayitsiz] = useState<Set<string>>(new Set());
  const [tur, setTur] = useState<GorevTuru>("soru");
  const [ders, setDers] = useState<string>(topluSiniflar[0]?.ders ?? konuOnerileri[0]?.ders ?? BRANS_LISTESI[0]);
  // Öğretmen aynı derse birden fazla sınıfta giriyorsa form toplu modda
  // açılır; yüzlerce öğrenciyi listelemek yerine yalnız sınıflar özetlenir.
  // İsterse kutunun işaretini kaldırıp mevcut sınıftan öğrenci seçebilir.
  const [tumSiniflaraGonder, setTumSiniflaraGonder] = useState(true);
  // Sınıf sınıf gönderim (öğretmen geri bildirimi 04.11.2026: "sınıf sınıf ayrı
  // ödev verilemiyor"): derse girilen sınıflardan istenenler seçilir;
  // işaretsiz kalanlara ödev gitmez. null = hepsi seçili.
  const [haricSiniflar, setHaricSiniflar] = useState<Set<string>>(new Set());
  const [konu, setKonu] = useState("");
  // İki adımlı konu: ana konu, sonra (varsa) alt başlık. Ödeve yazılan
  // konu: alt başlık seçildiyse alt başlık, değilse ana konu.
  const [anaKonu, setAnaKonu] = useState("");
  const [hedefSoru, setHedefSoru] = useState("");
  const [hedefDakika, setHedefDakika] = useState("");
  const [tarih, setTarih] = useState(bugununTarihiTR);
  const [sonTarih, setSonTarih] = useState("");
  const [baslangicSaat, setBaslangicSaat] = useState("");
  const [bitisSaat, setBitisSaat] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ortaokulMu = kademe === "ortaokul";
  const atananDersler = [...new Set(topluSiniflar.map((sinif) => sinif.ders))];
  const turkDiliAtamasiVar = atananDersler.some((atanan) => atanan === "Türkçe" || atanan === "Edebiyat" || atanan === "Türk Dili ve Edebiyatı");
  // Ortaokulda ders havuzu MUFREDATTAN gelir (Türkçe, Fen Bilimleri, Sosyal
  // Bilgiler…); lise branş listesi hiç karışmaz.
  const havuzDersleri = [...new Set(konuOnerileri.map((k) => k.ders))];
  const dersSecenekleri = ortaokulMu
    // Ortaokulda ders sırası kullanıcı kararından (Türkçe, Matematik, Fen,
    // Sosyal, İngilizce, Din) — Set'in ekleme sırası değil.
    ? [...new Set([...atananDersler, ...havuzDersleri])].sort(ortaokulDersKarsilastir)
    : [...new Set([...atananDersler, ...BRANS_LISTESI])]
      .filter((secenek) => !(secenek === "Türk Dili ve Edebiyatı" && turkDiliAtamasiVar && !atananDersler.includes(secenek)));
  // Ortaokulda branş "Türkçe"; lise adıyla göstermek yanlış olur.
  const dersGorunenAdi = (secenek: string) =>
    !ortaokulMu && (secenek === "Türkçe" || secenek === "Edebiyat") ? "Türk Dili ve Edebiyatı" : secenek;
  const tumuSeciliMi = ogrenciler.length > 0 && secili.size === ogrenciler.length;
  const dersAnahtari = (deger: string) => deger.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
  const uygunSinifMap = new Map<string, OgretmenDersiSatiri>();
  for (const sinif of topluSiniflar) {
    if (dersAnahtari(sinif.ders) === dersAnahtari(ders)) uygunSinifMap.set(sinif.classId, sinif);
  }
  const uygunTopluSiniflar = Array.from(uygunSinifMap.values());
  const topluGonderimMumkun = uygunTopluSiniflar.length >= 1 && ders !== "Genel";
  const topluGonderimAktif = tumSiniflaraGonder && topluGonderimMumkun;
  const seciliTopluSiniflar = uygunTopluSiniflar.filter((sinif) => !haricSiniflar.has(sinif.classId));
  const hedefSeviyeler = new Set((topluGonderimAktif ? seciliTopluSiniflar.map((sinif) => sinif.sinifAdi.match(/^\d+/)?.[0]) : [sinifSeviyesi]).filter((seviye): seviye is string => !!seviye));
  // Öğretmen branşı lisede tek adla tutuluyor; konu havuzu TYT Türkçe ve
  // AYT Edebiyat başlıklarından oluşuyor.
  const turkDiliDersiMi = !ortaokulMu && (ders === "Türk Dili ve Edebiyatı" || ders === "Türkçe" || ders === "Edebiyat");
  const dersAdlari = turkDiliDersiMi ? new Set(["Türkçe", "Edebiyat"]) : new Set([ders]);
  // Lisede hedef sınıfın KENDİ konuları ve ALT sınıfların konuları listelenir
  // (10. sınıfa 9. sınıf konusundan tekrar ödevi verilebilir; öğrenci tarafı da
  // aynı kuralı kullanıyor: konuSinifiSecenekleri). Eskiden yalnız tam eşleşen
  // seviye gösteriliyordu: 10-D sınıf öğretmeni "açıortay-kenarortay" (9. sınıf
  // konusu) alt başlığını göremiyordu (öğretmen bildirimi 24.10.2026).
  const enUstHedefSinifi = Math.max(0, ...[...hedefSeviyeler].map(Number).filter(Number.isFinite));
  // 12. sınıfa TYT/AYT, 9-11'e Maarif konuları gelir (bkz. ogretmenOdevKonulari).
  const dersKonulari = ogretmenOdevKonulari(konuOnerileri.filter((k) => dersAdlari.has(k.ders)), [...hedefSeviyeler], ortaokulMu);
  const konuGruplari = odevKonuGruplari(dersKonulari, enUstHedefSinifi);
  const seciliAnaKonu = konuGruplari.flatMap((g) => g.konular).find((k) => k.konu === anaKonu) ?? null;

  // Deneme görevinde "Ders" alanı anlamsız — TYT/AYT birden çok dersi birden
  // kapsıyor, tek bir ders seçmek yanıltıcı. Sadece Branş Denemesi (9-10.
  // sınıf, tek ders) seçilince Ders tekrar anlamlı olduğu için aktifleşiyor.
  // "Konu" alanı deneme türünde bu amaçla "Deneme Türü" seçiciye dönüşüyor —
  // bu yüzden görsel sırada da Deneme Türü, Ders'ten ÖNCE geliyor (Ders'in
  // aktif/pasif durumunu o belirliyor).
  const dersPasif = tur === "deneme" && konu !== "BRANS";

  function turDegistir(yeni: GorevTuru) {
    setTur(yeni);
    setKonu("");
    setAnaKonu("");
    if (yeni === "deneme") setDers("Genel");
    else if (ders === "Genel") setDers(dersSecenekleri[0] ?? BRANS_LISTESI[0]);
  }

  function denemeTuruDegistir(yeni: string) {
    setKonu(yeni);
    setDers(yeni === "BRANS" ? (dersSecenekleri[0] ?? BRANS_LISTESI[0]) : "Genel");
  }

  function dersDegistir(yeni: string) {
    setDers(yeni);
    setKonu("");
    setAnaKonu("");
    setHaricSiniflar(new Set());
  }

  function sinifToggle(classId: string) {
    setHaricSiniflar((s) => {
      const yeni = new Set(s);
      if (yeni.has(classId)) yeni.delete(classId); else yeni.add(classId);
      return yeni;
    });
  }

  function ogrenciToggle(id: string) {
    setSecili((s) => {
      const yeni = new Set(s);
      if (yeni.has(id)) yeni.delete(id); else yeni.add(id);
      return yeni;
    });
  }

  function tumunuSecToggle() {
    setSecili(tumuSeciliMi ? new Set() : new Set(ogrenciler.map((o) => o.id)));
  }

  function kayitsizToggle(id: string) {
    setSeciliKayitsiz((s) => {
      const yeni = new Set(s);
      if (yeni.has(id)) yeni.delete(id); else yeni.add(id);
      return yeni;
    });
  }

  const tumuKayitsizSeciliMi = kayitsizOgrenciler.length > 0 && seciliKayitsiz.size === kayitsizOgrenciler.length;

  function gonder(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    setBasari(null);
    if (topluGonderimAktif && seciliTopluSiniflar.length === 0) return setHata("En az bir sınıf seçin.");
    if (!topluGonderimAktif && secili.size === 0 && seciliKayitsiz.size === 0) return setHata("En az bir öğrenci seçin.");
    if (!ders.trim()) return setHata("Ders seçin.");
    startTransition(async () => {
      const res = await gorevVerEylemi({
        studentIds: topluGonderimAktif ? [] : Array.from(secili),
        classIds: topluGonderimAktif ? seciliTopluSiniflar.map((sinif) => sinif.classId) : undefined,
        listeOgrenciIds: topluGonderimAktif || seciliKayitsiz.size === 0 ? undefined : Array.from(seciliKayitsiz),
        tur, ders, konu: konu || undefined,
        hedefSoruSayisi: hedefSoru ? Number(hedefSoru) : undefined,
        hedefDakika: hedefDakika ? Number(hedefDakika) : undefined,
        tarih, sonTarih: sonTarih || undefined,
        baslangicSaat: baslangicSaat || undefined, bitisSaat: bitisSaat || undefined,
        aciklama: aciklama || undefined,
      });
      if (res.error) setHata(res.error);
      else {
        const ogrenciSayisi = res.ogrenciSayisi ?? secili.size;
        const bekleyenNotu = res.bekleyenSayisi ? ` ${res.bekleyenSayisi} öğrenci sisteme kayıtlı değil: ödev ${ON_KAYIT_BEKLEME_GUNU} gün saklanır, bu sürede üye olurlarsa ödevlerine eklenir.` : "";
        setBasari(`Görev ${ogrenciSayisi} öğrenciye verildi.${bekleyenNotu}`);
        setSeciliKayitsiz(new Set());
        setKonu(""); setAnaKonu(""); setHedefSoru(""); setHedefDakika(""); setSonTarih(""); setBaslangicSaat(""); setBitisSaat(""); setAciklama("");
      }
    });
  }

  return (
    <div className="sfec-section sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2 mb-4">
        <div className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: MINT_BG }}>
          <CalendarPlus size={13} color={MINT} />
        </div>
        <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">Ödev ver</span>
      </div>

      <form onSubmit={gonder} className="flex flex-col gap-3">
        {topluGonderimMumkun ? (
          <div className="flex flex-col gap-2 rounded-2xl p-3" style={{ background: tumSiniflaraGonder ? MINT_BG : BG1_ALT, border: `2px solid ${tumSiniflaraGonder ? MINT : BORDER}` }}>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Kime verilecek">
              {([[true, "Sınıf sınıf ver"], [false, "Öğrenci seçerek ver"]] as const).map(([deger, ad]) => (
                <button key={ad} type="button" role="radio" aria-checked={tumSiniflaraGonder === deger} onClick={() => setTumSiniflaraGonder(deger)}
                  className="sfec-btn rounded-full px-3 py-1.5 text-xs font-bold"
                  style={tumSiniflaraGonder === deger ? { background: MINT, color: MINT_ON, border: `2px solid ${MINT}` } : { background: BG1, color: TEXT, border: `2px solid ${BORDER_STRONG}` }}>
                  {ad}
                </button>
              ))}
            </div>
            {tumSiniflaraGonder ? (
              <>
                <div className="flex flex-wrap gap-2" aria-label="Sınıflar">
                  {uygunTopluSiniflar.map((sinif) => {
                    const sinifSecili = !haricSiniflar.has(sinif.classId);
                    return (
                      <button key={sinif.classId} type="button" aria-pressed={sinifSecili} onClick={() => sinifToggle(sinif.classId)}
                        className="sfec-btn inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold"
                        style={sinifSecili ? { background: MINT, color: MINT_ON, border: `2px solid ${MINT}` } : { background: BG1, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                        {sinifSecili && <Check size={11} />} {sinif.sinifAdi}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px]" style={{ color: TEXT_MUTED }}>
                  Seçili {seciliTopluSiniflar.length} sınıfın bütün öğrencilerine verilir; işaretini kaldırdığınız sınıfa gitmez. Sisteme kayıtlı olmayanlar için ödev {ON_KAYIT_BEKLEME_GUNU} gün saklanır.
                </span>
              </>
            ) : (
              <span className="text-[11px]" style={{ color: TEXT_MUTED }}>Öğrencileri, en üstte seçtiğiniz sınıfın listesinden işaretleyin.</span>
            )}
          </div>
        ) : ders !== "Genel" && (
          <p className="rounded-2xl p-3 text-[11px]" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER}` }}>
            Bu derse girdiğiniz sınıflar tanımlı değil; şu an yalnız en üstte seçili sınıftan öğrenci seçebilirsiniz. Sınıf sınıf ödev vermek için girdiğiniz sınıfları{" "}
            <Link href="/dashboard/takvim?sekme=ders" className="font-bold underline" style={{ color: TEXT }}>Okul İşlemleri → Derslerim</Link>{" "}bölümünden ekleyin.
          </p>
        )}

        {!topluGonderimAktif && <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Öğrenciler</span>
            <button type="button" onClick={tumunuSecToggle}
              className="sfec-btn text-[10px] font-bold px-2 py-1 rounded-full" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
              {tumuSeciliMi ? "Seçimi kaldır" : "Tümünü seç (toplu görev)"}
            </button>
          </div>
          <div className="sfec-ogrenci-listesi max-h-40 overflow-y-auto">
            {ogrenciler.map((o) => {
              const isSecili = secili.has(o.id);
              return (
                <button key={o.id} type="button" onClick={() => ogrenciToggle(o.id)}
                  className="sfec-btn sfec-ogrenci-satiri flex items-center gap-1.5 px-2 py-2 text-left text-xs font-semibold"
                  style={{ background: isSecili ? MINT : "transparent", color: isSecili ? MINT_ON : TEXT }}>
                  {isSecili && <Check size={11} className="shrink-0" />} <span className="truncate">{o.ad}</span>
                </button>
              );
            })}
          </div>
          {kayitsizOgrenciler.length > 0 && (
            <div className="mt-2 flex flex-col gap-1.5 rounded-2xl p-2.5" style={{ border: `2px dashed ${BORDER_STRONG}` }}>
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">{ON_KAYIT_ETIKETI} ({kayitsizOgrenciler.length})</span>
                <button type="button" onClick={() => setSeciliKayitsiz(tumuKayitsizSeciliMi ? new Set() : new Set(kayitsizOgrenciler.map((k) => k.id)))}
                  className="sfec-btn text-[10px] font-bold px-2 py-1 rounded-full" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                  {tumuKayitsizSeciliMi ? "Seçimi kaldır" : "Tümünü seç"}
                </button>
              </div>
              <p style={{ color: TEXT_MUTED }} className="text-[11px]">Ödev {ON_KAYIT_BEKLEME_GUNU} gün saklanır; öğrenci bu sürede üye olursa ödevlerine eklenir, olmazsa silinir.</p>
              <div className="sfec-ogrenci-listesi max-h-32 overflow-y-auto">
                {kayitsizOgrenciler.map((k) => {
                  const isSecili = seciliKayitsiz.has(k.id);
                  return (
                    <button key={k.id} type="button" onClick={() => kayitsizToggle(k.id)}
                      className="sfec-btn sfec-ogrenci-satiri flex items-center gap-1.5 px-2 py-2 text-left text-xs font-semibold"
                      style={{ background: isSecili ? MINT : "transparent", color: isSecili ? MINT_ON : TEXT }}>
                      {isSecili && <Check size={11} className="shrink-0" />} <span className="truncate">{k.ad}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>}

        {/* Bulgu 06 — önceden her alan kendi başına ayrı bir çerçeveydi (8-9
            kutu üst üste, "çorba" görünümü). Mantıksal gruplar artık ortak
            bir çerçeve altında toplanıyor: ne çalışılacağı bir arada, ne
            zaman yapılacağı bir arada. */}
        <div className="rounded-2xl p-3 flex flex-col gap-3" style={{ border: `2px solid ${BORDER}` }}>
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-bold uppercase tracking-wide">Ne çalışılacak</span>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Tür</span>
              <select value={tur} onChange={(e) => turDegistir(e.target.value as GorevTuru)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                <option value="konu">Konu Çalışma</option>
                <option value="soru">Soru Çözümü</option>
                <option value="deneme">Deneme</option>
              </select>
            </label>
            {tur === "deneme" ? (
              <label className="flex flex-col gap-1">
                <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Deneme Türü</span>
                <select value={konu} onChange={(e) => denemeTuruDegistir(e.target.value)}
                  className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                  <option value="">Seçiniz</option>
                  <option value="TYT">TYT</option>
                  <option value="AYT">AYT</option>
                  <option value="BRANS">Branş</option>
                </select>
              </label>
            ) : (
              <label className="flex flex-col gap-1">
                <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Ders</span>
                <select value={ders} onChange={(e) => dersDegistir(e.target.value)}
                  className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                  {dersSecenekleri.map((d) => <option key={d} value={d}>{dersGorunenAdi(d)}</option>)}
                </select>
              </label>
            )}
          </div>

          {tur === "deneme" ? (
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Ders{dersPasif ? " (branş denemesinde seçilir)" : ""}</span>
              <select value={ders} disabled={dersPasif} onChange={(e) => dersDegistir(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none disabled:cursor-not-allowed disabled:opacity-50"
                style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                {dersPasif
                  ? <option value="Genel">Genel (deneme geneli)</option>
                  : dersSecenekleri.map((d) => <option key={d} value={d}>{dersGorunenAdi(d)}</option>)}
              </select>
            </label>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Konu (opsiyonel)</span>
                <select value={anaKonu} onChange={(e) => { setAnaKonu(e.target.value); setKonu(e.target.value); }}
                  className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                  <option value="">Seçiniz (opsiyonel)</option>
                  {konuGruplari.map((g) => (
                    <optgroup key={g.baslik} label={g.baslik}>
                      {g.konular.map((k) => <option key={`${g.baslik}-${k.konu}`} value={k.konu}>{k.konu}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              {seciliAnaKonu && seciliAnaKonu.altBasliklar.length > 0 && (
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Alt başlık (opsiyonel)</span>
                  <select value={konu === anaKonu ? "" : konu} onChange={(e) => setKonu(e.target.value || anaKonu)}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }}>
                    <option value="">Konunun tamamı</option>
                    {seciliAnaKonu.altBasliklar.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Kullanıcı isteği (02.10.2026): konunun ALTINDA, konuyu daraltan
              opsiyonel bir alan. Konu listesi müfredattan geliyor ve sabit;
              "sayfa 42-48" ya da "yalnız çift sayılar" gibi daraltmalar bu
              alana yazılıyor. Ayrı kolon AÇILMADI — gorevler.aciklama zaten
              bu iş için vardı, yalnızca formun en altında, konudan kopuk
              duruyordu. Öğrenci bunu görev kartında okuyor. */}
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Öğretmen notu (opsiyonel)</span>
            <input value={aciklama} onChange={(e) => setAciklama(e.target.value)} maxLength={200}
              placeholder="örn. sayfa 42-48 · yalnız çift sayılar · defterden tekrar"
              className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
          </label>

          {tur === "soru" && (
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Hedef soru sayısı (opsiyonel)</span>
              <input type="number" min={1} value={hedefSoru} onChange={(e) => setHedefSoru(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
          )}
          {tur === "konu" && (
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Hedef süre, dk (opsiyonel)</span>
              <input type="number" min={1} value={hedefDakika} onChange={(e) => setHedefDakika(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
          )}
        </div>

        <div className="rounded-2xl p-3 flex flex-col gap-3" style={{ border: `2px solid ${BORDER}` }}>
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-bold uppercase tracking-wide">Ne zaman</span>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Tarih</span>
              <input type="date" value={tarih} onChange={(e) => setTarih(e.target.value)} required
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Son tarih (opsiyonel)</span>
              <input type="date" min={tarih} value={sonTarih} onChange={(e) => setSonTarih(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Başlangıç saati (opsiyonel)</span>
              <input type="time" value={baslangicSaat} onChange={(e) => setBaslangicSaat(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Bitiş saati (opsiyonel)</span>
              <input type="time" value={bitisSaat} onChange={(e) => setBitisSaat(e.target.value)}
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG1_ALT, color: TEXT }} />
            </label>
          </div>
        </div>

        {/* Eski "Açıklama" alanı buradan KALDIRILDI: aynı alan artık konunun
            hemen altında duruyor (kullanıcı isteği 02.10.2026). İki yerde
            durması aynı veriyi iki kez soruyor gibi görünürdü. */}

        {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
        {basari && <div style={{ color: MINT }} className="text-xs font-semibold">{basari}</div>}
        <button type="submit" disabled={pending}
          className="sfec-btn text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
          {pending ? "Gönderiliyor..." : topluGonderimAktif ? `Seçili sınıflara ödev ver (${seciliTopluSiniflar.length} sınıf)` : `Ödev ver${secili.size > 1 ? ` (${secili.size} öğrenci)` : ""}`}
        </button>
      </form>
    </div>
  );
}
