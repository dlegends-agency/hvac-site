-- Data for the map homepage (/home-map): one row per published business, with the centre of its ZIP code when we have it.
-- Safe to run more than once. Run it in the Supabase SQL editor.
--
-- Only fields the public directory already shows are returned (name, city, address, phone, plan, emergency flag).
-- Businesses whose ZIP isn't in zip_centroids (or that have no ZIP) come back with empty lat/lng: they appear in the list but get no pin.
-- zip_centroids has no public access of its own, so this function is how the page reads it.

create or replace function public.directory_map()
returns table (
  id uuid,
  slug text,
  business_name text,
  city text,
  state text,
  address text,
  phone text,
  plan text,
  plan_until timestamptz,
  emergency_service boolean,
  lat double precision,
  lng double precision
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.slug, l.business_name, l.city, l.state, l.address, l.phone, l.plan, l.plan_until, l.emergency_service, z.lat, z.lng
    from public.listings l
    left join public.zip_centroids z on z.zip = public.zip5(l.postal_code)
   where l.status = 'published'
   order by l.id;
$$;

revoke all on function public.directory_map() from public;
grant execute on function public.directory_map() to anon, authenticated;
