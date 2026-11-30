// Runs in front of every page request (static assets are excluded in public/_routes.json).
// 1. One public address: the production *.pages.dev host and www redirect (301) to the custom domain. /api/* is never redirected,
//    because webhooks, the database's alert call and the scheduled jobs POST to it. Preview deployments stay open but noindex.
// 2. Pages that are not prerendered (a listing, a blog post, the signed-in areas) are served from the home page's HTML: empty that
//    content and point the canonical address at the page that was actually asked for.

const DOMAIN = "texashvacnetwork.com";
const PAGES_HOST = "hvac-site-4i7.pages.dev";
const APP_SHELL = /^\/(?:(?:directory|blog)\/(?!add\/?$)[^/]+\/?$|(?:admin|contractor|account|unsubscribe)(?:\/|$))/;

type Rewritable = { setAttribute(name: string, value: string): void; setInnerContent(content: string): void; remove(): void };
declare const HTMLRewriter: new () => {
  on(selector: string, handlers: { element(el: Rewritable): void }): InstanceType<typeof HTMLRewriter>;
  transform(response: Response): Response;
};

export const onRequest = async ({ request, next }: { request: Request; next: () => Promise<Response> }) => {
  const url = new URL(request.url);
  const isApi = url.pathname.startsWith("/api/");
  if (!isApi && (url.hostname === PAGES_HOST || url.hostname === `www.${DOMAIN}`)) {
    return Response.redirect(`https://${DOMAIN}${url.pathname}${url.search}`, 301);
  }

  const res = await next();
  if (url.hostname.endsWith(`.${PAGES_HOST}`)) {
    const preview = new Response(res.body, res);
    preview.headers.set("X-Robots-Tag", "noindex, nofollow");
    return preview;
  }

  if (request.method !== "GET" || !APP_SHELL.test(url.pathname) || !res.headers.get("content-type")?.includes("text/html")) return res;
  const address = `https://${DOMAIN}${url.pathname.replace(/\/$/, "")}`;
  return new HTMLRewriter()
    .on('link[rel="canonical"]', { element: (el) => el.setAttribute("href", address) })
    .on('meta[property="og:url"]', { element: (el) => el.setAttribute("content", address) })
    .on("script[data-seo-jsonld]", { element: (el) => el.remove() })
    .on("#root", { element: (el) => el.setInnerContent("") })
    .transform(res);
};
