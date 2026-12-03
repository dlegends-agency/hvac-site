// Optional helper for business websites our plain fetch cannot read (pages built with JavaScript). Calls a Firecrawl v2 API
// (https://github.com/firecrawl/firecrawl): their cloud, a self-hosted server, or Firecrawl Local on this machine.
// Off unless configured:
//   FIRECRAWL_API_KEY   cloud key (fc-...)
//   FIRECRAWL_API_URL   other server, for example http://localhost:3002 for `firecrawl-local serve` (no key needed)
//   FIRECRAWL_MAX_PAGES most pages one run may send there (default 200), so credits cannot run away
// Only the address of a business's public web page is sent. The caller checks robots.txt first, and never uses this to get around
// a site that refused us.

const used = { pages: 0 };
export const resetFirecrawlBudget = () => { used.pages = 0; };

export function firecrawlConfig(env = process.env) {
  const key = env.FIRECRAWL_API_KEY?.trim() || null;
  const url = (env.FIRECRAWL_API_URL?.trim() || (key ? "https://api.firecrawl.dev" : "")).replace(/\/+$/, "");
  if (!url) return null;
  const max = Number(env.FIRECRAWL_MAX_PAGES);
  return { url, key, max: Number.isFinite(max) && max >= 0 ? max : 200 };
}

/** The page as a browser would see it: { html, finalUrl } or { error }. */
export async function renderPage(pageUrl, config, fetchFn = fetch) {
  if (used.pages >= config.max) return { error: "Firecrawl page limit for this run reached" };
  used.pages++;
  try {
    const res = await fetchFn(`${config.url}/v2/scrape`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}) },
      // rawHtml keeps tel: and mailto: links and structured data, which our own extractor reads. "basic": no anti-bot proxying.
      body: JSON.stringify({ url: pageUrl, formats: ["rawHtml"], onlyMainContent: false, proxy: "basic", timeout: 30000 }),
      signal: AbortSignal.timeout(45_000),
    });
    if (res.status === 401 || res.status === 402) used.pages = config.max; // bad key or out of credits: stop asking for the rest of the run
    if (!res.ok) return { error: `Firecrawl HTTP ${res.status}` };
    const { data } = await res.json();
    const status = data?.metadata?.statusCode;
    if (status && status >= 400) return { error: `HTTP ${status}` };
    if (!data?.rawHtml) return { error: "Firecrawl returned no page" };
    return { html: data.rawHtml.slice(0, 1_500_000), finalUrl: data.metadata?.url ?? data.metadata?.sourceURL ?? pageUrl };
  } catch (e) {
    return { error: `Firecrawl: ${e instanceof Error ? e.message : String(e)}` };
  }
}
