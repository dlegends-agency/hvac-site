// GET /api/weather?loc=<location slug>
// Forecast + the most important freeze/heat alert for a location page, from the National Weather Service (api.weather.gov, free, no key).
// Cached at the edge for 20 minutes, so visitors never call NWS themselves and NWS sees at most a few calls per location per hour.
// If NWS is slow or down the answer is `null` (cached 2 minutes) and the page simply shows no weather panel: never an error.
import { getLocation } from "../../src/config/locations";
import { NWS_USER_AGENT, parseAlerts, parseForecast, pickAlert, type WeatherData } from "../../src/lib/weather";

const NWS = "https://api.weather.gov";
const FRESH_SECONDS = 20 * 60;
const FAILED_SECONDS = 2 * 60;

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

async function nws(fetchFn: Fetch, url: string): Promise<unknown> {
  if (!url.startsWith(`${NWS}/`)) throw new Error("not an NWS url");
  const res = await fetchFn(url, {
    headers: { "User-Agent": NWS_USER_AGENT, Accept: "application/geo+json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`NWS ${res.status}`);
  return res.json();
}

/** Fetches and trims the NWS data for one location page. Returns null when the location has no weather or NWS gave us nothing. */
export async function loadWeather(slug: string, fetchFn: Fetch = fetch, now = Date.now()): Promise<WeatherData | null> {
  const loc = getLocation(slug);
  const w = loc?.weather;
  if (!loc || !w) return null;
  const point = `${w.lat},${w.lon}`;

  const [forecast, alerts] = await Promise.allSettled([
    nws(fetchFn, `${NWS}/points/${point}`).then((p) => {
      const url = (p as { properties?: { forecast?: unknown } })?.properties?.forecast;
      return typeof url === "string" ? nws(fetchFn, url) : null;
    }),
    nws(fetchFn, w.alertArea ? `${NWS}/alerts/active?area=${w.alertArea}` : `${NWS}/alerts/active?point=${point}`),
  ]);
  if (forecast.status === "rejected" && alerts.status === "rejected") return null;

  const data: WeatherData = {
    label: w.label,
    place: loc.type === "state" ? `parts of ${loc.name}` : loc.name,
    forecast: forecast.status === "fulfilled" ? parseForecast(forecast.value) : [],
    alert: alerts.status === "fulfilled" ? pickAlert(parseAlerts(alerts.value), now) : null,
  };
  return data.forecast.length || data.alert ? data : null;
}

const respond = (body: unknown, maxAge: number) =>
  new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` } });

export const onRequestGet = async ({ request, waitUntil }: { request: Request; waitUntil?: (p: Promise<unknown>) => void }) => {
  const url = new URL(request.url);
  const slug = url.searchParams.get("loc") ?? "";
  if (!getLocation(slug)?.weather) return new Response("Not found", { status: 404 });

  const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`${url.origin}/api/weather?loc=${encodeURIComponent(slug)}`);
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit;

  let data: WeatherData | null = null;
  try {
    data = await loadWeather(slug);
  } catch {
    data = null;
  }
  const res = respond(data, data ? FRESH_SECONDS : FAILED_SECONDS);
  if (cache) {
    const put = cache.put(key, res.clone()).catch(() => undefined);
    if (waitUntil) waitUntil(put);
    else await put;
  }
  return res;
};
