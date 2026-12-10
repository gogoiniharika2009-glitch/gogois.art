-- gogois.art: Reviews + About photo migration
-- Run this once in Supabase Dashboard > SQL Editor.

alter table public.site_settings
  add column if not exists about_image_url text;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(customer_name) between 1 and 60),
  rating integer not null check (rating between 1 and 5),
  review_text text not null check (char_length(review_text) between 1 and 1000),
  is_approved boolean not null default false,
  source text not null default 'customer' check (source in ('customer', 'owner')),
  created_at timestamptz not null default now()
);

alter table public.reviews enable row level security;

-- Visitors can only see approved reviews.
drop policy if exists "Public can read approved reviews" on public.reviews;
create policy "Public can read approved reviews"
on public.reviews for select
to anon, authenticated
using (is_approved = true);

-- Visitors can submit reviews, but cannot approve them or label them as owner reviews.
drop policy if exists "Public can submit pending reviews" on public.reviews;
create policy "Public can submit pending reviews"
on public.reviews for insert
to anon
with check (
  is_approved = false
  and source = 'customer'
  and char_length(customer_name) between 1 and 60
  and char_length(review_text) between 1 and 1000
  and rating between 1 and 5
);

-- Signed-in site owner account can moderate and add owner reviews.
-- IMPORTANT: Disable public sign-ups in Supabase Authentication settings.
drop policy if exists "Signed-in admin can read all reviews" on public.reviews;
create policy "Signed-in admin can read all reviews"
on public.reviews for select
to authenticated
using (true);

drop policy if exists "Signed-in admin can add reviews" on public.reviews;
create policy "Signed-in admin can add reviews"
on public.reviews for insert
to authenticated
with check (true);

drop policy if exists "Signed-in admin can update reviews" on public.reviews;
create policy "Signed-in admin can update reviews"
on public.reviews for update
to authenticated
using (true)
with check (true);

drop policy if exists "Signed-in admin can delete reviews" on public.reviews;
create policy "Signed-in admin can delete reviews"
on public.reviews for delete
to authenticated
using (true);

grant select, insert on public.reviews to anon;
grant select, insert, update, delete on public.reviews to authenticated;
