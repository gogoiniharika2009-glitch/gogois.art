-- Customer order requests and owner-only order management.
-- No online payment processing is enabled by this migration.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  artwork_id text,
  artwork_title text not null,
  unit_price numeric(12,2),
  quantity integer not null default 1 check (quantity between 1 and 20),
  total_amount numeric(12,2),
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  phone text not null check (char_length(phone) between 3 and 30),
  email text,
  address text not null check (char_length(address) between 1 and 700),
  city text not null check (char_length(city) between 1 and 100),
  postal_code text not null check (char_length(postal_code) between 1 and 12),
  notes text,
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','cod')),
  order_status text not null default 'new' check (order_status in ('new','confirmed','processing','shipped','completed','cancelled')),
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

drop policy if exists "Public can submit order requests" on public.orders;
create policy "Public can submit order requests"
on public.orders for insert
to anon, authenticated
with check (
  payment_status = 'unpaid'
  and order_status = 'new'
  and quantity between 1 and 20
  and char_length(customer_name) between 1 and 100
  and char_length(phone) between 3 and 30
  and char_length(address) between 1 and 700
  and char_length(city) between 1 and 100
  and char_length(postal_code) between 1 and 12
);

drop policy if exists "Site admin can read orders" on public.orders;
create policy "Site admin can read orders"
on public.orders for select
to authenticated
using (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
);

drop policy if exists "Site admin can update orders" on public.orders;
create policy "Site admin can update orders"
on public.orders for update
to authenticated
using (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
)
with check (
  exists (select 1 from public.admin_users au where au.user_id = auth.uid())
);

grant insert on public.orders to anon, authenticated;
grant select, update on public.orders to authenticated;
