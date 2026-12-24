// Shared by the contractor dashboard and the sender (/api/reviews/send): the default messages, how placeholders are filled,
// the Google "write a review" link and reading a customer list from a CSV file.
import { parseCsv } from "./csv";

export const DEFAULT_REVIEW = {
  email_subject: "How did we do, {{first_name}}?",
  email_body: "Hi {{first_name}},\n\nThank you for choosing {{business}}. Would you take a minute to say how it went? Your honest review on Google helps other people choose.\n\n{{review_link}}\n\nThank you,\n{{business}}",
  sms_body: "Hi {{first_name}}, thanks for choosing {{business}}. How did we do? Leave a Google review: {{review_link}}",
};

export const PLACEHOLDERS = ["{{first_name}}", "{{business}}", "{{review_link}}"];

export function fillTemplate(text: string, v: { name: string; business: string; link: string }): string {
  const first = v.name.trim().split(/\s+/)[0];
  return text
    .replaceAll("{{first_name}}", !first || first === "Customer" ? "there" : first)
    .replaceAll("{{business}}", v.business)
    .replaceAll("{{review_link}}", v.link);
}

/** Where a customer writes a Google review for this business, or null when it has no Google listing connected. */
export function reviewLink(l: { google_place_id?: string | null; google_reviews_url?: string | null }): string | null {
  if (l.google_place_id) return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(l.google_place_id)}`;
  return l.google_reviews_url && isGoogleReviewUrl(l.google_reviews_url) ? l.google_reviews_url : null;
}

// Only Google's own review/maps hosts: /r/<token> redirects here, so anything else would be an open redirect on our domain.
const GOOGLE_REVIEW_HOSTS = new Set(["search.google.com", "www.google.com", "google.com", "maps.google.com", "g.page", "maps.app.goo.gl", "g.co"]);
function isGoogleReviewUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && GOOGLE_REVIEW_HOSTS.has(u.hostname.toLowerCase()) && !u.username && !u.password;
  } catch {
    return false;
  }
}

export interface ImportRow {
  name: string;
  email: string;
  phone: string;
}

/** Rows of a CSV with a header line naming a name, email and phone column (any order, any capitals). */
export function readCustomerCsv(text: string): ImportRow[] {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""));
  if (!head) return [];
  const names = head.map((h) => h.trim().toLowerCase());
  const column = (re: RegExp) => names.findIndex((h) => re.test(h));
  const email = column(/e-?mail/);
  const phone = column(/phone|mobile|cell/);
  const full = column(/^(customer |client |full )?name$/);
  const first = column(/first/);
  const last = column(/last|surname/);
  if (email < 0 && phone < 0) return [];
  const at = (r: string[], i: number) => (i < 0 ? "" : (r[i] ?? "").trim());
  return rows
    .map((r) => ({ name: at(r, full) || `${at(r, first)} ${at(r, last)}`.trim(), email: at(r, email), phone: at(r, phone) }))
    .filter((r) => r.email || r.phone);
}
