// Offline test of /api/analytics/google: admin check, "not configured" answer, signed service account token and report mapping.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { onRequestPost } from "../functions/api/analytics/google.ts";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
let admin = true;
const calls = [];
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
const report = (key, ...values) => ({ rows: [{ dimensionValues: [{ value: key }], metricValues: values.map((v) => ({ value: String(v) })) }] });
globalThis.fetch = async (url, init) => {
  calls.push(String(url));
  if (String(url).includes("/rpc/is_admin")) return reply(admin);
  if (String(url).includes("oauth2")) {
    assert.equal(new URLSearchParams(init.body).get("assertion").split(".").length, 3);
    return reply({ access_token: "tok" });
  }
  if (String(url).endsWith(":runRealtimeReport")) return reply(report("", 3));
  const { requests } = JSON.parse(init.body);
  assert.ok(requests.length <= 5);
  if (requests.length === 5) return reply({ reports: [report("", 10, 12, 40, 65.4, 0.5), report("20261130", 10, 40), report("/", 20), report("Direct", 12), report("Austin", 4)] });
  return reply({ reports: [report("mobile", 6), report("google", 8), report("page_view", 40)] });
};
const env = { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub", GA_PROPERTY_ID: "123", GA_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: "a@b.iam", private_key: privateKey }) };
const run = (e = env, auth = "Bearer user") => onRequestPost({ env: e, request: new Request("https://s.test/api/analytics/google", { method: "POST", headers: auth ? { Authorization: auth } : {}, body: '{"days":7}' }) });

assert.equal((await run(env, "")).status, 401);
admin = false;
assert.equal((await run()).status, 403);
assert.ok(!calls.some((u) => u.includes("google")), "no Google call for a non-admin");
admin = true;
assert.deepEqual(await (await run({ ...env, GA_PROPERTY_ID: undefined })).json(), { configured: false, missing: ["GA_PROPERTY_ID"] });
const ok = await (await run()).json();
assert.equal(ok.activeNow, 3);
assert.deepEqual(ok.totals, { users: 10, sessions: 12, views: 40, avgSeconds: 65, engagement: 0.5 });
assert.deepEqual(ok.pages, [["/", 20]]);
assert.deepEqual(ok.devices, [["mobile", 6]]);
assert.equal((await run({ ...env, GA_SERVICE_ACCOUNT_JSON: "nope" })).status, 502);
console.log("Google Analytics endpoint tests passed");
