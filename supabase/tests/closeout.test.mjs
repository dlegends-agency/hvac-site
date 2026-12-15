// Closing a job: In progress and Closed stages, before / after photos, the completion report, and the rule that a job cannot be Completed without them.
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/closeout.test.mjs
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
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-profiles.sql", "schema-customers.sql", "schema-flow.sql", "schema-messages.sql", "schema-revamp.sql", "schema-myleads.sql", "schema-projects.sql", "schema-bidprep.sql", "schema-bookings.sql", "update-2026-12-15-closeout.sql"]) {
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

const mkLead = async (listing, issue = "AC Not Cooling") => {
  const id = (await q("insert into public.leads (issue, urgency, country, state, city, postal_code, street, first_name, last_name, phone, email, contact_method, property_type, property_status, referral_acknowledgment, status, source, description) values ($1,'Immediately','US','Texas','Austin','78701','1 Main St','Jane','Doe','5125550100','jane@x.com','Phone','Residential','Homeowner',true,'new','homepage','x') returning id", [issue]))[0].id;
  await q("insert into public.lead_assignments (lead_id, listing_id, source) values ($1,$2,'auto') on conflict do nothing", [id, listing]);
  await q("select public.unlock_lead($1::uuid,$2::uuid,500,$3)", [id, listing, 'cs_' + id]);
  return id;
};
const stage = async (listing, kind, item) => (await q("select stage from public.lead_pipeline where listing_id=$1 and kind=$2 and item_id=$3", [listing, kind, item]))[0]?.stage;
const timeline = async (listing, item) => (await q("select body from public.lead_activities where listing_id=$1 and item_id=$2 order by id", [listing, item])).map((r) => r.body);

const projectOf = async (user, lead) => (await one(user, "select public.convert_lead_to_project('lead',$1,'Residential HVAC','Install',5000,'ok') as id", [lead])).id;
const wonLead = async (L) => {
  const lead = await mkLead(L.id);
  await run(L.user, "insert into public.lead_pipeline (listing_id, kind, item_id, title) values ($1,'lead',$2,'AC install')", [L.id, lead]);
  await run(L.user, "update public.lead_pipeline set stage='won' where listing_id=$1 and kind='lead' and item_id=$2", [L.id, lead]);
  return lead;
};
const pstatus = async (id) => (await q("select status from public.projects where id=$1", [id]))[0].status;
const path = (L, proj, name) => `${L.id}/${proj}/${name}`;
const add = (L, proj, phase, name, p = path(L, proj, name)) => one(L.user, "select public.add_project_media($1,$2,$3,$4,'image/jpeg',1000,'x') as id", [proj, phase, p, name]);

// ---- labels
assert.equal((await q("select public.stage_label('interested') a, public.stage_label('quoted') b, public.stage_label('in_progress') c, public.stage_label('closed') d, public.stage_status('closed') e, public.stage_status('in_progress') f"))[0].c, "In progress");
const lab = (await q("select public.stage_label('interested') a, public.stage_label('quoted') b, public.stage_label('closed') d, public.stage_status('closed') e"))[0];
assert.deepEqual([lab.a, lab.b, lab.d, lab.e], ["Replied", "Proposal sent", "Closed", "won"]);

// ---- a won lead becomes a job
const lead = await wonLead(A);
const proj = await projectOf(A.user, lead);
assert.equal(await pstatus(proj), "awarded");
assert.equal(await stage(A.id, "lead", lead), "converted");

// ---- the first "before" photo starts the work by itself
await assert.rejects(() => add(A, proj, "before", "b1.jpg", `${B.id}/${proj}/b1.jpg`), /Invalid file location/, "a path in another business's folder");
await assert.rejects(() => add(A, proj, "before", "b1.jpg", `${A.id}/${lead}/b1.jpg`), /Invalid file location/, "a path outside this job's folder");
await assert.rejects(() => one(B.user, "select public.add_project_media($1,'before',$2,'b1.jpg','image/jpeg',1,null)", [proj, path(A, proj, "b1.jpg")]), /Project not found/, "another business cannot add");
await assert.rejects(() => add(A, proj, "during", "x.jpg"), /Invalid photo type/);
await add(A, proj, "after", "a0.jpg");
assert.equal(await pstatus(proj), "awarded", "an after photo alone does not start the work");
const b1 = (await add(A, proj, "before", "b1.jpg")).id;
assert.equal(await pstatus(proj), "in_progress", "the first before photo moves the job to In progress");
assert.equal(await stage(A.id, "lead", lead), "in_progress", "and the lead follows");
assert.equal((await q("select contractor_status s from public.lead_assignments where lead_id=$1 and listing_id=$2", [lead, A.id]))[0].s, "won", "the older status stays Won");

// ---- privacy
assert.equal((await run(A.user, "select id from public.project_media where project_id=$1", [proj])).rows.length, 2, "the owner sees the files");
assert.equal((await run(B.user, "select id from public.project_media where project_id=$1", [proj])).rows.length, 0, "another business sees none");
await assert.rejects(() => run(A.user, "insert into public.project_media (project_id, listing_id, phase, storage_path) values ($1,$2,'after','x')", [proj, A.id]), /permission denied/, "no direct inserts");

// ---- Completed only through the close-out
await assert.rejects(() => run(A.user, "update public.projects set status='completed' where id=$1", [proj]), /Close the job from its Close-out tab/, "a direct change is refused");
await assert.rejects(() => run(B.user, "select public.close_project($1,'Finished the install and tested everything.')", [proj]), /Project not found/);
await assert.rejects(() => run(A.user, "select public.close_project($1,'short')", [proj]), /completion report/);
// one before (b1.jpg) and one after (a0.jpg) are there, so the close works
await run(A.user, "select public.close_project($1,'Installed the new 3-ton unit, tested airflow and left the thermostat set to 74.', date '2026-12-20')", [proj]);
assert.equal(await pstatus(proj), "completed");
assert.equal(await stage(A.id, "lead", lead), "closed", "the lead is Closed");
const done = (await q("select completion_summary s, completed_on::text d from public.projects where id=$1", [proj]))[0];
assert.match(done.s, /3-ton unit/);
assert.equal(done.d, "2026-12-20");
assert.ok((await timeline(A.id, lead)).includes("Status: Closed"), "the lead timeline says Closed");
await run(A.user, "select public.close_project($1,'ignored second call with enough words')", [proj]); // closing twice is harmless
assert.match((await q("select completion_summary s from public.projects where id=$1", [proj]))[0].s, /3-ton unit/, "the report is not overwritten");

// ---- a closed job is locked, a reopened one is not
await assert.rejects(() => add(A, proj, "after", "a2.jpg"), /This job is closed/);
await assert.rejects(() => run(A.user, "select public.remove_project_media($1)", [b1]), /This job is closed/);
await run(A.user, "update public.projects set status='in_progress' where id=$1", [proj]);
assert.equal(await stage(A.id, "lead", lead), "in_progress", "reopening takes the lead back to In progress");
const removed = (await one(A.user, "select public.remove_project_media($1) as p", [b1])).p;
assert.equal(removed, path(A, proj, "b1.jpg"), "removing a file returns its path so the browser can delete it");
await assert.rejects(() => run(B.user, "select public.remove_project_media($1)", [b1]), /File not found/);
await assert.rejects(() => run(A.user, "select public.close_project($1,'Installed the new unit and tested it well enough.')", [proj]), /Add at least one before photo/, "the before photo is gone");

// ---- the photos are checked one by one
const half = (await one(A.user, "insert into public.projects (listing_id, name, status) values ($1,'Half done','in_progress') returning id", [A.id])).id;
await assert.rejects(() => run(A.user, "select public.close_project($1,'Replaced the capacitor and checked the system run.')", [half]), /Add at least one before photo/);
await add(A, half, "before", "b.jpg");
await assert.rejects(() => run(A.user, "select public.close_project($1,'Replaced the capacitor and checked the system run.')", [half]), /Add at least one after photo/);
await add(A, half, "report", "r.pdf");
await assert.rejects(() => run(A.user, "select public.close_project($1,'Replaced the capacitor and checked the system run.')", [half]), /Add at least one after photo/, "a report file is not a photo");
const early = (await one(A.user, "insert into public.projects (listing_id, name, status) values ($1,'Not started','evaluating') returning id", [A.id])).id;
await assert.rejects(() => run(A.user, "select public.close_project($1,'Replaced the capacitor and checked the system run.')", [early]), /Only an awarded or in-progress job/);

// ---- a job with no lead behind it closes too, and the file cap holds
const solo = (await one(A.user, "insert into public.projects (listing_id, name, status) values ($1,'Walk-in repair','in_progress') returning id", [A.id])).id;
await add(A, solo, "before", "b.jpg"); await add(A, solo, "after", "a.jpg"); await add(A, solo, "report", "r.pdf");
await run(A.user, "select public.close_project($1,'Replaced the capacitor and checked the system run.')", [solo]);
assert.equal(await pstatus(solo), "completed");
const capped = (await one(A.user, "insert into public.projects (listing_id, name, status) values ($1,'Big job','in_progress') returning id", [A.id])).id;
for (let i = 0; i < 60; i++) await q("insert into public.project_media (project_id, listing_id, phase, storage_path) values ($1,$2,'before',$3)", [capped, A.id, `${A.id}/${capped}/f${i}.jpg`]);
await assert.rejects(() => add(A, capped, "after", "over.jpg"), /up to 60 files/);

// ---- safe to run again, and it leaves the data alone
await db.exec(read("update-2026-12-15-closeout.sql"));
assert.equal(await pstatus(proj), "in_progress");

console.log("closeout tests passed");
