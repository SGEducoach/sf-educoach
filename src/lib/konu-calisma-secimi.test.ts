import { describe, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { SupabaseClient } from "@supabase/supabase-js";
import { soruKonusuGecerliMi } from "./konu-calisma-secimi";

function istemci(seviye: string, altlar: { ust_konu: string; alt_baslik: string }[] = []) {
  return { from: (tablo: string) => {
    const kosul: Record<string, string> = {};
    const zincir = {
      select: () => zincir,
      eq: (alan: string, deger: string) => { kosul[alan] = deger; return zincir; },
      maybeSingle: async () => ({ data: { ayt_alan: "SAY", classes: { seviye } } }),
      then: (coz: (v: unknown) => void) => coz({ data: tablo === "mufredat_alt_konular" ? altlar.filter((a) => a.alt_baslik === kosul.alt_baslik) : [] }),
    };
    return zincir;
  } } as unknown as SupabaseClient;
}
const dene = (seviye: string, konu: string, altlar?: { ust_konu: string; alt_baslik: string }[]) =>
  soruKonusuGecerliMi(istemci(seviye, altlar), "okul", "Matematik", konu, "ogrenci");

describe("soru çözümünde konu yalnız listeden", () => {
  test("konusuz kayıt ve Branş Denemesi geçerli", async () => {
    expect(await dene("12", "")).toBe(true);
    expect(await dene("12", "Branş Denemesi")).toBe(true);
  });
  test("öğrencinin listesindeki konu ve alt başlık geçerli", async () => {
    expect(await dene("12", "Türev")).toBe(true);
    expect(await dene("12", "Türev Alma Kuralları", [{ ust_konu: "Türev", alt_baslik: "Türev Alma Kuralları" }])).toBe(true);
  });
  test("elle yazılmış ya da başka programın konusu reddedilir", async () => {
    expect(await dene("12", "türev karışık")).toBe(false);
    expect(await dene("10", "Türev")).toBe(false);
  });
});
