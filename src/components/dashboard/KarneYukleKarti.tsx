"use client";

// "Kendi Denemeni Yükle" — dershane karnesinden tek deneme (02.12.2026).
// Önce karne okunup gösterilir; aynı tarih + tür için deneme varsa uyarı
// çıkar ve yalnız "İptal" seçilebilir. Kayıt "Kaydet" ile yapılır.
import { useRef, useState, useTransition } from "react";
import { FileUp, TriangleAlert } from "lucide-react";
import { BG0, BG1, BLUSH, BORDER, BORDER_STRONG, MINT, MINT_ON, TEXT, TEXT_MUTED } from "@/lib/theme";
import { karneYukle, type KarneOnizleme } from "@/app/dashboard/karne-yukle-actions";

export function KarneYukleKarti({ ogrenciId, baslik = "Kendi Denemeni Yükle", onKaydedildi }: {
  /** Yetkili kullanıcı öğrenci adına yüklüyorsa; öğrenci kendisi için boş bırakır. */
  ogrenciId?: string;
  baslik?: string;
  onKaydedildi?: (mesaj: string) => void;
}) {
  const dosyaRef = useRef<HTMLInputElement>(null);
  const [dosya, setDosya] = useState<File | null>(null);
  const [onizleme, setOnizleme] = useState<KarneOnizleme | null>(null);
  const [ayniDeneme, setAyniDeneme] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [basari, setBasari] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function sifirla() {
    setDosya(null); setOnizleme(null); setAyniDeneme(null); setHata(null);
    if (dosyaRef.current) dosyaRef.current.value = "";
  }
  function gonder(kaydet: boolean) {
    if (!dosya) return setHata("Karne dosyasını (PDF) seçin.");
    setHata(null); setBasari(null);
    const fd = new FormData();
    fd.set("dosya", dosya);
    if (ogrenciId) fd.set("ogrenciId", ogrenciId);
    if (kaydet) fd.set("kaydet", "1");
    start(async () => {
      const r = await karneYukle(fd);
      if (r.durum === "hata") { setHata(r.mesaj); return; }
      if (r.durum === "ayni-deneme") { setOnizleme(r.onizleme); setAyniDeneme(r.mesaj); return; }
      if (r.durum === "onizleme") { setOnizleme(r.onizleme); setAyniDeneme(null); return; }
      sifirla();
      setBasari(r.mesaj);
      onKaydedildi?.(r.mesaj);
    });
  }

  return (
    <div className="rounded-3xl p-5" style={{ background: BG1, border: `2px solid ${BORDER}` }}>
      <h2 className="text-[15px] font-bold" style={{ color: TEXT, fontFamily: "var(--font-baloo)" }}>{baslik}</h2>
      <p className="mt-1 text-xs leading-relaxed" style={{ color: TEXT_MUTED }}>
        Dershane deneme karnesini (PDF) yükle; ders sonuçları karneden okunur ve deneme grafiğine eklenir. Şimdilik TYT ve Branş denemesi karneleri okunabiliyor. Aynı tarihte aynı türde deneme zaten kayıtlıysa yükleme kabul edilmez.
      </p>

      {!onizleme && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input ref={dosyaRef} type="file" accept="application/pdf,.pdf" aria-label="Karne PDF dosyası"
            onChange={(e) => { setDosya(e.target.files?.[0] ?? null); setHata(null); setBasari(null); }}
            className="max-w-full text-xs" style={{ color: TEXT }} />
          <button type="button" disabled={pending || !dosya} onClick={() => gonder(false)}
            className="sfec-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50" style={{ background: MINT, color: MINT_ON }}>
            <FileUp size={14} aria-hidden="true" /> {pending ? "Karne okunuyor..." : "Karneyi oku"}
          </button>
        </div>
      )}

      {onizleme && (
        <div className="mt-3 rounded-xl p-3" style={{ background: BG0, border: `2px solid ${ayniDeneme ? BLUSH : BORDER_STRONG}` }}>
          <p className="text-xs" style={{ color: TEXT }}>
            <strong>{onizleme.ogrenciAdi}</strong> · {onizleme.tur === "BRANS" ? "Branş" : "TYT"} · {onizleme.tarih.split("-").reverse().join(".")}
          </p>
          <p className="mt-0.5 text-[11px]" style={{ color: TEXT_MUTED }}>{onizleme.sinavAdi}</p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[11px]" style={{ color: TEXT }}>
              <thead><tr style={{ color: TEXT_MUTED }}><th className="text-left font-semibold">Ders</th><th>Soru</th><th>D</th><th>Y</th><th>Net</th></tr></thead>
              <tbody>
                {onizleme.dersler.map((d) => (
                  <tr key={d.ders}><td>{d.ders}</td><td className="text-center">{d.soru}</td><td className="text-center">{d.dogru}</td><td className="text-center">{d.yanlis}</td><td className="text-center">{d.net.toLocaleString("tr-TR")}</td></tr>
                ))}
                <tr className="font-bold"><td>Toplam</td><td /><td /><td /><td className="text-center">{onizleme.toplamNet.toLocaleString("tr-TR")}</td></tr>
              </tbody>
            </table>
          </div>
          {ayniDeneme ? (
            <div role="alert" className="mt-3 flex items-start gap-2 text-xs font-semibold" style={{ color: BLUSH }}>
              <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> <span>{ayniDeneme}</span>
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {!ayniDeneme && (
              <button type="button" disabled={pending} onClick={() => gonder(true)}
                className="sfec-btn rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50" style={{ background: MINT, color: MINT_ON }}>
                {pending ? "Kaydediliyor..." : "Kaydet"}
              </button>
            )}
            <button type="button" disabled={pending} onClick={sifirla}
              className="sfec-btn rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50" style={{ color: ayniDeneme ? BLUSH : TEXT, border: `2px solid ${ayniDeneme ? BLUSH : BORDER_STRONG}` }}>
              {ayniDeneme ? "Yüklemeyi iptal et" : "İptal"}
            </button>
          </div>
        </div>
      )}

      {hata && <p role="alert" className="mt-2 text-xs font-semibold" style={{ color: BLUSH }}>{hata}</p>}
      {basari && <p role="status" className="mt-2 text-xs font-semibold" style={{ color: MINT }}>{basari}</p>}
    </div>
  );
}
