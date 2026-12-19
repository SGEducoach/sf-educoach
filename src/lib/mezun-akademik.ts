import { netHesapla, type HedefeYakinlik, type VerimlilikDuzeyi, type GorevDurumu, type GorevTuru } from "./types";

type Tarihli = { tarih: string };
type Ders = { ders: string };
type Sonuc = Ders & { dogru: number; yanlis: number };
export type Deneme = Tarihli & {
  tur: string; yayinevi: string | null; sure_dakika: number | null;
  deneme_ders_sonuclari: Sonuc[];
  deneme_kazanim_sonuclari: (Sonuc & { kazanim_metni: string; soru: number })[];
};
export type Yazili = Tarihli & Ders & { ad: string; puan: number };
export type Calisma = Tarihli & Ders & { konu: string | null; sure_dakika: number | null };
export type Soru = Calisma & Sonuc & { bos: number | null };
export type Gorev = Tarihli & { durum: GorevDurumu; ders: string | null; konu: string | null; tur: GorevTuru; hedef_soru_sayisi: number | null; hedef_dakika: number | null };
export type Gecmis = {
  denemeler: Deneme[]; yazililar: Yazili[]; sorular: Soru[]; konular: Calisma[]; gorevler: Gorev[];
  hakimiyet: (Tarihli & Ders & { konu: string; hakimiyet_seviyesi: HedefeYakinlik })[];
  verim: (Tarihli & { duzey: VerimlilikDuzeyi })[];
  hedef: { hedef_bolum: string | null; ayt_alan: string | null; hedef_net_tyt: number | null; hedef_net_ayt: number | null } | null;
};

export function okulYili(tarih: string) {
  const yil = Number(tarih.slice(0,4)) - (Number(tarih.slice(5,7)) < 9 ? 1 : 0);
  return yil + "–" + (yil + 1);
}
export function gruplandir<T>(liste: T[], anahtar: (x: T) => string) {
  const sonuc = new Map<string, T[]>();
  for (const x of liste) {
    const k = anahtar(x);
    if (!sonuc.has(k)) sonuc.set(k, []);
    sonuc.get(k)!.push(x);
  }
  return [...sonuc.entries()];
}
export function topla<T>(liste: T[], al: (x: T) => number) {
  return liste.reduce((a, x) => a + al(x), 0);
}
export function sinavGrubu(d: Deneme) {
  return d.tur === "BRANS" ? "Branş · " + [...new Set(d.deneme_ders_sonuclari.map(s => s.ders))].sort().join(" + ") : d.tur;
}
export function net(d: Deneme, ders = "") {
  const satir = d.deneme_ders_sonuclari.filter(s => !ders || s.ders === ders);
  if (!satir.length) return null;
  return netHesapla(topla(satir, s => s.dogru), topla(satir, s => s.yanlis), d.tur === "LGS" ? "ortaokul" : "lise");
}
export function soruOzeti(sorular: Soru[]) {
  const dogru = topla(sorular, x => x.dogru), yanlis = topla(sorular, x => x.yanlis);
  const bos = topla(sorular, x => x.bos ?? 0);
  return { dogru, yanlis, bos, sayi: dogru + yanlis + bos, oran: dogru + yanlis ? 100 * dogru / (dogru + yanlis) : null };
}
export function donemSec(v: Gecmis, yil: string) {
  const sec = <T extends Tarihli>(a: T[]) => a.filter(x => !yil || okulYili(x.tarih) === yil)
    .sort((a,b) => a.tarih.localeCompare(b.tarih));
  return { denemeler: sec(v.denemeler), yazililar: sec(v.yazililar), sorular: sec(v.sorular),
    konular: sec(v.konular), gorevler: sec(v.gorevler), hakimiyet: sec(v.hakimiyet), verim: sec(v.verim) };
}
