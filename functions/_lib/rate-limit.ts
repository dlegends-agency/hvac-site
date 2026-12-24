// A fixed-window request counter for the public endpoints (security audit 2026-12-24). With a KV namespace bound as RATE_LIMIT the
// count is shared by every Cloudflare location; without it, it is kept in this isolate's memory.
// shortcut: KV is eventually consistent and the in-memory fallback is per isolate, so a fast or spread-out attacker gets somewhat more
// than `max`; the Cloudflare WAF rate-limiting rule in the PR description is the hard limit, this is the in-code backstop.
import type { Env } from "./stripe";

const memory = new Map<string, { n: number; until: number }>();

/** Counts one request against `key` and says whether it is over `max` per `windowSeconds`. */
export async function overLimit(env: Env, key: string, max: number, windowSeconds: number): Promise<boolean> {
  const now = Date.now();
  const window = Math.floor(now / (windowSeconds * 1000));
  const k = `rl:${key}:${window}`;
  if (env.RATE_LIMIT) {
    try {
      const n = Number((await env.RATE_LIMIT.get(k)) ?? 0) + 1;
      if (n > max) return true;
      await env.RATE_LIMIT.put(k, String(n), { expirationTtl: Math.max(60, windowSeconds * 2) }); // KV's minimum TTL is 60 s
      return false;
    } catch {
      // KV unavailable: fall through to the in-memory counter rather than failing open or blocking everyone.
    }
  }
  if (memory.size > 10_000) for (const [mk, v] of memory) if (v.until <= now) memory.delete(mk);
  const entry = memory.get(k) ?? { n: 0, until: (window + 1) * windowSeconds * 1000 };
  entry.n += 1;
  memory.set(k, entry);
  return entry.n > max;
}

/** The visitor's IP as Cloudflare reports it, or null (only when not running behind Cloudflare, e.g. tests or a local server). */
export const clientIp = (request: Request) => request.headers.get("CF-Connecting-IP");
