-- Taurusly storefront schema
create extension if not exists pgcrypto;

-- ───────────── helpers ─────────────
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- no policies: only the service role / SQL editor can manage admins.

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- ───────────── catalog ─────────────
create table public.products (
  id          text primary key,                       -- slug, e.g. 'la-black'
  name        text not null,
  type        text,
  kind        text,
  description text,
  price       numeric(10,2) not null check (price >= 0),
  currency    text not null default 'USD' check (currency in ('USD','PKR')),
  sizes       text[] not null default '{}',
  colors      jsonb  not null default '{}',
  spec        jsonb  not null default '{}',           -- 3D/preview rendering data used by the storefront
  images      jsonb  not null default '{}',           -- {main, side, back}: relative path or storage URL
  collection  text   not null default 'catalog',
  sort_order  int    not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ───────────── orders ─────────────
create sequence public.order_no_seq start 1001;
create type public.order_status as enum ('pending','confirmed','shipped','delivered','cancelled');

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       text not null unique default ('TL-' || nextval('public.order_no_seq')),
  user_id        uuid references auth.users(id) on delete set null,
  customer_name  text not null check (char_length(customer_name) between 2 and 100),
  email          text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone          text not null check (char_length(phone) between 7 and 25),
  address        text not null check (char_length(address) between 5 and 300),
  city           text not null check (char_length(city) between 2 and 80),
  notes          text check (char_length(notes) <= 500),
  currency       text not null check (currency in ('USD','PKR')),
  subtotal       numeric(12,2) not null,
  shipping_fee   numeric(12,2) not null default 0,
  total          numeric(12,2) not null,
  payment_method text not null default 'cod' check (payment_method in ('cod','bank_transfer','card')),
  status         public.order_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index orders_email_idx on public.orders (lower(email));
create index orders_created_idx on public.orders (created_at desc);
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

create table public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders(id) on delete cascade,
  product_id    text references public.products(id) on delete set null,
  name          text not null,
  size          text not null,
  color         text,
  qty           int  not null check (qty between 1 and 20),
  unit_price    numeric(10,2) not null,
  customization jsonb                                   -- colours / artwork placement chosen in the customiser
);
create index order_items_order_idx on public.order_items (order_id);

-- ───────────── newsletter + chat log ─────────────
create table public.newsletter_subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  created_at timestamptz not null default now()
);
create or replace function public.lower_email() returns trigger
language plpgsql as $$ begin new.email = lower(trim(new.email)); return new; end $$;
create trigger newsletter_lower before insert on public.newsletter_subscribers
  for each row execute function public.lower_email();

create table public.chat_logs (
  id         bigint generated always as identity primary key,
  question   text not null,
  reply      text,
  created_at timestamptz not null default now()
);

-- ───────────── row level security ─────────────
alter table public.products               enable row level security;
alter table public.orders                 enable row level security;
alter table public.order_items            enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.chat_logs              enable row level security;

-- products: public read of active items, admin full control
create policy products_read   on public.products for select using (is_active or public.is_admin());
create policy products_admin  on public.products for all    using (public.is_admin()) with check (public.is_admin());

-- orders: created ONLY by the create-order edge function (service role, bypasses RLS) so prices can't be forged.
create policy orders_own_read   on public.orders for select using (user_id = auth.uid() or public.is_admin());
create policy orders_admin_upd  on public.orders for update using (public.is_admin()) with check (public.is_admin());
create policy items_own_read    on public.order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));

-- newsletter: anyone may subscribe, only admins can read
create policy newsletter_insert on public.newsletter_subscribers for insert to anon, authenticated with check (true);
create policy newsletter_admin  on public.newsletter_subscribers for select using (public.is_admin());

-- chat log: written by the edge function, read by admins
create policy chat_admin on public.chat_logs for select using (public.is_admin());

grant select on public.products to anon, authenticated;
grant insert on public.newsletter_subscribers to anon, authenticated;

-- ───────────── storage ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy product_images_read  on storage.objects for select using (bucket_id = 'product-images');
create policy product_images_admin on storage.objects for all
  using (bucket_id = 'product-images' and public.is_admin())
  with check (bucket_id = 'product-images' and public.is_admin());
