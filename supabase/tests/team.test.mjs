// Admin team: roles, guards and the first accounts, on the real schema files in in-memory Postgres (PGlite).
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/team.test.mjs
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
await db.exec("alter table auth.users add column last_sign_in_at timestamptz"); // Supabase has this column
const uid = async (email) => (await db.query("insert into auth.users (email) values ($1) returning id", [email])).rows[0].id;
const q = async (sql, p) => (await db.query(sql, p)).rows;
const team = await uid("team@digitallegendsagency.com");
const jarvis = await uid("jarvisdigitallegends@agentmail.to");
const olduser = await uid("old@x.com");
await q("insert into public.admin_users (user_id) values ($1)", [olduser]); // an admin from before roles existed
await db.exec(read("update-2026-12-02-admin-team.sql"));
await db.exec(read("update-2026-12-02-admin-team.sql")); // safe to run twice
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated");
const roles = Object.fromEntries((await q("select u.email, a.role from public.admin_users a join auth.users u on u.id = a.user_id")).map((r) => [r.email, r.role]));
assert.deepEqual(roles, { "team@digitallegendsagency.com": "super_admin", "jarvisdigitallegends@agentmail.to": "admin", "old@x.com": "admin" });

const as = async (user, sql, p) => {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
  await db.exec("set role authenticated");
  try { return await q(sql, p); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.sub','',false)"); }
};
assert.equal((await as(team, "select public.is_super_admin() v"))[0].v, true);
assert.equal((await as(jarvis, "select public.is_super_admin() v"))[0].v, false);
assert.equal((await as(jarvis, "select * from public.admin_team()")).length, 3, "an admin can see the team");
assert.equal((await as(await uid("nobody@x.com"), "select * from public.admin_team()")).length, 0, "a non-admin cannot");
const you = (await as(team, "select * from public.admin_team()")).filter((r) => r.is_you);
assert.deepEqual(you.map((r) => r.email), ["team@digitallegendsagency.com"]);

await assert.rejects(as(jarvis, "select public.super_set_role($1, 'super_admin')", [olduser]), /Super Admins only/);
await assert.rejects(as(jarvis, "select public.super_grant_by_email('old@x.com', 'super_admin')"), /Super Admins only/);
await assert.rejects(as(jarvis, "update public.admin_users set role = 'super_admin' where user_id = $1", [jarvis]), /permission denied|policy/);
await assert.rejects(as(team, "select public.super_set_role($1, 'admin')", [team]), /cannot change your own role/);
await as(team, "select public.super_set_role($1, 'super_admin')", [jarvis]);
await assert.rejects(as(team, "select public.super_grant_by_email('ghost@x.com')"), /No account/);
await as(team, "select public.super_grant_by_email('new@x.com')").catch(() => {});
const fresh = await uid("fresh@x.com");
await as(team, "select public.super_grant_by_email('Fresh@X.com', 'admin')");
assert.equal((await q("select role from public.admin_users where user_id=$1", [fresh]))[0].role, "admin");
await as(jarvis, "select public.super_set_role($1, 'remove')", [fresh]);
assert.equal((await q("select count(*)::int n from public.admin_users where user_id=$1", [fresh]))[0].n, 0);
await assert.rejects(as(team, "select public.super_set_role($1, 'wizard')", [olduser]), /Unknown role/);

// The last Super Admin can never go away, however it is attempted.
await as(team, "select public.super_set_role($1, 'admin')", [jarvis]);
await assert.rejects(q("update public.admin_users set role = 'admin' where user_id = $1", [team]), /at least one Super Admin/);
await assert.rejects(q("delete from public.admin_users where user_id = $1", [team]), /at least one Super Admin/);
console.log("Admin team tests passed");
