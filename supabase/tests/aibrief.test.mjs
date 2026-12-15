// The saved AI brief of a permit or bid: a business reads only its own, and only the server can write.
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/aibrief.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
`);
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-profiles.sql", "schema-customers.sql", "schema-flow.sql", "schema-messages.sql", "schema-revamp.sql", "schema-myleads.sql", "schema-projects.sql", "schema-bidprep.sql", "schema-bookings.sql", "update-2026-12-16-ai-brief.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
await db.exec("grant usage on schema auth, public to authenticated; grant select on public.listing_owners, public.listings, public.project_documents, public.project_activities to authenticated; grant select, update on public.projects to authenticated; grant select, insert, update, delete on public.lead_pipeline to authenticated; grant execute on all functions in schema public to authenticated; revoke execute on function public.unlock_lead(uuid, uuid, int, text), public.claim_status_alerts(int), public.auto_advance(uuid, text, uuid, text, text), public.log_opportunity_email(uuid, text, uuid, text, text, text, text) from authenticated");

const q = async (sql, p) => (await db.query(sql, p)).rows;
const as = async (user, fn) => {
  await db.query("select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec("set role authenticated");
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.role','',false), set_config('request.jwt.claim.sub','',false)"); }
};
const uid = async (email) => (await q("insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id", [email]))[0].id;
const mkListing = async (name) => {
  const id = (await q("insert into public.listings (slug,status,business_name,city,state,postal_code) values ($1,'published',$2,'Austin','Texas','78701') returning id", [name.toLowerCase().replace(/\W+/g, "-"), name]))[0].id;
  const user = await uid(`${name}@x.com`);
  await q("insert into public.listing_owners (listing_id,user_id) values ($1,$2)", [id, user]);
  return { id, user };
};
const A = await mkListing("Acme HVAC");
const B = await mkListing("Bravo Air");
const run = (user, sql, p) => as(user, () => db.query(sql, p));
const one = async (user, sql, p) => (await run(user, sql, p)).rows[0];
const count = async (sql, p) => (await q(sql, p))[0].n;

await db.exec(read("update-2026-12-16-ai-brief.sql"));
await db.exec(read("update-2026-12-16-ai-brief.sql")); // can be run twice
await db.exec("grant select on public.opportunity_briefs to authenticated");

const item = "55555555-5555-4555-8555-555555555555";
await q("insert into public.opportunity_briefs (listing_id, kind, item_id, brief) values ($1,'bid',$2,$3)", [A.id, item, { summary: "Acme's" }]);
await q("insert into public.opportunity_briefs (listing_id, kind, item_id, brief) values ($1,'bid',$2,$3)", [B.id, item, { summary: "Bravo's" }]);
assert.equal((await run(A.user, "select brief->>'summary' s from public.opportunity_briefs")).rows.map((r) => r.s).join(), "Acme's", "a business reads only its own briefs");
assert.equal((await run(B.user, "select brief->>'summary' s from public.opportunity_briefs")).rows.map((r) => r.s).join(), "Bravo's");
await assert.rejects(() => run(A.user, "insert into public.opportunity_briefs (listing_id, kind, item_id, brief) values ($1,'bid',gen_random_uuid(),'{}')", [A.id]), /permission denied|row-level/, "a business cannot write a brief");
await assert.rejects(() => run(A.user, "update public.opportunity_briefs set brief = '{}'"), /permission denied/, "or change one");
await assert.rejects(() => run(A.user, "delete from public.opportunity_briefs"), /permission denied/, "or delete one");
await assert.rejects(() => q("insert into public.opportunity_briefs (listing_id, kind, item_id, brief) values ($1,'lead',gen_random_uuid(),'{}')", [A.id]), /check/, "only permits and bids");
await assert.rejects(() => q("insert into public.opportunity_briefs (listing_id, kind, item_id, brief) values ($1,'bid',$2,'{}')", [A.id, item]), /duplicate|unique/, "one brief per business and item");
await q("delete from public.listings where id = $1", [A.id]);
assert.equal(await count("select count(*)::int n from public.opportunity_briefs where listing_id = $1", [A.id]), 0, "briefs go with the business");
console.log("ai brief tests passed");
