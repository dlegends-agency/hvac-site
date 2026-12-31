# SEO change log

One dated line per change shipped, with the URL. "PR" means opened for review, not live yet.

- 2026-12-30 (PR, setup run): /about title "About Us | Texas HVAC Network" → "Need HVAC Repair in Texas? Find a Local HVAC Contractor", new description. https://texashvacnetwork.com/about
- 2026-12-30 (PR, setup run): /blog prerendered with a link to every published post (read from Supabase at build). https://texashvacnetwork.com/blog
- 2026-12-30 (PR, setup run): footer lists all 12 service pages instead of 8 (adds commercial-hvac-repair, duct-services, indoor-air-quality, mobile-home-hvac sitewide). https://texashvacnetwork.com/services
- 2026-12-30 (PR, setup run): created seo/ (context, keyword map, backlog, crawl of 3,348 URLs, AI prompts, competitor sitemap snapshots).
- 2026-12-30 (PR #32, nightly run): server-rendered full post bodies (H1, date, cover, Markdown body, CTA, nav links) into `#root` for all `/blog/:slug` routes via `functions/_middleware.ts` + `functions/_lib/page-body.ts`, with `createRoot` on `data-fallback` in `src/main.tsx`. https://texashvacnetwork.com/blog/ac-not-cooling-common-causes
- 2026-12-30 (PR #32, nightly run): server-rendered listing pages (H1, city link, address, phone, description, hours/services for paid, unclaimed notice, disclaimer via `publicView`) into `#root` for all `/directory/:slug` routes. https://texashvacnetwork.com/directory/132-degrees-ac-heating-red-oak-588a
