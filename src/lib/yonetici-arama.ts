import type { UserRole } from "./types";

export const YEREL_SINIR = 2500;

export type Ozet = {
  id: string;
  ad: string;
  kullaniciKodu: string;
  email: string | null;
  role: UserRole;
  aktif: boolean;
  okulNo: string | null;
  brans: string | null;
  siniflar: string[];
};

export type Filtre = {
  sorgu: string;
  rol: UserRole | "hepsi";
  siniflar: string[] | null;
  brans: string;
  sayfa: number;
  boyut: number;
};

function sade(metin: string) {
  return metin.trim().toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/\s+/g, " ");
}

export function dizinle(liste: Ozet[]) {
  return liste.map(k => ({
    k, metin: sade([k.ad, k.email, k.kullaniciKodu, k.okulNo].join("\u0000")),
  }));
}

export function sayfala(dizin: ReturnType<typeof dizinle>, f: Filtre) {
  const q = sade(f.sorgu);
  const siniflar = f.siniflar && new Set(f.siniflar);
  const eslesen = dizin.filter(({ k, metin }) =>
    (f.rol === "hepsi" || k.role === f.rol) &&
    (f.rol !== "ogretmen" || !f.brans || k.brans === f.brans) &&
    (!siniflar || k.siniflar.some(id => siniflar.has(id))) &&
    metin.includes(q)
  );
  const boyut = [20, 50, 100].includes(f.boyut) ? f.boyut : 20;
  const toplam = eslesen.length;
  const sayfaSayisi = Math.max(1, Math.ceil(toplam / boyut));
  const aktifSayfa = Math.min(Math.max(1, Math.floor(f.sayfa) || 1), sayfaSayisi);
  const ilkSira = (aktifSayfa - 1) * boyut;
  return { toplam, sayfaSayisi, aktifSayfa, ilkSira,
    sayfadakiler: eslesen.slice(ilkSira, ilkSira + boyut).map(({ k }) => k) };
}
