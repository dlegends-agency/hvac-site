-- Locked previews no longer leak identifying details (permits, bids, customer requests and the daily summary email).
--
-- RUN BY HAND: Supabase > SQL Editor > New query > paste > Run. Nothing runs this automatically. Safe to re-run.
-- Run AFTER schema-contractors.sql, schema-opportunities.sql and schema-revamp.sql (it replaces the my_leads, my_permits, my_bids and
-- queue_opportunity_digests definitions from those files).
--
-- DEPLOY ORDER: deploy the website first (the branch fix/redact-previews), THEN run this file. The website is written to work both
-- before and after this file has been run; it fills in value_range / agency_category itself when the database does not send them.
-- Running this file before the website is deployed also works (the old pages show blank titles/values where the new ones show a lock),
-- but the order above gives no visible gap. Until this file has been run the database still SENDS the locked fields to the browser,
-- so do not leave a long gap.
--
-- What each function now returns for a row the business has NOT unlocked (and is not on Premium, which includes everything):
--   my_permits  source_id (permit number), address, value_usd, description, contractor_name, contact details in people, source_url -> NULL
--               summary -> a generic line built from the kept fields (the stored summary contains the address and exact value)
--               new column value_range: "Under $15k", "$15k–$50k", "$50k–$150k", "$150k–$500k", "$500k+" (NULL when no value is known)
--   my_bids     notice_id, title, solicitation_number, agency, department, office, address, contact details, description, sam_url,
--               info_url -> NULL; summary -> a generic line (the stored summary is built from the title and agency)
--               new column agency_category: "Federal – Defense", "Federal – Civilian" or "Government"
--   my_leads    first_name and last_name -> NULL on every plan until unlocked (Free used to get the first name, Featured the full name);
--               street, unit, phone, email and description stay NULL as before.
--   queue_opportunity_digests  the email highlights no longer carry the bid title or the permit summary (which held the address and the
--               exact value): each highlight is { kind, label, city } with a generic label.
-- Unlocked rows and Premium keep exactly the data they had before.
--
-- my_permits and my_bids gain a column, so they are dropped and re-created; the grants below are the same as before
-- (revoke from public, anon; execute to authenticated). my_leads and queue_opportunity_digests keep their signatures.

-- 0. Helpers ------------------------------------------------------------------------------------------------------
create or replace function public.value_range_text(p_value numeric)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_value is null then null
    when p_value < 15000 then 'Under $15k'
    when p_value < 50000 then '$15k–$50k'
    when p_value < 150000 then '$50k–$150k'
    when p_value < 500000 then '$150k–$500k'
    else '$500k+'
  end;
$$;

create or replace function public.agency_category_text(p_department text, p_agency text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when concat_ws(' ', p_department, p_agency) ~* '(defense|defence|army|navy|air force|marine corps|space force|national guard|dla\M)' then 'Federal – Defense'
    when coalesce(p_department, p_agency) is not null then 'Federal – Civilian'
    else 'Government'
  end;
$$;

-- A one-line description of a locked permit, from fields that are shown anyway. Never the address, number or exact value.
create or replace function public.locked_permit_summary(p_class text, p_type text, p_city text, p_zip text, p_value numeric)
returns text
language sql
immutable
set search_path = public
as $$
  select concat(
    case when p_class in ('residential', 'commercial') then initcap(p_class) || ' ' else '' end,
    'HVAC permit',
    case when nullif(btrim(coalesce(p_type, '')), '') is not null then ' (' || left(btrim(p_type), 60) || ')' else '' end,
    case when p_city is not null then ' in ' || p_city || coalesce(' ' || nullif(btrim(p_zip), ''), '') else '' end,
    case when p_value is not null then ', value ' || public.value_range_text(p_value) else '' end,
    '. Unlock to see the address, permit number and contacts.');
$$;

-- A one-line description of a locked bid. Never the title, notice id, agency or office.
create or replace function public.locked_bid_summary(p_notice_type text, p_set_aside text, p_department text, p_agency text, p_state text, p_due timestamptz)
returns text
language sql
immutable
set search_path = public
as $$
  select concat(
    coalesce(nullif(btrim(coalesce(p_notice_type, '')), ''), 'Notice'),
    ' for HVAC work',
    case when nullif(btrim(coalesce(p_set_aside, '')), '') is not null then ' (' || left(btrim(p_set_aside), 80) || ')' else '' end,
    ', ', lower(public.agency_category_text(p_department, p_agency)), ' agency',
    case when p_state is not null then ', place of performance ' || p_state else '' end,
    case when p_due is not null then ', responses due ' || to_char(p_due at time zone 'America/Chicago', 'Mon FMDD, YYYY') else '' end,
    '. Unlock to see the title, notice number, agency and contacts.');
$$;
revoke all on function public.value_range_text(numeric) from public, anon;
revoke all on function public.agency_category_text(text, text) from public, anon;
revoke all on function public.locked_permit_summary(text, text, text, text, numeric) from public, anon;
revoke all on function public.locked_bid_summary(text, text, text, text, text, timestamptz) from public, anon;
grant execute on function public.value_range_text(numeric) to authenticated, service_role;
grant execute on function public.agency_category_text(text, text) to authenticated, service_role;
grant execute on function public.locked_permit_summary(text, text, text, text, numeric) to authenticated, service_role;
grant execute on function public.locked_bid_summary(text, text, text, text, text, timestamptz) to authenticated, service_role;

-- 1. Customer requests: no part of the name until unlocked, on any plan ------------------------------------------------
create or replace function public.my_leads()
returns table (
  id uuid, created_at timestamptz, assigned_at timestamptz, source text, recipient_count int, unlocked boolean,
  issue text, first_name text, last_name text,
  urgency text, city text, state text, postal_code text, street text, unit text,
  phone text, email text, contact_method text, description text,
  property_type text, property_status text, preferred_contact_time text,
  contractor_status text, contractor_notes text, contacted_at timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select l.id, l.created_at, a.assigned_at, a.source,
         (select count(*)::int from public.lead_assignments x where x.lead_id = l.id),
         (a.unlocked_at is not null or public.is_premium(a.listing_id)),
         l.issue,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.first_name end,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.last_name end,
         l.urgency, l.city,
         l.state, l.postal_code,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.street end,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.unit end,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.phone end,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.email end,
         l.contact_method,
         case when a.unlocked_at is not null or public.is_premium(a.listing_id) then l.description end,
         l.property_type, l.property_status,
         l.preferred_contact_time,
         a.contractor_status, a.contractor_notes, a.contacted_at
  from public.lead_assignments a
  join public.leads l on l.id = a.lead_id
  join public.listing_owners o on o.listing_id = a.listing_id
  where o.user_id = auth.uid() and l.status <> 'spam'
  order by a.assigned_at desc;
$$;
revoke all on function public.my_leads() from public, anon;
grant execute on function public.my_leads() to authenticated;

-- 2. Building permits ------------------------------------------------------------------------------------------------
drop function if exists public.my_permits();
create function public.my_permits()
returns table (
  id uuid, imported_at timestamptz, source text, source_id text, city text, permit_type text, issued_on date, trade text,
  value_usd numeric, property_class text, summary text, description text, address text, zip text, contractor_name text,
  people jsonb, source_url text, unlocked boolean, value_range text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.imported_at, p.source,
         case when u.item_id is not null or pm.yes then p.source_id end,
         p.city, p.permit_type, p.issued_on, p.trade,
         case when u.item_id is not null or pm.yes then p.value_usd end,
         p.property_class,
         case when u.item_id is not null or pm.yes then p.summary
              else public.locked_permit_summary(p.property_class, p.permit_type, p.city, p.zip, p.value_usd) end,
         case when u.item_id is not null or pm.yes then p.description end,
         case when u.item_id is not null or pm.yes then p.address end,
         p.zip,
         case when u.item_id is not null or pm.yes then p.contractor_name end,
         case when u.item_id is not null or pm.yes then p.people
              else (select coalesce(jsonb_agg(jsonb_build_object('role', x -> 'role')), '[]'::jsonb) from jsonb_array_elements(p.people) x) end,
         case when u.item_id is not null or pm.yes then p.source_url end,
         (u.item_id is not null or pm.yes),
         public.value_range_text(p.value_usd)
  from public.listing_owners o
  cross join lateral (select public.is_premium(o.listing_id) as yes) pm
  join public.public_permits p on p.trade = 'HVAC' and public.listing_reaches(o.listing_id, p.city, 'TX', p.zip)
  left join public.opportunity_unlocks u on u.listing_id = o.listing_id and u.kind = 'permit' and u.item_id = p.id
  where o.user_id = auth.uid()
  order by p.issued_on desc nulls last
  limit 1000;
$$;
revoke all on function public.my_permits() from public, anon;
grant execute on function public.my_permits() to authenticated;

-- 3. Government bids -------------------------------------------------------------------------------------------------
drop function if exists public.my_bids();
create function public.my_bids()
returns table (
  id uuid, imported_at timestamptz, notice_id text, title text, solicitation_number text, agency text, department text, office text,
  notice_type text, posted_at timestamptz, response_due timestamptz, set_aside text, set_aside_code text, naics text, psc text,
  relevance text, city text, state text, zip text, address text, contacts jsonb, description text, sam_url text, info_url text,
  summary text, unlocked boolean, agency_category text
)
language sql
stable
security definer
set search_path = public
as $$
  select b.id, b.imported_at,
         case when u.item_id is not null or pm.yes then b.notice_id end,
         case when u.item_id is not null or pm.yes then b.title end,
         case when u.item_id is not null or pm.yes then b.solicitation_number end,
         case when u.item_id is not null or pm.yes then b.agency end,
         case when u.item_id is not null or pm.yes then b.department end,
         case when u.item_id is not null or pm.yes then b.office end,
         b.notice_type, b.posted_at, b.response_due, b.set_aside, b.set_aside_code, b.naics, b.psc,
         b.relevance, b.city, b.state, b.zip,
         case when u.item_id is not null or pm.yes then b.address end,
         case when u.item_id is not null or pm.yes then b.contacts
              else (select coalesce(jsonb_agg(jsonb_build_object('title', x -> 'title')), '[]'::jsonb) from jsonb_array_elements(b.contacts) x) end,
         case when u.item_id is not null or pm.yes then b.description end,
         case when u.item_id is not null or pm.yes then b.sam_url end,
         case when u.item_id is not null or pm.yes then b.info_url end,
         case when u.item_id is not null or pm.yes then b.summary
              else public.locked_bid_summary(b.notice_type, b.set_aside, b.department, b.agency, b.state, b.response_due) end,
         (u.item_id is not null or pm.yes),
         public.agency_category_text(b.department, b.agency)
  from public.listing_owners o
  cross join lateral (select public.is_premium(o.listing_id) as yes) pm
  join public.gov_bids b on public.listing_reaches(o.listing_id, b.city, b.state, b.zip)
  left join public.opportunity_unlocks u on u.listing_id = o.listing_id and u.kind = 'bid' and u.item_id = b.id
  where o.user_id = auth.uid()
  order by b.posted_at desc nulls last
  limit 1000;
$$;
revoke all on function public.my_bids() from public, anon;
grant execute on function public.my_bids() to authenticated;

-- 4. Daily summary email: highlights without the bid title or the permit summary -----------------------------------------
create or replace function public.queue_opportunity_digests()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_since timestamptz;
  v_permits int;
  v_bids int;
  v_high jsonb;
  n int := 0;
begin
  for r in
    select o.listing_id
    from public.listing_owners o
    join public.listings li on li.id = o.listing_id
    where o.notify_email and li.status = 'published'
  loop
    -- A first summary looks back a week; after that it counts from the previous summary.
    select coalesce(max(d.created_at), now() - interval '7 days') into v_since from public.opportunity_digests d where d.listing_id = r.listing_id;

    select count(*)::int into v_permits from public.public_permits p
     where p.trade = 'HVAC' and p.imported_at > v_since and public.listing_reaches(r.listing_id, p.city, 'TX', p.zip);
    select count(*)::int into v_bids from public.gov_bids b
     where b.imported_at > v_since and public.listing_reaches(r.listing_id, b.city, b.state, b.zip);
    continue when v_permits + v_bids = 0;

    select coalesce(jsonb_agg(x.h order by x.t desc), '[]'::jsonb) into v_high from (
      select * from (
        select jsonb_build_object('kind', 'bid',
                 'label', concat(coalesce(nullif(b.notice_type, ''), 'Notice'), ' for HVAC work, ', lower(public.agency_category_text(b.department, b.agency)), ' agency',
                                 case when b.response_due is not null then ', due ' || to_char(b.response_due at time zone 'America/Chicago', 'Mon FMDD') else '' end),
                 'city', b.city) as h, b.imported_at as t
          from public.gov_bids b where b.imported_at > v_since and public.listing_reaches(r.listing_id, b.city, b.state, b.zip)
        union all
        select jsonb_build_object('kind', 'permit',
                 'label', concat(case when p.property_class in ('residential', 'commercial') then initcap(p.property_class) || ' ' else '' end, 'HVAC permit',
                                 case when p.value_usd is not null then ', ' || public.value_range_text(p.value_usd) else '' end),
                 'city', p.city), p.imported_at
          from public.public_permits p where p.trade = 'HVAC' and p.imported_at > v_since and public.listing_reaches(r.listing_id, p.city, 'TX', p.zip)
      ) y order by t desc limit 3
    ) x;

    insert into public.opportunity_digests (listing_id, since, permits, bids, highlights) values (r.listing_id, v_since, v_permits, v_bids, v_high);
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.queue_opportunity_digests() from public, anon, authenticated;
grant execute on function public.queue_opportunity_digests() to service_role;
