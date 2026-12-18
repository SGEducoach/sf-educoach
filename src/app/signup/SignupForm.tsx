"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { GraduationCap, BookOpen, Users, ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AytAlan, KurumTuru, School, SchoolClass, UserRole } from "@/lib/types";
import { hedefEtiketi, kademeBul, panelBransListesi } from "@/lib/kademe";
import { AYT_ALAN_ETIKET, dokuzOnSinifMi, sinifSiraKarsilastir } from "@/lib/types";
import {
  BG0, BG1, BORDER, BORDER_STRONG, MINT, MINT_BG, MINT_ON, TEXT, TEXT_MUTED, BLUSH,
} from "@/lib/theme";
import { KURUM_ETIKET } from "@/lib/kurum";
import {
  telefonSanitize, telefonGecerliMi, okulNoSanitize, sifreGecerliMi, SIFRE_IPUCU, TELEFON_IPUCU, adNormalize, hedefBolumNormalize, rastgeleSifre,
  kullaniciAdiSanitize,
} from "@/lib/validators";
import { YukleniyorOverlay } from "@/components/YukleniyorOverlay";
import { kayitHatasiMesaji } from "@/lib/kayit-hatalari";
import { ogrenciKayitOnKontrol } from "./ogrenci-kayit-actions";
import { VELI_KVKK_METNI } from "@/lib/veli-kvkk";
import { SeFuMarkaAdi, SeFuSlogan } from "@/components/SeFuWordmark";
import { KurumTuruSecici } from "@/components/KurumTuruSecici";

const rolSecenekleri: { id: UserRole; ad: string; icon: typeof BookOpen }[] = [
  { id: "ogrenci", ad: "Öğrenci", icon: BookOpen },
  { id: "ogretmen", ad: "Öğretmen", icon: GraduationCap },
  { id: "veli", ad: "Veli", icon: Users },
];

function Etiket({ children }: { children: React.ReactNode }) {
  return <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">{children}</span>;
}

function Girdi(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input {...props}
      className={`text-sm px-3 py-2 rounded-xl outline-none w-full ${props.className ?? ""}`}
      style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
  );
}

function Secim({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props}
      className="text-sm px-3 py-2 rounded-xl outline-none w-full"
      style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
      {children}
    </select>
  );
}

// ============ Kayıt kuralları onayı ============
// Onay sadece tarayıcıda (localStorage) tutuluyor; metin ve versiyonu artık
// admin panelinden düzenlenip app_ayarlari tablosundan geliyor (bkz.
// src/app/signup/page.tsx, src/lib/app-ayarlari.ts). Admin metni her
// güncellediğinde versiyon otomatik bump'lanır, böylece daha önce eski
// metni kabul etmiş kullanıcılara yeni metin tekrar sorulur.
const KURALLAR_STORAGE_KEY = "sfec_kurallar_kabul";

function kurallarOnayliMi(versiyon: string) {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KURALLAR_STORAGE_KEY) === versiyon;
  } catch {
    return false;
  }
}

function KurallarModal({ metin, versiyon, onKabul }: { metin: string; versiyon: string; onKabul: () => void }) {
  const [okundu, setOkundu] = useState(false);

  function kabulEt() {
    try {
      window.localStorage.setItem(KURALLAR_STORAGE_KEY, versiyon);
    } catch {
      // localStorage kullanılamıyorsa (ör. gizli sekme) sessizce devam et —
      // her seferinde tekrar sorulur, işlevi engellemez.
    }
    onKabul();
  }

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center px-4 py-8" style={{ background: "rgba(0,0,0,0.65)" }}>
      <div className="w-full max-w-md rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}`, maxHeight: "90vh" }}>
        <h2 style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-lg font-bold">Kayıt ve kullanım kuralları</h2>
        <div className="overflow-y-auto rounded-xl p-3.5 text-xs leading-relaxed whitespace-pre-line"
          style={{ background: BG0, color: TEXT_MUTED, border: `2px solid ${BORDER_STRONG}`, maxHeight: "45vh" }}>
          {metin}
        </div>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" checked={okundu} onChange={(e) => setOkundu(e.target.checked)} className="mt-0.5" />
          <span style={{ color: TEXT }} className="text-xs font-semibold">Kuralları okudum, kabul ediyorum.</span>
        </label>
        <button type="button" disabled={!okundu} onClick={kabulEt}
          className="sfec-btn text-sm font-bold py-2.5 rounded-xl disabled:opacity-50"
          style={{ background: MINT, color: MINT_ON }}>
          Devam et
        </button>
      </div>
    </div>
  );
}

export default function SignupForm({ kurallarMetni, kurallarVersiyon }: { kurallarMetni: string; kurallarVersiyon: string }) {
  const router = useRouter();
  const supabase = createClient();

  const [kurumTuru, setKurumTuru] = useState<KurumTuru>("okul");
  const [role, setRole] = useState<UserRole>("ogrenci");
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [kurallarKabul, setKurallarKabul] = useState(false);

  useEffect(() => {
    // Pasif (arşivlenmiş) kurumlar kayıt listesinde görünmez (kullanıcı isteği 28.10.2026).
    supabase.from("schools").select("*").eq("tur", kurumTuru).neq("aktif", false).then(({ data }) => setSchools((data as School[]) ?? []));
    supabase.from("classes").select("*").then(({ data }) => {
      setClasses(((data as SchoolClass[]) ?? []).sort(sinifSiraKarsilastir));
    });
  }, [supabase, kurumTuru]);

  useEffect(() => {
    const zamanlayici = window.setTimeout(() => setKurallarKabul(kurallarOnayliMi(kurallarVersiyon)), 0);
    return () => window.clearTimeout(zamanlayici);
  }, [kurallarVersiyon]);

  if (!kurallarKabul) {
    return <KurallarModal metin={kurallarMetni} versiyon={kurallarVersiyon} onKabul={() => setKurallarKabul(true)} />;
  }

  return (
    <div style={{ minHeight: "100vh", background: BG0 }} className="flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <Image src="/logo.png" alt="www.sefukoc.com" width={1258} height={837} className="sfec-brand-logo h-24 w-auto max-w-full object-contain mb-2" priority />
          <SeFuMarkaAdi as="h1" className="text-2xl font-extrabold leading-none" />
          <p className="text-xs mt-1 italic"><SeFuSlogan /></p>
          <p style={{ color: TEXT }} className="text-sm font-bold mt-2">Hesap oluşturun</p>
        </div>

        <KurumTuruSecici deger={kurumTuru} onChange={setKurumTuru} />

        <div className="flex gap-1 p-1 rounded-full mb-4" style={{ background: "rgba(255,255,255,0.06)", border: `2px solid ${BORDER}` }}>
          {rolSecenekleri.map((r) => {
            const Icon = r.icon;
            const aktif = role === r.id;
            return (
              <button
                key={r.id} type="button" onClick={() => setRole(r.id)}
                className="sfec-btn flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-full text-[12px] font-bold"
                style={{ background: aktif ? MINT : "transparent", color: aktif ? MINT_ON : TEXT_MUTED }}>
                <Icon size={13} /> {r.ad}
              </button>
            );
          })}
        </div>

        {/* key={kurumTuru}: tur değişince bu bileşenler yeniden mount olur,
            kendi local schoolId/classId state'leri otomatik temizlenir. */}
        {role === "ogrenci" && kurumTuru === "dershane" && <DershaneOgrenciBilgisi />}
        {role === "ogrenci" && kurumTuru === "okul" && <OgrenciKayit key={kurumTuru} kurumTuru={kurumTuru} schools={schools} classes={classes} router={router} supabase={supabase} />}
        {role === "ogretmen" && <OgretmenKayit key={kurumTuru} kurumTuru={kurumTuru} schools={schools} classes={classes} router={router} supabase={supabase} />}
        {role === "veli" && <VeliKayitBolumu key={kurumTuru} kurumTuru={kurumTuru} schools={schools} />}

        <p style={{ color: TEXT_MUTED }} className="text-xs text-center mt-5">
          Zaten hesabınız var mı?{" "}
          <Link href="/login" style={{ color: MINT }} className="font-semibold">Giriş yapın</Link>
        </p>
      </div>
    </div>
  );
}

// ============ ÖĞRENCİ ============
// Kullanıcı isteği (26.08.2026): veli akışındaki (bkz. KVKK_METNI, aşağıda)
// gibi öğrenci kaydında da kendi verisinin işlenmesine dair ayrı, tam bir
// KVKK Aydınlatma Metni + onay isteniyor — daha önce sadece genel "Kayıt
// ve kullanım kuralları" metninin kısa bir bölümünde değiniliyordu. Onay
// kalıcı olarak profiles.kvkk_onay_at/kvkk_onay_versiyon'a yazılıyor (bkz.
// migration 0080 — handle_new_user() artık bu metadata'yı da okuyor).
// v2 (13.11.2026): veri sorumlusu okul, SeFu Koç veri işleyen; moderatör
// erişimi, veli daveti ve mezun hesabı eklendi (docs/KVKK_TASLAK_MEZUN_VELI_DAVET.md).
const OGRENCI_KVKK_VERSIYON = "v2-2026-11-13";
const OGRENCI_KVKK_METNI = `Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca kişisel verilerinizin işlenmesi hakkında sizi bilgilendirmek için hazırlanmıştır.

Veri sorumlusu: kayıtlı olduğunuz okul/dershane veri sorumlusudur. SeFu Koç (www.sefukoc.com), okulunuz adına ve onun talimatıyla veriyi işleyen hizmet sağlayıcıdır (veri işleyen).

İşlenen veriler: adınız-soyadınız, okul/sınıf bilginiz, iletişim bilgileriniz (e-posta, telefon), akademik performans verileriniz (deneme sonuçları, çalışma kayıtları, soru çözüm istatistikleri, motivasyon durumu).

İşleme amacı: akademik gelişiminizin takip edilmesi, öğretmeniniz tarafından değerlendirilmesi, size ve (varsa) bağlı velinize bu veriler hakkında bildirim ve rapor sunulması.

Hukuki sebep: KVKK madde 5/2-c (bir sözleşmenin kurulması/ifasıyla doğrudan ilgili olması) ve madde 5/2-f (veri sorumlusunun meşru menfaati).

Veri aktarımı: verileriniz; okul/dershane yönetiminiz, öğretmenleriniz, rehberlik servisiniz ve (bağlıysa) veliniz dışında, Platform'un altyapı sağlayıcıları (barındırma, veritabanı, e-posta ve SMS hizmetleri) hariç üçüncü kişilerle paylaşılmaz, satılmaz ve reklam için kullanılmaz.

Kurum yetkililerinin erişimi: okulunuzun yetkilendirdiği kurum moderatörü, hesap işlemleri (giriş sorunları, sınıf değişikliği, hesap açma-kapama) için adınızı, okul numaranızı, sınıfınızı, e-posta adresinizi, hesap durumunuzu ve bağlı velinizin adını görebilir. Telefon numaraları bu ekranda gizlenmiş gösterilir; tam numara yalnız gerektiğinde açılır ve her açılış kayıt altına alınır. Moderatör akademik ve rehberlik verilerinizi bu ekranda görmez.

Velinizi davet etmeniz: panelinizdeki "Velimi Davet Et" bölümünden velinize tek kullanımlık, 7 gün geçerli bir bağlantı gönderebilirsiniz. Veliniz bu bağlantıyla hesap açtığında hesabınıza bağlanır ve akademik verilerinizi (deneme sonuçları, çalışma kayıtları, ödevler, raporlar) görebilir. Bağlantıyı yalnız kendi velinizle paylaşın; başkasının eline geçtiğini düşünüyorsanız aynı bölümden iptal edin.

Mezun olduğunuzda: 12. sınıfı bitirdiğinizde okulunuz hesabınızı mezun hesabına çevirebilir. Hesabınız silinmez: aynı okul numarası ve şifreyle giriş yapmaya, eski deneme sonuçlarınızı görmeye devam edersiniz. Adınız, okul numaranız, mezuniyet yılınız ve (varsa) e-posta ve telefonunuz okulunuzun mezun kayıtlarına aktarılır.

Saklama süresi: hesabınız aktif olduğu sürece saklanır; hesap kapatma talebinizde makul süre içinde silinir. Mezun hesabı ve mezun kaydı mezuniyetten itibaren 5 yıl saklanır; silinmesini istediğinizde makul süre içinde silinir.

Haklarınız: KVKK madde 11 kapsamında verilerinizin düzeltilmesini, silinmesini, işlenme amacını öğrenmeyi talep etme gibi haklara sahipsiniz. Talepleriniz için okulunuza ya da sefukoc@gmail.com adresine başvurabilirsiniz.

Okudum: Yukarıdaki aydınlatma metnini okudum ve anladım.`;

function OgrenciKayit({ kurumTuru, schools, classes, router, supabase }: {
  kurumTuru: KurumTuru; schools: School[]; classes: SchoolClass[]; router: ReturnType<typeof useRouter>;
  supabase: ReturnType<typeof createClient>;
}) {
  const [adim, setAdim] = useState<1 | 2>(1);
  const [ad, setAd] = useState("");
  const [okulNo, setOkulNo] = useState("");
  const [email, setEmail] = useState("");
  const [telefon, setTelefon] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [classId, setClassId] = useState("");
  const [aytAlan, setAytAlan] = useState<AytAlan>("SAY");
  const [hedefBolum, setHedefBolum] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [basarili, setBasarili] = useState(false);
  const [geciciSifre, setGeciciSifre] = useState("");
  const [oturumVar, setOturumVar] = useState(false);
  const [kvkkOnay, setKvkkOnay] = useState(false);

  const sinifOptions = classes.filter((c) => c.school_id === schoolId);
  // 9-10. sınıfta TYT/AYT sorulmuyor — Branş Denemesi modeli kullanılıyor
  // (bkz. 9_10_sinif_ekleme_senaryosu.pdf); orada varsayılan "SAY" gönderilir
  // ve öğrenciye hiçbir yerde gösterilmez.
  //
  // ORTAOKULDA ise ayt_alan artık NULL gidiyor (migration 0148). Eskiden
  // kolon NOT NULL olduğu için 5. sınıf öğrencisine de sessizce "SAY"
  // yazılıyordu — O2 tespitinde bulunan lise izinin kök nedeni buydu.
  const dokuzOnMu = dokuzOnSinifMi(sinifOptions.find((c) => c.id === classId)?.seviye);
  // Ortaokul (5-8): YKS sinav turu/alan bloklari HIC gosterilmez, hedef de
  // bolum degil meslek (kullanici karari 01.10.2026).
  const seciliKademe = kademeBul(sinifOptions.find((c) => c.id === classId)?.seviye);
  const ortaokulSinifi = seciliKademe === "ortaokul";
  const adim1Tamam = ad && okulNo && email && telefon && schoolId && classId && hedefBolum;

  function ileri(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!adim1Tamam) {
      setHata("Lütfen tüm alanları doldurun.");
      return;
    }
    if (!telefonGecerliMi(telefon)) return setHata("Telefon numarası geçersiz. " + TELEFON_IPUCU);
    setAdim(2);
  }

  async function kayitOl(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!kvkkOnay) return setHata("Devam etmek için KVKK aydınlatma metnini onaylamanız gerekiyor.");

    const sifre = rastgeleSifre();
    setYukleniyor(true);
    // Resmî listede ad yoksa ya da bu numarayla zaten hesap varsa nedeni
    // kayıttan önce söylenir (Supabase tetikleyici hatasını gizliyor).
    const onKontrol = await ogrenciKayitOnKontrol({ schoolId, ad, okulNo }).catch(() => ({ hata: null }));
    if (onKontrol.hata) { setYukleniyor(false); return setHata(onKontrol.hata); }
    const { error } = await supabase.auth.signUp({
      email, password: sifre,
      options: {
        data: {
          role: "ogrenci", ad: adNormalize(ad), telefon, okul_no: okulNo,
          school_id: schoolId, class_id: classId, ayt_alan: ortaokulSinifi ? null : aytAlan, hedef_bolum: hedefBolumNormalize(hedefBolum),
          gecici_sifre: true, kvkk_onay_versiyon: OGRENCI_KVKK_VERSIYON,
        },
      },
    });
    setYukleniyor(false);
    if (error) return setHata(kayitHatasiMesaji(error.message));

    const { data: { session } } = await supabase.auth.getSession();
    setGeciciSifre(sifre);
    setOturumVar(!!session);
    setBasarili(true);
  }

  if (basarili) {
    return (
      <div className="text-center rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
        <h2 style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-lg font-bold">Kaydınız tamamlandı 🎉</h2>
        <p style={{ color: TEXT_MUTED }} className="text-sm leading-relaxed">
          Aşağıdaki geçici şifrenizi not alın. İlk girişten sonra kendi şifrenizi belirlemeniz istenecek.
        </p>
        <div className="rounded-2xl px-4 py-3" style={{ background: MINT_BG, border: `2px solid ${BORDER_STRONG}` }}>
          <div style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide mb-1">Geçici şifreniz</div>
          <div style={{ color: MINT, fontFamily: "monospace" }} className="text-2xl font-bold tracking-widest">{geciciSifre}</div>
        </div>
        {oturumVar ? (
          <button type="button" onClick={() => { router.push("/dashboard"); router.refresh(); }}
            className="sfec-btn text-sm font-bold py-2.5 rounded-xl" style={{ background: MINT, color: MINT_ON }}>
            Panele git
          </button>
        ) : (
          <>
            <p style={{ color: TEXT_MUTED }} className="text-xs">Giriş yapmak için bu şifreyi kullanın.</p>
            <Link href="/login" style={{ color: MINT }} className="text-sm font-semibold">Girişe git</Link>
          </>
        )}
      </div>
    );
  }

  if (adim === 2) {
    return (
      <>
        <form onSubmit={kayitOl} className="rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="rounded-xl px-3 py-2 text-[12px] font-semibold" style={{ background: MINT_BG, color: MINT }}>
            Bilgileriniz tamam ✓ — kaydınızı tamamlayabilirsiniz.
          </div>
          <p style={{ color: TEXT_MUTED }} className="text-xs leading-relaxed">
            Şifrenizi sistem sizin için oluşturacak ve kayıt tamamlandığında ekranda gösterecek. İlk girişten sonra kendi şifrenizi belirleyebileceksiniz.
          </p>

          <div className="flex flex-col gap-1.5">
            <Etiket>KVKK Aydınlatma Metni</Etiket>
            <div className="text-[11px] leading-relaxed whitespace-pre-line rounded-xl p-3 max-h-40 overflow-y-auto"
              style={{ background: BG0, border: `2px solid ${BORDER_STRONG}`, color: TEXT_MUTED }}>
              {OGRENCI_KVKK_METNI}
            </div>
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" checked={kvkkOnay} onChange={(e) => setKvkkOnay(e.target.checked)} className="mt-0.5" />
            <span style={{ color: TEXT }} className="text-xs leading-snug">
              <strong>KVKK aydınlatma metnini okudum ve anladım.</strong>
            </span>
          </label>

          {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdim(1)} className="sfec-btn shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
              <ChevronLeft size={16} color={TEXT_MUTED} />
            </button>
            <button type="submit" disabled={yukleniyor || !kvkkOnay} className="sfec-btn flex-1 text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
              {yukleniyor ? "Kaydediliyor..." : "Kayıt ol"}
            </button>
          </div>
        </form>
        <YukleniyorOverlay visible={yukleniyor} mesaj="Kaydediliyor..." />
      </>
    );
  }

  return (
    <form onSubmit={ileri} className="rounded-3xl p-6 flex flex-col gap-3" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <label className="flex flex-col gap-1"><Etiket>Ad Soyad</Etiket><Girdi required value={ad} onChange={(e) => setAd(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].no}</Etiket><Girdi required value={okulNo} inputMode="numeric" maxLength={5} placeholder="örn. 1234" onChange={(e) => setOkulNo(okulNoSanitize(e.target.value))} /></label>
      <label className="flex flex-col gap-1"><Etiket>E-posta</Etiket><Girdi type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>Telefon</Etiket><Girdi type="tel" required value={telefon} inputMode="numeric" placeholder="5xxxxxxxxx" onChange={(e) => setTelefon(telefonSanitize(e.target.value))} /></label>
      <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].secim}</Etiket>
        <Secim required value={schoolId} onChange={(e) => { setSchoolId(e.target.value); setClassId(""); }}>
          <option value="">Seçiniz</option>
          {schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </Secim>
      </label>
      <label className="flex flex-col gap-1"><Etiket>Sınıf</Etiket>
        <Secim required value={classId} onChange={(e) => setClassId(e.target.value)} disabled={!schoolId}>
          <option value="">Seçiniz</option>
          {sinifOptions.map((c) => <option key={c.id} value={c.id}>{c.seviye}-{c.sube}</option>)}
        </Secim>
      </label>
      {ortaokulSinifi ? null : dokuzOnMu ? (
        <div className="rounded-xl px-3 py-2 text-[12px] font-semibold" style={{ background: MINT_BG, color: MINT }}>
          Sınav türü: Branş Denemesi (9-10. sınıf)
        </div>
      ) : (
        <>
          <div className="rounded-xl px-3 py-2 text-[12px] font-semibold" style={{ background: MINT_BG, color: MINT }}>
            TYT: Zorunlu (otomatik dahil)
          </div>
          <label className="flex flex-col gap-1"><Etiket>AYT Alanı</Etiket>
            <Secim required value={aytAlan} onChange={(e) => setAytAlan(e.target.value as AytAlan)}>
              {(Object.entries(AYT_ALAN_ETIKET) as [AytAlan, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Secim>
          </label>
        </>
      )}
      <label className="flex flex-col gap-1"><Etiket>{hedefEtiketi(seciliKademe)}</Etiket><Girdi required value={hedefBolum} autoCapitalize="characters" onChange={(e) => setHedefBolum(e.target.value.toLocaleUpperCase("tr-TR"))} /></label>
      {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
      <button type="submit" className="sfec-btn text-sm font-bold py-2.5 rounded-xl" style={{ background: MINT, color: MINT_ON }}>Devam et</button>
    </form>
  );
}

function DershaneOgrenciBilgisi() {
  return (
    <div className="rounded-3xl p-6" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <h2 className="text-lg font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Dershane öğrencisi kaydı</h2>
      <p className="mt-3 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>
        Hesabınızı oluşturmak için lütfen dershanenizin yetkili rehber öğretmeniyle iletişime geçin.
        Kaydınızı kurumunuz tamamlayacak ve giriş bilgilerinizi size iletecektir.
      </p>
      <Link href="/login" className="mt-4 inline-block text-sm font-semibold" style={{ color: MINT }}>Zaten hesabım var — giriş yap</Link>
    </div>
  );
}

// ============ ÖĞRETMEN ============
// Kullanıcı isteği (26.08.2026): öğrenci akışıyla aynı gerekçe — bkz.
// OGRENCI_KVKK_METNI üstündeki not.
// v2 (13.11.2026): veri sorumlusu kurum, SeFu Koç veri işleyen.
const OGRETMEN_KVKK_VERSIYON = "v2-2026-11-13";
const OGRETMEN_KVKK_METNI = `Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") uyarınca kişisel verilerinizin işlenmesi hakkında sizi bilgilendirmek için hazırlanmıştır.

Veri sorumlusu: bağlı olduğunuz okul/dershane veri sorumlusudur. SeFu Koç (www.sefukoc.com), okulunuz adına ve onun talimatıyla veriyi işleyen hizmet sağlayıcıdır (veri işleyen).

İşlenen veriler: adınız-soyadınız, branş bilginiz, iletişim bilgileriniz (e-posta, telefon), bağlı olduğunuz okul/kurum bilgisi, platform üzerindeki işlem kayıtlarınız (görev/duyuru gönderimi, öğrenci değerlendirmeleri).

İşleme amacı: platform hizmetinin size sunulması, sınıfınızın/öğrencilerinizin yönetilmesi, kurumunuzla ve öğrencilerinizle iletişim kurulması.

Hukuki sebep: KVKK madde 5/2-c (bir sözleşmenin kurulması/ifasıyla doğrudan ilgili olması) ve madde 5/2-f (veri sorumlusunun meşru menfaati).

Veri aktarımı: verileriniz; bağlı olduğunuz okul/dershane yönetimi dışında, Platform'un altyapı sağlayıcıları (barındırma, veritabanı, e-posta ve SMS hizmetleri) hariç üçüncü kişilerle paylaşılmaz.

Saklama süresi: hesabınız aktif olduğu sürece saklanır; hesap kapatma talebinizde makul süre içinde silinir.

Haklarınız: KVKK madde 11 kapsamında verilerinizin düzeltilmesini, silinmesini, işlenme amacını öğrenmeyi talep etme gibi haklara sahipsiniz. Talepleriniz için kurumunuza ya da sefukoc@gmail.com adresine başvurabilirsiniz.

Okudum: Yukarıdaki aydınlatma metnini okudum ve anladım.`;

function OgretmenKayit({ kurumTuru, schools, router, supabase }: {
  kurumTuru: KurumTuru; schools: School[]; classes: SchoolClass[]; router: ReturnType<typeof useRouter>;
  supabase: ReturnType<typeof createClient>;
}) {
  const [adim, setAdim] = useState<1 | 2>(1);
  const [ad, setAd] = useState("");
  const [email, setEmail] = useState("");
  const [telefon, setTelefon] = useState("");
  const [schoolId, setSchoolId] = useState("");
  // Brans listesi SECILI kurumun kademesine gore: ortaokulda "Turkce",
  // Inkilap ayri brans degil (kullanici karari 01.10.2026).
  const branslar = panelBransListesi(kurumTuru, schools.find((o) => o.id === schoolId)?.kademe);
  const [secilenBrans, setBrans] = useState<string>(branslar[0]);
  // Okul degisince eski kademenin bransi secili kalmasin — durum efektle
  // duzeltilmiyor, TURETILIYOR.
  const brans = branslar.includes(secilenBrans) ? secilenBrans : branslar[0];
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [basarili, setBasarili] = useState(false);
  const [kvkkOnay, setKvkkOnay] = useState(false);

  const adim1Tamam = ad && email && telefon && schoolId && brans;

  function ileri(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!adim1Tamam) return setHata("Lütfen tüm alanları doldurun.");
    if (!telefonGecerliMi(telefon)) return setHata("Telefon numarası geçersiz. " + TELEFON_IPUCU);
    setAdim(2);
  }

  async function kayitOl(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!sifreGecerliMi(password)) return setHata("Şifre geçersiz. " + SIFRE_IPUCU);
    if (password !== password2) return setHata("Şifreler eşleşmiyor.");
    if (!kvkkOnay) return setHata("Devam etmek için KVKK aydınlatma metnini onaylamanız gerekiyor.");

    setYukleniyor(true);
    const { error } = await supabase.auth.signUp({
      email, password,
      options: {
        data: {
          // class_id kasıtlı olarak gönderilmiyor — sınıf öğretmenliği artık
          // sadece müdür tarafından (Yönetim panelinden) atanıyor.
          role: "ogretmen", ad: adNormalize(ad), telefon, school_id: schoolId, brans,
          kvkk_onay_versiyon: OGRETMEN_KVKK_VERSIYON,
        },
      },
    });
    setYukleniyor(false);
    if (error) return setHata(error.message);

    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      router.push("/dashboard");
      router.refresh();
      return;
    }
    setBasarili(true);
  }

  if (basarili) return <KayitTamamMesaji email={email} />;

  if (adim === 2) {
    return (
      <>
        <form onSubmit={kayitOl} className="rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
          <div className="rounded-xl px-3 py-2 text-[12px] font-semibold" style={{ background: MINT_BG, color: MINT }}>
            Bilgileriniz tamam ✓ — şimdi şifrenizi belirleyin.
          </div>
          <label className="flex flex-col gap-1"><Etiket>Şifre</Etiket>
            <Girdi type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            <span style={{ color: TEXT_MUTED }} className="text-[10px]">{SIFRE_IPUCU}</span>
          </label>
          <label className="flex flex-col gap-1"><Etiket>Şifre (tekrar)</Etiket>
            <Girdi type="password" required minLength={8} value={password2} onChange={(e) => setPassword2(e.target.value)} />
          </label>

          <div className="flex flex-col gap-1.5">
            <Etiket>KVKK Aydınlatma Metni</Etiket>
            <div className="text-[11px] leading-relaxed whitespace-pre-line rounded-xl p-3 max-h-40 overflow-y-auto"
              style={{ background: BG0, border: `2px solid ${BORDER_STRONG}`, color: TEXT_MUTED }}>
              {OGRETMEN_KVKK_METNI}
            </div>
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" checked={kvkkOnay} onChange={(e) => setKvkkOnay(e.target.checked)} className="mt-0.5" />
            <span style={{ color: TEXT }} className="text-xs leading-snug">
              <strong>KVKK aydınlatma metnini okudum ve anladım.</strong>
            </span>
          </label>

          {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdim(1)} className="sfec-btn shrink-0 w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
              <ChevronLeft size={16} color={TEXT_MUTED} />
            </button>
            <button type="submit" disabled={yukleniyor || !kvkkOnay} className="sfec-btn flex-1 text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
              {yukleniyor ? "Kaydediliyor..." : "Kayıt ol"}
            </button>
          </div>
        </form>
        <YukleniyorOverlay visible={yukleniyor} mesaj="Kaydediliyor..." />
      </>
    );
  }

  return (
    <form onSubmit={ileri} className="rounded-3xl p-6 flex flex-col gap-3" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <label className="flex flex-col gap-1"><Etiket>Ad Soyad</Etiket><Girdi required value={ad} onChange={(e) => setAd(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>E-posta</Etiket><Girdi type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>Telefon</Etiket><Girdi type="tel" required value={telefon} inputMode="numeric" placeholder="5xxxxxxxxx" onChange={(e) => setTelefon(telefonSanitize(e.target.value))} /></label>
      <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].secim}</Etiket>
        <Secim required value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
          <option value="">Seçiniz</option>
          {schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </Secim>
      </label>
      <div className="rounded-xl px-3 py-2 text-[11px] leading-snug" style={{ background: "rgba(143,198,255,0.14)", color: TEXT_MUTED }}>
        Sınıf öğretmenliği ataması kayıt sırasında yapılmaz — {kurumTuru === "okul" ? "okul müdürünüz" : "dershane müdürünüz"} sizi Yönetim panelinden bir sınıfa atayabilir.
      </div>
      <label className="flex flex-col gap-1"><Etiket>Branş</Etiket>
        <Secim required value={brans} onChange={(e) => setBrans(e.target.value)}>
          {branslar.map((b) => <option key={b} value={b}>{b}</option>)}
        </Secim>
      </label>
      {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
      <button type="submit" className="sfec-btn text-sm font-bold py-2.5 rounded-xl" style={{ background: MINT, color: MINT_ON }}>Devam et</button>
    </form>
  );
}

// ============ VELİ ============
// Kullanıcı isteği (10.12.2026): veli kaydı kolaylaşsın. Ana yol artık
// doğrudan kayıt (/api/veli/kayit): kurum + öğrenci no + öğrencinin adı-soyadı
// tutarsa hesap hemen açılır, öğrenciye bildirim gider. Öğrenciye 2 veli
// bağlıysa "başka bir veli kayıtlı" uyarısı çıkar ve site yönetimine haber
// gider. Öğretmen onaylı kod talebi alternatif olarak altta duruyor.
function VeliKayitBolumu({ kurumTuru, schools }: { kurumTuru: KurumTuru; schools: School[] }) {
  const [kodTalebi, setKodTalebi] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <VeliDogrudanKayit kurumTuru={kurumTuru} schools={schools} />
      <button type="button" onClick={() => setKodTalebi((a) => !a)}
        className="sfec-btn text-[11px] font-semibold underline self-center" style={{ color: TEXT_MUTED }}>
        {kodTalebi ? "Kod talebini gizle" : "Öğretmen onaylı kod talebi / davet bağlantısı"}
      </button>
      {kodTalebi && <VeliTalepForm kurumTuru={kurumTuru} schools={schools} />}
    </div>
  );
}

function VeliDogrudanKayit({ kurumTuru, schools }: { kurumTuru: KurumTuru; schools: School[] }) {
  const router = useRouter();
  const [schoolId, setSchoolId] = useState("");
  const [okulNo, setOkulNo] = useState("");
  const [ogrenciAd, setOgrenciAd] = useState("");
  const [veliAd, setVeliAd] = useState("");
  const [telefon, setTelefon] = useState("");
  const [sifre, setSifre] = useState("");
  const [sifreTekrar, setSifreTekrar] = useState("");
  const [kvkkOnay, setKvkkOnay] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const [veliDolu, setVeliDolu] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  async function kaydol(e: React.FormEvent) {
    e.preventDefault();
    setHata(null); setVeliDolu(null);
    if (!schoolId) return setHata(`${KURUM_ETIKET[kurumTuru].secim} seçin.`);
    if (!telefonGecerliMi(telefon)) return setHata(TELEFON_IPUCU);
    if (!sifreGecerliMi(sifre)) return setHata(SIFRE_IPUCU);
    if (sifre !== sifreTekrar) return setHata("Şifreler aynı değil.");
    if (!kvkkOnay) return setHata("Devam etmek için KVKK aydınlatma metnini onaylamanız gerekiyor.");
    setYukleniyor(true);
    const res = await fetch("/api/veli/kayit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ school_id: schoolId, okul_no: okulNo.trim(), ogrenci_ad: ogrenciAd, veli_ad: adNormalize(veliAd), telefon, sifre, kvkkOnay: true }),
    });
    const sonuc = await res.json().catch(() => ({})) as { error?: string; girisYapildi?: boolean };
    setYukleniyor(false);
    if (res.status === 409 && sonuc.error?.startsWith("Bu öğrenci adına")) return setVeliDolu(sonuc.error);
    if (!res.ok) return setHata(sonuc.error ?? "Kayıt yapılamadı.");
    router.push(sonuc.girisYapildi ? "/dashboard" : "/login?rol=veli");
    router.refresh();
  }

  return (
    <form onSubmit={kaydol} className="rounded-3xl p-6 flex flex-col gap-3" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <p style={{ color: TEXT }} className="text-sm font-bold">Hemen kayıt olun</p>
      <p style={{ color: TEXT_MUTED }} className="text-[11px] leading-relaxed -mt-1">
        Öğrencinin kurumunu, numarasını ve adını-soyadını kurumdaki kaydıyla aynı yazın; bilgiler tutarsa hesabınız hemen açılır, onay beklemezsiniz. Öğrenciye adına veli hesabı açıldığı bildirilir.
      </p>
      <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].ogrenciSecim}</Etiket>
        <Secim required value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
          <option value="">Seçiniz</option>
          {schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
        </Secim>
      </label>
      <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].no}</Etiket>
        <Girdi required value={okulNo}
          inputMode={kurumTuru === "okul" ? "numeric" : "text"}
          maxLength={kurumTuru === "okul" ? 5 : 32}
          onChange={(e) => setOkulNo(kurumTuru === "okul" ? okulNoSanitize(e.target.value) : kullaniciAdiSanitize(e.target.value))} />
      </label>
      <label className="flex flex-col gap-1"><Etiket>Öğrencinin Adı-Soyadı</Etiket><Girdi required value={ogrenciAd} onChange={(e) => setOgrenciAd(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>Sizin Adınız-Soyadınız</Etiket><Girdi required value={veliAd} onChange={(e) => setVeliAd(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>Telefonunuz</Etiket><Girdi type="tel" required value={telefon} inputMode="numeric" placeholder="05xxxxxxxxx" onChange={(e) => setTelefon(telefonSanitize(e.target.value))} /></label>
      <label className="flex flex-col gap-1"><Etiket>Şifre</Etiket><Girdi type="password" required autoComplete="new-password" value={sifre} onChange={(e) => setSifre(e.target.value)} /></label>
      <label className="flex flex-col gap-1"><Etiket>Şifre (tekrar)</Etiket><Girdi type="password" required autoComplete="new-password" value={sifreTekrar} onChange={(e) => setSifreTekrar(e.target.value)} /></label>
      <p style={{ color: TEXT_MUTED }} className="text-[10px] leading-snug -mt-1">{SIFRE_IPUCU} Sonraki girişlerinizde kurum, öğrenci numarası ve bu şifreyi kullanacaksınız.</p>
      <div className="flex flex-col gap-1.5">
        <Etiket>KVKK Aydınlatma Metni ve Rıza Beyanı</Etiket>
        <div className="text-[11px] leading-relaxed whitespace-pre-line rounded-xl p-3 max-h-32 overflow-y-auto"
          style={{ background: BG0, border: `2px solid ${BORDER_STRONG}`, color: TEXT_MUTED }}>
          {VELI_KVKK_METNI}
        </div>
      </div>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" checked={kvkkOnay} onChange={(e) => setKvkkOnay(e.target.checked)} className="mt-0.5" />
        <span style={{ color: TEXT }} className="text-xs leading-snug"><strong>KVKK aydınlatma metnini okudum ve anladım.</strong></span>
      </label>
      {veliDolu && (
        <div role="alert" className="rounded-xl p-3 text-xs font-semibold leading-relaxed" style={{ background: BG0, border: `2px solid ${BLUSH}`, color: BLUSH }}>
          {veliDolu}
          <p style={{ color: TEXT_MUTED }} className="mt-1.5 font-normal">Durum site yönetimine iletildi. <Link href="/iletisim" style={{ color: MINT }} className="font-semibold">İletişim sayfasından</Link> da başvurabilirsiniz.</p>
        </div>
      )}
      {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
      <button type="submit" disabled={yukleniyor || !kvkkOnay} className="sfec-btn text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
        {yukleniyor ? "Kaydediliyor..." : "Kayıt ol"}
      </button>
      <YukleniyorOverlay visible={yukleniyor} mesaj="Kaydediliyor..." />
    </form>
  );
}

// Sadeleştirme (29.08.2026 kullanıcı isteği): "Kod talep et / Kodum var,
// tamamla" ayrımı kalktı — bu sayfa artık SADECE talep formu. Kod
// redeem edip şifre belirleme adımı /login'e taşındı (bkz. LoginForm.tsx)
// çünkü zaten bir "giriş" eylemi. Telefon de kalktı — hiçbir zaman
// doğrulanmıyordu (SMS/OTP yok), tek gerçek kapı öğretmenin onayı.
function VeliTalepForm({ kurumTuru, schools }: { kurumTuru: KurumTuru; schools: School[] }) {
  const [ad, setAd] = useState("");
  const [schoolId, setSchoolId] = useState("");
  const [okulNo, setOkulNo] = useState("");
  const [hata, setHata] = useState<string | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [gonderildi, setGonderildi] = useState(false);

  async function gonder(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    if (!schoolId) return setHata(`${KURUM_ETIKET[kurumTuru].secim} seçin.`);
    setYukleniyor(true);

    const res = await fetch("/api/veli/talep", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        school_id: schoolId, okul_no: okulNo.trim(), veli_ad: adNormalize(ad),
      }),
    });
    const body = await res.json();
    setYukleniyor(false);
    if (!res.ok) return setHata(body.error ?? "Talep oluşturulamadı.");
    setGonderildi(true);
  }

  function yeniTalep() {
    setAd(""); setSchoolId(""); setOkulNo(""); setGonderildi(false);
  }

  return (
    <div className="rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      {/* Kullanıcı isteği (13.11.2026): en kolay yol öğrencinin davet bağlantısı (migration 0187). */}
      <div className="rounded-xl p-3 text-xs leading-relaxed" style={{ background: BG0, border: `2px solid ${MINT}`, color: TEXT }}>
        <strong>Davet bağlantısı:</strong> Öğrencinizden panelindeki <strong>Profilim → Velimi Davet Et</strong> bölümünden size bir davet bağlantısı göndermesini isteyin. Bağlantıyı açıp adınız, telefonunuz ve şifrenizle hesabınızı hemen oluşturursunuz; öğretmen onayı beklemezsiniz.
      </div>
      <p className="text-[11px] font-semibold" style={{ color: TEXT_MUTED }}>Ya da aşağıdan kod talep edebilirsiniz (sınıf öğretmeni onayı gerekir):</p>
      <form onSubmit={gonder} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1"><Etiket>Veli Adı-Soyadı</Etiket><Girdi required value={ad} onChange={(e) => setAd(e.target.value)} /></label>
        <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].ogrenciSecim}</Etiket>
          <Secim required value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">Seçiniz</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.ad}</option>)}
          </Secim>
        </label>
        <label className="flex flex-col gap-1"><Etiket>{KURUM_ETIKET[kurumTuru].no}</Etiket>
          <Girdi required value={okulNo}
            inputMode={kurumTuru === "okul" ? "numeric" : "text"}
            maxLength={kurumTuru === "okul" ? 5 : 32}
            onChange={(e) => setOkulNo(kurumTuru === "okul" ? okulNoSanitize(e.target.value) : kullaniciAdiSanitize(e.target.value))} />
        </label>
        {hata && <div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
        <button type="submit" disabled={yukleniyor} className="sfec-btn text-sm font-bold py-2.5 rounded-xl disabled:opacity-60" style={{ background: MINT, color: MINT_ON }}>
          {yukleniyor ? "Gönderiliyor..." : "Kod talep et"}
        </button>
      </form>
      <YukleniyorOverlay visible={yukleniyor} mesaj="Gönderiliyor..." />

      {gonderildi && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center px-4" style={{ background: "rgba(0,0,0,0.4)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}>
          <div className="sfec-fade rounded-3xl p-6 max-w-sm w-full text-center" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
            <p style={{ color: TEXT }} className="text-sm font-bold leading-relaxed mb-3">
              Kod talebiniz alındı.
            </p>
            <div className="mb-4 flex flex-col gap-2 text-left">
              <div className="rounded-xl p-3" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
                <p style={{ color: TEXT }} className="text-xs font-bold">Öğrencinize yönlendirin</p>
                <p style={{ color: TEXT_MUTED }} className="mt-1 text-xs leading-relaxed">Sınıf öğretmeni talebi onayladığında kod öğrencinin <strong>Mesajlarım</strong> kutusuna gelir. Öğrencinizden bu kutuyu kontrol etmesini isteyin.</p>
              </div>
              <div className="rounded-xl p-3" style={{ background: BG0, border: `2px solid ${BORDER_STRONG}` }}>
                <p style={{ color: TEXT }} className="text-xs font-bold">Sınıf öğretmenine yönlendirin</p>
                <p style={{ color: TEXT_MUTED }} className="mt-1 text-xs leading-relaxed">Talebin onaylanması için öğrencinin sınıf öğretmenine ulaşabilirsiniz. Güvenlik nedeniyle burada öğrenci veya öğretmen bilgisi gösterilmez.</p>
              </div>
            </div>
            <p style={{ color: BLUSH }} className="mb-4 text-[11px] font-semibold leading-relaxed">Kodu yalnız doğrulanmış veli–öğrenci iletişiminde paylaşın. Kod mesajını veya ekran görüntüsünü üçüncü kişilere göndermeyin; ilk kayıt 48 saat içinde tamamlanmalıdır.</p>
            <button type="button" onClick={yeniTalep}
              className="sfec-btn text-sm font-bold py-2.5 px-8 rounded-xl" style={{ background: MINT, color: MINT_ON }}>
              Tamam
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function KayitTamamMesaji({ email }: { email: string }) {
  return (
    <div className="text-center rounded-3xl p-6" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <h2 style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-lg font-bold mb-2">E-postanızı kontrol edin</h2>
      <p style={{ color: TEXT_MUTED }} className="text-sm">Hesabınızı doğrulamak için {email} adresine bir bağlantı gönderdik.</p>
      <Link href="/login" style={{ color: MINT }} className="text-sm font-semibold mt-4 inline-block">Girişe dön</Link>
    </div>
  );
}
