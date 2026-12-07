// A contractor's review requests and campaigns to their own customers: what the message says, and sending texts through Twilio.
import { DEFAULT_REVIEW, fillTemplate } from "../../src/lib/review-requests";
import { escapeHtml } from "./email";
import type { Env } from "./stripe";

export interface Outbound {
  id: string;
  channel: "email" | "sms";
  kind: "review" | "reminder" | "campaign";
  subject: string | null;
  body: string | null;
  token: string;
  to_address: string | null;
  customer_name: string;
  business_name: string;
  business_email: string | null;
  business_address: string;
}

export interface SmsEnv extends Env {
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  /** A Twilio phone number (+1...) or a Messaging Service SID (MG...). */
  TWILIO_FROM?: string;
}

export const smsReady = (env: SmsEnv) => Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM);
export const emailReady = (env: Env) => Boolean(env.RESEND_API_KEY && env.NOTIFY_FROM_EMAIL);

function message(m: Outbound, site: string, template: string): string {
  const link = `${site}/r/${m.token}`;
  const withLink = m.kind !== "campaign" && !template.includes("{{review_link}}") ? `${template}\n\n{{review_link}}` : template;
  return fillTemplate(withLink, { name: m.customer_name, business: m.business_name, link });
}

/** A text always says who it is from and how to stop. */
export function renderSms(m: Outbound, site: string): string {
  let text = message(m, site, m.body || DEFAULT_REVIEW.sms_body);
  if (!text.includes(m.business_name)) text = `${m.business_name}: ${text}`;
  return `${text}\nReply STOP to opt out.`;
}

export function renderEmail(m: Outbound, site: string): { subject: string; html: string; text: string } {
  const review = m.kind !== "campaign";
  const filled = fillTemplate(m.subject || DEFAULT_REVIEW.email_subject, { name: m.customer_name, business: m.business_name, link: "" });
  const subject = `${m.kind === "reminder" ? "Reminder: " : ""}${filled}`.replace(/[\r\n\t]+/g, " ").trim().slice(0, 150);
  const body = message(m, site, m.body || DEFAULT_REVIEW.email_body).trim();
  const stop = `${site}/unsubscribe?m=${m.token}`;
  const why = `You get this because you are a customer of ${m.business_name} (${m.business_address}). Sent through Texas HVAC Network.`;
  const link = `${site}/r/${m.token}`;
  const htmlBody = escapeHtml(body).replaceAll(escapeHtml(link), `<a href="${escapeHtml(link)}" style="color:#2563eb">${review ? "Write a Google review" : escapeHtml(link)}</a>`);
  const html = `<!doctype html><html><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#14213d">
<div style="max-width:600px;padding:20px 16px;font-size:15px;line-height:1.55;white-space:pre-line">${htmlBody}</div>
<div style="max-width:600px;padding:0 16px 24px;font-size:12px;line-height:1.5;color:#64748b"><hr style="border:none;border-top:1px solid #e2e8f0;margin:0 0 12px">${escapeHtml(why)} <a href="${escapeHtml(stop)}" style="color:#2563eb">Unsubscribe</a></div>
</body></html>`;
  return { subject, html, text: `${body}\n\n--\n${why}\nUnsubscribe: ${stop}` };
}

export class OptedOut extends Error {}

/** Sends one text. Throws OptedOut when the number has replied STOP, otherwise an Error with Twilio's reason. */
export async function sendSms(env: SmsEnv, to: string, body: string): Promise<void> {
  const from = env.TWILIO_FROM ?? "";
  const params = new URLSearchParams({ To: to, Body: body, ...(from.startsWith("MG") ? { MessagingServiceSid: from } : { From: from }) });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID ?? "")}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (res.ok) return;
  const detail = (await res.json().catch(() => ({}))) as { code?: number; message?: string };
  if (detail.code === 21610) throw new OptedOut("The customer replied STOP");
  throw new Error(`Twilio ${res.status}${detail.message ? `: ${detail.message}` : ""}`);
}
