import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from "lucide-react";
import { degisimYonu, KARSILASTIRMA_GUNU, type Degisim, type OncesiSonrasi } from "@/lib/kocluk";
import { BG0, BG1, BLUSH, BORDER, MINT, TEXT, TEXT_MUTED } from "@/lib/theme";

// Öncesi / sonrası kartı (Koçluğum, migration 0193). Koç da öğrenci de aynı
// kartı görür: koçluk başlangıcından önceki 14 gün ile son 14 gün (koçluk
// daha yeniyse başlangıçtan bugüne) yan yana. Amaç öğrencinin ilk günlerden
// itibaren değişimi kendi verisinde görmesi.

function kisaTarih(tarih: string) {
  return new Date(`${tarih}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

function sayiYaz(deger: number | null, birim = "") {
  if (deger === null) return "—";
  return `${deger.toLocaleString("tr-TR", { maximumFractionDigits: 2 })}${birim}`;
}

function DegisimIkonu({ yon }: { yon: Degisim }) {
  if (yon === "artis") return <ArrowUpRight size={16} color={MINT} aria-label="arttı" />;
  if (yon === "azalis") return <ArrowDownRight size={16} color={BLUSH} aria-label="azaldı" />;
  if (yon === "ayni") return <ArrowRight size={16} color={TEXT_MUTED} aria-label="aynı" />;
  return <Minus size={16} color={TEXT_MUTED} aria-label="karşılaştırılamıyor" />;
}

interface Satir { etiket: string; oncesi: number | null; simdi: number | null; birim?: string; esik?: number; aciklama?: string }

export function KoclukOncesiSonrasi({ veri, baslik = "Öncesi / sonrası" }: { veri: OncesiSonrasi; baslik?: string }) {
  const { oncesi, simdi, deneme } = veri;
  const yeni = veri.gecenGun < KARSILASTIRMA_GUNU;
  const satirlar: Satir[] = [
    { etiket: "Kayıt girilen gün (7 günde)", oncesi: oncesi.kayitGunuHaftada, simdi: simdi.kayitGunuHaftada, esik: 0.4 },
    { etiket: "Plana uyum", oncesi: oncesi.planaUyum, simdi: simdi.planaUyum, birim: "%", esik: 3, aciklama: "Programdaki işlerin tamamlanma oranı" },
    { etiket: "Günlük soru", oncesi: oncesi.gunlukSoru, simdi: simdi.gunlukSoru, esik: 1 },
    { etiket: "Doğruluk", oncesi: oncesi.dogruluk, simdi: simdi.dogruluk, birim: "%", esik: 2 },
    { etiket: "Günlük çalışma", oncesi: oncesi.gunlukSureDakika, simdi: simdi.gunlukSureDakika, birim: " dk", esik: 3 },
  ];
  if (deneme) {
    satirlar.push({
      etiket: `Son ${deneme.tur === "BRANS" ? "branş" : deneme.tur} denemesi (net)`,
      oncesi: deneme.oncesi?.net ?? null, simdi: deneme.sonrasi?.net ?? null, esik: 0.5,
      aciklama: [deneme.oncesi ? `öncesi ${kisaTarih(deneme.oncesi.tarih)}` : null, deneme.sonrasi ? `şimdi ${kisaTarih(deneme.sonrasi.tarih)}` : "koçluk başladıktan sonra deneme yok"].filter(Boolean).join(" · "),
    });
  }

  return (
    <section className="rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
      <h2 className="text-base font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>{baslik}</h2>
      <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>
        Öncesi: {kisaTarih(oncesi.baslangic)}–{kisaTarih(oncesi.bitis)} ({oncesi.gunSayisi} gün) · Şimdi: {kisaTarih(simdi.baslangic)}–{kisaTarih(simdi.bitis)} ({simdi.gunSayisi} gün)
      </p>
      {yeni && (
        <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>
          Koçluğun {veri.gecenGun}. günü. Değerler günlük ortalama olduğu için ilk günlerden karşılaştırılabilir; {KARSILASTIRMA_GUNU}. günden sonra hep son {KARSILASTIRMA_GUNU} gün gösterilir.
        </p>
      )}
      <div className="mt-3 overflow-hidden rounded-2xl" style={{ border: `1px solid ${BORDER}` }}>
        <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 px-3 py-2 text-[11px] font-bold uppercase tracking-wide" style={{ background: BG0, color: TEXT_MUTED }}>
          <span>Gösterge</span><span className="w-16 text-right">Öncesi</span><span className="w-16 text-right">Şimdi</span><span className="w-5" />
        </div>
        {satirlar.map((s) => (
          <div key={s.etiket} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-x-3 px-3 py-2" style={{ borderTop: `1px solid ${BORDER}` }}>
            <span className="min-w-0">
              <span className="block text-sm font-semibold" style={{ color: TEXT }}>{s.etiket}</span>
              {s.aciklama && <span className="block text-[11px]" style={{ color: TEXT_MUTED }}>{s.aciklama}</span>}
            </span>
            <span className="w-16 text-right text-sm tabular-nums" style={{ color: TEXT_MUTED }}>{sayiYaz(s.oncesi, s.birim)}</span>
            <span className="w-16 text-right text-sm font-bold tabular-nums" style={{ color: TEXT }}>{sayiYaz(s.simdi, s.birim)}</span>
            <span className="flex w-5 justify-end"><DegisimIkonu yon={degisimYonu(s.oncesi, s.simdi, s.esik)} /></span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px]" style={{ color: TEXT_MUTED }}>
        &quot;Kayıt girilen gün&quot; 7 güne göre; soru, doğruluk ve süre günlük ortalamadır. Veriler Veri Girişi ve Program Yap kayıtlarından hesaplanır.
      </p>
    </section>
  );
}
