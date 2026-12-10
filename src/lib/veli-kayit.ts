// Velinin doğrudan kaydı (kullanıcı isteği 10.12.2026): veli; kurum, öğrenci
// numarası ve öğrencinin adı-soyadıyla onay beklemeden hesap açar. Kötüye
// kullanıma karşı: öğrenciye "adına veli hesabı açıldı" bildirimi gider;
// öğrenciye en çok VELI_SINIRI veli bağlanır, sınır doluyken kayıt denenirse
// veliye VELI_DOLU_MESAJI gösterilir ve site yönetimine bildirim düşer.
// Hatalı ad/numara denemeleri giriş ekranındaki deneme sınırıyla yavaşlatılır
// (bkz. /api/veli/kayit).

export const VELI_SINIRI = 2;
export const VELI_DOLU_MESAJI = "Bu öğrenci adına başka bir veli kayıtlı, yanlış olduğunu düşünüyorsanız site yönetimine başvurunuz.";
export const VELI_KAYIT_ESLESMEDI = "Bilgiler eşleşmedi. Öğrencinin numarasını ve adını-soyadını kurumdaki kaydıyla aynı yazın. Öğrencinin henüz hesabı yoksa önce öğrencinin kayıt olması gerekir.";

const KATLAMA: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u", â: "a", î: "i", û: "u" };

// Karşılaştırma için ad: küçük harf, Türkçe harfler sade, harf dışı atılır.
// "Şahin" ile "Sahin", "İLAYDA" ile "ilayda" aynı sayılır.
export function adParcalari(ad: string): string[] {
  return ad
    .normalize("NFC")
    .replace(/i\u0307/g, "i")
    .toLocaleLowerCase("tr-TR")
    .replace(/i\u0307/g, "i")
    .replace(/[çğıöşüâîû]/g, (h) => KATLAMA[h] ?? h)
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

// Girilen ad kayıtlı adlardan biriyle tutuyor mu? En az iki sözcük gerekir;
// girilen her sözcük kayıtlı adda bulunmalı ve soyadı (kayıtlı adın son
// sözcüğü) yazılmış olmalı. İkinci ad yazılmasa da kabul edilir
// ("Ahmet Yılmaz" ↔ "Ahmet Can Yılmaz"), sıra önemli değildir.
export function ogrenciAdiTutuyorMu(girilen: string, kayitliAdlar: (string | null | undefined)[]): boolean {
  const girilenler = adParcalari(girilen);
  if (girilenler.length < 2) return false;
  return kayitliAdlar.some((kayitli) => {
    const parcalar = adParcalari(kayitli ?? "");
    if (parcalar.length < 2) return false;
    const kalan = [...parcalar];
    for (const p of girilenler) {
      const i = kalan.indexOf(p);
      if (i < 0) return false;
      kalan.splice(i, 1);
    }
    return girilenler.includes(parcalar[parcalar.length - 1]);
  });
}

// Bildirimlerde öğrenci adı kısaltılır: "Ayşe Nur Kaya" → "Ayşe Nur K."
export function kisaAd(ad: string | null | undefined): string {
  const parcalar = (ad ?? "").trim().split(/\s+/).filter(Boolean);
  if (parcalar.length < 2) return parcalar[0] ?? "";
  const soyad = parcalar[parcalar.length - 1];
  return `${parcalar.slice(0, -1).join(" ")} ${soyad.charAt(0).toLocaleUpperCase("tr-TR")}.`;
}
