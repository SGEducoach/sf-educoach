// Yurt Yoklaması bölümünün sunucu tarafı (migration 0199): erişimi çözer,
// bugünün yoklamalarını yükler. Öğretmene yalnız kendi grubu gönderilir;
// arşiv yalnız müdüre ve yurt sorumlusu müdür yardımcısına. Admin panelinde
// (/yonetici/yurt-yoklamasi) okulId seçilen kurumdur; admin aynı ekranda
// öğretmen ve öğrenci cinsiyet bilgisini de düzeltir.
import { createAdminClient } from "@/lib/supabase/admin";
import { yurtAyiGetir, yurtErisimiGetir, yurtGunuGetir } from "@/lib/yurt-yoklamasi-verisi";
import { GRUPLAR, yurtGunu } from "@/lib/yurt-yoklamasi";
import { CinsiyetBilgileri } from "@/components/dashboard/YurtListeStudyosu";
import { yurtVerisiGetir } from "@/lib/yurt-listesi-verisi";
import { YurtYoklamasi } from "@/components/dashboard/YurtYoklamasi";
import { BG1, BORDER, TEXT_MUTED } from "@/lib/theme";

function Bilgi({ metin }: { metin: string }) {
  return (
    <div className="sfec-fade rounded-3xl p-6 text-center" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <p style={{ color: TEXT_MUTED }} className="text-sm">{metin}</p>
    </div>
  );
}

export async function YurtYoklamasiBolumu({ userId, okulId }: { userId: string; okulId?: string }) {
  const admin = createAdminClient();
  const erisim = await yurtErisimiGetir(admin, userId, okulId);
  if (!erisim) return <Bilgi metin="Yurt yoklaması yalnız yurdu olan kurumların öğretmenlerine açıktır." />;
  if (!erisim.yonetici && erisim.gruplar.length === 0) {
    return <Bilgi metin="Hangi grubun yoklamasını alacağınız belli değil: profilinizde cinsiyet bilgisi yok. Müdürünüz Duyurular'daki yurt listeleri ekranından ekleyebilir." />;
  }
  const bugun = yurtGunu();
  const [gun, okul] = await Promise.all([
    yurtGunuGetir(admin, erisim.schoolId, userId, bugun, erisim.yonetici ? GRUPLAR : erisim.gruplar),
    admin.from("schools").select("ad").eq("id", erisim.schoolId).maybeSingle(),
  ]);
  if (!gun) return <Bilgi metin="Yurt yoklaması henüz açılmadı: veritabanı güncellemesi bekleniyor." />;
  const ayGunleri = erisim.yonetici ? await yurtAyiGetir(admin, erisim.schoolId, bugun.slice(0, 7)) : [];
  const cinsiyetVerisi = erisim.adminMi ? { ...(await yurtVerisiGetir(admin, erisim.schoolId, userId, true)), okulId: erisim.schoolId, hazirlayan: erisim.ad } : null;
  const ekran = (
    <YurtYoklamasi key={erisim.schoolId} okulId={erisim.adminMi ? erisim.schoolId : undefined} yonetici={erisim.yonetici} gruplar={erisim.gruplar} bugun={bugun} ilkGun={gun} ilkAyGunleri={ayGunleri}
      kurumAdi={(okul.data?.ad as string | undefined) ?? "Kurumumuz"} />
  );
  if (!cinsiyetVerisi) return ekran;
  return (
    <div className="flex flex-col gap-4">
      {ekran}
      <div className="print:hidden"><CinsiyetBilgileri key={erisim.schoolId} yurt={cinsiyetVerisi} /></div>
    </div>
  );
}
