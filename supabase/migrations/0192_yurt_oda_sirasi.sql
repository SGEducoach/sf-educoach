-- Yurt oda numarası ve yoklama sırası (kullanıcı isteği 12.12.2026):
-- dijital yoklamada öğrenciler kâğıt yoklama listesindeki sırayla (oda
-- numarası, oda içinde listedeki sıra) görünsün. Bilgiyi yurt sorumlusu
-- müdür yardımcısı, müdür ya da admin girer; yazma yalnız sunucuda
-- service-role ile ve yetki doğrulandıktan sonra yapılır
-- (yurt-oda-actions.ts), bu yüzden yeni politika yok.
--
-- Cinsiyet gibi iki tabloya da yazılır: resmî listede kaydı olan öğrencinin
-- bilgisi resmî listede, olmayanınki students satırında durur.

alter table public.resmi_ogrenci_listesi add column if not exists yurt_oda text
  check (yurt_oda is null or length(yurt_oda) between 1 and 10);
alter table public.resmi_ogrenci_listesi add column if not exists yurt_sira smallint
  check (yurt_sira is null or yurt_sira between 1 and 999);
alter table public.students add column if not exists yurt_oda text
  check (yurt_oda is null or length(yurt_oda) between 1 and 10);
alter table public.students add column if not exists yurt_sira smallint
  check (yurt_sira is null or yurt_sira between 1 and 999);

comment on column public.resmi_ogrenci_listesi.yurt_oda is 'Yurt oda numarası — dijital yoklama listesi bu sırayla gelir.';
comment on column public.resmi_ogrenci_listesi.yurt_sira is 'Oda içinde kâğıt yoklama listesindeki sıra (boşsa ada göre).';
comment on column public.students.yurt_oda is 'Yurt oda numarası — resmî listede kaydı olmayan öğrenci için.';
comment on column public.students.yurt_sira is 'Oda içinde kâğıt yoklama listesindeki sıra — resmî listede kaydı olmayan öğrenci için.';
