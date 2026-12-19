-- Mezun kayıtlarının sınıf veya okul bazlı konu raporuna girmesini engelle.
-- Kurulu fonksiyonun yetki kontrolleri, imzası ve diğer hesapları korunur.
do $migration$
declare
  tanim text := pg_get_functiondef('public.konu_zayiflik_raporu(uuid,uuid)'::regprocedure);
  eski text := 'where (p_class_id is not null and s.class_id = p_class_id)';
  son text := 'or (p_school_id is not null and s.school_id = p_school_id)';
begin
  if position('p.id = s.id and p.role = ''ogrenci''' in tanim) = 0 then
    if position(eski in tanim) = 0 or position(son in tanim) = 0 then
      raise exception 'Konu raporunun kapsam sorgusu değişti. Güncel tanımı kontrol edin.';
    end if;
    execute replace(replace(tanim, eski,
      'where s.class_id is not null
       and exists (select 1 from public.profiles p where p.id = s.id and p.role = ''ogrenci'')
       and ((p_class_id is not null and s.class_id = p_class_id)'), son, son || ')');
  end if;
end
$migration$;

-- Örnek rapor yalnızca hizmet rolünün okuduğu mezun satırında tutulur.
-- Gerçek öğrenci, sınıf, sınav veya kullanıcı oluşturmaz.
alter table public.mezunlar add column if not exists ornek_akademik_gecmis jsonb
  constraint mezun_ornek_arsiv_ayrimi check (
    ornek_akademik_gecmis is null or (
      student_id is null and liste_ogrenci_id is null and telefon is null
      and eposta is null and iletisim_onayi is not true
      and jsonb_typeof(ornek_akademik_gecmis) = 'object'
      and ornek_akademik_gecmis ?& array['seri','hedef','denemeler','yazililar','sorular','konular','gorevler','hakimiyet','verim']
    )
  );
notify pgrst, 'reload schema';
