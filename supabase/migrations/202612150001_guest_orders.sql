-- Gogoi's store ordering foundation
-- Additive migration: creates new order tables and a guest checkout RPC.
-- Does not alter or delete existing artworks, reviews, site_settings, or admin_users rows.

create sequence if not exists public.gogois_order_number_seq;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique default (
    'GOG-' || to_char(now(), 'YYMMDD') || '-' ||
    lpad(nextval('public.gogois_order_number_seq')::text, 5, '0')
  ),
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 100),
  phone text not null check (char_length(trim(phone)) between 7 and 25),
  address text not null check (char_length(trim(address)) between 5 and 500),
  pincode text not null check (char_length(trim(pincode)) between 4 and 12),
  customer_note text not null default '' check (char_length(customer_note) <= 1000),
  subtotal numeric(10,2) not null check (subtotal >= 0),
  delivery_charge numeric(10,2) not null default 0 check (delivery_charge >= 0),
  final_amount numeric(10,2) check (final_amount is null or final_amount >= 0),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'refunded')),
  order_status text not null default 'new'
    check (order_status in ('new', 'confirmed', 'preparing', 'shipped', 'completed', 'cancelled')),
  payment_method text not null default 'manual_upi'
    check (payment_method in ('manual_upi', 'other_agreed')),
  admin_note text not null default '' check (char_length(admin_note) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  artwork_id uuid references public.artworks(id) on delete set null,
  artwork_title text not null,
  image_url text,
  unit_price numeric(10,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total numeric(10,2) not null check (line_total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(order_status, payment_status);
create index if not exists order_items_order_id_idx on public.order_items(order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Only users explicitly listed in admin_users can view or manage orders.
drop policy if exists "Admins can manage orders" on public.orders;
create policy "Admins can manage orders"
on public.orders for all
to authenticated
using (exists (
  select 1 from public.admin_users au where au.user_id = auth.uid()
))
with check (exists (
  select 1 from public.admin_users au where au.user_id = auth.uid()
));

drop policy if exists "Admins can manage order items" on public.order_items;
create policy "Admins can manage order items"
on public.order_items for all
to authenticated
using (exists (
  select 1 from public.admin_users au
  join public.orders o on o.id = order_items.order_id
  where au.user_id = auth.uid()
))
with check (exists (
  select 1 from public.admin_users au
  join public.orders o on o.id = order_items.order_id
  where au.user_id = auth.uid()
));

grant select, update, delete on public.orders to authenticated;
grant select, insert, update, delete on public.order_items to authenticated;
grant usage, select on sequence public.gogois_order_number_seq to authenticated;

-- Guest checkout creates an order from published artwork IDs and current DB prices.
-- The browser cannot set prices, payment status, order status, or admin notes.
create or replace function public.submit_gogois_order(
  p_customer_name text,
  p_phone text,
  p_address text,
  p_pincode text,
  p_customer_note text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_order_code text;
  v_subtotal numeric(10,2) := 0;
  v_item record;
  v_artwork public.artworks%rowtype;
  v_quantity integer;
begin
  if char_length(trim(coalesce(p_customer_name, ''))) not between 1 and 100 then
    raise exception 'Please enter a valid name.';
  end if;
  if char_length(trim(coalesce(p_phone, ''))) not between 7 and 25 then
    raise exception 'Please enter a valid phone number.';
  end if;
  if char_length(trim(coalesce(p_address, ''))) not between 5 and 500 then
    raise exception 'Please enter a complete delivery address.';
  end if;
  if char_length(trim(coalesce(p_pincode, ''))) not between 4 and 12 then
    raise exception 'Please enter a valid PIN code.';
  end if;
  if char_length(coalesce(p_customer_note, '')) > 1000 then
    raise exception 'The note is too long.';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Your cart is empty or contains too many items.';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item.value->>'artwork_id', '') = '' then
      raise exception 'An item in your cart is invalid.';
    end if;
    begin
      v_quantity := (v_item.value->>'quantity')::integer;
    exception when others then
      raise exception 'An item quantity is invalid.';
    end;
    if v_quantity not between 1 and 50 then
      raise exception 'Item quantity must be between 1 and 50.';
    end if;

    select * into v_artwork
    from public.artworks
    where id = (v_item.value->>'artwork_id')::uuid
      and is_published = true
    for share;

    if not found or v_artwork.price is null or v_artwork.price < 0 then
      raise exception 'One of the selected items is no longer available.';
    end if;
    v_subtotal := v_subtotal + (v_artwork.price * v_quantity);
  end loop;

  insert into public.orders (
    customer_name, phone, address, pincode, customer_note, subtotal
  ) values (
    trim(p_customer_name), trim(p_phone), trim(p_address), trim(p_pincode),
    coalesce(p_customer_note, ''), v_subtotal
  )
  returning id, order_code into v_order_id, v_order_code;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_quantity := (v_item.value->>'quantity')::integer;
    select * into v_artwork
    from public.artworks
    where id = (v_item.value->>'artwork_id')::uuid
      and is_published = true;

    insert into public.order_items (
      order_id, artwork_id, artwork_title, image_url,
      unit_price, quantity, line_total
    ) values (
      v_order_id, v_artwork.id, v_artwork.title, v_artwork.image_url,
      v_artwork.price, v_quantity, v_artwork.price * v_quantity
    );
  end loop;

  return jsonb_build_object(
    'order_code', v_order_code,
    'subtotal', v_subtotal,
    'payment_status', 'pending',
    'order_status', 'new'
  );
end;
$$;

revoke all on function public.submit_gogois_order(text, text, text, text, text, jsonb) from public;
grant execute on function public.submit_gogois_order(text, text, text, text, text, jsonb) to anon, authenticated;
