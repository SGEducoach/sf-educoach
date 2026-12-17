import type { Metadata } from "next";
import Link from "next/link";
import {
  CalendarCheck, ClipboardList, Compass, LineChart, MapPin, MessageSquareText, Target, Users,
} from "lucide-react";
import { SayfaKabugu } from "@/components/SayfaKabugu";

// Yerel arama sayfası (kullanıcı bildirimi 17.12.2026: "elbistan koçluk"
// aramalarında görünmüyoruz). Neden: "Elbistan" yalnızca <meta keywords>
// içinde geçiyordu; Google bu etiketi 2009'dan beri sıralamada kullanmıyor ve
// sitenin hiçbir görünen metninde "Elbistan" yoktu. Bu sayfa aramanın
// karşılığını görünen içerikle veriyor. Metin YALNIZCA sistemde gerçekten var
// olan işleyişi (Koçluğum: haftalık görüşme notu, öncesi/sonrası tablosu,
// 5 öğrenci kontenjanı) anlatır; fiyat, adres, başarı oranı yazılmaz.
const LACIVERT = "#0F2540";
const TURKUAZ = "#14B8B0";
const GRI = "#3F4B5A";
const CIZGI = "#DDE7EA";
const ZEMIN = "#F7FAFB";
const TABAN = "https://www.sefukoc.com";
const YOL = "/elbistan-kocluk";

const BASLIK = "Elbistan Koçluk | YKS ve Öğrenci Koçluğu - SeFu Koç";
const ACIKLAMA =
  "Elbistan'da YKS'ye hazırlanan lise öğrencilerine veriyle yürüyen öğrenci koçluğu: haftalık görüşme, kişiye özel program, deneme ve soru takibi. Kontenjan en fazla 5 öğrenci.";

export const metadata: Metadata = {
  title: { absolute: BASLIK },
  description: ACIKLAMA,
  alternates: { canonical: `${TABAN}${YOL}` },
  robots: { index: true, follow: true },
  openGraph: {
    title: BASLIK,
    description: ACIKLAMA,
    url: `${TABAN}${YOL}`,
    siteName: "SeFu Koç",
    locale: "tr_TR",
    type: "website",
    images: [{ url: "/og-kapak.png", width: 1200, height: 630, alt: "SeFu Koç - Elbistan öğrenci koçluğu" }],
  },
  twitter: { card: "summary_large_image", title: BASLIK, description: ACIKLAMA, images: ["/og-kapak.png"] },
};

const SURECLER = [
  {
    Icon: ClipboardList,
    baslik: "Başlangıç: önce veri",
    metin: "Koçluğa başlamadan önceki iki haftanın çalışma, soru ve deneme kaydı çıkarılır. Hedef, sınav türü ve haftalık boş saatler birlikte belirlenir.",
  },
  {
    Icon: CalendarCheck,
    baslik: "Haftalık program",
    metin: "Öğrencinin boş saatlerine ve zayıf konularına göre haftalık çalışma programı hazırlanır. Öğrenci programdaki işleri tamamladıkça işaretler.",
  },
  {
    Icon: MessageSquareText,
    baslik: "Haftalık koç görüşmesi",
    metin: "Her görüşmede geçen haftanın plana uyumu, kazanımı ve engeli konuşulur; tek bir öncelik ve \"engel çıkarsa ne yapacağım\" planı yazılır. Öğrenci bu önceliği kendi ana sayfasında görür.",
  },
  {
    Icon: LineChart,
    baslik: "Öncesi / sonrası tablosu",
    metin: "Kayıt düzeni, günlük soru, doğruluk, günlük çalışma süresi, plana uyum ve son deneme neti koçluk öncesiyle karşılaştırılır. Öğrenci ilk haftalardan itibaren değişimi kendisi görür.",
  },
];

const SSS = [
  {
    soru: "Elbistan'da öğrenci koçluğu kimler için?",
    cevap: "YKS'ye (TYT ve AYT) hazırlanan lise öğrencileri için. Önceliğimiz düzenli çalışmaya istekli, görev bilinci olan öğrenciler; koçluk öğrencinin yerine çalışmaz, çalışmasını görünür ve yönlü hale getirir.",
  },
  {
    soru: "Kaç öğrenciyle çalışıyorsunuz?",
    cevap: "Her öğrenciye haftalık görüşme ve düzenli takip ayırabilmek için kontenjan aynı anda en fazla 5 öğrenciyle sınırlı. Kontenjan doluysa iletişim sayfasından yazarak sıraya girebilirsiniz.",
  },
  {
    soru: "Koçluk görüşmeleri nasıl geçer?",
    cevap: "Görüşmeler haftalıktır. Geçen haftanın programına ne kadar uyulduğu, neyin işe yaradığı ve neyin engel olduğu konuşulur; bir sonraki hafta için tek ve net bir öncelik belirlenir. Görüşme notu sistemde saklanır, öğrenci önceliğini ve planını kendi ekranında görür.",
  },
  {
    soru: "Gelişimi nasıl ölçüyorsunuz?",
    cevap: "Öğrencinin girdiği çalışma, soru ve deneme kayıtlarından. Koçluk başlamadan önceki iki hafta ile son iki hafta yan yana konur: haftada kaç gün kayıt girildiği, günlük soru sayısı, doğruluk yüzdesi, günlük çalışma süresi, programın tamamlanma oranı ve aynı türdeki son deneme neti.",
  },
  {
    soru: "Veli süreci takip edebilir mi?",
    cevap: "Evet. Veli hesabı öğrenciye bağlandığında veli çocuğunun çalışma özetini, deneme sonuçlarını ve konu hakimiyeti özetini görür. Öğrenci başka öğrencilerle kıyaslanmaz.",
  },
  {
    soru: "Elbistan'daki okul ve dershaneler SeFu Koç'u kullanabilir mi?",
    cevap: "Evet. SeFu Koç okul ve dershaneler için öğrenci takip platformu olarak da çalışır: öğretmen görev verir, rehber öğretmen öğrencileri izler, deneme sonuçları PDF'ten toplu aktarılır. Kurum olarak başlamak için iletişim sayfasından başvurabilirsiniz.",
  },
];

export default function ElbistanKoclukSayfasi() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Service",
      name: "Elbistan YKS ve öğrenci koçluğu",
      serviceType: "Öğrenci koçluğu",
      description: ACIKLAMA,
      url: `${TABAN}${YOL}`,
      provider: { "@type": "Organization", name: "SeFu Koç", url: TABAN },
      areaServed: [
        { "@type": "City", name: "Elbistan" },
        { "@type": "AdministrativeArea", name: "Kahramanmaraş" },
      ],
      audience: { "@type": "EducationalAudience", educationalRole: "student" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: SSS.map(({ soru, cevap }) => ({
        "@type": "Question",
        name: soru,
        acceptedAnswer: { "@type": "Answer", text: cevap },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Ana Sayfa", item: TABAN },
        { "@type": "ListItem", position: 2, name: "Elbistan Koçluk", item: `${TABAN}${YOL}` },
      ],
    },
  ];

  return (
    <SayfaKabugu>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* Giriş */}
      <section className="mx-auto max-w-4xl px-5 pb-12 pt-12 sm:px-8 sm:pb-16 sm:pt-16">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em]" style={{ color: TURKUAZ }}>
          <MapPin size={14} aria-hidden /> Elbistan · Kahramanmaraş
        </p>
        <h1 className="mt-3 text-balance text-3xl font-extrabold leading-tight sm:text-5xl" style={{ color: LACIVERT, fontFamily: "var(--font-baloo)" }}>
          Elbistan&apos;da YKS ve öğrenci koçluğu
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8" style={{ color: GRI }}>
          Elbistan&apos;da YKS&apos;ye hazırlanan lise öğrencileri için veriyle yürüyen birebir koçluk. Haftalık
          görüşme, kişiye özel çalışma programı ve öğrencinin kendi girdiği soru, çalışma ve deneme kayıtlarıyla
          ölçülen gelişim. Her öğrenciye yeterli zaman ayırabilmek için kontenjan en fazla 5 öğrenci.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/iletisim" className="rounded-full px-6 py-3 text-sm font-bold" style={{ background: TURKUAZ, color: "#FFFFFF" }}>
            Koçluk için yazın
          </Link>
          <Link href="/ogrenci-takip-ve-kocluk" className="rounded-full px-6 py-3 text-sm font-bold" style={{ color: LACIVERT, border: `1.5px solid ${CIZGI}` }}>
            Öğrenci takip sistemi
          </Link>
        </div>
      </section>

      {/* Neden */}
      <section style={{ background: ZEMIN, borderTop: `1px solid ${CIZGI}`, borderBottom: `1px solid ${CIZGI}` }}>
        <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 sm:px-8 sm:py-16 md:grid-cols-[1fr_1.4fr] md:items-start">
          <h2 className="text-balance text-2xl font-extrabold leading-snug sm:text-3xl" style={{ color: LACIVERT, fontFamily: "var(--font-baloo)" }}>
            Koçluk motivasyon konuşması değil, takip edilen bir plandır
          </h2>
          <div className="space-y-4 text-base leading-7" style={{ color: GRI }}>
            <p>
              Öğrencinin çoğu zaman bilgisi değil düzeni eksiktir: hangi konuya ne zaman çalışacağı, programı
              neden aksattığı ve denemedeki düşüşün nereden geldiği belirsiz kalır. Koçluk bu belirsizliği haftalık
              bir döngüyle kapatır.
            </p>
            <p>
              SeFu Koç&apos;ta öğrenci çalıştığını kısa kayıtlarla girer; koç bu kayıtlara bakarak görüşür, bir
              sonraki haftanın önceliğini öğrenciyle birlikte belirler. Sonuç tahminle değil kayıtla
              değerlendirilir.
            </p>
          </div>
        </div>
      </section>

      {/* Süreç */}
      <section className="mx-auto max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
        <h2 className="text-balance text-2xl font-extrabold sm:text-3xl" style={{ color: LACIVERT, fontFamily: "var(--font-baloo)" }}>
          Koçluk süreci nasıl işler?
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2">
          {SURECLER.map(({ Icon, baslik, metin }, i) => (
            <li key={baslik} className="flex gap-4 rounded-3xl p-5" style={{ background: ZEMIN, border: `1px solid ${CIZGI}` }}>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: `${TURKUAZ}1A` }}>
                <Icon size={20} color={TURKUAZ} />
              </div>
              <div>
                <h3 className="text-base font-extrabold" style={{ color: LACIVERT }}>
                  <span className="mr-1.5 tabular-nums" style={{ color: TURKUAZ }}>{i + 1}.</span>{baslik}
                </h3>
                <p className="mt-1.5 text-sm leading-6" style={{ color: GRI }}>{metin}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Kısa ilkeler */}
      <section style={{ background: ZEMIN, borderTop: `1px solid ${CIZGI}`, borderBottom: `1px solid ${CIZGI}` }}>
        <div className="mx-auto grid max-w-5xl gap-4 px-5 py-12 sm:grid-cols-3 sm:px-8 sm:py-16">
          {[
            { Icon: Users, baslik: "En fazla 5 öğrenci", metin: "Her öğrenciye haftalık görüşme ve düzenli takip ayrılabilsin diye kontenjan sınırlı." },
            { Icon: Target, baslik: "Haftada tek öncelik", metin: "Her görüşmenin sonunda öğrenci o hafta neye odaklanacağını tek cümleyle bilir." },
            { Icon: Compass, baslik: "Kıyas yok", metin: "Öğrenci başkalarıyla değil, koçluk öncesindeki kendisiyle karşılaştırılır." },
          ].map(({ Icon, baslik, metin }) => (
            <div key={baslik} className="rounded-3xl bg-white p-5" style={{ border: `1px solid ${CIZGI}` }}>
              <Icon size={20} color={TURKUAZ} />
              <h3 className="mt-3 text-base font-extrabold" style={{ color: LACIVERT }}>{baslik}</h3>
              <p className="mt-1.5 text-sm leading-6" style={{ color: GRI }}>{metin}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sık sorulan sorular */}
      <section className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        <h2 className="text-balance text-2xl font-extrabold sm:text-3xl" style={{ color: LACIVERT, fontFamily: "var(--font-baloo)" }}>
          Elbistan koçluk hakkında sık sorulanlar
        </h2>
        <div className="mt-6 space-y-3">
          {SSS.map(({ soru, cevap }) => (
            <details key={soru} className="group rounded-2xl bg-white p-5" style={{ border: `1px solid ${CIZGI}` }}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-extrabold" style={{ color: LACIVERT }}>
                {soru}
                <span aria-hidden className="text-xl leading-none transition-transform group-open:rotate-45" style={{ color: TURKUAZ }}>+</span>
              </summary>
              <p className="mt-3 text-sm leading-7" style={{ color: GRI }}>{cevap}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Kapanış */}
      <section className="mx-auto max-w-4xl px-5 pb-16 pt-4 sm:px-8">
        <div className="rounded-3xl px-6 py-10 text-center sm:px-12" style={{ background: LACIVERT }}>
          <MapPin size={26} color={TURKUAZ} className="mx-auto" />
          <h2 className="mt-3 text-balance text-2xl font-extrabold text-white sm:text-3xl" style={{ fontFamily: "var(--font-baloo)" }}>
            Elbistan&apos;da koçluk için kontenjanı sorun
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6" style={{ color: "#C9D6DF" }}>
            Öğrencinin sınıfını, hedefini ve şu an nasıl çalıştığını kısaca yazın; uygun olup olmadığını birlikte
            konuşalım.
          </p>
          <Link href="/iletisim" className="mt-6 inline-block rounded-full px-6 py-3 text-sm font-bold" style={{ background: TURKUAZ, color: "#FFFFFF" }}>
            İletişime geç
          </Link>
        </div>
      </section>
    </SayfaKabugu>
  );
}
