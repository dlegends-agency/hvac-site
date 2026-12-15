import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, MapPin, Search, Siren } from "lucide-react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { OpenFormButton } from "@/components/OpenFormButton";
import { LeadPopup } from "@/components/form/LeadPopup";
import { ListingCard } from "@/components/directory/ListingCard";
import { buttonClass } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { fetchListingsByIds, hasPosition, isFeaturedPoint, texasDay, useMapPoints, type MapPoint } from "@/lib/directory-map";
import { siteConfig } from "@/config/site";
import { webPageLd } from "@/lib/schema";
import { usePageMeta } from "@/lib/use-page-meta";
import type { Listing } from "@/lib/types";

const DirectoryMap = lazy(() => import("@/components/directory/DirectoryMap"));

const PAGE = 24;
const term = (s: string) => s.trim().toLowerCase();

/** Paid businesses first. Within each group: A to Z for a search, and a mix that changes each Texas day when nothing is searched. */
function order(points: MapPoint[], searching: boolean): MapPoint[] {
  let list = [...points].sort((a, b) => (searching ? a.business_name.localeCompare(b.business_name) : a.id.localeCompare(b.id)));
  if (!searching && list.length > 0) {
    const turn = (texasDay() * PAGE) % list.length;
    list = [...list.slice(turn), ...list.slice(0, turn)];
  }
  return [...list.filter(isFeaturedPoint), ...list.filter((p) => !isFeaturedPoint(p))];
}

/** The homeowner side of the site: the map of Texas HVAC contractors, the directory search and the "Let Us Connect You" request form. */
export default function FindContractorPage() {
  usePageMeta({
    title: siteConfig.findSeo.title,
    description: siteConfig.findSeo.description,
    path: "/find-a-contractor",
    jsonLd: webPageLd(siteConfig.findSeo.title, siteConfig.findSeo.description, "/find-a-contractor"),
  });
  const navigate = useNavigate();
  const { points, loading, error } = useMapPoints();
  const [keyword, setKeyword] = useState("");
  const [place, setPlace] = useState("");
  const [emergency, setEmergency] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser only
    setMounted(true);
  }, []);

  const searching = Boolean(term(keyword) || term(place) || emergency);
  const matches = useMemo(() => {
    const k = term(keyword);
    const w = term(place);
    return points.filter(
      (p) =>
        (!emergency || p.emergency_service) &&
        (!k || [p.business_name, p.city, p.state, p.address].join(" ").toLowerCase().includes(k)) &&
        (!w || `${p.city} ${p.state} ${p.city}, ${p.state}`.toLowerCase().includes(w)),
    );
  }, [points, keyword, place, emergency]);
  const ordered = useMemo(() => order(matches, searching), [matches, searching]);
  const pinned = useMemo(() => matches.filter(hasPosition), [matches]);

  // Start from the first page again whenever the search changes.
  const [seen, setSeen] = useState({ keyword, place, emergency });
  if (seen.keyword !== keyword || seen.place !== place || seen.emergency !== emergency) {
    setSeen({ keyword, place, emergency });
    setShown(PAGE);
  }

  const visibleIds = useMemo(() => ordered.slice(0, shown).map((p) => p.id), [ordered, shown]);
  const [cards, setCards] = useState<Listing[]>([]);
  useEffect(() => {
    let cancelled = false;
    if (visibleIds.length === 0) return;
    void fetchListingsByIds(visibleIds).then((rows) => !cancelled && setCards(rows));
    return () => {
      cancelled = true;
    };
  }, [visibleIds]);
  const cardList = visibleIds.length === 0 ? [] : cards;

  return (
    <>
      <Header />
      <LeadPopup source="home-map" />
      <main>
        <section aria-labelledby="map-hero-title" className="relative bg-slate-100">
          <div className="bg-white p-5 shadow-xl shadow-slate-900/10 max-lg:border-b max-lg:border-slate-200 lg:absolute lg:top-6 lg:left-6 lg:z-10 lg:max-w-md lg:rounded-3xl lg:p-8">
            <p className="text-xs font-bold tracking-[0.18em] text-primary uppercase">Texas HVAC Network</p>
            <h1 id="map-hero-title" className="mt-2 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">Let Us Connect You With a Local HVAC Contractor</h1>
            <p className="mt-3 text-slate-600">Tell us what&apos;s going on and where you are. We&apos;ll help you find a suitable local contractor. Or browse the map below and contact a business directly.</p>
            <OpenFormButton className="group mt-5 !rounded-full px-7 py-3.5 shadow-lg shadow-blue-600/25">
              Connect Me <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </OpenFormButton>
            <p className="mt-3 text-sm text-slate-500">Takes only a few minutes.</p>
          </div>

          {/* The map only exists in the browser, so the prerendered page and the first browser render match. */}
          {mounted ? (
            <Suspense fallback={<div className="h-[420px] animate-pulse bg-slate-200 sm:h-[560px] lg:h-[680px]" />}>
              <DirectoryMap points={pinned} focus={searching} onOpen={(slug) => navigate(`/directory/${slug}`)} className="h-[420px] sm:h-[560px] lg:h-[680px]" />
            </Suspense>
          ) : (
            <div className="h-[420px] bg-slate-200 sm:h-[560px] lg:h-[680px]" />
          )}

          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              document.getElementById("map-results")?.scrollIntoView({ behavior: "smooth" });
            }}
            className="grid gap-2 bg-white p-4 shadow-xl shadow-slate-900/10 sm:grid-cols-2 lg:absolute lg:inset-x-6 lg:bottom-8 lg:z-10 lg:mx-auto lg:max-w-4xl lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:rounded-full lg:p-2 lg:pl-3"
          >
            <label className="sr-only" htmlFor="map-q">What are you looking for?</label>
            <input id="map-q" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="Business name or address" className={`${inputClass} lg:!rounded-full lg:!border-transparent`} />
            <label className="sr-only" htmlFor="map-place">City or state</label>
            <input id="map-place" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City or state" className={`${inputClass} lg:!rounded-full lg:!border-transparent`} />
            <label className="sr-only" htmlFor="map-cat">Category</label>
            <select id="map-cat" value={emergency ? "emergency" : ""} onChange={(e) => setEmergency(e.target.value === "emergency")} className={`${inputClass} lg:!rounded-full lg:!border-transparent`}>
              <option value="">All contractors</option>
              <option value="emergency">Offers emergency service</option>
            </select>
            <button type="submit" className={buttonClass("primary", "!rounded-full sm:col-span-2 lg:col-span-1 lg:px-8")}><Search className="size-4" aria-hidden /> Search</button>
          </form>
        </section>

        <section id="map-results" aria-labelledby="map-results-title" className="scroll-mt-24 bg-surface py-10 sm:py-14">
          <div className="mx-auto max-w-site px-4 sm:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="map-results-title" className="text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">{searching ? "Search results" : "HVAC contractors in Texas"}</h2>
                <p role="status" aria-live="polite" className="mt-1 text-sm text-slate-600">
                  {loading ? "Loading…" : error ? "" : `${matches.length.toLocaleString()} ${matches.length === 1 ? "business" : "businesses"}${pinned.length < matches.length ? ` · ${pinned.length.toLocaleString()} on the map (pins show the ZIP code area)` : " · pins show the ZIP code area"}`}
                  {!loading && !error && ordered.some(isFeaturedPoint) && <span className="ml-2 text-slate-500">Featured businesses pay for placement.</span>}
                </p>
              </div>
              {searching && (
                <button type="button" onClick={() => { setKeyword(""); setPlace(""); setEmergency(false); }} className="text-sm font-semibold text-primary hover:underline">Clear search</button>
              )}
            </div>

            <div className="mt-6">
              {error ? (
                <p className="rounded-2xl border border-orange-200 bg-orange-50 p-6 text-sm text-orange-900">The contractor list couldn&apos;t be loaded right now. Please try again later.</p>
              ) : !loading && ordered.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                  <p className="text-lg font-semibold text-navy">{points.length === 0 ? "No businesses are listed yet." : "No businesses match your search."}</p>
                  <p className="mt-2 text-slate-600">Need help now? Tell us about your problem and we&apos;ll help you look for local options.</p>
                  <div className="mt-5 flex justify-center"><OpenFormButton>Connect Me</OpenFormButton></div>
                </div>
              ) : (
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {cardList.map((l) => <ListingCard key={l.id} listing={l} placement="home" />)}
                </ul>
              )}
            </div>

            {ordered.length > shown && (
              <div className="mt-8 text-center">
                <button type="button" onClick={() => setShown((n) => n + PAGE)} className={buttonClass("secondary", "!rounded-full px-8")}>Show more contractors</button>
              </div>
            )}

            <aside className="mt-12 grid gap-4 rounded-3xl bg-navy p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
              <div>
                <p className="flex items-center gap-2 text-xl font-bold text-white"><Siren className="size-5" aria-hidden /> Not sure who to call?</p>
                <p className="mt-1 text-blue-100">Send one request and we&apos;ll help you find a suitable local contractor.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <OpenFormButton variant="accent">Connect Me</OpenFormButton>
                <Link to="/directory/add" className={buttonClass("secondary", "!border-white/30 !bg-transparent !text-white hover:!bg-white/10")}><MapPin className="size-4" aria-hidden /> List your business</Link>
              </div>
            </aside>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
