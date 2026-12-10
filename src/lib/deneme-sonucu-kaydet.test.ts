import { describe, expect, test } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ogretmenDenemeSonucuKaydet, yayineviAyniMi } from "./deneme-sonucu-kaydet";

describe("yayineviAyniMi", () => {
  test.each([
    ["LİMİT(DUBLÖR)", "LİMİT(DUBLÖR)"], ["LİMİT(DUBLÖR)", "Limit Dublör"], ["LİMİT(DUBLÖR)", "Dublör"],
    ["orbital", "ORBİTAL"], ["LİMİT(ORBİTAL)", "orbital"],
  ])("%s = %s", (a, b) => expect(yayineviAyniMi(a, b)).toBe(true));
  test.each([
    ["LİMİT(DUBLÖR)", "LİMİT(ORBİTAL)"], ["LİMİT(DUBLÖR)", "Orbital"], ["3D", "3D Yayınları Karekök"],
  ])("%s ≠ %s", (a, b) => expect(yayineviAyniMi(a, b)).toBe(false));
});

// Yalnızca bu modülün kullandığı sorgu zincirlerini taklit eden bellek içi
// sahte istemci — gerçek veritabanına hiç gidilmiyor.
type Satir = Record<string, unknown>;
function sahteIstemci(tablolar: Record<string, Satir[]>) {
  let sayac = 0;
  function sorgu(tablo: string) {
    const kosullar: ((s: Satir) => boolean)[] = [];
    let islem: { tur: "select" | "update" | "delete" | "insert"; veri?: Satir } = { tur: "select" };
    const eslesen = () => tablolar[tablo].filter((s) => kosullar.every((k) => k(s)));
    const calistir = () => {
      if (islem.tur === "update") eslesen().forEach((s) => Object.assign(s, islem.veri));
      if (islem.tur === "delete") tablolar[tablo] = tablolar[tablo].filter((s) => !kosullar.every((k) => k(s)));
      return { data: eslesen(), error: null };
    };
    const zincir = {
      select: () => zincir,
      eq: (alan: string, deger: unknown) => { kosullar.push((s) => s[alan] === deger); return zincir; },
      in: (alan: string, degerler: unknown[]) => { kosullar.push((s) => degerler.includes(s[alan])); return zincir; },
      order: () => zincir,
      limit: () => zincir,
      maybeSingle: async () => ({ data: [...eslesen()].reverse()[0] ?? null, error: null }),
      single: async () => ({ data: islem.veri, error: null }),
      update: (veri: Satir) => { islem = { tur: "update", veri }; return zincir; },
      delete: () => { islem = { tur: "delete" }; return zincir; },
      insert: (veri: Satir) => {
        const satir = { id: `yeni-${++sayac}`, ...veri };
        tablolar[tablo].push(satir);
        islem = { tur: "insert", veri: satir };
        return zincir;
      },
      upsert: async (satirlar: Satir[]) => {
        for (const y of satirlar) {
          const eski = tablolar[tablo].find((s) => s.deneme_id === y.deneme_id && s.ders === y.ders);
          if (eski) Object.assign(eski, y); else tablolar[tablo].push({ ...y });
        }
        return { error: null };
      },
      then: (coz: (v: unknown) => unknown) => Promise.resolve(calistir()).then(coz),
    };
    return zincir;
  }
  return { from: sorgu } as unknown as SupabaseClient;
}

const GIRDI = {
  studentId: "ogr-1", tarih: "2026-09-20", tur: "TYT" as const, yayinevi: "Dublör",
  dersSonuclari: [{ ders: "Türkçe", dogru: 36, yanlis: 3 }, { ders: "Matematik", dogru: 38, yanlis: 0 }],
};

describe("ogretmenDenemeSonucuKaydet — öğrenci kaydıyla çakışma", () => {
  test("PDF eşleştirmesinde yeni kayıt yetkili aktörle sınırlı veritabanı yolundan açılır", async () => {
    const tablolar: Record<string, Satir[]> = { denemeler: [], deneme_ders_sonuclari: [] };
    const istemci = sahteIstemci(tablolar);
    const cagrilar: { ad: string; arg: Record<string, unknown> }[] = [];
    (istemci as unknown as { rpc: (ad: string, arg: Record<string, unknown>) => Promise<{ data: string; error: null }> }).rpc = async (ad, arg) => {
      cagrilar.push({ ad, arg });
      tablolar.denemeler.push({ id: "pdf-deneme", student_id: arg.p_student_id, kaynak: "ogretmen" });
      return { data: "pdf-deneme", error: null };
    };

    const sonuc = await ogretmenDenemeSonucuKaydet(istemci, { ...GIRDI, pdfAktoruId: "moderator-1" });

    expect(sonuc).toEqual({ error: null, denemeId: "pdf-deneme" });
    expect(cagrilar).toEqual([{ ad: "pdf_deneme_eski_tarih_olustur", arg: {
      p_actor_id: "moderator-1", p_student_id: "ogr-1", p_tarih: GIRDI.tarih,
      p_tur: "TYT", p_yayinevi: "Dublör",
    } }]);
    expect(tablolar.denemeler).toHaveLength(1);
  });

  test("öğrenci aynı denemeyi girdiyse ikinci kayıt açılmaz, onun kaydı okul kaydına döner", async () => {
    const tablolar: Record<string, Satir[]> = {
      denemeler: [{ id: "d-ogr", student_id: "ogr-1", tarih: "2026-09-20", tur: "TYT", kaynak: "ogrenci", yayinevi: "bilmiyorum" }],
      deneme_ders_sonuclari: [
        { deneme_id: "d-ogr", ders: "Türkçe", dogru: 30, yanlis: 5 },
        { deneme_id: "d-ogr", ders: "Fizik", dogru: 2, yanlis: 1 },
      ],
    };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), GIRDI);

    expect(sonuc).toEqual({ error: null, denemeId: "d-ogr" });
    expect(tablolar.denemeler).toHaveLength(1);
    expect(tablolar.denemeler[0]).toMatchObject({ kaynak: "ogretmen", yayinevi: "Dublör" });
    // Okulun değerleri geçerli; okul sonucunda olmayan "Fizik" satırı kalmadı.
    expect(tablolar.deneme_ders_sonuclari.map((d) => [d.ders, d.dogru, d.yanlis]).sort()).toEqual([
      ["Matematik", 38, 0], ["Türkçe", 36, 3],
    ]);
  });

  test("okul kaydı zaten varsa o güncellenir, öğrencinin başka tarihli kaydına dokunulmaz", async () => {
    const tablolar: Record<string, Satir[]> = {
      denemeler: [
        { id: "d-okul", student_id: "ogr-1", tarih: "2026-09-20", tur: "TYT", kaynak: "ogretmen", yayinevi: "Dublör" },
        { id: "d-baska", student_id: "ogr-1", tarih: "2026-09-13", tur: "TYT", kaynak: "ogrenci", yayinevi: "X" },
      ],
      deneme_ders_sonuclari: [],
    };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), GIRDI);

    expect(sonuc.denemeId).toBe("d-okul");
    expect(tablolar.denemeler).toHaveLength(2);
    expect(tablolar.denemeler[1]).toMatchObject({ id: "d-baska", kaynak: "ogrenci" });
  });

  test("yayınevi farklı yazılsa da aynı okul kaydı güncellenir, ikinci kayıt açılmaz", async () => {
    const tablolar: Record<string, Satir[]> = {
      denemeler: [{ id: "d-okul", student_id: "ogr-1", tarih: "2026-09-20", tur: "TYT", kaynak: "ogretmen", yayinevi: "LİMİT(DUBLÖR)" }],
      deneme_ders_sonuclari: [{ deneme_id: "d-okul", ders: "Türkçe", dogru: 30, yanlis: 5 }],
    };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), { ...GIRDI, yayinevi: "Limit Dublör" });

    expect(sonuc.denemeId).toBe("d-okul");
    expect(tablolar.denemeler).toHaveLength(1);
    expect(tablolar.deneme_ders_sonuclari.find((d) => d.ders === "Türkçe")).toMatchObject({ dogru: 36, yanlis: 3 });
  });

  test("aynı gün iki deneme varken belirsiz ad ('Limit') hiçbirini ezmez", async () => {
    const tablolar: Record<string, Satir[]> = {
      denemeler: [
        { id: "d-dublor", student_id: "ogr-1", tarih: "2026-09-20", tur: "TYT", kaynak: "ogretmen", yayinevi: "LİMİT(DUBLÖR)" },
        { id: "d-orbital", student_id: "ogr-1", tarih: "2026-09-20", tur: "TYT", kaynak: "ogretmen", yayinevi: "LİMİT(ORBİTAL)" },
      ],
      deneme_ders_sonuclari: [],
    };
    const belirsiz = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), { ...GIRDI, yayinevi: "Limit" });
    expect(["d-dublor", "d-orbital"]).not.toContain(belirsiz.denemeId);
    const net = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), { ...GIRDI, yayinevi: "Dublör" });
    expect(net.denemeId).toBe("d-dublor");
  });

  test("hiç kayıt yoksa yeni okul kaydı açılır", async () => {
    const tablolar: Record<string, Satir[]> = { denemeler: [], deneme_ders_sonuclari: [] };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), GIRDI);

    expect(sonuc.error).toBeNull();
    expect(tablolar.denemeler).toHaveLength(1);
    expect(tablolar.denemeler[0]).toMatchObject({ student_id: "ogr-1", kaynak: "ogretmen", yayinevi: "Dublör" });
    expect(tablolar.deneme_ders_sonuclari).toHaveLength(2);
  });
});

describe("ogretmenDenemeSonucuKaydet — AYT öğrencinin alanına göre", () => {
  const KARMA = [
    { ders: "Matematik", dogru: 20, yanlis: 4 }, { ders: "Fizik", dogru: 5, yanlis: 2 },
    { ders: "Kimya", dogru: 6, yanlis: 1 }, { ders: "Biyoloji", dogru: 7, yanlis: 0 },
    { ders: "Edebiyat", dogru: 10, yanlis: 2 }, { ders: "Tarih-1", dogru: 4, yanlis: 1 }, { ders: "Tarih-2", dogru: 5, yanlis: 0 },
    { ders: "Coğrafya-1", dogru: 2, yanlis: 0 }, { ders: "Coğrafya-2", dogru: 3, yanlis: 1 },
    { ders: "Felsefe Grubu", dogru: 6, yanlis: 1 }, { ders: "Din Kültürü", dogru: 3, yanlis: 0 },
  ];
  async function kaydet(alan: string | null, dersSonuclari = KARMA) {
    const tablolar: Record<string, Satir[]> = {
      students: [{ id: "ogr-1", ayt_alan: alan }],
      denemeler: [{ id: "d-okul", student_id: "ogr-1", tarih: "2026-11-06", tur: "AYT", kaynak: "ogretmen", yayinevi: "BİLGİ SARMALI" }],
      deneme_ders_sonuclari: [],
    };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), {
      studentId: "ogr-1", tarih: "2026-11-06", tur: "AYT", yayinevi: "BİLGİ SARMALI", dersSonuclari,
    });
    return { sonuc, dersler: tablolar.deneme_ders_sonuclari.map((d) => d.ders).sort() };
  }

  test("Sayısal öğrencide sözel dersler atlanır", async () => {
    const { sonuc, dersler } = await kaydet("SAY");
    expect(sonuc).toEqual({ error: null, denemeId: "d-okul" });
    expect(dersler).toEqual(["Biyoloji", "Fizik", "Kimya", "Matematik"]);
  });

  test("Sözel öğrencide sayısal atlanır, Tarih-1/Tarih-2 ayrı kalır", async () => {
    const { sonuc, dersler } = await kaydet("SOZ");
    expect(sonuc.error).toBeNull();
    expect(dersler).toEqual(["Coğrafya-1", "Coğrafya-2", "Din Kültürü", "Edebiyat", "Felsefe Grubu", "Tarih-1", "Tarih-2"]);
  });

  test("EA öğrencide Tarih-1/Coğrafya-1 Tarih/Coğrafya olur", async () => {
    const { dersler } = await kaydet("EA");
    expect(dersler).toEqual(["Coğrafya", "Edebiyat", "Matematik", "Tarih"]);
  });

  test("alanı boş öğrenci Sayısal sayılır", async () => {
    expect((await kaydet(null)).dersler).toEqual(["Biyoloji", "Fizik", "Kimya", "Matematik"]);
  });

  test("alanına ait ders yoksa deneme kaydı hiç açılmaz", async () => {
    const tablolar: Record<string, Satir[]> = { students: [{ id: "ogr-1", ayt_alan: "SAY" }], denemeler: [], deneme_ders_sonuclari: [] };
    const sonuc = await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), {
      studentId: "ogr-1", tarih: "2026-11-06", tur: "AYT", yayinevi: "X", dersSonuclari: KARMA.slice(4),
    });
    expect(sonuc.error).toMatch(/Sayısal/);
    expect(tablolar.denemeler).toHaveLength(0);
  });

  test("TYT dersleri süzülmez", async () => {
    const tablolar: Record<string, Satir[]> = { denemeler: [], deneme_ders_sonuclari: [] };
    await ogretmenDenemeSonucuKaydet(sahteIstemci(tablolar), GIRDI);
    expect(tablolar.deneme_ders_sonuclari.map((d) => d.ders).sort()).toEqual(["Matematik", "Türkçe"]);
  });
});
