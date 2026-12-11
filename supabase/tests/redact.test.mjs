// Loads the real schema files in order, then update-2026-12-11-redact-previews.sql, into in-memory Postgres (PGlite) and checks that a
// locked permit, bid or customer request sends none of its identifying details (permit number, address, exact value, contacts, links;
// bid title, notice id, agency, office; the customer's name) to any plan, that unlocked rows and Premium keep everything, and that the
// daily summary email's highlights carry no title or address.
// Run: npm i --no-save @electric-sql/pglite && node supabase/tests/redact.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, email_confirmed_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email', current_setting('request.jwt.claim.email', true)) $$;
create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
create schema net; create table net.calls (url text, headers jsonb, body jsonb);
create function net.http_post(url text, headers jsonb, body jsonb) returns bigint language sql as $$ insert into net.calls values (url, headers, body) returning 1::bigint $$;
`);
for (const f of ["schema.sql", "schema-blog-analytics.sql", "schema-contact.sql", "schema-directory.sql", "schema-discovery.sql", "schema-contractors.sql", "schema-permits.sql", "schema-bids.sql", "schema-opportunities.sql", "schema-profiles.sql", "schema-customers.sql", "schema-flow.sql", "schema-revamp.sql", "schema-myleads.sql", "update-2026-12-11-redact-previews.sql"]) {
  try { await db.exec(read(f)); } catch (e) { throw new Error(`${f}: ${e.message}`); }
}
await db.exec(read("update-2026-12-11-redact-previews.sql")); // safe to run twice
await db.exec("grant usage on schema auth, public to authenticated, anon, service_role; grant execute on function public.is_admin() to authenticated; grant select on public.listing_owners to authenticated");

const q = async (sql, p) => (await db.query(sql, p)).rows;
const as = async (user, fn) => {
  await db.query("select set_config('request.jwt.claim.role','authenticated',false), set_config('request.jwt.claim.sub',$1,false)", [user ?? ""]);
  await db.exec("set role authenticated");
  try { return await fn(); } finally { await db.exec("reset role"); await db.query("select set_config('request.jwt.claim.role','',false), set_config('request.jwt.claim.sub','',false)"); }
};
const uid = async (email) => (await q("insert into auth.users (email, email_confirmed_at) values ($1, now()) returning id", [email]))[0].id;
const business = async (name, { plan = "free", premium = false } = {}) => {
  const id = (await q("insert into public.listings (slug,status,business_name,city,state,postal_code,service_radius_miles,plan,premium) values ($1,'published',$2,'Austin','Texas','78701',30,$3,$4) returning id", [name.toLowerCase().replace(/\W+/g, "-"), name, plan, premium]))[0].id;
  const user = await uid(`${name.replace(/\W+/g, "")}@x.com`);
  await q("insert into public.listing_owners (listing_id,user_id) values ($1,$2)", [id, user]);
  return { id, user };
};
await q("insert into public.zip_centroids (zip, lat, lng) values ('78701', 30.2711, -97.7437)");
const Free = await business("Free Air");
const Featured = await business("Featured Air", { plan: "featured" });
const Premium = await business("Premium Air", { plan: "featured", premium: true });
const Paid = await business("Paid Air", { plan: "featured" });

const permit = (await q(`insert into public.public_permits (source, source_id, city, permit_type, issued_on, value_usd, property_class, summary, description, address, zip, contractor_name, people, source_url)
  values ('austin', 'BP-2026-123456', 'Austin', 'Mechanical', '2026-12-01', 42000, 'residential', 'Residential HVAC: replace unit, $42,000 at 100 Secret Ln, Austin.',
          'replace unit', '100 Secret Ln', '78701', 'Cool Co', '[{"role":"Contractor","company":"Cool Co","name":"Sam Gc","phone":"5125550199","email":"sam@cool.co"}]', 'https://city.example/BP-2026-123456') returning id`))[0].id;
const bid = (await q(`insert into public.gov_bids (notice_id, title, solicitation_number, agency, department, office, notice_type, posted_at, response_due, set_aside, naics, relevance, city, state, zip, address, contacts, description, sam_url, info_url, summary)
  values ('abc123secretnotice', 'Replace chiller at Fort Secret', 'W9126G-27-Q-0001', 'Department of the Army', 'Defense, Department Of', 'W076 Secret Contracting Office', 'Solicitation', now(), now() + interval '20 days',
          'Total Small Business Set-Aside', '238220', 'NAICS 238220 (heating and air-conditioning contractors)', 'Austin', 'TX', '78701', '1 Fort Rd',
          '[{"title":"Contracting Officer","name":"Pat Officer","email":"pat@army.mil","phone":"5125550111"}]', 'Replace the chiller', 'https://sam.gov/opp/abc123secretnotice', 'https://info.example',
          'Solicitation: Replace chiller at Fort Secret in Austin, TX (Department of the Army).') returning id`))[0].id;
await q("insert into public.opportunity_unlocks (listing_id, kind, item_id) values ($1,'permit',$2), ($1,'bid',$3)", [Paid.id, permit, bid]);

const lead = (await q(`insert into public.leads (issue, urgency, country, state, city, postal_code, street, first_name, last_name, phone, email, contact_method, property_type, property_status, referral_acknowledgment, status, source, description)
  values ('AC Not Cooling','Immediately','US','Texas','Austin','78701','1 Main St','Jane','Doe','5125550100','jane@x.com','Phone','Residential','Homeowner',true,'new','homepage','call after 5, gate code 1234') returning id`))[0].id;
for (const b of [Free, Featured, Premium, Paid]) await q("insert into public.lead_assignments (lead_id, listing_id, unlocked_at) values ($1,$2,$3) on conflict (lead_id, listing_id) do update set unlocked_at = excluded.unlocked_at", [lead, b.id, b === Paid ? new Date().toISOString() : null]);

const call = async (b, fn) => (await as(b.user, () => db.query(`select * from public.${fn}()`))).rows;
const SECRETS = ["BP-2026-123456", "Secret Ln", "42000", "42,000", "Sam Gc", "5125550199", "sam@cool.co", "city.example", "abc123secretnotice", "Fort Secret", "W9126G", "Army", "Defense, Department Of", "W076", "Pat Officer", "pat@army.mil", "5125550111", "sam.gov", "info.example", "Jane", "Doe", "5125550100", "jane@x.com", "1 Main St", "gate code"];
const noSecrets = (row, label) => {
  const text = JSON.stringify(row);
  for (const s of SECRETS) assert.ok(!text.includes(s), `${label} leaks "${s}": ${text}`);
};

// ---------------------------------------------------------------- locked rows, on Free and Featured
for (const [label, b] of [["Free", Free], ["Featured", Featured]]) {
  const [p] = await call(b, "my_permits");
  noSecrets(p, `${label} permit`);
  assert.equal(p.unlocked, false);
  assert.equal(p.source_id, null);
  assert.equal(p.address, null);
  assert.equal(p.value_usd, null);
  assert.equal(p.source_url, null);
  assert.equal(p.value_range, "$15k–$50k");
  assert.equal(p.city, "Austin");
  assert.equal(p.zip, "78701");
  assert.equal(p.permit_type, "Mechanical");
  assert.deepEqual(p.people, [{ role: "Contractor" }]);
  assert.match(p.summary, /Residential HVAC permit \(Mechanical\) in Austin 78701, value \$15k–\$50k/);

  const [x] = await call(b, "my_bids");
  noSecrets(x, `${label} bid`);
  for (const k of ["notice_id", "title", "solicitation_number", "agency", "department", "office", "address", "description", "sam_url", "info_url"]) assert.equal(x[k], null, `${label} bid ${k}`);
  assert.equal(x.agency_category, "Federal – Defense");
  assert.equal(x.set_aside, "Total Small Business Set-Aside");
  assert.ok(x.response_due);
  assert.deepEqual(x.contacts, [{ title: "Contracting Officer" }]);
  assert.match(x.summary, /^Solicitation for HVAC work \(Total Small Business Set-Aside\), federal – defense agency, place of performance TX, responses due /);

  const [l] = await call(b, "my_leads");
  noSecrets(l, `${label} lead`);
  assert.equal(l.first_name, null, `${label} gets no first name`);
  assert.equal(l.last_name, null, `${label} gets no last name`);
  assert.equal(l.issue, "AC Not Cooling");
  assert.equal(l.city, "Austin");
  assert.equal(l.postal_code, "78701");
  assert.equal(l.urgency, "Immediately");
}

// ---------------------------------------------------------------- unlocked rows and Premium keep everything
for (const [label, b] of [["Paid", Paid], ["Premium", Premium]]) {
  const [p] = await call(b, "my_permits");
  assert.equal(p.unlocked, true, label);
  assert.equal(p.source_id, "BP-2026-123456");
  assert.equal(p.address, "100 Secret Ln");
  assert.equal(Number(p.value_usd), 42000);
  assert.equal(p.source_url, "https://city.example/BP-2026-123456");
  assert.match(p.summary, /100 Secret Ln/);
  assert.equal(p.people[0].email, "sam@cool.co");

  const [x] = await call(b, "my_bids");
  assert.equal(x.unlocked, true, label);
  assert.equal(x.notice_id, "abc123secretnotice");
  assert.equal(x.title, "Replace chiller at Fort Secret");
  assert.equal(x.agency, "Department of the Army");
  assert.equal(x.office, "W076 Secret Contracting Office");
  assert.equal(x.sam_url, "https://sam.gov/opp/abc123secretnotice");
  assert.match(x.summary, /Fort Secret/);
  assert.equal(x.contacts[0].email, "pat@army.mil");

  const [l] = await call(b, "my_leads");
  assert.equal(l.first_name, "Jane", label);
  assert.equal(l.last_name, "Doe");
  assert.equal(l.phone, "5125550100");
}

// ---------------------------------------------------------------- value buckets and agency buckets
const bucket = async (v) => (await q("select public.value_range_text($1) r", [v]))[0].r;
assert.equal(await bucket(null), null);
assert.equal(await bucket(14999), "Under $15k");
assert.equal(await bucket(15000), "$15k–$50k");
assert.equal(await bucket(149999), "$50k–$150k");
assert.equal(await bucket(150000), "$150k–$500k");
assert.equal(await bucket(2000000), "$500k+");
const cat = async (d, a) => (await q("select public.agency_category_text($1,$2) c", [d, a]))[0].c;
assert.equal(await cat("Veterans Affairs, Department Of", "Veterans Affairs, Department Of"), "Federal – Civilian");
assert.equal(await cat("Dept Of The Navy", null), "Federal – Defense");
assert.equal(await cat(null, null), "Government");

// ---------------------------------------------------------------- the daily summary's highlights carry no title, address or exact value
await q("update public.listing_owners set notify_email = true");
await q("select public.queue_opportunity_digests()");
const digests = await q("select highlights from public.opportunity_digests");
assert.ok(digests.length >= 1, "summaries were queued");
for (const d of digests) {
  noSecrets(d.highlights, "digest");
  for (const h of d.highlights) {
    assert.equal(h.title, undefined, "no title in a highlight");
    assert.ok(h.label && h.kind, "each highlight has a kind and a label");
  }
}

// ---------------------------------------------------------------- grants are unchanged
for (const fn of ["my_permits", "my_bids", "my_leads"]) {
  const g = (await q(`select has_function_privilege('anon', 'public.${fn}()', 'execute') a, has_function_privilege('authenticated', 'public.${fn}()', 'execute') u`))[0];
  assert.equal(g.a, false, `anon cannot call ${fn}`);
  assert.equal(g.u, true, `authenticated can call ${fn}`);
}
assert.equal((await q("select has_function_privilege('authenticated', 'public.queue_opportunity_digests()', 'execute') u"))[0].u, false);

console.log("redact: all checks passed");
