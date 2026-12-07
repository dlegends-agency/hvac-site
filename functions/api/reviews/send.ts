// POST /api/reviews/send   (header: X-Notify-Secret)  sends the review requests and campaigns that are due.
// GET  /api/reviews/send   says which channels the site can send on, so the dashboard can tell contractors.
// Called by the database when something is queued to go now, and by the scheduled workflow (notify-flush.yml) for delayed messages.
// Messages are claimed in the database, so two calls never send the same one twice.
import { secretsMatch, sendEmail } from "../../_lib/email";
import { emailReady, OptedOut, renderEmail, renderSms, sendSms, smsReady, type Outbound, type SmsEnv } from "../../_lib/outbound";
import { db, json, siteOrigin } from "../../_lib/stripe";

// Cloudflare allows 50 outgoing requests per call: 1 claim + one per message + 1 finish.
const BATCH = 20;
/** The email service limits how fast it accepts messages. */
const PAUSE_MS = 250;

export const onRequestGet = async ({ env }: { env: SmsEnv }) => json({ email: emailReady(env), sms: smsReady(env) });

export const onRequestPost = async ({ env, request }: { env: SmsEnv; request: Request }) => {
  if (!env.NOTIFY_SECRET || !env.SUPABASE_SERVICE_ROLE_KEY || (!emailReady(env) && !smsReady(env))) return json({ error: "Sending is not configured" }, 501);
  if (!secretsMatch(request.headers.get("X-Notify-Secret"), env.NOTIFY_SECRET)) return json({ error: "Forbidden" }, 403);

  const claim = await db(env, "rpc/claim_outbound", { method: "POST", body: JSON.stringify({ p_limit: BATCH, p_email: emailReady(env), p_sms: smsReady(env) }) });
  // 404: the database part has not been set up yet.
  if (claim.status === 404) return json({ error: "Review requests are not set up in the database" }, 501);
  if (!claim.ok) return json({ error: "Could not read pending messages" }, 502);
  const rows = (await claim.json()) as Outbound[];

  const site = siteOrigin(env, request);
  const sent: string[] = [];
  const optout: string[] = [];
  const failed: Record<string, string> = {};
  for (const [i, m] of rows.entries()) {
    if (i > 0) await new Promise((done) => setTimeout(done, PAUSE_MS));
    try {
      if (!m.to_address) throw new Error("No address to send to");
      if (m.channel === "sms") await sendSms(env, m.to_address, renderSms(m, site));
      else await sendEmail(env, { to: m.to_address, fromName: `${m.business_name} via Texas HVAC Network`, replyTo: m.business_email ?? undefined, ...renderEmail(m, site) });
      sent.push(m.id);
    } catch (e) {
      if (e instanceof OptedOut) optout.push(m.id);
      failed[m.id] = e instanceof Error ? e.message : "send failed";
    }
  }

  if (rows.length > 0) {
    const finish = await db(env, "rpc/finish_outbound", { method: "POST", body: JSON.stringify({ p_sent: sent, p_failed: failed, p_optout: optout }) });
    if (!finish.ok) return json({ error: "Sent, but could not record it" }, 502);
  }
  return json({ sent: sent.length, failed: Object.keys(failed).length, more: rows.length === BATCH });
};
