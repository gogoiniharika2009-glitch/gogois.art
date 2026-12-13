alter table public.site_settings
  add column if not exists announcement_image_url text not null default '';
