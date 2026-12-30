# SEO context: Texas HVAC Network

Built 2026-12-30 (seo-autopilot setup run) from this repo and the live site. Every fact has its source. If a page and the product disagree, the product (code) is right.

```
Site:          https://texashvacnetwork.com
Product:       A Texas directory and lead network that connects homeowners with HVAC contractors (Austin, Dallas, Houston, San Antonio, Texas); contractors pay for leads and listings.
Conversion:    A homeowner quote/lead request (secondary: contractor signup).
Competitors:   Angi/HomeAdvisor, Thumbtack, Yelp, Google Local Services Ads (marketplaces); besthvaccompanies.com, americanmechanical.com, hvacfind.com, thehvacbrief.com, contractorsranked.com (Texas HVAC directories in the SERPs). Details in "Competitors" below.
Ship mode:     PR for review
```

## Site and stack
- Production origin: `https://texashvacnetwork.com`. Source: `src/config/site.ts` (`url` fallback), `functions/sitemap.xml.ts`, `public/robots.txt`. Live check 2026-12-30: `/` returns 200; `http://` and `https://www.` 301 to `https://texashvacnetwork.com/`.
- Vite + React 19 + TypeScript SPA, prerendered at build (`scripts/prerender.mjs`, routes from `src/config/routes.ts` `staticRoutes`), hosted on Cloudflare Pages. Source: `README.md`, `package.json` `build` script.
- Head tags: `usePageMeta()` in `src/lib/use-page-meta.ts` (client) + `recordSeo()` → `scripts/prerender.mjs` `head()` (static pages). Listings and blog posts get their head from `functions/_middleware.ts` (rewrites the home page HTML per slug, using `src/lib/page-seo.ts`), and their `#root` is emptied, so their main content is rendered by JS only.
- Sitemap: dynamic Pages Function `functions/sitemap.xml.ts` (static routes + service pages + `src/config/locations.ts` + published `posts` + published `listings`). Live 2026-12-30: 3,348 URLs.
- robots.txt: `public/robots.txt`, disallows /admin, /contractor, /account, /api/.
- Structured data builders: `src/lib/schema.ts` (WebPage, WebSite, FAQPage, BreadcrumbList, CollectionPage), `src/lib/page-seo.ts` (HVACBusiness for listings, article for posts).
- New pages: add a route in `src/App.tsx` + `src/config/routes.ts`, add to `ROUTES` in `functions/_middleware.ts` (test:middleware checks it) and to `functions/sitemap.xml.ts`. Service pages: `src/config/serviceContent.ts`. City pages: `src/config/locations.ts`. Blog posts: Supabase `posts` table (written in /admin/blog), not files.
- Auto-deploy: `.github/workflows/auto-merge.yml` merges any pushed non-main branch into main unless the head commit message contains `[skip merge]`. Every commit from this autopilot carries `[skip merge]`.

## Who it serves (two sides)
- Homeowners: "a referral service that helps people with heating and cooling problems find independent local HVAC contractors, where suitable contractors are available." Source: `src/config/site.ts` brand.description; Footer text `src/components/Footer.tsx`. "We do not perform HVAC repairs ourselves." Source: Footer.
- Homeowner landing page with the request form is `/about` (Hero "Need Emergency HVAC Repair?", LeadSection, FAQ). Source: `src/pages/AboutPage.tsx` (commit 4c792e9 "Make the map page the homepage; old homepage becomes About Us").
- Contractors: "An AI-powered lead and bidding platform for HVAC contractors in Texas": building permit leads, government bids and customer requests, AI briefs, proposals, pipeline. Source: `src/config/site.ts` brand.description and seo.description; home page title.
- Submitting a request: "does not ask for payment. Any fees for repairs are agreed directly between you and the contractor." Source: `src/config/faq.ts`.
- Coverage: "Coverage is still being established and varies by location." Source: `src/config/faq.ts`.
- City pages: /hvac-contractor-{austin,dallas,houston,san-antonio} + /hvac-contractor-texas. Source: `src/config/locations.ts`.
- Service guides: 12 pages under /services/*. Source: `src/config/serviceContent.ts`, live sitemap.

## Prices (as the code and live /pricing state them; do NOT edit from SEO work)
- Free $0; Featured $99/mo or $990/yr; Premium $49/mo or $499/yr. Source: `src/config/pricing.ts` `plans`; live https://texashvacnetwork.com/pricing (2026-12-30).
- Unlock prices: customer request $10 (Free) / $5 (Featured); permit $10 / $5; government bid $100 / $50; Premium "unlocks everything and pays nothing". Source: `src/config/pricing.ts` `unlockPrice` and comment.
- CONFLICT (not resolved here): a 2026-12-22 decision by Vincent (Jarvis memory "Texas HVAC Network pricing and lead flow") sets Free = $25 per lead, Featured $99 = 20 leads/mo, Pro = unlimited. The code and live page still show the ladder above. The product (code) wins until the owner changes it.

## Listings data (live sitemap + crawl 2026-12-30)
- 3,312 /directory/<slug> listing URLs. Source: live sitemap.xml.
- Listing descriptions name the category the data source gave: 1,088 "General Contractor", 743 "heating and air conditioning", 606 "Services", 165 "Plumber", 37 "Electrician", 28 "Car repair and maintenance service", 9 "Roofing Contractor", plus small groups (store, wholesaler, laundry, auto parts). All are titled "<name> | HVAC in <city>, Texas". Source: meta descriptions in `seo/crawl/2026-12-30.tsv`.
- Unclaimed profiles say "This profile was created from public business listings. The business has not claimed it yet." Source: live listing HTML.

## Competitors (found 2026-12-30 via web search, `files/research/tools/search.sh`; these are that tool's results, not verified Google positions)
Directories ranking for "hvac contractor houston/dallas", "find hvac contractor texas", "hvac contractor directory texas", "best ac repair san antonio":
- besthvaccompanies.com: "Best HVAC Companies in Texas (2026): 1,273 Compared", city pages per Texas city. Sitemap 11,275 URLs.
- americanmechanical.com: "We list 6,029 companies in 569 places" in Texas, with TDLR license lookup. Sitemap 76,853 URLs (first 40 sub-sitemaps).
- hvacfind.com: "HVAC contractors in Texas: 17,456 companies", paid Pro placement labeled. Sitemap 3,674 URLs.
- thehvacbrief.com: editorial "Best HVAC Companies in <city>" (Houston, Dallas, Austin, San Antonio), checks TDLR license. Sitemap 798 URLs.
- contractorsranked.com: "Best HVAC Contractors in Houston, TX (2026): 1,055 Ranked". Sitemap 44,570 URLs.
- Also seen once or twice: ac-repair-near-me.us, machinesandcloud.com (TDLR-verified lists), hvac.best, licensedtexas.com.
Marketplaces that sell leads to the same contractors (named across every "hvac leads" comparison result): Angi / HomeAdvisor, Thumbtack, Yelp, Google Local Services Ads.
Brand-name confusion: texashvacauthority.com ranks for "texas hvac network" alongside us (8-URL consumer-guide site).
Common thread in the winning directory pages: TDLR license status shown per company, ratings + review counts, "best X in <city>" lists. Snapshots: `seo/competitors/`.

## Data sources this run
- Search Console: NOT connected from here. Rankings, clicks, impressions and indexing are "not verified".
- No keyword volume/difficulty tool. Volumes in keyword-map.csv are "unknown".
- Web search: `files/research/tools/search.sh` (Jarvis workspace).
