-- Oturma Planı (kullanıcı isteği 16.12.2026): sınıf öğretmeni kendi sınıfının
-- oturma planını kriterlere göre kurayla hazırlar. Plan SABİT, AYLIK ya da
-- HAFTALIK değişir; kura sonucu her cumartesi öğrenciye bildirim olarak gider
-- ("Yeni haftada pencere tarafında 3. sırada oturacaksın"). İki tablo:
--
--   oturma_duzenleri : sınıf başına TEK satır — sıra düzeni (sütun × sıra ×
--                      sıra başına kişi, kullanılmayan yerler, kapının hangi
--                      tarafta olduğu), sınıf kuralları (cinsiyet, başarı
--                      dengesi), öğrenci kriterleri (boy ZORUNLU: kısa ilk iki,
--                      uzun son iki sırada; sağlık nedeniyle önde; cinsiyet;
--                      sabit yer), yan yana oturmayacak çiftler ve sınıfta
--                      geçerli plan türü.
--   oturma_planlari  : kaydedilen planlar. sabit: sınıf başına tek plan
--                      (donem boş); aylik: ayın 1'i; haftalik: haftanın
--                      pazartesisi. yerlesim = { "sira-sutun-kisi": liste_ogrenci_id }.
--                      bildirildi_at: öğrencilere en son bildirildiği an.
--
-- Öğrenci kimliği hesabın değil okul_ogrenci_listesi satırının id'si
-- (hesabı açılmamış öğrenciler de planda; yazılı analiziyle aynı karar).
-- Bildirim yalnız hesabı olan öğrenciye gider.
--
-- Kriterler hassas olabilir (boy, görme/işitme nedeniyle önde oturma):
-- öğrenci ve veli hiçbir yoldan okuyamaz; öğrenciye yalnız kendi yeri
-- bildirilir. Erişim: RLS açık, POLİTİKA YOK — okuma ve yazma yalnız sunucu
-- eylemlerinden ve cumartesi görevinden servis anahtarıyla; yetki orada
-- (oturma-plani-verisi.ts) denetlenir: yazma yalnız sınıf öğretmeni
-- (teachers.class_id), okuma ayrıca aynı okulun müdürü ve rehberlik servisi.
-- 0171/0193 ile aynı desen.

create table if not exists public.oturma_duzenleri (
  class_id uuid primary key references public.classes(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  sutun_sayisi smallint not null default 3 check (sutun_sayisi between 1 and 6),
  sira_sayisi smallint not null default 6 check (sira_sayisi between 1 and 12),
  kisi_sayisi smallint not null default 2 check (kisi_sayisi between 1 and 3),
  -- Kullanılmayan/kırık yerler: ["sira-sutun-kisi", ...]
  kapali_yerler jsonb not null default '[]'::jsonb check (jsonb_typeof(kapali_yerler) = 'array'),
  -- Sınıfa arkadan, tahtaya bakınca kapı hangi tarafta. Öğrenci bildirimi
  -- "kapı tarafı / orta / pencere tarafı" diye yazılır.
  kapi_tarafi text not null default 'sol' check (kapi_tarafi in ('sol', 'sag')),
  cinsiyet_kurali text not null default 'farketmez' check (cinsiyet_kurali in ('farketmez', 'karisik', 'ayni')),
  basari_dengesi boolean not null default false,
  -- { "<liste_ogrenci_id>": { "boy": "kisa"|"orta"|"uzun", "on": true, "cinsiyet": "kiz"|"erkek", "sabit": "sira-sutun-kisi" } }
  ogrenci_kriterleri jsonb not null default '{}'::jsonb check (jsonb_typeof(ogrenci_kriterleri) = 'object'),
  -- [["<id>", "<id>"], ...]
  ayri_ciftler jsonb not null default '[]'::jsonb check (jsonb_typeof(ayri_ciftler) = 'array'),
  -- Sınıfta geçerli plan türü: cumartesi görevi bu türün planını bildirir
  -- (aylık/haftalıkta plan yoksa kurayı kendisi çeker).
  gecerli_tur text not null default 'haftalik' check (gecerli_tur in ('sabit', 'aylik', 'haftalik')),
  guncelleyen uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

create index if not exists oturma_duzenleri_school_idx on public.oturma_duzenleri (school_id);

create table if not exists public.oturma_planlari (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  tur text not null check (tur in ('sabit', 'aylik', 'haftalik')),
  donem date,
  yerlesim jsonb not null default '{}'::jsonb check (jsonb_typeof(yerlesim) = 'object'),
  -- Öğretmen kaydettiyse öğretmen; cumartesi görevi çektiyse boş.
  olusturan uuid references public.profiles(id) on delete set null,
  bildirildi_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((tur = 'sabit') = (donem is null)),
  check (tur <> 'haftalik' or extract(isodow from donem) = 1),
  check (tur <> 'aylik' or extract(day from donem) = 1)
);

create unique index if not exists oturma_planlari_tek_sabit
  on public.oturma_planlari (class_id) where tur = 'sabit';
create unique index if not exists oturma_planlari_tek_donem
  on public.oturma_planlari (class_id, tur, donem) where tur <> 'sabit';
create index if not exists oturma_planlari_sinif_idx
  on public.oturma_planlari (class_id, tur, donem desc);

alter table public.oturma_duzenleri enable row level security;
alter table public.oturma_planlari enable row level security;

comment on table public.oturma_duzenleri is
  'Oturma Planı (0195): sınıf başına sıra düzeni, kurallar ve öğrenci kriterleri. RLS açık, politika yok: yalnız sunucu (servis anahtarı). Kriterler öğrenci/veliye gösterilmez.';
comment on table public.oturma_planlari is
  'Oturma Planı (0195): sabit (sınıf başına tek), aylık (ay başına tek) ve haftalık (hafta başına tek) planlar. Cumartesi görevi geçerli türün planını öğrencilere bildirir. RLS açık, politika yok: yalnız sunucu.';
