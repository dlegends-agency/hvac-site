// Security audit 2026-12-24, finding 1: the public forms fail closed without the Turnstile secret, and are rate limited per IP.
// Run: npm run test:submit (runs this after scripts/test-submit.mjs)
import assert from "node:assert/strict";
import { verifyCaptcha } from "../functions/_lib/captcha.ts";
import { onRequestPost as lead } from "../functions/api/submit/lead.ts";
import { onRequestPost as contact } from "../functions/api/submit/contact.ts";

let saved = [];
const errors = [];
console.error = (...a) => errors.push(a.join(" "));
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === "https://challenges.cloudflare.com/turnstile/v0/siteverify") return new Response(JSON.stringify({ success: true }), { status: 200 });
  if (url.includes("/rest/v1/") && init.method === "POST") { saved.push(url); return new Response(null, { status: 201 }); }
  throw new Error(`unexpected fetch ${url}`);
};
const base = { SUPABASE_SERVICE_ROLE_KEY: "svc", VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub" };
const withSecret = { ...base, TURNSTILE_SECRET_KEY: "sec" };
const post = (fn, body, env = withSecret, ip = "203.0.113.7") =>
  fn({ env, request: new Request("https://site.test/api/x", { method: "POST", headers: ip ? { "CF-Connecting-IP": ip } : {}, body: JSON.stringify(body) }) });
const leadBody = { captcha: "tok", idempotency_key: "k1", source: "homepage", issue: "AC Not Cooling", urgency: "Immediately", country: "US", state: "Texas", city: "Austin", postal_code: "78701", street: "1 Main St",
  first_name: "Jane", last_name: "Doe", phone: "5125550100", email: "jane@x.com", contact_method: "Phone", property_type: "Residential", property_status: "Homeowner", referral_acknowledgment: true };

// --- fail closed: no secret means no submissions, unless a local dev server opts out explicitly
assert.equal((await verifyCaptcha(base, undefined)).ok, false, "no TURNSTILE_SECRET_KEY: the check fails closed");
assert.equal((await verifyCaptcha({ ...base, ALLOW_NO_CAPTCHA: "true" }, undefined)).ok, false, "only the exact value 1 opts out");
assert.deepEqual(await verifyCaptcha({ ...base, ALLOW_NO_CAPTCHA: "1" }, undefined), { ok: true, skipped: true }, "local dev (.dev.vars ALLOW_NO_CAPTCHA=1) may skip");
saved = []; errors.length = 0;
let res = await post(lead, leadBody, base, "198.51.100.1");
assert.equal(res.status, 503, "a missing secret is a server problem, not the visitor's: 503"); assert.equal(saved.length, 0, "nothing saved without a CAPTCHA check");
assert.ok(errors.some((e) => e.includes("TURNSTILE_SECRET_KEY")), "the missing secret is logged by name");
res = await post(lead, leadBody, { ...base, ALLOW_NO_CAPTCHA: "1" }, "198.51.100.2"); assert.equal(res.status, 200);

// --- rate limit: 5 submissions per IP per 10 minutes across the submit endpoints (in memory without a KV binding)
saved = [];
for (let i = 0; i < 5; i++) assert.equal((await post(lead, { ...leadBody, idempotency_key: `r${i}` })).status, 200, `submission ${i + 1} is allowed`);
res = await post(contact, { captcha: "tok", name: "Jo", email: "jo@x.com", topic: "General", message: "Hello there friend" });
assert.equal(res.status, 429, "the 6th submission from one IP in the window is refused"); assert.equal(saved.length, 5, "the refused one saves nothing");
assert.equal((await post(lead, leadBody, withSecret, "203.0.113.8")).status, 200, "another IP is not affected");

// --- with a KV namespace bound as RATE_LIMIT the counter lives in KV, so every edge location shares it
const kv = new Map(); const puts = [];
const RATE_LIMIT = { get: async (k) => kv.get(k) ?? null, put: async (k, v, o) => { puts.push(o); kv.set(k, v); } };
for (let i = 0; i < 5; i++) assert.equal((await post(lead, leadBody, { ...withSecret, RATE_LIMIT }, "192.0.2.9")).status, 200);
assert.equal((await post(lead, leadBody, { ...withSecret, RATE_LIMIT }, "192.0.2.9")).status, 429);
assert.ok([...kv.keys()].some((k) => k.includes("192.0.2.9")) && puts.every((o) => o.expirationTtl >= 60), "KV counter keyed by IP, with an expiry");

console.log("audit finding 1 (captcha fail-closed, rate limit): all passed");
