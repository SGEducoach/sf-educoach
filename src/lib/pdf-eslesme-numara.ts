// PDF satırındaki öğrenci numarası seçilen hesabın / liste öğrencisinin okul
// numarasıyla çelişiyor mu? (kullanıcı bulgusu 10.12.2026): aynı adlı iki
// öğrenciden 341 numaralının 6 Kasım AYT satırı, bekleyenler listesinden 325
// numaralının hesabına atanmıştı. Numara iki tarafta da varsa ve farklıysa
// atama durdurulur. Dershanede okul_no kullanıcı adı olabildiği için yalnız
// rakamdan oluşan numaralar karşılaştırılır; baştaki sıfırlar yok sayılır.
function sadeNumara(n: string | number | null | undefined): string | null {
  const s = String(n ?? "").trim();
  if (!/^\d+$/.test(s)) return null;
  return s.replace(/^0+(?=\d)/, "");
}

export function eslesmeNumarasiCelisiyor(pdfNo: string | number | null | undefined, okulNo: string | number | null | undefined): boolean {
  const a = sadeNumara(pdfNo);
  const b = sadeNumara(okulNo);
  return a !== null && b !== null && a !== b;
}

export function numaraCelismeHatasi(pdfNo: string | number, okulNo: string | number): string {
  return `PDF satırındaki öğrenci numarası (${pdfNo}) seçilen öğrencinin okul numarasıyla (${okulNo}) tutmuyor; aynı adlı başka bir öğrenci olabilir. Doğru öğrenciyi seçin. Numara gerçekten değiştiyse önce öğrencinin okul numarasını düzeltin.`;
}
