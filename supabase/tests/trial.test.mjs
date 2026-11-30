// The 15-day Featured trial and the one free permit/bid unlock, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/trial.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email varchar(255), email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true)) $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create schema net; create table net.calls (url text, headers jsonb, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers, body) returning 1::bigint $$;
`);
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
await db.exec("alter table public.listings add column if not exists premium boolean not null default false");
await db.exec(read("update-2026-11-30-free-trial.sql"));
await db.exec(read("update-2026-11-30-free-trial.sql")); // safe to run twice
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated; grant select on public.listing_owners to authenticated");

const q = async (sql, p) => (await db.query(sql, p)).rows;
const as = async (user, fn) => {
  await db.query("select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.role','',false), set_config('request.jwt.claim.sub','',false)"); }
};
const uid = async (email) => (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
const listing = async (slug, city, zip, plan = "free") => (await q("insert into public.listings (slug,status,business_name,city,state,postal_code,plan) values ($1,'published','Biz ' || $1,$2,'Texas',$3,$4) returning id", [slug, city, zip, plan]))[0].id;
const own = (l, u) => q("insert into public.listing_owners (listing_id,user_id) values ($1,$2)", [l, u]);
const plan = async (l) => (await q("select plan, round(extract(epoch from plan_until - now()) / 86400) as days from public.listings where id=$1", [l]))[0];
for (const [zip, lat, lng] of [["78701", 30.27, -97.74], ["75201", 32.79, -96.8]]) await q("insert into public.zip_centroids (zip,lat,lng) values ($1,$2,$3)", [zip, lat, lng]);
const permit = async (id, city, zip) => (await q("insert into public.public_permits (source,source_id,city,zip,trade,summary) values ('austin',$1,$2,$3,'HVAC','x') returning id", [id, city, zip]))[0].id;
const near = await permit("1", "Austin", "78701");
const near2 = await permit("2", "Austin", "78701");
const far = await permit("3", "Dallas", "75201");
const bid = (await q("insert into public.gov_bids (notice_id,title,notice_type,summary,city,state,zip) values ('n','t','Solicitation','s','Austin','TX','78701') returning id"))[0].id;

const a = await listing("a", "Austin", "78701");
const alice = await uid("alice@x.com");
await own(a, alice);
assert.equal((await plan(a)).plan, "featured");
assert.equal(Number((await plan(a)).days), 15);

await assert.rejects(as(alice, () => q("select public.claim_free_unlock('permit',$1)", [far])), /not sent to you/);
await as(alice, () => q("select public.claim_free_unlock('bid',$1)", [bid]));
assert.deepEqual((await q("select kind, unlock_cents, unlock_ref from public.opportunity_unlocks where listing_id=$1", [a])), [{ kind: "bid", unlock_cents: 0, unlock_ref: "free-trial" }]);
await assert.rejects(as(alice, () => q("select public.claim_free_unlock('permit',$1)", [near])), /no free unlock left/);
await assert.rejects(as(alice, () => q("update public.listing_trials set free_unlock_at = null")), /permission denied/);

// No second trial: not for the same login on another business, nor for the same business with another owner.
const b = await listing("b", "Austin", "78701");
await q("delete from public.listing_owners where listing_id=$1", [a]);
await own(b, alice);
assert.equal((await plan(b)).plan, "free");
const bob = await uid("bob@x.com");
await q("update public.listings set plan='free', plan_until=null where id=$1", [a]);
await own(a, bob);
assert.equal((await plan(a)).plan, "free");
await assert.rejects(as(bob, () => q("select public.claim_free_unlock('permit',$1)", [near2])), /no free unlock left/);

// A business that already pays keeps its own plan and gets no trial.
const paid = await listing("paid", "Austin", "78701", "featured");
await own(paid, await uid("carol@x.com"));
assert.equal((await plan(paid)).days, null);
assert.equal((await q("select count(*)::int n from public.listing_trials where listing_id=$1", [paid]))[0].n, 0);
console.log("Free trial tests passed");
