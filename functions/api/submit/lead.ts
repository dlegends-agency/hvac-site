// POST /api/submit/lead   { captcha, idempotency_key, source, issue, ..., referral_acknowledgment, autocontact_consent? }
// A customer's service request. Checks the CAPTCHA, keeps only the allowed fields and saves the lead with the service role key. If the
// customer is signed in (Authorization header), the lead is linked to their account so they can follow it under "My requests".
import { getUser, db, json, type Env } from "../../_lib/stripe";
import { pickFields, readGuarded, type Spec } from "../../_lib/submit";
import { LEAD_AUTOCONTACT_CONSENT_TEXT, LEAD_CONSENT_VERSION, LEAD_SHARE_CONSENT_TEXT } from "../../../src/lib/lead-consent";

export const LEAD_FIELDS: Spec = {
  idempotency_key: "t?", source: "t?", issue: "T", urgency: "t", country: "t", state: "t", city: "t", postal_code: "t", street: "t", unit: "t?",
  first_name: "t", last_name: "t", phone: "t", email: "t", contact_method: "t", description: "T?", property_type: "t", property_status: "t",
  preferred_contact_time: "t?", referral_acknowledgment: "b", marketing_consent: "b?",
  autocontact_consent: "b?",
};

export const onRequestPost = async ({ env, request }: { env: Env; request: Request }) => {
  const guarded = await readGuarded(env, request);
  if ("response" in guarded) return guarded.response;

  const picked = pickFields(guarded.body, LEAD_FIELDS);
  if (!picked.ok) return json({ error: "Please check the form and try again." }, 400);
  if (picked.value.referral_acknowledgment !== true) return json({ error: "Please accept the consent box." }, 400);

  const user = request.headers.get("Authorization") ? await getUser(env, request) : null;
  // The record of what the homeowner agreed to, one entry per box: the exact wording shown (set here, never taken from the browser)
  // and when. The required box (sharing with contractors) is consent_*; the optional automated calls/texts box is autocontact_*.
  const now = new Date().toISOString();
  const autocontact = picked.value.autocontact_consent === true;
  const consent = {
    consent_text: LEAD_SHARE_CONSENT_TEXT, consent_version: LEAD_CONSENT_VERSION, consent_at: now,
    autocontact_consent: autocontact, autocontact_consent_text: autocontact ? LEAD_AUTOCONTACT_CONSENT_TEXT : null, autocontact_consent_at: autocontact ? now : null,
  };
  const save = (extra: Record<string, unknown>) =>
    db(env, "leads", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ ...picked.value, marketing_consent: picked.value.marketing_consent === true, ...consent, ...extra }),
    });
  let res = await save(user ? { customer_id: user.id } : {});
  let missing = await missingColumn(res);
  // Before supabase/schema-customers.sql has been run there is no customer_id column: save the request without the link (consent kept).
  if (user && missing === "customer_id") {
    res = await save({});
    missing = await missingColumn(res);
  }
  // The consent record is never dropped: if its columns are missing the lead is refused and the error is logged, so it gets fixed.
  if (missing) {
    console.error(`lead: NOT saved, the leads table has no '${missing}' column. Run supabase/update-2026-12-22-lead-consent.sql and supabase/update-2026-12-24-lead-autocontact-consent.sql in the Supabase SQL editor.`);
    return json({ error: "Could not send your request right now. Please try again later or call us." }, 503);
  }
  // 409 = the same idempotency key again: this exact request was already saved.
  if (res.status === 409) return json({ ok: true });
  if (res.status === 400) return json({ error: "Please check the form and try again." }, 400);
  if (!res.ok) return json({ error: "Could not send your request. Please try again." }, 502);
  return json({ ok: true });
};

/** The column PostgREST says does not exist (PGRST204, or Postgres 42703), or null for any other response. */
async function missingColumn(res: Response): Promise<string | null> {
  if (res.status !== 400) return null;
  const body = (await res.clone().json().catch(() => null)) as { code?: string; message?: string } | null;
  if (body?.code !== "PGRST204" && body?.code !== "42703") return null;
  return /'([a-z_]+)' column|column "?(?:[a-z_]+\.)?([a-z_]+)"? /i.exec(body.message ?? "")?.slice(1).find(Boolean) ?? "unknown";
}
