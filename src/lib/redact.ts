// What a business sees of a permit, bid or customer request it has NOT unlocked. The database (my_permits, my_bids, my_leads, see
// supabase/update-2026-12-11-redact-previews.sql) is what keeps these details from leaving the server. The same rules are applied here
// so the pages look the same whether or not that SQL file has been run yet, and so server code (the assistant, emails) never passes a
// locked detail on even if it receives one.
import type { GovBid } from "./bids";
import type { PublicPermit } from "./permits";
import type { ContractorLead } from "./types";

/** "Under $15k", "$15k–$50k", "$50k–$150k", "$150k–$500k", "$500k+", or null when no value is known. Same buckets as value_range_text() in SQL. */
export function valueRangeText(value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < 15000) return "Under $15k";
  if (n < 50000) return "$15k–$50k";
  if (n < 150000) return "$50k–$150k";
  if (n < 500000) return "$150k–$500k";
  return "$500k+";
}

/** A broad agency bucket. Same rule as agency_category_text() in SQL. */
export function agencyCategory(department: string | null | undefined, agency: string | null | undefined): string {
  const both = [department, agency].filter(Boolean).join(" ");
  if (/(defense|defence|army|navy|air force|marine corps|space force|national guard|\bdla\b)/i.test(both)) return "Federal – Defense";
  if (department || agency) return "Federal – Civilian";
  return "Government";
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dueDay = (iso: string | null) => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : null;
};

/** The generic one-line description of a locked permit: never the address, permit number or exact value. */
export function lockedPermitSummary(p: Pick<PublicPermit, "property_class" | "permit_type" | "city" | "zip"> & { value_range?: string | null }): string {
  const who = p.property_class === "residential" || p.property_class === "commercial" ? `${cap(p.property_class)} ` : "";
  const type = p.permit_type?.trim() ? ` (${p.permit_type.trim().slice(0, 60)})` : "";
  const where = p.city ? ` in ${p.city}${p.zip ? ` ${p.zip}` : ""}` : "";
  const value = p.value_range ? `, value ${p.value_range}` : "";
  return `${who}HVAC permit${type}${where}${value}. Unlock to see the address, permit number and contacts.`;
}

/** The generic one-line description of a locked bid: never the title, notice id, agency or office. */
export function lockedBidSummary(b: Pick<GovBid, "notice_type" | "set_aside" | "state" | "response_due"> & { agency_category?: string | null }): string {
  const aside = b.set_aside?.trim() ? ` (${b.set_aside.trim().slice(0, 80)})` : "";
  const place = b.state ? `, place of performance ${b.state}` : "";
  const due = dueDay(b.response_due);
  return `${b.notice_type?.trim() || "Notice"} for HVAC work${aside}, ${(b.agency_category ?? "Government").toLowerCase()} agency${place}${due ? `, responses due ${due}` : ""}. Unlock to see the title, notice number, agency and contacts.`;
}

/** A locked permit with every identifying detail removed. Unlocked permits (and admin rows, where `unlocked` is not set) come back unchanged. */
export function redactPermit<T extends PublicPermit>(p: T): T {
  if (p.unlocked !== false) return p;
  const value_range = p.value_range ?? valueRangeText(p.value_usd);
  const alreadyRedacted = p.value_usd === null && p.source_id === null;
  return {
    ...p,
    source_id: null, value_usd: null, value_range, description: null, address: null, contractor_name: null, source_url: null,
    people: (p.people ?? []).map((x) => ({ role: x.role }) as T["people"][number]),
    summary: alreadyRedacted && p.summary ? p.summary : lockedPermitSummary({ ...p, value_range }),
  };
}

/** A locked bid with every identifying detail removed. Unlocked bids (and admin rows) come back unchanged. */
export function redactBid<T extends GovBid>(b: T): T {
  if (b.unlocked !== false) return b;
  const agency_category = b.agency_category ?? agencyCategory(b.department, b.agency);
  const alreadyRedacted = b.title === null && b.notice_id === null;
  return {
    ...b,
    notice_id: null, title: null, solicitation_number: null, agency: null, department: null, office: null, address: null, description: null,
    sam_url: null, info_url: null, agency_category,
    contacts: (b.contacts ?? []).map((c) => ({ title: (c as { title?: string | null }).title ?? null, name: null }) as T["contacts"][number]),
    summary: alreadyRedacted && b.summary ? b.summary : lockedBidSummary({ ...b, agency_category }),
  };
}

/** A locked customer request: no part of the name, and none of the contact details or the customer's own words. */
export function redactLead<T extends ContractorLead>(l: T): T {
  if (l.unlocked) return l;
  return { ...l, first_name: null, last_name: null, street: null, unit: null, phone: null, email: null, description: null };
}

/** The customer's name when the business may see it, otherwise null (show a lock). */
export const leadName = (l: Pick<ContractorLead, "first_name" | "last_name" | "unlocked">): string | null =>
  l.unlocked ? [l.first_name, l.last_name].filter(Boolean).join(" ") || null : null;

/** What the cards show for a permit's value: the exact amount when unlocked, otherwise the range. */
export function permitValueLabel(p: Pick<PublicPermit, "value_usd" | "unlocked"> & { value_range?: string | null }): string | null {
  if (p.unlocked !== false && p.value_usd !== null && Number.isFinite(Number(p.value_usd))) return `$${Math.round(Number(p.value_usd)).toLocaleString("en-US")}`;
  return p.value_range ?? (p.unlocked === false ? valueRangeText(p.value_usd) : null);
}

export const LOCKED_TEXT = "Unlock to see";
