-- Campaigns: pick which businesses to email, and a log of what happened to each message.
-- Run AFTER update-2026-11-30-campaign.sql. Supabase: SQL Editor > New query > paste > Run. Safe to re-run.
-- The site does not send the mail, so "delivered", "bounced" and "replied" come from the sending tool's report (uploaded in
-- Admin > Campaigns). Link clicks, unsubscribes and claims are recorded by the site itself.

alter table public.campaign_recipients add column if not exists status text check (status in ('sent', 'delivered', 'opened', 'clicked', 'replied', 'bounced', 'complained', 'unsubscribed'));
alter table public.campaign_recipients add column if not exists status_at timestamptz;
alter table public.campaign_recipients add column if not exists clicked_at timestamptz;

-- The businesses that can still be picked (one per email address).
create or replace function public.admin_campaign_list(p_campaign text, p_city text default null, p_search text default null)
returns table (email text, business_name text, city text, source text)
language sql stable security definer set search_path = public as $$
  select e.email, l.business_name, l.city, l.source
    from public.campaign_eligible(p_campaign, p_city) e join public.listings l on l.id = e.listing_id
   where public.is_admin()
     and (nullif(btrim(p_search), '') is null or strpos(lower(l.business_name || ' ' || e.email), lower(btrim(p_search))) > 0)
   order by l.business_name
   limit 1000
$$;

-- Records the picked businesses and returns what the email needs. Anyone not eligible (any more) is silently left out.
create or replace function public.admin_campaign_export_selected(p_campaign text, p_emails text[])
returns table (id uuid, email text, business_name text, city text, slug text, token uuid)
language sql volatile security definer set search_path = public as $$
  with batch as (
    select e.email, e.listing_id from public.campaign_eligible(p_campaign) e
     where public.is_admin() and e.email = any (p_emails) limit 1000
  ), saved as (
    insert into public.campaign_recipients (campaign, email, listing_id)
    select p_campaign, b.email, b.listing_id from batch b
    on conflict do nothing
    returning campaign_recipients.id, campaign_recipients.email, campaign_recipients.listing_id, campaign_recipients.token
  )
  select s.id, s.email, l.business_name, l.city, l.slug, s.token from saved s join public.listings l on l.id = s.listing_id
$$;

create or replace function public.admin_campaign_log(p_campaign text, p_offset int default 0)
returns table (id uuid, email text, business_name text, city text, listing_id uuid, exported_at timestamptz,
               status text, status_at timestamptz, clicked_at timestamptz, unsubscribed boolean, claimed boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.email, l.business_name, l.city, r.listing_id, r.exported_at, r.status, r.status_at, r.clicked_at,
         exists (select 1 from public.email_suppressions s where s.email = r.email),
         exists (select 1 from public.listing_owners o where o.listing_id = r.listing_id)
    from public.campaign_recipients r left join public.listings l on l.id = r.listing_id
   where public.is_admin() and r.campaign = p_campaign
   order by r.exported_at desc, r.id
   limit 1000 offset greatest(p_offset, 0)
$$;

-- p_rows: [{"email": "...", "status": "delivered"}], from the sending tool. Bounces, complaints and unsubscribes are never emailed again.
create or replace function public.admin_campaign_results(p_campaign text, p_rows jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  with incoming as (
    select distinct on (lower(btrim(x.email))) lower(btrim(x.email)) as email, x.status
      from jsonb_to_recordset(p_rows) as x(email text, status text)
     where x.status in ('sent', 'delivered', 'opened', 'clicked', 'replied', 'bounced', 'complained', 'unsubscribed')
  ), stop as (
    insert into public.email_suppressions (email, reason)
    select i.email, i.status from incoming i
      join public.campaign_recipients r on r.campaign = p_campaign and r.email = i.email
     where i.status in ('bounced', 'complained', 'unsubscribed')
    on conflict do nothing
  )
  update public.campaign_recipients r set status = i.status, status_at = now()
    from incoming i where r.campaign = p_campaign and r.email = i.email;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- A link in the email was opened in a browser. Mail security scanners can do this too, so treat it as a hint.
create or replace function public.campaign_click(p_id uuid)
returns void
language sql volatile security definer set search_path = public as $$
  update public.campaign_recipients set clicked_at = coalesce(clicked_at, now()) where id = p_id
$$;

revoke all on function public.admin_campaign_list(text, text, text), public.admin_campaign_export_selected(text, text[]), public.admin_campaign_log(text, int), public.admin_campaign_results(text, jsonb) from public, anon;
grant execute on function public.admin_campaign_list(text, text, text), public.admin_campaign_export_selected(text, text[]), public.admin_campaign_log(text, int), public.admin_campaign_results(text, jsonb) to authenticated;
revoke all on function public.campaign_click(uuid) from public;
grant execute on function public.campaign_click(uuid) to anon, authenticated;
