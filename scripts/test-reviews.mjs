// Offline test of review requests: message wording, the sender, the review link, CSV import and Google review parsing.
import assert from "node:assert/strict";
import { renderEmail, renderSms } from "../functions/_lib/outbound.ts";
import { parseReviews } from "../functions/_lib/google.ts";
import { onRequestGet, onRequestPost } from "../functions/api/reviews/send.ts";
import { onRequestGet as openLink } from "../functions/r/[token].ts";
import { readCustomerCsv, reviewLink } from "../src/lib/review-requests.ts";

const row = (over = {}) => ({ id: "1", channel: "email", kind: "review", subject: null, body: null, token: "11111111-1111-1111-1111-111111111111", to_address: "ann@x.com", customer_name: "Ann Lee", business_name: "Cool Air", business_email: "hi@cool.com", business_address: "1 Main St, Austin, TX 78701", ...over });
const site = "https://example.test";

const mail = renderEmail(row(), site);
assert.equal(mail.subject, "How did we do, Ann?");
assert.match(mail.text, /https:\/\/example\.test\/r\/11111111/);
assert.match(mail.text, /unsubscribe\?m=11111111/);
assert.match(mail.html, /Write a Google review/);
assert.match(mail.html, /1 Main St/);
assert.match(renderEmail(row({ body: "<script>x</script>" }), site).html, /&lt;script&gt;/);
assert.match(renderEmail(row({ body: "No link here" }), site).text, /\/r\/11111111/, "a review request always carries the link");
assert.doesNotMatch(renderEmail(row({ kind: "campaign", subject: "Offer", body: "Hello" }), site).text, /\/r\//);
const sms = renderSms(row({ channel: "sms", kind: "campaign", body: "Tune-up time, {{first_name}}" }), site);
assert.equal(sms, "Cool Air: Tune-up time, Ann\nReply STOP to opt out.");

assert.equal(reviewLink({ google_place_id: "ChIJx" }), "https://search.google.com/local/writereview?placeid=ChIJx");
assert.equal(reviewLink({ google_reviews_url: "javascript:alert(1)" }), null);
assert.deepEqual(readCustomerCsv('First Name,Last Name,E-mail,Mobile\nAnn,Lee,ann@x.com,"(512) 555-0100"\nNobody,,,'), [{ name: "Ann Lee", email: "ann@x.com", phone: "(512) 555-0100" }]);
assert.deepEqual(readCustomerCsv("a,b\n1,2"), []);

const reviews = parseReviews({ reviews: [
  { rating: 5, text: { text: "Great" }, relativePublishTimeDescription: "a week ago", googleMapsUri: "https://www.google.com/maps/reviews/x", authorAttribution: { displayName: "Sam", uri: "https://evil.test/", photoUri: "https://lh3.googleusercontent.com/a" } },
  { rating: 9, authorAttribution: { displayName: "bad" } },
] });
assert.equal(reviews.length, 1);
assert.equal(reviews[0].authorUrl, null);
assert.equal(reviews[0].authorPhoto, "https://lh3.googleusercontent.com/a");

const env = { NOTIFY_SECRET: "s", SUPABASE_SERVICE_ROLE_KEY: "k", VITE_SUPABASE_URL: "https://db.test", VITE_SITE_URL: site, RESEND_API_KEY: "r", NOTIFY_FROM_EMAIL: "Site <a@b.com>", TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+15125550000" };
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  calls.push({ u, body: init.body });
  if (u.endsWith("claim_outbound")) return Response.json([row(), row({ id: "2", channel: "sms", to_address: "+15125550100" }), row({ id: "3", channel: "sms", to_address: "+15125550101" })]);
  if (u.includes("api.twilio.com")) return String(init.body).includes("0101") ? Response.json({ code: 21610 }, { status: 400 }) : Response.json({});
  if (u.endsWith("open_review_link")) return Response.json({ place_id: "ChIJx", url: null });
  return Response.json({});
};
const post = (secret) => onRequestPost({ env, request: new Request(`${site}/api/reviews/send`, { method: "POST", headers: { "X-Notify-Secret": secret } }) });
assert.equal((await post("wrong")).status, 403);
assert.equal(calls.length, 0);
assert.deepEqual(await (await post("s")).json(), { sent: 2, failed: 1, more: false });
const finish = JSON.parse(calls.at(-1).body);
assert.deepEqual(finish.p_sent, ["1", "2"]);
assert.deepEqual(finish.p_optout, ["3"]);
assert.deepEqual(await (await onRequestGet({ env: { RESEND_API_KEY: "r", NOTIFY_FROM_EMAIL: "a@b.com" } })).json(), { email: true, sms: false });

const go = (token) => openLink({ env, request: new Request(`${site}/r/${token}`), params: { token } });
assert.equal((await go("11111111-1111-1111-1111-111111111111")).headers.get("Location"), "https://search.google.com/local/writereview?placeid=ChIJx");
assert.equal((await go("nonsense")).headers.get("Location"), `${site}/directory`);
console.log("Review request sender tests passed");
