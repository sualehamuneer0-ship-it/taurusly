create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 60),
  rating int not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) between 5 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists product_reviews_product_status_idx on public.product_reviews(product_id, status);
alter table public.product_reviews enable row level security;
create policy "public reads approved reviews" on public.product_reviews for select to anon, authenticated using (status = 'approved');
create policy "admins manage reviews" on public.product_reviews for all to authenticated using (public.is_admin()) with check (public.is_admin());
