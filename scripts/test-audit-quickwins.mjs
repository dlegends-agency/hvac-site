// Security audit 2026-12-24, quick wins: /r/<token> only redirects to Google, the Google rating endpoint is rate limited, and the
// one-click saved-card unlock cannot charge twice. Run: npm run test:cards (runs this after scripts/test-cards.mjs)
import assert from "node:assert/strict";
import { reviewLink } from "../src/lib/review-requests.ts";
import { onRequestGet as reviewRedirect } from "../functions/r/[token].ts";
import { onRequestGet as rating } from "../functions/api/google/rating.ts";
import { onRequestPost as unlock } from "../functions/api/stripe/unlock.ts";
import { onRequestPost as unlockOpp } from "../functions/api/stripe/unlock-opportunity.ts";

const LISTING = "22222222-2222-4222-8222-222222222222";
const LEAD = "11111111-1111-4111-8111-111111111111";
const ITEM = "33333333-3333-4333-8333-333333333333";
const TOKEN = "44444444-4444-4444-8444-444444444444";
let reviewRow, stripeLog, invoiceReply;
const j = (o, status = 200) => new Response(JSON.stringify(o), { status });
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const method = init.method ?? "GET";
  if (url.endsWith("/rpc/open_review_link")) return j(reviewRow);
  if (url.endsWith("/auth/v1/user")) return j({ id: "u1", email: "o@a.com" });
  if (url.includes("/rest/v1/listing_owners")) return j([{ listing_id: LISTING }]);
  if (url.includes("/rest/v1/listing_billing")) return j([{ stripe_customer_id: "cus_1", stripe_subscription_id: null, status: null }]);
  if (url.includes("/rest/v1/lead_assignments")) return j([{ unlocked_at: null }]);
  if (url.includes("/rest/v1/listings")) return j([{ plan: "free", plan_until: null, google_place_id: null }]);
  if (url.includes("/rest/v1/leads")) return j([{ issue: "AC Not Cooling" }]);
  if (url.includes("/rest/v1/opportunity_unlocks")) return j([]);
  if (url.includes("/rest/v1/public_permits")) return j([{ summary: "Residential HVAC: replace" }]);
  if (url.includes("/rpc/")) return new Response("true");
  if (url.includes("api.stripe.com")) {
    stripeLog.push({ url, method, key: new Headers(init.headers).get("Idempotency-Key") });
    if (/\/v1\/customers\/cus_\w+$/.test(url)) return j({ id: "cus_1", invoice_settings: { default_payment_method: "pm_a" } });
    if (url.includes("/v1/payment_methods")) return j({ data: [{ id: "pm_a", customer: "cus_1", card: { brand: "visa", last4: "4242", exp_month: 12, exp_year: 2030 } }], id: "pm_a", customer: "cus_1" });
    if (url === "https://api.stripe.com/v1/invoices") return invoiceReply();
    if (url.endsWith("/v1/invoiceitems")) return j({ id: "ii_1" });
    if (url.endsWith("/finalize")) return j({ id: "in_1" });
    if (url.endsWith("/pay")) return j({ status: "paid" });
    if (url.endsWith("/void")) return j({});
    if (url.endsWith("/checkout/sessions")) return j({ url: "https://checkout.test/x" });
  }
  throw new Error("unexpected " + method + " " + url);
};

// --- /r/<token>: only Google review pages, never an arbitrary https site
assert.equal(reviewLink({ google_reviews_url: "https://evil.example/login" }), null, "a non-Google URL is not a review link");
assert.equal(reviewLink({ google_reviews_url: "https://www.google.com.evil.example/x" }), null, "look-alike hosts are refused");
assert.equal(reviewLink({ google_reviews_url: "https://evil.example/?u=https://g.page/x" }), null);
assert.equal(reviewLink({ google_reviews_url: "http://g.page/r/abc/review" }), null, "https only");
for (const ok of ["https://g.page/r/abc/review", "https://search.google.com/local/writereview?placeid=x", "https://www.google.com/maps/place/x", "https://maps.app.goo.gl/abc", "https://g.co/kgs/abc"])
  assert.equal(reviewLink({ google_reviews_url: ok }), ok, ok);
assert.match(reviewLink({ google_place_id: "ChIJ" }), /^https:\/\/search\.google\.com\/local\/writereview\?placeid=ChIJ$/);
const env = { STRIPE_SECRET_KEY: "sk_test", SUPABASE_SERVICE_ROLE_KEY: "svc", VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub", VITE_SITE_URL: "https://site.test" };
reviewRow = { place_id: null, url: "https://evil.example/phish" };
let res = await reviewRedirect({ env, request: new Request(`https://site.test/r/${TOKEN}`), params: { token: TOKEN } });
assert.equal(res.headers.get("Location"), "https://site.test/directory", "/r/ falls back to the directory instead of an off-site redirect");
reviewRow = { place_id: null, url: "https://g.page/r/abc/review" };
res = await reviewRedirect({ env, request: new Request(`https://site.test/r/${TOKEN}`), params: { token: TOKEN } });
assert.equal(res.headers.get("Location"), "https://g.page/r/abc/review");

// --- Google rating: 30 requests per minute per IP, and 60 per minute per listing from everyone together
const ratingEnv = { ...env, GOOGLE_PLACES_API_KEY: "g" };
const get = (slug, ip) => rating({ env: ratingEnv, request: new Request(`https://site.test/api/google/rating?slug=${slug}`, { headers: { "CF-Connecting-IP": ip } }) });
for (let i = 0; i < 30; i++) assert.equal((await get(`biz-${i}`, "203.0.113.5")).status, 200);
assert.equal((await get("biz-x", "203.0.113.5")).status, 429, "31st request in a minute from one IP is refused");
for (let i = 0; i < 60; i++) assert.equal((await get("hot-biz", `198.51.100.${i}`)).status, 200);
assert.equal((await get("hot-biz", "192.0.2.200")).status, 429, "one listing cannot be hammered from many IPs");

// --- saved-card unlock: Stripe idempotency keys on every step, stable across retries, and a concurrent duplicate never voids or re-charges
const post = (fn, body) => fn({ env, request: new Request("https://site.test/x", { method: "POST", headers: { Authorization: "Bearer t" }, body: JSON.stringify(body) }) });
const steps = () => stripeLog.filter((l) => /\/v1\/(invoices|invoiceitems)/.test(l.url));
stripeLog = []; invoiceReply = () => j({ id: "in_1" });
res = await post(unlock, { leadId: LEAD, useSavedCard: true });
assert.equal(res.status, 200);
const first = steps();
assert.equal(first.length, 4, "create invoice, add item, finalize, pay");
assert.ok(first.every((s) => s.key && s.key.includes(LEAD) && s.key.includes(LISTING)), "every charge step sends an Idempotency-Key naming the lead and listing");
assert.equal(new Set(first.map((s) => s.key)).size, 4, "a different key per step");
stripeLog = []; await post(unlock, { leadId: LEAD, useSavedCard: true });
assert.deepEqual(steps().map((s) => s.key), first.map((s) => s.key), "a retry (double click) reuses the same keys, so Stripe returns the first charge instead of a new one");

stripeLog = []; invoiceReply = () => j({ error: { type: "idempotency_error", message: "There is currently another in-progress request using this Stripe API key and idempotency key" } }, 409);
res = await post(unlock, { leadId: LEAD, useSavedCard: true });
assert.equal(res.status, 409, "a concurrent duplicate gets 409, not 402 (which would send the browser to Checkout and charge again)");
assert.ok(!stripeLog.some((l) => l.url.endsWith("/void") || l.url.endsWith("/checkout/sessions")), "nothing voided, no second payment started");

stripeLog = []; invoiceReply = () => j({ id: "in_1" });
res = await post(unlockOpp, { kind: "permit", itemId: ITEM, useSavedCard: true });
assert.ok(steps().length === 4 && steps().every((s) => s.key && s.key.includes(ITEM)), "permit/bid unlocks use idempotency keys too");

console.log("audit quick wins (review redirect allow-list, rating rate limit, idempotent unlock): all passed");
