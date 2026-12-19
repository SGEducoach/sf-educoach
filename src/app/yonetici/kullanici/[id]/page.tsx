import { OgrenciSonGiris } from "@/components/dashboard/OgrenciSonGiris";
import Link from "next/link";
import { BookOpen, CheckCircle2, School, UserRound, Users } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { analizVerisiGetir } from "@/lib/analiz";
import type { RaporDonemi } from "@/lib/analiz";
import { kohortKarsilastirmasiGetir } from "@/lib/analiz-kohort";
import { denemeKarsilastirmasiGetir } from "@/lib/deneme-karsilastirma";
import { konuHakimiyetiOzetiGetir } from "@/lib/konu-hakimiyeti";
import { kademeBul } from "@/lib/kademe";
import { ortaokulVeliRaporuGetir } from "@/lib/ortaokul-veli-raporu";
import { VeliOrtaokulRaporu } from "@/components/dashboard/VeliOrtaokulRaporu";
import { ilkokulOgrenciRaporuGetir } from "@/lib/ilkokul-gelisim-sorgu";
import { IlkokulGelisimRaporu } from "@/components/dashboard/IlkokulGelisimRaporu";
import { AnalizPaneli } from "@/components/dashboard/AnalizPaneli";
import { Header } from "@/components/dashboard/Header";
import { DashboardYanMenu } from "@/components/dashboard/DashboardYanMenu";
import { DersProgramiYonetimi } from "@/components/dashboard/DersProgramiYonetimi";
import { GeriDonButonu } from "@/components/yonetici/GeriDonButonu";
import { ProfiliYonetToggle } from "@/components/yonetici/ProfiliYonetToggle";
import { OgrenciVeriKayitlari } from "@/components/yonetici/OgrenciVeriKayitlari";
import { OgrenciSonIslemleri } from "@/components/yonetici/OgrenciSonIslemleri";
import type { KullaniciSonuc } from "@/app/yonetici/actions";
import { ogretmenProgramiGetir } from "@/lib/ders-programi";
import { BG1, BG1_ALT, BORDER, MINT, TEXT, TEXT_MUTED } from "@/lib/theme";
import type { UserRole, KurumTuru, KurumKademesi } from "@/lib/types";
import { KarneYukleKarti } from "@/components/dashboard/KarneYukleKarti";

const ROL_ETIKET: Record<UserRole, string> = { ogrenci: "Öğrenci", ogretmen: "Öğretmen", veli: "Veli", mudur: "Müdür", admin: "Yönetici", mezun: "Mezun" };

// "Profili Yönet" (kullanıcı isteği, 26.08.2026): bu sayfa şimdiye kadar
// salt-okunur bir görünümdü — KullaniciDetayYonetimi'nin (düzenleme formu)
// çalışması için KullaniciArama'daki kullaniciAra()'nın döndürdüğüyle aynı
// şekilde KullaniciSonuc biçimine ihtiyacı var. Burada tek kullanıcı için
// aynı alanları ayrı bir sorgu ile topluyoruz (kullaniciAra çoklu-satır
// arama için tasarlandığından doğrudan reuse edilmiyor).
async function kullaniciSonucInsa(
  admin: ReturnType<typeof createAdminClient>,
  profil: { id: string; kullanici_kodu: string; ad: string; email: string | null; telefon: string | null; aktif: boolean },
  role: UserRole,
): Promise<KullaniciSonuc> {
  const { data: moderatorKaydi } = await admin.from("school_moderators").select("profile_id").eq("profile_id", profil.id).maybeSingle();
  const taban: KullaniciSonuc = {
    id: profil.id, kullaniciKodu: profil.kullanici_kodu, ad: profil.ad, email: profil.email, telefon: profil.telefon, role, aktif: profil.aktif,
    okulAdi: null, okulId: null, kurumTuru: null, sinifAdi: null, sinifId: null, okulNo: null, brans: null,
    yurtOgrencisi: null, kurumYurtlu: false, aytAlan: null, hedefBolum: null, hedefNetTyt: null, hedefNetAyt: null,
    moderatorMu: !!moderatorKaydi,
  };
  if (role === "ogrenci" || role === "mezun") {
    const { data } = await admin.from("students")
      .select("okul_no, school_id, class_id, yurt_ogrencisi, ayt_alan, hedef_bolum, hedef_net_tyt, hedef_net_ayt, schools(ad, tur, yurtlu), classes(seviye, sube)")
      .eq("id", profil.id).maybeSingle();
    if (!data) return taban;
    const okul = data.schools as unknown as { ad: string; tur: KurumTuru; yurtlu: boolean | null } | null;
    const sinif = data.classes as unknown as { seviye: string; sube: string } | null;
    return {
      ...taban, okulAdi: okul?.ad ?? null, okulId: data.school_id, kurumTuru: okul?.tur ?? null, sinifAdi: sinif ? `${sinif.seviye}-${sinif.sube}` : null,
      sinifId: data.class_id, okulNo: data.okul_no, yurtOgrencisi: data.yurt_ogrencisi, kurumYurtlu: okul?.yurtlu === true, aytAlan: data.ayt_alan,
      hedefBolum: data.hedef_bolum, hedefNetTyt: data.hedef_net_tyt, hedefNetAyt: data.hedef_net_ayt,
    };
  }
  if (role === "ogretmen" || role === "mudur") {
    const { data } = await admin.from("teachers").select("brans, school_id, schools(ad, tur, yurtlu)").eq("id", profil.id).maybeSingle();
    if (!data) return taban;
    const okul = data.schools as unknown as { ad: string; tur: KurumTuru; yurtlu: boolean | null } | null;
    return { ...taban, okulAdi: okul?.ad ?? null, okulId: data.school_id, kurumTuru: okul?.tur ?? null, kurumYurtlu: okul?.yurtlu === true, brans: data.brans };
  }
  return taban;
}

export default async function KullaniciGoruntulemeSayfasi({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ donem?: string }> }) {
  const { id } = await params;
  const sayfaParametreleri = await searchParams;
  const donem = (["bugun", "haftalik", "aylik", "tum"].includes(sayfaParametreleri.donem ?? "") ? sayfaParametreleri.donem : "tum") as RaporDonemi;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/yonetici");
  const { data: yonetici } = await supabase.from("profiles").select("ad, role").eq("id", user.id).maybeSingle();
  if (!yonetici || yonetici.role !== "admin") redirect("/");

  const admin = createAdminClient();
  const { data: profil } = await admin.from("profiles").select("id, kullanici_kodu, ad, email, telefon, role, aktif, created_at").eq("id", id).maybeSingle();
  if (!profil || profil.role === "admin") notFound();
  const role = profil.role as UserRole;
  const kullaniciSonuc = await kullaniciSonucInsa(admin, profil, role);

  return (
    <div className="sfec-dashboard-shell min-h-dvh w-full flex-1 flex flex-col">
      <Header ad={yonetici.ad} role="admin" aktifBolum="kullanici-yonetimi" />
      <div className="mx-auto flex min-h-[calc(100dvh-6.75rem)] w-full max-w-[100rem] flex-1 items-stretch gap-6 px-4 py-6 sm:px-6 lg:py-7">
        <DashboardYanMenu role="admin" aktifBolum="kullanici-yonetimi" />
        <main id="ana-icerik" className="sfec-dashboard-main min-h-[calc(100dvh-10.25rem)] min-w-0 w-full max-w-4xl flex-1 flex flex-col gap-6">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <GeriDonButonu />
          </div>
          <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: BG1_ALT }}><UserRound size={21} color={MINT} /></div>
                <div className="min-w-0">
                  <h1 className="text-xl font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>{profil.ad}</h1>
                  <p className="mt-1 text-xs" style={{ color: TEXT_MUTED }}>{profil.kullanici_kodu} · {ROL_ETIKET[role]}{kullaniciSonuc.moderatorMu ? " · Moderatör" : ""} · {profil.aktif ? "Aktif hesap" : "Pasif hesap"}</p>
                  <p className="mt-1 break-all text-xs" style={{ color: TEXT_MUTED }}>{[profil.email, profil.telefon].filter(Boolean).join(" · ") || "İletişim bilgisi yok"}</p>
                  {role === "ogrenci" && <div className="mt-1"><OgrenciSonGiris rol="admin" studentId={profil.id} /></div>}
                </div>
              </div>
              <ProfiliYonetToggle kullanici={kullaniciSonuc} />
            </div>
          </section>
          {role === "ogrenci" && <KarneYukleKarti ogrenciId={id} baslik="Karneden Deneme Yükle" />}
          {(role === "ogrenci" || role === "mezun") && <OgrenciSayfasi admin={admin} userId={id} ad={profil.ad} donem={donem} />}
          {(role === "ogretmen" || role === "mudur") && <OgretmenSayfasi admin={admin} userId={id} />}
          {role === "veli" && <VeliSayfasi admin={admin} userId={id} />}
        </main>
      </div>
    </div>
  );
}

type AdminClient = ReturnType<typeof createAdminClient>;

async function OgrenciSayfasi({ admin, userId, ad, donem }: { admin: AdminClient; userId: string; ad: string; donem: RaporDonemi }) {
  const [{ data: ogrenci }, { data: konular }, { data: sorular }, { data: denemeler }] = await Promise.all([
    admin.from("students").select("okul_no, ayt_alan, hedef_bolum, schools(ad, tur), classes(seviye, sube)").eq("id", userId).maybeSingle(),
    admin.from("konu_calismalar").select("id, tarih, ders, konu, sure_dakika").eq("student_id", userId).order("tarih", { ascending: false }),
    admin.from("soru_cozumleri").select("id, tarih, ders, dogru, yanlis, sure_dakika").eq("student_id", userId).order("tarih", { ascending: false }),
    admin.from("denemeler").select("id, tarih, tur").eq("student_id", userId).order("tarih", { ascending: false }),
  ]);
  if (!ogrenci) return <BosKart metin="Öğrenci profili bulunamadı." />;
  const okul = ogrenci.schools as unknown as { ad: string; tur: KurumTuru } | null;
  const sinif = ogrenci.classes as unknown as { seviye: string; sube: string } | null;
  // HATA (16.10.2026): ortaokul ve ilkokul öğrencisinde de YKS analizi ve
  // konu hakimiyeti çalışıyordu; YKS alanı boş olduğu için sayfa çöküyordu.
  // Kademeye göre ilgili rapor gösteriliyor (dashboard'daki öğretmen
  // görünümüyle aynı ayrım).
  const kademe = kademeBul(sinif?.seviye);
  const istemci = admin as Parameters<typeof analizVerisiGetir>[0];
  const [yksVerisi, ortaokulRaporu, ilkokulRaporu] = await Promise.all([
    kademe === "ortaokul" || kademe === "ilkokul"
      ? Promise.resolve(null)
      : Promise.all([
          analizVerisiGetir(istemci, userId, donem),
          konuHakimiyetiOzetiGetir(istemci, userId),
          kohortKarsilastirmasiGetir(istemci, userId),
          denemeKarsilastirmasiGetir(istemci, userId),
        ]),
    kademe === "ortaokul" ? ortaokulVeliRaporuGetir(istemci, userId) : Promise.resolve(null),
    kademe === "ilkokul" ? ilkokulOgrenciRaporuGetir(istemci, userId) : Promise.resolve(null),
  ]);
  return <>
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Bilgi icon={School} etiket="Okul" deger={okul?.ad ?? "—"} />
      <Bilgi icon={Users} etiket="Sınıf" deger={sinif ? `${sinif.seviye}-${sinif.sube}` : "—"} />
      <Bilgi icon={UserRound} etiket={okul?.tur === "dershane" ? "Kullanıcı adı" : "Okul no"} deger={ogrenci.okul_no} />
      <Bilgi icon={CheckCircle2} etiket={kademe === "ortaokul" ? "Hedef meslek" : "Hedef"} deger={ogrenci.hedef_bolum ? ogrenci.hedef_bolum.toLocaleUpperCase("tr-TR") : "—"} />
    </section>
    <OgrenciSonIslemleri studentId={userId} />
    {ilkokulRaporu && <IlkokulGelisimRaporu rapor={ilkokulRaporu} ogrenciAdi={ad} />}
    {ortaokulRaporu && <VeliOrtaokulRaporu rapor={ortaokulRaporu} ogrenciAdi={ad} />}
    {yksVerisi && (
      <AnalizPaneli veri={yksVerisi[0]} ogrenciAdi={ad}
        konuHakimiyetiSatirlari={yksVerisi[1].satirlar} konuHakimiyetiTamGorunum={yksVerisi[1].tamGorunum}
        konuHakimiyetiAytAlan={yksVerisi[1].aytAlan} ogretmenGorunumu kohortKarsilastirma={yksVerisi[2]} denemeKarsilastirma={yksVerisi[3]} />
    )}
    <OgrenciVeriKayitlari gruplar={[
      { baslik: "Konu Çalışmaları", kayitlar: (konular ?? []).map((r) => ({ id: r.id, tur: "konu" as const, metin: `${r.tarih} · ${r.ders} · ${r.konu} · ${r.sure_dakika} dk` })) },
      { baslik: "Soru Çözümleri", kayitlar: (sorular ?? []).map((r) => ({ id: r.id, tur: "soru" as const, metin: `${r.tarih} · ${r.ders} · ${r.dogru}D/${r.yanlis}Y · ${r.sure_dakika} dk` })) },
      { baslik: "Denemeler", kayitlar: (denemeler ?? []).map((r) => ({ id: r.id, tur: "deneme" as const, metin: `${r.tarih} · ${r.tur}` })) },
    ]} />
  </>;
}

async function OgretmenSayfasi({ admin, userId }: { admin: AdminClient; userId: string }) {
  const { data } = await admin.from("teachers").select("brans, school_id, class_id, schools(ad, tur, kademe, grup_kapasitesi), classes(seviye, sube)").eq("id", userId).maybeSingle();
  if (!data) return <BosKart metin="Öğretmen profili bulunamadı." />;
  const okul = data.schools as unknown as { ad: string; tur: "okul" | "dershane"; kademe: string | null; grup_kapasitesi: number | null } | null;
  const sinif = data.classes as unknown as { seviye: string; sube: string } | null;
  const dershaneMi = okul?.tur === "dershane";
  // Kullanıcı isteği (27.09.2026): grup koçunun branş dışında sınıf
  // öğretmenliği ve ders programı yok — bu alanlar gösterilmez.
  const grupKocu = okul?.grup_kapasitesi != null;
  if (grupKocu) {
    const { data: grupOgrencileri } = await admin.from("students").select("id, okul_no, profiles!students_id_fkey(ad), classes(seviye, sube)")
      .eq("school_id", data.school_id).order("okul_no").limit(100);
    type GrupOgrenciRow = { id: string; okul_no: string; profiles: { ad: string } | null; classes: { seviye: string } | null };
    const grupListesi = (grupOgrencileri as unknown as GrupOgrenciRow[]) ?? [];
    return <>
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Bilgi icon={School} etiket="Koçluk grubu" deger={okul?.ad ?? "—"} /><Bilgi icon={BookOpen} etiket="Branş" deger={data.brans} /></section>
      <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}><h2 className="mb-3 text-base font-bold" style={{ color: TEXT }}>Gruptaki Öğrenciler</h2><div className="sfec-ogrenci-listesi">{grupListesi.length === 0 && <p className="text-sm" style={{ color: TEXT_MUTED }}>Öğrenci bulunamadı.</p>}{grupListesi.map((o) => <Link key={o.id} href={`/yonetici/kullanici/${o.id}`} className="sfec-ogrenci-satiri flex items-center justify-between gap-3 px-2 py-3 text-sm" style={{ color: TEXT }}><strong className="min-w-0 truncate">{o.profiles?.ad ?? "İsimsiz"}</strong><span className="max-w-[55%] shrink-0 truncate text-xs" style={{ color: TEXT_MUTED }}>{o.classes ? `${o.classes.seviye}. sınıf` : "—"} · {o.okul_no}</span></Link>)}</div></section>
    </>;
  }
  let ogrenciQuery = admin.from("students").select("id, okul_no, profiles!students_id_fkey(ad), classes(seviye, sube)").order("okul_no").limit(100);
  ogrenciQuery = data.class_id ? ogrenciQuery.eq("class_id", data.class_id) : ogrenciQuery.eq("school_id", data.school_id);
  const [{ data: ogrenciler }, { data: okulSiniflari }, dersProgrami] = await Promise.all([
    ogrenciQuery,
    admin.from("classes").select("id, seviye, sube").eq("school_id", data.school_id),
    ogretmenProgramiGetir(admin as Parameters<typeof ogretmenProgramiGetir>[0], userId),
  ]);
  type OgrenciRow = { id: string; okul_no: string; profiles: { ad: string } | null; classes: { seviye: string; sube: string } | null };
  const liste = (ogrenciler as unknown as OgrenciRow[]) ?? [];
  return <>
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-3"><Bilgi icon={School} etiket="Okul" deger={okul?.ad ?? "—"} /><Bilgi icon={BookOpen} etiket="Branş" deger={data.brans} /><Bilgi icon={Users} etiket="Sınıf öğretmenliği" deger={sinif ? `${sinif.seviye}-${sinif.sube}` : "Atanmamış"} /></section>
    <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <h2 className="mb-3 text-base font-bold" style={{ color: TEXT }}>Ders Programı</h2>
      <DersProgramiYonetimi teacherId={userId} dershaneMi={dershaneMi} kademe={okul?.kademe as KurumKademesi | null} siniflar={(okulSiniflari ?? []) as { id: string; seviye: string; sube: string }[]} satirlar={dersProgrami} />
    </section>
    <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}><h2 className="mb-3 text-base font-bold" style={{ color: TEXT }}>{data.class_id ? "Sınıfındaki öğrenciler" : "Okuldaki öğrenciler"}</h2><div className="sfec-ogrenci-listesi">{liste.length === 0 && <p className="text-sm" style={{ color: TEXT_MUTED }}>Öğrenci bulunamadı.</p>}{liste.map((o) => <Link key={o.id} href={`/yonetici/kullanici/${o.id}`} className="sfec-ogrenci-satiri flex items-center justify-between gap-3 px-2 py-3 text-sm" style={{ color: TEXT }}><strong className="min-w-0 truncate">{o.profiles?.ad ?? "İsimsiz"}</strong><span className="max-w-[55%] shrink-0 truncate text-xs" style={{ color: TEXT_MUTED }}>{o.classes ? `${o.classes.seviye}-${o.classes.sube}` : "—"} · #{o.okul_no}</span></Link>)}</div></section>
  </>;
}

async function VeliSayfasi({ admin, userId }: { admin: AdminClient; userId: string }) {
  const { data } = await admin.from("parent_students").select("students(id, okul_no, profiles!students_id_fkey(ad), schools(ad), classes(seviye, sube))").eq("parent_id", userId);
  type Row = { students: { id: string; okul_no: string; profiles: { ad: string } | null; schools: { ad: string } | null; classes: { seviye: string; sube: string } | null } | null };
  const satirlar = (data as unknown as Row[]) ?? [];
  return <section className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}><h2 className="mb-3 text-base font-bold" style={{ color: TEXT }}>Bağlı Öğrenciler</h2><div className="sfec-ogrenci-listesi">{satirlar.length === 0 && <p className="text-sm" style={{ color: TEXT_MUTED }}>Bağlı öğrenci yok.</p>}{satirlar.map((r) => r.students && <Link key={r.students.id} href={`/yonetici/kullanici/${r.students.id}`} className="sfec-ogrenci-satiri flex items-center justify-between gap-3 px-2 py-3" style={{ color: TEXT }}><strong className="min-w-0 truncate">{r.students.profiles?.ad ?? "İsimsiz"}</strong><span className="max-w-[55%] shrink-0 truncate text-right text-xs" style={{ color: TEXT_MUTED }}>{r.students.schools?.ad ?? "—"} · {r.students.classes ? `${r.students.classes.seviye}-${r.students.classes.sube}` : "—"} · #{r.students.okul_no}</span></Link>)}</div></section>;
}

function Bilgi({ icon: Icon, etiket, deger }: { icon: typeof School; etiket: string; deger: string }) { return <div className="rounded-2xl p-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}><Icon size={17} color={MINT} /><div className="mt-2 text-[10px] font-bold uppercase" style={{ color: TEXT_MUTED }}>{etiket}</div><div className="mt-1 text-sm font-bold" style={{ color: TEXT }}>{deger}</div></div>; }
function BosKart({ metin }: { metin: string }) { return <div className="rounded-2xl p-5 text-sm" style={{ background: BG1, border: `2px solid ${BORDER}`, color: TEXT_MUTED }}>{metin}</div>; }
