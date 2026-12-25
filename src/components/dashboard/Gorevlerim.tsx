"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, BookOpen, PenLine, ClipboardList, X, Clock, Plus, CalendarDays, Rows3, Eraser, Printer, Trash2 } from "lucide-react";
import { BG0, BG1, BG1_ALT, BLUSH, BLUSH_BG, BORDER, BORDER_STRONG, BUTTER, BUTTER_BG, MINT, MINT_BG, MINT_ON, PEACH, PEACH_BG, TEXT, TEXT_MUTED } from "@/lib/theme";
import { GOREV_TURU_ETIKET, GOREV_DURUMU_ETIKET } from "@/lib/types";
import { haftayiTemizle, programKaleminiSil } from "@/app/dashboard/oto-program-actions";
import type { GorevTuru, GorevDurumu, AytAlan } from "@/lib/types";
import { KonuCalismaForm, SoruCozumuForm, DenemeForm } from "@/components/dashboard/OgrenciVeriGirisi";
import { MaskotKonusmaBalonu } from "@/components/dashboard/MaskotKonusmaBalonu";
import { planEkle, gorevProgramaEkle } from "@/app/dashboard/gorev-actions";
import { rehberProgramEkle } from "@/app/dashboard/rehber-ogrenci-actions";
import { bugununTarihiTR, tarihEkle } from "@/lib/tarih";
import { saatiDakikayaCevir } from "@/lib/saat-araligi";
import { SefuOtoProgramModal } from "@/components/dashboard/SefuOtoProgramModal";

export interface GorevSatiri {
  atamaId: string;
  tur: GorevTuru;
  ders: string;
  konu: string | null;
  hedefSoruSayisi: number | null;
  hedefDakika: number | null;
  tarih: string;
  sonTarih: string;
  baslangicSaat: string | null;
  bitisSaat: string | null;
  aciklama: string | null;
  durum: GorevDurumu;
  kaynak: "gorev" | "plan";
  // Program Yap (27.08.2026) — bkz. gorev-actions.ts gorevProgramaEkle.
  // kaynak='plan' satırlar oluşturulduğu anda hep true'dur; kaynak='gorev'
  // satırlar öğrenci "Programa ekle" demeden false kalır (sadece
  // Görevlerim'de görünür, Program Yap'ın haftalık çizelgesinde değil).
  programaEklendiMi: boolean;
}

type TakvimGorunumu = "gorevler" | "planlar";

const TUR_IKON: Record<GorevTuru, typeof BookOpen> = { konu: BookOpen, soru: PenLine, deneme: ClipboardList };
const DURUM_RENK: Record<GorevDurumu, { bg: string; renk: string }> = {
  bekliyor: { bg: PEACH_BG, renk: PEACH },
  tamamlandi: { bg: MINT_BG, renk: MINT },
  tamamlanmadi: { bg: BLUSH_BG, renk: BLUSH },
};
const SAAT_YUKSEKLIGI = 56;
const GUN_YUKSEKLIGI = SAAT_YUKSEKLIGI * 24;
const CIZELGE_BASLANGIC_DAKIKA = 5 * 60;

function cizelgedekiDakika(saat: string | null) {
  const dakika = saatiDakikayaCevir(saat);
  if (dakika === null) return null;
  return dakika >= CIZELGE_BASLANGIC_DAKIKA
    ? dakika - CIZELGE_BASLANGIC_DAKIKA
    : dakika + (24 * 60 - CIZELGE_BASLANGIC_DAKIKA);
}

function gunAdi(tarihISO: string) {
  return new Date(`${tarihISO}T00:00:00`).toLocaleDateString("tr-TR", { weekday: "short" });
}
function gunSayisi(tarihISO: string) {
  return new Date(`${tarihISO}T00:00:00`).getDate();
}
function uzunTarih(tarihISO: string) {
  return new Date(`${tarihISO}T00:00:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
}

// Haftalık görev takvimi — mobilde tek günlük kart listesi + üstte yatay
// kaydırılabilir gün şeridi (7 sütunlu masaüstü tablo yerine, dar ekranda da
// aynı, tek bir düzen). Görev tamamlama, AYRI bir form değil — ilgili mevcut
// veri giriş formu (Konu/Soru/Deneme) bir modal içinde açılıp gorevAtamaId
// ile ilişkilendiriliyor; böylece rozet/analiz sistemleri görev kaynaklı
// girişleri de otomatik sayıyor (bkz. yenilikler_1.txt §5, Faz 3 planı).
export function Gorevlerim({ gorevler, gorunum, haftaBaslangic, aytAlan, sinifSeviyesi, dersListesi, konuOnerileri, konuSayaclari, gerekYokListesi }: {
  gorevler: GorevSatiri[];
  gorunum: TakvimGorunumu;
  haftaBaslangic: string;
  aytAlan: AytAlan;
  // Deneme tamamlama formunda (DenemeForm) TYT/AYT/Branş erişilebilirliği
  // için — 9-10-11-12 tam ayrımı gerekiyor (bkz. OgrenciVeriGirisi.tsx
  // DenemeForm, kullanıcı isteği 24.08.2026).
  sinifSeviyesi?: string | null;
  dersListesi: string[];
  konuOnerileri: { ders: string; konu: string; seviye?: string | null; ustKonu?: string }[];
  konuSayaclari?: Record<string, { tamamlanan: number; toplam: number }>;
  // Konu Hakimiyeti (Faz H3) — "gerek yok" işaretli "ders|konu" çiftleri,
  // Plan Yap'ta tekrar seçilince onay istenmesi için (bkz. PlanEkleModal).
  gerekYokListesi?: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gunler = Array.from({ length: 7 }, (_, i) => tarihEkle(haftaBaslangic, i));
  const bugun = bugununTarihiTR();
  const [seciliGun, setSeciliGun] = useState(() => (gunler.includes(bugun) ? bugun : gunler[0]));
  // Hafta değiştirilince (önceki/sonraki hafta okları) bu bileşen YENİDEN
  // MOUNT olmuyor — sadece haftaBaslangic prop'u değişiyor. useState'in
  // ilk değeri sadece ilk render'da hesaplandığı için, prop değiştiğinde
  // seciliGun eski haftadaki günde donuk kalıyordu ("hâlâ Cumartesi"
  // hatası). React'in önerdiği "render sırasında state'i sıfırla" deseni:
  const [sonHaftaBaslangic, setSonHaftaBaslangic] = useState(haftaBaslangic);
  if (haftaBaslangic !== sonHaftaBaslangic) {
    setSonHaftaBaslangic(haftaBaslangic);
    setSeciliGun(gunler.includes(bugun) ? bugun : gunler[0]);
  }
  const [acikGorev, setAcikGorev] = useState<GorevSatiri | null>(null);
  const [detayGorev, setDetayGorev] = useState<GorevSatiri | null>(null);
  const [planModalAcik, setPlanModalAcik] = useState(false);
  const [otoProgramAcik, setOtoProgramAcik] = useState(false);
  const [haftalikGorunum, setHaftalikGorunum] = useState(false);
  const planSayfasi = gorunum === "planlar";
  // Program Yap (27.08.2026): "planlar" sekmesi artık kaynak'a değil
  // programaEklendiMi'ye bakıyor — hem öğrencinin kendi eklediği planlar
  // (her zaman true) hem öğretmenin verdiği ama öğrencinin "Programa ekle"
  // dediği görevler burada görünür. "gorevler" sekmesi hâlâ TÜM öğretmen
  // görevlerini gösterir (programa eklenmiş olsun olmasın) — bu, öğrencinin
  // tamamlaması gereken iş listesi, programa eklenip eklenmemesi bunu
  // etkilemez.
  const gorunenKayitlar = gorevler.filter((g) => (planSayfasi ? g.programaEklendiMi : g.kaynak === "gorev"));

  // Kullanıcı isteği (24.09.2026): haftalık program açıkken "bu haftayı
  // temizle". Yalnızca bekleyen kalemler: öğrencinin kendi kalemleri silinir,
  // öğretmen ödevleri programdan çıkarılır ama Ödevlerim'de kalır.
  const [temizleniyor, temizlemeBaslat] = useTransition();
  const [temizlemeNotu, setTemizlemeNotu] = useState<string | null>(null);

  function haftayiTemizleTikla() {
    const onay = window.confirm(
      "Bu haftadaki bekleyen program kalemlerin silinsin mi?\n\n"
      + "• Kendi eklediğin ve SeFu'nun oluşturduğu kalemler silinir.\n"
      + "• Öğretmen ödevlerin SİLİNMEZ, sadece programdan çıkar; Ödevlerim'de beklemeye devam eder.\n"
      + "• Tamamladığın kalemlere ve girdiğin verilere dokunulmaz.",
    );
    if (!onay) return;
    setTemizlemeNotu(null);
    temizlemeBaslat(async () => {
      const r = await haftayiTemizle(haftaBaslangic);
      if (r.error) { setTemizlemeNotu(r.error); return; }
      setTemizlemeNotu(
        r.silinen === 0 && r.cikarilan === 0
          ? "Bu haftada temizlenecek bekleyen kalem yoktu."
          : `${r.silinen} kalem silindi${r.cikarilan > 0 ? `, ${r.cikarilan} öğretmen ödevi programdan çıkarıldı` : ""}.`,
      );
      router.refresh();
    });
  }

  const gunlukGorevSayisi = new Map<string, number>();
  for (const g of gorunenKayitlar) gunlukGorevSayisi.set(g.tarih, (gunlukGorevSayisi.get(g.tarih) ?? 0) + 1);

  // Kullanıcı isteği (23.09.2026): günü geçmiş ama tamamlanmamış işler gün
  // şeridinde işaretlensin — öğrenci "günü geçti, artık yapamam" sanıyordu.
  const gecmisBekleyen = new Map<string, number>();
  for (const g of gorunenKayitlar) {
    if (g.durum === "bekliyor" && g.tarih < bugun) gecmisBekleyen.set(g.tarih, (gecmisBekleyen.get(g.tarih) ?? 0) + 1);
  }
  const gecmisBekleyenToplam = [...gecmisBekleyen.values()].reduce((t, n) => t + n, 0);

  function haftaGuncelle(haftaISO: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("hafta", haftaISO);
    router.push(`${pathname}?${params.toString()}`);
  }

  function haftaDegistir(yon: -1 | 1) {
    haftaGuncelle(tarihEkle(haftaBaslangic, yon * 7));
  }

  const gunGorevleri = gorunenKayitlar
    .filter((g) => g.tarih === seciliGun)
    .sort((a, b) => (a.baslangicSaat ?? "99:99").localeCompare(b.baslangicSaat ?? "99:99"));

  return (
    <div className={`sfec-calisma-takvimi sfec-fade rounded-3xl p-5 print:hidden ${planSayfasi ? "sfec-calisma-takvimi--plan" : ""}`}>
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-[15px] font-bold">
            {planSayfasi ? "Programım" : "Ödevlerim"}
          </span>
          {/* Kullanıcı isteği (27.08.2026): "Görevlerimdeki haftalık tabloyu
              kaldır, Plan Yap'la aynı duruyor karışmasın" — haftalık
              zaman çizelgesi artık SADECE Program Yap'ta (planSayfasi). */}
          {planSayfasi && (
            <button type="button" onClick={() => setHaftalikGorunum((acik) => !acik)}
              aria-pressed={haftalikGorunum}
              className="sfec-btn inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold"
              style={{ background: haftalikGorunum ? MINT : BG1_ALT, color: haftalikGorunum ? MINT_ON : TEXT_MUTED, border: `2px solid ${haftalikGorunum ? MINT : BORDER_STRONG}` }}>
              {haftalikGorunum ? <Rows3 size={13} /> : <CalendarDays size={13} />}
              {haftalikGorunum ? "Günlük göster" : "Haftalık göster"}
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {planSayfasi && (
            <Link href={`/dashboard/program-cikti?hafta=${haftaBaslangic}`} title="Bu haftanın çıktısını al (yatay A4)"
              className="sfec-btn inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
              style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
              <Printer size={12} /> Çıktı al
            </Link>
          )}
          {planSayfasi && (
            <button type="button" onClick={haftayiTemizleTikla} disabled={temizleniyor}
              title="Bu haftadaki bekleyen program kalemlerini temizle"
              className="sfec-btn inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
              style={{ background: BG1_ALT, color: BLUSH, border: `2px solid ${BORDER_STRONG}` }}>
              <Eraser size={12} /> {temizleniyor ? "Temizleniyor..." : "Haftayı temizle"}
            </button>
          )}
          <button type="button" onClick={() => haftaDegistir(-1)} title="Önceki hafta"
            className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center" style={{ background: BG1_ALT, border: `2px solid ${BORDER_STRONG}` }}>
            <ChevronLeft size={14} color={TEXT_MUTED} />
          </button>
          <button type="button" onClick={() => { haftaGuncelle(bugun); setSeciliGun(bugun); }}
            className="sfec-btn text-[11px] font-bold px-2.5 py-1 rounded-full" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
            Bugün
          </button>
          <button type="button" onClick={() => haftaDegistir(1)} title="Sonraki hafta"
            className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center" style={{ background: BG1_ALT, border: `2px solid ${BORDER_STRONG}` }}>
            <ChevronRight size={14} color={TEXT_MUTED} />
          </button>
        </div>
      </div>

      {temizlemeNotu && (
        <p className="mb-3 rounded-xl px-3 py-2 text-[11px] font-semibold" style={{ background: BG1_ALT, color: TEXT_MUTED, border: `1px solid ${BORDER}` }}>
          {temizlemeNotu}
        </p>
      )}

      {gecmisBekleyenToplam > 0 && (
        <p className="mb-3 rounded-xl px-3 py-2 text-[11px] font-semibold" style={{ background: BUTTER_BG, color: BUTTER }}>
          Bu haftada günü geçmiş {gecmisBekleyenToplam} tamamlanmamış iş var. Günü geçse de tamamlayabilirsin: ilgili güne tıkla, işi aç ve &quot;Tamamla&quot; de. Tarih o gün olarak kaydedilir.
        </p>
      )}

      {!haftalikGorunum && (
        <div className="grid grid-cols-7 gap-1.5 mb-4">
          {gunler.map((g) => {
            const secili = g === seciliGun;
            const sayisi = gunlukGorevSayisi.get(g) ?? 0;
            const bekleyen = gecmisBekleyen.get(g) ?? 0;
            return (
              <button key={g} type="button" onClick={() => setSeciliGun(g)}
                title={bekleyen > 0 ? `${bekleyen} tamamlanmamış iş — günü geçse de tamamlayabilirsin` : undefined}
                className="sfec-btn flex flex-col items-center gap-0.5 rounded-2xl px-2 py-2"
                style={{
                  background: secili ? MINT : g === bugun ? MINT_BG : BG1_ALT,
                  color: secili ? MINT_ON : TEXT,
                  border: `2px solid ${secili ? MINT : BORDER_STRONG}`,
                }}>
                <span className="text-[10px] font-semibold uppercase">{gunAdi(g)}</span>
                <span className="text-sm font-bold">{gunSayisi(g)}</span>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: bekleyen > 0 ? BUTTER : sayisi > 0 ? (secili ? MINT_ON : PEACH) : "transparent" }} />
              </button>
            );
          })}
        </div>
      )}

      {planSayfasi && haftalikGorunum ? (
        <HaftalikZamanPlani
          gunler={gunler}
          gorevler={gorunenKayitlar}
          bugun={bugun}
          planSayfasi={planSayfasi}
          onGunSec={(gun) => {
            setSeciliGun(gun);
            if (planSayfasi) setPlanModalAcik(true);
          }}
          onGorevAc={(gorev) => setDetayGorev(gorev)}
        />
      ) : gunGorevleri.length === 0 ? (
        <p style={{ color: TEXT_MUTED }} className="text-sm py-4 text-center">
          {planSayfasi ? "Bu gün için program yok." : "Bu gün için ödev yok."}
        </p>
      ) : (
        <div className="sfec-liste mb-2.5">
          {gunGorevleri.map((g) => {
            const Icon = TUR_IKON[g.tur];
            const renk = DURUM_RENK[g.durum];
            const hedefMetni = g.tur === "soru" && g.hedefSoruSayisi ? `${g.hedefSoruSayisi} soru`
              : g.tur === "konu" && g.hedefDakika ? `${g.hedefDakika} dk`
              : null;
            return (
              <button key={g.atamaId} type="button" onClick={() => setDetayGorev(g)}
                className="sfec-btn sfec-liste-satiri flex w-full items-start justify-between gap-3 px-2 py-3 text-left"
                style={{ background: BG1_ALT, border: `2px solid ${BORDER_STRONG}` }}>
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5" style={{ background: renk.bg }}>
                    <Icon size={14} color={renk.renk} />
                  </div>
                  <div className="min-w-0">
                    <div style={{ color: TEXT }} className="text-sm font-bold">{GOREV_TURU_ETIKET[g.tur]} · {g.ders}</div>
                    {g.konu && <div style={{ color: TEXT_MUTED }} className="text-xs mt-0.5">{g.konu}</div>}
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      {hedefMetni && <span style={{ color: TEXT_MUTED }} className="text-[11px]">🎯 {hedefMetni}</span>}
                      {g.baslangicSaat && (
                        <span style={{ color: TEXT_MUTED }} className="text-[11px] flex items-center gap-0.5">
                          <Clock size={10} /> {g.baslangicSaat.slice(0, 5)}{g.bitisSaat ? `–${g.bitisSaat.slice(0, 5)}` : ""}
                        </span>
                      )}
                    </div>
                    {g.aciklama && <div style={{ color: TEXT_MUTED }} className="text-[11px] mt-1 italic">{g.aciklama}</div>}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: renk.bg, color: renk.renk }}>{GOREV_DURUMU_ETIKET[g.durum]}</span>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-full" style={{ background: MINT_BG, color: MINT }}>Detayı gör</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {planSayfasi && (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <button type="button" onClick={() => setOtoProgramAcik(true)}
            className="sfec-btn flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-extrabold"
            style={{ background: MINT, color: MINT_ON, boxShadow: `0 8px 22px ${MINT_BG}` }}>
            {/* Kullanıcı isteği (24.09.2026): düğmede jenerik ikon yerine SeFu
                markası. Zemin açık mavi olduğu için logo kendi lacivert rengiyle
                (marka filtresi olmadan) kullanılıyor. */}
            <Image src="/icon-192.png" alt="" width={192} height={192} className="h-[19px] w-[19px] shrink-0 object-contain" /> SeFu oto program yap
          </button>
          <button type="button" onClick={() => setPlanModalAcik(true)}
            className="sfec-btn flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-bold"
            style={{ background: "transparent", color: TEXT_MUTED, border: `2px dashed ${BORDER_STRONG}` }}>
            <Plus size={14} /> Tek çalışma ekle
          </button>
        </div>
      )}

      {detayGorev && createPortal(
        <GorevDetayBalonu
          gorev={detayGorev}
          gunler={gunler}
          onKapat={() => setDetayGorev(null)}
          onTamamla={() => {
            setDetayGorev(null);
            setAcikGorev(detayGorev);
          }}
        />,
        document.body,
      )}

      {acikGorev && createPortal(
        <GorevTamamlamaModal
          gorev={acikGorev}
          aytAlan={aytAlan}
          sinifSeviyesi={sinifSeviyesi}
          dersListesi={dersListesi}
          konuOnerileri={konuOnerileri}
          konuSayaclari={konuSayaclari}
          onKapat={() => setAcikGorev(null)}
        />,
        document.body,
      )}

      {planSayfasi && planModalAcik && createPortal(
        <PlanEkleModal
          tarih={seciliGun}
          dersListesi={dersListesi}
          konuOnerileri={konuOnerileri}
          gerekYokListesi={gerekYokListesi}
          onKapat={() => setPlanModalAcik(false)}
        />,
        document.body,
      )}

      {planSayfasi && otoProgramAcik && createPortal(
        <SefuOtoProgramModal ilkHafta={haftaBaslangic} onKapat={() => setOtoProgramAcik(false)} />,
        document.body,
      )}
    </div>
  );
}

function GorevDetayBalonu({ gorev, gunler, onKapat, onTamamla }: {
  gorev: GorevSatiri;
  // Program Yap (27.08.2026) — "Programa ekle" akışının gün seçici bkz.
  // aşağıdaki not: sadece görüntülenen haftanın günleri arasından seçilir.
  gunler: string[];
  onKapat: () => void;
  onTamamla: () => void;
}) {
  const router = useRouter();
  const Icon = TUR_IKON[gorev.tur];
  const durumRengi = DURUM_RENK[gorev.durum];
  const hedef = gorev.tur === "soru" && gorev.hedefSoruSayisi
    ? `${gorev.hedefSoruSayisi} soru`
    : gorev.tur === "konu" && gorev.hedefDakika
      ? `${gorev.hedefDakika} dakika`
      : "Belirtilmedi";
  const saat = gorev.baslangicSaat
    ? `${gorev.baslangicSaat.slice(0, 5)}${gorev.bitisSaat ? `–${gorev.bitisSaat.slice(0, 5)}` : ""}`
    : "Belirtilmedi";

  const detaylar = [
    ["Ödev türü", GOREV_TURU_ETIKET[gorev.tur]],
    ["Ders", gorev.ders],
    ["Konu", gorev.konu || "Seçilmedi — tamamlarken sen seçeceksin"],
    ["Tarih", uzunTarih(gorev.tarih)],
    ["Son tarih", uzunTarih(gorev.sonTarih)],
    ["Saat", saat],
    ["Hedef", hedef],
    ["Açıklama", gorev.aciklama || "Not eklenmemiş"],
  ];

  // Kullanıcı isteği (27.08.2026): "Görevlerime düşen yeni bir göreve
  // öğrenci basınca programa ekle seçeneği çıksın; öğretmen saat aralığı
  // girmişse doğrudan programa yerleşsin, girmemişse öğrenci saat
  // belirlesin; çakışırsa uyarılsın, gerekirse gün de değiştirebilsin."
  const programaEklenebilir = gorev.kaynak === "gorev" && !gorev.programaEklendiMi && gorev.durum === "bekliyor";
  const [formAcik, setFormAcik] = useState(false);
  const [gun, setGun] = useState(gunler.includes(gorev.tarih) ? gorev.tarih : (gunler[0] ?? gorev.tarih));
  const [baslangic, setBaslangic] = useState(gorev.baslangicSaat ?? "");
  const [bitis, setBitis] = useState(gorev.bitisSaat ?? "");
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState(false);
  const [pending, startTransition] = useTransition();

  function programaEkle(hedefGun: string, hedefBaslangic: string, hedefBitis: string) {
    setHata(null);
    startTransition(async () => {
      const res = await gorevProgramaEkle({ atamaId: gorev.atamaId, tarih: hedefGun, baslangicSaat: hedefBaslangic, bitisSaat: hedefBitis });
      if (res.error) {
        setHata(res.error);
        setFormAcik(true);
        return;
      }
      setBasari(true);
      router.refresh();
      setTimeout(onKapat, 1200);
    });
  }

  function butonaTikla() {
    // Öğretmen zaten bir saat aralığı girmişse tek tıkla doğrudan dener —
    // çakışma çıkarsa aynı akış hatayı gösterip formu açıyor.
    if (gorev.baslangicSaat && gorev.bitisSaat) {
      programaEkle(gorev.tarih, gorev.baslangicSaat, gorev.bitisSaat);
    } else {
      setFormAcik(true);
    }
  }

  function formGonder(e: React.FormEvent) {
    e.preventDefault();
    if (!baslangic || !bitis) return setHata("Başlangıç ve bitiş saati zorunludur.");
    programaEkle(gun, baslangic, bitis);
  }

  function programdanKaldir() {
    const kendiPlani = gorev.kaynak === "plan";
    if (!window.confirm(kendiPlani
      ? "Bu bekleyen program kalemi silinsin mi? Tamamlanmış çalışmaların etkilenmez."
      : "Bu ödev programından çıkarılsın mı? Ödevlerim listesinde kalacak.")) return;
    setHata(null);
    startTransition(async () => {
      const sonuc = await programKaleminiSil(gorev.atamaId);
      if (sonuc.error) { setHata(sonuc.error); return; }
      onKapat();
      router.refresh();
    });
  }

  return (
    <MaskotKonusmaBalonu onKapat={onKapat} ariaLabel={gorev.kaynak === "plan" ? "Program ayrıntıları" : "Ödev ayrıntıları"}>
      <div className="pr-9">
        <span className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em]" style={{ color: MINT }}>
          <Icon size={13} aria-hidden="true" /> Einstein’dan {gorev.kaynak === "plan" ? "program" : "ödev"} özeti
        </span>
        <h2 className="text-base font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>
          {GOREV_TURU_ETIKET[gorev.tur]} · {gorev.ders}
        </h2>
      </div>

      <div className="mt-3 flex flex-col gap-1.5">
        {detaylar.map(([etiket, deger]) => (
          <div key={etiket} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-2 rounded-xl px-2.5 py-2"
            style={{ background: BG1_ALT, border: `1px solid ${BORDER}` }}>
            <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: TEXT_MUTED }}>{etiket}</span>
            <span className="break-words text-xs font-semibold" style={{ color: TEXT }}>{deger}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="rounded-full px-2.5 py-1 text-[10px] font-bold" style={{ background: durumRengi.bg, color: durumRengi.renk }}>
          {GOREV_DURUMU_ETIKET[gorev.durum]}
        </span>
        {gorev.durum === "bekliyor" && (
          <button type="button" onClick={onTamamla}
            className="sfec-btn rounded-full px-4 py-2 text-xs font-bold" style={{ background: MINT, color: MINT_ON }}>
            {gorev.kaynak === "plan" ? "Programı tamamla" : "Ödevi tamamla"}
          </button>
        )}
      </div>

      {gorev.programaEklendiMi && gorev.durum === "bekliyor" && (
        <button type="button" onClick={programdanKaldir} disabled={pending}
          className="sfec-btn mt-3 flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold disabled:opacity-60"
          style={{ color: BLUSH, border: `2px solid ${BORDER_STRONG}` }}>
          <Trash2 size={13} /> {gorev.kaynak === "plan" ? "Bu kalemi sil" : "Programdan çıkar"}
        </button>
      )}
      {hata && <div role="alert" style={{ color: BLUSH }} className="mt-2 text-xs font-semibold">{hata}</div>}

      {basari ? (
        <div className="mt-3 rounded-xl px-3 py-2 text-xs font-semibold text-center" style={{ background: MINT_BG, color: MINT }}>
          ✓ Programa eklendi
        </div>
      ) : programaEklenebilir && (
        <div className="mt-3 rounded-2xl p-3 flex flex-col gap-2" style={{ border: `2px dashed ${BORDER_STRONG}` }}>
          {!formAcik ? (
            <button type="button" onClick={butonaTikla} disabled={pending}
              className="sfec-btn flex items-center justify-center gap-1.5 text-xs font-bold py-2.5 rounded-xl disabled:opacity-60"
              style={{ background: "transparent", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
              <CalendarDays size={13} /> {pending ? "Ekleniyor..." : "Programa ekle"}
            </button>
          ) : (
            <form onSubmit={formGonder} className="flex flex-col gap-2">
              {!hata && (
                <span style={{ color: TEXT_MUTED }} className="text-[11px] font-semibold">
                  Bu ödevi hangi gün ve saatte çalışacaksınız?
                </span>
              )}
              <div className="grid grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 col-span-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[9px] font-bold uppercase tracking-wide">Gün</span>
                  <select value={gun} onChange={(e) => setGun(e.target.value)}
                    className="text-xs px-2 py-1.5 rounded-lg outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                    {gunler.map((g) => <option key={g} value={g}>{gunAdi(g)} {gunSayisi(g)}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[9px] font-bold uppercase tracking-wide">Başlangıç</span>
                  <input type="time" required value={baslangic} onChange={(e) => setBaslangic(e.target.value)}
                    className="text-xs px-2 py-1.5 rounded-lg outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
                </label>
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[9px] font-bold uppercase tracking-wide">Bitiş</span>
                  <input type="time" required value={bitis} onChange={(e) => setBitis(e.target.value)}
                    className="text-xs px-2 py-1.5 rounded-lg outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
                </label>
              </div>
              {hata && <div style={{ color: BLUSH }} className="text-[11px] font-semibold">{hata}</div>}
              <button type="submit" disabled={pending}
                className="sfec-btn text-xs font-bold py-2 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
                {pending ? "Ekleniyor..." : "Programa ekle"}
              </button>
            </form>
          )}
        </div>
      )}
    </MaskotKonusmaBalonu>
  );
}

function HaftalikZamanPlani({ gunler, gorevler, bugun, planSayfasi, onGunSec, onGorevAc }: {
  gunler: string[];
  gorevler: GorevSatiri[];
  bugun: string;
  planSayfasi: boolean;
  onGunSec: (gun: string) => void;
  onGorevAc: (gorev: GorevSatiri) => void;
}) {
  const kaydirmaAlani = useRef<HTMLDivElement>(null);
  const acilanHafta = useRef<string | null>(null);
  const ilkCalisma = gorevler
    .filter((g) => gunler.includes(g.tarih) && cizelgedekiDakika(g.baslangicSaat) !== null && saatiDakikayaCevir(g.bitisSaat) !== null)
    .sort((a, b) => (cizelgedekiDakika(a.baslangicSaat) ?? 0) - (cizelgedekiDakika(b.baslangicSaat) ?? 0) || a.tarih.localeCompare(b.tarih))[0];
  const hedefDakika = Math.max(0, (cizelgedekiDakika(ilkCalisma?.baslangicSaat ?? "16:00") ?? 660) - 30);
  const hedefGun = ilkCalisma ? gunler.indexOf(ilkCalisma.tarih) : 0;
  const haftaAnahtari = gunler[0];

  function ilkCalismayaGit() {
    const alan = kaydirmaAlani.current;
    if (!alan) return;
    const sutun = alan.querySelector<HTMLElement>(`[data-haftalik-gun="${hedefGun}"]`);
    alan.scrollTo({ top: hedefDakika / 60 * SAAT_YUKSEKLIGI, left: sutun ? Math.max(0, sutun.offsetLeft - 56) : 0, behavior: "smooth" });
  }

  useEffect(() => {
    if (acilanHafta.current === haftaAnahtari) return;
    const alan = kaydirmaAlani.current;
    if (!alan) return;
    acilanHafta.current = haftaAnahtari;
    const sutun = alan.querySelector<HTMLElement>(`[data-haftalik-gun="${hedefGun}"]`);
    alan.scrollTop = hedefDakika / 60 * SAAT_YUKSEKLIGI;
    alan.scrollLeft = sutun ? Math.max(0, sutun.offsetLeft - 56) : 0;
  }, [haftaAnahtari, hedefDakika, hedefGun]);

  return (
    <div className="mb-3 overflow-hidden rounded-3xl">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-3">
        <span className="text-[11px]" style={{ color: TEXT_MUTED }}>{ilkCalisma ? "Çizelge ilk çalışmanın saatinde açılır. Tüm saatler için yukarı veya aşağı kaydırın." : gorevler.length ? "Saati belirtilmeyen çalışmalar günlük görünümde yer alır." : "Bu hafta henüz program yok."}</span>
        {ilkCalisma && <button type="button" onClick={ilkCalismayaGit} className="sfec-btn rounded-full px-3 py-1.5 text-[11px] font-bold" style={{ background: MINT_BG, color: MINT }}><Clock size={11} className="mr-1 inline" /> İlk çalışmaya git</button>}
      </div>
      <div ref={kaydirmaAlani} className="relative overflow-auto overscroll-contain" style={{ height: "min(70dvh, 620px)", minHeight: 300 }} aria-label="Haftalık program, 24 saat kaydırılabilir çizelge">
        <div className="min-w-[84rem] p-2.5">
          <div className="sticky top-0 z-10 ml-10 grid grid-cols-7 gap-2 mb-2" style={{ background: BG1 }}>
            {gunler.map((gun, gunIndex) => (
              <button key={gun} type="button" onClick={() => onGunSec(gun)}
                title={planSayfasi ? "Bu güne program ekle" : "Günü seç"}
                className="sfec-btn rounded-2xl px-2 py-2 text-center"
                style={{
                  color: TEXT,
                  background: planSayfasi
                    ? `color-mix(in srgb, var(--sfec-plan-sayfa-border) ${gunIndex % 2 === 0 ? 19 : 10}%, var(--sfec-bg1))`
                    : gunIndex % 2 === 0 ? MINT_BG : PEACH_BG,
                  border: `2px solid ${gun === bugun ? (planSayfasi ? "var(--sfec-plan-sayfa-border)" : MINT) : (planSayfasi ? "var(--sfec-plan-sayfa-border)" : BORDER_STRONG)}`,
                }}>
                <span className="block text-[10px] font-bold uppercase tracking-wide">{gunAdi(gun)}</span>
                <span className="block text-sm font-extrabold">{gunSayisi(gun)}</span>
              </button>
            ))}
          </div>

          <div className="sfec-takvim-ic-cerceve rounded-[1.4rem] p-2.5">
            <div className="flex" aria-label="Haftalık 05.00–05.00 çalışma planı">
              <div className="relative w-10 shrink-0" style={{ height: GUN_YUKSEKLIGI }} aria-hidden="true">
                {Array.from({ length: 25 }, (_, i) => <span key={i} className="absolute left-0 text-[9px] font-bold" style={{ top: i * SAAT_YUKSEKLIGI, color: TEXT_MUTED }}>{String((5 + i) % 24).padStart(2, "0")}.00</span>)}
              </div>
              <div className="grid min-w-0 flex-1 grid-cols-7 gap-2">
              {gunler.map((gun, gunIndex) => {
                const gununGorevleri = gorevler
                  .filter((g) => g.tarih === gun)
                  .sort((a, b) => (a.baslangicSaat ?? "99:99").localeCompare(b.baslangicSaat ?? "99:99"));
                const zamanliGorevler = gununGorevleri.filter((g) => cizelgedekiDakika(g.baslangicSaat) !== null && saatiDakikayaCevir(g.bitisSaat) !== null);
                const sutunVurgu = planSayfasi
                  ? gunIndex % 2 === 0 ? "var(--sfec-plan-sayfa-border)" : "#e879a8"
                  : gunIndex % 2 === 0 ? MINT : PEACH;

                return (
                  <div key={gun} data-haftalik-gun={gunIndex} className="relative overflow-hidden" style={{ height: GUN_YUKSEKLIGI }}
                    aria-label={`${gunAdi(gun)} günü 05.00–05.00 plan alanı`}>
                    {zamanliGorevler.map((g) => {
                      const baslangic = cizelgedekiDakika(g.baslangicSaat) ?? 0;
                      const baslangicSaatDakika = saatiDakikayaCevir(g.baslangicSaat) ?? 0;
                      const bitisSaatDakika = saatiDakikayaCevir(g.bitisSaat) ?? baslangicSaatDakika;
                      const sure = bitisSaatDakika > baslangicSaatDakika
                        ? bitisSaatDakika - baslangicSaatDakika
                        : bitisSaatDakika + 24 * 60 - baslangicSaatDakika;
                      const kalanYukseklik = GUN_YUKSEKLIGI - (baslangic / 60) * SAAT_YUKSEKLIGI;
                      const yukseklik = Math.min(Math.max((sure / 60) * SAAT_YUKSEKLIGI, 30), Math.max(kalanYukseklik, 1));
                      const Icon = TUR_IKON[g.tur];
                      const durumRengi = DURUM_RENK[g.durum];
                      return (
                        <button key={g.atamaId} type="button" onClick={() => onGorevAc(g)}
                          title={`${g.baslangicSaat?.slice(0, 5)}–${g.bitisSaat?.slice(0, 5)} ${GOREV_TURU_ETIKET[g.tur]} · ${g.ders}`}
                          className="sfec-btn absolute left-1 right-1 overflow-hidden rounded-xl px-2 py-1 text-left"
                          style={{
                            top: (baslangic / 60) * SAAT_YUKSEKLIGI,
                            height: yukseklik,
                            background: BG1,
                            color: TEXT,
                            border: `2px solid ${sutunVurgu}`,
                            boxShadow: `0 4px 12px ${BORDER}`,
                          }}>
                          <span className="flex items-center gap-1 whitespace-nowrap text-[9px] font-extrabold leading-tight" style={{ color: sutunVurgu }}>
                            <Icon size={10} /> {g.baslangicSaat?.slice(0, 5)}–{g.bitisSaat?.slice(0, 5)}
                          </span>
                          <span className="mt-0.5 block whitespace-normal break-words text-[10px] font-bold leading-[1.15]">{GOREV_TURU_ETIKET[g.tur]} · {g.ders}</span>
                          {yukseklik >= 84 && g.konu && <span className="mt-1 block whitespace-normal break-words text-[9px] leading-[1.15]" style={{ color: TEXT_MUTED }}>{g.konu}</span>}
                          {yukseklik >= 112 && <span className="mt-1 inline-block rounded-full px-1.5 py-0.5 text-[8px] font-bold" style={{ background: durumRengi.bg, color: durumRengi.renk }}>{GOREV_DURUMU_ETIKET[g.durum]}</span>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="px-4 pb-3 pt-1 text-[10px]" style={{ color: TEXT_MUTED }}>
        Her gün 05.00’dan ertesi gün 05.00’a kadar gösterilir. Saati belirtilmeyen {planSayfasi ? "planlar" : "ödevler"} günlük görünümde yer alır.
      </p>
    </div>
  );
}

function GorevTamamlamaModal({ gorev, aytAlan, sinifSeviyesi, dersListesi, konuOnerileri, konuSayaclari, onKapat }: {
  gorev: GorevSatiri;
  aytAlan: AytAlan;
  sinifSeviyesi?: string | null;
  dersListesi: string[];
  konuOnerileri: { ders: string; konu: string; seviye?: string | null; ustKonu?: string }[];
  konuSayaclari?: Record<string, { tamamlanan: number; toplam: number }>;
  onKapat: () => void;
}) {
  const [basari, setBasari] = useState<string | null>(null);

  function basariGoster(mesaj: string) {
    setBasari(mesaj);
    setTimeout(onKapat, 1200);
  }

  return (
    <div className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-4"
      style={{ background: "rgba(0,0,0,0.55)" }} onClick={onKapat}>
      <div className="sfec-fade w-full max-w-md rounded-3xl p-5 max-h-[85vh] overflow-y-auto" style={{ background: BG1, border: `2px solid ${BORDER}` }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-base font-bold">
            {GOREV_TURU_ETIKET[gorev.tur]} {gorev.kaynak === "plan" ? "planını" : "ödevini"} tamamla
          </span>
          <button type="button" onClick={onKapat} className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.06)" }}>
            <X size={13} color={TEXT_MUTED} />
          </button>
        </div>
        {!basari && !gorev.konu && gorev.tur !== "deneme" && (
          <p className="mb-3 rounded-xl px-3 py-2 text-[11px] font-semibold" style={{ background: MINT_BG, color: MINT }}>
            Bu kalemde konu seçilmedi. Çalıştığın konuyu aşağıdaki listeden seç; kayıt o konuya işlenir.
          </p>
        )}
        {basari ? (
          <div style={{ color: MINT }} className="text-sm font-semibold py-6 text-center">✓ {basari}</div>
        ) : gorev.tur === "konu" ? (
          <KonuCalismaForm dersListesi={dersListesi} konuOnerileri={konuOnerileri} konuSayaclari={konuSayaclari}
            prefillDers={gorev.ders} prefillKonu={gorev.konu ?? undefined} gorevAtamaId={gorev.atamaId} gorevTarihi={gorev.tarih}
            onBasari={(m) => basariGoster(m)} />
        ) : gorev.tur === "soru" ? (
          <SoruCozumuForm dersListesi={dersListesi} konuOnerileri={konuOnerileri}
            prefillDers={gorev.ders} prefillKonu={gorev.konu ?? undefined} gorevAtamaId={gorev.atamaId} gorevTarihi={gorev.tarih}
            onBasari={(m) => basariGoster(m)} />
        ) : (
          <DenemeForm aytAlan={aytAlan} sinifSeviyesi={sinifSeviyesi} gorevAtamaId={gorev.atamaId} gorevTarihi={gorev.tarih}
            onBasari={(m) => basariGoster(m)} />
        )}
      </div>
    </div>
  );
}

// Öğrencinin kendi planını eklediği form — öğretmen görevinden farklı
// olarak saat aralığı ZORUNLU; sunucu tarafı aynı gün çakışan bir saat
// aralığına izin vermiyor (bkz. planEkle, gorev-actions.ts).
export function PlanEkleModal({ tarih, dersListesi, konuOnerileri, gerekYokListesi, onKapat, rehberOgrenciId }: {
  // Dershane rehberi öğrencinin programına kilitli kalem ekler (rehberProgramEkle).
  rehberOgrenciId?: string;
  tarih: string;
  dersListesi: string[];
  konuOnerileri: { ders: string; konu: string; seviye?: string | null; ustKonu?: string }[];
  gerekYokListesi?: string[];
  onKapat: () => void;
}) {
  const [tur, setTur] = useState<GorevTuru>("konu");
  const [ders, setDers] = useState(dersListesi[0] ?? "");
  const [konu, setKonu] = useState("");
  const [hedefSoru, setHedefSoru] = useState("");
  const [baslangicSaat, setBaslangicSaat] = useState("");
  const [bitisSaat, setBitisSaat] = useState("");
  const [aciklama, setAciklama] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dersKonulari = konuOnerileri.filter((k) => k.ders === ders);
  // Konu Hakimiyeti (Faz H3) — daha önce "gerek yok" (tekrar durumu)
  // işaretlenmiş bir konu tekrar planlanmaya çalışılırsa gönderim önce
  // bir onaya takılır.
  const [onayGerekli, setOnayGerekli] = useState(false);

  function kaydet() {
    startTransition(async () => {
      const plan = {
        tur, ders, konu: konu || undefined,
        hedefSoruSayisi: hedefSoru ? Number(hedefSoru) : undefined,
        tarih, baslangicSaat, bitisSaat, aciklama: aciklama || undefined,
      };
      const res = rehberOgrenciId ? await rehberProgramEkle({ ogrenciId: rehberOgrenciId, ...plan }) : await planEkle(plan);
      if (res.error) setHata(res.error);
      else { setBasari("Programa eklendi."); setTimeout(onKapat, 1000); }
    });
  }

  function gonder(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!ders) return setHata("Ders seçin.");
    if (!baslangicSaat || !bitisSaat) return setHata("Başlangıç ve bitiş saati zorunludur.");
    const baslangicDakika = saatiDakikayaCevir(baslangicSaat);
    const bitisDakika = saatiDakikayaCevir(bitisSaat);
    if (baslangicDakika === null || bitisDakika === null || bitisDakika === baslangicDakika) {
      return setHata("Başlangıç ve bitiş saati aynı olamaz.");
    }
    if (konu && gerekYokListesi?.includes(`${ders}|${konu}`)) {
      setOnayGerekli(true);
      return;
    }
    kaydet();
  }

  const tarihEtiket = new Date(`${tarih}T00:00:00`).toLocaleDateString("tr-TR", { weekday: "long", day: "2-digit", month: "long" });

  return (
    <div className="fixed inset-0 z-[400] flex items-end sm:items-center justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-4"
      style={{ background: "rgba(0,0,0,0.55)" }} onClick={onKapat}>
      <div className="sfec-fade w-full max-w-md rounded-3xl p-5 max-h-[85vh] overflow-y-auto" style={{ background: BG1, border: `2px solid ${BORDER}` }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <span style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-base font-bold">Program ekle · {tarihEtiket}</span>
          <button type="button" onClick={onKapat} className="sfec-btn w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.06)" }}>
            <X size={13} color={TEXT_MUTED} />
          </button>
        </div>

        {basari ? (
          <div style={{ color: MINT }} className="text-sm font-semibold py-6 text-center">✓ {basari}</div>
        ) : (
          <form onSubmit={gonder} className="flex flex-col gap-3">
            {/* Bulgu 06 — ilgili alanlar ortak bir çerçeve altında: ne
                çalışılacağı bir arada, ne zaman yapılacağı bir arada. */}
            <div className="rounded-2xl p-3 flex flex-col gap-3" style={{ border: `2px solid ${BORDER}` }}>
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-bold uppercase tracking-wide">Ne çalışılacak</span>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Tür</span>
                  <select value={tur} onChange={(e) => setTur(e.target.value as GorevTuru)}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                    <option value="konu">Konu Çalışma</option>
                    <option value="soru">Soru Çözümü</option>
                    <option value="deneme">Deneme</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Ders</span>
                  <select value={ders} onChange={(e) => { setDers(e.target.value); setKonu(""); }}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                    {dersListesi.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Konu (opsiyonel)</span>
                <select value={konu} onChange={(e) => setKonu(e.target.value)}
                  className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
                  <option value="">Seçiniz (opsiyonel)</option>
                  {dersKonulari.map((k) => <option key={k.konu} value={k.konu}>{k.konu}</option>)}
                </select>
              </label>

              {tur === "soru" && (
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Hedef soru sayısı (opsiyonel)</span>
                  <input type="number" min={1} value={hedefSoru} onChange={(e) => setHedefSoru(e.target.value)}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
                </label>
              )}
            </div>

            <div className="rounded-2xl p-3 flex flex-col gap-3" style={{ border: `2px solid ${BORDER}` }}>
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-bold uppercase tracking-wide">Ne zaman</span>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Başlangıç saati *</span>
                  <input type="time" required value={baslangicSaat} onChange={(e) => setBaslangicSaat(e.target.value)}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
                </label>
                <label className="flex flex-col gap-1">
                  <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Bitiş saati *</span>
                  <input type="time" required value={bitisSaat} onChange={(e) => setBitisSaat(e.target.value)}
                    className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
                </label>
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Açıklama (opsiyonel)</span>
              <input value={aciklama} onChange={(e) => setAciklama(e.target.value)} placeholder="örn. Sınava hazırlık"
                className="text-sm px-2.5 py-1.5 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
            </label>

            {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
            {onayGerekli ? (
              <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ background: "rgba(255,196,107,0.12)", border: "2px solid rgba(255,196,107,0.35)" }}>
                <span style={{ color: TEXT }} className="text-xs font-semibold">Bu konuya hakimsin, yine de çalışmayı planlamak istiyor musun?</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setOnayGerekli(false)} disabled={pending}
                    className="sfec-btn flex-1 text-xs font-bold py-2 rounded-xl disabled:opacity-60"
                    style={{ background: "rgba(255,255,255,0.06)", color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}` }}>
                    Hayır
                  </button>
                  <button type="button" onClick={kaydet} disabled={pending}
                    className="sfec-btn flex-1 text-xs font-bold py-2 rounded-xl disabled:opacity-60"
                    style={{ background: MINT, color: MINT_ON }}>
                    Evet, yine de planla
                  </button>
                </div>
              </div>
            ) : (
              <button type="submit" disabled={pending}
                className="sfec-btn text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
                {pending ? "Ekleniyor..." : "Program ekle"}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
