-- Server-side settings (for example the Vercel deploy hook URL). Row values are NOT stored in the repo.
create table if not exists public.private_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.private_settings enable row level security;
-- No policies: only the service role (edge functions) can read or write this table.
revoke all on public.private_settings from anon, authenticated;
