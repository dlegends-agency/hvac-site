export const LEAD_STATUSES = ["new", "contacted", "closed", "spam"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface Lead {
  id: string;
  created_at: string;
  status: LeadStatus;
  notes: string | null;
  source: string | null;
  issue: string;
  urgency: string;
  country: string;
  state: string;
  city: string;
  postal_code: string;
  street: string;
  unit: string | null;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  contact_method: string;
  description: string | null;
  property_type: string;
  property_status: string;
  preferred_contact_time: string | null;
  referral_acknowledgment: boolean;
  marketing_consent: boolean;
  /** The consent wording the homeowner agreed to, and when (null on leads from before 2026-12-22). */
  consent_text?: string | null;
  consent_version?: string | null;
  consent_at?: string | null;
  /** The optional automated calls/texts box (from 2026-12-24): only auto-call or auto-text this homeowner when true. */
  autocontact_consent?: boolean | null;
  autocontact_consent_text?: string | null;
  autocontact_consent_at?: string | null;
  assigned_listing_id?: string | null;
  assigned_at?: string | null;
  contractor_status?: ContractorLeadStatus;
}

export const CONTRACTOR_LEAD_STATUSES = ["new", "contacted", "won", "lost"] as const;
export type ContractorLeadStatus = (typeof CONTRACTOR_LEAD_STATUSES)[number];

/**
 * A lead as a contractor sees it (returned by the my_leads() database function). Until the contractor pays to unlock it,
 * only the customer's name and the problem are filled in; every other field is null.
 */
export interface ContractorLead {
  id: string;
  created_at: string;
  /** When this lead was sent to the contractor. */
  assigned_at: string;
  /** "auto" = routed by the system, "manual" = added by an admin. */
  source: "auto" | "manual";
  /** How many contractors received this same request (including this one). */
  recipient_count: number;
  /** True once the contractor has paid to see the full details. */
  unlocked: boolean;
  contacted_at: string | null;
  issue: string;
  /** Null until the lead is unlocked (or on Premium), on every plan. */
  first_name: string | null;
  /** Null until the lead is unlocked (or on Premium), on every plan. */
  last_name: string | null;
  urgency: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  street: string | null;
  unit: string | null;
  phone: string | null;
  email: string | null;
  contact_method: string | null;
  description: string | null;
  property_type: string | null;
  property_status: string | null;
  preferred_contact_time: string | null;
  contractor_status: ContractorLeadStatus;
  contractor_notes: string | null;
}

export interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  meta_description: string | null;
  content: string;
  cover_image: string | null;
  status: "draft" | "published";
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PageView {
  created_at: string;
  path: string;
  referrer_host: string | null;
  utm_source: string | null;
  device: "mobile" | "tablet" | "desktop" | null;
  session_id: string | null;
}

export const LISTING_STATUSES = ["pending", "published", "hidden"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export interface Listing {
  id: string;
  created_at: string;
  updated_at: string;
  slug: string;
  status: ListingStatus;
  business_name: string;
  description: string | null;
  services: string[];
  emergency_service: boolean;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string;
  state: string;
  postal_code: string | null;
  service_areas: string | null;
  source?: "submitted" | "seed" | "agent" | "manual" | "vendor";
  /** True for listings created from public government vendor records until an owner's claim is approved. */
  unclaimed?: boolean;
  source_url?: string | null;
  attribution?: string | null;
  /** The database stores "free" or "featured". Premium is "featured" with `premium` true (see activePlan). */
  plan?: "free" | "featured";
  premium?: boolean;
  plan_until?: string | null;
  google_reviews_url?: string | null;
  google_place_id?: string | null;
  /** How far the business travels for customers, in miles (used to match nearby requests). */
  service_radius_miles?: number;
  /** Licence number typed by the business. Shown with a badge; "verified" only after an admin checked it (license_verified_at). */
  license_number?: string | null;
  license_verified_at?: string | null;
  /** Set when an admin approved the owner's claim. "Verified by Texas HVAC Network" also needs a paid plan. */
  verified_at?: string | null;
  business_hours?: BusinessHours | null;
  /** Paths in the public "listing-images" bucket ("<listing id>/<file>"). Paid plan only. */
  avatar_path?: string | null;
  cover_image_path?: string | null;
}

export type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
/** Opening hours by day, "HH:MM" in 24-hour time. A missing or null day means closed. */
export type BusinessHours = Partial<Record<DayKey, { open: string; close: string } | null>>;

export type PlanId = "free" | "featured" | "premium";

export interface ListingClaim {
  id: string;
  created_at: string;
  user_id: string;
  user_email: string | null;
  listing_id: string;
  contact_name: string;
  contact_phone: string | null;
  note: string | null;
  status: "pending" | "approved" | "rejected";
}

export interface ListingBilling {
  listing_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: string | null;
  status: string | null;
  current_period_end: string | null;
  billing_interval?: "month" | "year" | null;
}

/** Admin-only details stored in a separate table. */
export interface ListingPrivate {
  listing_id: string;
  submitter_name: string | null;
  submitter_email: string | null;
  admin_notes: string | null;
}

export interface DiscoveryJob {
  id: string;
  created_at: string;
  label: string;
  query: string;
  location: string;
  max_results: number;
  frequency: "daily" | "weekly" | "manual";
  enabled: boolean;
  run_requested: boolean;
  last_run_at: string | null;
  last_status: string | null;
  last_found: number | null;
}

export interface ListingCandidate {
  id: string;
  fetched_at: string;
  job_id: string | null;
  external_id: string;
  origin: "web" | "osm";
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  source_url: string | null;
  services: string[];
  emergency: boolean;
  verified: boolean;
  confidence: number;
  notes: string | null;
}

export interface DiscoveryRun {
  id: string;
  job_id: string | null;
  started_at: string;
  finished_at: string | null;
  status: string | null;
  found: number;
  log: string[];
}

/** A business found in an official government vendor file (Texas CMBL, SBA / SAM.gov). Admins only. */
export interface GovVendor {
  id: string;
  source: "cmbl" | "sba" | "sam";
  source_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  county: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  naics: string[];
  nigp_items: string[];
  classifications: string[];
  hvac_score: number;
  status: "new" | "matched" | "imported" | "merged" | "rejected";
  listing_id: string | null;
  first_seen_at: string;
  last_seen_at: string;
  last_changed_at: string;
  source_updated_on: string | null;
  active: boolean;
  verified_at: string | null;
}

export interface VendorMatch {
  id: string;
  created_at: string;
  score: number;
  reasons: string[];
  gov_vendors: { name: string; city: string | null } | null;
  gov_bids: { title: string; city: string | null } | null;
  public_permits: { summary: string; city: string } | null;
}

/** One vendor-to-opportunity match, with enough of the bid or permit to monitor it in the admin. */
export interface VendorMatchDetail {
  id: string;
  vendor_id: string;
  score: number;
  reasons: string[];
  gov_bids: { title: string; agency: string | null; city: string | null; state: string | null; response_due: string | null } | null;
  public_permits: { summary: string; city: string; address: string | null; issued_on: string | null; contractor_name: string | null } | null;
}

export interface VendorSyncRun {
  id: string;
  started_at: string;
  finished_at: string | null;
  source: string;
  status: string | null;
  fetched: number;
  inserted: number;
  updated: number;
  matched: number;
  imported: number;
  duplicates: number;
  log: string[];
}
