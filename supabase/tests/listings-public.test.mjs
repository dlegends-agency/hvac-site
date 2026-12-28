// Security audit 2026-12-24, finding 3: signed-out visitors read the directory through public_listings (paid-only fields blanked for
// free listings, internal columns never exposed) and can no longer read listings.email or other private columns directly.
// Loads the real schema, then the two hand-run migrations in order. Run: node supabase/tests/listings-public.test.mjs
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true)) $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create schema net; create table net.calls (url text, headers jsonb, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers, body) returning 1::bigint $$;
-- Supabase gives these roles access to the public schema and, by default, to everything created in it. Mirror that.
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`);
const ORDER = ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-profiles.sql", "schema-customers.sql", "schema-flow.sql", "schema-messages.sql", "schema-revamp.sql", "schema-myleads.sql", "schema-projects.sql", "schema-bidprep.sql", "schema-bookings.sql", "schema-analytics.sql"];
const rest0 = readdirSync(new URL("../", import.meta.url)).filter((f) => /^schema-.*\.sql$/.test(f) && !ORDER.includes(f));
const rest = rest0.filter((f) => f !== "schema-hardening.sql");
for (const f of [...ORDER, ...rest, "schema-hardening.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
const q = async (sql, p) => (await db.query(sql, p)).rows;
for (const f of ["update-2026-12-24-public-listings-view.sql", "update-2026-12-24-listings-anon-columns.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
// Run twice: the hand-run files must be safe to run again.
for (const f of ["update-2026-12-24-public-listings-view.sql", "update-2026-12-24-listings-anon-columns.sql"]) await db.exec(read(f));

await db.exec(`
insert into public.listings (slug, status, business_name, city, state, phone, email, website, services, plan, source, source_url, business_hours)
values ('free-co', 'published', 'Free Co', 'Austin', 'Texas', '5125550100', 'owner@free.test', 'free.test', '{AC}', 'free', 'agent', 'https://src.test/1', '{"mon":"9-5"}'),
       ('paid-co', 'published', 'Paid Co', 'Austin', 'Texas', '5125550101', 'hello@paid.test', 'paid.test', '{AC}', 'featured', 'agent', 'https://src.test/2', '{"mon":"9-5"}'),
       ('lapsed-co', 'published', 'Lapsed Co', 'Austin', 'Texas', '5125550102', 'x@lapsed.test', 'lapsed.test', '{AC}', 'featured', 'agent', null, null),
       ('hidden-co', 'pending', 'Hidden Co', 'Austin', 'Texas', '5125550103', 'x@hidden.test', null, '{}', 'free', 'submitted', null, null);
update public.listings set plan_until = now() - interval '1 day' where slug = 'lapsed-co';
update public.listings set avatar_path = id::text || '/a.png' where slug in ('free-co', 'paid-co');
`);

const asAnon = async (sql) => {
  await db.exec("set role anon");
  try { return (await db.query(sql)).rows; } finally { await db.exec("reset role"); }
};
const denied = async (sql, why) => {
  await assert.rejects(() => asAnon(sql), /permission denied/, why);
};

// ---- the table itself: no email (or other private column) for signed-out visitors
await denied("select email from public.listings", "anon cannot read listings.email");
await denied("select * from public.listings", "anon cannot select * from listings");
for (const col of ["website", "source", "source_url", "attribution", "google_place_id", "business_hours", "vendor_synced_at", "plan_until"]) await denied(`select ${col} from public.listings`, `anon cannot read listings.${col}`);
// what still works directly: the sitemap's slug list
assert.deepEqual((await asAnon("select slug, updated_at is not null as u from public.listings order by slug")).map((r) => r.slug), ["free-co", "lapsed-co", "paid-co"], "sitemap columns still readable, RLS still hides pending");

// ---- the public view: what publicView() shows, nothing more
const rows = Object.fromEntries((await asAnon("select * from public.public_listings")).map((r) => [r.slug, r]));
assert.deepEqual(Object.keys(rows).sort(), ["free-co", "lapsed-co", "paid-co"], "published only");
assert.equal(rows["free-co"].email, null, "free listing: email hidden"); assert.equal(rows["free-co"].website, null); assert.deepEqual(rows["free-co"].services, []);
assert.equal(rows["free-co"].business_hours, null); assert.equal(rows["free-co"].avatar_path, null);
assert.equal(rows["free-co"].phone, "5125550100", "free listing keeps its phone (a free feature)");
assert.equal(rows["lapsed-co"].email, null, "a lapsed paid plan counts as free");
assert.equal(rows["paid-co"].email, "hello@paid.test", "paid listing: email shown, as the paid plan promises"); assert.equal(rows["paid-co"].website, "paid.test");
for (const col of ["source", "source_url", "vendor_synced_at"]) assert.ok(!(col in rows["paid-co"]), `${col} is not in the public view`);
for (const col of ["id", "slug", "business_name", "plan", "plan_until", "premium", "unclaimed", "verified_at", "google_rating", "description", "city", "state"]) assert.ok(col in rows["paid-co"], `${col} is in the public view (the UI uses it)`);
await assert.rejects(() => asAnon("insert into public.public_listings (slug, business_name, city, state) values ('x', 'X Co', 'Austin', 'Texas')"), /permission denied|cannot insert into view/, "the view is read-only for visitors");

console.log("listings public view and anon column grants: all passed");
