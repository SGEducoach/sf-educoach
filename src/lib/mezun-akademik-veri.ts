import "server-only";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { MezunErisimi } from "./mezun-veri";
import type { Calisma, Deneme, Gecmis, Gorev, Soru, Yazili } from "./mezun-akademik";

type Admin = ReturnType<typeof createAdminClient>;
type Sayfa = PromiseLike<{ data: unknown; error: unknown }>;
async function tumu<T>(oku: (ilk: number, son: number) => Sayfa): Promise<T[]> {
  const liste: T[] = [];
  for (let ilk = 0; ; ilk += 500) {
    const { data, error } = await oku(ilk, ilk + 499);
    if (error || !Array.isArray(data)) throw new Error("Arşiv okunamadı.");
    liste.push(...data);
    if (data.length < 500) return liste;
  }
}
type Y = { yazili_sinav_id: string; toplam_puan: number; yazili_sinavlar: Omit<Yazili,"puan"> };
type G = { ogrenci_tarih: string | null; created_at: string; durum: Gorev["durum"]; gorevler: Omit<Gorev,"durum"> };
type H = Omit<Gecmis["hakimiyet"][number],"tarih"> & { guncellenme_tarihi: string };
type V = { created_at: string; duzey: Gecmis["verim"][number]["duzey"] };
const trGun = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Istanbul"});
const gizli = { error: "Mezun kaydı bulunamadı veya erişim yetkiniz yok." } as const;

export async function akademikArsiv(admin: Admin, erisim: MezunErisimi, id: string): Promise<{ error: string } | { error: null; veri: Gecmis }> {
  if (typeof id !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return gizli;
  const { schoolId } = erisim;
  const { data: m, error } = await admin.from("mezunlar").select("student_id, liste_ogrenci_id, ornek_akademik_gecmis")
    .eq("school_id", schoolId).eq("id", id).maybeSingle();
  if (error || !m) return gizli;
  if (m.ornek_akademik_gecmis && !m.student_id && !m.liste_ogrenci_id) {
    await goruntulemeKaydet(admin, erisim, id);
    return { error: null, veri: m.ornek_akademik_gecmis as Gecmis };
  }
  const sid: string | null = m.student_id;
  if (!sid && !m.liste_ogrenci_id) return { error: "Bu mezun bir öğrenci kaydına bağlı değil. Yalnızca ad veya okul numarasıyla geçmiş eşleştirilemez." };
  let hedef: Gecmis["hedef"] = null;
  const liste = admin.from("okul_ogrenci_listesi").select("id,student_id").eq("school_id", schoolId);
  const { data: satirlar, error: listeHatasi } = await (sid ? liste.eq("student_id", sid) : liste.eq("id", m.liste_ogrenci_id).is("student_id", null));
  if (listeHatasi || !satirlar || (!sid && !satirlar.length)) return gizli;
  if (sid) {
    const [{ data: ogrenci }, { data: profil }] = await Promise.all([
      admin.from("students").select("hedef_bolum,ayt_alan,hedef_net_tyt,hedef_net_ayt").eq("school_id",schoolId).eq("id",sid).maybeSingle(),
      admin.from("profiles").select("role").eq("id",sid).maybeSingle(),
    ]);
    if (!ogrenci || !profil) return gizli;
    if (profil.role !== "mezun") return { error: "Öğrenci hesabı henüz arşivlenmedi. Akademik geçmiş, moderatör mezuniyeti onayladığında açılır." };
    hedef = ogrenci;
  }
  const listeIdleri = satirlar.map(x => x.id);
  const yazili = () => admin.from("yazili_ogrenci_sonuclari")
    .select("yazili_sinav_id,toplam_puan,yazili_sinavlar!inner(ad,tarih,ders,classes!inner(school_id))")
    .eq("yazili_sinavlar.classes.school_id",schoolId).not("toplam_puan","is",null).order("id");
  const [dogrudan, listeden, denemeler, sorular, konular, atamalar, beyanlar, haftalar] = await Promise.all([
    sid ? tumu<Y>((a,b) => yazili().eq("ogrenci_id",sid).range(a,b)) : [],
    listeIdleri.length ? tumu<Y>((a,b) => yazili().in("liste_ogrenci_id",listeIdleri).is("ogrenci_id",null).range(a,b)) : [],
    sid ? tumu<Deneme>((a,b) => admin.from("denemeler")
      .select("tarih,tur,yayinevi,sure_dakika,deneme_ders_sonuclari(ders,dogru,yanlis),deneme_kazanim_sonuclari(ders,kazanim_metni,soru,dogru,yanlis)")
      .eq("student_id",sid).order("id").range(a,b)) : [],
    sid ? tumu<Soru>((a,b) => admin.from("soru_cozumleri").select("tarih,ders,konu,dogru,yanlis,bos,sure_dakika").eq("student_id",sid).order("id").range(a,b)) : [],
    sid ? tumu<Calisma>((a,b) => admin.from("konu_calismalar").select("tarih,ders,konu,sure_dakika").eq("student_id",sid).order("id").range(a,b)) : [],
    sid ? tumu<G>((a,b) => admin.from("gorev_atamalari").select("ogrenci_tarih,created_at,durum,gorevler!inner(tarih,ders,konu,tur,hedef_soru_sayisi,hedef_dakika)").eq("student_id",sid).order("id").range(a,b)) : [],
    sid ? tumu<H>((a,b) => admin.from("ogrenci_konu_hakimiyeti").select("ders,konu,hakimiyet_seviyesi,guncellenme_tarihi").eq("student_id",sid).order("id").range(a,b)) : [],
    sid ? tumu<V>((a,b) => admin.from("haftalik_verimlilikler").select("created_at,duzey").eq("student_id",sid).order("id").range(a,b)) : [],
  ]);
  const yazililar = [...new Map([...listeden,...dogrudan].map(y => [y.yazili_sinav_id,y])).values()]
    .map(({yazili_sinavlar: s, toplam_puan}) => ({ tarih: s.tarih, ders: s.ders, ad: s.ad, puan: Number(toplam_puan) }));
  const gorevler = atamalar.map(g => ({ ...g.gorevler, durum: g.durum, tarih: g.ogrenci_tarih ?? g.gorevler.tarih ?? trGun.format(new Date(g.created_at)) }));
  const hakimiyet = beyanlar.map(({guncellenme_tarihi,...h}) => ({ ...h,tarih: trGun.format(new Date(guncellenme_tarihi)) }));
  const verim = haftalar.map(v => ({ tarih: trGun.format(new Date(v.created_at)), duzey: v.duzey }));
  await goruntulemeKaydet(admin, erisim, id);
  return { error: null, veri: { hedef, denemeler, yazililar, sorular, konular, gorevler, hakimiyet, verim } };
}

async function goruntulemeKaydet(admin: Admin, erisim: MezunErisimi, id: string) {
  const { userId, schoolId } = erisim;
  const { error: logHatasi } = await admin.from("admin_audit_log").insert({
    actor_id: userId, eylem: "mezun_akademik_gecmis", detay: { school_id: schoolId, mezun_id: id },
  });
  if (logHatasi) throw new Error("Görüntüleme kaydedilemedi.");
}
