-- Admin team: roles (Admin, Super Admin), a team list, and the first accounts. Run AFTER schema.sql.
-- Supabase: SQL Editor > New query > paste > Run. Safe to re-run.
--   Admin        can use the whole admin area and see the team.
--   Super Admin  can also add, promote, demote and remove admins, and create accounts (Admin > Team).
-- Nobody can change their own role, and the last Super Admin can never be removed or demoted.

alter table public.admin_users add column if not exists role text not null default 'admin' check (role in ('admin', 'super_admin'));
alter table public.admin_users add column if not exists created_at timestamptz not null default now();
alter table public.admin_users add column if not exists added_by uuid references auth.users (id) on delete set null;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid() and role = 'super_admin')
$$;
revoke all on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;

create or replace function public.guard_last_super_admin()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'super_admin' and (tg_op = 'DELETE' or new.role <> 'super_admin')
     and not exists (select 1 from public.admin_users where role = 'super_admin' and user_id <> old.user_id) then
    raise exception 'There must always be at least one Super Admin';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
drop trigger if exists admin_users_keep_super on public.admin_users;
create trigger admin_users_keep_super before update or delete on public.admin_users for each row execute function public.guard_last_super_admin();

-- Everyone on the admin team (any admin may look).
create or replace function public.admin_team()
returns table (user_id uuid, email text, role text, created_at timestamptz, last_sign_in_at timestamptz, is_you boolean)
language sql stable security definer set search_path = public, auth as $$
  select a.user_id, u.email::text, a.role, a.created_at, u.last_sign_in_at, a.user_id = auth.uid()
    from public.admin_users a join auth.users u on u.id = a.user_id
   where public.is_admin()
   order by (a.role = 'super_admin') desc, u.email
$$;
revoke all on function public.admin_team() from public, anon;
grant execute on function public.admin_team() to authenticated;

-- p_role: 'admin', 'super_admin', or 'remove' (takes admin access away; the account itself stays).
create or replace function public.super_set_role(p_user uuid, p_role text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Super Admins only' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role'; end if;
  if p_role = 'remove' then
    delete from public.admin_users where user_id = p_user;
  elsif p_role in ('admin', 'super_admin') then
    update public.admin_users set role = p_role where user_id = p_user;
  else
    raise exception 'Unknown role';
  end if;
  if not found then raise exception 'That person is not on the admin team'; end if;
end;
$$;

-- Gives an existing account admin access (the person must already have signed up or been created).
create or replace function public.super_grant_by_email(p_email text, p_role text default 'admin')
returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_id uuid;
begin
  if not public.is_super_admin() then raise exception 'Super Admins only' using errcode = '42501'; end if;
  if p_role not in ('admin', 'super_admin') then raise exception 'Unknown role'; end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(p_email));
  if v_id is null then raise exception 'No account with that email yet. Create the account first.'; end if;
  if v_id = auth.uid() then raise exception 'You cannot change your own role'; end if;
  insert into public.admin_users (user_id, role, added_by) values (v_id, p_role, auth.uid())
  on conflict (user_id) do update set role = excluded.role;
end;
$$;
revoke all on function public.super_set_role(uuid, text), public.super_grant_by_email(text, text) from public, anon;
grant execute on function public.super_set_role(uuid, text), public.super_grant_by_email(text, text) to authenticated;

-- The first accounts. An account must exist first (Authentication > Users > Add user); if one is missing this says so. Re-run after creating it.
do $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = 'team@digitallegendsagency.com';
  if v is null then raise notice 'team@digitallegendsagency.com has no account yet: add it under Authentication > Users, then run this file again.';
  else insert into public.admin_users (user_id, role) values (v, 'super_admin') on conflict (user_id) do update set role = 'super_admin'; end if;

  select id into v from auth.users where lower(email) = 'jarvisdigitallegends@agentmail.to';
  if v is null then raise notice 'jarvisdigitallegends@agentmail.to has no account yet.';
  else insert into public.admin_users (user_id, role) values (v, 'admin') on conflict (user_id) do nothing; end if;
end $$;
