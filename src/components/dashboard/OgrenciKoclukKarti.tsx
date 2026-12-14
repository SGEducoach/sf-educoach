import { Compass } from "lucide-react";
import type { OgrenciKoclugu } from "@/lib/kocluk-verisi";
import { KoclukOncesiSonrasi } from "@/components/dashboard/KoclukOncesiSonrasi";
import { BG0, BG1, BORDER, MINT, MINT_BG, TEXT, TEXT_MUTED } from "@/lib/theme";

// Öğrencinin Ana Sayfasındaki koçluk kartı (migration 0193): koçun son
// görüşmede birlikte belirlediği haftalık öncelik ve eğer-o zaman planı,
// altında öncesi/sonrası. Koç notu, engel ve güven gibi alanlar buraya gelmez.

function tarihYaz(tarih: string) {
  return new Date(`${tarih}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
}

export function OgrenciKoclukKarti({ kocluk }: { kocluk: OgrenciKoclugu }) {
  const g = kocluk.sonGorusme;
  return (
    <div className="flex flex-col gap-4 print:hidden">
      <section className="sfec-fade rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <h2 className="flex items-center gap-2 text-base font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>
          <Compass size={18} color={MINT} /> Koçluğum · {kocluk.kocAdi}
        </h2>
        {g ? (
          <div className="mt-3 rounded-2xl p-4" style={{ background: MINT_BG }}>
            <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: MINT }}>Bu haftanın tek önceliği · {tarihYaz(g.tarih)}</p>
            <p className="mt-1 text-base font-bold" style={{ color: TEXT }}>{g.oncelik}</p>
            {g.egerPlani && (
              <p className="mt-2 rounded-xl px-3 py-2 text-sm" style={{ background: BG0, color: TEXT }}>
                <b>Planım:</b> {g.egerPlani}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>
            Koçluğun {tarihYaz(kocluk.baslangic)} tarihinde başladı. İlk görüşmede bu haftanın önceliğini birlikte belirleyeceksiniz.
          </p>
        )}
        <p className="mt-3 text-xs" style={{ color: TEXT_MUTED }}>
          Her akşam Veri Girişi&apos;ne 2 dakika ayır: aşağıdaki karşılaştırma senin kayıtlarından hesaplanıyor.
        </p>
      </section>
      <KoclukOncesiSonrasi veri={kocluk.oncesiSonrasi} baslik="Koçluk öncesi ve şimdi" />
    </div>
  );
}
