alter table public.site_settings
  add column if not exists announcement_title text not null default '',
  add column if not exists announcement_message text not null default '',
  add column if not exists announcement_enabled boolean not null default false;
