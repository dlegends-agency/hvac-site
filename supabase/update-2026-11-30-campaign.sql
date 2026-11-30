-- Email campaigns to unclaimed businesses. The site builds the list and handles unsubscribes; an outreach tool does the sending.
-- Run AFTER schema-directory.sql and schema-contractors.sql. Supabase: SQL Editor > New query > paste > Run. Safe to re-run.

create table if not exists public.email_suppressions (
  email      text primary key check (email = lower(email)),
  reason     text not null default 'unsubscribed',
  created_at timestamptz not null default now()
);
create table if not exists public.campaign_recipients (
  id          uuid primary key default gen_random_uuid(),
  campaign    text not null check (char_length(campaign) between 1 and 60),
  email       text not null check (email = lower(email)),
  listing_id  uuid references public.listings (id) on delete set null,
  token       uuid not null unique default gen_random_uuid(),   -- the unsubscribe link
  exported_at timestamptz not null default now(),
  unique (campaign, email)
);
alter table public.email_suppressions enable row level security;
alter table public.campaign_recipients enable row level security;
revoke all on public.email_suppressions, public.campaign_recipients from anon, authenticated;
grant select on public.email_suppressions, public.campaign_recipients to authenticated;
drop policy if exists "Admins read suppressions" on public.email_suppressions;
create policy "Admins read suppressions" on public.email_suppressions for select to authenticated using (public.is_admin());
drop policy if exists "Admins read campaign recipients" on public.campaign_recipients;
create policy "Admins read campaign recipients" on public.campaign_recipients for select to authenticated using (public.is_admin());

-- Who can still be written to: published, unclaimed, one usable email address each, not unsubscribed, not already in this campaign.
create or replace function public.campaign_eligible(p_campaign text, p_city text default null)
returns table (email text, listing_id uuid)
language sql stable security definer set search_path = public as $$
  select distinct on (lower(btrim(l.email))) lower(btrim(l.email)), l.id
    from public.listings l
   where l.status = 'published'
     and btrim(coalesce(l.email, '')) ~* '^[^@\s,;<>]+@[^@\s,;<>]+\.[a-z]{2,}$'
     and (nullif(btrim(p_city), '') is null or lower(btrim(l.city)) = lower(btrim(p_city)))
     and not exists (select 1 from public.listing_owners o join public.listings own on own.id = o.listing_id where lower(btrim(own.email)) = lower(btrim(l.email)))
     and not exists (select 1 from public.listing_owners o where o.listing_id = l.id)
     and not exists (select 1 from public.email_suppressions s where s.email = lower(btrim(l.email)))
     and not exists (select 1 from public.campaign_recipients r where r.campaign = p_campaign and r.email = lower(btrim(l.email)))
   order by lower(btrim(l.email)), l.created_at
$$;
revoke all on function public.campaign_eligible(text, text) from public, anon, authenticated;

create or replace function public.admin_campaign_counts(p_campaign text, p_city text default null)
returns json
language sql stable security definer set search_path = public as $$
  select case when public.is_admin() then json_build_object(
    'waiting', (select count(*) from public.campaign_eligible(p_campaign, p_city)),
    'exported', (select count(*) from public.campaign_recipients r where r.campaign = p_campaign),
    'unsubscribed', (select count(*) from public.email_suppressions)) end
$$;

-- Takes the next batch and records it, so nobody is exported twice for the same campaign.
create or replace function public.admin_campaign_export(p_campaign text, p_limit int default 100, p_city text default null)
returns table (email text, business_name text, city text, slug text, token uuid)
language sql volatile security definer set search_path = public as $$
  with batch as (
    select e.email, e.listing_id from public.campaign_eligible(p_campaign, p_city) e
     where public.is_admin() limit least(greatest(p_limit, 0), 1000)
  ), saved as (
    insert into public.campaign_recipients (campaign, email, listing_id)
    select p_campaign, b.email, b.listing_id from batch b
    on conflict do nothing
    returning campaign_recipients.email, campaign_recipients.listing_id, campaign_recipients.token
  )
  select s.email, l.business_name, l.city, l.slug, s.token from saved s join public.listings l on l.id = s.listing_id
$$;

-- Replies saying "stop", bounces, complaints reported by the sending tool.
create or replace function public.admin_suppress_emails(p_emails text[])
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  insert into public.email_suppressions (email, reason)
  select distinct lower(btrim(e)), 'added by admin' from unnest(p_emails) e where e ~ '@'
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- The link in the email. Anyone holding the token may stop mail to that one address; it reveals nothing.
create or replace function public.unsubscribe_email(p_token uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  select r.email into v_email from public.campaign_recipients r where r.token = p_token;
  if v_email is null then return false; end if;
  insert into public.email_suppressions (email) values (v_email) on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.admin_campaign_counts(text, text), public.admin_campaign_export(text, int, text), public.admin_suppress_emails(text[]), public.unsubscribe_email(uuid) from public, anon;
grant execute on function public.admin_campaign_counts(text, text), public.admin_campaign_export(text, int, text), public.admin_suppress_emails(text[]) to authenticated;
grant execute on function public.unsubscribe_email(uuid) to anon, authenticated;
