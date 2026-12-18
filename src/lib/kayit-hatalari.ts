// Öğrenci kendi kaydında (signup) Supabase'in döndürdüğü İngilizce hataları
// öğrencinin anlayacağı Türkçe metne çevirir.
//
// Neden (18.12.2026, rehberlik servisinin 9. sınıf kayıtları): veritabanı
// tetikleyicisi kaydı reddettiğinde (resmî listede ad yok, okul numarasıyla
// zaten hesap var) Supabase gerçek nedeni gizleyip yalnız "Database error
// saving new user" döndürüyor; öğrenci bu İngilizce metni görüp aynı formu
// defalarca gönderdi. Asıl nedenler artık kayıttan önce sunucuda kontrol
// ediliyor (ogrenci-kayit-actions.ts); bu eşleme kalan durumlar için.

export const KAYIT_ESLESME_YOK =
  "Adınız okulun resmî öğrenci listesinde bulunamadı. Adınızı ve soyadınızı nüfus kaydındaki gibi, tüm adlarınızla yazın (örneğin iki adınız varsa ikisini de). Sorun sürerse rehber öğretmeninize başvurun.";

export const KAYIT_HESAP_VAR =
  "Bu okul numarasıyla zaten bir hesap açılmış; ikinci hesap açılamaz. Rehber öğretmeniniz sizin için hesap açmış olabilir: giriş sayfasından okul numaranızla giriş yapın. Şifreniz yoksa rehber öğretmeninizden isteyin.";

export const KAYIT_EPOSTA_VAR =
  "Bu e-posta adresiyle zaten bir hesap var. Giriş sayfasından giriş yapın ya da farklı bir e-posta adresi yazın.";

export function kayitHatasiMesaji(mesaj: string | null | undefined): string {
  const m = (mesaj ?? "").trim();
  const k = m.toLocaleLowerCase("tr-TR");
  if (k.includes("already registered") || k.includes("already been registered") || k.includes("user_already_exists")) return KAYIT_EPOSTA_VAR;
  if (k.includes("resmî öğrenci listesinde") || k.includes("resmi öğrenci listesinde")) return KAYIT_ESLESME_YOK;
  if (k.includes("okul_no")) return KAYIT_HESAP_VAR;
  if (k.includes("birden fazla öğrenciyle eşleşiyor")) return m;
  if (k.includes("invalid") && k.includes("email")) return "E-posta adresi geçersiz. Lütfen kontrol edin.";
  if (k.includes("rate limit") || k.includes("too many")) return "Çok fazla deneme yapıldı. Birkaç dakika bekleyip tekrar deneyin.";
  if (!m || m === "{}" || k.includes("database error")) {
    return "Kayıt tamamlanamadı. Adınızı, okul numaranızı ve sınıfınızı kontrol edin. Bu numarayla daha önce hesap açılmış olabilir; öyleyse giriş sayfasından giriş yapın. Sorun sürerse rehber öğretmeninize başvurun.";
  }
  return m;
}
