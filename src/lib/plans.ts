import type { Listing, PlanId } from "@/lib/types";

/** The plan a listing is currently entitled to. A paid plan counts only until plan_until (when set). */
export function activePlan(l: Pick<Listing, "plan" | "plan_until">, now = Date.now()): PlanId {
  const plan = l.plan ?? "free";
  if (plan === "free") return "free";
  if (l.plan_until && new Date(l.plan_until).getTime() <= now) return "free";
  return plan;
}

export const isFeatured = (l: Pick<Listing, "plan" | "plan_until"> & { premium?: boolean }) => activePlan(l) !== "free";
export const isPremium = (l: Pick<Listing, "plan" | "plan_until"> & { premium?: boolean }) => activePlan(l) === "premium";

const rank: Record<PlanId, number> = { premium: 0, featured: 1, free: 2 };

/** Premium first, then paid (Featured) listings, then free ones. Stable: the incoming order is kept within each group. */
export function sortByPlan<T extends Pick<Listing, "plan" | "plan_until"> & { premium?: boolean }>(list: T[]): T[] {
  return list
    .map((item, i) => ({ item, i, r: rank[activePlan(item)] }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.item);
}

/**
 * What the public directory shows for a listing. A free (or lapsed) listing shows its name, phone number, address, licence number,
 * About us and emergency-service flag: services, service areas, opening hours, photos, website, email and the Google connection are paid
 * features and are left out.
 */
export function publicView(l: Listing): Listing {
  if (isFeatured(l)) return l;
  return { ...l, services: [], service_areas: null, website: null, email: null, google_place_id: null, google_reviews_url: null, business_hours: null, avatar_path: null, cover_image_path: null };
}

/** The "Verified by Texas HVAC Network" mark: a paid plan that is active now, on a listing whose owner an admin approved. */
export const isVerified = (l: Pick<Listing, "plan" | "plan_until" | "verified_at">) => isFeatured(l) && Boolean(l.verified_at);
