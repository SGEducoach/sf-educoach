"use server";

// Deneme konu eşleştirme (kullanıcı isteği, 25.09.2026) — karnelerden gelen
// yayınevi konu/kazanım metinlerini müfredat konularına bağlar
// (kazanim_konu_eslesmeleri, migration 0063). Bu eşleşme Analiz Motoru'nun
// konu hakimiyeti "ölçüm" sinyaline deneme sonuçlarını ekler (bkz.
// konu-hakimiyeti.ts). requireAdmin() pdf-eslesme-actions.ts'teki gerekçeyle
// burada da yeniden tanımlı.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MUFREDAT_KONULARI, havuzKonusu, konuProgramdaMi, ogrenciProgrami, type KonuProgrami } from "@/lib/mufredat-konulari";
import { havuzHedefleri, programKonuCozucuOlustur, type ProgramKonuCozucu } from "@/lib/program-konu-eslesme";
import { programAciktaMi, programaUygunAdaylar, type KonuAdEslesmesi } from "@/lib/konu-ad-eslesmesi";
import { kazanimDersiniKanoniklestir, konuOnerileri, konuOnerisi, type KonuAdayi } from "@/lib/kazanim-konu-oneri";
import { kazanimSorulariniCikar, type OgrenciKarneVerisi } from "@/lib/kazanim-soru-cikarimi";
import type { KarneDersOrtalamasi, KarneTestCevaplari } from "@/lib/karne-birinci-sayfa";

async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/yonetici");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") redirect("/");
  return { supabase, user, admin: createAdminClient() };
}

export interface KazanimSoruBilgisi {
  deneme: string;
  kitapcik: string | null;
  test: string;
  soruSayisi: number;
  sorular: number[];
  kesin: boolean;
}

export interface KazanimEslesmeSatiri {
  ders: string;
  kazanimMetni: string;
  // Bu metnin geçtiği sonuç satırı sayısı (kaç öğrenci × deneme).
  satirSayisi: number;
  oneri: { konu: string; puan: number } | null;
  // Güçlü öneri çıkmayanlar için sıralı zayıf adaylar (kullanıcı isteği
  // 25.09.2026: eşleşmeyenlere de aday gösterilsin). Seçili GELMEZ; tıklanınca
  // yalnızca seçiciye yazılır.
  zayifOneriler: { konu: string; puan: number }[];
  mevcutKonu: string | null;
  // Metnin geldiği öğrencilerin programı (25.12.2026): "yks" 12/mezun, "maarif"
  // 9-11. konu = ekranlarda gerçekten kullanılan karşılık; null = açıkta.
  programlar: { program: KonuProgrami; konu: string | null }[];
  // Karnedeki soru soru cevaplardan çıkarılan soru numaraları (kullanıcı
  // isteği 25.09.2026) — bkz. kazanim-soru-cikarimi.ts.
  sorular: KazanimSoruBilgisi[];
  // Kullanıcı isteği (17.10.2026): eşleştirme talebinin hangi denemeden
  // geldiği yazsın. En yeni deneme önce; ogrenci = o denemede bu kazanımın
  // geldiği öğrenci sayısı.
  denemeler: { etiket: string; tarih: string; ogrenci: number }[];
}

export interface ProgramliAday extends KonuAdayi { programlar: KonuProgrami[] }

export interface KazanimEslesmeVerisi {
  error: string | null;
  satirlar: KazanimEslesmeSatiri[];
  adaylar: Record<string, ProgramliAday[]>;
}

// Kayıtlı eşleştirme + hazır program tablosu: metnin her programdaki karşılığı.
async function cozucuGetir(admin: ReturnType<typeof createAdminClient>) {
  const [{ data: altKonular }, { data: adEslesmeleri }] = await Promise.all([
    admin.from("mufredat_alt_konular").select("ders, ust_konu, alt_baslik").order("sira"),
    admin.from("konu_ad_eslesmeleri").select("ders, kaynak_konu, hedef_konu"),
  ]);
  return programKonuCozucuOlustur(havuzHedefleri(altKonular ?? []), (adEslesmeleri as KonuAdEslesmesi[] | null) ?? []);
}

async function mufredatAdaylari(admin: ReturnType<typeof createAdminClient>): Promise<Record<string, ProgramliAday[]>> {
  const { data: altKonular } = await admin.from("mufredat_alt_konular").select("ders, ust_konu, alt_baslik").order("sira");
  const adaylar: Record<string, ProgramliAday[]> = {};
  const ekle = (ders: string, aday: KonuAdayi, ustKonu: string) => {
    const liste = (adaylar[ders] ??= []);
    const ust = havuzKonusu(ders, ustKonu);
    const programlar = (["yks", "maarif"] as const).filter((p) => !ust || konuProgramdaMi(ust, p));
    if (programlar.length > 0 && !liste.some((a) => a.konu === aday.konu)) liste.push({ ...aday, programlar });
  };
  for (const k of MUFREDAT_KONULARI) ekle(k.ders, { konu: k.konu, etiket: k.konu }, k.konu);
  for (const a of (altKonular as { ders: string; ust_konu: string; alt_baslik: string }[]) ?? []) {
    if (a.ders === "Türkçe (Maarif)") continue; // Eski taslak eşleştirme listesinde görünmez.
    ekle(a.ders, { konu: a.alt_baslik, etiket: `${a.ust_konu} › ${a.alt_baslik}` }, a.ust_konu);
  }
  return adaylar;
}

type KazanimRow = { deneme_id: string; ders: string; kazanim_metni: string; soru: number; dogru: number; yanlis: number };

// Kullanıcı bulgusu (10.12.2026): "eşleşmeyen konu manuel kayıtta çok
// bekliyorum" — ~71 bin konu satırı 1000'erli sayfalarla art arda okunuyordu
// (71 ardışık istek). Sayfalar artık PARALEL_SAYFA'lık dalgalarla aynı anda
// istenir; bir dalgada eksik dolu sayfa gelince durulur (sıra .order() ile sabit).
const PARALEL_SAYFA = 8;
async function sayfaSayfaCek<T>(sorgu: (bas: number, son: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<{ error: string | null; satirlar: T[] }> {
  const satirlar: T[] = [];
  for (let dalga = 0; ; dalga += PARALEL_SAYFA) {
    const sonuclar = await Promise.all(Array.from({ length: PARALEL_SAYFA }, (_, i) => {
      const bas = (dalga + i) * 1000;
      return sorgu(bas, bas + 999);
    }));
    for (const { data, error } of sonuclar) {
      if (error) return { error: error.message, satirlar };
      const sayfa = (data as T[]) ?? [];
      satirlar.push(...sayfa);
      if (sayfa.length < 1000) return { error: null, satirlar };
    }
  }
}

// Karnesi (deneme_karne_ozetleri) olan denemelerde her konunun hangi soru(lar)
// olduğunu çıkarır. Anahtar: "<müfredat dersi>|<kazanım metni>".
type DenemeBilgisi = { student_id: string; tarih: string; tur: string; yayinevi: string | null; program: KonuProgrami };
type DenemeSatiri = Omit<DenemeBilgisi, "program"> & { id: string; students: { classes: { seviye: string } | null } | null };

async function denemeBilgileriniGetir(admin: ReturnType<typeof createAdminClient>, denemeIdleri: string[]): Promise<Map<string, DenemeBilgisi>> {
  const denemeBilgisi = new Map<string, DenemeBilgisi>();
  const parcalar: string[][] = [];
  for (let i = 0; i < denemeIdleri.length; i += 150) parcalar.push(denemeIdleri.slice(i, i + 150));
  for (let i = 0; i < parcalar.length; i += PARALEL_SAYFA) {
    const sonuclar = await Promise.all(parcalar.slice(i, i + PARALEL_SAYFA).map((parca) =>
      admin.from("denemeler").select("id, student_id, tarih, tur, yayinevi, students(classes(seviye))").in("id", parca)));
    for (const { data } of sonuclar) {
      for (const { id, students, ...d } of (data as unknown as DenemeSatiri[]) ?? []) {
        denemeBilgisi.set(id, { ...d, program: ogrenciProgrami(students?.classes?.seviye) });
      }
    }
  }
  return denemeBilgisi;
}

function denemeEtiketi(d: DenemeBilgisi): string {
  const [y, a, g] = d.tarih.split("-");
  return `${g}.${a}.${y} · ${d.tur} · ${d.yayinevi ?? ""}`;
}

async function soruBilgileriniCikar(
  admin: ReturnType<typeof createAdminClient>, kazanimlar: KazanimRow[], denemeBilgisi: Map<string, DenemeBilgisi>,
): Promise<Map<string, KazanimSoruBilgisi[]>> {
  const sonuc = new Map<string, KazanimSoruBilgisi[]>();
  const { error, satirlar: karneler } = await sayfaSayfaCek<{ deneme_id: string; ders_ortalamalari: KarneDersOrtalamasi[]; cevaplar: KarneTestCevaplari[] }>(
    (bas, son) => admin.from("deneme_karne_ozetleri").select("deneme_id, ders_ortalamalari, cevaplar").order("deneme_id").range(bas, son));
  if (error || karneler.length === 0) return sonuc; // migration yoksa ya da karne yoksa soru bilgisi yok
  const karneMap = new Map(karneler.map((k) => [k.deneme_id, k]));

  // Aynı deneme (tarih + tür + yayınevi) altındaki öğrencileri grupla.
  const gruplar = new Map<string, { etiket: string; ogrenciler: Map<string, OgrenciKarneVerisi> }>();
  for (const k of kazanimlar) {
    const karne = karneMap.get(k.deneme_id);
    const d = denemeBilgisi.get(k.deneme_id);
    if (!karne || !d) continue;
    const grupAnahtari = `${d.tarih}|${d.tur}|${(d.yayinevi ?? "").toLocaleUpperCase("tr-TR")}`;
    const grup = gruplar.get(grupAnahtari) ?? { etiket: denemeEtiketi(d), ogrenciler: new Map() };
    const ogr = grup.ogrenciler.get(k.deneme_id)
      ?? { ogrenciId: d.student_id, dersler: karne.ders_ortalamalari ?? [], testler: karne.cevaplar ?? [], kazanimlar: [] };
    ogr.kazanimlar.push({ ders: k.ders, kazanimMetni: k.kazanim_metni, soru: k.soru, dogru: k.dogru, yanlis: k.yanlis });
    grup.ogrenciler.set(k.deneme_id, ogr);
    gruplar.set(grupAnahtari, grup);
  }

  for (const grup of gruplar.values()) {
    for (const s of kazanimSorulariniCikar([...grup.ogrenciler.values()])) {
      const ders = kazanimDersiniKanoniklestir(s.ders);
      if (!ders) continue;
      const anahtar = `${ders}|${s.kazanimMetni}`;
      sonuc.set(anahtar, [...(sonuc.get(anahtar) ?? []), { deneme: grup.etiket, kitapcik: s.kitapcik, test: s.test, soruSayisi: s.soruSayisi, sorular: s.sorular, kesin: s.kesin }]);
    }
  }
  return sonuc;
}

export async function kazanimEslesmeVerisiGetir(): Promise<KazanimEslesmeVerisi> {
  const { admin } = await requireAdmin();
  const sayac = new Map<string, { ders: string; kazanimMetni: string; satirSayisi: number }>();
  const { error: kazanimHatasi, satirlar: kazanimlar } = await sayfaSayfaCek<KazanimRow>((bas, son) => admin.from("deneme_kazanim_sonuclari")
    .select("deneme_id, ders, kazanim_metni, soru, dogru, yanlis").order("id").range(bas, son));
  if (kazanimHatasi) return { error: kazanimHatasi, satirlar: [], adaylar: {} };
  for (const r of kazanimlar) {
    const ders = kazanimDersiniKanoniklestir(r.ders);
    if (!ders) continue;
    const anahtar = `${ders}|${r.kazanim_metni}`;
    const mevcut = sayac.get(anahtar) ?? { ders, kazanimMetni: r.kazanim_metni, satirSayisi: 0 };
    mevcut.satirSayisi++;
    sayac.set(anahtar, mevcut);
  }
  const denemeBilgisi = await denemeBilgileriniGetir(admin, [...new Set(kazanimlar.map((k) => k.deneme_id))]);
  const soruBilgileri = await soruBilgileriniCikar(admin, kazanimlar, denemeBilgisi);

  // Her kazanımın geldiği denemeler (tarih + tür + yayınevi), öğrenci sayısıyla.
  const kaynakDenemeler = new Map<string, Map<string, { etiket: string; tarih: string; ogrenciler: Set<string> }>>();
  for (const r of kazanimlar) {
    const ders = kazanimDersiniKanoniklestir(r.ders);
    const d = denemeBilgisi.get(r.deneme_id);
    if (!ders || !d) continue;
    const anahtar = `${ders}|${r.kazanim_metni}`;
    const denemeler = kaynakDenemeler.get(anahtar) ?? new Map();
    const grupAnahtari = `${d.tarih}|${d.tur}|${(d.yayinevi ?? "").toLocaleUpperCase("tr-TR")}`;
    const grup = denemeler.get(grupAnahtari) ?? { etiket: denemeEtiketi(d), tarih: d.tarih, ogrenciler: new Set<string>() };
    grup.ogrenciler.add(d.student_id);
    denemeler.set(grupAnahtari, grup);
    kaynakDenemeler.set(anahtar, denemeler);
  }

  // Metin hangi programda (ve o programda TYT mi AYT mi) geçiyor.
  const metinProgramlari = new Map<string, Map<KonuProgrami, Set<string>>>();
  for (const r of kazanimlar) {
    const ders = kazanimDersiniKanoniklestir(r.ders);
    const d = denemeBilgisi.get(r.deneme_id);
    if (!ders || !d) continue;
    const programlar = metinProgramlari.get(`${ders}|${r.kazanim_metni}`) ?? new Map<KonuProgrami, Set<string>>();
    programlar.set(d.program, (programlar.get(d.program) ?? new Set<string>()).add(d.tur));
    metinProgramlari.set(`${ders}|${r.kazanim_metni}`, programlar);
  }

  const [{ data: eslesmeler, error: eslesmeHatasi }, adaylar, cozucu] = await Promise.all([
    admin.from("kazanim_konu_eslesmeleri").select("ders, kazanim_metni, konu"),
    mufredatAdaylari(admin),
    cozucuGetir(admin),
  ]);
  if (eslesmeHatasi) return { error: eslesmeHatasi.message, satirlar: [], adaylar: {} };
  const eslesmeMap = new Map(((eslesmeler as { ders: string; kazanim_metni: string; konu: string }[]) ?? [])
    .map((e) => [`${e.ders}|${e.kazanim_metni}`, e.konu]));

  const programKonulari = (anahtar: string, s: { ders: string; kazanimMetni: string }) =>
    (["yks", "maarif"] as const).flatMap((program) => {
      const turler = metinProgramlari.get(anahtar)?.get(program);
      if (!turler) return [];
      const sinav = turler.size === 1 && turler.has("AYT") ? "AYT" : null;
      return [{ program, konu: cozucu.kazanim(program, s.ders, s.kazanimMetni, eslesmeMap.get(anahtar), sinav)?.konu ?? null }];
    });
  const satirlar = [...sayac.entries()].map(([anahtar, s]) => {
    const programlar = programKonulari(anahtar, s);
    const uygunAdaylar = programaUygunAdaylar(adaylar[s.ders] ?? [], programlar);
    return {
      ...s,
      mevcutKonu: eslesmeMap.get(anahtar) ?? null,
      programlar,
      oneri: konuOnerisi(s.kazanimMetni, uygunAdaylar),
      zayifOneriler: konuOnerileri(s.kazanimMetni, uygunAdaylar),
      sorular: soruBilgileri.get(anahtar) ?? [],
      denemeler: [...(kaynakDenemeler.get(anahtar)?.values() ?? [])]
        .map((g) => ({ etiket: g.etiket, tarih: g.tarih, ogrenci: g.ogrenciler.size }))
        .sort((a, b) => b.tarih.localeCompare(a.tarih)),
    };
  })
    // Önce eşleştirilmemişler, sonra ders ve sık geçen önce.
    .sort((a, b) => Number(!programAciktaMi(a.programlar)) - Number(!programAciktaMi(b.programlar))
      || a.ders.localeCompare(b.ders, "tr") || b.satirSayisi - a.satirSayisi);
  return { error: null, satirlar, adaylar };
}

type ProgramKarsiligi = Record<KonuProgrami, string | null>;
function karsiliklariBul(cozucu: ProgramKonuCozucu, ders: string, metin: string, kayitli: string | null): ProgramKarsiligi {
  const bul = (program: KonuProgrami) => cozucu.kazanim(program, ders, metin, kayitli)?.konu ?? null;
  return { yks: bul("yks"), maarif: bul("maarif") };
}

export async function kazanimEslesmeKaydet(
  kayitlar: { ders: string; kazanimMetni: string; konu: string }[],
): Promise<{ error: string | null; kaydedilen: number; kaydedilenler: { ders: string; kazanimMetni: string; konu: string; karsiliklar: ProgramKarsiligi }[] }> {
  const { user, admin } = await requireAdmin();
  const adaylar = await mufredatAdaylari(admin);
  // Yalnızca müfredatta gerçekten olan konular kaydedilir.
  const gecerli = kayitlar.filter((k) => (adaylar[k.ders] ?? []).some((a) => a.konu === k.konu) && k.kazanimMetni.trim());
  if (gecerli.length === 0) return { error: "Kaydedilecek geçerli eşleşme yok.", kaydedilen: 0, kaydedilenler: [] };
  const { error } = await admin.from("kazanim_konu_eslesmeleri").upsert(
    gecerli.map((k) => ({ ders: k.ders, kazanim_metni: k.kazanimMetni, konu: k.konu, created_by: user.id })),
    { onConflict: "ders,kazanim_metni" },
  );
  if (error) return { error: error.message, kaydedilen: 0, kaydedilenler: [] };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "kazanim_konu_eslesme_kaydet", detay: { adet: gecerli.length } });
  // Sayfa yeniden doğrulanmaz (revalidatePath yok): liste kendi durumunu
  // yerelde günceller; /dashboard eşleşmeleri her istekte okur.
  const cozucu = await cozucuGetir(admin);
  return {
    error: null, kaydedilen: gecerli.length,
    kaydedilenler: gecerli.map((k) => ({ ...k, karsiliklar: karsiliklariBul(cozucu, k.ders, k.kazanimMetni, k.konu) })),
  };
}

export async function kazanimEslesmeSil(ders: string, kazanimMetni: string): Promise<{ error: string | null; karsiliklar?: ProgramKarsiligi }> {
  const { user, admin } = await requireAdmin();
  const { error } = await admin.from("kazanim_konu_eslesmeleri").delete().eq("ders", ders).eq("kazanim_metni", kazanimMetni);
  if (error) return { error: error.message };
  await admin.from("admin_audit_log").insert({ actor_id: user.id, eylem: "kazanim_konu_eslesme_sil", detay: { ders, kazanim_metni: kazanimMetni } });
  return { error: null, karsiliklar: karsiliklariBul(await cozucuGetir(admin), ders, kazanimMetni, null) };
}
