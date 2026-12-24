-- Security audit 2026-12-24, finding 4: the lead form now has two consent boxes. The required one (sharing the request with up to
-- three contractors) keeps using consent_text / consent_version / consent_at. The OPTIONAL automated calls/texts box is stored here.
-- Run by hand in the Supabase SQL editor BEFORE the code that writes these columns is deployed: without them the server refuses new
-- leads (it never saves a lead without its consent record). Safe to run more than once.
alter table public.leads add column if not exists autocontact_consent boolean not null default false;
alter table public.leads add column if not exists autocontact_consent_text text check (char_length(autocontact_consent_text) <= 2000);
alter table public.leads add column if not exists autocontact_consent_at timestamptz;

comment on column public.leads.autocontact_consent is 'Optional box: homeowner agreed to automated calls/texts (TCPA). Only auto-call/text when true.';

-- Check (by hand) for leads saved without any consent record since the consent columns were meant to exist:
--   select count(*) from public.leads where created_at > '2026-12-22' and consent_at is null;
