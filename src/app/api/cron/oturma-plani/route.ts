import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bugununTarihiTR } from "@/lib/tarih";
import { oncekiPlanlar, sinifOturmaVerisiGetir } from "@/lib/oturma-plani-verisi";
import { oturmaPlaniniBildir } from "@/lib/oturma-bildirim";
import { boyuEksikOlanlar, gunEkle, kuraCek, pazartesisi, tarihinDonemi, yerlesimiOku, type PlanTuru } from "@/lib/oturma-plani";

export const maxDuration = 120;

// Oturma Planı cumartesi görevi (kullanıcı isteği 16.12.2026, migration 0195):
// her cumartesi, oturma düzeni olan her sınıfta GEÇERLİ plan türünün gelecek
// haftaya düşen planı öğrencilere bildirilir.
//
//   * haftalik: gelecek haftanın planı; yoksa kura burada çekilir.
//   * aylik: gelecek haftanın pazartesisinin ayının planı; yoksa kura burada
//     çekilir. Aynı ayın planı bir kez bildirilir (bildirildi_at).
//   * sabit: kura çekilmez; plan yeni ya da son bildirimden sonra değiştiyse
//     bildirilir.
//
// Boyu belirlenmemiş öğrencisi olan sınıfta kura çekilmez (zorunlu kriter).
// Öğretmen bildirilmiş planı değiştirirse bildirim kayıtta hemen gider
// (oturma-plani-actions.ts); burada tekrar gönderilmez.
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Yetkisiz" }, { status: 401 });
  }
  const admin = createAdminClient();
  const bugun = bugununTarihiTR();
  const gelecekPazartesi = gunEkle(pazartesisi(bugun), 7);

  const { data: duzenler } = await admin.from("oturma_duzenleri").select("class_id, school_id, gecerli_tur");
  const okulIdleri = [...new Set((duzenler ?? []).map((d) => d.school_id as string))];
  const { data: okullar } = okulIdleri.length > 0
    ? await admin.from("schools").select("id, aktif").in("id", okulIdleri)
    : { data: [] as { id: string; aktif: boolean | null }[] };
  const pasif = new Set((okullar ?? []).filter((o) => o.aktif === false).map((o) => o.id as string));

  let kura = 0, bildirilenPlan = 0, bildirilenOgrenci = 0;
  const atlanan: string[] = [];
  const hatalar: string[] = [];
  for (const satir of duzenler ?? []) {
    const classId = satir.class_id as string;
    if (pasif.has(satir.school_id as string)) continue;
    const tur = (["sabit", "aylik", "haftalik"].includes(satir.gecerli_tur as string) ? satir.gecerli_tur : "haftalik") as PlanTuru;
    const donem = tarihinDonemi(tur, gelecekPazartesi);
    try {
      let sorgu = admin.from("oturma_planlari").select("id, yerlesim, updated_at, bildirildi_at").eq("class_id", classId).eq("tur", tur);
      sorgu = donem === null ? sorgu.is("donem", null) : sorgu.eq("donem", donem);
      const { data: plan } = await sorgu.maybeSingle();
      if (plan && plan.bildirildi_at && plan.bildirildi_at >= plan.updated_at) continue;

      const veri = await sinifOturmaVerisiGetir(admin, classId, bugun);
      let planId = plan?.id as string | undefined;
      let yerlesim = plan ? yerlesimiOku(plan.yerlesim) : null;
      if (!plan) {
        if (tur === "sabit") continue;
        if (veri.ogrenciler.length === 0) continue;
        if (boyuEksikOlanlar(veri.ogrenciler, veri.ayarlar.kriterler).length > 0) { atlanan.push(classId); continue; }
        const sonuc = kuraCek({ ayarlar: veri.ayarlar, ogrenciler: veri.ogrenciler, gecmis: oncekiPlanlar(veri.planlar, tur, donem) });
        const { data: eklenen, error } = await admin.from("oturma_planlari").insert({
          class_id: classId, school_id: satir.school_id, tur, donem, yerlesim: sonuc.yerlesim, olusturan: null,
        }).select("id").single();
        // Öğretmen aynı anda kaydettiyse (benzersiz dizin) onun planı kalır; bir sonraki çalışmada bildirilir.
        if (error || !eklenen) { if (error?.code !== "23505") hatalar.push(`${classId}: kura kaydedilemedi`); continue; }
        planId = eklenen.id as string;
        yerlesim = sonuc.yerlesim;
        kura++;
      }
      const sayi = await oturmaPlaniniBildir(admin, {
        classId, tur, donem, yerlesim: yerlesim!, duzen: veri.ayarlar.duzen, kapiTarafi: veri.kapiTarafi,
      });
      await admin.from("oturma_planlari").update({ bildirildi_at: new Date().toISOString() }).eq("id", planId!);
      bildirilenPlan++;
      bildirilenOgrenci += sayi;
    } catch (e) {
      hatalar.push(`${classId}: ${e instanceof Error ? e.message : "hata"}`);
    }
  }
  return NextResponse.json({ sinif: duzenler?.length ?? 0, kura, bildirilenPlan, bildirilenOgrenci, boyEksikSinif: atlanan.length, hatalar });
}
