import { useEffect, useState } from "react";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase";
import { activePlan, publicView } from "@/lib/plans";
import type { Listing } from "@/lib/types";

/** What the page needs about one business. Coordinates are the centre of its ZIP code (so a pin is approximate) and are empty when the ZIP is unknown. */
export interface MapPoint {
  id: string;
  slug: string;
  business_name: string;
  city: string;
  state: string;
  address: string | null;
  phone: string | null;
  plan: "free" | "featured";
  plan_until: string | null;
  emergency_service: boolean;
  lat: number | null;
  lng: number | null;
}

export type PinnedPoint = MapPoint & { lat: number; lng: number };
export const hasPosition = (p: MapPoint): p is PinnedPoint => p.lat !== null && p.lng !== null;

export const isFeaturedPoint = (p: Pick<MapPoint, "plan" | "plan_until">) => activePlan(p) !== "free";

const PAGE = 1000; // the API returns at most this many rows at a time
const MAX_PAGES = 30;

/** Every published business, with its ZIP-code position when known. Loaded in pages, once per visit. */
export function useMapPoints() {
  const [state, setState] = useState<{ points: MapPoint[]; loading: boolean; error: boolean }>({ points: [], loading: isSupabaseConfigured, error: false });
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    (async () => {
      const all: MapPoint[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const { data, error } = await getSupabaseBrowser().rpc("directory_map").range(page * PAGE, page * PAGE + PAGE - 1);
        if (error) throw error;
        const rows = (data as MapPoint[] | null) ?? [];
        all.push(...rows);
        if (rows.length < PAGE) break;
      }
      return all;
    })().then(
      (points) => !cancelled && setState({ points, loading: false, error: false }),
      () => !cancelled && setState({ points: [], loading: false, error: true }),
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

/** The days since 1970 in Texas, so "today's" picks change at Texas midnight and match for every visitor. */
export const texasDay = () => Date.parse(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date())) / 86_400_000;

/**
 * Full public listings (for the cards) for the given ids, kept between calls so "show more" only asks for what it hasn't seen.
 * Rows come back in the order of the ids; a business that has disappeared is skipped.
 */
const cache = new Map<string, Listing>();
export async function fetchListingsByIds(ids: string[]): Promise<Listing[]> {
  const missing = ids.filter((id) => !cache.has(id));
  for (let i = 0; i < missing.length; i += 40) {
    const { data } = await getSupabaseBrowser().from("public_listings").select("*").eq("status", "published").in("id", missing.slice(i, i + 40));
    for (const row of (data as Listing[] | null) ?? []) cache.set(row.id, publicView(row));
  }
  return ids.map((id) => cache.get(id)).filter((l): l is Listing => Boolean(l));
}
