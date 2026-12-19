-- Site ayarlarından kaldırılan meta keywords ayarının eski kaydını temizle.
-- Diğer app_ayarlari kayıtlarını ve geçmiş işlem kayıtlarını koru.
delete from public.app_ayarlari
where anahtar = 'seo_anahtar_kelimeler';
