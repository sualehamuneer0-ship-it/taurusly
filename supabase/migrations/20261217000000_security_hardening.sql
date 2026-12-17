-- Security hardening: per-visitor rate limits, newsletter guard, trimmed table privileges.

-- 1) Rate-limit counters. Only the service role (edge functions) and the guard trigger can touch them.
create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  n int not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.rl_hit(p_key text, p_limit int, p_window int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window);
  c int;
begin
  insert into public.rate_limits (key, window_start, n) values (p_key, w, 1)
  on conflict (key, window_start) do update set n = public.rate_limits.n + 1
  returning n into c;
  if random() < 0.02 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;
  return c <= p_limit;
end
$$;
revoke all on function public.rl_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rl_hit(text, int, int) to service_role;

-- 2) Newsletter: valid address, and at most 5 sign-ups per visitor per hour.
create or replace function public.newsletter_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hdr text := current_setting('request.headers', true);
  ip text := coalesce(nullif(trim(split_part(coalesce((case when hdr is null or hdr = '' then null else hdr::json ->> 'x-forwarded-for' end), ''), ',', 1)), ''), 'unknown');
begin
  if new.email is null or length(new.email) > 254 or new.email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email';
  end if;
  if not public.rl_hit('nl:' || ip, 5, 3600) then
    raise exception 'too many requests';
  end if;
  return new;
end
$$;
revoke all on function public.newsletter_guard() from public, anon, authenticated;
drop trigger if exists newsletter_guard on public.newsletter_subscribers;
create trigger newsletter_guard before insert on public.newsletter_subscribers
  for each row execute function public.newsletter_guard();

-- 3) Least privilege. RLS already blocks these, this removes the dangerous grants as a second layer.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on all tables in schema public from anon;
grant insert on public.newsletter_subscribers to anon;
revoke select on public.admins, public.chat_logs, public.orders, public.order_items from anon;
