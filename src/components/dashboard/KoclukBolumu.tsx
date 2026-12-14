// Koçluğum bölümünün sunucu tarafı (migration 0193): yetkiyi çözer, koçun
// öğrencilerini, ekleme adaylarını ve seçili öğrencinin görüşme geçmişi ile
// öncesi/sonrası verisini yükler.
import { createAdminClient } from "@/lib/supabase/admin";
import {
  koclukAdaylariGetir, koclukErisimi, koclukGorusmeleriGetir, koclukOgrencileriGetir, oncesiSonrasiGetir,
} from "@/lib/kocluk-verisi";
import { bugununTarihiTR } from "@/lib/tarih";
import { Koclugum, type KoclukSecimi } from "@/components/dashboard/Koclugum";
import { BG1, BORDER, TEXT_MUTED } from "@/lib/theme";

export async function KoclukBolumu({ userId, secilenOgrenciId }: { userId: string; secilenOgrenciId?: string }) {
  const admin = createAdminClient();
  const erisim = await koclukErisimi(admin, userId);
  if (!erisim) {
    return (
      <div className="sfec-fade rounded-3xl p-6 text-center" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
        <p style={{ color: TEXT_MUTED }} className="text-sm">Koçluğum yalnız öğretmen hesaplarına açıktır.</p>
      </div>
    );
  }
  const bugun = bugununTarihiTR();
  const [ogrenciler, adaylar] = await Promise.all([
    koclukOgrencileriGetir(admin, erisim.kocId),
    koclukAdaylariGetir(admin, erisim.schoolId),
  ]);
  const secili = ogrenciler.find((o) => o.studentId === secilenOgrenciId) ?? (ogrenciler.length === 1 ? ogrenciler[0] : undefined);
  let secim: KoclukSecimi | null = null;
  if (secili) {
    const [gorusmeler, oncesiSonrasi] = await Promise.all([
      koclukGorusmeleriGetir(admin, secili.koclukId),
      oncesiSonrasiGetir(admin, secili.studentId, secili.baslangic, bugun),
    ]);
    secim = { ogrenci: secili, gorusmeler, oncesiSonrasi };
  }
  return <Koclugum ogrenciler={ogrenciler} adaylar={adaylar} secim={secim} bugun={bugun} />;
}
