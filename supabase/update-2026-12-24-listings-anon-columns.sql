-- Security audit 2026-12-24, finding 3, STEP 2 of 2: signed-out visitors (anon) can no longer read listings.email or any other
-- private column straight from the listings table (2,631 free listings' emails were readable with the public key).
-- Anon keeps only the columns the sitemap reads (id, slug, updated_at, filtered on status).
-- Everything public now comes from public.public_listings (STEP 1).
--
-- Run by hand in the Supabase SQL editor AFTER step 1 has been run AND the code reading public_listings is live (otherwise the
-- directory, the homepage contractor list and listing pages stop loading for visitors). Safe to run more than once.
-- Undo, if something breaks: grant select on public.listings to anon;
-- Not covered here (follow-up): signed-in users (authenticated) can still read every column; owners and admins need select * today.
-- Tested in supabase/tests/listings-public.test.mjs.

revoke select on public.listings from anon;
grant select (id, slug, status, updated_at) on public.listings to anon;
