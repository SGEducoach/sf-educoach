import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { adNormalize, okulNoGecerliMi, sifreGecerliMi, telefonGecerliMi, telefonSanitize } from "@/lib/validators";
import { kullaniciKurumuGetir } from "@/lib/deneme-suresi";
import { kurumErisimiKapaliMi } from "@/lib/kurum-yetkileri";
import { ilkokulMu } from "@/lib/kademe";
import { bildirimGonder } from "@/lib/bildirim-gonder";
import { pushGonderProfile } from "@/lib/push-send";
import { VELI_DOLU_MESAJI, VELI_KAYIT_ESLESMEDI, VELI_SINIRI, kisaAd, ogrenciAdiTutuyorMu } from "@/lib/veli-kayit";

// Velinin doğrudan kaydı (kullanıcı isteği 10.12.2026; kararlar: doğrulama
// "kurum + öğrenci no + öğrencinin adı-soyadı", öğrenciye bildirim, en çok
// 2 veli). Ayrıntı: src/lib/veli-kayit.ts.
//
// Güvenlik:
// - Hesap eski akışlarla AYNI yoldan açılır: 'onaylandi' bir
//   veli_link_requests satırı + request_id meta verisi → handle_new_user
//   veliyi öğrenciye bağlar. Veli girişi (okul + öğrenci no + şifre) değişmez.
// - Öğrenci bulunamazsa ya da ad tutmazsa aynı genel yanıt verilir (kimin
//   kayıtlı olduğu öğrenilemez) ve deneme sayılır: aynı IP'den 15 dakikada
//   MAKS_HATA hatalı denemeden sonra kayıt kademeli olarak kilitlenir
//   (giriş ekranındaki login_attempt_limits tablosu, ayrı anahtarla).
// - Sınır doluyken (2 veli) kayıt açılmaz; veliye VELI_DOLU_MESAJI gösterilir
//   ve adminlere (bildirim + anlık) haber gider — aynı öğrenci için günde bir kez.
// - Açılan her hesap öğrenciye ve öğrencinin diğer velisine bildirilir;
//   tanımadıkları biriyse yönetime bildirebilirler.
const KVKK_ONAY_VERSIYON = "v2-2026-11-13";
const PENCERE_MS = 15 * 60 * 1000;
const ENGEL_MS = 15 * 60 * 1000;
const ENGEL_UST_SINIR_MS = 24 * 60 * 60 * 1000;
const MAKS_HATA = 8;
const ADMIN_BILDIRIM_BASLIGI = "Veli kaydı engellendi: öğrencinin veli sınırı dolu";

type Admin = ReturnType<typeof createAdminClient>;

function istemciIp(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip")?.trim() || "bilinmeyen";
}

function denemeAnahtari(request: NextRequest) {
  return createHash("sha256").update(`${istemciIp(request)}|veli-kayit`).digest("hex");
}

async function hataliDenemeYaz(admin: Admin, anahtar: string, limit: { failed_count: number; window_started_at: string | null; block_count: number | null } | null) {
  const simdi = Date.now();
  const ayniPencere = !!limit?.window_started_at && simdi - new Date(limit.window_started_at).getTime() < PENCERE_MS;
  const sayac = (ayniPencere ? limit?.failed_count ?? 0 : 0) + 1;
  const engel = sayac >= MAKS_HATA;
  const blockCount = (limit?.block_count ?? 0) + (engel ? 1 : 0);
  await admin.from("login_attempt_limits").upsert({
    attempt_key: anahtar, failed_count: engel ? 0 : sayac,
    window_started_at: ayniPencere && limit?.window_started_at ? limit.window_started_at : new Date(simdi).toISOString(),
    blocked_until: engel ? new Date(simdi + Math.min(ENGEL_MS * 2 ** (blockCount - 1), ENGEL_UST_SINIR_MS)).toISOString() : null,
    block_count: blockCount, updated_at: new Date(simdi).toISOString(),
  });
}

async function adminlereBildir(admin: Admin, studentId: string, baslik: string, mesaj: string) {
  // Aynı öğrenci için günde bir kez (kayıt sayfasını tekrar tekrar deneyen
  // kişi adminlerin bildirim kutusunu doldurmasın). İşaret: mesajdaki kayıt kodu.
  const isaret = `[öğrenci ${studentId.slice(0, 8)}]`;
  const birGunOnce = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("bildirimler").select("id", { count: "exact", head: true })
    .eq("baslik", baslik).like("mesaj", `%${isaret}%`).gte("created_at", birGunOnce);
  if ((count ?? 0) > 0) return;
  const { data: yoneticiler } = await admin.from("profiles").select("id").eq("role", "admin");
  for (const y of (yoneticiler ?? []) as { id: string }[]) {
    await bildirimGonder(admin, y.id, "sistem", baslik, `${mesaj} ${isaret}`);
    await pushGonderProfile(admin, y.id, baslik, mesaj, "/yonetici").catch(() => undefined);
  }
}

export async function POST(request: NextRequest) {
  let govde: Record<string, unknown>;
  try {
    govde = await request.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }
  const schoolId = String(govde.school_id ?? "").trim();
  const okulNoHam = String(govde.okul_no ?? "").trim();
  const ogrenciAd = String(govde.ogrenci_ad ?? "");
  const veliAd = adNormalize(String(govde.veli_ad ?? ""));
  const telefon = telefonSanitize(String(govde.telefon ?? ""));
  const { sifre, kvkkOnay } = govde;

  if (!/^[0-9a-f-]{36}$/i.test(schoolId)) return NextResponse.json({ error: "Kurum seçin." }, { status: 400 });
  // Okul numarası (okul) ya da kullanıcı adı (dershane).
  const okulNo = okulNoGecerliMi(okulNoHam) ? okulNoHam : okulNoHam.toLowerCase();
  if (!okulNoGecerliMi(okulNo) && !/^[a-z0-9_]{6,32}$/.test(okulNo)) return NextResponse.json({ error: "Öğrenci numarasını kontrol edin." }, { status: 400 });
  if (ogrenciAd.trim().split(/\s+/).filter(Boolean).length < 2) return NextResponse.json({ error: "Öğrencinin adını ve soyadını yazın." }, { status: 400 });
  if (veliAd.split(/\s+/).filter(Boolean).length < 2 || veliAd.length > 80) return NextResponse.json({ error: "Kendi adınızı ve soyadınızı yazın." }, { status: 400 });
  if (!telefonGecerliMi(telefon)) return NextResponse.json({ error: "Telefon numarasını 10-11 haneli yazın (örn. 05321234567)." }, { status: 400 });
  if (typeof sifre !== "string" || !sifreGecerliMi(sifre)) {
    return NextResponse.json({ error: "Şifre en az 8 karakter olmalı; harf, rakam ve özel işaret içermelidir." }, { status: 400 });
  }
  if (kvkkOnay !== true) return NextResponse.json({ error: "Devam etmek için KVKK aydınlatma metnini onaylamanız gerekiyor." }, { status: 400 });

  const admin = createAdminClient();
  const anahtar = denemeAnahtari(request);
  const { data: limit } = await admin.from("login_attempt_limits")
    .select("failed_count, window_started_at, blocked_until, block_count").eq("attempt_key", anahtar).maybeSingle();
  if (limit?.blocked_until && new Date(limit.blocked_until).getTime() > Date.now()) {
    const dakika = Math.max(1, Math.ceil((new Date(limit.blocked_until).getTime() - Date.now()) / 60_000));
    return NextResponse.json({ error: `Çok fazla hatalı deneme yapıldı. ${dakika} dakika sonra tekrar deneyin.` }, { status: 429 });
  }

  const { data: ogrenci } = await admin.from("students")
    .select("id, okul_no, profiles!students_id_fkey(ad), classes(seviye, sube), schools(ad)")
    .eq("school_id", schoolId).eq("okul_no", okulNo).maybeSingle();
  type OgrenciSatiri = { id: string; okul_no: string; profiles: { ad: string } | null; classes: { seviye: string; sube: string } | null; schools: { ad: string } | null };
  const o = ogrenci as unknown as OgrenciSatiri | null;
  const { data: listeSatirlari } = o
    ? await admin.from("okul_ogrenci_listesi").select("ad_soyad").eq("student_id", o.id)
    : { data: [] };
  const kayitliAdlar = [o?.profiles?.ad, ...((listeSatirlari ?? []) as { ad_soyad: string }[]).map((l) => l.ad_soyad)];
  if (!o || !ogrenciAdiTutuyorMu(ogrenciAd, kayitliAdlar)) {
    await hataliDenemeYaz(admin, anahtar, limit);
    return NextResponse.json({ error: VELI_KAYIT_ESLESMEDI }, { status: 400 });
  }
  if (ilkokulMu(o.classes?.seviye)) {
    return NextResponse.json({ error: "İlkokul velileri sınıf öğretmeninin verdiği veli koduyla kayıt olur. Kodu öğretmeninizden isteyin." }, { status: 400 });
  }
  const kurum = await kullaniciKurumuGetir(admin, o.id, "ogrenci");
  if (kurumErisimiKapaliMi(kurum)) {
    return NextResponse.json({ error: "Kurumun hesabı şu anda kapalı. Okul yönetimiyle iletişime geçin." }, { status: 403 });
  }

  const { data: baglar } = await admin.from("parent_students")
    .select("parent_id, profiles!parent_students_parent_id_fkey(ad, telefon)").eq("student_id", o.id);
  type Bag = { parent_id: string; profiles: { ad: string; telefon: string | null } | null };
  const veliler = (baglar ?? []) as unknown as Bag[];
  if (veliler.some((v) => v.profiles?.telefon && telefonSanitize(v.profiles.telefon) === telefon)) {
    return NextResponse.json({ error: "Bu telefon numarasıyla bu öğrenciye bağlı bir veli hesabı zaten var. Giriş ekranından kurum, öğrenci no ve şifrenizle giriş yapın; şifrenizi unuttuysanız kurumunuzdan sıfırlamasını isteyin." }, { status: 409 });
  }
  const sinif = o.classes ? `${o.classes.seviye}-${o.classes.sube}` : "sınıfsız";
  const kurumAdi = o.schools?.ad ?? "kurum";
  if (veliler.length >= VELI_SINIRI) {
    await adminlereBildir(admin, o.id, ADMIN_BILDIRIM_BASLIGI,
      `${kurumAdi} · ${sinif} · no ${o.okul_no} öğrencisine veli olarak kayıt olmak isteyen kişi engellendi (öğrenciye zaten ${veliler.length} veli bağlı). `
      + `Kayıt olmak isteyen: ${veliAd}, tel. ${telefon}. Bağlı veliler: ${veliler.map((v) => v.profiles?.ad ?? "isimsiz").join(", ")}. `
      + "Kişiyle iletişime geçip doğrulayın; yanlış bağlı veliyi öğrencinin kullanıcı sayfasındaki veli bölümünden kaldırabilirsiniz.");
    return NextResponse.json({ error: VELI_DOLU_MESAJI }, { status: 409 });
  }

  const simdi = new Date().toISOString();
  const { data: talep, error: talepHatasi } = await admin.from("veli_link_requests").insert({
    student_id: o.id, veli_ad: veliAd, veli_telefon: telefon, durum: "onaylandi",
    kod: randomBytes(6).toString("hex").toUpperCase(), onaylanma_at: simdi,
    kod_expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  }).select("id").single();
  if (talepHatasi || !talep) {
    console.error("veli kaydı talebi oluşturulamadı:", talepHatasi?.message);
    return NextResponse.json({ error: "Hesap şu anda açılamadı. Biraz sonra tekrar deneyin." }, { status: 500 });
  }
  const eposta = `veli+${talep.id}@sgeducoach.internal`;
  const { data: olusan, error: olusturmaHatasi } = await admin.auth.admin.createUser({
    email: eposta, password: sifre, email_confirm: true,
    user_metadata: { role: "veli", ad: veliAd, telefon, request_id: talep.id, kvkk_onay_versiyon: KVKK_ONAY_VERSIYON },
  });
  if (olusturmaHatasi || !olusan.user) {
    console.error("veli hesabı oluşturulamadı:", olusturmaHatasi?.message);
    await admin.from("veli_link_requests").delete().eq("id", talep.id);
    return NextResponse.json({ error: "Hesap şu anda açılamadı. Biraz sonra tekrar deneyin." }, { status: 500 });
  }
  await admin.from("profiles").update({ kvkk_onay_at: simdi, kvkk_onay_versiyon: KVKK_ONAY_VERSIYON }).eq("id", olusan.user.id);
  await admin.from("login_attempt_limits").delete().eq("attempt_key", anahtar);

  // Öğrenciye ve (varsa) diğer veliye haber: tanımadıkları biriyse bildirsinler.
  const ogrenciBasligi = "Adına veli hesabı açıldı";
  const ogrenciMesaji = `${veliAd} senin velin olarak SeFu Koç'a kayıt oldu ve hesabına bağlandı. Bu kişi velin değilse hemen rehber öğretmenine ya da site yönetimine bildir.`;
  await bildirimGonder(admin, o.id, "sistem", ogrenciBasligi, ogrenciMesaji);
  await pushGonderProfile(admin, o.id, ogrenciBasligi, ogrenciMesaji).catch(() => undefined);
  for (const v of veliler) {
    await bildirimGonder(admin, v.parent_id, "sistem", "Öğrencinize ikinci veli bağlandı",
      `${veliAd}, ${kisaAd(o.profiles?.ad)} adlı öğrencinizin velisi olarak kayıt oldu. Bu kişiyi tanımıyorsanız site yönetimine başvurun.`);
  }

  // Bu cihazda başka bir oturum açıksa yerine veli oturumu açılır.
  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error: girisHatasi } = await supabase.auth.signInWithPassword({ email: eposta, password: sifre });
  return NextResponse.json({ ok: true, girisYapildi: !girisHatasi });
}
