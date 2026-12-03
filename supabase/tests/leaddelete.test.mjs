// Admins deleting customer requests, with everything that hangs off them, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/leaddelete.test.mjs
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
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-flow.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
await db.exec(read("update-2026-12-03-lead-delete.sql"));
await db.exec(read("update-2026-12-03-lead-delete.sql"));
await db.exec("create table public.lead_pipeline (listing_id uuid, kind text, item_id uuid)"); // the part of schema-revamp.sql the cleanup touches
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated; grant select, update on public.leads to authenticated");
const q = async (sql, p) => (await db.query(sql, p)).rows;
const uid = async (email) => (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
const admin = await uid("admin@x.com");
await q("insert into public.admin_users (user_id) values ($1)", [admin]);
const other = await uid("o@x.com");
const as = async (user, sql, p) => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  try { return await q(sql, p); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub','',false)"); }
};
const lead = async () => (await q("insert into public.leads (issue, urgency, country, state, city, postal_code, street, first_name, last_name, phone, email, contact_method, property_type, property_status, referral_acknowledgment) values ('x','Immediately','US','Texas','Austin','78701','1 Main','A','B','5125550100','p@x.com','Phone','Residential','Homeowner',true) returning id"))[0].id;
const a = await lead();
const b = await lead();
const biz = (await q("insert into public.listings (slug,status,business_name,city,state) values ('bz','published','Biz','Austin','Texas') returning id"))[0].id;
await q("insert into public.lead_assignments (lead_id,listing_id,source,unlocked_at,unlock_cents) values ($1,$2,'manual',now(),500) on conflict do nothing", [a, biz]);
await q("insert into public.lead_pipeline values ($1,'lead',$2), ($1,'permit',$2)", [biz, a]);

assert.equal((await as(other, "delete from public.leads where id=$1 returning id", [a])).length, 0, "not an admin: nothing is deleted");
await as(admin, "update public.leads set status='contacted' where id=$1", [b]);
assert.equal((await q("select status from public.leads where id=$1", [b]))[0].status, "contacted");
assert.equal((await as(admin, "delete from public.leads where id = any($1) returning id", [[a, b]])).length, 2);
for (const t of ["lead_assignments", "lead_events"]) assert.equal((await q(`select count(*)::int n from public.${t}`))[0].n, 0, t);
assert.deepEqual((await q("select kind from public.lead_pipeline")).map((r) => r.kind), ["permit"]);
console.log("Lead delete tests passed");
