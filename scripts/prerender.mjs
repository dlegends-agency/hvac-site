// Prerenders public routes to static HTML after `vite build` and `vite build --ssr`.
// Output: dist/<route>.html with real content, title, description, canonical, Open Graph and JSON-LD.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { loadEnv } from "vite";

const dist = "dist";
const { render, prerenderRoutes, siteUrl, brandName, setPrerenderPosts } = await import(pathToFileURL(join(".ssr", "entry-server.js")).href);

// Published blog posts, read once at build time so /blog is prerendered with a link to every post (the browser still refetches
// after load). Same columns and filter as usePublishedPosts. Without Supabase settings, or if the request fails, /blog is
// prerendered with its loading state exactly as before.
async function publishedPosts() {
  const env = loadEnv("production", process.cwd(), "VITE_");
  const url = env.VITE_SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return undefined;
  try {
    const res = await fetch(
      `${url}/rest/v1/posts?select=slug,title,excerpt,cover_image,published_at,updated_at&status=eq.published&order=published_at.desc`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) },
    );
    if (!res.ok) return undefined;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : undefined;
  } catch {
    return undefined;
  }
}
const posts = await publishedPosts();
setPrerenderPosts(posts);
console.log(posts ? `Blog posts for prerendering: ${posts.length}` : "Blog posts for prerendering: none (no Supabase settings or request failed)");
const postsScript = posts ? `<script>window.__BLOG_POSTS__=${JSON.stringify(posts).replace(/</g, "\\u003c")}</script>` : "";

const template = await readFile(join(dist, "index.html"), "utf8");
if (!template.includes("<!--seo:start-->") || !template.includes('<div id="root"></div>')) {
  throw new Error("index.html is missing the seo markers or the root element.");
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const abs = (p) => `${siteUrl}${p === "/" ? "" : p}`;

function head(meta) {
  const tags = [`<title>${esc(meta.title)}</title>`];
  if (meta.description) tags.push(`<meta name="description" content="${esc(meta.description)}" />`);
  tags.push(`<meta property="og:title" content="${esc(meta.title)}" />`);
  if (meta.description) tags.push(`<meta property="og:description" content="${esc(meta.description)}" />`);
  tags.push(`<meta property="og:type" content="${meta.type ?? "website"}" />`);
  tags.push(`<meta property="og:site_name" content="${esc(brandName)}" />`);
  if (meta.path !== undefined) {
    tags.push(`<meta property="og:url" content="${esc(abs(meta.path))}" />`);
    tags.push(`<link rel="canonical" href="${esc(abs(meta.path))}" />`);
  }
  const image = meta.image ?? "/og-default.png";
  tags.push(`<meta property="og:image" content="${esc(image.startsWith("http") ? image : siteUrl + image)}" />`);
  tags.push(`<meta name="twitter:card" content="summary_large_image" />`);
  if (meta.noindex) tags.push(`<meta name="robots" content="noindex, nofollow" />`);
  const ld = meta.jsonLd ? (Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd]) : [];
  for (const data of ld) {
    tags.push(`<script type="application/ld+json" data-seo-jsonld>${JSON.stringify(data).replace(/</g, "\u003c")}</script>`);
  }
  return tags.join("\n    ");
}

const seoBlock = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;
let count = 0;

for (const route of prerenderRoutes) {
  const { html, meta } = render(route);
  if (!meta) throw new Error(`No SEO metadata recorded for ${route}`);
  let page = template.replace(seoBlock, `<!--seo:start-->\n    ${head(meta)}\n    <!--seo:end-->`);
  page = page.replace('<div id="root"></div>', `<div id="root">${html}</div>`);
  // Only pages that rendered the post list need the same list for hydration.
  if (postsScript && html.includes('href="/blog/')) page = page.replace("</head>", `${postsScript}\n  </head>`);
  const file = route === "/" ? join(dist, "index.html") : join(dist, `${route.slice(1)}.html`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, page);
  count++;
}

// Point robots.txt at the real sitemap URL.
try {
  const robotsPath = join(dist, "robots.txt");
  const robots = await readFile(robotsPath, "utf8");
  await writeFile(robotsPath, robots.replace(/Sitemap: .*/g, `Sitemap: ${siteUrl}/sitemap.xml`));
} catch {
  // robots.txt is optional
}

console.log(`Prerendered ${count} routes.`);
