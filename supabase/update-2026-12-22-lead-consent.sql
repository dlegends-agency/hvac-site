-- Call/text consent record on service requests (TCPA / A2P).
-- The lead form's required box now says the homeowner agrees to be called or texted about the request (src/lib/lead-consent.ts).
-- The server (functions/api/submit/lead.ts) saves the exact wording shown, its version and the time with each new lead, so we can show
-- what a homeowner agreed to and when. Older leads keep these columns empty. Only the server (service role) writes them.
-- Until this file has been run, the server REFUSES new leads (security audit 2026-12-24: a lead is never saved without its consent record).
-- Run this in the Supabase SQL editor BEFORE merging the branch that ships the new form text. Safe to run more than once.

alter table public.leads add column if not exists consent_text text check (consent_text is null or char_length(consent_text) <= 2000);
alter table public.leads add column if not exists consent_version text check (consent_version is null or char_length(consent_version) <= 40);
alter table public.leads add column if not exists consent_at timestamptz;

comment on column public.leads.consent_text is 'Exact wording of the required consent box the homeowner ticked (call/text consent included from 2026-12-22).';
comment on column public.leads.consent_version is 'Version of that wording (LEAD_CONSENT_VERSION in src/lib/lead-consent.ts).';
comment on column public.leads.consent_at is 'When the request with that consent was received by the server.';
