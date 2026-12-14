-- Koçluğum (kullanıcı isteği 14.12.2026): öğretmenin en fazla 5 öğrenciyle
-- yürüttüğü bireysel koçluk. İki tablo:
--
--   kocluk_ogrencileri  : koç ↔ öğrenci ilişkisi ve BAŞLANGIÇ tarihi.
--                         "Öncesi/sonrası" ekranı başlangıçtan önceki 14 günü
--                         sabit referans alır; tarih bu yüzden saklanır.
--   kocluk_gorusmeleri  : haftalık görüşme notu (koçluk proje belgesi §8.3
--                         şablonu). Öğrenci yalnız "bu haftanın önceliği" ve
--                         "eğer-o zaman planı"nı görür; koç notu yalnız koça.
--
-- Sınırlar veritabanında zorlanır:
--   * bir koçun aynı anda en fazla 5 aktif öğrencisi olur,
--   * bir öğrencinin aynı anda tek aktif koçu olur,
--   * koç ve öğrenci aynı kurumdadır (school_id koçun kurumu).
--
-- Erişim: RLS açık, POLİTİKA YOK. Okuma/yazma yalnız sunucu eylemlerinden
-- servis anahtarıyla yapılır ve yetki orada (kocluk-verisi.ts) denetlenir —
-- 0171/0172 ile aynı desen. İstemci anahtarıyla doğrudan erişim reddedilir.

create table if not exists public.kocluk_ogrencileri (
  id uuid primary key default gen_random_uuid(),
  koc_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  baslangic date not null default current_date,
  bitis date,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  check (bitis is null or bitis >= baslangic),
  check (aktif = (bitis is null))
);

create unique index if not exists kocluk_ogrencileri_tek_aktif_koc
  on public.kocluk_ogrencileri (student_id) where aktif;
create index if not exists kocluk_ogrencileri_koc_idx
  on public.kocluk_ogrencileri (koc_id, aktif);

-- Kapasite 5: eşzamanlı iki ekleme de sınırı aşamasın diye koç satırı kilitlenir.
create or replace function public.kocluk_kapasite_kontrolu()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  aktif_sayi integer;
begin
  if new.aktif then
    perform pg_advisory_xact_lock(hashtext('kocluk:' || new.koc_id::text));
    select count(*) into aktif_sayi
      from public.kocluk_ogrencileri
     where koc_id = new.koc_id and aktif and id <> new.id;
    if aktif_sayi >= 5 then
      raise exception 'Koçluk kapasitesi dolu (en fazla 5 öğrenci).' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.kocluk_kapasite_kontrolu() from public;

drop trigger if exists kocluk_ogrencileri_kapasite on public.kocluk_ogrencileri;
create trigger kocluk_ogrencileri_kapasite
  before insert or update of aktif, koc_id on public.kocluk_ogrencileri
  for each row execute function public.kocluk_kapasite_kontrolu();

create table if not exists public.kocluk_gorusmeleri (
  id uuid primary key default gen_random_uuid(),
  kocluk_id uuid not null references public.kocluk_ogrencileri(id) on delete cascade,
  tarih date not null default current_date,
  -- Planlanan blokların yüzde kaçı yapıldı (koçun girdiği ya da sistemin önerdiği).
  plana_uyum smallint check (plana_uyum between 0 and 100),
  kazanim text check (char_length(kazanim) <= 500),
  engel text check (char_length(engel) <= 500),
  -- Öğrenciye görünen alanlar.
  oncelik text not null check (char_length(btrim(oncelik)) between 3 and 200),
  eger_plani text check (char_length(eger_plani) <= 300),
  -- Öğrencinin hedefe güveni (1-10).
  guven smallint check (guven between 1 and 10),
  -- Rehber öğretmene/veliye yönlendirme gerekiyor mu.
  yonlendirme boolean not null default false,
  -- Yalnız koçun gördüğü not.
  koc_notu text check (char_length(koc_notu) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists kocluk_gorusmeleri_kocluk_idx
  on public.kocluk_gorusmeleri (kocluk_id, tarih desc, created_at desc);

alter table public.kocluk_ogrencileri enable row level security;
alter table public.kocluk_gorusmeleri enable row level security;

comment on table public.kocluk_ogrencileri is
  'Koçluğum (0193): koç-öğrenci ilişkisi, koç başına en fazla 5 aktif. RLS açık, politika yok: yalnız sunucu (servis anahtarı).';
comment on table public.kocluk_gorusmeleri is
  'Koçluğum (0193): haftalık görüşme notu. Öğrenci yalnız oncelik ve eger_plani alanlarını görür (sunucu süzer); koc_notu yalnız koça.';
