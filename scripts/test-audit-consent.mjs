// Security audit 2026-12-24, findings 4 and 5: two consent boxes recorded separately, and the consent record is never dropped.
// Run: npm run test:submit (runs this after scripts/test-submit.mjs)
import assert from "node:assert/strict";
import * as consent from "../src/lib/lead-consent.ts";
import { onRequestPost as lead } from "../functions/api/submit/lead.ts";

let saved, statuses;
const errors = [];
console.error = (...a) => errors.push(a.join(" "));
const reset = () => { saved = []; statuses = []; errors.length = 0; };
globalThis.fetch = async (url, init = {}) => {
  url = String(url);
  if (url === "https://challenges.cloudflare.com/turnstile/v0/siteverify") return new Response(JSON.stringify({ success: true }), { status: 200 });
  if (url.includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "user-1", email: "ann@x.com" }), { status: 200 });
  if (url.includes("/rest/v1/leads") && init.method === "POST") {
    saved.push(JSON.parse(init.body));
    const next = statuses.shift() ?? [201, null];
    return new Response(next[1] ? JSON.stringify(next[1]) : null, { status: next[0] });
  }
  throw new Error(`unexpected fetch ${url}`);
};
const env = { SUPABASE_SERVICE_ROLE_KEY: "svc", VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub", TURNSTILE_SECRET_KEY: "sec" };
const post = (body, headers = {}) => lead({ env, request: new Request("https://site.test/api/submit/lead", { method: "POST", headers, body: JSON.stringify(body) }) });
const leadBody = { captcha: "tok", idempotency_key: "k1", source: "homepage", issue: "AC Not Cooling", urgency: "Immediately", country: "US", state: "Texas", city: "Austin", postal_code: "78701", street: "1 Main St",
  first_name: "Jane", last_name: "Doe", phone: "5125550100", email: "jane@x.com", contact_method: "Phone", property_type: "Residential", property_status: "Homeowner", referral_acknowledgment: true, marketing_consent: false };
const missingColumn = (col) => [400, { code: "PGRST204", message: `Could not find the '${col}' column of 'leads' in the schema cache` }];

// --- finding 4: the required box only covers sharing; automated calls/texts are a separate, optional box
assert.equal(typeof consent.LEAD_SHARE_CONSENT_TEXT, "string", "required (sharing) wording exported");
assert.equal(typeof consent.LEAD_AUTOCONTACT_CONSENT_TEXT, "string", "optional (automated calls/texts) wording exported");
assert.doesNotMatch(consent.LEAD_SHARE_CONSENT_TEXT, /automat|not a condition|isn't a condition/i, "the required box neither covers autodialing nor claims to be optional");
assert.match(consent.LEAD_AUTOCONTACT_CONSENT_TEXT, /automated/i); assert.match(consent.LEAD_AUTOCONTACT_CONSENT_TEXT, /STOP/); assert.match(consent.LEAD_AUTOCONTACT_CONSENT_TEXT, /not a condition/i);
assert.notEqual(consent.LEAD_CONSENT_VERSION, "2026-12-22", "wording changed, so the version is bumped");

reset(); let res = await post(leadBody);
assert.equal(res.status, 200, "a lead without the optional box is accepted");
assert.equal(saved[0].consent_text, consent.LEAD_SHARE_CONSENT_TEXT); assert.equal(saved[0].consent_version, consent.LEAD_CONSENT_VERSION);
assert.equal(saved[0].autocontact_consent, false, "the optional box is recorded as not given");
assert.equal(saved[0].autocontact_consent_text, null); assert.equal(saved[0].autocontact_consent_at, null);

reset(); res = await post({ ...leadBody, autocontact_consent: true, autocontact_consent_text: "forged" });
assert.equal(res.status, 200);
assert.equal(saved[0].autocontact_consent, true); assert.equal(saved[0].autocontact_consent_text, consent.LEAD_AUTOCONTACT_CONSENT_TEXT, "server sets the wording, never the browser");
assert.ok(!Number.isNaN(Date.parse(saved[0].autocontact_consent_at)) && !Number.isNaN(Date.parse(saved[0].consent_at)), "each consent has its own time");
reset(); res = await post({ ...leadBody, autocontact_consent: "yes" }); assert.equal(res.status, 400, "the optional box must be a boolean");
reset(); res = await post({ ...leadBody, referral_acknowledgment: false, autocontact_consent: true }); assert.equal(res.status, 400, "the sharing box is still required"); assert.equal(saved.length, 0);

// --- finding 5: never save a lead without its consent record
reset(); statuses = [missingColumn("consent_text")]; res = await post(leadBody);
assert.equal(res.status, 503, "consent columns missing: refuse loudly"); assert.equal(saved.length, 1, "no second insert without the consent record");
assert.ok(errors.some((e) => /consent/i.test(e) && /update-2026-12-2\d/.test(e)), "the error log names the migration to run");
reset(); statuses = [missingColumn("autocontact_consent")]; res = await post(leadBody); assert.equal(res.status, 503); assert.equal(saved.length, 1);
reset(); statuses = [[400, { code: "23514", message: "violates check constraint" }]]; res = await post(leadBody);
assert.equal(res.status, 400, "an ordinary bad request is still a 400"); assert.equal(saved.length, 1, "and is not retried without consent");
reset(); statuses = [missingColumn("customer_id"), [201, null]]; res = await post(leadBody, { Authorization: "Bearer abc" });
assert.equal(res.status, 200, "only a missing customer_id column is retried"); assert.equal(saved.length, 2);
assert.ok(!("customer_id" in saved[1]) && saved[1].consent_text === consent.LEAD_SHARE_CONSENT_TEXT, "the retry keeps the consent record");
assert.ok(saved.every((s) => s.consent_text && s.consent_at && "autocontact_consent" in s), "every insert carries the consent record");

console.log("audit findings 4 and 5 (split consent, consent never dropped): all passed");
