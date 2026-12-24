// Cloudflare Turnstile (the CAPTCHA) checked on the server. It fails CLOSED: without TURNSTILE_SECRET_KEY every submission is refused
// (and the missing secret is logged), so a deploy without the secret cannot open the forms to bots. Only a local dev server may skip
// the check, by putting ALLOW_NO_CAPTCHA=1 in .dev.vars. Never set ALLOW_NO_CAPTCHA in Cloudflare.
import type { Env } from "./stripe";

export interface CaptchaResult {
  ok: boolean;
  /** True when no secret is configured, so nothing was checked (ok is then true only in local dev with ALLOW_NO_CAPTCHA=1). */
  skipped: boolean;
}

export async function verifyCaptcha(env: Env, token: unknown, ip?: string | null): Promise<CaptchaResult> {
  if (!env.TURNSTILE_SECRET_KEY) {
    if (env.ALLOW_NO_CAPTCHA === "1") return { ok: true, skipped: true };
    console.error("captcha: TURNSTILE_SECRET_KEY is not set, so the form submission was refused. Set it as a Cloudflare Pages secret.");
    return { ok: false, skipped: true };
  }
  if (typeof token !== "string" || token.length === 0 || token.length > 4096) return { ok: false, skipped: false };
  const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    if (!res.ok) return { ok: false, skipped: false };
    return { ok: ((await res.json()) as { success?: boolean }).success === true, skipped: false };
  } catch {
    return { ok: false, skipped: false };
  }
}
