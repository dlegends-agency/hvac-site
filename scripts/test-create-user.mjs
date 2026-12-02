// Offline test of /api/admin/create-user: only Super Admins, input checks, account creation, admin grant, duplicates.
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/admin/create-user.ts";

let superAdmin = true;
let exists = false;
const calls = [];
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  calls.push({ u, init });
  if (u.endsWith("/rpc/is_super_admin")) return reply(superAdmin);
  if (u.endsWith("/auth/v1/user")) return reply({ id: "caller-id" });
  if (u.endsWith("/auth/v1/admin/users")) return exists ? reply({ error_code: "email_exists", msg: "exists" }, 422) : reply({ id: "new-id" });
  if (u.includes("/rest/v1/admin_users")) return reply({}, 201);
  throw new Error(`unexpected ${u}`);
};
const env = { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SERVICE_ROLE_KEY: "service-secret" };
const run = (body, e = env, auth = "Bearer user") => onRequestPost({ env: e, request: new Request("https://s.test/api/admin/create-user", { method: "POST", headers: auth ? { Authorization: auth } : {}, body: JSON.stringify(body) }) });
const good = { email: "New@X.com ", password: "a-long-password-1", role: "admin" };

assert.equal((await run(good, { ...env, SUPABASE_SERVICE_ROLE_KEY: undefined })).status, 501);
assert.equal((await run(good, env, "")).status, 401);
superAdmin = false;
assert.equal((await run(good)).status, 403);
assert.ok(!calls.some((c) => c.u.includes("/auth/v1/admin/users")), "no account is created for a non-super admin");
superAdmin = true;
assert.equal((await run({ ...good, email: "nope" })).status, 400);
assert.equal((await run({ ...good, password: "short" })).status, 400);
assert.equal((await run({ ...good, role: "owner" })).status, 400);

calls.length = 0;
const ok = await run(good);
assert.equal(ok.status, 200);
const out = await ok.json();
assert.deepEqual(out, { created: true, id: "new-id", email: "new@x.com", role: "admin" });
assert.ok(!JSON.stringify(out).includes("service-secret") && !JSON.stringify(out).includes("a-long-password"));
const create = calls.find((c) => c.u.endsWith("/auth/v1/admin/users"));
assert.equal(JSON.parse(create.init.body).email_confirm, true);
const grant = calls.find((c) => c.u.includes("/rest/v1/admin_users"));
assert.deepEqual(JSON.parse(grant.init.body), { user_id: "new-id", role: "admin", added_by: "caller-id" });

calls.length = 0;
await run({ ...good, role: "none" });
assert.ok(!calls.some((c) => c.u.includes("/rest/v1/admin_users")), "account only: no admin access");
exists = true;
assert.equal((await run(good)).status, 409);
console.log("Create-user endpoint tests passed");
