-- Lets a signed-in user check whether they are an admin (used by /admin). Exposes only their own row.
create policy admins_self_read on public.admins for select using (user_id = auth.uid());
