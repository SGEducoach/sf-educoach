-- "Kendi denemeni yükle": öğrencinin dershane karnesinden tek deneme
-- (kullanıcı isteği 02.12.2026). Öğrenci kendisi; admin, kurum moderatörü ve
-- rehber öğretmen öğrenci adına yükler. Yetki ve karnenin okunması sunucuda
-- (src/app/dashboard/karne-yukle-actions.ts); kayıt yalnız bu işlevle yapılır.
--
-- Kullanıcı kararları:
-- * Eski tarih sınırı YOK: tarih elle girilmez, karneden okunur. Bu yüzden
--   gecmis_tarih_sinir_kontrol yalnız bu işlevin açtığı oturum ayarında
--   (sefu.karne_yukleme) atlanır. İleri tarih yine reddedilir (Türkiye tarihi).
-- * Aynı tarih + aynı tür için öğrencinin HERHANGİ bir denemesi (okulun
--   yüklediği, kendi girdiği ya da karneden) varsa kayıt reddedilir. Kontrol
--   ile ekleme aynı işlemde ve öğrenci+tarih+tür kilidiyle yapılır: aynı karne
--   iki kez art arda gönderilse de ikincisi kaydedilemez.
-- * Karne öğrencinin kendi (dış) denemesidir: kaynak = 'ogrenci'.

create or replace function public.gecmis_tarih_sinir_kontrol()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_sinir_gun integer := TG_ARGV[0]::integer;
begin
  if public.hesap_senkron_aktif() then return new; end if;
  if TG_TABLE_NAME = 'denemeler'
     and to_jsonb(new) ->> 'kaynak' = 'ogretmen'
     and auth.role() = 'service_role'
     and coalesce(current_setting('sefu.pdf_eslesme', true), '') = 'on' then
    return new;
  end if;
  -- Karneden yükleme (0191): tarih karneden okunur, geriye sınır yok.
  if TG_TABLE_NAME = 'denemeler'
     and auth.role() = 'service_role'
     and coalesce(current_setting('sefu.karne_yukleme', true), '') = 'on' then
    return new;
  end if;
  if new.giren_rehber_id is not null then
    if auth.uid() is not null then
      raise exception 'Rehber girişi yalnızca rehberlik servisi ekranından yapılabilir.';
    end if;
    v_sinir_gun := 30;
  elsif new.gorev_atama_id is not null and exists (
    select 1 from public.gorev_atamalari a
    where a.id = new.gorev_atama_id and a.student_id = new.student_id
  ) then
    v_sinir_gun := greatest(v_sinir_gun, 5);
  end if;
  if new.tarih < current_date - v_sinir_gun then
    raise exception 'En fazla % gün geriye dönük giriş yapılabilir.', v_sinir_gun;
  end if;
  return new;
end;
$$;

create or replace function public.karne_denemesi_ekle(
  p_student_id uuid,
  p_tarih date,
  p_tur public.deneme_turu,
  p_yayinevi text,
  p_dersler jsonb,
  p_giren_rehber_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_ders_sayisi integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Bu işlem yalnızca kurum sunucusundan yapılabilir.';
  end if;
  if p_tur not in ('TYT', 'BRANS') then
    raise exception 'Karneden yalnız TYT ve Branş denemesi yüklenebilir.';
  end if;
  if p_tarih > (now() at time zone 'Europe/Istanbul')::date then
    raise exception 'İleri tarihli deneme sonucu girilemez.';
  end if;
  if not exists (select 1 from public.students where id = p_student_id) then
    raise exception 'Öğrenci bulunamadı.';
  end if;
  v_ders_sayisi := coalesce(jsonb_array_length(p_dersler), 0);
  if v_ders_sayisi = 0 then
    raise exception 'Karnede ders sonucu yok.';
  end if;

  -- Aynı öğrenci + tarih + tür için eşzamanlı yüklemeler sırayla işlenir.
  perform pg_advisory_xact_lock(hashtextextended(p_student_id::text || '|' || p_tarih::text || '|' || p_tur::text, 0));
  if exists (
    select 1 from public.denemeler d
    where d.student_id = p_student_id and d.tarih = p_tarih and d.tur = p_tur
  ) then
    raise exception 'AYNI_DENEME: Bu tarihte bu türde bir deneme zaten kayıtlı.';
  end if;

  perform set_config('sefu.karne_yukleme', 'on', true);
  insert into public.denemeler (student_id, tarih, tur, kaynak, hedefe_yakinlik, zorluk, yayinevi, giren_rehber_id)
  values (p_student_id, p_tarih, p_tur, 'ogrenci', 'belirsiz', 'orta', left(btrim(p_yayinevi), 120), p_giren_rehber_id)
  returning id into v_id;

  insert into public.deneme_ders_sonuclari (deneme_id, ders, dogru, yanlis)
  select v_id, x.ders, x.dogru, x.yanlis
  from jsonb_to_recordset(p_dersler) as x(ders text, dogru integer, yanlis integer);

  perform set_config('sefu.karne_yukleme', '', true);
  return v_id;
end;
$$;

revoke all on function public.karne_denemesi_ekle(uuid, date, public.deneme_turu, text, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.karne_denemesi_ekle(uuid, date, public.deneme_turu, text, jsonb, uuid)
  to service_role;
