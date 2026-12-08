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

/** Asks for a few businesses only, so the homepage doesn't download the whole directory. */
function useHomeListings() {
  const [listings, setListings] = useState<Listing[]>([]);
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    const published = () => getSupabaseBrowser().from("listings").select("*").eq("status", "published");
    void Promise.all([
      published().neq("plan", "free").limit(24),
      published().not("description", "is", null).not("phone", "is", null).order("business_name").limit(60),
    ]).then((results) => {
      const rows = results.flatMap((r) => (r.data as Listing[] | null) ?? []);
      if (!cancelled) setListings(pick(rows.map(publicView)));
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
