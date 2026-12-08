import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ListingCard } from "@/components/directory/ListingCard";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { buttonClass } from "@/components/ui/Button";
import { publicView, sortByPlan } from "@/lib/plans";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase";
import type { Listing } from "@/lib/types";

const SHOWN = 8;
/** How many free listings each day's picks are chosen from. */
const POOL = 60;

/** Paid listings first, one business per city where possible so the homepage isn't all one town. */
function pick(all: Listing[]): Listing[] {
  const ranked = sortByPlan([...new Map(all.map((l) => [l.id, l])).values()]);
  const cities = new Set<string>();
  const varied = ranked.filter((l) => {
    const city = l.city.trim().toLowerCase();
    if (cities.has(city)) return false;
    cities.add(city);
    return true;
  });
  return sortByPlan([...new Set([...varied, ...ranked])].slice(0, SHOWN));
}

/** Today's date in Texas as a day number, so the picks change at Texas midnight and are the same for every visitor that day. */
const texasDay = () => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date())) / 86_400_000;

/**
 * Asks for a few businesses only, so the homepage doesn't download the whole directory. Free spots come from a block of the
 * directory that moves each day. It is read in id order: ids are random, so a block is a mix of names rather than one letter.
 */
async function fetchHomeListings(): Promise<Listing[]> {
  const listings = () => getSupabaseBrowser().from("listings");
  const day = texasDay();
  const [paid, total] = await Promise.all([
    listings().select("*").eq("status", "published").neq("plan", "free").order("id").limit(100),
    listings().select("id", { count: "exact", head: true }).eq("status", "published").not("description", "is", null).not("phone", "is", null),
  ]);
  const from = Math.min((day * POOL) % Math.max(1, total.count ?? 0), Math.max(0, (total.count ?? 0) - POOL));
  const free = await listings().select("*").eq("status", "published").not("description", "is", null).not("phone", "is", null).order("id").range(from, from + POOL - 1);
  // Paid businesses take turns at the front when there are more of them than spots.
  const featured = (paid.data as Listing[] | null) ?? [];
  const turn = featured.length ? day % featured.length : 0;
  const rows = [...featured.slice(turn), ...featured.slice(0, turn), ...((free.data as Listing[] | null) ?? [])];
  return pick(rows.map(publicView));
}

function useHomeListings() {
  const [listings, setListings] = useState<Listing[]>([]);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    void fetchHomeListings().then((picked) => {
      if (!cancelled) setListings(picked);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return listings;
}

/** A few real businesses from the directory, and the way to the rest. Shows nothing until there is something to show. */
export function LocalContractors() {
  const listings = useHomeListings();
  if (listings.length === 0) return null;
  return (
    <section aria-labelledby="local-contractors-title" className="bg-slate-50 py-12 sm:py-16">
      <div className="mx-auto max-w-site px-4 sm:px-6">
        <SectionHeading id="local-contractors-title" title="Local HVAC Contractors" text="A few of the Texas heating and cooling businesses in our directory. Contact them directly." />
        {/* Four across, two rows. Phones show the first four so the page doesn't get very long. */}
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 max-sm:[&>li:nth-child(n+5)]:hidden">
          {listings.map((l) => <ListingCard key={l.id} listing={l} placement="home" />)}
        </ul>
        <p className="mt-8 text-center">
          <Link to="/directory" className={buttonClass("primary", "group !rounded-full !px-6")}>
            View all contractors <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </p>
      </div>
    </section>
  );
}
