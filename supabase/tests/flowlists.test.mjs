// The lists behind the request flow health numbers, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/flowlists.test.mjs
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
await db.exec(read("update-2026-12-01-flow-lists.sql"));
await db.exec(read("update-2026-12-01-flow-lists.sql"));
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated");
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
const lead = async (issue) => (await q("insert into public.leads (issue, urgency, country, state, city, postal_code, street, first_name, last_name, phone, email, contact_method, property_type, property_status, referral_acknowledgment) values ($1,'Immediately','US','Texas','Nowhere','79999','1 Main St','Pat','Lee','5125550100','p@x.com','Phone','Residential','Homeowner',true) returning id", [issue]))[0].id;
const alone = await lead("AC Not Cooling");
const taken = await lead("No Heat");
await q("update public.leads set created_at = now() - interval '1 day'");
const biz = (await q("insert into public.listings (slug,status,business_name,city,state,phone) values ('bz','published','Biz','Austin','Texas','512') returning id"))[0].id;
await q("insert into public.lead_assignments (lead_id,listing_id,source,unlocked_at,unlock_cents) values ($1,$2,'manual', now() - interval '3 days', 500)", [taken, biz]);
const list = (kind, who = admin) => as(who, "select * from public.admin_flow_list($1)", [kind]);
const health = (await as(admin, "select public.admin_flow_health() h"))[0].h;
assert.deepEqual((await list("unmatched")).map((r) => r.lead_id), [alone]);
assert.equal((await list("unmatched")).length, health.unmatched);
assert.equal((await list("requests")).length, health.leads_7d);
assert.equal((await list("not_contacted")).length, health.unlocked_not_contacted);
assert.equal((await list("unlocks"))[0].detail, "$5.00 paid, new");
assert.equal((await list("alerts_failed")).length, health.alerts_failed);
assert.equal((await list("alerts_waiting")).length, health.alerts_waiting);
assert.equal((await list("unmatched", other)).length, 0, "not an admin");
console.log("Flow list tests passed");
