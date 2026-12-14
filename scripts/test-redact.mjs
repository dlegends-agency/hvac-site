// Offline tests for src/lib/redact.ts: what a business sees of a permit, bid or customer request it has not unlocked. The same rules as
// supabase/update-2026-12-11-redact-previews.sql (tested in supabase/tests/redact.test.mjs). Run: npm run test:redact
import assert from "node:assert/strict";
import { agencyCategory, leadName, permitValueLabel, redactBid, redactLead, redactPermit, valueRangeText } from "../src/lib/redact.ts";
import { bidTitle } from "../src/lib/bids.ts";

const permit = {
  id: "p1", imported_at: "2026-12-01T00:00:00Z", source: "austin", source_id: "BP-2026-123456", city: "Austin", permit_type: "Mechanical", issued_on: "2026-12-01",
  trade: "HVAC", value_usd: 42000, property_class: "residential", summary: "Residential HVAC: replace unit, $42,000 at 100 Secret Ln, Austin.", description: "replace unit",
  address: "100 Secret Ln", zip: "78701", contractor_name: "Cool Co", people: [{ role: "Contractor", company: "Cool Co", name: "Sam Gc", phone: "5125550199", email: "sam@cool.co", address: null, city: null, state: null, zip: null }],
  source_url: "https://city.example/BP-2026-123456", unlocked: false,
};
const bid = {
  id: "b1", imported_at: "2026-12-01T00:00:00Z", notice_id: "abc123secretnotice", title: "Replace chiller at Fort Secret", solicitation_number: "W9126G-27-Q-0001", agency: "Department of the Army",
  department: "Defense, Department Of", office: "W076 Secret Contracting Office", notice_type: "Solicitation", posted_at: "2026-12-01T00:00:00Z", response_due: "2027-01-05T17:00:00Z",
  set_aside: "Total Small Business Set-Aside", set_aside_code: "SBA", naics: "238220", psc: null, relevance: "NAICS 238220", city: "Austin", state: "TX", zip: "78701", address: "1 Fort Rd",
  contacts: [{ title: "Contracting Officer", name: "Pat Officer", email: "pat@army.mil", phone: "5125550111" }], description: "Replace the chiller", sam_url: "https://sam.gov/opp/x", info_url: null,
  summary: "Solicitation: Replace chiller at Fort Secret in Austin, TX (Department of the Army).", unlocked: false,
};
const lead = { id: "l1", unlocked: false, first_name: "Jane", last_name: "Doe", street: "1 Main St", unit: null, phone: "5125550100", email: "jane@x.com", description: "gate code 1234", issue: "AC Not Cooling", city: "Austin", postal_code: "78701", urgency: "Immediately" };
const SECRETS = ["BP-2026", "Secret Ln", "42000", "42,000", "Sam Gc", "sam@cool.co", "5125550199", "city.example", "abc123", "Fort Secret", "W9126G", "Army", "Defense, Department", "W076", "Pat Officer", "pat@army.mil", "sam.gov", "Jane", "Doe", "5125550100", "jane@x.com", "1 Main St", "gate code"];
const clean = (x, label) => { const t = JSON.stringify(x); for (const s of SECRETS) assert.ok(!t.includes(s), `${label} leaks "${s}": ${t}`); };

// Locked rows that arrive un-redacted (the SQL file not yet run) are redacted in the browser.
const p = redactPermit(permit);
clean(p, "permit");
assert.equal(p.value_range, "$15k–$50k");
assert.equal(permitValueLabel(p), "$15k–$50k");
assert.match(p.summary, /^Residential HVAC permit \(Mechanical\) in Austin 78701, value \$15k–\$50k\./);
assert.deepEqual(p.people, [{ role: "Contractor" }]);

const b = redactBid(bid);
clean(b, "bid");
assert.equal(b.agency_category, "Federal – Defense");
assert.equal(bidTitle(b), "Solicitation for HVAC work · Federal – Defense");
assert.match(b.summary, /^Solicitation for HVAC work \(Total Small Business Set-Aside\), federal – defense agency, place of performance TX, responses due Jan 5, 2027\./);

const l = redactLead(lead);
clean(l, "lead");
assert.equal(leadName(l), null);
assert.equal(leadName({ ...lead, first_name: "Jane", unlocked: false }), null, "a name that slipped through is still not shown");
assert.equal(l.issue, "AC Not Cooling");

// Already-redacted rows from the database keep the database's summary.
const fromDb = { ...permit, source_id: null, value_usd: null, value_range: "$15k–$50k", summary: "DB summary", address: null };
assert.equal(redactPermit(fromDb).summary, "DB summary");
assert.equal(redactBid({ ...bid, title: null, notice_id: null, summary: "DB bid summary", agency_category: "Federal – Civilian" }).summary, "DB bid summary");

// Unlocked rows, and admin rows (no `unlocked` field), are untouched.
assert.equal(redactPermit({ ...permit, unlocked: true }).address, "100 Secret Ln");
assert.equal(redactPermit({ ...permit, unlocked: undefined }).source_id, "BP-2026-123456");
assert.equal(redactBid({ ...bid, unlocked: true }).title, "Replace chiller at Fort Secret");
assert.equal(leadName({ ...lead, unlocked: true }), "Jane Doe");
assert.equal(permitValueLabel({ value_usd: 42000, unlocked: true }), "$42,000");
assert.equal(bidTitle({ title: "REPLACE CHILLER" }), "Replace Chiller");

// Buckets match the SQL helpers.
assert.deepEqual([null, 0, 14999, 15000, 49999, 50000, 149999, 150000, 499999, 500000].map(valueRangeText),
  [null, "Under $15k", "Under $15k", "$15k–$50k", "$15k–$50k", "$50k–$150k", "$50k–$150k", "$150k–$500k", "$150k–$500k", "$500k+"]);
assert.equal(agencyCategory("Veterans Affairs, Department Of", null), "Federal – Civilian");
assert.equal(agencyCategory(null, "Defense Logistics Agency"), "Federal – Defense");
assert.equal(agencyCategory(null, null), "Government");

console.log("redact: all checks passed");
