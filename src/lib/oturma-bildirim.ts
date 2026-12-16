import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import { bildirimGonder } from "@/lib/bildirim-gonder";
import { pushGonderProfile } from "@/lib/push-send";
import { sinifListesiGetir } from "@/lib/oturma-plani-verisi";
import {
  oturmaBildirimi, yerlesimiDuzeneUyarla, yerTarifi,
  type KapiTarafi, type PlanTuru, type SinifDuzeni, type Yerlesim,
} from "@/lib/oturma-plani";

// Oturma planı öğrenci bildirimi (kullanıcı isteği 16.12.2026): "Yeni haftada
// pencere tarafında 3. sırada oturacaksın." Yalnız hesabı olan öğrenciye ve
// yalnız KENDİ yeri gider; kriterler, sıra arkadaşı ya da başka öğrencinin yeri
// bildirime girmez.
//
// oncekiYerlesim verilirse (öğretmen bildirilmiş bir planı değiştirdi) yalnız
// yeri değişen öğrencilere "Oturma yerin değişti" gider.

type Admin = ReturnType<typeof createAdminClient>;

export interface BildirilecekPlan {
  classId: string;
  tur: PlanTuru;
  donem: string | null;
  yerlesim: Yerlesim;
  duzen: SinifDuzeni;
  kapiTarafi: KapiTarafi;
  oncekiYerlesim?: Yerlesim | null;
}

export async function oturmaPlaniniBildir(admin: Admin, plan: BildirilecekPlan): Promise<number> {
  const liste = await sinifListesiGetir(admin, plan.classId);
  const hesap = new Map(liste.filter((o) => o.studentId).map((o) => [o.id, o.studentId!]));
  const oncekiYeri = new Map(Object.entries(plan.oncekiYerlesim ?? {}).map(([yer, id]) => [id, yer]));
  const degisiklik = !!plan.oncekiYerlesim;

  const gonderilecekler: { profileId: string; baslik: string; mesaj: string }[] = [];
  for (const [yer, listeId] of Object.entries(yerlesimiDuzeneUyarla(plan.duzen, plan.yerlesim))) {
    const profileId = hesap.get(listeId);
    if (!profileId) continue;
    if (degisiklik && oncekiYeri.get(listeId) === yer) continue;
    const tarif = yerTarifi(plan.duzen, plan.kapiTarafi, yer);
    if (!tarif) continue;
    gonderilecekler.push({ profileId, ...oturmaBildirimi(plan.tur, plan.donem, tarif, degisiklik) });
  }

  // Sınıf 50 kişiyi geçmez; push gönderimi sırayla değil küçük gruplarla.
  for (let i = 0; i < gonderilecekler.length; i += 10) {
    await Promise.all(gonderilecekler.slice(i, i + 10).map(async (g) => {
      try {
        await bildirimGonder(admin, g.profileId, "sistem", g.baslik, g.mesaj);
        await pushGonderProfile(admin, g.profileId, g.baslik, g.mesaj, "/dashboard");
      } catch (e) {
        console.error("oturma planı bildirimi gönderilemedi", e);
      }
    }));
  }
  return gonderilecekler.length;
}
