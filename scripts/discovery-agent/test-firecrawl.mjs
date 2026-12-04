// Offline test of the optional Firecrawl fallback: off by default, only for missing details, robots.txt and refusals respected, page cap.
import assert from "node:assert/strict";
import { firecrawlConfig, firecrawlSummary, renderPage, resetFirecrawlBudget } from "./firecrawl.mjs";
import { readSite } from "./site.mjs";

assert.equal(firecrawlConfig({}), null);
assert.deepEqual(firecrawlConfig({ FIRECRAWL_API_KEY: "fc-x" }), { url: "https://api.firecrawl.dev", key: "fc-x", max: 200 });
assert.deepEqual(firecrawlConfig({ FIRECRAWL_API_URL: "http://localhost:3002/", FIRECRAWL_MAX_PAGES: "5" }), { url: "http://localhost:3002", key: null, max: 5 });

const html = (body) => new Response(`<html><head><title>Cool HVAC</title></head><body>${body}</body></html>`, { headers: { "content-type": "text/html" } });
let calls = [];
const sites = {
  "https://js.test/": () => html("<div id=app></div>"),
  "https://full.test/": () => html('<a href="tel:5125550100">call</a> <a href="mailto:info@full.test">mail</a> HVAC 1 Main St, Austin, TX 78701'),
  "https://no.test/": () => new Response("no", { status: 403 }),
  "https://robots.test/robots.txt": () => new Response("User-agent: *\nDisallow: /"),
};
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.endsWith("/v2/scrape")) {
    const body = JSON.parse(init.body);
    calls.push(body.url);
    assert.equal(body.proxy, "basic");
    return new Response(JSON.stringify({ success: true, data: { rawHtml: '<a href="tel:5125550111">x</a><a href="mailto:office@js.test">m</a> HVAC', metadata: { statusCode: 200, url: body.url } } }));
  }
  return sites[u]?.() ?? new Response("missing", { status: 404 });
};

delete process.env.FIRECRAWL_API_KEY; delete process.env.FIRECRAWL_API_URL;
assert.equal((await readSite("https://js.test/", { politeMs: 0 })).email, null);
assert.equal(calls.length, 0, "off unless configured");

process.env.FIRECRAWL_API_KEY = "fc-test";
resetFirecrawlBudget();
const found = await readSite("https://js.test/", { politeMs: 0 });
assert.equal(found.email, "office@js.test");
assert.equal(found.rendered, true);
assert.deepEqual(calls, ["https://js.test/"], "stops as soon as nothing is missing");

calls = [];
await readSite("https://full.test/", { politeMs: 0 });
assert.equal(calls.length, 0, "no credits spent when the plain read found everything");
assert.equal((await readSite("https://no.test/", { politeMs: 0 })).ok, false);
assert.equal((await readSite("https://robots.test/", { politeMs: 0 })).ok, false);
assert.equal(calls.length, 0, "a refusal or robots.txt is never worked around");
assert.equal((await readSite("https://gone.test/", { politeMs: 0 })).ok, false);
const mocked = globalThis.fetch;
globalThis.fetch = async (url, init) => { if (String(url).startsWith("https://nodns.test")) throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }); return mocked(url, init); };
assert.equal((await readSite("https://nodns.test/", { politeMs: 0 })).reason, "fetch failed");
globalThis.fetch = mocked;
assert.equal(calls.length, 0, "no credits spent on an address that does not exist");

const env = { FIRECRAWL_API_KEY: "fc-secret" };
resetFirecrawlBudget();
assert.match(firecrawlSummary({}), /off/);
assert.match(firecrawlSummary(env), /0 pages sent/);

resetFirecrawlBudget();
const config = { url: "https://fc.test", key: null, max: 1 };
assert.ok((await renderPage("https://js.test/", config)).html);
assert.match((await renderPage("https://js.test/", config)).error, /limit/);
resetFirecrawlBudget();
let asked = 0;
const broke = async () => { asked++; return new Response("pay", { status: 402 }); };
await renderPage("https://js.test/", { ...config, max: 10 }, broke);
await renderPage("https://js.test/", { ...config, max: 10 }, broke);
assert.equal(asked, 1, "out of credits stops the run's requests");
const summary = firecrawlSummary(env);
assert.match(summary, /1 pages sent, 0 read, 1 not read \(last problem: Firecrawl HTTP 402\)\. Stopped early/);
assert.doesNotMatch(summary, /fc-secret/);
console.log("Firecrawl fallback tests passed");
