import type { KurumTuru, UserRole } from "@/lib/types";
import { REHBER_BRANSI } from "@/lib/rehberlik";
import { belletmenMi } from "@/lib/belletmen";
import { kurumBolumuAcikMi, type KurumModulYetkileri } from "@/lib/kurum-yetkileri";

export type DashboardBolumu =
  | "mesajlar"
  | "sinif-analizi"
  | "ozet"
  | "gorevler"
  | "planlar"
  | "veri-girisi"
  | "konu-hakimiyeti"
  | "analiz"
  | "yapay-zeka"
  | "tg-denemeleri"
  | "kapsamim"
  | "program-destegi"
  | "duyurular"
  | "talepler"
  | "onaylar"
  | "dersler"
  | "kurum-performansi"
  | "ogretmenler"
  | "ogrenciler"
  | "denemeler"
  | "rehberlik"
  | "duyuru-gecmisi"
  | "whatsapp-yonetimi"
  | "yurt-ogrencileri"
  // Yurt dijital yoklaması (31.12.2026, migration 0199).
  | "yurt-yoklamasi"
  | "yoklama"
  | "nobetlerim"
  | "yurt-nobet-listesi"
  | "yurt-takas-talepleri"
  | "belletmen-basvurulari"
  | "takvim"
  | "yarismalar"
  | "ogrenci-takibi"
  // Kurumun kendi SMS paketiyle velilere SMS (28.10.2026, migration 0183).
  | "sms"
  // Rehberlik servisi ve müdür: mezunların bilgisi ve SMS (30.10.2026, migration 0184).
  | "mezun-takip"
  // Admin: kurumların SMS gönderimleri ve alıcıları (02.11.2026, migration 0185).
  | "kurum-sms-gecmisi"
  // Rehber Takip Bildirimleri (20.10.2026, migration 0171).
  | "takip-bildirimleri"
  // Koçluğum (14.12.2026, migration 0193): öğretmenin en fazla 5 öğrenciyle bireysel koçluğu.
  | "kocluk"
  // Oturma Planı (16.12.2026, migration 0195): sınıf öğretmeni düzenler; müdür ve rehberlik servisi görür.
  | "oturma-plani"
  // YÖNETİCİ (admin) paneline özel — bkz. ADMIN_MENUSU
  // İletişim (20.10.2026): yazışma, site duyurusu, WhatsApp kartları, pano ve
  // duyuru geçmişi tek sayfada sekmeli. "mesajlar", "whatsapp-yonetimi",
  // "duyuru-gecmisi" admin'de artık bu sayfanın sekmelerine yönlenir.
  | "iletisim"
  | "kullanicilar"
  | "kullanici-yonetimi"
  | "google-analytics"
  | "pdf-eslesme"
  // Kullanıcı isteği (29.09.2026): deneme yükleme önemli bir iş ama
  // Okullar sayfasının içinde küçük bir yerde duruyordu — kendi bölümü.
  | "deneme-yukle"
  // Ortaokul paneli (Faz 1) — lise öğrencisinin "dersler" bölümü öğretmen
  // Ajandası için kullanıldığından ayrı bir ad verildi.
  | "ortaokul-dersler"
  // Ortaokul Faz 1: ogrencinin bir ders icin yardim istedigi ekran.
  | "ortaokul-yardim"
  // Ortaokul Maarif|LGS: ogrenci calisma kaydi ve ogretmen yeterlilik karari.
  | "ortaokul-calisma"
  | "ortaokul-onaylar"
  | "ortaokul-yeterlilik"
  // İlkokul (16.10.2026): 1-4. sınıfların aylık gelişim raporu.
  | "ilkokul-gelisim"
  | "okullar"
  // Grup Koçluk (18.09.2026) — kurum dışı koç grupları.
  | "grup-kocluk"
  | "moderatorler"
  | "icerik"
  | "blog"
  | "kurallar"
  | "profil"
  // Faz G (2026-08-25) — hata bildirimleri, admin panelinde ayrı bölüm.
  | "hata-bildirimleri"
  // Faz 3 (2026-08-26) — okul admin rolü genişletmesi.
  | "site-ayarlari"
  | "adminler"
  | "islem-gecmisi"
  // Kullanıcı isteği (26.09.2026) — öğrenci hareketleri, İşlem Geçmişi'nden ayrı.
  | "ogrenci-aktivitesi";

export type DashboardIkonu =
  | "ana-sayfa" | "gorev" | "plan" | "veri" | "hakimiyet" | "analiz" | "ai" | "takvim" | "duyuru" | "talep" | "onay" | "ders"
  | "ogretmen" | "ogrenci" | "deneme"
  | "kullanici" | "eslestir" | "okul" | "moderator" | "icerik" | "blog" | "kural" | "profil" | "hata"
  | "ayarlar" | "admin" | "gecmis" | "rehberlik" | "grup" | "bildirim" | "sms" | "kocluk" | "oturma";

export interface DashboardMenuOgesi {
  bolum: DashboardBolumu;
  href: string;
  etiket: string;
  ikon: DashboardIkonu;
}

const OGRENCI_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Ana Sayfa", ikon: "ana-sayfa" },
  { bolum: "gorevler", href: "/dashboard/gorevler", etiket: "Ödevlerim", ikon: "gorev" },
  { bolum: "planlar", href: "/dashboard/planlar", etiket: "Program Yap", ikon: "plan" },
  { bolum: "veri-girisi", href: "/dashboard/veri-girisi", etiket: "Veri Girişi", ikon: "veri" },
  { bolum: "konu-hakimiyeti", href: "/dashboard/konu-hakimiyeti", etiket: "Konu Hakimiyeti", ikon: "hakimiyet" },
  { bolum: "analiz", href: "/dashboard/analiz", etiket: "Analiz / Rapor", ikon: "analiz" },
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
  // Kimlik bilgileri salt-okunur; hedefini öğrenci düzenleyebilir.
  { bolum: "profil", href: "/dashboard/profil", etiket: "Profilim", ikon: "profil" },
];

// Ortaokul öğrencisi menüsü (tasarım belgesi §5.1). Lise menüsünün kopyası
// DEĞİL: "Veri girişi", "Analiz / Rapor", "Pano" gibi YKS'ye özgü
// başlıklar yok; dil yaşa uygun ("Ödevlerim" yerine "Görevlerim", "Program
// yap" yerine "Planım").
const ORTAOKUL_OGRENCI_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Bugün", ikon: "ana-sayfa" },
  { bolum: "gorevler", href: "/dashboard/gorevler", etiket: "Görevlerim", ikon: "gorev" },
  { bolum: "ortaokul-dersler", href: "/dashboard/ortaokul-dersler", etiket: "Derslerim", ikon: "hakimiyet" },
  { bolum: "ortaokul-calisma", href: "/dashboard/ortaokul-calisma", etiket: "Çalışmalarım", ikon: "veri" },
  { bolum: "planlar", href: "/dashboard/planlar", etiket: "Planım", ikon: "plan" },
  { bolum: "ortaokul-yardim", href: "/dashboard/ortaokul-yardim", etiket: "Yardım İste", ikon: "talep" },
  // O5 (08.10.2026): Pano ortaokul öğrencisinin menüsünde YOKTU, oysa
  // TgDenemeleri ortaokulu gerçekten destekliyor — ortaokulMu ile YKS sınav
  // takvimi haberleri çıkarılıp yalnız okulun duyuru ve afişleri kalıyor.
  // Öğrenci okulunun panosunu göremiyordu.
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
  { bolum: "profil", href: "/dashboard/profil", etiket: "Profilim", ikon: "profil" },
];

const ORTAOKUL_YETERLILIK_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "ortaokul-yeterlilik", href: "/dashboard/ortaokul-yeterlilik", etiket: "Konu Yeterliliği", ikon: "hakimiyet",
};
const ORTAOKUL_ONAYLAR_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "ortaokul-onaylar", href: "/dashboard/ortaokul-onaylar", etiket: "Çalışma Onayları", ikon: "onay",
};

// İlkokul gelişim raporu (16.10.2026): ilkokul yalnız "ortaokul" kademeli
// kurumda var. Sınıf öğretmeni, rehberlik servisi ve müdür görür; içeride
// kişinin yazabildiği kalemler açılır (bkz. ilkokul-gelisim.ts).
const ILKOKUL_GELISIM_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "ilkokul-gelisim", href: "/dashboard/ilkokul-gelisim", etiket: "Gelişim Raporu", ikon: "hakimiyet",
};

// İlkokul sınıf öğretmeni (kullanıcı kararı 18.10.2026): tek sınıfı var ve
// öğrencileri sisteme girmiyor; ödev, onay, sınıf analizi ve konu
// yeterliliği ona boş ekran. Ana sayfası "Sınıfım" panosu (bkz.
// IlkokulSinifimPanosu), menüsü yalnız işine yarayan kalemler.
export const SINIF_OGRETMENI_BRANSI = "Sınıf Öğretmeni";
const ILKOKUL_SINIF_OGRETMENI_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Sınıfım", ikon: "ana-sayfa" },
  ILKOKUL_GELISIM_MENU_OGESI,
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  { bolum: "talepler", href: "/dashboard/talepler", etiket: "Veli Talepleri", ikon: "talep" },
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

const VELI_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Çocuklarım", ikon: "ana-sayfa" },
  { bolum: "analiz", href: "/dashboard/analiz", etiket: "Analiz / Rapor", ikon: "analiz" },
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

// Sınıf Analizi (kullanıcı kararı 09.10.2026) — toplu sınıf görünümü.
// Sınıf öğretmeni KENDİ sınıfını, okul rehberi sorumlu olduğu düzeyleri,
// dershane rehberi ve müdür tüm kurumu sınıf filtresiyle görür. Branş
// öğretmeninde menüde durur ama içeride "sınıf öğretmeni içindir" der —
// Konu Haritası ile aynı desen (kapsam veriye bağlı, menü role bağlı).
const SINIF_ANALIZI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "sinif-analizi", href: "/dashboard?bolum=sinif-analizi", etiket: "Sınıf Analizi", ikon: "ogrenci",
};

const OGRETMEN_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Sınıflarım", ikon: "ana-sayfa" },
  { bolum: "sinif-analizi", href: "/dashboard?bolum=sinif-analizi", etiket: "Sınıf Analizi", ikon: "ogrenci" },
  { bolum: "gorevler", href: "/dashboard/odev-ver", etiket: "Ödev Ver", ikon: "gorev" },
  { bolum: "onaylar", href: "/dashboard/onaylar", etiket: "Bekleyen Onaylar", ikon: "onay" },
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
  // Sınıf öğretmeni kendi sınıfının takip bildirimlerini görür (migration 0176);
  // branş öğretmeninde menüde durur, içeride "sınıf öğretmeni içindir" der
  // (Sınıf Analizi ile aynı desen: kapsam veriye bağlı, menü role bağlı).
  { bolum: "takip-bildirimleri", href: "/dashboard/takip-bildirimleri", etiket: "Takip Bildirimleri", ikon: "bildirim" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  { bolum: "talepler", href: "/dashboard/talepler", etiket: "Veli Talepleri", ikon: "talep" },
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

// Revizyon_2 madde 1 — Ajanda (takvim) menü ögesi yalnızca OKUL öğretmenlerine
// açık (sosyal etkinlik/yarışma bölümü okul kurumlarında faal olacağı için).
// Kullanıcı kararı (20.10.2026): menüde "Ajandam" yerine "Okul İşlemleri".
const TAKVIM_MENU_OGESI: DashboardMenuOgesi = { bolum: "takvim", href: "/dashboard/takvim", etiket: "Okul İşlemleri", ikon: "takvim" };

// SMS modülü (kullanıcı kararı 28.10.2026): müdür, müdür yardımcısı ve rehberlik
// servisi kullanır; kurum modülü yönetici tarafından açılmadıkça menüde görünmez
// (bkz. kurum-yetkileri.ts, sms varsayılan kapalı).
const SMS_MENU_OGESI: DashboardMenuOgesi = { bolum: "sms", href: "/dashboard/sms", etiket: "SMS", ikon: "sms" };

// Mezun Takip (kullanıcı kararı 30.10.2026): okulun rehberlik servisi ve müdürü;
// ortaokulda mezun olmadığı için yalnız lise öğrencisi olan okullarda.
const MEZUN_TAKIP_MENU_OGESI: DashboardMenuOgesi = { bolum: "mezun-takip", href: "/dashboard/mezun-takip", etiket: "Mezun Takip", ikon: "ogrenci" };

const MUDUR_MENUSU: DashboardMenuOgesi[] = [
  // 2026-08-25 kullanıcı isteği: "dershane müdürünün ana sayfası okul
  // müdürlerinde de olsun" — dershaneAnaSayfaVerisiGetir/DershaneAnaSayfa
  // aslında kurum türünden bağımsız (sadece school_id alıyor), okul
  // müdürü için de olduğu gibi yeniden kullanıldı (bkz. dashboard/page.tsx
  // OgretmenIcerik). Varsayılan bölüm (dashboard/page.tsx varsayilanBolum)
  // okul müdürü için de buraya çekildi — dershane müdürüyle aynı ilk
  // deneyim.
  { bolum: "kurum-performansi", href: "/dashboard/kurum-performansi", etiket: "Ana Sayfa", ikon: "ana-sayfa" },
  // Bug düzeltmesi (26.08.2026 kullanıcı bulgusu): href bare "/dashboard"
  // idi — dashboard/page.tsx'teki varsayilanBolum mantığı (satır ~105) bu
  // rol/kurum kombinasyonu için varsayılanı zaten "kurum-performansi" (Ana
  // Sayfa ile AYNI) yaptığından, bölüm parametresi olmadan "Sınıflar"a
  // tıklamak "Ana Sayfa"yı tekrar açıyor, hiçbir şey olmuyormuş gibi
  // görünüyordu. Ayrıca müdürün "Öğrenciler (salt-okunur liste/profil/
  // performans)" isteğini de bu bölüm zaten karşılıyor (OgretmenPanel'in
  // "ozet" görünümü — sınıf seç, öğrenciye tıkla, profil+performansı gör;
  // ban/sil gibi müdahale butonu yok) — bu yüzden ayrı bir ekran
  // açmak yerine etiket buna göre güncellendi.
  { bolum: "ozet", href: "/dashboard?bolum=ozet", etiket: "Öğrenciler", ikon: "ogrenci" },
  SINIF_ANALIZI_MENU_OGESI,
  // 2026-08-25 kullanıcı isteği: "dershane ve okul müdürü öğretmenlerin
  // programlarını görsün" — okul müdürü salt-okunur (bkz. dashboard/page.tsx
  // OgretmenIcerik yorumu; dershane müdürü zaten kendi ayrı panelinde
  // düzenleyebiliyordu).
  { bolum: "ogretmenler", href: "/dashboard/ogretmenler", etiket: "Öğretmenler", ikon: "ogretmen" },
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  SMS_MENU_OGESI,
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

// DERSHANE MODU (Faz D3) — dershane müdürü okul müdüründen tamamen farklı
// bir menü görüyor: gözlemci değil, kendi kurumunda öğretmen/öğrenci
// CRUD'u yapabilen bir yönetici (bkz. src/app/dashboard/actions.ts
// requireDershaneMudur). "duyurular"/"tg-denemeleri"/"yapay-zeka" mevcut,
// paylaşılan bölümler — yeniden tanımlanmadı. "ozet" (Ana Sayfa — kademe
// bazlı performans) başlangıçta yoktu, sonradan eklendi ve varsayılan
// (giriş sonrası ilk açılan) sekme yapıldı — bkz. dashboard/page.tsx
// varsayilanBolum.
const DERSHANE_MUDUR_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Ana Sayfa", ikon: "ana-sayfa" },
  { bolum: "ogretmenler", href: "/dashboard/ogretmenler", etiket: "Öğretmenler", ikon: "ogretmen" },
  { bolum: "ogrenciler", href: "/dashboard/ogrenciler", etiket: "Öğrenciler", ikon: "ogrenci" },
  { bolum: "denemeler", href: "/dashboard/denemeler", etiket: "Denemeler", ikon: "deneme" },
  // Lise müdürüyle aynı karar ekranı (denetim 20.10.2026); kapsam kendi kurumu.
  SINIF_ANALIZI_MENU_OGESI,
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  SMS_MENU_OGESI,
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

// Admin (yönetici) paneli de artık diğer roller gibi tek bir sol menü +
// aktif bölüm mantığıyla çalışıyor (bkz. src/app/yonetici/page.tsx) —
// önceden tek bir sayfada üst üste dizilmiş bölümlerdi. "talepler" diğer
// rollerle aynı bölüm adını kasıtlı olarak paylaşıyor (kapsamı platform geneli).
// Rozet sistemi 19.09.2026 kullanıcı isteğiyle kaldırıldı (yerine Başarım
// sistemi gelecek, yalnızca öğrenciye).
// Admin menüsü (kullanıcı kararı 20.10.2026): ilişkili sayfalar gruplanır.
// Genel Bakış ve İletişim doğrudan öğe; İletişim bütün mesaj ve duyuru
// araçlarını sekmelerde toplar (bkz. YoneticiIletisim). Onay bekleyen işler
// (veli talebi, belletmen başvurusu) ve yetkiler Kullanıcılar grubunda.
export interface DashboardMenuGrubu {
  baslik: string;
  ikon: DashboardIkonu;
  ogeler: DashboardMenuOgesi[];
}
export type DashboardMenuKalemi = DashboardMenuOgesi | DashboardMenuGrubu;

export function menuGrubuMu(kalem: DashboardMenuKalemi): kalem is DashboardMenuGrubu {
  return "ogeler" in kalem;
}

const ADMIN_MENU_YAPISI: DashboardMenuKalemi[] = [
  { bolum: "ozet", href: "/yonetici", etiket: "Genel Bakış", ikon: "ana-sayfa" },
  { bolum: "iletisim", href: "/yonetici/iletisim", etiket: "İletişim", ikon: "duyuru" },
  {
    baslik: "Kurumlar", ikon: "okul", ogeler: [
      { bolum: "okullar", href: "/yonetici/okullar", etiket: "Kurumları Yönet", ikon: "okul" },
      { bolum: "grup-kocluk", href: "/yonetici/grup-kocluk", etiket: "Grup Koçluk", ikon: "grup" },
      // Kullanıcı isteği (1.1.2027): admin yurt yoklamasında müdür yetkisiyle işlem yapar.
      { bolum: "yurt-yoklamasi", href: "/yonetici/yurt-yoklamasi", etiket: "Yurt Yoklaması", ikon: "onay" },
      // Kullanıcı isteği (02.11.2026): kurumların SMS gönderimleri, alıcı numaralarıyla.
      { bolum: "kurum-sms-gecmisi", href: "/yonetici/kurum-sms-gecmisi", etiket: "Kurum SMS Geçmişi", ikon: "sms" },
    ],
  },
  {
    baslik: "Kullanıcılar", ikon: "kullanici", ogeler: [
      { bolum: "kullanici-yonetimi", href: "/yonetici/kullanici-yonetimi", etiket: "Kullanıcı Yönetimi", ikon: "kullanici" },
      { bolum: "talepler", href: "/yonetici/talepler", etiket: "Veli Talepleri", ikon: "talep" },
      { bolum: "belletmen-basvurulari", href: "/yonetici/belletmen-basvurulari", etiket: "Belletmen Başvuruları", ikon: "kullanici" },
      { bolum: "moderatorler", href: "/yonetici/moderatorler", etiket: "Moderatörler", ikon: "moderator" },
      { bolum: "adminler", href: "/yonetici/adminler", etiket: "Adminler", ikon: "admin" },
    ],
  },
  {
    baslik: "Deneme ve İçerik", ikon: "deneme", ogeler: [
      { bolum: "deneme-yukle", href: "/yonetici/deneme-yukle", etiket: "Deneme Yükle", ikon: "deneme" },
      { bolum: "pdf-eslesme", href: "/yonetici/pdf-eslesme", etiket: "PDF Eşleştirme", ikon: "eslestir" },
      { bolum: "icerik", href: "/yonetici/icerik", etiket: "Konu Özetleri", ikon: "icerik" },
      { bolum: "yapay-zeka", href: "/yonetici/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
    ],
  },
  {
    baslik: "İzleme", ikon: "analiz", ogeler: [
      { bolum: "ogrenci-aktivitesi", href: "/yonetici/ogrenci-aktivitesi", etiket: "Öğrenci Aktivitesi", ikon: "analiz" },
      { bolum: "google-analytics", href: "/yonetici/google-analytics", etiket: "Google Analytics", ikon: "analiz" },
      { bolum: "islem-gecmisi", href: "/yonetici/islem-gecmisi", etiket: "İşlem Geçmişi", ikon: "gecmis" },
      { bolum: "hata-bildirimleri", href: "/yonetici/hata-bildirimleri", etiket: "Hata Bildirimleri", ikon: "hata" },
    ],
  },
  {
    baslik: "Site", ikon: "ayarlar", ogeler: [
      { bolum: "site-ayarlari", href: "/yonetici/site-ayarlari", etiket: "Site Ayarları", ikon: "ayarlar" },
      { bolum: "blog", href: "/yonetici/blog", etiket: "Blog", ikon: "blog" },
      { bolum: "kurallar", href: "/yonetici/kurallar", etiket: "Kayıt Kuralları", ikon: "kural" },
    ],
  },
  { bolum: "profil", href: "/yonetici/profil", etiket: "Profilim", ikon: "profil" },
];

// Düz liste (bölüm doğrulaması vb. için) gruplardan türetilir.
const ADMIN_MENUSU: DashboardMenuOgesi[] = ADMIN_MENU_YAPISI.flatMap((k) => (menuGrubuMu(k) ? k.ogeler : [k]));

// 2026-08-26 kullanıcı isteği — Rehber Öğretmen branşındaki bir öğretmene
// ek bir menü ögesi (bkz. REHBER_BRANSI, src/lib/rehberlik.ts). brans
// parametresi opsiyonel — sadece "ogretmen" rolünde ve o branşta anlamlı,
// diğer tüm çağrılarda (admin, öğrenci, veli, müdür) yok sayılır.
const REHBER_OGRETMEN_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "kurum-performansi", href: "/dashboard/kurum-performansi", etiket: "Kurum Performansı", ikon: "ana-sayfa" },
  { bolum: "ozet", href: "/dashboard?bolum=ozet", etiket: "Öğrenciler", ikon: "ogrenci" },
  SINIF_ANALIZI_MENU_OGESI,
  { bolum: "ogretmenler", href: "/dashboard/ogretmenler", etiket: "Öğretmenler ve Programlar", ikon: "ogretmen" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Rehber Öğretmen Duyurusu", ikon: "duyuru" },
  { bolum: "rehberlik", href: "/dashboard/rehberlik", etiket: "Bireysel Mesaj", ikon: "rehberlik" },
  SMS_MENU_OGESI,
  // Kullanıcı kararı (02.11.2026, rehber öğretmen geri bildirimi): Pano ve
  // Okul İşlemleri (ders programı, nöbet, yazılı analizi) rehberlik
  // servisinin işi değil; rehber menüsünden kaldırıldı.
];

// Rehber Radarı Adım 2 (kullanıcı onayı 07.10.2026) — sorumlu olunan TÜM
// düzeylerin öğrencileri tek tabloda. Mevcut "Öğrenciler" bölümü müdür ve
// branş öğretmeniyle ORTAK KOD olduğu için orası değiştirilmedi, ayrı bir
// kalem açıldı: rehberin sınıf bazlı işleri "Öğrenciler"de yerinde kalıyor.
//
// YALNIZ Rehberlik Servisi üyesine gösterilir (aşağıdaki okulRehberi) —
// liste rehberin atandığı sinif_duzeyleri'ne dayanıyor, dershane rehberinde
// ve grup koçunda böyle bir kapsam yok.
const KAPSAMIM_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "kapsamim", href: "/dashboard?bolum=kapsamim", etiket: "Kapsamım", ikon: "ogrenci",
};

// Program desteği (migration 0146): rehber, kapsamındaki öğrenciyle oturup
// Oto Program sihirbazını birlikte geçer. Program ÖĞRENCİNİN kalır; rehberin
// etkinliği kısıtlamayla değil akıbet geri bildirimiyle korunuyor.
const PROGRAM_DESTEGI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "program-destegi", href: "/dashboard?bolum=program-destegi", etiket: "Program Desteği", ikon: "takvim",
};

// Rehber Takip Bildirimleri (kullanıcı kararı 20.10.2026, migration 0171):
// ani net değişimi, ders düşüşü, sessizlik, biriken görev. Bildirim
// kutusuna gitmez; bütün rehberlik rollerinde (okul rehberi, dershane
// rehberi, grup koçu) bu bölümde izlenir.
const TAKIP_BILDIRIMLERI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "takip-bildirimleri", href: "/dashboard/takip-bildirimleri", etiket: "Takip Bildirimleri", ikon: "bildirim",
};

// Dershane rehberlik servisi (kullanıcı isteği 13.09.2026): öğrenci adına
// ödev, veri girişi ve program — yalnızca DERSHANE rehber öğretmenine.
const DERSHANE_REHBER_MENUSU: DashboardMenuOgesi[] = [
  ...REHBER_OGRETMEN_MENUSU.slice(0, 2),
  { bolum: "ogrenci-takibi", href: "/dashboard/ogrenci-takibi", etiket: "Öğrenci Takibi", ikon: "gorev" },
  TAKIP_BILDIRIMLERI_MENU_OGESI,
  ...REHBER_OGRETMEN_MENUSU.slice(2),
];

// Grup Koçluk koçu (Faz 3, 18.09.2026): kurum dışı koç, tek başına grubunu
// yönetir — "Öğretmenler ve Programlar" ile "Ajandam" (ders programı/nöbet)
// ona anlamsız. Öğrenci yönetimi "Grubum"da, takip rehber modülünde.
const GRUP_KOC_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "ozet", href: "/dashboard", etiket: "Grubum", ikon: "grup" },
  { bolum: "ogrenci-takibi", href: "/dashboard/ogrenci-takibi", etiket: "Öğrenci Takibi", ikon: "gorev" },
  TAKIP_BILDIRIMLERI_MENU_OGESI,
  { bolum: "denemeler", href: "/dashboard/denemeler", etiket: "Denemeler", ikon: "deneme" },
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Grubun Konu Durumu", ikon: "ai" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Grup Duyurusu", ikon: "duyuru" },
  { bolum: "rehberlik", href: "/dashboard/rehberlik", etiket: "Bireysel Mesaj", ikon: "rehberlik" },
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];

// Ortaokulda YKS'ye ÖZGÜ bölümler menüden düşer (kullanıcı isteği
// 02.10.2026: ortaokul panelini ortaokula göre özelleştir).
//
// "yapay-zeka" = lise Konu Haritası (konu hâkimiyeti, TYT/AYT taksonomisi).
// Ortaokulun karşılığı "Konu Yeterliliği" (Maarif|LGS, migration 0132) —
// ikisini aynı menüde göstermek hem tekrar hem yanlış taksonomi olurdu.
// Lise "onaylar" ekranı soru_cozumleri tablosunu okur. Ortaokulun ayrı
// ortaokul-onaylar ekranı ortaokul_calismalar kayıtlarını inceler.
export const ORTAOKULDA_GOSTERILMEYEN: DashboardBolumu[] = ["yapay-zeka", "onaylar"];

function ortaokulaUyarla(menu: DashboardMenuOgesi[]): DashboardMenuOgesi[] {
  return menu.filter((oge) => !ORTAOKULDA_GOSTERILMEYEN.includes(oge.bolum));
}

// Okul rehberinin kimliği: artık branş DEĞİL, Rehberlik Servisi üyeliği
// (migration 0144). `okulRehberi` sunucudan geçilir (bkz.
// src/lib/rehberlik-servisi.ts). `brans === REHBER_BRANSI` karşılaştırması
// yalnız DERSHANE rehberi ve Grup Koçluk koçu için duruyor — onların kimliği
// bilinçli olarak eski haliyle bırakıldı.
export function rehberlikBirimiMi(brans?: string, okulRehberi?: boolean): boolean {
  return okulRehberi === true || brans === REHBER_BRANSI;
}

// Müdür yardımcısı paneli (kullanıcı kararı 18.10.2026, migration 0163):
// müdür panelinin sorumlu olunan sınıflarla sınırlı hali + WhatsApp mesaj
// kartları (Duyurular). Yurt sorumlusuna "Yurt Öğrencileri" eklenir.
const MUDUR_YARDIMCISI_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "kurum-performansi", href: "/dashboard/kurum-performansi", etiket: "Ana Sayfa", ikon: "ana-sayfa" },
  { bolum: "ozet", href: "/dashboard?bolum=ozet", etiket: "Öğrenciler", ikon: "ogrenci" },
  SINIF_ANALIZI_MENU_OGESI,
  { bolum: "yapay-zeka", href: "/dashboard/yapay-zeka", etiket: "Konu Durumu", ikon: "ai" },
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  SMS_MENU_OGESI,
  { bolum: "tg-denemeleri", href: "/dashboard/tg-denemeleri", etiket: "Pano", ikon: "takvim" },
];
// Kurum dışı belletmen (Faz 4, migration 0165): yalnız yoklama ve kendi
// nöbetleri (takas hakkıyla).
const BELLETMEN_MENUSU: DashboardMenuOgesi[] = [
  { bolum: "yoklama", href: "/dashboard/yoklama", etiket: "Yurt Listeleri", ikon: "duyuru" },
  { bolum: "nobetlerim", href: "/dashboard/nobetlerim", etiket: "Nöbetlerim", ikon: "takvim" },
];
const YURT_OGRENCILERI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "yurt-ogrencileri", href: "/dashboard/yurt-ogrencileri", etiket: "Yurt Öğrencileri", ikon: "ogrenci",
};
const YURT_NOBET_LISTESI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "yurt-nobet-listesi", href: "/dashboard/yurt-nobet-listesi", etiket: "Yurt Nöbet Listesi", ikon: "takvim",
};
const YURT_TAKAS_TALEPLERI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "yurt-takas-talepleri", href: "/dashboard/yurt-takas-talepleri", etiket: "Takas Talepleri", ikon: "gorev",
};
// Yalnız yurt sorumlusu müdür yardımcısı (sınıf düzeyi yok; kullanıcı isteği
// 18.10.2026): sınıf analizi, öğrenciler ve konu durumu yok; yurt
// öğrencileri, yalnız yurdu ilgilendiren duyurular ve belletmen başvuruları.
const YURT_MUDUR_YARDIMCISI_MENUSU: DashboardMenuOgesi[] = [
  YURT_OGRENCILERI_MENU_OGESI,
  YURT_NOBET_LISTESI_MENU_OGESI,
  YURT_TAKAS_TALEPLERI_MENU_OGESI,
  { bolum: "duyurular", href: "/dashboard/duyurular", etiket: "Duyurular", ikon: "duyuru" },
  { bolum: "belletmen-basvurulari", href: "/dashboard/belletmen-basvurulari", etiket: "Belletmen Başvuruları", ikon: "kullanici" },
];

// yalnizYurt: yurt sorumlusu ve hiç sınıf düzeyi atanmamış müdür yardımcısı.
export type IdareMenusu = { yurt: boolean; yalnizYurt?: boolean };

function dashboardMenusuTemel(
  role: UserRole,
  kurumTuru?: KurumTuru,
  brans?: string,
  grupMu = false,
  // Ortaokul menüsü YALNIZCA burada devreye girer: kademe "ortaokul" olarak
  // geçilmezse (bayrak kapalıysa çağıran taraf geçmez) hiçbir şey değişmez.
  kademe?: "ortaokul" | "lise" | "ikisi" | null,
  okulRehberi = false,
  // İdare panelindeki müdür yardımcısı (bkz. src/lib/mudur-yardimcisi.ts).
  idare: IdareMenusu | null = null,
): DashboardMenuOgesi[] {
  const rehber = rehberlikBirimiMi(brans, okulRehberi);
  if (role === "ogretmen" && belletmenMi(brans)) return BELLETMEN_MENUSU;
  if (role === "ogretmen" && idare?.yalnizYurt) {
    return kurumTuru === "okul" ? [...YURT_MUDUR_YARDIMCISI_MENUSU, TAKVIM_MENU_OGESI] : YURT_MUDUR_YARDIMCISI_MENUSU;
  }
  if (role === "ogretmen" && idare) {
    const taban = [...MUDUR_YARDIMCISI_MENUSU];
    if (idare.yurt) taban.splice(1, 0, YURT_OGRENCILERI_MENU_OGESI, YURT_NOBET_LISTESI_MENU_OGESI, YURT_TAKAS_TALEPLERI_MENU_OGESI, { bolum: "belletmen-basvurulari", href: "/dashboard/belletmen-basvurulari", etiket: "Belletmen Başvuruları", ikon: "kullanici" });
    if (kurumTuru === "okul") taban.push(TAKVIM_MENU_OGESI);
    return kademe === "ortaokul" ? ortaokulaUyarla(taban) : taban;
  }
  if (role === "ogretmen" && grupMu) return GRUP_KOC_MENUSU;
  if (role === "ogrenci" && kademe === "ortaokul") return ORTAOKUL_OGRENCI_MENUSU;
  // Ortaokul ogretmeni: Maarif|LGS yeterlilik karari ekrani (kullanici karari
  // 01.10.2026). Lise menusu aynen korunuyor, yalniz bir kalem EKLENIYOR.
  if (role === "ogretmen" && kademe === "ortaokul" && brans === SINIF_OGRETMENI_BRANSI && !rehber) {
    return kurumTuru === "okul" ? [...ILKOKUL_SINIF_OGRETMENI_MENUSU, TAKVIM_MENU_OGESI] : ILKOKUL_SINIF_OGRETMENI_MENUSU;
  }
  if (role === "ogretmen" && (kademe === "ortaokul" || kademe === "ikisi") && !rehber) {
    // DÜZELTME (02.10.2026): bu dal önce erken dönüyordu ve aşağıdaki okul
    // dalını atlıyordu — ortaokul öğretmeni "Ajandam"ı KAYBETMİŞTİ. Ortaokul
    // bir okul kurumu, Ajandam ona da ait.
    const taban = kurumTuru === "okul" ? [...OGRETMEN_MENUSU, TAKVIM_MENU_OGESI] : [...OGRETMEN_MENUSU];
    const ortaokulMenusu = [...ortaokulaUyarla(taban), ORTAOKUL_ONAYLAR_MENU_OGESI, ORTAOKUL_YETERLILIK_MENU_OGESI];
    return kademe === "ortaokul" ? [...ortaokulMenusu, ILKOKUL_GELISIM_MENU_OGESI] : ortaokulMenusu;
  }
  if (role === "ogrenci") return OGRENCI_MENUSU;
  if (role === "veli") return VELI_MENUSU;
  if (role === "ogretmen" && rehber) {
    if (kurumTuru === "dershane") return DERSHANE_REHBER_MENUSU;
    // "Kapsamım" Kurum Performansı'nın HEMEN ARDINDAN gelir: triyaj girişi.
    const rehberMenusu = okulRehberi
      ? [REHBER_OGRETMEN_MENUSU[0], KAPSAMIM_MENU_OGESI, TAKIP_BILDIRIMLERI_MENU_OGESI, PROGRAM_DESTEGI_MENU_OGESI, ...REHBER_OGRETMEN_MENUSU.slice(1)]
      : REHBER_OGRETMEN_MENUSU;
    // İlkokulun "Rehberlik" kalemini rehberlik servisi işaretler.
    if (okulRehberi && kademe === "ortaokul") return [...rehberMenusu, ILKOKUL_GELISIM_MENU_OGESI];
    if (!okulRehberi) return rehberMenusu;
    // Mezun Takip, Bireysel Mesaj'ın hemen üstünde (kullanıcı isteği 02.11.2026).
    const mesajSirasi = rehberMenusu.findIndex((o) => o.bolum === "rehberlik");
    return [...rehberMenusu.slice(0, mesajSirasi), MEZUN_TAKIP_MENU_OGESI, ...rehberMenusu.slice(mesajSirasi)];
  }
  if (role === "ogretmen") return kurumTuru === "okul" ? [...OGRETMEN_MENUSU, TAKVIM_MENU_OGESI] : OGRETMEN_MENUSU;
  if (role === "mudur") {
    if (kurumTuru === "dershane") return DERSHANE_MUDUR_MENUSU;
    const taban = [...MUDUR_MENUSU, TAKVIM_MENU_OGESI];
    return kademe === "ortaokul" ? [...ortaokulaUyarla(taban), ILKOKUL_GELISIM_MENU_OGESI] : [...taban, MEZUN_TAKIP_MENU_OGESI];
  }
  if (role === "admin") return ADMIN_MENUSU;
  // Mezun (migration 0188): tek sayfa — kendi bilgileri ve deneme geçmişi.
  if (role === "mezun") return [{ bolum: "ozet", href: "/dashboard", etiket: "Mezun Profilim", ikon: "profil" }];
  return [];
}

// Koçluğum (kullanıcı isteği 14.12.2026, migration 0193): öğretmenin en fazla
// 5 öğrenciyle yürüttüğü bireysel koçluk. YALNIZ `teachers.kocluk_acik` açık
// hesaplarda (0194, kullanıcı kararı 14.12.2026 "yalnız bana açık olsun").
// Açık olsa bile lise/dershane öğretmeni, rehber ve grup koçunda; belletmen, İdare paneli ve ortaokul branş/sınıf öğretmeni
// menüsünde yok (öncesi/sonrası hesabı lise veri girişine dayanıyor; aday
// listesi de 5-8. sınıfları dışarıda bırakır, bkz. kocluk-verisi.ts).
const KOCLUK_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "kocluk", href: "/dashboard/kocluk", etiket: "Koçluğum", ikon: "kocluk",
};

// Oturma Planı (kullanıcı isteği 16.12.2026, migration 0195): sınıf öğretmeni
// (teachers.class_id) kendi sınıfının planını hazırlar; okul müdürü ve okulun
// rehberlik servisi planları görür. Belletmen ve İdare panelinde yok.
const OTURMA_PLANI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "oturma-plani", href: "/dashboard/oturma-plani", etiket: "Oturma Planı", ikon: "oturma",
};

function oturmaPlaniEkle(menu: DashboardMenuOgesi[], role: UserRole, kurumTuru: KurumTuru | undefined, brans: string | undefined, okulRehberi: boolean, idare: IdareMenusu | null, sinifOgretmeni: boolean): DashboardMenuOgesi[] {
  const gorur = (role === "mudur" && kurumTuru === "okul")
    || (role === "ogretmen" && !belletmenMi(brans) && !idare && (sinifOgretmeni || okulRehberi));
  if (!gorur || menu.length === 0 || menu.some((o) => o.bolum === "oturma-plani")) return menu;
  // "Sınıf Analizi"nin, yoksa ilk ögenin hemen ardından.
  const analiz = menu.findIndex((o) => o.bolum === "sinif-analizi");
  const yer = analiz >= 0 ? analiz + 1 : 1;
  return [...menu.slice(0, yer), OTURMA_PLANI_MENU_OGESI, ...menu.slice(yer)];
}

// Yurt Yoklaması (kullanıcı isteği 31.12.2026, migration 0199): yalnız yurtlu
// kurumda. Öğretmen ve belletmen kendi grubunun yoklamasını alır; müdür ve
// yurt sorumlusu müdür yardımcısı görür, düzeltir, arşivler. Yurttan sorumlu
// olmayan müdür yardımcısının İdare panelinde yok.
const YURT_YOKLAMASI_MENU_OGESI: DashboardMenuOgesi = {
  bolum: "yurt-yoklamasi", href: "/dashboard/yurt-yoklamasi", etiket: "Yurt Yoklaması", ikon: "onay",
};

function yurtYoklamasiEkle(menu: DashboardMenuOgesi[], role: UserRole, brans: string | undefined, grupMu: boolean, idare: IdareMenusu | null, yurtlu: boolean): DashboardMenuOgesi[] {
  if (!yurtlu || grupMu || (role !== "mudur" && role !== "ogretmen") || (idare && !idare.yurt)) return menu;
  if (menu.length === 0 || menu.some((o) => o.bolum === "yurt-yoklamasi")) return menu;
  // Belletmende ve yalnız yurt sorumlusunda ilk sırada; diğerlerinde ilk ögenin ardından.
  const yer = belletmenMi(brans) || idare?.yalnizYurt ? 0 : 1;
  return [...menu.slice(0, yer), YURT_YOKLAMASI_MENU_OGESI, ...menu.slice(yer)];
}

function koclukEkle(menu: DashboardMenuOgesi[], role: UserRole, brans: string | undefined, kademe: "ortaokul" | "lise" | "ikisi" | null | undefined, okulRehberi: boolean, idare: IdareMenusu | null, koclukAcik: boolean): DashboardMenuOgesi[] {
  if (!koclukAcik || role !== "ogretmen" || belletmenMi(brans) || idare) return menu;
  // Rehber menüsü kademeden bağımsızdır; branş öğretmeni ortaokulda görmez.
  if (kademe === "ortaokul" && !rehberlikBirimiMi(brans, okulRehberi)) return menu;
  if (menu.length === 0 || menu.some((o) => o.bolum === "kocluk")) return menu;
  // Grup koçunda "Öğrenci Takibi"nin hemen ardından, diğerlerinde "Duyurular"dan önce.
  const takip = menu.findIndex((o) => o.bolum === "ogrenci-takibi");
  const duyuru = menu.findIndex((o) => o.bolum === "duyurular");
  const yer = takip >= 0 ? takip + 1 : duyuru >= 0 ? duyuru : menu.length;
  return [...menu.slice(0, yer), KOCLUK_MENU_OGESI, ...menu.slice(yer)];
}

export function dashboardMenusu(
  role: UserRole, kurumTuru?: KurumTuru, brans?: string, grupMu = false,
  kademe?: "ortaokul" | "lise" | "ikisi" | null,
  okulRehberi = false, idare: IdareMenusu | null = null,
  modulYetkileri?: KurumModulYetkileri,
  // Koçluğum bu öğretmene açık mı (teachers.kocluk_acik, migration 0194).
  koclukAcik = false,
  // Sınıf öğretmeni mi (teachers.class_id dolu) — Oturma Planı (0195).
  sinifOgretmeni = false,
  // Kurumun yurdu var mı (schools.yurtlu) — Yurt Yoklaması (0199).
  yurtlu = false,
): DashboardMenuOgesi[] {
  const temel = koclukEkle(dashboardMenusuTemel(role, kurumTuru, brans, grupMu, kademe, okulRehberi, idare), role, brans, kademe, okulRehberi, idare, koclukAcik);
  const menu = yurtYoklamasiEkle(oturmaPlaniEkle(temel, role, kurumTuru, brans, okulRehberi, idare, sinifOgretmeni), role, brans, grupMu, idare, yurtlu);
  return role === "admin" ? menu : menu.filter((oge) => kurumBolumuAcikMi(modulYetkileri, oge.bolum));
}

// Menü çizimi için: admin gruplu, diğer roller düz (değişmedi).
export function dashboardMenuYapisi(
  role: UserRole, kurumTuru?: KurumTuru, brans?: string, grupMu = false,
  kademe?: "ortaokul" | "lise" | "ikisi" | null,
  okulRehberi = false,
  idare: IdareMenusu | null = null,
  modulYetkileri?: KurumModulYetkileri,
  koclukAcik = false,
  sinifOgretmeni = false,
  // Kurumun yurdu var mı (schools.yurtlu) — Yurt Yoklaması (0199).
  yurtlu = false,
): DashboardMenuKalemi[] {
  return role === "admin" ? ADMIN_MENU_YAPISI : dashboardMenusu(role, kurumTuru, brans, grupMu, kademe, okulRehberi, idare, modulYetkileri, koclukAcik, sinifOgretmeni, yurtlu);
}

export const DASHBOARD_ROUTE_BOLUMLERI = new Set<DashboardBolumu>([
  "yurt-ogrencileri", "yurt-yoklamasi", "yoklama", "nobetlerim", "yurt-nobet-listesi", "yurt-takas-talepleri", "belletmen-basvurulari",
  "sinif-analizi", "gorevler", "planlar", "veri-girisi", "konu-hakimiyeti", "analiz", "yapay-zeka", "tg-denemeleri",
  "duyurular", "talepler", "onaylar", "dersler", "ortaokul-dersler", "ortaokul-yardim", "ortaokul-calisma", "ortaokul-onaylar", "ortaokul-yeterlilik", "ilkokul-gelisim", "kurum-performansi", "ogretmenler", "ogrenciler", "denemeler", "rehberlik", "profil", "takvim", "yarismalar", "ogrenci-takibi", "takip-bildirimleri", "sms", "mezun-takip", "kocluk", "oturma-plani",
]);
// Yazılı analizinin ayrı sayfası yok (kullanıcı kararı 11.09.2026: yalnızca
// öğretmene özel) — öğretmen Ajandam > Yazılı Analizi sekmesinden girer.

// /yonetici/[bolum] catch-all için.
export const YONETICI_ROUTE_BOLUMLERI = new Set<DashboardBolumu>([
  // "mesajlar", "whatsapp-yonetimi", "duyuru-gecmisi": eski adresler, İletişim sekmelerine yönlenir.
  "iletisim", "mesajlar",
  "kullanicilar", "kullanici-yonetimi", "talepler", "deneme-yukle", "pdf-eslesme", "okullar", "grup-kocluk", "moderatorler", "icerik", "blog", "kurallar", "profil", "hata-bildirimleri",
  "duyuru-gecmisi", "islem-gecmisi", "ogrenci-aktivitesi", "site-ayarlari", "adminler", "whatsapp-yonetimi", "belletmen-basvurulari",
  "kurum-sms-gecmisi", "yurt-yoklamasi",
]);
