-- Toplu deneme yüklemede "bugün" Türkiye tarihiyle hesaplanır (01.12.2026).
-- Veritabanı UTC çalışır; current_date Türkiye'de 00:00-03:00 arasında hâlâ
-- dünü gösterir. 1 Aralık 00:34'te 1 Aralık tarihiyle yüklenen Ulti TYT'nin
-- bütün sonuçları "İleri tarihli deneme sonucu girilemez" ile reddedildi.
-- 0149'daki işlevle aynıdır; yalnız current_date yerine v_bugun kullanılır.
create or replace function public.pdf_deneme_eski_tarih_olustur(
  p_actor_id uuid,
  p_student_id uuid,
  p_tarih date,
  p_tur public.deneme_turu,
  p_yayinevi text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_school_id uuid;
  v_role text;
  v_admin boolean;
  v_moderator boolean;
  v_mudur boolean;
  v_id uuid;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Bu işlem yalnızca kurum sunucusundan yapılabilir.';
  end if;

  select school_id into v_school_id from public.students where id = p_student_id;
  select role into v_role from public.profiles where id = p_actor_id and aktif;
  if v_school_id is null or v_role is null then
    raise exception 'Öğrenci veya yetkili kullanıcı bulunamadı.';
  end if;

  v_admin := v_role = 'admin';
  v_moderator := exists (
    select 1 from public.school_moderators m
    where m.profile_id = p_actor_id and m.school_id = v_school_id
  );
  v_mudur := v_role = 'mudur' and exists (
    select 1 from public.teachers t
    where t.id = p_actor_id and t.school_id = v_school_id
  );
  if not (v_admin or v_moderator or v_mudur) then
    raise exception 'Bu öğrenci için PDF sonucu kaydetme yetkiniz yok.';
  end if;
  if p_tarih > v_bugun then
    raise exception 'İleri tarihli deneme sonucu girilemez.';
  end if;
  if p_tarih < v_bugun - 7 and not (v_admin or v_moderator) then
    raise exception 'En fazla 7 gün geriye dönük giriş yapılabilir.';
  end if;

  if p_tarih < v_bugun - 7 then
    perform set_config('sefu.pdf_eslesme', 'on', true);
  end if;
  insert into public.denemeler
    (student_id, tarih, tur, kaynak, hedefe_yakinlik, zorluk, yayinevi)
  values
    (p_student_id, p_tarih, p_tur, 'ogretmen', 'belirsiz', 'orta', p_yayinevi)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.pdf_deneme_eski_tarih_olustur(uuid, uuid, date, public.deneme_turu, text)
  from public, anon, authenticated;
grant execute on function public.pdf_deneme_eski_tarih_olustur(uuid, uuid, date, public.deneme_turu, text)
  to service_role;
