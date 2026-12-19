-- Yalnızca son başarılı SeFu girişini sakla. Profil satırları öğrenciye
-- de açık olduğundan bu alanı ayrı, yalnız sunucu erişimli bir tabloda tut.
create table public.ogrenci_son_giris (
  student_id uuid primary key references public.students(id) on delete cascade,
  giris_at timestamptz not null,
  eski_kayit boolean not null default false
);
alter table public.ogrenci_son_giris enable row level security;
revoke all on table public.ogrenci_son_giris from public, anon, authenticated;
grant select, insert, update on table public.ogrenci_son_giris to service_role;

-- Eski sürüm SeFu kabul anını ayrı tutmuyordu. Sonraki etkinlikle
-- desteklenen Auth zamanını ayrı işaretle. Etkinlik saatini giriş sayma.
insert into public.ogrenci_son_giris (student_id, giris_at, eski_kayit)
select s.id, u.last_sign_in_at, true
from public.students s
join public.profiles p on p.id = s.id and p.role = 'ogrenci'
join auth.users u on u.id = s.id
where u.last_sign_in_at is not null and p.son_gorulme >= u.last_sign_in_at
on conflict (student_id) do nothing;
