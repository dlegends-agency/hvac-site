import { locations } from "../src/config/locations";
import { servicePages } from "../src/config/serviceContent";

// Cloudflare Pages Function: builds /sitemap.xml from published posts so it never lists unpublished URLs.
interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SITE_URL?: string;
}

interface Row {
  slug: string;
  updated_at: string;
}

async function fetchRows(env: Env, table: string): Promise<Row[]> {
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) return [];
  // The API returns at most 1000 rows per request, so read in pages (one sitemap holds up to 50,000 addresses).
  const rows: Row[] = [];
  try {
    for (let offset = 0; offset < 45000; offset += 1000) {
      const res = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/${table}?select=slug,updated_at&status=eq.published&order=slug&limit=1000&offset=${offset}`, {
        headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_PUBLISHABLE_KEY}` },
      });
      if (!res.ok) break;
      const page = (await res.json()) as Row[];
      rows.push(...page);
      if (page.length < 1000) break;
    }
  } catch {
    // keep whatever was read
  }
  return rows;
}

export const onRequestGet = async ({ env }: { env: Env }) => {
  const site = (env.VITE_SITE_URL || "https://texashvacnetwork.com").replace(/\/$/, "");
  const [posts, listings] = await Promise.all([fetchRows(env, "posts"), fetchRows(env, "listings")]);

  const urls = [
    `<url><loc>${site}/</loc><changefreq>monthly</changefreq><priority>1</priority></url>`,
    `<url><loc>${site}/about</loc><changefreq>monthly</changefreq><priority>0.7</priority></url>`,
    `<url><loc>${site}/blog</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>`,
    `<url><loc>${site}/directory</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`,
    `<url><loc>${site}/directory/add</loc><changefreq>yearly</changefreq><priority>0.4</priority></url>`,
    `<url><loc>${site}/pricing</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`,
    `<url><loc>${site}/contact</loc><changefreq>yearly</changefreq><priority>0.4</priority></url>`,
    `<url><loc>${site}/privacy-policy</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>`,
    `<url><loc>${site}/terms-of-use</loc><changefreq>yearly</changefreq><priority>0.3</priority></url>`,
    `<url><loc>${site}/services</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`,
    ...servicePages.map((p) => `<url><loc>${site}/services/${p.slug}</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`),
    ...locations.map((l) => `<url><loc>${site}${l.path}</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`),
    ...posts.map((p) => `<url><loc>${site}/blog/${encodeURIComponent(p.slug)}</loc><lastmod>${p.updated_at}</lastmod><priority>0.7</priority></url>`),
    ...listings.map((l) => `<url><loc>${site}/directory/${encodeURIComponent(l.slug)}</loc><lastmod>${l.updated_at}</lastmod><priority>0.6</priority></url>`),
  ];

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600, s-maxage=3600" },
  });
};
