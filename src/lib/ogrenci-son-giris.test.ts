import { expect, it, vi } from "vitest";
import { sonGirisiKaydet, sonGirisMetni } from "./ogrenci-son-giris";

vi.mock("server-only", () => ({}));
type Admin = Parameters<typeof sonGirisMetni>[0];

function veritabani(data: unknown, error: unknown = null) {
  const okuma = { select() { return this; }, eq() { return this; }, maybeSingle: async () => ({ data, error }) };
  return { from: () => okuma } as unknown as Admin;
}

it("öğrenci ve mezun için veritabanına gitmez", async () => {
  let sorgu = 0;
  const db = { from() { sorgu++; } } as unknown as Admin;
  for (const rol of ["ogrenci", "mezun"] as const) {
    expect(await sonGirisMetni(db, rol, "s")).toBe(null);
  }
  expect(sorgu).toBe(0);
});

it("yetkili profilde Türkiye saatiyle gün değişimini gösterir", async () => {
  const db = veritabani({ giris_at: "2026-12-18T21:05:00Z", eski_kayit: false });
  for (const rol of ["ogretmen", "mudur", "admin", "veli"] as const) {
    expect(await sonGirisMetni(db, rol, "s")).toBe("19.12.2026 00:05");
  }
});

it("eski kayıt, eksik veri ve bağlantı hatasını ayırır", async () => {
  const eski = veritabani({ giris_at: "2026-12-18T21:05:00Z", eski_kayit: true });
  expect(await sonGirisMetni(eski, "veli", "s")).toBe("19.12.2026 00:05 (geçmiş kimlik doğrulaması)");
  expect(await sonGirisMetni(veritabani(null), "veli", "s")).toBe("Giriş kaydı yok");
  expect(await sonGirisMetni(veritabani(null, true), "veli", "s")).toBe("Bilgi alınamadı");
});

it("yeni girişte öğrenciye ait tek satırı günceller", async () => {
  let anahtar = "";
  const db = { from: () => ({ upsert: (satir: { student_id: string; eski_kayit: boolean }, secim: { onConflict: string }) => {
    anahtar = [satir.student_id, satir.eski_kayit, secim.onConflict].join("/");
    return { error: null };
  } }) } as unknown as Admin;
  await sonGirisiKaydet(db, "s");
  expect(anahtar).toBe("s/false/student_id");
});
