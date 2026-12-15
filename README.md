# Emergency HVAC Repair: lead generation site

React 19 + Vite + TypeScript + Tailwind CSS 4 + React Router + React Hook Form + Zod + Supabase.

```bash
npm install
cp .env.example .env.local   # fill in the Supabase values
npm run dev                  # http://localhost:3100
npm run lint && npm run build
```

## Repository Blueprint

### System Overview
Single-page React app, prerendered at build time, backed by Supabase (Postgres + RLS) and Cloudflare Pages Functions for anything that needs secrets (Stripe, Google Places, Resend). Scheduled work runs in GitHub Actions.

### Local Interface & Invariants
- `vite.config.ts`: dev server on port 3100; alias `@` resolves to `./src`.
- `eslint.config.js`: lints `**/*.{ts,tsx}`; ignores `dist`, `.ssr`, `functions`, `scripts`, `supabase`.
- `.github/workflows/`: `discovery-agent.yml` (cron every 6 hours), `load-zip-data.yml` (runs `scripts/load-zip-centroids.mjs`), `notify-flush.yml` (cron every 10 minutes).

### Subdirectories & System Boundaries
- src: [./src/README.md](./src/README.md) - browser app and SSR entry: pages, components, config, lib.
- functions: [./functions/README.md](./functions/README.md) - Cloudflare Pages Functions (`/api/*`, `/sitemap.xml`).
- scripts: [./scripts/README.md](./scripts/README.md) - prerender, ZIP loader, offline tests, discovery agent ([./scripts/discovery-agent/README.md](./scripts/discovery-agent/README.md)).
- supabase: [./supabase/README.md](./supabase/README.md) - SQL schemas, RLS, routing functions, seeds.
- `docs/`, `public/`: documentation and static assets, no code contracts.

### Global Invariants
- Lead prices must match in `src/config/pricing.ts` (`leadPrice`) and `functions/_lib/stripe.ts` (`LEAD_PRICE_CENTS`); `npm run test:unlock` checks it.
- Plans and unlocked leads are granted only by the Stripe webhook.
- Authorization is enforced by Supabase RLS; the service role key is used only in `functions/` and scripts, never in the browser.

### Global Side Effects
- Supabase database writes; Stripe, Google Places and Resend API calls; `dist/` written by the prerender step.

### System Verification
- Run: `npm run lint && npm run build`. There is no `test` script; offline tests are `npm run test:stripe`, `test:google`, `test:notify`, `test:account`, `test:unlock`, `test:recommend`, `test:submit` and `discover:test`. `supabase/tests/routing.test.mjs` needs `@electric-sql/pglite`, which is not installed.

## SEO and prerendering

`npm run build` runs the client build, an SSR build of `src/entry-server.tsx`, then `scripts/prerender.mjs`, which writes real HTML
(content, title, description, canonical, Open Graph, JSON-LD) to `dist/<route>/index.html` for the homepage, `/services/*`,
`/hvac-contractor-*`, `/blog`, `/directory` and `/directory/add`. The browser then hydrates it. Blog posts and directory listings
load from Supabase in the browser (their titles and schema are set client-side).
Set `VITE_SITE_URL` (no trailing slash needed) before building, since canonical URLs and sitemap entries use it.
Do not add a `404.html` or a catch-all `_redirects`, or Cloudflare will stop serving the prerendered pages and SPA fallback.

- Location pages: edit `src/config/locations.ts` (add a location and it gets a page, a route, footer link and sitemap entry on the next build).
- Service guides: edit `src/config/serviceContent.ts`. The keyword-to-page map is in `docs/keyword-map.md`.

## SEO audit (admin)

`/admin/seo-audit` crawls every public page (static routes, published posts, published listings) in a hidden frame and reports
titles, meta descriptions, canonicals, headings, structured data, image alt text, internal and broken links, duplicates and orphan pages.
On the deployed site it also checks the raw server HTML, robots.txt and sitemap.xml. Results can be exported as CSV. Run it on production for full results:
on the dev server the server-HTML and sitemap checks are skipped. Audit visits are excluded from analytics (`?seo_audit=1`).

## Cloudflare Pages

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SITE_URL` (+ optional `VITE_CONTACT_*`) |

`VITE_*` variables are baked in at build time, so redeploy after changing them. `public/_redirects` makes deep links work
(single-page app) and `functions/sitemap.xml.ts` serves a dynamic sitemap of published posts only.
Replace the domain in `public/robots.txt` with your real one.

**Automatic publishing.** `.github/workflows/auto-merge.yml` runs on every push to any branch except `main`: it runs the types, lint, every offline test and the production build, and if all pass it opens a pull request into `main` and merges it, so Cloudflare Pages publishes the site. If a check fails nothing is merged. Put `[skip merge]` in the last commit message to push without publishing. One-time setting: GitHub > Settings > Actions > General > Workflow permissions > "Read and write permissions" and tick "Allow GitHub Actions to create and approve pull requests". It publishes the website only: run new SQL files from `/supabase` by hand in the Supabase SQL Editor.

## Where things live

| Path | Purpose |
| --- | --- |
| `index.html` | Static homepage title, description and Open Graph tags (visible to crawlers without JS) |
| `src/App.tsx` | Routes: `/`, `/blog`, `/blog/:slug`, `/admin/*` |
| `src/pages/` | Public pages |
| `src/config/` | Brand, nav, services, locations, FAQ, form/country rules |
| `src/lib/lead-schema.ts` | Zod validation for the lead form |
| `src/lib/submit-lead.ts` | Inserts a lead into Supabase |
| `src/lib/use-page-meta.ts` | Per-page title, description, canonical, Open Graph, JSON-LD |
| `src/components/form/` | Reusable multi-step `LeadCaptureForm` |
| `src/components/admin/` | Admin: overview, leads list and detail, blog editor, analytics |
| `supabase/` | SQL to run in the Supabase SQL Editor |

## Supabase setup

1. Run, in order, in the SQL Editor: `supabase/schema.sql`, `supabase/schema-blog-analytics.sql`, `supabase/schema-directory.sql`, `supabase/schema-contact.sql` (Contact page messages), `supabase/schema-discovery.sql` (business discovery), `supabase/schema-contractors.sql` (contractor accounts, plans, assigned leads), `supabase/schema-profiles.sql` (opening hours, license and verified marks, customer recommendations, photos), `supabase/schema-customers.sql` (customer accounts), then (optional) `supabase/seed-blog-posts.sql` for 9 starter articles and `supabase/seed-listings.sql` for 24 starter directory listings.
2. Authentication > Users > Add user (auto-confirm), then run the `insert into admin_users` snippet at the bottom of `schema.sql`.
3. Sign in at `/admin/login`. The Overview (`/admin`) auto-refreshes every 30 seconds (Live toggle), shows KPIs vs the previous period, most-viewed cities, and business registrations with Approve / Decline actions. Leads: `/admin/leads`. Blog: `/admin/blog`. Analytics: `/admin/analytics`.

The publishable key is safe in the browser: row level security allows the public to INSERT leads and page views and to
read published posts only; everything else requires a signed-in user listed in `admin_users`. Never use the `service_role` key here.

## Directory

Public: `/directory` (search + state/city/service filters), `/directory/:slug` (listing page with HVACBusiness JSON-LD), `/directory/add` (business submission form, goes to `pending`).
Admin: `/admin/listings` to review, edit, publish or hide listings and add private notes. Submitter contact details are stored in an admin-only table (`listing_private`).
The directory only shows businesses you publish. `supabase/seed-listings.sql` adds 24 real Texas HVAC businesses (6 each for Austin, Dallas, Houston and San Antonio areas) whose details were read from their own websites; see `docs/listing-sources.md`. Licensing, insurance and availability are not verified, and listings are not endorsements. Location pages show up to 6 businesses (matched by city or by the service area the business states) and link to the full directory.

## Homepage photos

Photos in `public/images/` are free-license stock photos from Pexels, cropped and compressed (about 1 MB total). Credits and source pages are in `docs/image-credits.md`.
To swap one, replace the file with the same name and keep its aspect ratio (hero 1400x1186, form-tech 1000x667, faq-family 900x1350, dir-van 800x727, svc-* 800x500).
They are stock images, not photos of this business or its contractors.

## Directory admin and business discovery

`/admin/listings` has search, status/city/source filters, sorting, bulk publish/hide/delete, CSV export and a source badge (submitted, seeded, found by agent, added by admin).
`/admin/listings/discover` ("Find businesses") lets you define searches by location (for example "Austin, TX"), run them, and review the results as candidates with a confidence score and a Verified badge.
A free **discovery agent** (`scripts/discovery-agent`, run by the GitHub Actions workflow `.github/workflows/discovery-agent.yml` every 6 hours) finds HVAC businesses on OpenStreetMap (plus optional web search), visits each business's **own website** to confirm the phone, address and services (robots.txt respected), and drops directories, suppliers and non-contractors. No Google Cloud account or paid API is involved, and Google Maps is not scraped.
Importing a candidate creates a **pending** listing that you review and publish yourself. Setup (GitHub secrets, optional free keys, optional instant "Run now") is in `scripts/discovery-agent/README.md`.

## Contractor accounts, pricing and payments

**The model** (edit names, prices and wording in `src/config/pricing.ts`):

| | Free | Featured ($10/month or $99/year) |
|---|---|---|
| Directory listing shows | business name, phone, address | everything: + About us, services, service areas, website, email, Google star rating and reviews |
| Badge and placement | none | Featured badge, listed above free listings |
| Customer requests | sees the customer's **name and problem** only | same |
| Full details (phone, email, address, message) | **$10 per request** to unlock | **$5 per request** to unlock |

- **Free listings** are submitted at `/directory/add` (name, phone, address only). Contractors then sign up at `/contractor/login` and **claim** the listing; an admin approves each claim in **Admin > Directory > Claims**.
- **Locked fields**: About us, services, service areas, website, email and the Google connection are paid-only. They are hidden from the public directory for free (or lapsed) listings (`publicView()` in `src/lib/plans.ts`), and the database stops a free account from editing them (`protect_listing_fields()`), so an existing description on a free listing stays on file but is not shown. Admins can still edit everything.
- **Requests are sent to everyone nearby, free and paid.** Each new lead goes to up to 3 contractors: paid first, then local, then whoever received a lead longest ago, then the nearest (see "Leads" below). Contractors see the customer's name and problem only. To see the rest they pay per request through Stripe Checkout (`/api/stripe/unlock`); the price is decided on the server ($5 if their Featured plan is active, otherwise $10), and the Stripe webhook unlocks that one request for that contractor. Status and notes work only after unlocking. Admins can unlock a request for free (**Admin > Leads > a lead > Unlock free**).
- **Dashboard** (`/contractor`): request stats and delivery status; **My business**; **Leads** (locked and unlocked, with status and notes); **Plan & billing** (monthly or yearly); and **Account settings** (sign-in email and password, email alerts, card on file with "Update card", payment history including lead payments, read from Stripe).
- **Featured placement**: Featured listings get a badge and sort above free listings in the directory and on city pages, and are labeled as paid. A paid plan only counts while `plan_until` is empty or in the future; when it lapses the listing returns to the free display automatically.
- **Google stars**: Featured contractors pick their business from Google's search results (**My business > Connect your Google listing**); only Google's place ID is stored. On a Featured listing's page and directory card the site asks Google for the current star rating and review count each time it is viewed (Google's terms do not allow storing ratings), with a "See reviews on Google" link as the fallback. Setup is below.
- **Leads (automatic)**: every new lead is routed by the database the moment it is saved (`route_lead()` in `supabase/schema-contractors.sql`). It goes to published listings with an approved owner that are **near the customer**: the lead is in the listing's city (or a city in its "other cities you serve" and the state matches), or the customer's **ZIP code is within the contractor's travel distance** of the contractor's own ZIP code (each contractor sets 5 to 150 miles in **My business**; default 30). The customer's ZIP code is used rather than the typed city, so a mistyped city can't hide a lead. Up to **3** contractors get each lead: paid first, then local ones, then whoever received a lead longest ago (so leads rotate fairly), then the nearest. To change the limit, edit the `p_max` default (3) in that function. Re-running routing only fills empty places, never beyond 3. If no contractor matches, the lead stays unassigned for you to handle.
  Contractors read only leads sent to them, through database functions, and never the leads table; contact details come back empty until unlocked. Each contractor keeps their own status (new, contacted, won, lost) and notes, and sees how many other contractors got the same request.
  In **Admin > Leads > (a lead)** you can see who received it and whether they paid, remove a contractor, add one by hand, or click **Send to matching contractors** (useful for leads that arrived before this was switched on). A routing error never stops a lead from being saved.
  Contractors are emailed when a lead reaches them (see "Turning on email alerts" below); the email names the problem only.
  `supabase/tests/routing.test.mjs` runs the SQL in an in-memory Postgres and checks the rules (`npm i --no-save @electric-sql/pglite && node supabase/tests/routing.test.mjs`).

### Turning on payments (Stripe)

1. Create a Stripe account and start in **test mode**. Under **Product catalogue** create one product, "Featured listing", with **two recurring prices**: **$10 every month** and **$99 every year**. Copy both price IDs (`price_...`). If you change the amounts, change `price` in `src/config/pricing.ts` too. (Lead payments need no product: the server creates a $5 or $10 charge for each unlock; the amounts live in `leadPrice` in `src/config/pricing.ts` and `LEAD_PRICE_CENTS` in `functions/_lib/stripe.ts`, and `npm run test:unlock` checks they match.)
2. In Cloudflare Pages > Settings > Variables and Secrets add (as **Secrets**): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`; and as variables `STRIPE_PRICE_FEATURED` (the monthly price ID) and `STRIPE_PRICE_FEATURED_YEARLY` (the yearly price ID). Redeploy afterwards.
   The service role key is used only by the server functions in `functions/api/stripe/` and is never sent to the browser.
3. In Stripe > Developers > Webhooks add the endpoint `https://YOUR-SITE/api/stripe/webhook` with events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`. (`checkout.session.completed` is what unlocks a lead after it is paid for.)
4. In Stripe > Settings > Billing > Customer portal enable cancelling, switching plan (monthly and yearly) and updating the payment method.
5. Test with card `4242 4242 4242 4242`: subscribe, then unlock a request, then switch Stripe to live mode and replace the keys and price IDs.

**Emailing from the site.** An unlocked contact's email address (the customer on a request, the contractor on a permit, the contracting officer on a bid) is a button that opens an email window with To, From, Subject and the message (`src/components/contractor/EmailComposer.tsx`). Customers: the message is saved in their dashboard and emailed (`/api/messages/email`). Permits and bids: `/api/opportunities/email` sends it from "<Business> via Texas HVAC Network" with Reply-To set to the business, so the answer goes straight to them. The browser only names the contact by position; the server reads the address from the lead, requires the lead to be unlocked, allows 2 emails per contact and 20 per business per day, and refuses any address in `email_optouts` (to stop all emails to someone: `insert into public.email_optouts (email) values ('someone@example.com');`). Every email is logged in `opportunity_emails`; each one ends with a note saying who sent it and how to ask not to be emailed. `npm run test:message-email` and `test:opportunity-email` check it offline. Run the latest `supabase/schema-messages.sql` and `schema-opportunities.sql` first.

**Saved cards.** Contractors manage their cards under Account settings > Payment methods (`functions/api/stripe/cards.ts`, helpers in `functions/_lib/cards.ts`): add a card (typed in on Stripe's own page in setup mode, so the number never touches this site), choose the default card (used for plan renewals and one-click unlocking) and remove a card. Unlocking a request, permit or bid offers "Pay $5 with Visa •••• 4242" when a default card exists; it creates a one-off Stripe invoice (so it appears in payment history with a receipt) and pays it with that card, and falls back to the normal Checkout page if the card is declined. Cards paid with at Checkout are kept on file for next time. `npm run test:cards` checks it offline.

Until these are set the Billing page says payments are not switched on yet, and you can still give a listing a plan by hand in **Admin > Directory > (a listing) > Plan** or unlock a request for free in **Admin > Leads**. `npm run test:stripe`, `test:unlock` and `test:account` check the payment code offline.

### Turning on Google star ratings (optional)

1. In Google Cloud Console create a project, enable **Places API (New)**, and create an **API key**. Google requires a billing account on the project, but the API has a free monthly allowance and you control the spend below.
2. Restrict the key: **API restrictions > Places API (New) only**.
3. **Cap the cost**: in Google Cloud > APIs & Services > Places API (New) > Quotas, set a low per-day request limit (for example 100 to 300). When the limit is reached the stars simply hide and the reviews link shows instead. Also create a budget alert under Billing > Budgets.
4. Add the key to Cloudflare Pages as a **Secret** named `GOOGLE_PLACES_API_KEY` and redeploy. Run `supabase/schema-contractors.sql` again so the `google_place_id` column exists.
5. Each paid, connected listing costs one Places API request each time it is viewed: on its own page, and on a directory card once the card scrolls into view. Basic listings never call Google. The business is found by searching Google for its saved name, city and state. `npm run test:google` checks the helper logic offline.

### Turning on the CAPTCHA (Cloudflare Turnstile)

Every sign-up, sign-in and public form (service request, contact, list your business, recommendations) can show a Cloudflare Turnstile check. It is free. Until it is set up, forms work without it.

1. In the Cloudflare dashboard open **Turnstile > Add widget**, give it your site's domain, choose **Managed**, and copy the **Site key** and the **Secret key**.
2. Cloudflare Pages > Settings > Variables and Secrets: add `VITE_TURNSTILE_SITE_KEY` (a plain variable, the site key) and `TURNSTILE_SECRET_KEY` (a **Secret**, the secret key). Redeploy, because the site key is baked into the build.
3. Supabase > Authentication > Attack Protection > turn on **Enable CAPTCHA protection**, choose **Cloudflare Turnstile** and paste the same secret key. This protects sign-up, sign-in and password reset.
4. Test every form once. Then, as the last step, run `supabase/lock-direct-inserts.sql` in the SQL Editor. Until you do, a bot that calls the database address directly can still skip the CAPTCHA on the service request, contact and list-your-business forms.

The service request, contact and list-your-business forms are sent to `/api/submit/lead`, `/api/submit/contact` and `/api/submit/listing`, which check the CAPTCHA and then save with the server key. `npm run test:submit` tests them offline.

### Sign-up emails: tell Supabase your site address

The confirmation and password-reset emails link back to the site through Supabase. If Supabase does not know your site address, it sends people to its default (`http://localhost:3000`) with an error such as `#error=access_denied&error_code=otp_expired`.

1. Supabase > Authentication > **URL Configuration**.
2. **Site URL**: your live address, for example `https://hvac-site-4i7.pages.dev` (use your own domain once you have one).
3. **Redirect URLs**: add `https://hvac-site-4i7.pages.dev/**` (and your own domain with `/**`). For local testing also add `http://localhost:3100/**`.
4. Save, then sign up again with a fresh email address or use "Send me a new confirmation email" on the sign-in page. Always open the **newest** email.

Each link works once. Some email programs open links automatically to check them, which uses the link up and gives `otp_expired`. If someone sees that, the sign-in page explains it and can send a new link; if they already opened the link once, their email is probably confirmed and they can just sign in. (Supabase > Authentication > Providers > Email also lets you change how long a link lasts.)

### Lead sources: building permits and government bids

Two separate lead sources, each in its own table, importer and admin page, and both shown to business users in the contractor dashboard under **Opportunities**:

| Source | Table | Importer | Admin page | Runs |
| --- | --- | --- | --- | --- |
| HVAC building permits (Austin, Dallas and Collin County open data) | `public_permits` | `scripts/permits` | Admin > Permits | every day 8:00 AM Philippine time |
| Open federal HVAC bids in Texas (SAM.gov) | `gov_bids` | `scripts/bids` | Admin > Government bids | every day 8:30 AM Philippine time |

Run `supabase/schema-permits.sql`, `supabase/schema-bids.sql`, then `supabase/schema-opportunities.sql`. Contractors never read the two tables: the database sends each lead to every business within reach of its address (its city or listed cities, or within its travel radius of its business ZIP, the same rule as website requests). They see everything except the phone number and email (for a permit also the website and city record link; for a bid the SAM.gov links), which unlock for $5 (Featured) or $10 per lead through `/api/stripe/unlock-opportunity`. Website requests work the same way: everything but phone, email and street address is visible. Each lead is scored Hot, Warm or Cold with the reasons. See `scripts/permits/README.md` and `scripts/bids/README.md`.

**Scrape schedule (Admin > Schedule).** The "Runs" column above is only the default. In Admin > Schedule you choose, for each lead source, Off, every 1 to 24 hours, every day at a time, or every week on a weekday at a time (Philippine time, on the hour or half hour), and you can press **Run now**. The schedule is saved in `scrape_schedules` (run `supabase/schema-schedule.sql`). GitHub starts the two import workflows every 30 minutes; the first step (`scripts/schedule/due.mjs`) asks the saved schedule whether a scrape is due and skips the rest when it is not, and the last step (`scripts/schedule/record.mjs`) saves when it ran and whether it worked. A daily or weekly schedule catches up if a check is late or skipped. A manual run from the Actions tab always scrapes. Without the SQL the old fixed times (permits 8:00 AM, bids 8:30 AM) stay in use. "Run now" starts the workflow through `/api/run-scrape` (needs `GITHUB_TOKEN` and `GITHUB_REPO` in Cloudflare, like Find businesses); without them it asks for a run that the next check starts. Every run is also listed in the **Run log** on the same page (`scrape_runs`): in progress, done or failed, how long it took, how many new leads it saved and a link to the GitHub log; it refreshes by itself. `npm run schedule:test` checks the rules offline.

### Messages and the customer dashboard

Run `supabase/schema-messages.sql` to switch on messages between customers and businesses.

- **Customer dashboard** (`/account`): three tabs. *My requests* (status, progress line, and an **Activity log** for each request), *Messages*, and *Account* (name, phone, change email, change password).
- **Contractor dashboard** > *Messages*: a business can message a customer only after it has paid to unlock that request (any plan). Until then the **Message customer** link on the request shows as locked.
- **Customers** can reply or write back to a business once it has unlocked their request (a **Message** link then appears next to that business).
- Messages stay on the site. Each message shows who wrote it: the business name, or the customer's email address. Messaging only opens after the business has unlocked the request, so the email is shared only then. Nobody can read the table directly: every read and write goes through functions that check who is asking. Limit: 20 messages per hour per side of a conversation.
- Unread counts show on the *Messages* tab and menu. Messages are **not emailed** yet, so people see them when they open their dashboard.

### Logs and request flow

Every step a customer request goes through is written to a log as it happens (`lead_events`): received, sent to businesses (or "no business matched"), email alerts queued, sent or failed, unlocked, and what the business did next (contacted, won, lost). Run `supabase/schema-flow.sql` to switch it on; requests and assignments from before get their first steps filled in.

- **Admin > Overview** shows *Request flow health*: requests in the last 24 hours, requests nobody received, failed and waiting alert emails, unlocked-but-not-contacted leads, and unlocks in the last 30 days. A tile turns red or amber when something needs a person.
- **Admin > Logs** lists the latest 200 steps (filter by step or "problems only") and the requests nobody received. Each request's **Timeline** is on its lead page.
- **Contractor dashboard** shows *Your last 30 days* (received, unlocked, contacted, won, spend, typical time to contact) and a **History** link on each lead (only that business's own steps).
- **Customers** see a progress line on each request under *My Requests*: received, sent to businesses, a business has been in touch.

The log never stores a customer's name, phone or email, and a contractor never sees other businesses' steps or the customer's details through it.

### Customer accounts

A customer can create an account at `/account/login` (linked as **My Requests** in the menu) to follow their requests: which businesses received each one and whether the business has marked it as contacted. Requests sent while signed in are linked to the account; older requests with the same email address show up once that email address is confirmed. Run `supabase/schema-customers.sql` to switch it on. A signed-in customer is not a contractor or an admin; those are separate roles.

### Turning on nearby matching (one-time ZIP code data)

Distance matching needs the location of each US ZIP code. The data is the US Census Bureau's public-domain ZIP Code Tabulation Area centroids, stored in `supabase/data/zip-centroids.csv.gz`.

1. Run the latest `supabase/schema-contractors.sql` in the Supabase SQL Editor.
2. GitHub > **Actions > Load ZIP code data > Run workflow**. It uses the `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets you already added for the discovery agent and loads about 33,800 ZIP codes. Safe to run again.
3. Contractors need a ZIP code on their listing to be matched by distance: they enter it in **My business** (the dashboard reminds them), and you can set it on any listing in **Admin > Directory**. Listings without a ZIP code are still matched by city and "other cities you serve".
4. For a lead that arrived before this was set up (or that nobody received), open **Admin > Leads > (the lead) > Send to matching contractors**.

Without the ZIP data nothing breaks: routing simply falls back to city matching.

### Turning on email alerts for new leads

When a lead reaches a contractor, the database queues an email and pings `/api/notify/send`, which sends it through [Resend](https://resend.com) (free tier: 100 emails a day, 3,000 a month). The email is a short heads-up with a link to the dashboard; the customer's name, phone and address are never put in an email. Contractors can switch alerts off on their dashboard.

1. In Resend, add and verify your sending domain (it gives you DNS records to add), then create an API key with "Sending access". Without a verified domain Resend only delivers to your own address.
2. Make up a long random secret (for example run `openssl rand -hex 24`). It is shared by the database, the site and the scheduled workflow so that only they can trigger sending.
3. Cloudflare Pages > Settings > Variables and Secrets: add `RESEND_API_KEY` (Secret), `NOTIFY_SECRET` (Secret) and `NOTIFY_FROM_EMAIL` (for example `Texas HVAC Network <leads@yourdomain.com>`; the domain must be the one verified in Resend). `SUPABASE_SERVICE_ROLE_KEY` must be there too. Redeploy afterwards.
4. Run `supabase/schema-contractors.sql` again, then run this once in the SQL Editor, with your own address and the same secret:

```sql
insert into public.notification_settings (id, endpoint, secret)
values (1, 'https://YOUR-SITE/api/notify/send', 'THE-SAME-SECRET')
on conflict (id) do update set endpoint = excluded.endpoint, secret = excluded.secret;
```

5. GitHub > Settings > Secrets and variables > Actions: add `NOTIFY_SECRET` (the same secret) and make sure `SITE_URL` is your site address. The workflow `.github/workflows/notify-flush.yml` then re-checks every 10 minutes, so no alert is lost if the instant ping fails.
6. Test it: `curl -s -X POST -H "X-Notify-Secret: THE-SAME-SECRET" https://YOUR-SITE/api/notify/send` should answer `{"sent":0,"failed":0,"more":false}`. Then submit a test request for a city that has a contractor with an approved account and check their inbox.

**Daily summary of new permits and government bids.** The workflow `.github/workflows/opportunity-alerts.yml` runs every day at 10:00 AM Philippine time (after the scrapes). It asks the database who has new permits or bids within reach of their business address (`queue_opportunity_digests()` in `supabase/schema-opportunities.sql`) and then calls `/api/notify/digest`, which emails each of them a short summary (counts and up to three titles, never a phone number or email) with a link to the Opportunities page. A contractor with nothing new, or with alerts switched off, gets nothing. It uses the same Resend settings and the same `NOTIFY_SECRET`, `SITE_URL`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` secrets as above; run it by hand from Actions > Opportunity alerts > Run workflow to test.

Failed sends are retried up to 5 times and the reason is stored in `lead_notifications.last_error`. `npm run test:notify` checks the email code offline, and the SQL checks in `supabase/tests/routing.test.mjs` cover queueing and retries.

## Contact, Privacy Policy and Terms

`/contact` (form saved to `contact_messages`; read and reply in `/admin/messages`), `/privacy-policy` and `/terms-of-use`. The policy text describes this site's actual data practices
(request form, contact form, listings, cookie-free analytics, Supabase and Cloudflare as providers). These are good-faith drafts, not legal advice: have a lawyer review them
before launch, especially the sharing-with-contractors language (which can count as a "sale" or "sharing" under some state privacy laws) and any texting consent wording.
Optional env vars: `VITE_LEGAL_ENTITY` (registered business name) and `VITE_LEGAL_GOVERNING_STATE` (adds a governing-law clause). Email, phone and address show on the Contact page only when `VITE_CONTACT_*` are set.

## Logo and brand

The logo files are `public/logo.png` (light backgrounds), `public/logo-light.png` (dark backgrounds), `public/favicon.png`, `public/apple-touch-icon.png` and the default share image `public/og-default.png`.
The brand name is `siteConfig.brand.name` (Texas HVAC Network). The homepage (`/`) is for contractors: its title and description are `siteConfig.seo`. The homepage also holds the contractor map, a short list of contractors, a "View all contractors" button to `/directory` and the "Let Us Connect You" request form.

## Motion

Entrance animations are CSS only (`src/index.css`). Scroll reveals use `data-reveal` plus `RevealManager` (IntersectionObserver); content is fully visible without JavaScript, and all motion is disabled for visitors who prefer reduced motion.

## Blog covers

Covers are original SVG illustrations in `public/blog/` (no stock photos). Set any image path or URL in the post editor's "Cover image URL" field.

## Notes

- Lead delivery inserts straight from the browser into Supabase. There is no spam protection yet (add Cloudflare Turnstile and/or a rate limit before launch).
- Blog pages render client-side. Google renders JavaScript, but if blog SEO becomes critical consider prerendering.
- Analytics is a cookie-free built-in tracker (path, referrer host, UTM source, device class, random browser id). Mention it in your privacy policy.
- Privacy Policy, Terms and Contact pages are not built; the footer shows them as plain text until `legal.*Href` is set in `src/config/site.ts`.
- Coverage for the example Texas cities is unconfirmed. Set `coverageConfirmed` in `src/config/locations.ts` once it is.

**AI Assistant (Featured plan).** Featured contractors (monthly or yearly) get a violet **AI Assistant** chat bubble in the contractor dashboard, and a **Draft with AI** button in every email window. Free accounts see the bubble too, with what it does and a link to go Featured. The assistant can answer questions about the business's customer requests, building permits and government bids, **email a report to the business's own sign-in address**, and write three different kinds of email: a warm reply to a homeowner (customer request), a short peer-to-peer note to the contractor on a **building permit**, and a formal note to the contracting officer on a **government bid**. Nothing is ever sent to a customer, contractor or officer by the AI: drafts fill the email window, and the contractor presses send. It runs on the server (`functions/api/assistant/chat.ts` and `draft.ts`, shared code in `functions/_lib/assistant.ts`) with the Anthropic API. It reads the data as the contractor, so locked details stay locked, and it is never given phone numbers, email addresses or street addresses. Each business gets 60 assistant requests a day (`assistant_usage`, run `supabase/schema-assistant.sql`). To switch it on, either add `ANTHROPIC_API_KEY` (type Secret) in Cloudflare Pages > Settings > Variables and Secrets and redeploy, **or** use any OpenAI-compatible provider, including free ones such as OpenRouter's free models: set `AI_BASE_URL` (for example `https://openrouter.ai/api/v1`), `AI_API_KEY` (type Secret) and `ASSISTANT_MODEL` (the provider's model name). When `AI_BASE_URL` and `AI_API_KEY` are set they are used instead of Anthropic. Free models are rate limited, may keep or learn from what is sent to them, and are weaker at following instructions, so use them for testing; for paying customers prefer Anthropic; optionally `ASSISTANT_MODEL` to use a different Claude model (the default is `claude-haiku-5-5`). `npm run test:assistant` checks it offline.

## Plans, leads and My Leads

- **Plans:** Free, Featured ($99 a month or $990 a year) and Premium ($49 a month or $499 a year). Premium is stored as plan = featured plus listings.premium = true, so every existing paid check keeps working. Prices live in src/config/pricing.ts (plans, unlockPrice) and functions/_lib/stripe.ts (PLAN_CENTS, UNLOCK_CENTS); npm run test:unlock checks they agree, and checkout refuses a Stripe price that charges a different amount.
- **Unlock fees:** customer request $10 (Free) / $5 (Featured), building permit $10 / $5, government bid $100 / $50. Premium has everything unlocked.
- **What each plan sees (enforced in the database, supabase/schema-revamp.sql):** Free sees a customer's first name; Featured the full name. Permits and bids show a preview until unlocked.
- **My Leads (supabase/schema-myleads.sql):** one status per unlocked lead (new, contacted, follow-up, interested, accepted, converted, lost) kept in step with the older request status, a follow-up date, a private activity timeline (status changes, notes, calls, emails) and unlock receipts. Run it after schema-revamp.sql and schema-flow.sql.
- **Projects (supabase/schema-projects.sql):** a project is created only by converting an accepted, unlocked lead (`convert_lead_to_project`, once per lead, even on a double click) or by hand. It copies the contact details on the server, keeps the lead in My Leads as Converted, and has tasks, team, document links, quotations, expenses and a timeline. Run it after schema-myleads.sql.
- **Bid Preparation (supabase/schema-bidprep.sql, functions/api/bids/ai.ts):** a workspace per government solicitation with documents (text read in the browser, PDF supported), an AI-built compliance checklist, versioned proposals, a cost worksheet and ten bid statuses. A bid cannot be Approved or Submitted without a person-approved proposal and every mandatory requirement verified; the AI (Featured and Premium) only drafts, analyses and reviews, and may mark a requirement verified only by quoting a fact from the business profile. An awarded bid converts to one project. Run it after schema-projects.sql.
- **AI brief (supabase/update-2026-12-16-ai-brief.sql, functions/api/opportunities/brief.ts, src/components/contractor/AiBrief.tsx):** in the Full Record window of a building permit or government bid, Featured and Premium businesses can get a plain-language brief: what the work is, whether it is a strong, possible or weak fit for this business, what to line up (each line says whether the notice states it or it is only typical) and the next step. It is written once and saved in `opportunity_briefs`, so opening it again is free and does not count against the daily AI limit; only a new brief or a rewrite counts. The AI never gets phone numbers or email addresses, and it only reads. Tests: `npm run test:brief`.
- **Automatic lead status, status emails and bookings (supabase/schema-bookings.sql, run after schema-bidprep.sql):** the database moves a lead forward by itself and never backward, and never out of Accepted, Converted or Lost. A call the contractor marks "Spoke with them" (the site cannot hear calls, so it asks), an email sent from the site, or a bid workspace marked Submitted moves it to Contacted or Bid submitted; a customer message or a pasted reply that asks for a quote, price or estimate moves it to Interested; an email whose subject names a proposal, quotation, estimate or agreement moves it to Quote sent. Each move is on the timeline as "Automatic: why". Every status change also queues an email to the business owner, sent by /api/notify/send (the same call and the notify-flush workflow that send new-lead alerts; owners who switched alerts off get none). `bookings` is a calendar of site visits and jobs, shown on an accepted lead and on a project (Bookings tab); a booking is private to the business, can be tied to a lead and a project, and downloads as an .ics file.
- **Listing analytics (supabase/schema-analytics.sql, run after schema-bookings.sql):** counts the visitors who see a business's listing. The public site records, privacy-light (a random per-browser id, device class and referrer host; no IP address or name; skipped for Do Not Track), when a listing card is shown in the directory or a city page (impression, once at least half is on screen), when its page is opened (view), and when Call, Email, Website or Directions is tapped. Nobody can read the table; visitors write through `track_listing_event`, which drops repeats (a refresh is not a second view), unknown listings and the business's own signed-in owners. Each business reads only its own numbers through `my_listing_analytics` (7, 30 or 90 days, compared with the period before, with a daily series, devices, sources and where it was seen). Featured impressions are counted separately. The Analytics page also shows the request funnel from `my_performance`.
- **Pages:** /contractor/leads (all three sources in one list, tick leads and save them), /contractor/my-leads (saved leads: unlock when decided, then start the project), /contractor/projects (projects and bids with a status, amount, date and notes). Saved leads live in the lead_pipeline table.
- **Stripe setup:** create four recurring prices (Featured $99 month and $990 year, Premium $49 month and $499 year) and put their ids in Cloudflare as STRIPE_PRICE_FEATURED, STRIPE_PRICE_FEATURED_YEARLY, STRIPE_PRICE_PREMIUM and STRIPE_PRICE_PREMIUM_YEARLY. In the Stripe customer portal, allow customers to switch plans.
