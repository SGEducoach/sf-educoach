"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { adNormalize } from "@/lib/validators";
import { KAYIT_ESLESME_YOK, KAYIT_HESAP_VAR } from "@/lib/kayit-hatalari";

// Öğrenci kendi kaydından ÖNCE, veritabanı tetikleyicisinin
// (ogrenci_resmi_bilgilerini_uygula, migration 0089/0096) reddedeceği iki
// durumu aynı kuralla kontrol eder ve öğrenciye nedenini Türkçe söyler.
// Supabase tetikleyici hatasını gizleyip "Database error saving new user"
// döndürdüğü için öğrenci ne yapacağını bilemiyordu (18.12.2026).
//
// Yanıt yalnız "uygun / değil ve neden" içerir; resmî listedeki numara ya da
// başka bir öğrencinin bilgisi döndürülmez. Asıl karar yine tetikleyicide.
export async function ogrenciKayitOnKontrol(input: { schoolId: string; ad: string; okulNo: string }): Promise<{ hata: string | null }> {
  const schoolId = String(input.schoolId ?? "").trim();
  const ad = adNormalize(String(input.ad ?? ""));
  const okulNo = String(input.okulNo ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(schoolId) || !ad || !okulNo) return { hata: null };

  try {
    const admin = createAdminClient();
    const { count: listeSayisi } = await admin.from("resmi_ogrenci_listesi")
      .select("id", { count: "exact", head: true })
      .eq("school_id", schoolId).not("okul_no", "is", null);

    let kontrolNo = okulNo;
    if ((listeSayisi ?? 0) > 0) {
      const { data: resmiId, error } = await admin.rpc("izinli_ogrenci_resmi_kaydi", {
        p_school_id: schoolId, p_ad: ad, p_okul_no: okulNo,
      });
      // "Birden fazla öğrenciyle eşleşiyor" gibi tetikleyicinin kendi Türkçe
      // mesajları olduğu gibi gösterilir.
      if (error) return { hata: error.message?.includes("eşleşiyor") ? error.message : null };
      if (!resmiId) return { hata: KAYIT_ESLESME_YOK };
      // Tetikleyici öğrencinin yazdığı numarayı değil resmî listedekini yazar.
      const { data: resmi } = await admin.from("resmi_ogrenci_listesi").select("okul_no").eq("id", resmiId as string).maybeSingle();
      if (resmi?.okul_no) kontrolNo = resmi.okul_no;
    }

    const { count: hesapSayisi } = await admin.from("students")
      .select("id", { count: "exact", head: true })
      .eq("school_id", schoolId).eq("okul_no", kontrolNo);
    if ((hesapSayisi ?? 0) > 0) return { hata: KAYIT_HESAP_VAR };
    return { hata: null };
  } catch (hata) {
    // Ön kontrol kaydı hiçbir zaman engellememeli; asıl kontrol tetikleyicide.
    console.error("öğrenci kayıt ön kontrolü yapılamadı:", hata);
    return { hata: null };
  }
}
