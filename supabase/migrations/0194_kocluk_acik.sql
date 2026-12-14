-- Koçluğum yalnız açılan öğretmen hesaplarına (kullanıcı kararı 14.12.2026:
-- "Yalnız bana açık olsun"). Varsayılan kapalı; hangi hesabın açık olduğu
-- veri olarak canlıda tutulur, depoya kişi bilgisi yazılmaz. Menü ve sunucu
-- eylemleri (kocluk-verisi.ts koclukErisimi) bu alana bakar.
alter table public.teachers
  add column if not exists kocluk_acik boolean not null default false;

comment on column public.teachers.kocluk_acik is
  'Koçluğum bölümü bu öğretmene açık mı (0194). Varsayılan kapalı.';

-- Koruma: teachers_update_own / teachers_insert_own politikaları öğretmenin
-- kendi satırını yazmasına izin veriyor; anahtarı kendi açamasın. Uygulama
-- oturumunda (authenticated/anon) yalnız admin değiştirebilir; yeni kayıtta
-- anahtar her zaman kapalı başlar. Servis anahtarı ve doğrudan veritabanı
-- yönetimi (JWT yok) etkilenmez. Desen: teachers_class_id_guard.
create or replace function public.teachers_kocluk_acik_guard()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.kocluk_acik := false;
    elsif new.kocluk_acik is distinct from old.kocluk_acik then
      raise exception 'Koçluğum erişimini yalnız yönetici açabilir.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.teachers_kocluk_acik_guard() from public;

drop trigger if exists teachers_kocluk_acik_guard on public.teachers;
create trigger teachers_kocluk_acik_guard
  before insert or update on public.teachers
  for each row execute function public.teachers_kocluk_acik_guard();
