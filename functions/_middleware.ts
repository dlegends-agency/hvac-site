// Runs in front of every page request (static assets are excluded in public/_routes.json).
// 1. One public address: the production *.pages.dev host and www redirect (301) to the custom domain. /api/* is never redirected,
//    because webhooks, the database's alert call and the scheduled jobs POST to it. Preview deployments stay open but noindex.
// 2. The old addresses that the app only redirected in the browser (<Navigate> in src/App.tsx) get a real 301.
// 3. A listing or blog post is served from the home page's HTML with that content emptied and the head (title, description,
//    canonical, Open Graph, JSON-LD) rewritten for the page actually asked for, from the same published row and the same
//    builders (src/lib/page-seo.ts) the page uses after JS runs. A slug with no published row gets a 404.
// 4. A path that matches no route in src/App.tsx gets a 404 with noindex and no canonical. The app still shows its "Page not found"
//    view: #root is emptied so the browser renders it from scratch instead of hydrating the home page (React error #418).
import { locations } from "../src/config/locations";
import { servicePages } from "../src/config/serviceContent";
import { listingSeo, postSeo } from "../src/lib/page-seo";
import { publicView } from "../src/lib/plans";
import { esc, listingBodyHtml, postBodyHtml } from "./_lib/page-body";
import type { SeoMeta } from "../src/lib/seo-store";
import type { Listing, Post } from "../src/lib/types";

export { esc };

const DOMAIN = "texashvacnetwork.com";
const SITE = `https://${DOMAIN}`;
const BRAND = "Texas HVAC Network";
const PAGES_HOST = "hvac-site-4i7.pages.dev";
// Signed-in areas: no per-page head, just the canonical. Unchanged from before.
const APP_SHELL = /^\/(?:admin|contractor|account|unsubscribe)(?:\/|$)/;
// Paths handled by other Pages Functions or files, never treated as app routes here.
const NOT_APP = /^\/(?:api\/|r\/|sitemap\.xml$)/;

/** The <Navigate> routes in src/App.tsx. Keep in step with the router (scripts/test-middleware.mjs checks it). */
export const REDIRECTS: Record<string, string> = {
  "/find-a-contractor": "/",
  "/home-map": "/",
  "/contractor/opportunities": "/contractor/leads",
  "/contractor/recommendations": "/contractor/reviews",
  "/contractor/profile": "/contractor/business",
};

/** Every page route in src/App.tsx (":x" is one path segment). /directory/:slug and /blog/:slug are handled separately. */
export const ROUTES: string[] = [
  "/", "/about", "/blog", "/services", ...servicePages.map((p) => `/services/${p.slug}`), ...locations.map((l) => l.path),
  "/contact", "/privacy-policy", "/terms-of-use", "/directory", "/directory/add", "/pricing",
  "/contractor/login", "/account/login", "/unsubscribe", "/admin/login",
  ...["", "/messages", "/settings"].map((p) => `/account${p}`),
  ...["", "/leads", "/my-leads", "/projects", "/projects/:id", "/bid-preparation", "/bid-preparation/:id", "/analytics", "/messages",
    "/business", "/reviews", "/customers", "/billing", "/account"].map((p) => `/contractor${p}`),
  ...["", "/campaigns", "/team", "/leads", "/leads/:id", "/blog", "/blog/new", "/blog/:id", "/listings", "/listings/discover",
    "/listings/vendors", "/listings/opportunities", "/listings/claims", "/listings/recommendations", "/listings/new", "/listings/:id",
    "/messages", "/logs", "/permits", "/bids", "/schedule", "/seo-audit", "/account", "/analytics"].map((p) => `/admin${p}`),
];
const routePattern = new RegExp(
  `^(?:${ROUTES.map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[a-z]+/g, "[^/]+")).join("|")})$`,
  "i", // React Router matches case-insensitively
);

export type Route =
  | { kind: "redirect"; to: string }
  | { kind: "listing" | "post"; slug: string }
  | { kind: "page" }
  | { kind: "unknown" };

export function classify(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const to = REDIRECTS[path.toLowerCase()];
  if (to) return { kind: "redirect", to };
  const dynamic = /^\/(directory|blog)\/([^/]+)$/i.exec(path);
  if (dynamic && dynamic[2].toLowerCase() !== "add") {
    try {
      return { kind: dynamic[1].toLowerCase() === "blog" ? "post" : "listing", slug: decodeURIComponent(dynamic[2]) };
    } catch {
      return { kind: "unknown" }; // malformed %-encoding
    }
  }
  return routePattern.test(path) ? { kind: "page" } : { kind: "unknown" };
}

interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** The published row for a slug; null when there is none; undefined when it could not be checked (no config, network or API error). */
async function published<T>(env: Env, table: "public_listings" | "posts", slug: string): Promise<T | null | undefined> {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return undefined;
  try {
    const res = await fetch(
      `${env.VITE_SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/${table}?select=*&slug=eq.${encodeURIComponent(slug)}&status=eq.published&limit=1`,
      { headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_PUBLISHABLE_KEY}` } },
    );
    if (!res.ok) return undefined;
    const rows = (await res.json()) as T[];
    return Array.isArray(rows) ? (rows[0] ?? null) : undefined;
  } catch {
    return undefined;
  }
}

export const jsonForScript = (data: object) =>
  JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

/** The same tags scripts/prerender.mjs writes for prerendered pages, every value escaped. */
export function headTags(meta: SeoMeta): string {
  const url = meta.path !== undefined ? `${SITE}${meta.path === "/" ? "" : meta.path}` : undefined;
  const image = meta.image ?? "/og-default.png";
  const tags = [`<title>${esc(meta.title)}</title>`];
  if (meta.description) tags.push(`<meta name="description" content="${esc(meta.description)}" />`);
  tags.push(`<meta property="og:title" content="${esc(meta.title)}" />`);
  if (meta.description) tags.push(`<meta property="og:description" content="${esc(meta.description)}" />`);
  tags.push(`<meta property="og:type" content="${esc(meta.type ?? "website")}" />`);
  tags.push(`<meta property="og:site_name" content="${esc(BRAND)}" />`);
  if (url) tags.push(`<meta property="og:url" content="${esc(url)}" />`, `<link rel="canonical" href="${esc(url)}" />`);
  tags.push(`<meta property="og:image" content="${esc(image.startsWith("http") ? image : SITE + image)}" />`);
  tags.push(`<meta name="twitter:card" content="summary_large_image" />`);
  if (meta.noindex) tags.push(`<meta name="robots" content="noindex, nofollow" />`);
  const ld = meta.jsonLd ? (Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd]) : [];
  for (const data of ld) tags.push(`<script type="application/ld+json" data-seo-jsonld>${jsonForScript(data)}</script>`);
  return tags.join("\n");
}

type Element = {
  setAttribute(name: string, value: string): void;
  setInnerContent(content: string, options?: { html: boolean }): void;
  remove(): void;
  append(content: string, options?: { html: boolean }): void;
};
declare const HTMLRewriter: new () => {
  on(selector: string, handlers: { element(el: Element): void }): InstanceType<typeof HTMLRewriter>;
  transform(response: Response): Response;
};

// Every tag headTags() writes, so the home page's copies are removed first.
const SEO_SELECTORS = ["title", 'meta[name="description"]', 'meta[name="robots"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]',
  'link[rel="canonical"]', "script[data-seo-jsonld]"];

/** Replaces the head's SEO tags with `meta` and writes `bodyHtml` (or empties #root when none). */
function rewritePage(res: Response, meta: SeoMeta, status = res.status, bodyHtml = ""): Response {
  let rewriter = new HTMLRewriter();
  for (const selector of SEO_SELECTORS) rewriter = rewriter.on(selector, { element: (el) => el.remove() });
  const out = rewriter
    .on("head", { element: (el) => el.append(headTags(meta), { html: true }) })
    .on("#root", {
      element: (el) => {
        if (bodyHtml) {
          el.setAttribute("data-fallback", "1");
          el.setInnerContent(bodyHtml, { html: true });
        } else {
          el.setInnerContent("");
        }
      },
    })
    .transform(res);
  const headers = new Headers(out.headers);
  headers.delete("etag"); // the home page's ETag does not describe this HTML
  headers.delete("content-length");
  return new Response(out.body, { status, headers });
}

/** The signed-in areas, and a listing or post when the database could not be reached: as before, canonical only. */
function rewriteShell(res: Response, address: string): Response {
  return new HTMLRewriter()
    .on('link[rel="canonical"]', { element: (el) => el.setAttribute("href", address) })
    .on('meta[property="og:url"]', { element: (el) => el.setAttribute("content", address) })
    .on("script[data-seo-jsonld]", { element: (el) => el.remove() })
    .on("#root", { element: (el) => el.setInnerContent("") })
    .transform(res);
}

async function page(request: Request, url: URL, env: Env, next: () => Promise<Response>): Promise<Response> {
  if (url.pathname.startsWith("/api/") || NOT_APP.test(url.pathname) || (request.method !== "GET" && request.method !== "HEAD")) return next();
  const route = classify(url.pathname);
  if (route.kind === "redirect") return new Response(null, { status: 301, headers: { Location: `${route.to}${url.search}` } });

  const res = await next();
  // Real files (robots.txt, /blog/*.svg, ...) and anything that is not the app's HTML pass through untouched.
  if (!res.ok || !res.headers.get("content-type")?.includes("text/html")) return res;

  if (route.kind === "page") {
    return APP_SHELL.test(url.pathname) ? rewriteShell(res, `${SITE}${url.pathname.replace(/\/$/, "")}`) : res;
  }
  if (route.kind === "unknown") return rewritePage(res, { title: `Page not found | ${BRAND}`, noindex: true }, 404);

  const row =
    route.kind === "listing" ? await published<Listing>(env, "public_listings", route.slug) : await published<Post>(env, "posts", route.slug);
  if (row === undefined) return rewriteShell(res, `${SITE}${url.pathname.replace(/\/$/, "")}`);
  if (row === null) return rewritePage(res, { title: route.kind === "listing" ? "Listing not found" : "Article not found", noindex: true }, 404);
  if (route.kind === "listing") {
    const pub = publicView(row as Listing);
    return rewritePage(res, listingSeo(pub, SITE), res.status, listingBodyHtml(pub));
  }
  const post = row as Post;
  return rewritePage(res, postSeo(post, SITE, BRAND), res.status, postBodyHtml(post));
}

export const onRequest = async ({ request, next, env }: { request: Request; next: () => Promise<Response>; env: Env }) => {
  const url = new URL(request.url);
  const isApi = url.pathname.startsWith("/api/");
  if (!isApi && (url.hostname === PAGES_HOST || url.hostname === `www.${DOMAIN}`)) {
    return Response.redirect(`https://${DOMAIN}${url.pathname}${url.search}`, 301);
  }

  const res = await page(request, url, env, next);
  if (url.hostname.endsWith(`.${PAGES_HOST}`)) {
    const preview = new Response(res.body, res);
    preview.headers.set("X-Robots-Tag", "noindex, nofollow");
    return preview;
  }
  return res;
};
