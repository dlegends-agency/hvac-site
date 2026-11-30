// POST /api/analytics/google  { days: 7 | 30 | 90 }  (Authorization: Bearer <Supabase access token>)
// Admin only. Reads the real numbers from the Google Analytics 4 Data API with a service account, so no Google key reaches the browser.
// Settings (Cloudflare Pages > Settings > Variables and secrets):
//   GA_PROPERTY_ID            the numeric property id (GA > Admin > Property details), not the G-XXXX measurement id
//   GA_SERVICE_ACCOUNT_JSON   (secret) the service account's key file; add its email to the property as a Viewer
interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  GA_PROPERTY_ID?: string;
  GA_SERVICE_ACCOUNT_JSON?: string;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Exchanges the service account key for a short-lived read-only access token (signed JWT, RS256). */
async function accessToken(account: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(JSON.stringify({
    iss: account.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }))}`;
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(signature)}` }).toString(),
  });
  if (!res.ok) throw new Error(`Google sign-in failed (${res.status}). Check GA_SERVICE_ACCOUNT_JSON.`);
  return ((await res.json()) as { access_token: string }).access_token;
}

interface Report { rows?: { dimensionValues?: { value: string }[]; metricValues: { value: string }[] }[] }
const rows = (r?: Report) => (r?.rows ?? []).map((x) => ({ key: x.dimensionValues?.[0]?.value ?? "", values: x.metricValues.map((m) => Number(m.value)) }));

export const onRequestPost = async ({ env, request }: { env: Env; request: Request }) => {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return json({ error: "Supabase is not configured" }, 501);
  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in required" }, 401);
  const check = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/rpc/is_admin`, {
    method: "POST",
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!check.ok || (await check.json()) !== true) return json({ error: "Admins only" }, 403);

  const missing = (["GA_PROPERTY_ID", "GA_SERVICE_ACCOUNT_JSON"] as const).filter((k) => !env[k]);
  if (missing.length) return json({ configured: false, missing });

  const body = (await request.json().catch(() => ({}))) as { days?: unknown };
  const days = body.days === 7 || body.days === 90 ? body.days : 30;

  try {
    const account = JSON.parse(env.GA_SERVICE_ACCOUNT_JSON!) as { client_email: string; private_key: string };
    const bearer = await accessToken(account);
    const api = async <T>(method: string, payload: unknown) => {
      const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(env.GA_PROPERTY_ID!.trim())}:${method}`, {
        method: "POST", headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const why = ((await res.json().catch(() => ({}))) as { error?: { message?: string } }).error?.message;
        throw new Error(`Google Analytics refused the request (${res.status})${why ? `: ${why}` : ""}`);
      }
      return (await res.json()) as T;
    };
    const dateRanges = [{ startDate: `${days - 1}daysAgo`, endDate: "today" }];
    const metrics = (...names: string[]) => names.map((name) => ({ name }));
    const top = (dimension: string, metric: string, limit = 10) => ({ dateRanges, dimensions: [{ name: dimension }], metrics: metrics(metric), orderBys: [{ metric: { metricName: metric }, desc: true }], limit });

    // The API takes at most five reports per batch.
    const [first, second, live] = await Promise.all([
      api<{ reports: Report[] }>("batchRunReports", { requests: [
        { dateRanges, metrics: metrics("activeUsers", "sessions", "screenPageViews", "averageSessionDuration", "engagementRate") },
        { dateRanges, dimensions: [{ name: "date" }], metrics: metrics("activeUsers", "screenPageViews"), orderBys: [{ dimension: { dimensionName: "date" } }], limit: 100 },
        top("pagePath", "screenPageViews"),
        top("sessionDefaultChannelGroup", "sessions"),
        top("city", "activeUsers"),
      ] }),
      api<{ reports: Report[] }>("batchRunReports", { requests: [top("deviceCategory", "activeUsers"), top("sessionSource", "sessions"), top("eventName", "eventCount", 12)] }),
      api<Report>("runRealtimeReport", { metrics: metrics("activeUsers") }),
    ]);
    const [totals, byDay, pages, channels, cities] = first.reports;
    const [devices, sources, events] = second.reports;
    const t = rows(totals)[0]?.values ?? [0, 0, 0, 0, 0];
    const pairs = (r?: Report) => rows(r).map((x) => [x.key || "(not set)", x.values[0]]);
    return json({
      configured: true,
      activeNow: rows(live)[0]?.values[0] ?? 0,
      totals: { users: t[0], sessions: t[1], views: t[2], avgSeconds: Math.round(t[3]), engagement: t[4] },
      byDay: rows(byDay).map((x) => ({ date: x.key, users: x.values[0], views: x.values[1] })),
      pages: pairs(pages), channels: pairs(channels), cities: pairs(cities), devices: pairs(devices), sources: pairs(sources), events: pairs(events),
    });
  } catch (e) {
    return json({ error: e instanceof SyntaxError ? "GA_SERVICE_ACCOUNT_JSON is not valid JSON. Paste the whole key file." : (e as Error).message }, 502);
  }
};
