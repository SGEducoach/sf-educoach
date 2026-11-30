"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { denemePdfIceriAktar, denemeExcelIceriAktar } from "@/app/dashboard/deneme-pdf-actions";
import { BG0, BG1, BG1_ALT, BORDER, BORDER_STRONG, MINT, MINT_BG, MINT_ON, TEXT, TEXT_MUTED, BLUSH } from "@/lib/theme";

// DERSHANE MODU (Faz D5) — toplu deneme sonucu PDF veya Excel (.xlsx) ile
// yüklenir. PDF: Claude vision ile ayrıştırılır. Excel: zaten yapılandırılmış
// veri olduğu için doğrudan (AI'sız) okunur — bkz. deneme-pdf-actions.ts
// denemeExcelIceriAktar. İkisi de aynı ad-soyad eşleştirme/inceleme kuyruğu
// mantığını kullanır (kullanıcı isteği, 27.08.2026: "sonuçlar excel olarak
// da yüklenebilecek").
// yalnizcaExcel: Grup Koçluk koçu (kullanıcı kararı: koçlara PDF yok, elle/Excel).
// kademe: kurumun kademesi (kullanıcı isteği 19.10.2026) — ortaokulda yalnız
// LGS ve 1-8. sınıflar, lisede yalnız TYT/AYT/Branş; "ikisi" ya da bilinmiyorsa hepsi.
type DenemeTuruSecimi = "TYT" | "AYT" | "BRANS" | "LGS";
const TUR_ADI: Record<DenemeTuruSecimi, string> = { TYT: "TYT", AYT: "AYT", BRANS: "Branş Denemesi (9-11. sınıf)", LGS: "LGS (ortaokul)" };

// Vercel fonksiyonu istek gövdesi sınırı 4,5 MB; form alanları için küçük pay bırakılır.
const YUKLEME_SINIRI_BAYT = Math.floor(4.4 * 1024 * 1024);

export function DershaneDenemePdfFormu({ schoolId, yalnizcaExcel = false, kademe = null }: {
  schoolId?: string; yalnizcaExcel?: boolean; kademe?: "ortaokul" | "lise" | "ikisi" | null;
}) {
  const turSecenekleri: DenemeTuruSecimi[] = kademe === "ortaokul" ? ["LGS"] : kademe === "lise" ? ["TYT", "AYT", "BRANS"] : ["TYT", "AYT", "BRANS", "LGS"];
  const dosyaRef = useRef<HTMLInputElement>(null);
  const [mod, setMod] = useState<"pdf" | "excel">(schoolId || yalnizcaExcel ? "excel" : "pdf");
  const [yayinevi, setYayinevi] = useState("");
  const [tarih, setTarih] = useState("");
  const [tur, setTur] = useState<DenemeTuruSecimi>(turSecenekleri[0]);
  const [bicim, setBicim] = useState<"otomatik" | "okul" | "maarif" | "sinif" | "sirali" | "tg" | "claude">("otomatik");
  const karneRef = useRef<HTMLInputElement>(null);
  // Kullanıcı isteği (17.10.2026): denemeye giren sınıf seviyesi sorulur;
  // eşleştirme ekranında öğrenci arama listesi bu seviyeyle açılır.
  const [seviye, setSeviye] = useState("");
  const seviyeSecenekleri = tur === "LGS" ? ["1", "2", "3", "4", "5", "6", "7", "8"] : tur === "BRANS" ? ["9", "10", "11"] : ["9", "10", "11", "12"];
  const [hata, setHata] = useState<string | null>(null);
  const [sonuc, setSonuc] = useState<{
    toplam: number;
    otomatikEslesen: number;
    kayitHatasi: string | null;
    kayitBekleyen: number;
    incelemeBekleyen: number;
    okunamayan: number;
  } | null>(null);
  const [yukleniyor, setYukleniyor] = useState(false);

  async function yukle(e: React.FormEvent) {
    e.preventDefault();
    setHata(null);
    setSonuc(null);
    const dosya = dosyaRef.current?.files?.[0];
    if (!dosya) return setHata(mod === "pdf" ? "Bir PDF dosyası seçin." : "Bir Excel (.xlsx) dosyası seçin.");
    if (!yayinevi.trim()) return setHata("Yayınevi gerekli.");
    if (!tarih) return setHata("Uygulama tarihi gerekli.");
    if (!seviye) return setHata("Denemeye giren sınıf seviyesini seçin.");

    const formData = new FormData();
    formData.set("dosya", dosya);
    formData.set("yayinevi", yayinevi.trim());
    formData.set("tarih", tarih);
    formData.set("tur", tur);
    formData.set("sinifSeviyesi", seviye === "karisik" ? "" : seviye);
    if (mod === "pdf") formData.set("bicim", bicim);
    const karne = karneRef.current?.files?.[0];
    if (mod === "pdf" && karne) formData.set("karne", karne);
    if (schoolId) formData.set("schoolId", schoolId);

    // Vercel fonksiyonlarına giden istek gövdesi en fazla ~4,5 MB olabilir. Daha
    // büyük dosya sunucu koduna HİÇ ulaşmadan reddediliyor ve (eskiden) ekran
    // sonsuza kadar "yükleniyor"da kalıyordu: 11,4 MB "Gelişim İzleme" PDF'i
    // (liste + 80 karne sayfası) 5 dakika sonra bile yüklenmedi, 25.10.2026.
    const toplamBoyut = dosya.size + (mod === "pdf" && karne ? karne.size : 0);
    if (toplamBoyut > YUKLEME_SINIRI_BAYT) {
      return setHata(`Dosya çok büyük (${(toplamBoyut / 1048576).toFixed(1).replace(".", ",")} MB); yükleme sınırı yaklaşık 4,5 MB. PDF'in yalnızca öğrenci listesi sayfalarını (örneğin 1-5. sayfalar) tarayıcıda Yazdır → "PDF olarak kaydet" ile ayrı bir PDF yapıp yükleyin; kişisel karne sayfaları liste okumak için gerekmez.`);
    }

    setYukleniyor(true);
    let yanit: Awaited<ReturnType<typeof denemePdfIceriAktar>>;
    try {
      yanit = mod === "pdf" ? await denemePdfIceriAktar(formData) : await denemeExcelIceriAktar(formData);
    } catch {
      // Sunucu yanıt vermedi / bağlantı koptu: ekran takılı kalmasın.
      setYukleniyor(false);
      return setHata("Yükleme tamamlanamadı: sunucu yanıt vermedi ya da dosya çok büyük. Dosya boyutunu (en fazla ~4,5 MB) kontrol edip tekrar deneyin; sonuç yazıldı mı diye PDF Deneme Eşleştirme ekranına da bakabilirsiniz.");
    }
    setYukleniyor(false);
    if (yanit.error) return setHata(yanit.error);
    setSonuc({
      toplam: yanit.toplam,
      otomatikEslesen: yanit.otomatikEslesen,
      kayitHatasi: yanit.kayitHatasi ?? null,
      kayitBekleyen: yanit.kayitBekleyen,
      incelemeBekleyen: yanit.incelemeBekleyen,
      okunamayan: yanit.okunamayan,
    });
    if (dosyaRef.current) dosyaRef.current.value = "";
    if (karneRef.current) karneRef.current.value = "";
  }

  return (
    <div className="sfec-fade rounded-3xl p-6 flex flex-col gap-4" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-2xl" style={{ background: MINT_BG }}>
          <FileSpreadsheet size={18} color={MINT} />
        </div>
        <div>
          <h2 style={{ color: TEXT, fontFamily: "var(--font-baloo)" }} className="text-base font-bold">Toplu Deneme Sonucu Yükle</h2>
          <p style={{ color: TEXT_MUTED }} className="text-xs">
            {mod === "pdf"
              ? "Deneme sonuç PDF'i öğrencilerle ad-soyad ile otomatik eşleştirilir; belirsiz satırlar site yöneticisine düşer."
              : "Deneme sonuç Excel'i öğrencilerle ad-soyad ile otomatik eşleştirilir; belirsiz satırlar site yöneticisine düşer."}
          </p>
        </div>
      </div>

      {!yalnizcaExcel && <div className="flex gap-1 p-1 rounded-full self-start" style={{ background: BG1_ALT, border: `2px solid ${BORDER_STRONG}` }}>
        <button type="button" onClick={() => { setMod("pdf"); if (dosyaRef.current) dosyaRef.current.value = ""; }}
          className="sfec-btn rounded-full px-3.5 py-1.5 text-xs font-bold"
          style={{ background: mod === "pdf" ? MINT : "transparent", color: mod === "pdf" ? MINT_ON : TEXT_MUTED }}>
          PDF yükle
        </button>
        <button type="button" onClick={() => { setMod("excel"); if (dosyaRef.current) dosyaRef.current.value = ""; }}
          className="sfec-btn rounded-full px-3.5 py-1.5 text-xs font-bold"
          style={{ background: mod === "excel" ? MINT : "transparent", color: mod === "excel" ? MINT_ON : TEXT_MUTED }}>
          Excel yükle
        </button>
      </div>}

      <form onSubmit={yukle} className="flex flex-col gap-3">
        {mod === "excel" && (
          <a href={`/api/dershane/deneme-sablonu?tur=${tur}${schoolId ? `&schoolId=${encodeURIComponent(schoolId)}` : ""}`}
            className="text-xs font-semibold underline self-start" style={{ color: MINT }}>
            {tur} için boş Excel şablonunu indir
          </a>
        )}
        <p className="text-xs" style={{ color: TEXT_MUTED }}>
          {mod === "excel" ? "Excel dosyasını indirilen şablona göre hazırlayın. Excel işlemi yapay zekâ kullanmaz." : tur === "LGS"
            ? "\"OKUL NET LİSTESİ (LGS sıralı)\" sayfaları olan sonuç PDF'i yapay zekâsız okunur. Başka biçim için \"Excel yükle\" sekmesindeki LGS şablonunu kullanın."
            : bicim === "claude"
            ? "Bu seçenek yapay zekâ kullanır ve API kullanım maliyeti oluşturabilir."
            : "Tanınan biçimler yapay zekâsız okunur; biçim tanınmazsa (yalnızca Otomatik'te) yapay zekâya geçilir."}
        </p>
        <label className="flex flex-col gap-1">
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">
            {mod === "pdf" ? "Deneme sonuç PDF'i" : "Deneme sonuç Excel'i (.xlsx)"}
          </span>
          <input key={mod} ref={dosyaRef} type="file" accept={mod === "pdf" ? "application/pdf" : ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
            className="text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-2 file:text-xs file:font-bold"
            style={{ color: TEXT }} />
        </label>
        {mod === "pdf" && tur !== "LGS" && kademe !== "ortaokul" && (bicim === "tg" || bicim === "otomatik") && (
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">
              Karne PDF&apos;i (isteğe bağlı — yalnız TG Fen Lisesi listesi için)
            </span>
            <input ref={karneRef} type="file" accept="application/pdf"
              className="text-sm file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-2 file:text-xs file:font-bold"
              style={{ color: TEXT }} />
            <span className="text-[11px]" style={{ color: TEXT_MUTED }}>
              Karne verilirse öğrenci sonuçları dokuz derse ayrılarak kaydedilir; verilmezse listedeki dört birleşik ders (Türkçe, Sosyal, Matematik, Fen) kaydedilir.
            </span>
          </label>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Yayınevi</span>
            <input required value={yayinevi} onChange={(e) => setYayinevi(e.target.value)}
              className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
          </label>
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Uygulama Tarihi</span>
            <input required type="date" value={tarih} onChange={(e) => setTarih(e.target.value)}
              className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }} />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Tür</span>
          {turSecenekleri.length === 1 ? (
            <span className="text-sm font-semibold px-3 py-2 rounded-xl" style={{ border: `2px solid ${BORDER}`, background: BG1_ALT, color: TEXT }}>{TUR_ADI[tur]}</span>
          ) : (
            <select value={tur} onChange={(e) => { setTur(e.target.value as DenemeTuruSecimi); setSeviye(""); }}
              className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
              {turSecenekleri.map((t) => <option key={t} value={t}>{TUR_ADI[t]}</option>)}
            </select>
          )}
        </label>
        <label className="flex flex-col gap-1">
          <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">Denemeye giren sınıf seviyesi</span>
          <select required value={seviye} onChange={(e) => setSeviye(e.target.value)}
            className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
            <option value="">Seçin</option>
            {seviyeSecenekleri.map((s) => <option key={s} value={s}>{s}. sınıf</option>)}
            <option value="karisik">Karışık (birden çok seviye)</option>
          </select>
          <span className="text-[11px]" style={{ color: TEXT_MUTED }}>
            Eşleştirmede öğrenci arama listesi yalnız bu seviyeyle açılır.
          </span>
        </label>
        {mod === "pdf" && tur !== "LGS" && (
          <label className="flex flex-col gap-1">
            <span style={{ color: TEXT_MUTED }} className="text-[10px] font-semibold uppercase tracking-wide">PDF biçimi</span>
            <select value={bicim} onChange={(e) => setBicim(e.target.value as typeof bicim)}
              className="text-sm px-3 py-2 rounded-xl outline-none" style={{ border: `2px solid ${BORDER_STRONG}`, background: BG0, color: TEXT }}>
              <option value="otomatik">Otomatik tanı (önerilen, ücretsiz)</option>
              {/* Kullanıcı isteği (27.09.2026): biçimler yayınevi adıyla anılsın. */}
              <option value="okul">Limit — okul net listesi</option>
              <option value="maarif">Maarif — okul net listesi</option>
              <option value="sinif">Orbital / 4K — sınıf net listeleri</option>
              <option value="sirali">Özdebir — kurum sıralı listesi</option>
              {/* Ortaokul kurumunda zaten yalnız LGS seçilebiliyor (bu liste gösterilmiyor); açık koşul niyeti belgeler. */}
              {kademe !== "ortaokul" && <option value="tg">TG Fen Lisesi — kurum/şube sıralı liste (+ karne)</option>}
              <option value="claude">Diğer biçim — yapay zekâ ile okut (ÜCRETLİ)</option>
            </select>
          </label>
        )}

        {hata &&<div style={{ color: BLUSH }} className="text-xs font-semibold">{hata}</div>}
        {sonuc && (
          <div className="rounded-xl px-3 py-2 text-xs font-semibold" style={{ background: MINT_BG, color: MINT }}>
            {sonuc.toplam} öğrenci bulundu — {sonuc.otomatikEslesen} aktif öğrenciye işlendi
            {sonuc.kayitBekleyen > 0 && `, ${sonuc.kayitBekleyen} ön kayıt sonucu öğrenci hesabını açınca otomatik işlenmek üzere saklandı`}
            {sonuc.incelemeBekleyen > 0 && `, ${sonuc.incelemeBekleyen} sonuç site yöneticisinin incelemesine bırakıldı`}.
            {sonuc.kayitHatasi && (
              <span role="alert" className="mt-1 block" style={{ color: BLUSH }}>{sonuc.kayitHatasi}</span>
            )}
            {sonuc.okunamayan > 0 && (
              <span className="mt-1 block" style={{ color: BLUSH }}>
                {sonuc.okunamayan} öğrencinin adı bulundu ancak ders satırı okunamadı; sağlam sonuçlar korundu.
              </span>
            )}
          </div>
        )}

        <button type="submit" disabled={yukleniyor}
          className="sfec-btn w-fit text-sm font-bold px-4 py-2.5 rounded-xl disabled:opacity-60"
          style={{ background: MINT, color: MINT_ON }}>
          {yukleniyor ? "İşleniyor... (biraz sürebilir)" : mod === "pdf" ? "Yükle ve ayrıştır" : "Yükle ve işle"}
        </button>
      </form>
    </div>
  );
}
