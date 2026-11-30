// Email campaign export and unsubscribe, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/campaign.test.mjs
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
await db.exec(read("update-2026-11-30-campaign.sql"));
await db.exec(read("update-2026-11-30-campaign.sql")); // safe to run twice
await db.exec(read("update-2026-11-30-campaign-log.sql"));
await db.exec(read("update-2026-11-30-campaign-log.sql"));
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated; grant select on public.listing_owners to authenticated");

const q = async (sql, p) => (await db.query(sql, p)).rows;
const as = async (user, role, fn) => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec(`set role ${role}`);
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub','',false)"); }
};
const uid = async (email) => (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
const listing = async (n, email, city = "Austin", status = "published") => (await q("insert into public.listings (slug,status,business_name,city,state,email) values ($1,$2,'Biz ' || $1,$3,'Texas',$4) returning id", [n, status, city, email]))[0].id;
await listing("aa", "A@x.com");
await listing("aa2", "a@x.com"); // same address twice
await listing("bb", "b@x.com", "Dallas");
await listing("cc", "not-an-email");
await listing("dd", "d@x.com", "Austin", "pending");
const owned = await listing("ee", "e@x.com");
await q("insert into public.listing_owners (listing_id,user_id) values ($1,$2)", [owned, await uid("e@x.com")]);
const admin = await uid("admin@x.com");
await q("insert into public.admin_users (user_id) values ($1)", [admin]);
const someone = await uid("someone@x.com");

assert.equal((await as(someone, "authenticated", () => q("select * from public.admin_campaign_export('t', 10)"))).length, 0, "not an admin");
const counts = () => as(admin, "authenticated", async () => (await q("select public.admin_campaign_counts('t') c"))[0].c);
assert.equal((await counts()).waiting, 2);
const first = await as(admin, "authenticated", () => q("select * from public.admin_campaign_export('t', 1)"));
assert.equal(first.length, 1);
assert.equal(first[0].email, "a@x.com");
assert.equal(await as(null, "anon", async () => (await q("select public.unsubscribe_email(gen_random_uuid()) ok"))[0].ok), false);
assert.equal(await as(null, "anon", async () => (await q("select public.unsubscribe_email($1) ok", [first[0].token]))[0].ok), true);
await assert.rejects(as(null, "anon", () => q("select * from public.campaign_recipients")), /permission denied/);
await assert.rejects(as(someone, "authenticated", () => q("select public.admin_suppress_emails(array['b@x.com'])")), /Admins only/);
const second = await as(admin, "authenticated", () => q("select * from public.admin_campaign_export('t', 10)"));
assert.deepEqual(second.map((r) => r.email), ["b@x.com"], "no repeats");
await as(admin, "authenticated", () => q("select public.admin_suppress_emails(array[' B@X.com '])"));
assert.equal((await as(admin, "authenticated", () => q("select * from public.admin_campaign_export('other', 10)"))).length, 0, "unsubscribed never again");
assert.deepEqual(await counts(), { waiting: 0, exported: 2, unsubscribed: 2 });
// Picking businesses and the log.
await listing("ff", "f@x.com");
await listing("gg", "g@x.com");
const asAdmin = (sql, p) => as(admin, "authenticated", () => q(sql, p));
assert.deepEqual((await asAdmin("select email from public.admin_campaign_list('t', null, 'biz gg')")).map((r) => r.email), ["g@x.com"]);
assert.equal((await as(someone, "authenticated", () => q("select * from public.admin_campaign_list('t')"))).length, 0);
const picked = await asAdmin("select * from public.admin_campaign_export_selected('t', array['g@x.com', 'b@x.com'])");
assert.deepEqual(picked.map((r) => r.email), ["g@x.com"], "only the picked, still eligible, one");
await as(null, "anon", () => q("select public.campaign_click($1)", [picked[0].id]));
assert.equal((await asAdmin("select public.admin_campaign_results('t', $1::jsonb) n", [JSON.stringify([{ email: "G@x.com", status: "bounced" }, { email: "nobody@x.com", status: "bounced" }, { email: "g@x.com", status: "junk" }])]))[0].n, 1);
const log = (await asAdmin("select * from public.admin_campaign_log('t')")).find((r) => r.email === "g@x.com");
assert.equal(log.status, "bounced");
assert.ok(log.clicked_at && log.unsubscribed && !log.claimed);
assert.equal((await q("select count(*)::int n from public.email_suppressions where email='nobody@x.com'"))[0].n, 0);
await assert.rejects(as(someone, "authenticated", () => q("select public.admin_campaign_results('t', '[]'::jsonb)")), /Admins only/);
console.log("Campaign tests passed");
