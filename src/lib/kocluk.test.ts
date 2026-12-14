import { describe, expect, it } from "vitest";
import { dashboardMenusu } from "@/lib/dashboard-navigation";
import { REHBER_BRANSI } from "@/lib/rehberlik";
import { KURUM_DISI_BELLETMEN_BRANSI } from "@/lib/belletmen";
import { degisimYonu, gorusmeDogrula, oncesiSonrasiHesapla, type GorusmeGirdisi } from "@/lib/kocluk";

const temelGirdi: GorusmeGirdisi = {
  tarih: "2026-12-10", planaUyum: "70", kazanim: " Paragraf doğrusu arttı ", engel: "", oncelik: "Her gün yanlış kontrolü",
  egerPlani: "Eğer yorgun gelirsem 20 soruyla başlarım", guven: 8, yonlendirme: false, kocNotu: null,
};

describe("gorusmeDogrula", () => {
  it("geçerli girdiyi satıra çevirir, boşlukları kırpar", () => {
    const { hata, satir } = gorusmeDogrula(temelGirdi, "2026-12-14");
    expect(hata).toBeNull();
    expect(satir).toMatchObject({ plana_uyum: 70, guven: 8, kazanim: "Paragraf doğrusu arttı", engel: null, koc_notu: null });
  });

  it("öncelik boşsa ya da gelecek tarihliyse reddeder", () => {
    expect(gorusmeDogrula({ ...temelGirdi, oncelik: "  " }, "2026-12-14").hata).toMatch(/önceliğ/);
    expect(gorusmeDogrula({ ...temelGirdi, tarih: "2026-12-20" }, "2026-12-14").hata).toMatch(/bugünden sonra/);
    expect(gorusmeDogrula({ ...temelGirdi, tarih: "2026-13-40" }, "2026-12-14").hata).toMatch(/geçersiz/);
  });

  it("aralık dışı sayıları reddeder, boş sayıyı null yapar", () => {
    expect(gorusmeDogrula({ ...temelGirdi, planaUyum: 140 }, "2026-12-14").hata).toMatch(/Plana uyum/);
    expect(gorusmeDogrula({ ...temelGirdi, guven: "0" }, "2026-12-14").hata).toMatch(/Güven/);
    expect(gorusmeDogrula({ ...temelGirdi, guven: "7.5" }, "2026-12-14").hata).toMatch(/Güven/);
    expect(gorusmeDogrula({ ...temelGirdi, planaUyum: "" }, "2026-12-14").satir?.plana_uyum).toBeNull();
  });
});

describe("oncesiSonrasiHesapla", () => {
  it("başlangıç öncesi 14 günü ve son 14 günü ayrı özetler", () => {
    const sonuc = oncesiSonrasiHesapla({
      baslangic: "2026-11-01",
      bugun: "2026-11-30",
      calismalar: [
        // Öncesi (18-31 Ekim): 2 gün, 28 soru
        { tarih: "2026-10-20", soru: 20, dogru: 10, sureDakika: 60 },
        { tarih: "2026-10-25", soru: 8, dogru: 4, sureDakika: 10 },
        // Pencere dışı (başlangıçtan sonra ama son 14 günden önce)
        { tarih: "2026-11-05", soru: 500, dogru: 500, sureDakika: 500 },
        // Şimdi (17-30 Kasım): 7 gün, 140 soru
        ...Array.from({ length: 7 }, (_, i) => ({ tarih: `2026-11-${String(17 + i * 2).padStart(2, "0")}`, soru: 20, dogru: 15, sureDakika: 40 })),
      ],
      programlar: [
        { tarih: "2026-10-20", tamamlandi: false },
        { tarih: "2026-10-21", tamamlandi: true },
        { tarih: "2026-11-20", tamamlandi: true },
        { tarih: "2026-11-21", tamamlandi: true },
        { tarih: "2026-11-22", tamamlandi: false },
        { tarih: "2026-11-23", tamamlandi: true },
        // Bugün: henüz sayılmaz
        { tarih: "2026-11-30", tamamlandi: false },
      ],
      denemeler: [],
    });
    expect(sonuc.gecenGun).toBe(30);
    expect(sonuc.oncesi).toMatchObject({ baslangic: "2026-10-18", bitis: "2026-10-31", gunSayisi: 14, kayitGunuHaftada: 1, gunlukSoru: 2, dogruluk: 50, gunlukSureDakika: 5, planaUyum: 50 });
    expect(sonuc.simdi).toMatchObject({ baslangic: "2026-11-17", bitis: "2026-11-30", gunSayisi: 14, kayitGunuHaftada: 3.5, gunlukSoru: 10, dogruluk: 75, gunlukSureDakika: 20, planaUyum: 75, planliIs: 4 });
    expect(sonuc.deneme).toBeNull();
  });

  it("koçluk yeni başladıysa 'şimdi' penceresi başlangıçtan bugüne", () => {
    const sonuc = oncesiSonrasiHesapla({
      baslangic: "2026-12-10", bugun: "2026-12-14",
      calismalar: [{ tarih: "2026-12-12", soru: 50, dogru: 40, sureDakika: 50 }],
      programlar: [], denemeler: [],
    });
    expect(sonuc.gecenGun).toBe(5);
    expect(sonuc.simdi).toMatchObject({ baslangic: "2026-12-10", gunSayisi: 5, gunlukSoru: 10, dogruluk: 80, planaUyum: null });
    expect(sonuc.oncesi.dogruluk).toBeNull();
  });

  it("denemeyi aynı türle karşılaştırır", () => {
    const sonuc = oncesiSonrasiHesapla({
      baslangic: "2026-11-01", bugun: "2026-11-30", calismalar: [], programlar: [],
      denemeler: [
        { tarih: "2026-10-10", tur: "TYT", net: 61.25 },
        { tarih: "2026-10-20", tur: "AYT", net: 30 },
        { tarih: "2026-11-15", tur: "TYT", net: 66.5 },
        { tarih: "2026-11-25", tur: "TYT", net: 70.75 },
      ],
    });
    expect(sonuc.deneme).toEqual({ tur: "TYT", oncesi: { tarih: "2026-10-10", net: 61.25 }, sonrasi: { tarih: "2026-11-25", net: 70.75 } });
  });

  it("başlangıçtan sonra deneme yoksa öncesini tek başına gösterir", () => {
    const sonuc = oncesiSonrasiHesapla({
      baslangic: "2026-11-01", bugun: "2026-11-05", calismalar: [], programlar: [],
      denemeler: [{ tarih: "2026-10-10", tur: "AYT", net: 42 }],
    });
    expect(sonuc.deneme).toEqual({ tur: "AYT", oncesi: { tarih: "2026-10-10", net: 42 }, sonrasi: null });
  });
});

describe("degisimYonu", () => {
  it("eşik içindeki farkı aynı sayar", () => {
    expect(degisimYonu(10, 12)).toBe("artis");
    expect(degisimYonu(10, 8)).toBe("azalis");
    expect(degisimYonu(10, 10.5, 1)).toBe("ayni");
    expect(degisimYonu(null, 5)).toBe("yok");
  });
});

describe("Koçluğum menüsü", () => {
  // Son iki parametre: kurum modül yetkileri ve koclukAcik (teachers.kocluk_acik, 0194).
  type Arg = Parameters<typeof dashboardMenusu>;
  const acik = (role: Arg[0], kurumTuru?: Arg[1], brans?: Arg[2], grupMu = false, kademe: Arg[4] = null, okulRehberi = false, idare: Arg[6] = null, yetki?: Arg[7]) =>
    dashboardMenusu(role, kurumTuru, brans, grupMu, kademe, okulRehberi, idare, yetki, true).map((o) => o.bolum);

  it("anahtarı kapalı öğretmende (varsayılan) hiç görünmez", () => {
    expect(dashboardMenusu("ogretmen", "okul", "Matematik").map((o) => o.bolum)).not.toContain("kocluk");
    expect(dashboardMenusu("ogretmen", "dershane", REHBER_BRANSI, true).map((o) => o.bolum)).not.toContain("kocluk");
  });

  it("açık öğretmende Duyurular'dan önce, grup koçunda Öğrenci Takibi'nin ardından", () => {
    const ogretmen = acik("ogretmen", "okul", "Matematik");
    expect(ogretmen.indexOf("kocluk")).toBe(ogretmen.indexOf("duyurular") - 1);
    const grup = acik("ogretmen", "dershane", REHBER_BRANSI, true);
    expect(grup.indexOf("kocluk")).toBe(grup.indexOf("ogrenci-takibi") + 1);
    expect(acik("ogretmen", "dershane", REHBER_BRANSI)).toContain("kocluk");
  });

  it("anahtar açık olsa da öğrenci, müdür, belletmen, İdare paneli ve ortaokul branş öğretmeninde yok", () => {
    expect(acik("ogrenci", "okul")).not.toContain("kocluk");
    expect(acik("mudur", "okul")).not.toContain("kocluk");
    expect(acik("ogretmen", "okul", KURUM_DISI_BELLETMEN_BRANSI)).not.toContain("kocluk");
    expect(acik("ogretmen", "okul", "Matematik", false, null, false, { yurt: false })).not.toContain("kocluk");
    expect(acik("ogretmen", "okul", "Türkçe", false, "ortaokul")).not.toContain("kocluk");
  });

  it("kurum Analiz modülünü kapatınca gizlenir", () => {
    expect(acik("ogretmen", "okul", "Matematik", false, null, false, null, { analiz: false })).not.toContain("kocluk");
  });
});
