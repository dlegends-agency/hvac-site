// Optional helper for business websites our plain fetch cannot read (pages built with JavaScript). Calls a Firecrawl v2 API
// (https://github.com/firecrawl/firecrawl): their cloud, a self-hosted server, or Firecrawl Local on this machine.
// Off unless configured:
//   FIRECRAWL_API_KEY   cloud key (fc-...)
//   FIRECRAWL_API_URL   other server, for example http://localhost:3002 for `firecrawl-local serve` (no key needed)
//   FIRECRAWL_MAX_PAGES most pages one run may send there (default 200), so credits cannot run away
// Only the address of a business's public web page is sent. The caller checks robots.txt first, and never uses this to get around
// a site that refused us.

const fresh = () => ({ pages: 0, read: 0, stopped: false, problem: null });
let used = fresh();
export const resetFirecrawlBudget = () => { used = fresh(); };

export function firecrawlConfig(env = process.env) {
  const key = env.FIRECRAWL_API_KEY?.trim() || null;
  const url = (env.FIRECRAWL_API_URL?.trim() || (key ? "https://api.firecrawl.dev" : "")).replace(/\/+$/, "");
  if (!url) return null;
  const max = Number(env.FIRECRAWL_MAX_PAGES);
  return { url, key, max: Number.isFinite(max) && max >= 0 ? max : 200 };
}

/** One line for the run log, so a run shows whether Firecrawl was used. Never includes the key. */
export function firecrawlSummary(env = process.env) {
  const config = firecrawlConfig(env);
  if (!config) return "Firecrawl: off (FIRECRAWL_API_KEY is not set).";
  if (!used.pages) return "Firecrawl: on, but no page needed it in this run (0 pages sent).";
  const failed = used.pages - used.read;
  const problem = failed ? `, ${failed} not read (last problem: ${used.problem ?? "no answer before the run ended"})` : "";
  const stop = used.stopped ? " Stopped early: check the key and the credits left." : used.pages >= config.max ? ` Reached the limit of ${config.max} pages per run.` : "";
  return `Firecrawl: ${used.pages} pages sent, ${used.read} read${problem}.${stop}`;
}

/** The page as a browser would see it: { html, finalUrl } or { error }. */
export async function renderPage(pageUrl, config, fetchFn = fetch) {
  if (used.stopped || used.pages >= config.max) return { error: "Firecrawl page limit for this run reached" };
  used.pages++;
  const failed = (error) => { used.problem = error; return { error }; };
  try {
    const res = await fetchFn(`${config.url}/v2/scrape`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}) },
      // rawHtml keeps tel: and mailto: links and structured data, which our own extractor reads. "basic": no anti-bot proxying.
      body: JSON.stringify({ url: pageUrl, formats: ["rawHtml"], onlyMainContent: false, proxy: "basic", timeout: 30000 }),
      signal: AbortSignal.timeout(45_000),
    });
    if (res.status === 401 || res.status === 402) used.stopped = true; // bad key or out of credits: stop asking for the rest of the run
    if (!res.ok) return failed(`Firecrawl HTTP ${res.status}`);
    const { data } = await res.json();
    const status = data?.metadata?.statusCode;
    if (status && status >= 400) return failed(`HTTP ${status}`);
    if (!data?.rawHtml) return failed("Firecrawl returned no page");
    used.read++;
    return { html: data.rawHtml.slice(0, 1_500_000), finalUrl: data.metadata?.url ?? data.metadata?.sourceURL ?? pageUrl };
  } catch (e) {
    return failed(`Firecrawl: ${e instanceof Error ? e.message : String(e)}`);
  }
}
