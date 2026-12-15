-- AI brief for building permits and government bids (Featured and Premium businesses).
-- The brief (plain-language summary, fit for this business, what the bid or permit will ask of you, next step) is written once by the AI
-- (functions/api/opportunities/brief.ts) and saved here, so opening it again costs nothing and does not count against the daily AI limit.
-- Only the server (service role) writes; a business can read only its own briefs. Safe to run more than once.

create table if not exists public.opportunity_briefs (
  listing_id uuid not null references public.listings(id) on delete cascade,
  kind text not null check (kind in ('permit', 'bid')),
  item_id uuid not null,
  brief jsonb not null,
  model text,
  created_at timestamptz not null default now(),
  primary key (listing_id, kind, item_id)
);

alter table public.opportunity_briefs enable row level security;
drop policy if exists "Owners read their briefs" on public.opportunity_briefs;
create policy "Owners read their briefs" on public.opportunity_briefs for select to authenticated using (public.owns_listing(listing_id));
-- No insert, update or delete policy: the AI function writes with the service key.
revoke all on public.opportunity_briefs from anon, authenticated;
grant select on public.opportunity_briefs to authenticated;
