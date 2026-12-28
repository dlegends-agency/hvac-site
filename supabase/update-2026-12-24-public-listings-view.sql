-- Security audit 2026-12-24, finding 3, STEP 1 of 2: the public directory reads public.public_listings instead of public.listings.
-- The view applies the same rule as publicView() in src/lib/plans.ts IN THE DATABASE: a free (or lapsed) listing shows no email,
-- website, services, service areas, hours, photos or Google connection, and internal columns (source, source_url, vendor_synced_at)
-- are never shown. It reads listings as its owner, so it filters to published rows itself.
--
-- Run by hand in the Supabase SQL editor BEFORE the code that reads public_listings is deployed (it is additive: nothing breaks if it
-- exists early). Then deploy. Then run STEP 2 (update-2026-12-24-listings-anon-columns.sql). Safe to run more than once.
-- Tested in supabase/tests/listings-public.test.mjs.

create or replace view public.public_listings with (security_barrier = true) as
select
  id, created_at, updated_at, slug, status, business_name, description,
  case when paid then services else '{}'::text[] end as services,
  emergency_service, phone,
  case when paid then email end as email,
  case when paid then website end as website,
  address, city, state, postal_code,
  case when paid then service_areas end as service_areas,
  attribution, plan, plan_until, google_rating, google_review_count,
  case when paid then google_reviews_url end as google_reviews_url,
  rating_updated_at,
  case when paid then google_place_id end as google_place_id,
  service_radius_miles, license_number, license_verified_at, verified_at,
  case when paid then business_hours end as business_hours,
  case when paid then avatar_path end as avatar_path,
  case when paid then cover_image_path end as cover_image_path,
  premium, unclaimed
from (
  select l.*, (coalesce(l.plan, 'free') <> 'free' and (l.plan_until is null or l.plan_until > now())) as paid
    from public.listings l
   where l.status = 'published'
) s;

comment on view public.public_listings is 'Public directory: published listings with paid-only fields blanked for free/lapsed plans (mirrors publicView in src/lib/plans.ts). Security audit 2026-12-24.';

revoke all on public.public_listings from public, anon, authenticated;
grant select on public.public_listings to anon, authenticated;
