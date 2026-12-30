-- Yurt dijital yoklaması (kullanıcı isteği 31.12.2026): kâğıda basılı yurt
-- yoklaması kalkar. Kız ve erkek yurdundan günde 2 akşam yoklaması ve etüt
-- yoklamaları (3; cumartesi 2; cuma yok) gelir, hepsi günün tek sayfasında
-- toplanır. Yurt sorumlusu müdür yardımcısı (ve müdür) düzeltir, günü
-- arşivler ve istediği tarihi açar. Hangi gün hangi yoklamaların olduğu
-- kodda (src/lib/yurt-yoklamasi.ts); burada yalnız adlar sınırlı.
--
--   yurt_yoklama_oturumlari : gün + grup + yoklama başına TEK satır.
--       kayitlar = [{ anahtar, ad, okulNo, sinif, oda, durum, not }] — o anki
--       listenin kopyası; öğrenci sonradan yurttan ayrılsa da arşiv değişmez.
--       surum: aynı anda iki kişi yazarsa ikincisi reddedilir.
--       degisiklikler = [{ an, kim, ad, eski, yeni }] — düzeltme izi.
--   yurt_yoklama_arsivi     : arşivlenen günler. Satır varken o günün
--       yoklamaları kilitlidir; "Arşivi Aç" satırı siler.
--
-- 0164'teki yurt_yoklamalari (WhatsApp kartı için eksik/izin listeleri) ayrı
-- iş; değişmedi.
--
-- Okuma/yazma yalnız sunucuda servis anahtarıyla, yetki doğrulandıktan sonra
-- (yurt-yoklamasi-actions.ts); istemciye politika yok.

create table if not exists public.yurt_yoklama_oturumlari (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  tarih date not null,
  grup text not null check (grup in ('kiz', 'erkek')),
  oturum text not null check (oturum in ('aksam1', 'aksam2', 'etut1', 'etut2', 'etut3')),
  kayitlar jsonb not null check (jsonb_typeof(kayitlar) = 'array'),
  alan_id uuid references public.profiles(id) on delete set null,
  alan_adi text not null,
  duzelten_id uuid references public.profiles(id) on delete set null,
  duzelten_adi text,
  degisiklikler jsonb not null default '[]'::jsonb check (jsonb_typeof(degisiklikler) = 'array'),
  surum integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, tarih, grup, oturum)
);

create table if not exists public.yurt_yoklama_arsivi (
  school_id uuid not null references public.schools(id) on delete cascade,
  tarih date not null,
  arsivleyen_id uuid references public.profiles(id) on delete set null,
  arsivleyen_adi text not null,
  arsivlendi_at timestamptz not null default now(),
  primary key (school_id, tarih)
);

alter table public.yurt_yoklama_oturumlari enable row level security;
alter table public.yurt_yoklama_arsivi enable row level security;

comment on table public.yurt_yoklama_oturumlari is
  'Yurt dijital yoklaması (0199): gün + grup + yoklama başına tek satır; kayitlar o anki listenin kopyası. RLS açık, politika yok: yalnız sunucu.';
comment on table public.yurt_yoklama_arsivi is
  'Yurt yoklaması arşivi (0199): satır varken o günün yoklamaları kilitli. RLS açık, politika yok: yalnız sunucu.';
