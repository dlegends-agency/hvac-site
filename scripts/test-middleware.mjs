// Offline test of functions/_middleware.ts: real 301s for the old addresses, per-page head for listings and blog posts, 404s for
// unknown paths and missing slugs, and that every route in src/App.tsx is still served. HTMLRewriter is a Workers API, so a small
// stand-in built on cheerio applies the same handlers here.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as cheerio from "cheerio";

globalThis.HTMLRewriter = class {
  handlers = [];
  on(selector, handler) {
    this.handlers.push([selector, handler]);
    return this;
  }
  transform(res) {
    const handlers = this.handlers;
    const body = new ReadableStream({
      async start(c) {
        const $ = cheerio.load(await res.text());
        for (const [selector, { element }] of handlers) {
          $(selector).each((_, node) => {
            const n = $(node);
            element({
              setAttribute: (k, v) => n.attr(k, v),
              setInnerContent: (t, o) => (o?.html ? n.html(t) : n.text(t)),
              remove: () => n.remove(),
              append: (t, o) => n.append(o?.html ? t : t.replace(/&/g, "&amp;").replace(/</g, "&lt;")),
            });
          });
        }
        c.enqueue(new TextEncoder().encode($.html()));
        c.close();
      },
    });
    return new Response(body, { status: res.status, headers: res.headers });
  }
};

const { onRequest, classify, REDIRECTS, esc, headTags } = await import("../functions/_middleware.ts");
const { cleanMetaDescription } = await import("../src/lib/page-seo.ts");
const { servicePages } = await import("../src/config/serviceContent.ts");
const { locations } = await import("../src/config/locations.ts");

// --- Every route in the router is still served; every <Navigate> is a 301 to the same place. ---
const app = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
const parents = [];
let checked = 0;
for (const line of app.split("\n")) {
  if (/<\/Route>/.test(line)) parents.pop();
  const m = /<Route (?:index )?(?:path="([^"]*)")?.*?element=\{(.*)\}\s*(\/?)>/.exec(line);
  if (!m || /path=\{/.test(line)) continue; // the services/locations loops are checked below
  const own = m[1] ?? "";
  const path = own.startsWith("/") ? own : `${parents.at(-1) ?? ""}${own ? `/${own}` : ""}`;
  if (m[3] !== "/") parents.push(path);
  if (own === "*") continue;
  const sample = path.replace(/:[a-z]+/g, "some-id");
  const route = classify(sample);
  const nav = /<Navigate to="([^"]+)"/.exec(m[2]);
  if (nav) assert.deepEqual(route, { kind: "redirect", to: nav[1] }, path);
  else if (path === "/directory/:slug") assert.deepEqual(route, { kind: "listing", slug: "some-id" });
  else if (path === "/blog/:slug") assert.deepEqual(route, { kind: "post", slug: "some-id" });
  else assert.deepEqual(route, { kind: "page" }, `${path} must not 404`);
  checked++;
}
assert.ok(checked > 60, `parsed ${checked} routes from App.tsx`);
assert.equal(Object.keys(REDIRECTS).length, [...app.matchAll(/<Navigate /g)].length, "every <Navigate> has a server redirect");
for (const p of [...servicePages.map((s) => `/services/${s.slug}`), ...locations.map((l) => l.path)]) assert.deepEqual(classify(p), { kind: "page" }, p);
assert.deepEqual(classify("/about/"), { kind: "page" });
assert.deepEqual(classify("/directory/add"), { kind: "page" });
assert.deepEqual(classify("/directory/a%20b"), { kind: "listing", slug: "a b" });
for (const p of ["/this-page-does-not-exist-xyz", "/admin/nope", "/directory/a/b", "/blog/a/b", "/services/nope", "/directory/%E0%A4%A"]) {
  assert.deepEqual(classify(p), { kind: "unknown" }, p);
}

// --- End to end against the home page's HTML. ---
const HOME = `<!doctype html><html lang="en"><head><meta charset="UTF-8" />
<!--seo:start-->
<title>Texas HVAC Bidding Platform | Home</title>
<meta name="description" content="Home description" />
<meta property="og:title" content="Texas HVAC Bidding Platform | Home" />
<meta property="og:description" content="Home description" />
<meta property="og:type" content="website" />
<meta property="og:url" content="https://texashvacnetwork.com" />
<link rel="canonical" href="https://texashvacnetwork.com" />
<meta property="og:image" content="https://texashvacnetwork.com/og-default.png" />
<meta name="twitter:card" content="summary_large_image" />
<script type="application/ld+json" data-seo-jsonld>{"@type":"Organization"}</script>
<!--seo:end-->
</head><body><div id="root"><main><h1>Home</h1></main></div></body></html>`;

const listing = {
  slug: "acme-air", status: "published", business_name: `Acme "Air" <script>alert(1)</script> & Sons`, description: "Cooling & heating </script><b>",
  phone: "512-555-0100", address: "1 Main St", city: "Austin", state: "Texas", postal_code: "78701", plan: "free",
  services: ["AC Repair"], website: "https://acme.example.com", email: "hi@acme.example.com", service_areas: "Round Rock",
  business_hours: { mon: { open: "08:00", close: "17:00" } },
};
const post = {
  slug: "ac-not-cooling", status: "published", title: "Why your AC isn't cooling", excerpt: "Excerpt", meta_description: "Meta description",
  content: "## Quick checks\n\nCheck your **thermostat** and [filter guide](/services/ac-repair). Ignore [bad](javascript:alert(1)) and <b>raw</b>.\n\n- Check breaker\n- Check filter",
  cover_image: "/blog/ac-not-cooling-common-causes.svg", published_at: "2026-11-01T00:00:00Z", updated_at: "2026-11-02T00:00:00Z",
};
let db = "up";
const fetched = [];
globalThis.fetch = async (url) => {
  fetched.push(String(url));
  if (db === "down") return new Response("boom", { status: 500 });
  const u = new URL(url);
  const slug = u.searchParams.get("slug");
  const rows = u.pathname.endsWith("/public_listings") ? [listing] : [post];
  assert.equal(u.searchParams.get("status"), "eq.published");
  return Response.json(rows.filter((r) => `eq.${r.slug}` === slug));
};
const env = { VITE_SUPABASE_URL: "https://x.supabase.co", VITE_SUPABASE_PUBLISHABLE_KEY: "pub" };
const html = (body = HOME, type = "text/html; charset=utf-8") => new Response(body, { headers: { "content-type": type, etag: '"home"' } });
let nextCalls = 0;
async function get(path, { host = "texashvacnetwork.com", e = env, next = () => html(), method = "GET" } = {}) {
  const res = await onRequest({ request: new Request(`https://${host}${path}`, { method }), env: e, next: async () => (nextCalls++, next()) });
  const text = await res.text();
  return { res, text, $: cheerio.load(text) };
}
const head = ($) => ({
  title: $("title").text(),
  titles: $("title").length,
  description: $('meta[name="description"]').attr("content"),
  ogTitle: $('meta[property="og:title"]').attr("content"),
  ogUrl: $('meta[property="og:url"]').attr("content"),
  ogImage: $('meta[property="og:image"]').attr("content"),
  ogType: $('meta[property="og:type"]').attr("content"),
  canonical: $('link[rel="canonical"]').attr("href"),
  canonicals: $('link[rel="canonical"]').length,
  robots: $('meta[name="robots"]').attr("content"),
  jsonLd: $("script[data-seo-jsonld]").map((_, s) => $(s).text()).get(),
  root: $("#root").html(),
});

// Redirects: real 301s, query string kept, no page fetched.
nextCalls = 0;
for (const [from, to] of Object.entries(REDIRECTS)) {
  const { res } = await get(`${from}?utm_source=x`);
  assert.equal(res.status, 301, from);
  assert.equal(res.headers.get("location"), `${to}?utm_source=x`);
}
assert.equal((await get("/find-a-contractor/")).res.status, 301);
assert.equal(nextCalls, 0);

// Listing: per-page head, everything escaped, free plan hides opening hours (as on the page).
{
  const { res, text, $ } = await get("/directory/acme-air");
  const h = head($);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("etag"), null);
  assert.equal(h.titles, 1);
  assert.equal(h.title, `Acme "Air" <script>alert(1)</script> & Sons | HVAC in Austin, Texas`);
  assert.equal(h.ogTitle, h.title);
  assert.equal(h.description, "Cooling & heating </script><b>");
  assert.equal(h.canonical, "https://texashvacnetwork.com/directory/acme-air");
  assert.equal(h.ogUrl, h.canonical);
  assert.equal(h.ogImage, "https://texashvacnetwork.com/og-default.png");
  assert.equal(h.canonicals, 1);
  assert.equal(h.robots, undefined);
  assert.equal($("#root").attr("data-fallback"), "1");
  assert.equal($("h1").length, 1);
  assert.equal($("h1").text(), listing.business_name);
  assert.ok($('a[href="tel:5125550100"]').length >= 1, "server HTML links phone");
  assert.ok($('a[href="/hvac-contractor-austin"]').length >= 1, "server HTML links matching city page");
  assert.ok(!text.includes("Round Rock") && !text.includes("hi@acme.example.com"), "free listing hides paid-only fields in server HTML");
  assert.equal($("script").length, 1, "no injected <script>: only the JSON-LD");
  assert.equal($("b").length, 0, "no injected markup");
  assert.ok(!text.includes("Home description") && !text.includes("Bidding Platform"), "no home page tags left");
  assert.equal(h.jsonLd.length, 1);
  assert.ok(!h.jsonLd[0].includes("</script>"), "JSON-LD cannot close its script tag");
  const ld = JSON.parse(h.jsonLd[0]);
  assert.equal(ld["@type"], "HVACBusiness");
  assert.equal(ld.name, listing.business_name);
  assert.equal(ld.url, "https://texashvacnetwork.com/directory/acme-air");
  assert.equal(ld.openingHoursSpecification, undefined);
}
// A featured listing keeps its opening hours, services, website and service areas.
listing.plan = "featured";
{
  const { $, text } = await get("/directory/acme-air");
  assert.equal(JSON.parse(head($).jsonLd[0]).openingHoursSpecification.length, 1);
  assert.ok(text.includes("Round Rock") && text.includes("AC Repair") && text.includes("8:00 AM"), "featured listing shows paid fields");
}

// Blog post.
{
  const { res, text, $ } = await get("/blog/ac-not-cooling/");
  const h = head($);
  assert.equal(res.status, 200);
  assert.equal(h.title, "Why your AC isn't cooling");
  assert.equal(h.description, "Meta description");
  assert.equal(h.ogType, "article");
  assert.equal(h.canonical, "https://texashvacnetwork.com/blog/ac-not-cooling");
  assert.equal(h.ogImage, "https://texashvacnetwork.com/blog/ac-not-cooling-common-causes.svg");
  assert.equal($("#root").attr("data-fallback"), "1");
  assert.equal($("h1").text(), post.title);
  assert.equal($("h2").text(), "Quick checks");
  assert.equal($("strong").text(), "thermostat");
  assert.equal($("li").length, 2);
  assert.equal($('a[href="/services/ac-repair"]').text(), "filter guide");
  assert.equal($('a[href^="javascript:"]').length, 0, "javascript: link stripped");
  assert.equal($("b").length, 0, "raw <b> escaped");
  assert.ok(text.includes("&lt;b&gt;raw&lt;/b&gt;"));
  const ld = JSON.parse(h.jsonLd[0]);
  assert.equal(ld["@type"], "BlogPosting");
  assert.equal(ld.mainEntityOfPage, "https://texashvacnetwork.com/blog/ac-not-cooling");
}

// Missing slugs and unknown paths: 404, noindex, no canonical, no home page head, empty root (no hydration of the home page).
for (const [path, title] of [["/directory/gone", "Listing not found"], ["/blog/gone", "Article not found"], ["/this-page-does-not-exist-xyz", "Page not found | Texas HVAC Network"], ["/admin/nope", "Page not found | Texas HVAC Network"]]) {
  const { res, text, $ } = await get(path);
  const h = head($);
  assert.equal(res.status, 404, path);
  assert.equal(h.title, title);
  assert.equal(h.robots, "noindex, nofollow");
  assert.equal(h.canonicals, 0);
  assert.equal(h.ogUrl, undefined);
  assert.deepEqual(h.jsonLd, []);
  assert.equal(h.root, "");
  assert.ok(!text.includes("Bidding Platform"));
}

// Database unreachable or not configured: never a 404, falls back to the old behaviour (canonical for the page asked for).
for (const [mode, e] of [["down", env], ["up", {}]]) {
  db = mode;
  const { res, $ } = await get("/directory/whatever", { e });
  assert.equal(res.status, 200);
  assert.equal(head($).canonical, "https://texashvacnetwork.com/directory/whatever");
  assert.equal(head($).root, "");
}
db = "up";

// Untouched: prerendered pages, real files, API, other functions, non-GET, the www redirect, preview noindex.
assert.equal((await get("/about")).text, HOME);
assert.equal((await get("/hvac-contractor-austin")).res.status, 200);
fetched.length = 0;
const svg = await get("/blog/ac-not-cooling-common-causes.svg", { next: () => html("<svg/>", "image/svg+xml") });
assert.equal(svg.text, "<svg/>");
assert.equal(fetched.length, 0, "no database call for a static file");
assert.equal((await get("/api/anything", { next: () => new Response("api") })).text, "api");
assert.equal((await get("/r/123", { next: () => new Response(null, { status: 302 }) })).res.status, 302);
assert.equal((await get("/nope", { method: "POST" })).res.status, 200);
const www = await get("/blog", { host: "www.texashvacnetwork.com" });
assert.equal(www.res.status, 301);
assert.equal(www.res.headers.get("location"), "https://texashvacnetwork.com/blog");
const preview = await get("/nope", { host: "abc.hvac-site-4i7.pages.dev" });
assert.equal(preview.res.status, 404);
assert.equal(preview.res.headers.get("x-robots-tag"), "noindex, nofollow");

assert.equal(esc(`<a href="x" title='y'>&</a>`), "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
// Meta description cleanup: word-boundary ellipsis and "a" -> "an" before vowel/HVAC words.
assert.equal(cleanMetaDescription("Acme is a Electrician business in Austin, Texas."), "Acme is an Electrician business in Austin, Texas.");
assert.equal(cleanMetaDescription("Acme is a HVAC business in Austin, Texas."), "Acme is an HVAC business in Austin, Texas.");
const longDesc = "1 Priority Environmental Services, Llc appears in public government vendor records (Texas Comptroller Centralized Master Bidders List (CMBL)) for heating, air conditioning and ventilation.";
const cleanedLong = cleanMetaDescription(longDesc);
assert.ok(cleanedLong.length <= 155 && cleanedLong.endsWith("…") && !cleanedLong.endsWith(" ,…"), cleanedLong);
assert.ok(cleanedLong.endsWith("for…") || cleanedLong.endsWith("heating…"), cleanedLong);
for (const slug of ["fort-worth", "katy", "spring", "plano"]) {
  assert.equal((await get(`/hvac-contractor-${slug}`)).res.status, 200);
}
// The raw tags (before any re-parsing) carry no live markup.
const raw = headTags({ title: `a"><script>x</script>`, description: `d' onload='x`, path: "/p?a=1&b=<2>", jsonLd: { t: "</script><script>x</script>\u2028" } });
assert.ok(!/<script>x/.test(raw) && !raw.includes(`"><`) && !raw.includes("'x"), raw);
assert.ok(raw.includes("\\u003c/script\\u003e") && raw.includes("\\u2028"), raw);
assert.equal((raw.match(/<script/g) || []).length, 1);
assert.equal((raw.match(/<\/script>/g) || []).length, 1);
console.log(`Middleware tests passed (${checked} routes from App.tsx)`);
