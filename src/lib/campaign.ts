// Builds the CSV an outreach tool imports. Pure, so it can be tested offline.
export interface Recipient { email: string; business_name: string; city: string; slug: string; token: string; id: string }
export interface Message { subject: string; body: string; address: string }

export const SITE = "https://texashvacnetwork.com";

export const DEFAULT_MESSAGE: Message = {
  subject: "{{business_name}}: 15 days of Featured, free",
  body: `Hi {{business_name}},

Your business has a listing on Texas HVAC Network that nobody has claimed yet:
{{listing_link}}

Claim it and you get our Featured plan free for 15 days, plus one free unlock of a building permit or government bid that matches your business. No card needed, and nothing is charged when the 15 days end.

1. Create your account: {{signup_link}}
2. Search for your business and claim it.
3. We review the claim, then your 15 days start.

Texas HVAC Network`,
  address: "",
};

export function render(r: Recipient, m: Message) {
  const links: Record<string, string> = {
    business_name: r.business_name,
    city: r.city,
    listing_link: `${SITE}/directory/${r.slug}?ct=${r.id}`,
    signup_link: `${SITE}/contractor/login?mode=signup&utm_source=trial-campaign&ct=${r.id}`,
    unsubscribe_link: `${SITE}/unsubscribe?t=${r.token}`,
  };
  const fill = (text: string) => text.replace(/\{\{(\w+)\}\}/g, (all, key: string) => links[key] ?? all);
  // US commercial email law (CAN-SPAM) needs a postal address and a way to opt out in every message.
  const footer = `\n\n--\nYou received this because your business is listed in our public directory. This is an advertisement.\n${m.address.trim()}\nUnsubscribe: {{unsubscribe_link}}`;
  return { ...links, email: r.email, subject: fill(m.subject), body: fill(m.body.trimEnd() + footer) };
}

const COLUMNS = ["email", "business_name", "city", "subject", "body", "listing_link", "signup_link", "unsubscribe_link"];
/** Quotes every cell; a leading = + - @ gets an apostrophe so a spreadsheet never runs it as a formula. */
const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

/** The words a sending tool uses, mapped to the log's statuses. Anything else is ignored. */
export function normalizeStatus(raw: string): string | null {
  const s = raw.trim().toLowerCase();
  for (const [match, status] of [["unsub", "unsubscribed"], ["complain", "complained"], ["spam", "complained"], ["bounce", "bounced"], ["repl", "replied"], ["click", "clicked"], ["open", "opened"], ["deliver", "delivered"], ["sent", "sent"]] as const) {
    if (s.includes(match)) return /^(not|un(?!sub))/.test(s) ? null : status;
  }
  return null;
}

/** Reads a tool's report (a header row with an email column and a status column) or plain "email,status" lines. */
export function readResults(table: string[][]): { email: string; status: string }[] {
  const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const hasHead = !head.some((h) => h.includes("@"));
  const emailAt = hasHead ? head.findIndex((h) => h.includes("email") || h === "lead") : 0;
  const statusAt = hasHead ? head.findIndex((h) => h.includes("status") || h === "event") : 1;
  if (emailAt < 0 || statusAt < 0) return [];
  return table.slice(hasHead ? 1 : 0).flatMap((row) => {
    const email = (row[emailAt] ?? "").trim().toLowerCase();
    const status = normalizeStatus(row[statusAt] ?? "");
    return email.includes("@") && status ? [{ email, status }] : [];
  });
}

export function toCsv(rows: Recipient[], m: Message) {
  return [COLUMNS.join(","), ...rows.map((r) => { const x = render(r, m) as Record<string, string>; return COLUMNS.map((c) => cell(x[c] ?? "")).join(","); })].join("\r\n") + "\r\n";
}
