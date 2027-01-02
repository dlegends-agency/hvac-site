# SEO backlog: Texas HVAC Network

Ordered by expected homeowner requests (and contractor signups) per hour of work. Each item: query → page → change.
No Search Console from here, so ordering uses crawl evidence and SERP checks, not clicks. Re-order when GSC data arrives.

## Shipped in PR #32 (2026-12-30), remove once merged and verified live
- [x] "hvac repair texas" → /about (the homeowner request page) → title was "About Us | Texas HVAC Network"; now "Need HVAC Repair in Texas? Find a Local HVAC Contractor" with a matching description.
- [x] Blog posts orphaned in server HTML → /blog → the build reads published posts from Supabase and prerenders /blog with a link to each (was 0 links; the list only appeared after JS).
- [x] Weakly linked service pages → footer → the footer lists all 12 service pages (was the first 8). /services/mobile-home-hvac had 1 inlink, indoor-air-quality 3, duct-services 4, commercial-hvac-repair 8 across the 26 prerendered pages.
- [x] Listing and blog post content missing from server HTML (3,321 of 3,348 sitemap URLs) → `functions/_middleware.ts` + `functions/_lib/page-body.ts` + `src/main.tsx` → writes escaped semantic HTML (H1, article body, listing address/phone/city link/description/unclaimed notice/disclaimer via `publicView`) into `#root` with `data-fallback="1"`, and `src/main.tsx` mounts with `createRoot` on fallback routes so there is no React #418 hydration mismatch.
- [x] City gaps (top 4: Fort Worth 82, Katy 73, Spring 67, Plano 62 listings) → `src/config/locations.ts` + `src/pages/LocationPage.tsx` + `src/components/directory/CityListings.tsx` → shipped `/hvac-contractor-fort-worth`, `/hvac-contractor-katy`, `/hvac-contractor-spring`, `/hvac-contractor-plano` with verified NWS weather coordinates, local climate/housing sections, city FAQs, Better Than Benson copy, internal links from Dallas/Houston/service/footer/directory links, and city-filtered directory links.
- [x] Listing meta descriptions cut mid-word & `a`/`an` grammar → `src/lib/page-seo.ts` (`cleanMetaDescription`) + `src/components/admin/ImportBusinesses.tsx` → cuts at word boundary with `…` and fixes `is a Electrician/HVAC` → `is an ...`.
- [x] Sitemap edge caching → `functions/sitemap.xml.ts` → raised `Cache-Control` from `max-age=300` to `public, max-age=3600, s-maxage=3600` (live sitemap took 3.20 s uncached).
- [x] Next 4 Texas city pages (Arlington 51, Humble 50, Irving 49, El Paso 46 listings) → `src/config/locations.ts` → shipped `/hvac-contractor-arlington`, `/hvac-contractor-humble`, `/hvac-contractor-irving`, `/hvac-contractor-el-paso` with NWS weather coordinates, local climate/permit sections, city FAQs, Better Than Benson copy, and nearby cross-links.
- [x] Brand SERP `Organization` JSON-LD → `src/lib/schema.ts` + `src/pages/HomePage.tsx` → added `organizationLd()` on `/`.
- [x] Directory city hub links in server HTML → `src/pages/DirectoryPage.tsx` → added prerendered `<nav aria-label="Browse HVAC contractors by Texas city">` linking `/directory` to all 13 Texas location pages.

## Queue
1. **Off-topic and thin listings titled "HVAC in <city>"**. In the sitemap: 165 "Plumber", 37 "Electrician", 28 "Car repair and maintenance service", 9 "Roofing Contractor", plus stores, wholesalers, a laundry and an auto parts store; 606 just "Services" and 1,088 "General Contractor". These are 3,312 near-identical unclaimed pages, which is a thin/doorway-content risk for the whole domain. Change (needs an owner decision, see report): drop non-HVAC categories from the sitemap and `noindex` them, and index only listings with real HVAC evidence (category, license, claimed, or a description). Code only; no SQL from the autopilot.
2. **The homeowner landing page lives at /about and the nav calls it "About Us"**. The home page `/` targets contractors ("Texas HVAC Bidding Platform | Building Permit Leads and Government Bids"). Change: give the homeowner page a real URL (e.g. /find-hvac-repair) with a 301 from /about and a nav label that says what it is. Flag before doing it: /about may have links/traffic (GSC needed).
3. **Next city gaps**: Garland (42 listings), Round Rock (40), Richardson (39), Corpus Christi (39), Grand Prairie (37), Beaumont (35), Carrollton (34), Sugar Land (33) have listings but no city page (Fort Worth, Katy, Spring, Plano shipped 2026-12-31; Arlington, Humble, Irving, El Paso shipped 2027-01-01 in PR #32). Change: add locations in `src/config/locations.ts` for the next tier, each with real local content (NWS weather panel, local permit/climate details), not a template swap.
4. **Directory pages link to 1 listing in server HTML**. `/directory` now prerenders links to all 13 Texas city landing pages (`DirectoryPage.tsx`), but individual 3,312 listing URLs are still reachable mainly through the sitemap. Change: prerender city/category hub pages (`/directory/houston` etc.) with plain links to the listings in each.
5. **TDLR license shown per company**: every competitor that ranks top 3 for "best hvac companies <city>" shows Texas TDLR license status (thehvacbrief.com, machinesandcloud.com, americanmechanical.com). Note: `listings.license_number` and `license_verified_at` already exist in Supabase (`schema-profiles.sql`) and render on listing pages when present, but aren't populated on imported public listings yet. Change: populate/verify TDLR licenses where available and add a /check-texas-hvac-license guide (query "check texas hvac license tdlr" is a gap).
6. **Overlap**: /services/ac-replacement ("AC Repair vs Replacement: How to Decide") and /blog/hvac-repair-or-replace-aging-system chase the same query. Change: pick /services/ac-replacement as primary, cut the post down to its own angle (whole-system age/cost), and link the post to the service page.
7. **Contractor-side gap pages**: "buy hvac leads", "angi alternative for hvac contractors", "thumbtack vs angi for hvac", "texas government hvac bids" have no page. Blocked on #8 (prices must be settled before comparing lead costs).
8. **Pricing conflict**: live /pricing and `src/config/pricing.ts` show Free $0 + $10/request, Featured $99/mo, Premium $49/mo; the 2026-12-22 decision (Free $25/lead, Featured $99 = 20 leads, Pro unlimited) isn't in the code. The autopilot won't touch prices; the owner decides.
9. **Sitemap splitting**: `sitemap.xml` Cache-Control was raised to 1 hour, but cold cache still fetches 3,348 rows from Supabase (3.20 s on 2026-12-31). Listing pages median ~0.3–0.5 s. Change: split into sitemap index + paginated listing sitemaps when needed.
10. **Brand SERP**: texashvacauthority.com ranks next to us for "texas hvac network". `Organization` JSON-LD shipped on `/` in PR #32 (2027-01-01); add `sameAs` once official social/directory profiles exist, and keep brand name consistent in titles.
11. **Indexing not verified**: no GSC from here. Once connected, inspect all non-listing URLs and a sample of 100 listings.

## Crawl 2026-12-30 (live sitemap, 3,348 URLs)
Full per-URL table (status, redirect, time, bytes, title, canonical, robots, H1 count, content in server HTML): `seo/crawl/2026-12-30.tsv`.
Summary: 3,348/3,348 returned 200; 0 redirects; 0 noindex; 0 missing titles or descriptions; 0 duplicate titles or descriptions; canonicals self-referencing on all (the home page canonical is `https://texashvacnetwork.com` without the slash, which is equivalent, so no action); 0 broken internal links (all 30 internal link targets on prerendered pages return 200) on prerendered pages; robots.txt blocks only /admin, /contractor, /account, /api/. Issues: see Queue items 1, 2, 5, 7, 11.

Non-listing URLs (all 3,312 listing URLs: 200, H1 0, main content not in server HTML; see the TSV):

| path | status | H1s in server HTML | response time | main content in server HTML |
|---|---|---|---|---|
| / | 200 | 1 | 0.266919s | yes |
| /about | 200 | 1 | 0.401540s | yes |
| /blog | 200 | 1 | 0.250919s | yes |
| /blog/ac-not-cooling-common-causes | 200 | 0 | 0.555286s | no |
| /blog/furnace-not-heating-what-to-check | 200 | 0 | 0.592525s | no |
| /blog/gas-smell-carbon-monoxide-hvac-safety | 200 | 0 | 0.561873s | no |
| /blog/how-to-choose-an-hvac-contractor | 200 | 0 | 0.531146s | no |
| /blog/hvac-maintenance-checklist-by-season | 200 | 0 | 0.569692s | no |
| /blog/hvac-repair-or-replace-aging-system | 200 | 0 | 0.568314s | no |
| /blog/strange-hvac-noises-what-they-mean | 200 | 0 | 0.590412s | no |
| /blog/thermostat-problems-troubleshooting | 200 | 0 | 0.855757s | no |
| /blog/water-leaking-from-hvac-system | 200 | 0 | 0.599262s | no |
| /contact | 200 | 1 | 0.263239s | yes |
| /directory | 200 | 1 | 0.599387s | yes |
| /directory/add | 200 | 1 | 0.223602s | yes |
| /hvac-contractor-austin | 200 | 1 | 0.547761s | yes |
| /hvac-contractor-dallas | 200 | 1 | 0.277889s | yes |
| /hvac-contractor-houston | 200 | 1 | 0.290494s | yes |
| /hvac-contractor-san-antonio | 200 | 1 | 0.231682s | yes |
| /hvac-contractor-texas | 200 | 1 | 0.261829s | yes |
| /pricing | 200 | 1 | 0.288468s | yes |
| /privacy-policy | 200 | 1 | 0.262683s | yes |
| /services | 200 | 1 | 0.342654s | yes |
| /services/ac-repair | 200 | 1 | 0.539324s | yes |
| /services/ac-replacement | 200 | 1 | 0.420102s | yes |
| /services/commercial-hvac-repair | 200 | 1 | 0.279671s | yes |
| /services/duct-services | 200 | 1 | 0.307358s | yes |
| /services/emergency-ac-repair | 200 | 1 | 0.267293s | yes |
| /services/furnace-repair | 200 | 1 | 0.371253s | yes |
| /services/heat-pump-installation | 200 | 1 | 0.331561s | yes |
| /services/heat-pump-repair | 200 | 1 | 0.240965s | yes |
| /services/hvac-financing | 200 | 1 | 0.176617s | yes |
| /services/indoor-air-quality | 200 | 1 | 0.275080s | yes |
| /services/mini-split-installation | 200 | 1 | 0.275464s | yes |
| /services/mobile-home-hvac | 200 | 1 | 0.263561s | yes |
| /terms-of-use | 200 | 1 | 0.325351s | yes |
