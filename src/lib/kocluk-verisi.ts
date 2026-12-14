import type { createAdminClient } from "@/lib/supabase/admin";
import { belletmenMi } from "@/lib/belletmen";
import { netHesapla } from "@/lib/types";
import { tarihEkle } from "@/lib/tarih";
import {
  KARSILASTIRMA_GUNU, oncesiSonrasiHesapla,
  type CalismaKaydi, type DenemeKaydi, type KoclukGorusmesi, type OgrenciyeGorunenGorusme, type OncesiSonrasi, type ProgramKaydi,
} from "@/lib/kocluk";

// Koçluğum veri katmanı (migration 0193). Tablolarda RLS politikası yok;
// bütün erişim servis anahtarıyla buradan geçer ve yetki burada denetlenir.

type Admin = ReturnType<typeof createAdminClient>;

function tek<T>(deger: T | T[] | null | undefined): T | null {
  if (deger == null) return null;
  return Array.isArray(deger) ? (deger[0] ?? null) : deger;
}

export interface KoclukErisimi { kocId: string; schoolId: string }

// Koç olabilen: Koçluğum'u açılmış (teachers.kocluk_acik, migration 0194)
// öğretmen hesabı. Kurum dışı belletmen ve pasif hesap olamaz.
export async function koclukErisimi(admin: Admin, userId: string): Promise<KoclukErisimi | null> {
  const [{ data: profil }, { data: ogretmen }] = await Promise.all([
    admin.from("profiles").select("role, aktif").eq("id", userId).maybeSingle(),
    admin.from("teachers").select("school_id, brans, kocluk_acik").eq("id", userId).maybeSingle(),
  ]);
  if (!profil || profil.role !== "ogretmen" || profil.aktif === false) return null;
  if (!ogretmen?.school_id || belletmenMi(ogretmen.brans) || ogretmen.kocluk_acik !== true) return null;
  return { kocId: userId, schoolId: ogretmen.school_id };
}

export interface KoclukOgrencisi {
  koclukId: string;
  studentId: string;
  ad: string;
  sinifAdi: string;
  baslangic: string;
  sonGorusme: { tarih: string; oncelik: string } | null;
}

export interface KoclukAdayi { id: string; ad: string; sinifAdi: string; okulNo: string; baskaKocta: boolean }

type OgrenciSatiri = {
  id: string; okul_no: string | null;
  classes: { seviye: string; sube: string } | { seviye: string; sube: string }[] | null;
  profiles: { ad: string | null } | { ad: string | null }[] | null;
};

const ogrenciAdi = (s: OgrenciSatiri | null) => tek(s?.profiles)?.ad?.trim() || "İsimsiz öğrenci";
const sinifAdi = (s: OgrenciSatiri | null) => {
  const sinif = tek(s?.classes);
  return sinif ? `${sinif.seviye}-${sinif.sube}` : "Sınıfsız";
};

export async function koclukOgrencileriGetir(admin: Admin, kocId: string): Promise<KoclukOgrencisi[]> {
  const { data } = await admin
    .from("kocluk_ogrencileri")
    .select("id, student_id, baslangic, students!inner(id, okul_no, classes(seviye, sube), profiles!students_id_fkey(ad))")
    .eq("koc_id", kocId).eq("aktif", true)
    .order("baslangic");
  type Satir = { id: string; student_id: string; baslangic: string; students: OgrenciSatiri | OgrenciSatiri[] | null };
  const satirlar = (data ?? []) as unknown as Satir[];
  if (satirlar.length === 0) return [];
  const { data: gorusmeler } = await admin
    .from("kocluk_gorusmeleri")
    .select("kocluk_id, tarih, oncelik")
    .in("kocluk_id", satirlar.map((s) => s.id))
    .order("tarih", { ascending: false })
    .order("created_at", { ascending: false });
  const sonGorusme = new Map<string, { tarih: string; oncelik: string }>();
  for (const g of (gorusmeler ?? []) as { kocluk_id: string; tarih: string; oncelik: string }[]) {
    if (!sonGorusme.has(g.kocluk_id)) sonGorusme.set(g.kocluk_id, { tarih: g.tarih, oncelik: g.oncelik });
  }
  return satirlar.map((s) => {
    const ogrenci = tek(s.students);
    return {
      koclukId: s.id, studentId: s.student_id, ad: ogrenciAdi(ogrenci), sinifAdi: sinifAdi(ogrenci),
      baslangic: s.baslangic, sonGorusme: sonGorusme.get(s.id) ?? null,
    };
  });
}

// Koçun kurumundaki öğrenciler; başka bir koçta aktif olan işaretlenir.
export async function koclukAdaylariGetir(admin: Admin, schoolId: string): Promise<KoclukAdayi[]> {
  const [{ data: ogrenciler }, { data: aktifler }] = await Promise.all([
    admin.from("students").select("id, okul_no, classes(seviye, sube), profiles!students_id_fkey(ad)").eq("school_id", schoolId).range(0, 1999),
    admin.from("kocluk_ogrencileri").select("student_id").eq("school_id", schoolId).eq("aktif", true),
  ]);
  const dolu = new Set(((aktifler ?? []) as { student_id: string }[]).map((a) => a.student_id));
  // 1-8. sınıflar aday değil: öncesi/sonrası lise veri girişine (soru,
  // konu, deneme) dayanıyor, ortaokulun çalışma kayıtları ayrı tabloda.
  const liseMi = (s: OgrenciSatiri) => {
    const seviye = Number(tek(s.classes)?.seviye);
    return !Number.isFinite(seviye) || seviye >= 9;
  };
  return ((ogrenciler ?? []) as unknown as OgrenciSatiri[])
    .filter(liseMi)
    .map((s) => ({ id: s.id, ad: ogrenciAdi(s), sinifAdi: sinifAdi(s), okulNo: (s.okul_no ?? "").trim(), baskaKocta: dolu.has(s.id) }))
    .sort((a, b) => a.sinifAdi.localeCompare(b.sinifAdi, "tr", { numeric: true }) || a.ad.localeCompare(b.ad, "tr"));
}

type GorusmeDbSatiri = {
  id: string; tarih: string; plana_uyum: number | null; kazanim: string | null; engel: string | null;
  oncelik: string; eger_plani: string | null; guven: number | null; yonlendirme: boolean; koc_notu: string | null;
};

function gorusmeyeCevir(g: GorusmeDbSatiri): KoclukGorusmesi {
  return {
    id: g.id, tarih: g.tarih, planaUyum: g.plana_uyum, kazanim: g.kazanim, engel: g.engel,
    oncelik: g.oncelik, egerPlani: g.eger_plani, guven: g.guven, yonlendirme: g.yonlendirme, kocNotu: g.koc_notu,
  };
}

export async function koclukGorusmeleriGetir(admin: Admin, koclukId: string): Promise<KoclukGorusmesi[]> {
  const { data } = await admin
    .from("kocluk_gorusmeleri")
    .select("id, tarih, plana_uyum, kazanim, engel, oncelik, eger_plani, guven, yonlendirme, koc_notu")
    .eq("kocluk_id", koclukId)
    .order("tarih", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);
  return ((data ?? []) as GorusmeDbSatiri[]).map(gorusmeyeCevir);
}

// Öncesi/sonrası için öğrencinin ham verisi: başlangıçtan 14 gün öncesinden
// bugüne çalışma ve program kayıtları, denemeler son 1 yıl.
export async function oncesiSonrasiGetir(admin: Admin, studentId: string, baslangic: string, bugun: string): Promise<OncesiSonrasi> {
  const ilk = tarihEkle(baslangic, -KARSILASTIRMA_GUNU);
  const denemeIlk = tarihEkle(baslangic, -365);
  const [{ data: sorular }, { data: konular }, { data: denemeler }, { data: programlar }] = await Promise.all([
    admin.from("soru_cozumleri").select("tarih, dogru, yanlis, bos, sure_dakika").eq("student_id", studentId).gte("tarih", ilk).lte("tarih", bugun).range(0, 4999),
    admin.from("konu_calismalar").select("tarih, sure_dakika").eq("student_id", studentId).gte("tarih", ilk).lte("tarih", bugun).range(0, 4999),
    admin.from("denemeler").select("tarih, tur, sure_dakika, deneme_ders_sonuclari(dogru, yanlis)").eq("student_id", studentId).gte("tarih", denemeIlk).lte("tarih", bugun).range(0, 999),
    admin.from("gorev_atamalari").select("ogrenci_tarih, durum").eq("student_id", studentId).eq("programa_eklendi_mi", true).gte("ogrenci_tarih", ilk).lte("ogrenci_tarih", bugun).range(0, 4999),
  ]);
  const calismalar: CalismaKaydi[] = [];
  for (const s of (sorular ?? []) as { tarih: string; dogru: number; yanlis: number; bos: number; sure_dakika: number | null }[]) {
    calismalar.push({ tarih: s.tarih, soru: s.dogru + s.yanlis + s.bos, dogru: s.dogru, sureDakika: s.sure_dakika ?? 0 });
  }
  for (const k of (konular ?? []) as { tarih: string; sure_dakika: number | null }[]) {
    calismalar.push({ tarih: k.tarih, soru: 0, dogru: 0, sureDakika: k.sure_dakika ?? 0 });
  }
  type DenemeSatiri = { tarih: string; tur: string; sure_dakika: number | null; deneme_ders_sonuclari: { dogru: number; yanlis: number }[] | null };
  const denemeKayitlari: DenemeKaydi[] = [];
  for (const d of (denemeler ?? []) as unknown as DenemeSatiri[]) {
    const sonuclar = d.deneme_ders_sonuclari ?? [];
    denemeKayitlari.push({ tarih: d.tarih, tur: d.tur, net: sonuclar.reduce((t, s) => t + netHesapla(s.dogru, s.yanlis), 0) });
    if (d.sure_dakika) calismalar.push({ tarih: d.tarih, soru: 0, dogru: 0, sureDakika: d.sure_dakika });
  }
  const programKayitlari: ProgramKaydi[] = ((programlar ?? []) as { ogrenci_tarih: string | null; durum: string }[])
    .filter((p) => !!p.ogrenci_tarih)
    .map((p) => ({ tarih: p.ogrenci_tarih as string, tamamlandi: p.durum === "tamamlandi" }));
  return oncesiSonrasiHesapla({ baslangic, bugun, calismalar, programlar: programKayitlari, denemeler: denemeKayitlari });
}

export interface OgrenciKoclugu {
  kocAdi: string;
  baslangic: string;
  sonGorusme: OgrenciyeGorunenGorusme | null;
  oncesiSonrasi: OncesiSonrasi;
}

// Öğrencinin kendi ekranı için: yalnız öğrenciye açık alanlar döner.
export async function ogrenciKoclugunuGetir(admin: Admin, studentId: string, bugun: string): Promise<OgrenciKoclugu | null> {
  const { data: kocluk } = await admin
    .from("kocluk_ogrencileri")
    .select("id, baslangic, profiles!kocluk_ogrencileri_koc_id_fkey(ad)")
    .eq("student_id", studentId).eq("aktif", true)
    .maybeSingle();
  if (!kocluk) return null;
  const k = kocluk as unknown as { id: string; baslangic: string; profiles: { ad: string | null } | { ad: string | null }[] | null };
  const [{ data: gorusme }, oncesiSonrasi] = await Promise.all([
    admin.from("kocluk_gorusmeleri").select("tarih, oncelik, eger_plani").eq("kocluk_id", k.id)
      .order("tarih", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    oncesiSonrasiGetir(admin, studentId, k.baslangic, bugun),
  ]);
  const g = gorusme as { tarih: string; oncelik: string; eger_plani: string | null } | null;
  return {
    kocAdi: tek(k.profiles)?.ad?.trim() || "Koçun",
    baslangic: k.baslangic,
    sonGorusme: g ? { tarih: g.tarih, oncelik: g.oncelik, egerPlani: g.eger_plani } : null,
    oncesiSonrasi,
  };
}

// Koçun bu koçluk kaydının sahibi olduğunu doğrular.
export async function koclukKaydiGetir(admin: Admin, kocId: string, koclukId: string): Promise<{ id: string; studentId: string; baslangic: string; aktif: boolean } | null> {
  const { data } = await admin
    .from("kocluk_ogrencileri")
    .select("id, student_id, baslangic, aktif, koc_id")
    .eq("id", koclukId)
    .maybeSingle();
  if (!data || data.koc_id !== kocId) return null;
  return { id: data.id, studentId: data.student_id, baslangic: data.baslangic, aktif: data.aktif };
}
