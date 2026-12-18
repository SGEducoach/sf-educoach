import { describe, expect, it } from "vitest";
import { KAYIT_EPOSTA_VAR, KAYIT_ESLESME_YOK, KAYIT_HESAP_VAR, kayitHatasiMesaji } from "./kayit-hatalari";

describe("kayitHatasiMesaji", () => {
  it("Supabase'in gizlediği tetikleyici hatasını Türkçe genel metne çevirir", () => {
    const m = kayitHatasiMesaji("Database error saving new user");
    expect(m).toMatch(/Kayıt tamamlanamadı/);
    expect(m).not.toMatch(/Database/);
  });
  it("boş ya da {} mesajı da genel Türkçe metne çevirir", () => {
    expect(kayitHatasiMesaji("{}")).toMatch(/Kayıt tamamlanamadı/);
    expect(kayitHatasiMesaji("")).toMatch(/Kayıt tamamlanamadı/);
    expect(kayitHatasiMesaji(undefined)).toMatch(/Kayıt tamamlanamadı/);
  });
  it("kayıtlı e-postayı söyler", () => {
    expect(kayitHatasiMesaji("User already registered")).toBe(KAYIT_EPOSTA_VAR);
  });
  it("resmî liste ve okul numarası çakışmasını ayırır", () => {
    expect(kayitHatasiMesaji("ERROR: Resmî öğrenci listesinde eşleşme bulunamadı.")).toBe(KAYIT_ESLESME_YOK);
    expect(kayitHatasiMesaji('duplicate key value violates unique constraint "students_school_id_okul_no_key"')).toBe(KAYIT_HESAP_VAR);
  });
  it("tetikleyicinin kendi Türkçe 'birden fazla' mesajını korur", () => {
    const m = "Birden fazla öğrenciyle eşleşiyor. Resmî okul numaranızı doğru yazın.";
    expect(kayitHatasiMesaji(m)).toBe(m);
  });
  it("bilinmeyen Türkçe mesajı olduğu gibi bırakır", () => {
    expect(kayitHatasiMesaji("Sınıf seçin.")).toBe("Sınıf seçin.");
  });
});
