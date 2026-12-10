import { describe, expect, it } from "vitest";
import { eslesmeNumarasiCelisiyor } from "./pdf-eslesme-numara";

describe("eslesmeNumarasiCelisiyor", () => {
  it("farklı numaralar çelişir", () => expect(eslesmeNumarasiCelisiyor(341, "325")).toBe(true));
  it("aynı numara (baştaki sıfırla) çelişmez", () => expect(eslesmeNumarasiCelisiyor(325, "0325")).toBe(false));
  it("bir taraf yoksa çelişki sayılmaz", () => {
    expect(eslesmeNumarasiCelisiyor(null, "325")).toBe(false);
    expect(eslesmeNumarasiCelisiyor(341, "")).toBe(false);
  });
  it("rakam dışı kullanıcı adı karşılaştırılmaz", () => expect(eslesmeNumarasiCelisiyor(341, "ahmet.k")).toBe(false));
});
