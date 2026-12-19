import type { kurumDizini, YonetimOkulu } from "@/app/yonetici/actions";
import type { UserRole } from "@/lib/types";

export const SURE = 5 * 60_000;
export type Liste = Awaited<ReturnType<typeof kurumDizini>>;
export type Gorunum = {
  schoolId: string | null; rol: UserRole | "hepsi" | null; sinifId: string;
  sorgu: string; sayfaBoyutu: number; sayfa: number; brans: string;
};

// Tek sekme, tek oturum ve tek kurum. Büyük listelerde yalnız son sayfa.
export function yeniBellek(oturum: string) {
  return {
    oturum, okullar: [] as YonetimOkulu[], okulZamani: 0,
    gorunum: null as Gorunum | null,
    liste: null as { kurum: string; parametre: string; veri: Liste; zaman: number } | null,
    donus: null as { id: string; y: number } | null,
    surum: 0,
  };
}
type Bellek = ReturnType<typeof yeniBellek>;
let etkin: Bellek | null = null;
const dinleyenler = new Set<() => void>();

export function bellekOku(oturum: string) {
  return etkin?.oturum === oturum ? etkin : yeniBellek(oturum);
}

export function listeTemizle(b: Bellek) {
  b.surum++;
  b.liste = null;
  b.gorunum = null;
  b.donus = null;
}

export function oturumTemizle() {
  if (!etkin) return;
  listeTemizle(etkin);
  etkin.okullar = [];
  etkin.okulZamani = 0;
  etkin = null;
  dinleyenler.forEach(fn => fn());
}

export function bellekBagla(b: Bellek, degisti: () => void) {
  if (etkin && etkin !== b) oturumTemizle();
  etkin = b;
  dinleyenler.add(degisti);
  return () => { dinleyenler.delete(degisti); };
}

export function listeDegisti() {
  if (!etkin) return;
  etkin.surum++;
  if (etkin.liste) etkin.liste.zaman = 0;
  etkin.okulZamani = 0;
  dinleyenler.forEach(fn => fn());
}

export function guncelMi(b: Bellek, kurum: string, parametre: string, simdi: number) {
  const l = b.liste;
  return !!l && l.kurum === kurum && l.parametre === parametre && simdi - l.zaman < SURE && l.zaman > 0;
}
