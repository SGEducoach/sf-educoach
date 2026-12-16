// Oturma Planı bölümünün sunucu tarafı (migration 0195): yetkiyi çözer,
// seçili sınıfın listesini, kriterlerini, planlarını ve çıktı imzalarını
// yükler. Düzenleme yetkisi olmayan (müdür, rehberlik servisi) kullanıcıya
// kriterler, cinsiyet ve başarı bilgisi GÖNDERİLMEZ; yalnız plan gider.
import { createAdminClient } from "@/lib/supabase/admin";
import { oturmaErisimi, oturmaImzalariGetir, sinifOturmaVerisiGetir, type SinifOturmaVerisi } from "@/lib/oturma-plani-verisi";
import { bugununTarihiTR } from "@/lib/tarih";
import { OturmaPlani } from "@/components/dashboard/OturmaPlani";
import { BG1, BORDER, TEXT_MUTED } from "@/lib/theme";

export async function OturmaPlaniBolumu({ userId, secilenSinifId }: { userId: string; secilenSinifId?: string }) {
  const admin = createAdminClient();
  const erisim = await oturmaErisimi(admin, userId);
  if (!erisim) {
    return (
      <div className="sfec-fade rounded-3xl p-6 text-center" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
        <p style={{ color: TEXT_MUTED }} className="text-sm">Oturma planı sınıf öğretmenlerine açıktır. Size bir sınıf atanmamış.</p>
      </div>
    );
  }
  const sinif = erisim.siniflar.find((s) => s.id === secilenSinifId)
    ?? erisim.siniflar.find((s) => s.id === erisim.kendiSinifi)
    ?? erisim.siniflar[0];
  const duzenleyebilir = sinif.id === erisim.kendiSinifi;
  const bugun = bugununTarihiTR();
  const [veri, imzalar] = await Promise.all([
    sinifOturmaVerisiGetir(admin, sinif.id, bugun),
    oturmaImzalariGetir(admin, sinif.id, erisim.schoolId),
  ]);
  const gonderilecek: SinifOturmaVerisi = duzenleyebilir ? veri : {
    ...veri,
    ogrenciler: veri.ogrenciler.map((o) => ({ ...o, cinsiyet: null, basari: null })),
    ayarlar: { ...veri.ayarlar, kriterler: {}, ayrilar: [], basariDengesi: false, cinsiyetKurali: "farketmez" },
  };
  return (
    <OturmaPlani key={sinif.id} sinif={sinif} siniflar={erisim.siniflar} duzenleyebilir={duzenleyebilir}
      veri={gonderilecek} bugun={bugun} imzalar={imzalar} />
  );
}
