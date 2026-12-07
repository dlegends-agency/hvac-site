// Google Places API (New) helpers. Only the place ID is stored; ratings are fetched live when a listing page is viewed,
// because Google's terms do not allow storing or caching ratings.
import type { Env } from "./stripe";

export interface Candidate {
  id: string;
  name: string;
  address: string;
}

export interface Rating {
  rating: number;
  count: number;
  url: string | null;
}

export const isPlaceId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(v);

/** Candidate businesses from a Text Search response. Entries without an id or name are dropped. */
export function parseCandidates(data: unknown): Candidate[] {
  const places = (data as { places?: { id?: unknown; displayName?: { text?: unknown }; formattedAddress?: unknown }[] } | null)?.places ?? [];
  return places
    .filter((p) => isPlaceId(p.id) && typeof p.displayName?.text === "string")
    .map((p) => ({ id: p.id as string, name: p.displayName?.text as string, address: typeof p.formattedAddress === "string" ? p.formattedAddress : "" }))
    .slice(0, 5);
}

/** A usable rating from a Place Details response, or null (no rating, out of range, not a number). */
export function parseRating(data: unknown): Rating | null {
  const d = data as { rating?: unknown; userRatingCount?: unknown; googleMapsUri?: unknown } | null;
  if (typeof d?.rating !== "number" || !(d.rating >= 1 && d.rating <= 5)) return null;
  const count = typeof d.userRatingCount === "number" && d.userRatingCount >= 0 ? Math.floor(d.userRatingCount) : 0;
  const url = typeof d.googleMapsUri === "string" && /^https:\/\/([a-z0-9-]+\.)*google\.com\//i.test(d.googleMapsUri) ? d.googleMapsUri : null;
  return { rating: Math.round(d.rating * 10) / 10, count, url };
}

export interface Review {
  author: string;
  authorUrl: string | null;
  authorPhoto: string | null;
  rating: number;
  text: string;
  /** As Google writes it, for example "2 weeks ago". */
  when: string;
  url: string | null;
}

const googleUrl = (v: unknown): string | null => (typeof v === "string" && /^https:\/\/([a-z0-9-]+\.)*(google\.com|googleusercontent\.com)\//i.test(v) ? v : null);

/** Up to five reviews from a Place Details response, in Google's own order. Google gives no more than five. */
export function parseReviews(data: unknown): Review[] {
  type Raw = { rating?: unknown; text?: { text?: unknown }; originalText?: { text?: unknown }; relativePublishTimeDescription?: unknown; googleMapsUri?: unknown; authorAttribution?: { displayName?: unknown; uri?: unknown; photoUri?: unknown } };
  const list = (data as { reviews?: Raw[] } | null)?.reviews;
  if (!Array.isArray(list)) return [];
  return list.slice(0, 5).flatMap((r) => {
    const author = r.authorAttribution?.displayName;
    if (typeof author !== "string" || !author || typeof r.rating !== "number" || !(r.rating >= 1 && r.rating <= 5)) return [];
    const text = r.text?.text ?? r.originalText?.text;
    return [{
      author: author.slice(0, 100), authorUrl: googleUrl(r.authorAttribution?.uri), authorPhoto: googleUrl(r.authorAttribution?.photoUri),
      rating: Math.round(r.rating), text: typeof text === "string" ? text.slice(0, 5000) : "",
      when: typeof r.relativePublishTimeDescription === "string" ? r.relativePublishTimeDescription.slice(0, 60) : "", url: googleUrl(r.googleMapsUri),
    }];
  });
}

/** Same rule as the site: a paid plan counts only until plan_until. */
export function isPaidNow(listing: { plan?: string | null; plan_until?: string | null }, now = Date.now()): boolean {
  if (!listing.plan || listing.plan === "free") return false;
  return !listing.plan_until || new Date(listing.plan_until).getTime() > now;
}

const BASE = "https://places.googleapis.com/v1";

export async function searchPlaces(env: Env, query: string): Promise<Candidate[]> {
  const res = await fetch(`${BASE}/places:searchText`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY ?? "", "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress" },
    body: JSON.stringify({ textQuery: query, maxResultCount: 5, regionCode: "US" }),
  });
  if (!res.ok) throw new Error(`Places search ${res.status}`);
  return parseCandidates(await res.json());
}

export interface LiveHours {
  /** One line per day as Google writes it, for example "Monday: 8:00 AM – 5:00 PM". */
  lines: string[];
  openNow: boolean | null;
}

/** Opening hours from a Place Details response, or null when Google has none. */
export function parseHours(data: unknown): LiveHours | null {
  const h = (data as { regularOpeningHours?: { weekdayDescriptions?: unknown; openNow?: unknown } } | null)?.regularOpeningHours;
  if (!Array.isArray(h?.weekdayDescriptions)) return null;
  const lines = h.weekdayDescriptions.filter((l): l is string => typeof l === "string" && l.length > 0 && l.length <= 100).slice(0, 7);
  if (lines.length === 0) return null;
  return { lines, openNow: typeof h.openNow === "boolean" ? h.openNow : null };
}

export interface LivePhoto {
  /** Google's name for the photo: "places/<place id>/photos/<reference>". */
  name: string;
  /** Who took it, as Google asks us to show. */
  attribution: string | null;
}

const PHOTO_NAME = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
export const isPhotoName = (v: unknown): v is string => typeof v === "string" && v.length <= 400 && PHOTO_NAME.test(v);

/** The first photo of the place (Google lists the business's own photos first), or null. */
export function parsePhoto(data: unknown): LivePhoto | null {
  const first = (data as { photos?: { name?: unknown; authorAttributions?: { displayName?: unknown }[] }[] } | null)?.photos?.[0];
  if (!first || !isPhotoName(first.name)) return null;
  const who = first.authorAttributions?.[0]?.displayName;
  return { name: first.name, attribution: typeof who === "string" && who.length > 0 && who.length <= 100 ? who : null };
}

/** The short-lived image address for one photo (about 400 pixels wide). Nothing is stored. */
export async function photoUri(env: Env, name: string): Promise<string | null> {
  if (!isPhotoName(name)) return null;
  const res = await fetch(`${BASE}/${name}/media?maxWidthPx=400&skipHttpRedirect=true`, { headers: { "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY ?? "" } });
  if (!res.ok) throw new Error(`Places photo ${res.status}`);
  const uri = ((await res.json()) as { photoUri?: unknown } | null)?.photoUri;
  return typeof uri === "string" && /^https:\/\/([a-z0-9-]+\.)*(googleusercontent\.com|ggpht\.com|google\.com)\//i.test(uri) ? uri : null;
}

/**
 * Rating, opening hours and the first photo's name in one Place Details request (one billed call). Nothing is stored.
 * Reviews are asked for only where they are shown, because Google charges more for a request that includes them.
 */
export async function placeLive(env: Env, placeId: string, withReviews = false): Promise<{ rating: Rating | null; hours: LiveHours | null; photo: LivePhoto | null; reviews?: Review[] }> {
  const res = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY ?? "", "X-Goog-FieldMask": `rating,userRatingCount,googleMapsUri,regularOpeningHours,photos${withReviews ? ",reviews" : ""}` },
  });
  if (!res.ok) throw new Error(`Places details ${res.status}`);
  const data = await res.json();
  return { rating: parseRating(data), hours: parseHours(data), photo: parsePhoto(data), ...(withReviews ? { reviews: parseReviews(data) } : {}) };
}
