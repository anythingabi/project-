-- One-time administrator bootstrap.
-- Run this in the Supabase SQL editor after you register and verify your account.
--
--   select public.make_first_admin('you@example.com');
--
-- The function removes itself when it succeeds, so it cannot be reused later.

create or replace function public.make_first_admin(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if exists (select 1 from public.administrators) then
    raise exception 'An administrator already exists. Ask an administrator to promote you.';
  end if;

  select id into v_id from public.profiles where lower(email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'No profile found for %. Register and verify the email first.', p_email;
  end if;

  insert into public.administrators (id, title) values (v_id, 'Super Administrator')
  on conflict (id) do nothing;

  update public.profiles set role = 'admin' where id = v_id;

  execute 'drop function public.make_first_admin(text)';
  return 'Administrator created for ' || p_email;
end;
$$;

revoke all on function public.make_first_admin(text) from public, anon, authenticated;
grant execute on function public.make_first_admin(text) to service_role;
