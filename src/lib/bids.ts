/** An open federal contract notice from SAM.gov for HVAC work in Texas (see scripts/bids). */
export interface GovBid {
  id: string;
  imported_at: string;
  /** SAM.gov's notice id. Null for a business owner until the bid is unlocked. */
  notice_id: string | null;
  /** Null for a business owner until the bid is unlocked. */
  title: string | null;
  solicitation_number: string | null;
  agency: string | null;
  department: string | null;
  office: string | null;
  /** A broad bucket ("Federal – Defense", "Federal – Civilian", "State/Local") sent while the agency is locked. Missing before update-2026-12-11-redact-previews.sql. */
  agency_category?: string | null;
  notice_type: string;
  posted_at: string | null;
  response_due: string | null;
  set_aside: string | null;
  set_aside_code: string | null;
  naics: string | null;
  psc: string | null;
  relevance: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  address: string | null;
  contacts: BidContact[];
  description: string | null;
  sam_url: string | null;
  info_url: string | null;
  summary: string;
  /** Set for a business owner: false while the contact phone and email and the SAM.gov link are hidden (pay to unlock). */
  unlocked?: boolean;
}

export interface BidContact {
  name: string | null;
  email?: string | null;
  phone?: string | null;
  title: string | null;
}

const DAY = 86_400_000;

/** Whole days from now until the deadline (negative when it has passed), or null when there is none. */
export function daysLeft(due: string | null, now = Date.now()): number | null {
  if (!due) return null;
  const t = Date.parse(due);
  return Number.isFinite(t) ? Math.ceil((t - now) / DAY) : null;
}

export const dueText = (days: number | null) =>
  days === null ? "no deadline listed" : days < 0 ? "closed" : days === 0 ? "due today" : days === 1 ? "due tomorrow" : `due in ${days} days`;

/** A short card heading: the notice title without the codes some agencies put in front, in normal capitals. */
export function bidTitle(b: Pick<GovBid, "title"> & Partial<Pick<GovBid, "notice_type" | "agency_category">>): string {
  // A locked bid has no title (see src/lib/redact.ts): a generic heading from the kept fields instead.
  if (!b.title) return `${b.notice_type?.trim() || "Government"} for HVAC work${b.agency_category ? ` · ${b.agency_category}` : ""}`;
  let t = b.title.replace(/\s+/g, " ").replace(/^(?:[A-Z0-9]{2,6}\s*(?:--|\|)\s*)+/, "").trim();
  if (t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (m, a, c) => a + c.toUpperCase());
  return t.length > 90 ? `${t.slice(0, 90).replace(/\s+\S*$/, "")}…` : t;
}
