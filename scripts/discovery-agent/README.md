# Discovery agent (free)

Finds HVAC contractors for the locations you add in **Admin > Directory > Find businesses** and puts them in the review list. It costs nothing to run: no Google Cloud, no paid API.

## What it does

For each search (location + max results) it:

1. **Plans**: geocodes the location with OpenStreetMap Nominatim.
2. **Gathers leads**: HVAC businesses mapped on OpenStreetMap (Overpass API), plus web search results if `TAVILY_API_KEY` is set (free tier).
3. **Skips** anything already in your directory, already a candidate, or previously rejected (matched by website, phone and name).
4. **Checks each business's own website** (robots.txt respected, identifies itself as `TexasHVACNetworkBot`, about 1 request per second): reads structured data, `tel:` links, address and the services it offers, and whether it advertises 24/7 or emergency service.
5. **Decides**: drops directories, social pages, parts suppliers and sites that don't read like an HVAC contractor. Scores the rest (0-100 confidence). Details confirmed on the business's own site are marked **Verified**.
6. **Reads the public contact email** from the business's own site: `mailto:` links, schema.org data, Cloudflare-protected addresses and plain text (also "info [at] name [dot] com"), checking up to two contact pages. Only an address on the business's own domain or a free mailbox such as Gmail counts, so a web designer's address is ignored; role boxes (`info@`, `office@`) rank first. It is a lead for an admin to check and is never emailed automatically.
7. **Saves candidates** to Supabase and writes a run log you can read in the admin ("Agent activity").

Nothing is published automatically: an admin imports a candidate as a **pending** listing and publishes it after checking.

Optional free AI help: set `GEMINI_API_KEY` (Google AI Studio, no billing) or `GROQ_API_KEY` and the agent also asks a model to classify each site and extract fields. Website text is treated as untrusted data and the model's answer is validated field by field.

## Google Business listings and the Texas export

Set `GOOGLE_PLACES_API_KEY` (Google Cloud > enable **Places API (New)** > billing on > create a key restricted to that API) and every job also searches Google Business listings through the **official Places API** (name, address, phone, website, service category). Google Maps pages are never scraped. Places returns no email, so the agent reads it from the business's own website as before. Run `supabase/update-2026-11-25-google-origin.sql` once first.

Statewide Texas CSV (no database needed; the biggest Texas cities first):

```bash
GOOGLE_PLACES_API_KEY=... node scripts/discovery-agent/texas.mjs --cities 10   # try 10 cities first to check cost and quality
GOOGLE_PLACES_API_KEY=... node scripts/discovery-agent/texas.mjs --queries "HVAC contractor,air conditioning repair,heating repair"
```

Columns: company, address, city, state, ZIP, phone, email, website, service category, services from the website, Google Maps URL. Check Google's current Places pricing (phone and website make it a paid field tier) and the Places API terms on storing results before importing at scale.

## Email search for businesses already in the directory

Every scheduled run also checks a batch (40) of directory listings and candidates that have a website but no email, reads the site and fills the empty email field. It never overwrites an email someone typed in, and it skips businesses it looked at in the last 30 days (`discovery_email_checks`).

- Run it for everything now: GitHub > **Actions > Discovery agent > Run workflow**, set **emailsOnly** to `true` and **emailLimit** to how many to check (for example 300). Or locally: `node scripts/discovery-agent/index.mjs --backfill-emails --limit 300` (needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`).
- Needs the column from `supabase/update-2026-11-10-emails.sql` (or the latest `schema-discovery.sql`).

## Setup (about 10 minutes)

1. Run the latest `supabase/schema-discovery.sql` in the Supabase SQL Editor.
2. In GitHub: **Settings > Secrets and variables > Actions > New repository secret**:
   - `SUPABASE_URL`: your project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: Supabase > Project Settings > API > `service_role` key. Keep it only here; never put it in the website, Cloudflare variables or this repo.
   - `SITE_URL`: your public site address (sent in the bot's user agent so site owners can see who is visiting)
   - optional: `TAVILY_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`
3. The workflow `Discovery agent` then runs every 6 hours and works on any search that is due. You can also start it from **Actions > Discovery agent > Run workflow**.

"Run now" in the admin marks the search as queued. It runs on the next check, or immediately if you also set up the optional button below.

### Optional: instant "Run now"

In Cloudflare Pages > Settings > Environment variables add `GITHUB_REPO` (`owner/name`) and `GITHUB_TOKEN` (a fine-grained personal access token limited to this repository with **Actions: Read and write**). The admin button then starts the workflow through `functions/api/run-discovery.ts`, which first checks the caller is a signed-in admin.

## Run it yourself

```bash
npm run discover:test                                              # offline unit tests
node scripts/discovery-agent/index.mjs --dry-run --location "Austin, TX" --max 10   # prints what it would save; needs no database
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/discovery-agent/index.mjs  # run due searches for real
```

## Good to know

- **Cost**: GitHub Actions is free for public repositories and has a monthly free allowance for private ones. A run takes a few minutes.
- **GitHub pauses scheduled workflows after 60 days with no repository activity.** Re-enable it under the Actions tab if that happens.
- **OpenStreetMap data** is ODbL licensed. Candidates that come only from OpenStreetMap get an attribution note when imported. OpenStreetMap coverage of small contractors varies by area, so a quiet city may return few results; adding `TAVILY_API_KEY` widens the search.
- The public Overpass servers are sometimes slow or busy. The agent tries several mirrors and logs a failure rather than crashing.
- Phone numbers, addresses and services are read from public business pages, not guaranteed accurate. Always verify before publishing.

## Contract (EGM)

### Interface

- `index.mjs`: CLI entry. Flags `--dry-run`, `--location`, `--query`, `--max`, `--job <uuid>` (or env `JOB_ID`). Exit code 1 if any job's status is not `ok`.
- `agent.mjs`: `decide(lead, site, llm, location)`, `runJob(job, db, env, { log, dryRun })`.
- `db.mjs`: `buildKnown`, `isKnown`, `createSupabaseDb(env)`, `createMemoryDb(...)`.
- `sources.mjs`: `geocode`, `mapOsmElement`, `findOsm` (fixture via `OSM_FIXTURE`), `findWeb`.
- `email.mjs`: `cleanEmail`, `rankEmails`, `bestEmail`, `collectEmails`, `decodeCfEmail`, `deobfuscate`.
- `agent.mjs` also exports `runBackfill(db, { limit, log, dryRun })`.
- `site.mjs`: `parseRobots`, `robotsAllows`, `parseAddressText`, `deriveServices`, `hvacScore`, `extractFromHtml`, `readSite`.
- `llm.mjs`: `detectProvider`, `validateExtraction`, `extractWithLlm` (Gemini or Groq).
- `util.mjs`: `SITE_URL`, `BOT_NAME`, `UA`, `sleep`, `BLOCKED_HOSTS`, `hostOf`, `isBlockedHost`, `cleanUrl`, `phoneDigits`, `formatPhone`, `STATES`, `stateName`, `parseLocation`, `isDue`, `mapConcurrent`.
- `test.mjs`: offline unit tests.

### Invariants

- Website fetches go through `readSite`, which checks robots.txt (`allowedByRobots`) and identifies as `TexasHVACNetworkBot` (`UA`).
- Candidates are upserted into `listing_candidates` with `onConflict: "external_id"` and `ignoreDuplicates`; the agent never publishes listings.
- `--dry-run` uses `createMemoryDb` and needs no database credentials.
- Model output is validated by `validateExtraction` before use.

### Side Effects

- Network: Nominatim, Overpass, optional Tavily, Gemini or Groq, and each candidate's own website.
- Supabase writes (service role key): `listing_candidates`, `discovery_jobs`, `discovery_runs`. Reads `listings`, `discovery_rejected`.

### Verification

- Run: `npm run discover:test`

## Firecrawl (optional)

`firecrawl.mjs` reads a business website again with a [Firecrawl](https://github.com/firecrawl/firecrawl) v2 API when the plain read
failed or found no phone or email (usually a page built with JavaScript). Off unless `FIRECRAWL_API_KEY` (cloud) or `FIRECRAWL_API_URL`
(self-hosted, or `firecrawl-local serve` on `http://localhost:3002`) is set; `FIRECRAWL_MAX_PAGES` (default 200) caps one run.
robots.txt is checked first, and a site that answers 401, 403, 429 or 451 is left alone, as is an address that does not exist (no such
domain, 404 or 410). Permit, bid and vendor data come from official feeds; only the lookup of a permit contractor's website can use it. Test: `npm run firecrawl:test`.

The Discovery agent and Permits import jobs both receive the GitHub secret `FIRECRAWL_API_KEY`. Every run ends with a line starting
`Firecrawl:` in its log that says whether it was on, how many pages were sent and read, and the last problem.
