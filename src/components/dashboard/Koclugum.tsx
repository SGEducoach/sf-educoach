"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronDown, Pencil, Plus, Search, Trash2, UserMinus } from "lucide-react";
import { KOCLUK_KAPASITESI, type KoclukGorusmesi, type OncesiSonrasi } from "@/lib/kocluk";
import type { KoclukAdayi, KoclukOgrencisi } from "@/lib/kocluk-verisi";
import { gorusmeKaydet, gorusmeSil, koclugaEkle, koclukBitir } from "@/app/dashboard/kocluk-actions";
import { KoclukOncesiSonrasi } from "@/components/dashboard/KoclukOncesiSonrasi";
import {
  BG0, BG1, BG1_ALT, BLUSH, BLUSH_BG, BORDER, BORDER_STRONG, BUTTER, BUTTER_BG, MINT, MINT_BG, MINT_ON, TEXT, TEXT_MUTED,
} from "@/lib/theme";

// Koçluğum (kullanıcı isteği 14.12.2026, migration 0193): öğretmen en fazla
// 5 öğrenciyle bireysel koçluk yürütür. Haftalık görüşme notu koçluk proje
// belgesindeki şablonu izler; öğrenci yalnız öncelik ve eğer-o zaman planını
// görür. Öncesi/sonrası kartı koçluk başlangıcını sabit referans alır.

export interface KoclukSecimi {
  ogrenci: KoclukOgrencisi;
  gorusmeler: KoclukGorusmesi[];
  oncesiSonrasi: OncesiSonrasi;
}

type Form = {
  id: string | null; tarih: string; planaUyum: string; kazanim: string; engel: string;
  oncelik: string; egerPlani: string; guven: string; yonlendirme: boolean; kocNotu: string;
};

const bosForm = (bugun: string): Form => ({
  id: null, tarih: bugun, planaUyum: "", kazanim: "", engel: "", oncelik: "", egerPlani: "", guven: "", yonlendirme: false, kocNotu: "",
});

function tarihYaz(tarih: string) {
  return new Date(`${tarih}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

function gunFarki(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

const ISKELET = [
  ["0–3 dk", "Bağlantı", "Bu hafta 1–10 arası enerjin kaçtı?"],
  ["3–10 dk", "Veri", "Öncesi/sonrası kartını birlikte açın. Grafiğe bakınca ilk ne dikkatini çekiyor?"],
  ["10–14 dk", "Kutlama", "Bunu nasıl başardın? Neyi farklı yaptın?"],
  ["14–20 dk", "Engel", "Plan nerede tıkandı? O an ne oldu? (Neden değil, ne)"],
  ["20–27 dk", "Hedef ve seçenekler", "Bu hafta tek bir şeyi düzeltecek olsan hangisi olurdu?"],
  ["27–30 dk", "Taahhüt", "Nasıl bileceğiz ki bu oldu? 1–10 ne kadar eminsin? 7'nin altındaysa hedefi küçültün."],
] as const;

const alanStili = { background: BG0, color: TEXT, border: `1px solid ${BORDER_STRONG}` } as const;

export function Koclugum({ ogrenciler, adaylar, secim, bugun }: {
  ogrenciler: KoclukOgrencisi[]; adaylar: KoclukAdayi[]; secim: KoclukSecimi | null; bugun: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [mesaj, setMesaj] = useState<{ tur: "ok" | "hata"; metin: string } | null>(null);
  const [arama, setArama] = useState("");
  const [ekleAcik, setEkleAcik] = useState(false);
  const [form, setForm] = useState<Form>(() => bosForm(bugun));
  const [formOgrencisi, setFormOgrencisi] = useState(secim?.ogrenci.koclukId ?? null);
  // Başka öğrenciye geçilince form sıfırlanır.
  if ((secim?.ogrenci.koclukId ?? null) !== formOgrencisi) {
    setFormOgrencisi(secim?.ogrenci.koclukId ?? null);
    setForm(bosForm(bugun));
  }

  const kapasiteDolu = ogrenciler.length >= KOCLUK_KAPASITESI;
  const benimkiler = useMemo(() => new Set(ogrenciler.map((o) => o.studentId)), [ogrenciler]);
  const sonuclar = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase("tr-TR");
    if (q.length < 2) return [];
    return adaylar.filter((a) => !benimkiler.has(a.id)
      && [a.ad, a.sinifAdi, a.okulNo].some((v) => v.toLocaleLowerCase("tr-TR").includes(q))).slice(0, 8);
  }, [adaylar, arama, benimkiler]);

  const calistir = (is: () => Promise<{ error: string | null }>, basari: string, sonra?: () => void) => {
    setMesaj(null);
    startTransition(async () => {
      const r = await is();
      if (r.error) { setMesaj({ tur: "hata", metin: r.error }); return; }
      setMesaj({ tur: "ok", metin: basari });
      sonra?.();
      router.refresh();
    });
  };

  const ekle = (aday: KoclukAdayi) => calistir(() => koclugaEkle(aday.id), `${aday.ad} koçluğuna eklendi. Başlangıç tarihi bugün.`, () => {
    setArama("");
    setEkleAcik(false);
    router.push(`/dashboard/kocluk?ogrenci=${aday.id}`);
  });

  const kaydet = () => {
    if (!secim) return;
    calistir(() => gorusmeKaydet({ koclukId: secim.ogrenci.koclukId, ...form }),
      form.id ? "Görüşme güncellendi." : "Görüşme kaydedildi. Öncelik ve eğer-o zaman planı öğrencinin Ana Sayfasında görünür.",
      () => setForm(bosForm(bugun)));
  };

  const duzenle = (g: KoclukGorusmesi) => setForm({
    id: g.id, tarih: g.tarih, planaUyum: g.planaUyum?.toString() ?? "", kazanim: g.kazanim ?? "", engel: g.engel ?? "",
    oncelik: g.oncelik, egerPlani: g.egerPlani ?? "", guven: g.guven?.toString() ?? "", yonlendirme: g.yonlendirme, kocNotu: g.kocNotu ?? "",
  });

  const sistemUyumu = secim?.oncesiSonrasi.simdi.planaUyum ?? null;
  const alan = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="sfec-fade flex flex-col gap-5">
      <section className="rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Koçluğum</h1>
            <p className="mt-1 text-sm" style={{ color: TEXT_MUTED }}>
              En fazla {KOCLUK_KAPASITESI} öğrenciyle haftalık görüşme ve takip. Notlarınızı yalnız siz görürsünüz; öğrenci yalnız haftanın önceliğini ve eğer-o zaman planını görür.
            </p>
          </div>
          <span className="rounded-full px-3 py-1 text-sm font-bold" style={{ background: kapasiteDolu ? BUTTER_BG : MINT_BG, color: kapasiteDolu ? BUTTER : MINT }}>
            {ogrenciler.length} / {KOCLUK_KAPASITESI} öğrenci
          </span>
        </div>

        {mesaj && (
          <p role="status" className="mt-3 rounded-2xl px-3 py-2 text-sm font-semibold"
            style={{ background: mesaj.tur === "ok" ? MINT_BG : BLUSH_BG, color: mesaj.tur === "ok" ? MINT : BLUSH }}>
            {mesaj.metin}
          </p>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {ogrenciler.map((o) => {
            const secili = secim?.ogrenci.koclukId === o.koclukId;
            const gecikti = o.sonGorusme ? gunFarki(o.sonGorusme.tarih, bugun) > 8 : gunFarki(o.baslangic, bugun) > 7;
            return (
              <Link key={o.koclukId} href={`/dashboard/kocluk?ogrenci=${o.studentId}`}
                className="sfec-btn block rounded-2xl p-4"
                style={{ background: secili ? MINT_BG : BG0, border: `2px solid ${secili ? MINT : BORDER}` }}>
                <span className="block font-bold" style={{ color: TEXT }}>{o.ad}</span>
                <span className="block text-xs" style={{ color: TEXT_MUTED }}>{o.sinifAdi} · {gunFarki(o.baslangic, bugun) + 1}. gün</span>
                <span className="mt-2 block truncate text-xs" style={{ color: TEXT }}>
                  {o.sonGorusme ? <>Odak: {o.sonGorusme.oncelik}</> : "Henüz görüşme kaydı yok"}
                </span>
                {gecikti && (
                  <span className="mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: BUTTER_BG, color: BUTTER }}>
                    <AlertTriangle size={11} /> Haftalık görüşme zamanı geçti
                  </span>
                )}
              </Link>
            );
          })}
          {!kapasiteDolu && (
            <button type="button" onClick={() => setEkleAcik((a) => !a)}
              className="sfec-btn flex min-h-24 items-center justify-center gap-2 rounded-2xl p-4 text-sm font-bold"
              style={{ background: BG1_ALT, color: TEXT, border: `2px dashed ${BORDER_STRONG}` }}>
              <Plus size={16} /> Öğrenci ekle
            </button>
          )}
        </div>

        {ekleAcik && !kapasiteDolu && (
          <div className="mt-3 rounded-2xl p-3" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
            <label className="flex items-center gap-2 rounded-xl px-3 py-2" style={alanStili}>
              <Search size={14} color={TEXT_MUTED} />
              <input autoFocus value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Ad, sınıf ya da okul no (en az 2 harf)"
                className="w-full bg-transparent text-sm outline-none" style={{ color: TEXT }} />
            </label>
            <ul className="mt-2 flex flex-col gap-1.5">
              {sonuclar.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2" style={{ background: BG1 }}>
                  <span className="min-w-0 text-sm" style={{ color: TEXT }}>
                    <b>{a.ad}</b> <span style={{ color: TEXT_MUTED }}>· {a.sinifAdi}{a.okulNo ? ` · ${a.okulNo}` : ""}</span>
                  </span>
                  {a.baskaKocta
                    ? <span className="shrink-0 text-xs" style={{ color: TEXT_MUTED }}>Başka koçla çalışıyor</span>
                    : <button type="button" disabled={pending} onClick={() => ekle(a)}
                        className="sfec-btn shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold" style={{ background: MINT, color: MINT_ON }}>Ekle</button>}
                </li>
              ))}
              {arama.trim().length >= 2 && sonuclar.length === 0 && (
                <li className="px-1 text-xs" style={{ color: TEXT_MUTED }}>Eşleşen öğrenci yok.</li>
              )}
            </ul>
            <p className="mt-2 text-[11px]" style={{ color: TEXT_MUTED }}>
              Eklediğiniz gün koçluğun başlangıcı olur; öncesi/sonrası kartı bu tarihten önceki 14 günü referans alır. Görev bilinci yüksek, gönüllü öğrenci seçin.
            </p>
          </div>
        )}
      </section>

      {!secim && ogrenciler.length > 0 && (
        <p className="text-sm" style={{ color: TEXT_MUTED }}>Görüşme notu ve öncesi/sonrası için bir öğrenci seçin.</p>
      )}

      {secim && (
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="flex flex-col gap-5">
            <KoclukOncesiSonrasi veri={secim.oncesiSonrasi} baslik={`${secim.ogrenci.ad} · öncesi / sonrası`} />

            <details className="rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
              <summary className="flex cursor-pointer items-center justify-between text-sm font-bold" style={{ color: TEXT }}>
                30 dakikalık görüşme iskeleti <ChevronDown size={16} />
              </summary>
              <ol className="mt-3 flex flex-col gap-2">
                {ISKELET.map(([sure, adim, soru]) => (
                  <li key={adim} className="text-sm" style={{ color: TEXT }}>
                    <b>{adim}</b> <span style={{ color: TEXT_MUTED }}>({sure})</span>
                    <span className="block text-xs" style={{ color: TEXT_MUTED }}>{soru}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs" style={{ color: TEXT_MUTED }}>
                Öğrenci en az yarı yarıya konuşur. Her hafta tek öncelik. Kaygı, aile sorunu ya da güvenlik riski koçluğun alanı değildir: rehber öğretmene yönlendirin.
              </p>
            </details>
          </div>

          <div className="flex flex-col gap-5">
            <section className="rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
              <h2 className="text-base font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>
                {form.id ? "Görüşmeyi düzenle" : "Haftalık görüşme notu"}
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold" style={{ color: TEXT_MUTED }}>Tarih
                  <input type="date" max={bugun} value={form.tarih} onChange={(e) => alan("tarih", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} />
                </label>
                <label className="text-xs font-semibold" style={{ color: TEXT_MUTED }}>Plana uyum (%)
                  <span className="mt-1 flex gap-2">
                    <input inputMode="numeric" value={form.planaUyum} onChange={(e) => alan("planaUyum", e.target.value.replace(/\D/g, "").slice(0, 3))}
                      className="w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="0–100" />
                    {sistemUyumu !== null && (
                      <button type="button" onClick={() => alan("planaUyum", String(sistemUyumu))}
                        className="sfec-btn shrink-0 rounded-xl px-2 text-[11px] font-bold" style={{ background: MINT_BG, color: MINT }}
                        title="Son günlerin program verisinden hesaplanan oran">Sistem: %{sistemUyumu}</button>
                    )}
                  </span>
                </label>
                <label className="text-xs font-semibold sm:col-span-2" style={{ color: TEXT_MUTED }}>Bu haftanın kazanımı
                  <input value={form.kazanim} maxLength={500} onChange={(e) => alan("kazanim", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="Örn. yanlışlarını aynı gün kontrol etti, paragraf doğrusu arttı" />
                </label>
                <label className="text-xs font-semibold sm:col-span-2" style={{ color: TEXT_MUTED }}>Engel ve kökü
                  <input value={form.engel} maxLength={500} onChange={(e) => alan("engel", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="Örn. akşam telefon; dikkat hatası (D)" />
                </label>
                <label className="text-xs font-semibold sm:col-span-2" style={{ color: TEXT_MUTED }}>Gelecek haftanın tek önceliği * <span className="font-normal">(öğrenci görür)</span>
                  <input value={form.oncelik} maxLength={200} onChange={(e) => alan("oncelik", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="Örn. her gün 40 paragraf sorusu ve aynı gün kontrol" />
                </label>
                <label className="text-xs font-semibold sm:col-span-2" style={{ color: TEXT_MUTED }}>Eğer-o zaman planı <span className="font-normal">(öğrenci görür)</span>
                  <input value={form.egerPlani} maxLength={300} onChange={(e) => alan("egerPlani", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="Eğer okuldan yorgun gelirsem, o zaman sadece 20 soruyla başlarım." />
                </label>
                <label className="text-xs font-semibold" style={{ color: TEXT_MUTED }}>Güven (1–10)
                  <select value={form.guven} onChange={(e) => alan("guven", e.target.value)} className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili}>
                    <option value="">—</option>
                    {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm" style={{ color: TEXT }}>
                  <input type="checkbox" checked={form.yonlendirme} onChange={(e) => alan("yonlendirme", e.target.checked)} />
                  Rehber/veli yönlendirmesi gerekiyor
                </label>
                <label className="text-xs font-semibold sm:col-span-2" style={{ color: TEXT_MUTED }}>Koç notu <span className="font-normal">(yalnız siz)</span>
                  <textarea value={form.kocNotu} maxLength={2000} rows={3} onChange={(e) => alan("kocNotu", e.target.value)}
                    className="mt-1 w-full rounded-xl px-3 py-2 text-sm" style={alanStili} placeholder="Ne denedim, işe yaradı mı, bir dahakine ne deneyeceğim?" />
                </label>
              </div>
              {form.guven !== "" && Number(form.guven) < 7 && (
                <p className="mt-2 text-xs" style={{ color: BUTTER }}>Güven 7&apos;nin altında: önceliği küçültmeyi düşünün.</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={pending || form.oncelik.trim().length < 3} onClick={kaydet}
                  className="sfec-btn rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50" style={{ background: MINT, color: MINT_ON }}>
                  {pending ? "Kaydediliyor…" : form.id ? "Güncelle" : "Kaydet"}
                </button>
                {form.id && (
                  <button type="button" onClick={() => setForm(bosForm(bugun))}
                    className="sfec-btn rounded-xl px-4 py-2 text-sm font-bold" style={{ background: BG1_ALT, color: TEXT, border: `1px solid ${BORDER_STRONG}` }}>Vazgeç</button>
                )}
              </div>
            </section>

            <section className="rounded-3xl p-5" style={{ background: BG1, border: `1px solid ${BORDER}` }}>
              <h2 className="text-base font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>Görüşme geçmişi</h2>
              {secim.gorusmeler.length === 0 ? (
                <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>Henüz görüşme kaydı yok. İlk görüşmede başlangıç değerlerini birlikte okuyun ve tek bir anahtar alışkanlık seçin.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2">
                  {secim.gorusmeler.map((g) => (
                    <li key={g.id} className="rounded-2xl p-3" style={{ background: BG0, border: `1px solid ${BORDER}` }}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: TEXT_MUTED }}>
                          {tarihYaz(g.tarih)}
                          {g.planaUyum !== null && ` · uyum %${g.planaUyum}`}
                          {g.guven !== null && ` · güven ${g.guven}/10`}
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <button type="button" aria-label="Düzenle" onClick={() => duzenle(g)} className="sfec-btn rounded-lg p-1" style={{ color: TEXT_MUTED }}><Pencil size={14} /></button>
                          <button type="button" aria-label="Sil" disabled={pending}
                            onClick={() => { if (confirm("Bu görüşme kaydı silinsin mi?")) calistir(() => gorusmeSil(secim.ogrenci.koclukId, g.id), "Görüşme silindi."); }}
                            className="sfec-btn rounded-lg p-1" style={{ color: BLUSH }}><Trash2 size={14} /></button>
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-semibold" style={{ color: TEXT }}>Öncelik: {g.oncelik}</p>
                      {g.egerPlani && <p className="text-xs" style={{ color: TEXT }}>Plan: {g.egerPlani}</p>}
                      {g.kazanim && <p className="text-xs" style={{ color: TEXT_MUTED }}>Kazanım: {g.kazanim}</p>}
                      {g.engel && <p className="text-xs" style={{ color: TEXT_MUTED }}>Engel: {g.engel}</p>}
                      {g.kocNotu && <p className="mt-1 whitespace-pre-line text-xs italic" style={{ color: TEXT_MUTED }}>{g.kocNotu}</p>}
                      {g.yonlendirme && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: BLUSH_BG, color: BLUSH }}>
                          <AlertTriangle size={11} /> Yönlendirme gerekiyor
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <button type="button" disabled={pending}
              onClick={() => {
                if (confirm(`${secim.ogrenci.ad} ile koçluk sonlandırılsın mı? Görüşme kayıtları silinmez, öğrencinin Ana Sayfasındaki koçluk kartı kalkar.`)) {
                  calistir(() => koclukBitir(secim.ogrenci.koclukId), "Koçluk sonlandırıldı.", () => router.push("/dashboard/kocluk"));
                }
              }}
              className="sfec-btn inline-flex items-center gap-2 self-start rounded-xl px-4 py-2 text-sm font-bold"
              style={{ background: BG1_ALT, color: BLUSH, border: `1px solid ${BORDER_STRONG}` }}>
              <UserMinus size={16} /> Koçluğu sonlandır
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
