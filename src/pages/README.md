# pages

## Overview
Route-level page components wired in `src/App.tsx`. Each is a default export.

## Interface
- Public: `AboutPage` (`/about`, the former homepage), `HomePage` (`/`, the contractor homepage: the AI-powered bidding platform, its lead sources, the seven-step workflow, the AI tools and the plans), `FindContractorPage` (`/find-a-contractor`, the homeowner map page; `/home-map` redirects to it), `ServicesIndexPage`, `ServicePage`, `LocationPage`, `ContactPage`, `PricingPage`, `BlogIndexPage`, `BlogPostPage`, `PrivacyPage` (plus named `LEGAL_UPDATED`), `TermsPage`, `NotFoundPage`.
- Directory: `DirectoryPage`, `ListingPage`, `AddBusinessPage`.
- `FindContractorPage` (`/find-a-contractor`) details: Hero text and a popup request form (`LeadPopup`), a Leaflet/OpenStreetMap map with a pin per business (ZIP-code centre, from the `directory_map()` SQL function), a search bar, and the business cards below.
- `AdminLoginPage`.

## Invariants
- None

## Side Effects
- `ContactPage` inserts into Supabase `contact_messages`; `AddBusinessPage` inserts into `listings`.

## Verification
- Run: `npm run lint` and `npm run build` (runs `tsc --noEmit`, then vite client/SSR builds and `scripts/prerender.mjs`). package.json has no `test` script.
