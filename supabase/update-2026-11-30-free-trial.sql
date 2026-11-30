-- 15-day Featured trial and one free permit/bid unlock for newly approved contractors. Run AFTER schema-profiles.sql,
-- schema-opportunities.sql and schema-revamp.sql. Supabase: SQL Editor > New query > paste > Run. Safe to re-run.
--
--   * Starts when an admin approves a claim (a listing_owners row appears), whether the contractor claimed a listing or added one.
--   * Featured for 15 days. When it ends the listing is treated as Free again by itself (plan_until); nothing is charged.
--   * One trial per listing and per login, ever. A listing that already has a paid plan or a subscription gets none.
--   * One free unlock of a building permit or government bid that reaches the business. It stays available until used.
--   * Contractors who were approved before this file was run are not changed.

create table if not exists public.listing_trials (
  listing_id       uuid primary key references public.listings (id) on delete cascade,
  user_id          uuid unique references auth.users (id) on delete set null,
  started_at       timestamptz not null default now(),
  ends_at          timestamptz not null,
  free_unlock_kind text check (free_unlock_kind in ('permit', 'bid')),
  free_unlock_item uuid,
  free_unlock_at   timestamptz
);
alter table public.listing_trials enable row level security;
revoke all on public.listing_trials from anon, authenticated;
grant select on public.listing_trials to authenticated;
drop policy if exists "Admins read trials" on public.listing_trials;
create policy "Admins read trials" on public.listing_trials for select to authenticated using (public.is_admin());
drop policy if exists "Owners read own trial" on public.listing_trials;
create policy "Owners read own trial" on public.listing_trials for select to authenticated
  using (exists (select 1 from public.listing_owners o where o.listing_id = listing_trials.listing_id and o.user_id = auth.uid()));

create or replace function public.start_listing_trial()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ends timestamptz := now() + interval '15 days';
begin
  if exists (select 1 from public.listing_trials t where t.listing_id = new.listing_id or t.user_id = new.user_id)
     or exists (select 1 from public.listings l where l.id = new.listing_id and l.plan = 'featured' and (l.plan_until is null or l.plan_until > now()))
     or exists (select 1 from public.listing_billing b where b.listing_id = new.listing_id and b.status in ('active', 'trialing', 'past_due')) then
    return new;
  end if;
  insert into public.listing_trials (listing_id, user_id, ends_at) values (new.listing_id, new.user_id, v_ends);
  update public.listings set plan = 'featured', plan_until = v_ends, premium = false where id = new.listing_id;
  return new;
end;
$$;
revoke all on function public.start_listing_trial() from public, anon, authenticated;
drop trigger if exists listing_owners_trial on public.listing_owners;
create trigger listing_owners_trial after insert on public.listing_owners for each row execute function public.start_listing_trial();

-- The signed-in contractor spends their one free unlock. The same area rule as a paid unlock; the row lock makes a double click safe.
create or replace function public.claim_free_unlock(p_kind text, p_item uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.listing_trials;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select tr.* into t from public.listing_trials tr
    join public.listing_owners o on o.listing_id = tr.listing_id
   where o.user_id = auth.uid() and tr.user_id = auth.uid()
   for update of tr;
  if not found or t.free_unlock_at is not null then raise exception 'You have no free unlock left'; end if;
  if p_kind is null or p_kind not in ('permit', 'bid') or not public.opportunity_reaches(p_kind, p_item, t.listing_id) then
    raise exception 'That lead was not sent to you';
  end if;
  insert into public.opportunity_unlocks (listing_id, kind, item_id, unlock_cents, unlock_ref)
  values (t.listing_id, p_kind, p_item, 0, 'free-trial')
  on conflict do nothing;
  if not found then raise exception 'Already unlocked'; end if;
  update public.listing_trials set free_unlock_kind = p_kind, free_unlock_item = p_item, free_unlock_at = now() where listing_id = t.listing_id;
  return true;
end;
$$;
revoke all on function public.claim_free_unlock(text, uuid) from public, anon;
grant execute on function public.claim_free_unlock(text, uuid) to authenticated;
