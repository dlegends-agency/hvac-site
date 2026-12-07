// Review requests and customer campaigns, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/reviewrequests.test.mjs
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
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-revamp.sql", "schema-flow.sql", "schema-myleads.sql", "schema-projects.sql", "update-2026-11-30-campaign.sql", "update-2026-12-07-review-requests.sql", "update-2026-12-07-review-requests.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated; grant select on public.listing_owners to authenticated");

const q = async (sql, p) => (await db.query(sql, p)).rows;
const one = async (sql, p) => (await q(sql, p))[0];
const as = async (user, fn, role = "authenticated") => {
  await db.query("select set_config('request.jwt.claim.role',$2,false), set_config('request.jwt.claim.sub',$1,false)", [user, role]);
  await db.exec(`set role ${role}`);
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.role','',false), set_config('request.jwt.claim.sub','',false)"); }
};
const business = async (slug, plan) => {
  const l = (await one("insert into public.listings (slug,status,business_name,city,state,postal_code,address,email,plan) values ($1,'published','Biz ' || $1,'Austin','TX','78701','1 Main St',$1 || '@biz.com',$2) returning id", [slug, plan])).id;
  const u = (await one("insert into auth.users (email) values ($1) returning id", [`${slug}@owner.com`])).id;
  await q("insert into public.listing_owners (listing_id,user_id) values ($1,$2)", [l, u]);
  return { l, u };
};
const claim = () => q("select * from public.claim_outbound(20, true, false)");
const call = (u, sql, p) => as(u, async () => (await one(sql, p)));

const a = await business("a", "featured");
const b = await business("b", "featured");
const free = await business("c", "free");
await q("update public.listings set plan='free', plan_until=null where id=$1", [free.l]);
await q("update public.listings set google_place_id='ChIJabcdefghij' where id=$1", [a.l]);
await q("insert into public.notification_settings (id,endpoint,secret) values (1,'https://x.test/api/notify/send','s') on conflict (id) do update set endpoint=excluded.endpoint, secret=excluded.secret");

// Plan and ownership rules.
await assert.rejects(call(free.u, "select public.save_customer(null,'N','n@x.com','',false,true)"), /Featured plan/);
const ann = (await call(a.u, "select public.save_customer(null,'Ann Lee','ANN@x.com','(512) 555-0100',false,true) id")).id;
assert.deepEqual(await one("select email, phone, sms_consent_at from public.contractor_customers where id=$1", [ann]), { email: "ann@x.com", phone: "+15125550100", sms_consent_at: null });
assert.equal((await as(b.u, () => q("select * from public.contractor_customers"))).length, 0, "another business sees nothing");
await assert.rejects(as(a.u, () => q("update public.contractor_customers set sms_consent_at=now()")), /permission denied/);
await assert.rejects(as(a.u, () => q("select * from public.claim_outbound(5,true,true)")), /permission denied/);
await assert.rejects(call(a.u, "select public.save_customer(null,'N','','123',false,true)"), /10-digit/);

const imported = (await call(a.u, "select public.import_customers($1::jsonb,true,false) r", [JSON.stringify([{ name: "Bo", email: "bo@x.com" }, { name: "bad", email: "nope" }, { name: "Ann", email: "ann@x.com" }])])).r;
assert.deepEqual(imported, { saved: 2, skipped: 1 });
assert.equal((await one("select count(*)::int n from public.contractor_customers where listing_id=$1", [a.l])).n, 2);

// Manual review request: email only (no text consent), sent once per 90 days, kicks the sender.
await call(a.u, "select public.save_review_settings($1::jsonb)", [JSON.stringify({ auto_request: true, delay_hours: 0, use_email: true, use_sms: true, reminder: true, reminder_days: 3 })]);
assert.deepEqual((await call(a.u, "select public.request_review($1) r", [[ann]])).r, { queued: 1, skipped: 0 });
assert.deepEqual((await call(a.u, "select public.request_review($1) r", [[ann]])).r, { queued: 0, skipped: 1 });
assert.equal((await one("select url from net.calls order by 1 desc limit 1")).url, "https://x.test/api/reviews/send");
await assert.rejects(call(b.u, "select public.request_review($1)", [[ann]]), /Google listing/);

let batch = await claim();
assert.equal(batch.length, 1);
assert.equal(batch[0].to_address, "ann@x.com");
assert.equal(batch[0].business_email, "a@biz.com");
assert.equal(batch[0].business_address, "1 Main St, Austin, TX 78701");
assert.equal((await claim()).length, 0, "claimed once");
await q("select public.finish_outbound($1)", [[batch[0].id]]);
const reminder = await one("select status, send_after > now() + interval '2 days' later from public.outbound_messages where kind='reminder'");
assert.deepEqual(reminder, { status: "queued", later: true });

// Opening the link cancels the reminder.
const link = (await one("select public.open_review_link($1) r", [batch[0].token])).r;
assert.equal(link.place_id, "ChIJabcdefghij");
await q("update public.outbound_messages set send_after = now() where kind='reminder'");
assert.equal((await claim()).length, 0);
assert.equal((await one("select error from public.outbound_messages where kind='reminder'")).error, "Review link already opened");

// A completed project asks for a review; a client from a site lead is not added to marketing; a bid contact is ignored.
const project = async (status, kind, email) => (await one("insert into public.projects (listing_id,name,client_name,client_email,status,lead_kind,lead_item_id) values ($1,'Job','Cy',$2,$3,$4,case when $4::text is null then null else gen_random_uuid() end) returning id", [a.l, email, status, kind])).id;
const p1 = await project("in_progress", "lead", "cy@x.com");
await as(a.u, () => q("update public.projects set status='completed' where id=$1", [p1]));
assert.equal((await one("select marketing_ok from public.contractor_customers where email='cy@x.com'")).marketing_ok, false);
assert.equal((await one("select count(*)::int n from public.outbound_messages where source_key=$1", [`project:${p1}`])).n, 1);
await q("update public.projects set status='in_progress' where id=$1", [p1]);
await q("update public.projects set status='completed' where id=$1", [p1]);
assert.equal((await one("select count(*)::int n from public.outbound_messages where source_key=$1", [`project:${p1}`])).n, 1, "not asked twice");
await project("completed", "bid", "gov@x.com");
assert.equal((await one("select count(*)::int n from public.contractor_customers where email='gov@x.com'")).n, 0);

// Campaigns: marketing consent, opt-out, 7-day gap, cancel.
const ids = (await q("select id from public.contractor_customers where listing_id=$1", [a.l])).map((r) => r.id);
const camp = (await call(a.u, "select public.queue_campaign('Spring','email','Hello','Hi {{first_name}}',$1) r", [ids])).r;
assert.deepEqual(camp, { queued: 2, skipped: 1 });
await assert.rejects(call(a.u, "select public.queue_campaign('Again','email','Hello','Hi',$1)", [ids]), /None of the chosen/);
await assert.rejects(call(a.u, "select public.queue_campaign('T','sms',null,'Hi',$1)", [ids]), /None of the chosen/);
const annToken = (await one("select token from public.outbound_messages where kind='campaign' and customer_id=$1", [ann])).token;
assert.equal(await as("", async () => (await one("select public.stop_messages($1) r", [annToken])).r, "anon"), true);
batch = await claim();
assert.deepEqual(batch.filter((m) => m.kind === "campaign").map((m) => m.to_address), ["bo@x.com"], "opted-out address is skipped");
await q("select public.finish_outbound('{}', $1::jsonb)", [JSON.stringify(Object.fromEntries(batch.map((m) => [m.id, "boom"])))]);
assert.equal((await one("select status from public.outbound_messages where id=$1", [batch[0].id])).status, "queued", "retried");
const cancelled = (await call(a.u, "select public.cancel_messages(array(select id from public.outbound_messages)) n")).n;
assert.ok(cancelled >= 1);

// Texts: Texas hours, and a STOP reply is remembered.
for (const [at, open] of [["2026-12-07T17:00:00Z", true], ["2026-12-07T15:00:00Z", false], ["2026-12-08T03:00:00Z", false], ["2026-12-06T17:00:00Z", false], ["2026-12-06T19:00:00Z", true]]) {
  assert.equal((await one("select public.sms_hours_open($1) o", [at])).o, open, at);
}
const dee = (await call(a.u, "select public.save_customer(null,'Dee','','5125550199',true,true) id")).id;
await call(a.u, "select public.request_review($1)", [[dee]]);
const text = await one("select id from public.outbound_messages where customer_id=$1 and channel='sms'", [dee]);
await q("select public.finish_outbound('{}', $1::jsonb, $2)", [JSON.stringify({ [text.id]: "stop" }), [text.id]]);
assert.equal((await one("select count(*)::int n from public.contact_optouts where address='+15125550199'")).n, 1);

// A lapsed plan stops queued messages.
await call(a.u, "select public.request_review($1)", [[(await call(a.u, "select public.save_customer(null,'Eve','eve@x.com','',false,true) id")).id]]);
await q("update public.listings set plan_until = now() - interval '1 day' where id=$1", [a.l]);
assert.equal((await claim()).length, 0);
assert.equal((await one("select m.error from public.outbound_messages m join public.contractor_customers c on c.id=m.customer_id where c.email='eve@x.com'")).error, "The Featured plan ended");
console.log("Review request tests passed");
