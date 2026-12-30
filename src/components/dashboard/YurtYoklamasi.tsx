"use client";

// Yurt Yoklaması (kullanıcı isteği 31.12.2026, migration 0199). Öğretmen kendi
// grubunun bugünkü yoklamasını alır. Müdür ve yurt sorumlusu müdür yardımcısı
// günün tek sayfasını görür, düzeltir, arşivler, istediği tarihi açar.
import { useState, useTransition } from "react";
import { yurtAyiAc, yurtGunuAc, yurtGunuArsivle, yurtKaydiDuzelt, yurtYoklamasiKaydet } from "@/app/dashboard/yurt-yoklamasi-actions";
import type { AyGunu } from "@/lib/yurt-yoklamasi-verisi";
import type { OgrenciCinsiyeti } from "@/lib/yurt-listesi";
import { izinliOnIsaretleri, type YoklamaDurumu, type YoklamaOturumu, type YurtGunu } from "@/lib/yurt-yoklamasi";
import { YurtYoklamaFormu, type Isaretler } from "@/components/dashboard/YurtYoklamaFormu";
import { YurtYoklamaGunu } from "@/components/dashboard/YurtYoklamaGunu";
import { gununOturumlari, OTURUM_BILGISI } from "@/lib/yurt-yoklamasi";
import { grupEtiketi } from "@/lib/yurt-listesi";
import { BG0, BG1, BLUSH, BLUSH_BG, BORDER, MINT, MINT_BG, MINT_ON, TEXT, TEXT_MUTED } from "@/lib/theme";

export const uzunTarih = (t: string) =>
  new Date(`${t}T12:00:00Z`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long", timeZone: "UTC" });
export const saat = (an: string) => new Date(an).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

type Mesaj = { tur: "ok" | "hata"; metin: string } | null;
type Hedef = { grup: OgrenciCinsiyeti; oturum: YoklamaOturumu };

export function YurtYoklamasi({ yonetici, gruplar, bugun, ilkGun, ilkAyGunleri, kurumAdi, okulId }: {
  yonetici: boolean; gruplar: OgrenciCinsiyeti[]; bugun: string; ilkGun: YurtGunu; ilkAyGunleri: AyGunu[]; kurumAdi: string;
  /** Yalnız adminde: işlem yaptığı kurum. */
  okulId?: string;
}) {
  const [gun, setGun] = useState(ilkGun);
  const [ay, setAy] = useState(bugun.slice(0, 7));
  const [ayGunleri, setAyGunleri] = useState(ilkAyGunleri);
  const [mesaj, setMesaj] = useState<Mesaj>(null);
  const [pending, baslat] = useTransition();
  // Yarım işaretler yoklama başına tutulur; sekme değişince kaybolmaz. Kaydın
  // sürümü anahtarda: başkası değiştirdiyse eski taslak kullanılmaz.
  const [taslaklar, setTaslaklar] = useState<Record<string, Isaretler>>({});
  const ilkOturum = gununOturumlari(ilkGun.tarih).find((o) => !ilkGun.yoklamalar.some((y) => y.oturum === o && y.grup === gruplar[0])) ?? "aksam1";
  const [hedef, setHedef] = useState<Hedef | null>(yonetici ? null : { grup: gruplar[0], oturum: ilkOturum });

  // Her eylem günün son halini döndürür; hata olsa da gelen son hal gösterilir.
  const calistir = (eylem: () => Promise<{ error: string | null; gun: YurtGunu | null }>, basari: string | null, sonra?: () => void) => {
    setMesaj(null);
    baslat(async () => {
      try {
        const r = await eylem();
        if (r.gun) setGun(r.gun);
        if (r.error) { setMesaj({ tur: "hata", metin: r.error }); return; }
        if (basari) setMesaj({ tur: "ok", metin: basari });
        sonra?.();
        if (yonetici && r.gun) {
          const a = await yurtAyiAc(ay, okulId);
          if (!a.error) setAyGunleri(a.gunler);
        }
      } catch { setMesaj({ tur: "hata", metin: "Bağlantı kurulamadı. İşaretleriniz duruyor; yeniden deneyin." }); }
    });
  };
  const tarihAc = (tarih: string) => { setHedef(yonetici ? null : hedef); calistir(() => yurtGunuAc(tarih, okulId), null); };
  const ayAc = (yeni: string) => baslat(async () => {
    try {
      const a = await yurtAyiAc(yeni, okulId);
      if (a.error) { setMesaj({ tur: "hata", metin: a.error }); return; }
      setAy(yeni); setAyGunleri(a.gunler);
    } catch { setMesaj({ tur: "hata", metin: "Bağlantı kurulamadı. Yeniden deneyin." }); }
  });

  const kayit = hedef ? gun.yoklamalar.find((y) => y.grup === hedef.grup && y.oturum === hedef.oturum) ?? null : null;
  const taslakAnahtari = hedef ? [gun.tarih, hedef.grup, hedef.oturum, kayit?.surum ?? 0].join("|") : "";
  const baslangic = (): Isaretler => (!hedef ? {} : kayit
    ? Object.fromEntries(kayit.kayitlar.map((k) => [k.anahtar, { durum: k.durum, not: k.not }]))
    : izinliOnIsaretleri(gun, hedef.grup));
  const kilit = gun.arsiv ? `Bu gün kapatıldı (${gun.arsiv.adi}); yoklama alınmaz.`
    : !yonetici && kayit?.duzeltenAdi ? `Bu yoklamayı ${kayit.duzeltenAdi} düzeltti; artık değiştiremezsiniz.` : null;

  const mesajKutusu = mesaj && (
    <p role="status" className="rounded-2xl px-3 py-2 text-sm font-semibold print:hidden"
      style={{ background: mesaj.tur === "ok" ? MINT_BG : BLUSH_BG, color: mesaj.tur === "ok" ? MINT : BLUSH }}>{mesaj.metin}</p>
  );

  const form = hedef && (
    <YurtYoklamaFormu ogrenciler={gun.ogrenciler[hedef.grup]} kayit={kayit} pending={pending} kilit={kilit}
      isaretler={taslaklar[taslakAnahtari] ?? baslangic()}
      degistir={(yeni) => setTaslaklar((t) => ({ ...t, [taslakAnahtari]: yeni }))}
      kaydet={(isaretler) => calistir(
        () => yurtYoklamasiKaydet({ tarih: gun.tarih, ...hedef, surum: kayit?.surum ?? null, isaretler: Object.entries(isaretler).map(([anahtar, i]) => ({ anahtar, ...i })) }, okulId),
        `${grupEtiketi(hedef.grup)}, ${OTURUM_BILGISI[hedef.oturum].ad} ${kayit ? "güncellendi" : "kaydedildi"}.`,
        () => { if (yonetici) setHedef(null); })} />
  );

  if (yonetici) {
    return (
      <div className="sfec-fade flex flex-col gap-4">
        <YurtYoklamaGunu gun={gun} bugun={bugun} ay={ay} ayGunleri={ayGunleri} kurumAdi={kurumAdi} pending={pending} mesaj={mesajKutusu}
          form={form} hedef={hedef} hedefSec={(h) => { setMesaj(null); setHedef(h); }} tarihAc={tarihAc} ayAc={ayAc}
          duzelt={(h: Hedef, surum: number, anahtar: string, durum: YoklamaDurumu, not: string) =>
            calistir(() => yurtKaydiDuzelt({ tarih: gun.tarih, ...h, surum, anahtar, durum, not }, okulId), "Düzeltme kaydedildi.")}
          arsivle={(a) => calistir(() => yurtGunuArsivle(gun.tarih, a, okulId), gun.yoklamalar.length === 0 ? (a ? "Gün yurt kapalı olarak işaretlendi." : "Yurt kapalı işareti kaldırıldı.") : a ? "Gün arşivlendi." : "Arşiv açıldı; düzeltme yapabilirsiniz.")} />
      </div>
    );
  }

  return (
    <div className="sfec-fade flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-3xl p-4 sm:p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <div>
          <h1 className="text-xl font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Yurt Yoklaması</h1>
          <p className="text-sm" style={{ color: TEXT_MUTED }}>{uzunTarih(gun.tarih)}{gruplar.length === 1 ? ` · ${grupEtiketi(gruplar[0])}` : ""}</p>
        </div>
        {gruplar.length > 1 && (
          <div className="flex gap-2">
            {gruplar.map((g) => (
              <button key={g} type="button" aria-pressed={hedef?.grup === g} onClick={() => { setMesaj(null); setHedef({ grup: g, oturum: hedef?.oturum ?? "aksam1" }); }}
                className="sfec-btn rounded-xl px-3 py-2 text-sm font-bold"
                style={{ background: hedef?.grup === g ? MINT : BG0, color: hedef?.grup === g ? MINT_ON : TEXT, border: `1px solid ${BORDER}` }}>{grupEtiketi(g)}</button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {gununOturumlari(gun.tarih).map((o) => {
            const alinan = gun.yoklamalar.find((y) => y.grup === hedef?.grup && y.oturum === o);
            const secili = hedef?.oturum === o;
            return (
              <button key={o} type="button" aria-pressed={secili} onClick={() => { setMesaj(null); setHedef({ grup: hedef!.grup, oturum: o }); }}
                className="sfec-btn rounded-xl px-3 py-2 text-left text-sm font-bold"
                style={{ background: secili ? MINT : BG0, color: secili ? MINT_ON : TEXT, border: `1px solid ${secili ? MINT : BORDER}` }}>
                {OTURUM_BILGISI[o].ad}
                <span className="block text-xs font-semibold" style={{ opacity: 0.85 }}>{alinan ? `✓ Gönderildi ${saat(alinan.alindiAt)}` : "Bekliyor"}</span>
              </button>
            );
          })}
        </div>
        {mesajKutusu}
      </section>
      {form}
    </div>
  );
}
