// Offline tests for the NWS forecast strip + alert banner. Run: npm run test:weather
// Fixtures are real api.weather.gov responses saved on 2026-12-24 (scripts/fixtures/nws-*.json).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { classifyEvent, parseAlerts, parseForecast, pickAlert } from "../src/lib/weather.ts";
import { loadWeather, onRequestGet } from "../functions/api/weather.ts";

const alertsTx = JSON.parse(readFileSync(new URL("./fixtures/nws-alerts-tx.json", import.meta.url), "utf8"));
const forecastHou = JSON.parse(readFileSync(new URL("./fixtures/nws-forecast-houston.json", import.meta.url), "utf8"));
const points = { properties: { forecast: "https://api.weather.gov/gridpoints/HGX/63,95/forecast" } };
const emptyAlerts = { type: "FeatureCollection", features: [] };
const NOW = Date.parse("2026-12-24T08:00:00Z");

// --- pure parsing
assert.equal(classifyEvent("Freeze Warning"), "freeze");
assert.equal(classifyEvent("Hard Freeze Warning"), "freeze");
assert.equal(classifyEvent("Excessive Heat Warning"), "heat");
assert.equal(classifyEvent("Heat Advisory"), "heat");
assert.equal(classifyEvent("Rip Current Statement"), null);
assert.equal(classifyEvent("Special Weather Statement"), null);

const periods = parseForecast(forecastHou);
assert.equal(periods.length, 14);
assert.equal(typeof periods[0].temperature, "number");
assert.deepEqual(parseForecast(null), []);
assert.deepEqual(parseForecast({ properties: { periods: "nope" } }), []);

const alerts = parseAlerts(alertsTx);
assert.ok(alerts.length > 0 && alerts.every((a) => a.kind === "freeze" || a.kind === "heat"), "only freeze/heat alerts kept");
const top = pickAlert(alerts, NOW);
assert.ok(top, "the real TX alert feed has a freeze alert");
assert.equal(top.event, "Freeze Warning", "a Warning outranks the Watches");
assert.equal(pickAlert(parseAlerts(emptyAlerts), NOW), null);
assert.equal(pickAlert(parseAlerts(null), NOW), null);
assert.equal(pickAlert(alerts, Date.parse("2027-01-01T00:00:00Z")), null, "expired alerts are dropped");

// --- server loader with a fake fetch (visitors never call NWS; this runs at the edge)
const fakeFetch = (alertsBody, opts = {}) => {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), ua: init?.headers?.["User-Agent"] });
    if (opts.throws) throw new Error("network down");
    const u = String(url);
    const body = u.includes("/points/") ? points : u.includes("/alerts/") ? alertsBody : forecastHou;
    return new Response(JSON.stringify(body), { status: 200 });
  };
  fn.calls = calls;
  return fn;
};

const f1 = fakeFetch(alertsTx);
const withAlert = await loadWeather("houston", f1, NOW);
assert.ok(withAlert && withAlert.alert && withAlert.alert.event === "Freeze Warning");
assert.equal(withAlert.forecast.length, 14);
assert.ok(f1.calls.every((c) => c.ua === "TexasHVACNetwork (team@digitallegendsagency.com)"), "every NWS call sends our User-Agent");
assert.ok(f1.calls.some((c) => c.url.includes("/alerts/active?point=29.7604,-95.3698")), "city alerts are looked up by point");

const f2 = fakeFetch(emptyAlerts);
const noAlert = await loadWeather("houston", f2, NOW);
assert.equal(noAlert.alert, null);
assert.equal(noAlert.forecast.length, 14);

assert.equal(await loadWeather("houston", fakeFetch(alertsTx, { throws: true }), NOW), null, "fetch throws -> null, no exception");
assert.equal(await loadWeather("nowhere", fakeFetch(alertsTx), NOW), null);

const txFetch = fakeFetch(alertsTx);
await loadWeather("texas", txFetch, NOW);
assert.ok(txFetch.calls.some((c) => c.url.includes("/alerts/active?area=TX")), "state page uses the TX area feed");

// HTTP handler: failure is a quiet 503 with no-store; a bad slug is 404.
const res = await onRequestGet({ request: new Request("https://x.test/api/weather?loc=nowhere") });
assert.equal(res.status, 404);

// --- rendering (the real component, loaded through Vite)
const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
try {
  const { WeatherView } = await vite.ssrLoadModule("/src/components/weather/WeatherPanel.tsx");
  const html = (data) => renderToStaticMarkup(createElement(WeatherView, { data, now: NOW }));

  const shown = html(withAlert);
  assert.match(shown, /role="alert"|role="status"/, "banner is announced to screen readers");
  assert.match(shown, /Freeze Warning for Houston/);
  assert.match(shown, /href="#lead-form"/, "banner links to the lead form");
  assert.match(shown, /Forecast and alerts: National Weather Service/);
  assert.match(shown, /pipes/i, "freeze checklist shown");
  console.log("banner (fixture) ->", shown.match(/Freeze Warning for Houston[^<]*/)[0]);

  const hidden = html(noAlert);
  assert.doesNotMatch(hidden, /role="status"|role="alert"/, "no banner without an alert");
  assert.match(hidden, /Forecast and alerts: National Weather Service/, "strip + credit still shown");

  assert.equal(html(null), "", "failed fetch renders nothing");
  assert.equal(html({ label: "Houston", forecast: [], alert: null }), "", "no data renders nothing");
} finally {
  await vite.close();
}

console.log("weather tests passed");
