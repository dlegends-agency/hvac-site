-- Automated Google review requests and customer re-engagement for contractors (paid plans).
-- Run AFTER schema-contractors.sql, schema-projects.sql and update-2026-11-30-campaign.sql. Supabase: SQL Editor > New query > paste > Run.
-- Safe to re-run.
--   contractor_customers  a business's own customers (typed in, imported, or taken from a completed project)
--   review_settings       whether and how a review request goes out when a project is marked completed
--   contractor_campaigns  an email or text a business sends to some of its customers
--   outbound_messages     the queue and the log; /api/reviews/send sends it
--   contact_optouts       addresses that said stop to one business (kept even if the customer is deleted and added again)
-- Rules enforced here, not in the browser: paid plan; texts only to customers who agreed; opt-outs; monthly limits; at most one review
-- request per customer in 90 days and one campaign in 7 days; texts only during Texas calling hours.

-- 1. Tables --------------------------------------------------------------------------------------------------------
create table if not exists public.contractor_customers (
  id             uuid primary key default gen_random_uuid(),
  listing_id     uuid not null references public.listings (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 120),
  email          text check (char_length(email) <= 200),
  phone          text check (phone ~ '^\+1[2-9][0-9]{9}$'),
  source         text not null default 'manual' check (source in ('manual', 'import', 'project')),
  marketing_ok   boolean not null default true,
  sms_consent_at timestamptz,
  last_job_on    date,
  created_at     timestamptz not null default now(),
  check (email is not null or phone is not null)
);
create unique index if not exists contractor_customers_email_uniq on public.contractor_customers (listing_id, email) where email is not null;
create unique index if not exists contractor_customers_phone_uniq on public.contractor_customers (listing_id, phone) where phone is not null;

create table if not exists public.review_settings (
  listing_id    uuid primary key references public.listings (id) on delete cascade,
  auto_request  boolean not null default false,
  delay_hours   int not null default 24 check (delay_hours between 0 and 336),
  use_email     boolean not null default true,
  use_sms       boolean not null default false,
  email_subject text check (char_length(email_subject) <= 150),
  email_body    text check (char_length(email_body) <= 2000),
  sms_body      text check (char_length(sms_body) <= 300),
  reminder      boolean not null default false,
  reminder_days int not null default 4 check (reminder_days between 2 and 14)
);

create table if not exists public.contractor_campaigns (
  id         uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  channel    text not null check (channel in ('email', 'sms')),
  subject    text check (char_length(subject) <= 150),
  body       text not null check (char_length(body) between 1 and 2000),
  send_at    timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.outbound_messages (
  id          uuid primary key default gen_random_uuid(),
  listing_id  uuid not null references public.listings (id) on delete cascade,
  customer_id uuid not null references public.contractor_customers (id) on delete cascade,
  campaign_id uuid references public.contractor_campaigns (id) on delete cascade,
  kind        text not null check (kind in ('review', 'reminder', 'campaign')),
  channel     text not null check (channel in ('email', 'sms')),
  subject     text,
  body        text,
  source_key  text,
  token       uuid not null unique default gen_random_uuid(),  -- the review link and the unsubscribe link
  status      text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped', 'cancelled')),
  send_after  timestamptz not null default now(),
  claimed_at  timestamptz,
  sent_at     timestamptz,
  clicked_at  timestamptz,
  attempts    int not null default 0,
  error       text,
  created_at  timestamptz not null default now()
);
create unique index if not exists outbound_source_uniq on public.outbound_messages (listing_id, source_key, kind, channel) where source_key is not null;
create index if not exists outbound_due_idx on public.outbound_messages (send_after) where status = 'queued';
create index if not exists outbound_listing_idx on public.outbound_messages (listing_id, created_at desc);

create table if not exists public.contact_optouts (
  listing_id uuid not null references public.listings (id) on delete cascade,
  address    text not null,
  created_at timestamptz not null default now(),
  primary key (listing_id, address)
);
create table if not exists public.email_suppressions (
  email      text primary key check (email = lower(email)),
  reason     text not null default 'unsubscribed',
  created_at timestamptz not null default now()
);

-- 2. Access: an owner reads their own rows. Every write goes through the functions below (delete a customer: allowed directly). -----------
do $$
declare t text;
begin
  foreach t in array array['contractor_customers', 'review_settings', 'contractor_campaigns', 'outbound_messages', 'contact_optouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('drop policy if exists "Owners read" on public.%I', t);
    execute format('create policy "Owners read" on public.%I for select to authenticated using (exists (select 1 from public.listing_owners o where o.listing_id = %I.listing_id and o.user_id = auth.uid()))', t, t);
  end loop;
end $$;
grant delete on public.contractor_customers to authenticated;
drop policy if exists "Owners delete" on public.contractor_customers;
create policy "Owners delete" on public.contractor_customers for delete to authenticated
  using (exists (select 1 from public.listing_owners o where o.listing_id = contractor_customers.listing_id and o.user_id = auth.uid()));

-- 3. Helpers --------------------------------------------------------------------------------------------------------
create or replace function public.us_phone(p text)
returns text language sql immutable as $$
  select case
    when d ~ '^[2-9][0-9]{9}$' then '+1' || d
    when d ~ '^1[2-9][0-9]{9}$' then '+' || d
  end from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;
create or replace function public.clean_email(p text)
returns text language sql immutable as $$
  select case when lower(btrim(coalesce(p, ''))) ~ '^[^@\s,;<>"]+@[^@\s,;<>"]+\.[a-z]{2,}$' then lower(btrim(p)) end;
$$;

create or replace function public.can_message_customers(p_listing uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings l where l.id = p_listing and l.plan <> 'free' and (l.plan_until is null or l.plan_until > now()));
$$;
create or replace function public.has_review_link(p_listing uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.listings l where l.id = p_listing and (coalesce(l.google_place_id, '') <> '' or coalesce(l.google_reviews_url, '') ~* '^https://'));
$$;

-- The signed-in owner's business, only while it is on a paid plan.
create or replace function public.messaging_listing()
returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select o.listing_id into v from public.listing_owners o where o.user_id = auth.uid() limit 1;
  if v is null then raise exception 'No business is connected to this account' using errcode = '42501'; end if;
  if not public.can_message_customers(v) then raise exception 'This is part of the Featured plan' using errcode = '42501'; end if;
  return v;
end;
$$;

-- Monthly sending limits per business. Change the two numbers here to change the limits.
create or replace function public.message_limit(p_channel text)
returns int language sql immutable as $$ select case p_channel when 'sms' then 100 else 500 end; $$;
create or replace function public.messages_used(p_listing uuid, p_channel text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.outbound_messages m
   where m.listing_id = p_listing and m.channel = p_channel and m.status not in ('cancelled', 'skipped') and m.created_at >= date_trunc('month', now());
$$;

-- The address a message to this customer would go to, or null when this channel may not be used for them.
create or replace function public.reachable_address(c public.contractor_customers, p_channel text)
returns text language sql stable security definer set search_path = public as $$
  select a from (select case when p_channel = 'email' then c.email when c.sms_consent_at is not null then c.phone end as a) x
   where a is not null
     and not exists (select 1 from public.contact_optouts o where o.listing_id = c.listing_id and o.address = x.a)
     and not exists (select 1 from public.email_suppressions s where s.email = x.a);
$$;

-- Asks the site to send now. A failure changes nothing: the scheduled job picks the message up.
create or replace function public.kick_outbound()
returns void language plpgsql security definer set search_path = public as $$
declare cfg record;
begin
  select endpoint, secret into cfg from public.notification_settings where id = 1;
  if cfg.endpoint is not null and cfg.secret is not null then
    execute 'select net.http_post(url := $1, headers := $2, body := $3)'
      using replace(cfg.endpoint, '/api/notify/send', '/api/reviews/send'), jsonb_build_object('Content-Type', 'application/json', 'X-Notify-Secret', cfg.secret), '{"kick": true}'::jsonb;
  end if;
exception when others then null;
end;
$$;

-- 4. Customers -------------------------------------------------------------------------------------------------------
-- Adds a customer, or fills in what was missing on the one with the same email or phone. Internal: callers check ownership.
create or replace function public.upsert_customer(p_listing uuid, p_name text, p_email text, p_phone text, p_source text, p_marketing boolean, p_sms boolean, p_job date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_email text := public.clean_email(p_email);
  v_phone text := public.us_phone(p_phone);
  v_id uuid;
begin
  if v_email is null and v_phone is null then return null; end if;
  select id into v_id from public.contractor_customers
   where listing_id = p_listing and (email = v_email or phone = v_phone)
   order by (email is not distinct from v_email) desc limit 1;
  if v_id is null then
    insert into public.contractor_customers (listing_id, name, email, phone, source, marketing_ok, sms_consent_at, last_job_on)
    values (p_listing, left(coalesce(nullif(btrim(p_name), ''), 'Customer'), 120), v_email, v_phone, p_source, p_marketing,
            case when p_sms and v_phone is not null then now() end, p_job)
    returning id into v_id;
  else
    update public.contractor_customers c set
      email = coalesce(c.email, case when not exists (select 1 from public.contractor_customers d where d.listing_id = p_listing and d.email = v_email) then v_email end),
      phone = coalesce(c.phone, case when not exists (select 1 from public.contractor_customers d where d.listing_id = p_listing and d.phone = v_phone) then v_phone end),
      sms_consent_at = coalesce(c.sms_consent_at, case when p_sms and (c.phone = v_phone or c.phone is null) and v_phone is not null then now() end),
      last_job_on = greatest(c.last_job_on, p_job)
    where c.id = v_id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.upsert_customer(uuid, text, text, text, text, boolean, boolean, date) from public, anon, authenticated;

-- Add one (p_id null) or edit one. p_sms and p_marketing are the owner's statement of what the customer agreed to.
create or replace function public.save_customer(p_id uuid, p_name text, p_email text, p_phone text, p_sms boolean, p_marketing boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_listing uuid := public.messaging_listing();
  v_email text := public.clean_email(p_email);
  v_phone text := public.us_phone(p_phone);
  v_id uuid;
begin
  if nullif(btrim(coalesce(p_email, '')), '') is not null and v_email is null then raise exception 'That email address does not look right'; end if;
  if nullif(btrim(coalesce(p_phone, '')), '') is not null and v_phone is null then raise exception 'Use a 10-digit US phone number'; end if;
  if v_email is null and v_phone is null then raise exception 'Add an email address or a phone number'; end if;
  if p_id is null then
    v_id := public.upsert_customer(v_listing, p_name, v_email, v_phone, 'manual', p_marketing, p_sms, null);
    update public.contractor_customers set marketing_ok = p_marketing where id = v_id;
  else
    update public.contractor_customers c set
      name = left(coalesce(nullif(btrim(p_name), ''), c.name), 120), email = v_email, phone = v_phone, marketing_ok = p_marketing,
      sms_consent_at = case when p_sms and v_phone is not null then coalesce(case when c.phone = v_phone then c.sms_consent_at end, now()) end
    where c.id = p_id and c.listing_id = v_listing returning c.id into v_id;
    if v_id is null then raise exception 'Customer not found'; end if;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'Another customer already has that email address or phone number';
end;
$$;

create or replace function public.import_customers(p_rows jsonb, p_marketing boolean, p_sms boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_listing uuid := public.messaging_listing();
  r jsonb;
  saved int := 0;
  skipped int := 0;
begin
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1000 then raise exception 'Import up to 1,000 customers at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    if public.upsert_customer(v_listing, r->>'name', r->>'email', r->>'phone', 'import', p_marketing, p_sms, null) is null then
      skipped := skipped + 1;
    else
      saved := saved + 1;
    end if;
  end loop;
  return jsonb_build_object('saved', saved, 'skipped', skipped);
end;
$$;

-- 5. Settings --------------------------------------------------------------------------------------------------------
create or replace function public.save_review_settings(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_listing uuid := public.messaging_listing();
begin
  insert into public.review_settings (listing_id, auto_request, delay_hours, use_email, use_sms, email_subject, email_body, sms_body, reminder, reminder_days)
  values (v_listing, coalesce((p->>'auto_request')::boolean, false), least(greatest(coalesce((p->>'delay_hours')::int, 24), 0), 336),
          coalesce((p->>'use_email')::boolean, true), coalesce((p->>'use_sms')::boolean, false),
          nullif(btrim(p->>'email_subject'), ''), nullif(btrim(p->>'email_body'), ''), nullif(btrim(p->>'sms_body'), ''),
          coalesce((p->>'reminder')::boolean, false), least(greatest(coalesce((p->>'reminder_days')::int, 4), 2), 14))
  on conflict (listing_id) do update set
    auto_request = excluded.auto_request, delay_hours = excluded.delay_hours, use_email = excluded.use_email, use_sms = excluded.use_sms,
    email_subject = excluded.email_subject, email_body = excluded.email_body, sms_body = excluded.sms_body, reminder = excluded.reminder,
    reminder_days = excluded.reminder_days;
end;
$$;

-- 6. Review requests -------------------------------------------------------------------------------------------------
-- Queues the request on each channel the settings allow for this customer. Internal.
create or replace function public.queue_review(p_listing uuid, p_customer uuid, p_after timestamptz, p_source text)
returns int language plpgsql security definer set search_path = public as $$
declare
  c public.contractor_customers;
  s public.review_settings;
  ch text;
  n int := 0;
  added int;
begin
  select * into c from public.contractor_customers where id = p_customer and listing_id = p_listing;
  if not found then return 0; end if;
  if exists (select 1 from public.outbound_messages m where m.customer_id = p_customer and m.kind = 'review'
              and m.status in ('queued', 'sending', 'sent') and m.created_at > now() - interval '90 days') then
    return 0;
  end if;
  select * into s from public.review_settings where listing_id = p_listing;
  foreach ch in array array['email', 'sms'] loop
    continue when ch = 'email' and not coalesce(s.use_email, true);
    continue when ch = 'sms' and not coalesce(s.use_sms, false);
    continue when public.reachable_address(c, ch) is null;
    continue when public.messages_used(p_listing, ch) >= public.message_limit(ch);
    insert into public.outbound_messages (listing_id, customer_id, kind, channel, subject, body, send_after, source_key)
    values (p_listing, p_customer, 'review', ch, case when ch = 'email' then s.email_subject end,
            case when ch = 'email' then s.email_body else s.sms_body end, p_after, p_source)
    on conflict do nothing;
    get diagnostics added = row_count;
    n := n + added;
  end loop;
  return n;
end;
$$;
revoke all on function public.queue_review(uuid, uuid, timestamptz, text) from public, anon, authenticated;

-- "Ask for a review" button: sends now.
create or replace function public.request_review(p_customers uuid[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_listing uuid := public.messaging_listing();
  v_id uuid;
  queued int := 0;
  skipped int := 0;
begin
  if not public.has_review_link(v_listing) then raise exception 'Connect your Google listing first'; end if;
  if coalesce(array_length(p_customers, 1), 0) > 200 then raise exception 'Choose up to 200 customers at a time'; end if;
  foreach v_id in array coalesce(p_customers, '{}') loop
    if public.queue_review(v_listing, v_id, now(), null) > 0 then queued := queued + 1; else skipped := skipped + 1; end if;
  end loop;
  if queued > 0 then perform public.kick_outbound(); end if;
  return jsonb_build_object('queued', queued, 'skipped', skipped);
end;
$$;

-- A project marked completed: remember the client, and ask for a review if the business switched that on. Government bid contacts are
-- left out. A client who came from a lead on this site is never added to marketing until the business says they agreed.
create or replace function public.trg_project_review()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_customer uuid;
  s public.review_settings;
begin
  if new.status <> 'completed' or (tg_op = 'UPDATE' and old.status = 'completed') or new.lead_kind is not distinct from 'bid' then
    return null;
  end if;
  begin
    if not public.can_message_customers(new.listing_id) then return null; end if;
    v_customer := public.upsert_customer(new.listing_id, coalesce(new.client_name, new.client_company), new.client_email, new.client_phone, 'project', new.lead_kind is null, false, current_date);
    select * into s from public.review_settings where listing_id = new.listing_id;
    if v_customer is not null and s.auto_request and public.has_review_link(new.listing_id) then
      if public.queue_review(new.listing_id, v_customer, now() + make_interval(hours => s.delay_hours), 'project:' || new.id) > 0 and s.delay_hours = 0 then
        perform public.kick_outbound();
      end if;
    end if;
  exception when others then
    raise warning 'review request for project % was not queued: %', new.id, sqlerrm; -- never block the status change
  end;
  return null;
end;
$$;
drop trigger if exists projects_review_request on public.projects;
create trigger projects_review_request after insert or update of status on public.projects for each row execute function public.trg_project_review();

-- 7. Campaigns -------------------------------------------------------------------------------------------------------
create or replace function public.queue_campaign(p_name text, p_channel text, p_subject text, p_body text, p_customers uuid[], p_send_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_listing uuid := public.messaging_listing();
  v_campaign uuid;
  v_at timestamptz := greatest(coalesce(p_send_at, now()), now());
  c public.contractor_customers;
  queued int := 0;
  v_left int;
begin
  if p_channel not in ('email', 'sms') then raise exception 'Choose email or text'; end if;
  if nullif(btrim(p_body), '') is null then raise exception 'Write a message'; end if;
  if p_channel = 'sms' and char_length(p_body) > 300 then raise exception 'Keep a text under 300 characters'; end if;
  if p_channel = 'email' and nullif(btrim(p_subject), '') is null then raise exception 'Add a subject'; end if;
  if v_at > now() + interval '60 days' then raise exception 'Schedule within the next 60 days'; end if;
  perform pg_advisory_xact_lock(hashtext('campaign:' || v_listing::text));
  v_left := public.message_limit(p_channel) - public.messages_used(v_listing, p_channel);

  insert into public.contractor_campaigns (listing_id, name, channel, subject, body, send_at)
  values (v_listing, left(coalesce(nullif(btrim(p_name), ''), 'Campaign'), 80), p_channel, nullif(btrim(p_subject), ''), btrim(p_body), v_at)
  returning id into v_campaign;

  for c in select * from public.contractor_customers x where x.listing_id = v_listing and x.id = any (p_customers) loop
    exit when queued >= v_left;
    continue when not c.marketing_ok or public.reachable_address(c, p_channel) is null;
    continue when exists (select 1 from public.outbound_messages m where m.customer_id = c.id and m.kind = 'campaign'
                           and m.status in ('queued', 'sending', 'sent') and m.send_after > v_at - interval '7 days');
    insert into public.outbound_messages (listing_id, customer_id, campaign_id, kind, channel, subject, body, send_after)
    values (v_listing, c.id, v_campaign, 'campaign', p_channel, nullif(btrim(p_subject), ''), btrim(p_body), v_at);
    queued := queued + 1;
  end loop;

  if queued = 0 then
    raise exception 'None of the chosen customers can receive this (no consent, opted out, emailed in the last 7 days, or your monthly limit is used up)';
  end if;
  if v_at <= now() then perform public.kick_outbound(); end if;
  return jsonb_build_object('queued', queued, 'skipped', coalesce(array_length(p_customers, 1), 0) - queued);
end;
$$;

-- Stops anything not yet sent.
create or replace function public.cancel_messages(p_ids uuid[])
returns int language plpgsql security definer set search_path = public as $$
declare v_listing uuid; n int;
begin
  select o.listing_id into v_listing from public.listing_owners o where o.user_id = auth.uid() limit 1;
  update public.outbound_messages set status = 'cancelled' where listing_id = v_listing and id = any (p_ids) and status = 'queued';
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.my_message_usage()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('email_used', public.messages_used(o.listing_id, 'email'), 'email_limit', public.message_limit('email'),
                            'sms_used', public.messages_used(o.listing_id, 'sms'), 'sms_limit', public.message_limit('sms'))
    from public.listing_owners o where o.user_id = auth.uid() limit 1;
$$;

-- 8. The sender (/api/reviews/send, service role only) ---------------------------------------------------------------
create or replace function public.sms_hours_open(p_now timestamptz default now())
returns boolean language sql stable as $$
  -- Texas: 9am to 9pm Monday to Saturday, noon to 9pm Sunday. We stop an hour early for customers in the western time zone.
  select extract(hour from p_now at time zone 'America/Chicago') >= case when extract(dow from p_now at time zone 'America/Chicago') = 0 then 12 else 10 end
     and extract(hour from p_now at time zone 'America/Chicago') < 20;
$$;

create or replace function public.claim_outbound(p_limit int, p_email boolean, p_sms boolean)
returns table (
  id uuid, channel text, kind text, subject text, body text, token uuid, to_address text, customer_name text,
  business_name text, business_email text, business_address text
)
language plpgsql security definer set search_path = public as $$
begin
  -- A send that never reported back may have gone out, so it is not tried again.
  update public.outbound_messages m set status = 'failed', error = 'No answer from the sender' where m.status = 'sending' and m.claimed_at < now() - interval '15 minutes';
  update public.outbound_messages m set status = 'skipped', error = 'Not sent within 7 days' where m.status = 'queued' and m.send_after < now() - interval '7 days';
  -- Things that changed since the message was queued.
  update public.outbound_messages m set status = 'skipped', error = case
      when not public.can_message_customers(m.listing_id) then 'The Featured plan ended'
      when m.kind <> 'campaign' and not public.has_review_link(m.listing_id) then 'No Google listing connected'
      when m.kind = 'reminder' and exists (select 1 from public.outbound_messages f where f.customer_id = m.customer_id and f.kind = 'review' and f.clicked_at is not null) then 'Review link already opened'
      else 'Opted out or no consent'
    end
   where m.status = 'queued' and m.send_after <= now() and (
      not public.can_message_customers(m.listing_id)
      or (m.kind <> 'campaign' and not public.has_review_link(m.listing_id))
      or (m.kind = 'reminder' and exists (select 1 from public.outbound_messages f where f.customer_id = m.customer_id and f.kind = 'review' and f.clicked_at is not null))
      or exists (select 1 from public.contractor_customers c where c.id = m.customer_id and (public.reachable_address(c, m.channel) is null or (m.kind = 'campaign' and not c.marketing_ok))));

  return query
  with picked as (
    select m.id from public.outbound_messages m
     where m.status = 'queued' and m.send_after <= now()
       and ((m.channel = 'email' and p_email) or (m.channel = 'sms' and p_sms and public.sms_hours_open()))
     order by m.send_after limit least(greatest(p_limit, 0), 40)
     for update skip locked
  ), taken as (
    update public.outbound_messages m set status = 'sending', claimed_at = now(), attempts = m.attempts + 1
      from picked where m.id = picked.id returning m.*
  )
  select t.id, t.channel, t.kind, t.subject, t.body, t.token, public.reachable_address(c, t.channel), c.name,
         l.business_name,
         coalesce(public.clean_email(l.email), (select public.clean_email(u.email) from public.listing_owners o join auth.users u on u.id = o.user_id where o.listing_id = l.id limit 1)),
         concat_ws(', ', nullif(btrim(l.address), ''), l.city, concat_ws(' ', l.state, l.postal_code))
    from taken t
    join public.contractor_customers c on c.id = t.customer_id
    join public.listings l on l.id = t.listing_id;
end;
$$;

create or replace function public.finish_outbound(p_sent uuid[], p_failed jsonb default '{}'::jsonb, p_optout uuid[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.outbound_messages set status = 'sent', sent_at = now(), error = null where id = any (coalesce(p_sent, '{}'));
  update public.outbound_messages m set error = left(f.value, 300), claimed_at = null,
         status = case when m.attempts >= 3 or m.id = any (coalesce(p_optout, '{}')) then 'failed' else 'queued' end,
         send_after = case when m.attempts >= 3 then m.send_after else now() + interval '30 minutes' end
    from jsonb_each_text(coalesce(p_failed, '{}'::jsonb)) f where m.id = f.key::uuid;
  -- The text service says this number replied STOP.
  insert into public.contact_optouts (listing_id, address)
  select m.listing_id, c.phone from public.outbound_messages m join public.contractor_customers c on c.id = m.customer_id
   where m.id = any (coalesce(p_optout, '{}')) and c.phone is not null
  on conflict do nothing;
  -- One reminder for a review request, if the business wants it.
  insert into public.outbound_messages (listing_id, customer_id, kind, channel, subject, body, send_after, source_key)
  select m.listing_id, m.customer_id, 'reminder', m.channel, m.subject, m.body, now() + make_interval(days => s.reminder_days), 'reminder:' || m.id
    from public.outbound_messages m join public.review_settings s on s.listing_id = m.listing_id
   where m.id = any (coalesce(p_sent, '{}')) and m.kind = 'review' and s.reminder
     and public.messages_used(m.listing_id, m.channel) < public.message_limit(m.channel)
  on conflict do nothing;
end;
$$;
revoke all on function public.claim_outbound(int, boolean, boolean) from public, anon, authenticated;
revoke all on function public.finish_outbound(uuid[], jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.claim_outbound(int, boolean, boolean) to service_role;
grant execute on function public.finish_outbound(uuid[], jsonb, uuid[]) to service_role;

-- 9. Links in the messages -------------------------------------------------------------------------------------------
-- The review link: records the click and says where to send the customer. Everyone gets the same Google page.
create or replace function public.open_review_link(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record;
begin
  update public.outbound_messages set clicked_at = coalesce(clicked_at, now()) where token = p_token;
  select l.google_place_id, l.google_reviews_url into r from public.outbound_messages m join public.listings l on l.id = m.listing_id where m.token = p_token;
  if not found then return null; end if;
  return jsonb_build_object('place_id', r.google_place_id, 'url', r.google_reviews_url);
end;
$$;
revoke all on function public.open_review_link(uuid) from public, anon, authenticated;
grant execute on function public.open_review_link(uuid) to service_role;

create or replace function public.stop_messages(p_token uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select m.listing_id, c.email, c.phone, m.channel into r from public.outbound_messages m join public.contractor_customers c on c.id = m.customer_id where m.token = p_token;
  if not found then return false; end if;
  insert into public.contact_optouts (listing_id, address)
  select r.listing_id, case when r.channel = 'email' then r.email else r.phone end
   where case when r.channel = 'email' then r.email else r.phone end is not null
  on conflict do nothing;
  return true;
end;
$$;
grant execute on function public.stop_messages(uuid) to anon, authenticated;

revoke all on function public.save_customer(uuid, text, text, text, boolean, boolean), public.import_customers(jsonb, boolean, boolean),
  public.save_review_settings(jsonb), public.request_review(uuid[]), public.queue_campaign(text, text, text, text, uuid[], timestamptz),
  public.cancel_messages(uuid[]), public.my_message_usage(), public.kick_outbound(), public.messaging_listing() from public, anon;
grant execute on function public.save_customer(uuid, text, text, text, boolean, boolean), public.import_customers(jsonb, boolean, boolean),
  public.save_review_settings(jsonb), public.request_review(uuid[]), public.queue_campaign(text, text, text, text, uuid[], timestamptz),
  public.cancel_messages(uuid[]), public.my_message_usage() to authenticated;
revoke execute on function public.kick_outbound(), public.messaging_listing() from authenticated;
revoke all on function public.messages_used(uuid, text), public.reachable_address(public.contractor_customers, text) from public, anon, authenticated;
