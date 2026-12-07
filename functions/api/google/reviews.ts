// POST /api/google/reviews   (Authorization: Bearer <Supabase access token>)
// The signed-in business's own live Google rating and reviews, for its dashboard. Paid plans only; nothing is stored.
import { isPaidNow, placeLive } from "../../_lib/google";
import { db, getUser, json, ownedListingId, type Env } from "../../_lib/stripe";

export const onRequestPost = async ({ env, request }: { env: Env; request: Request }) => {
  if (!env.GOOGLE_PLACES_API_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Google is not configured" }, 501);
  const user = await getUser(env, request);
  if (!user) return json({ error: "Sign in required" }, 401);
  const listingId = await ownedListingId(env, user.id);
  if (!listingId) return json({ error: "No approved listing on this account" }, 403);

  const res = await db(env, `listings?id=eq.${encodeURIComponent(listingId)}&select=google_place_id,plan,plan_until&limit=1`);
  const row = res.ok ? ((await res.json()) as { google_place_id: string | null; plan: string | null; plan_until: string | null }[])[0] : undefined;
  if (!row) return json({ error: "Listing not found" }, 404);
  if (!isPaidNow(row)) return json({ error: "Google reviews are part of the Featured plan" }, 403);
  if (!row.google_place_id) return json({ error: "Connect your Google listing first" }, 409);

  try {
    return json(await placeLive(env, row.google_place_id, true));
  } catch {
    return json({ error: "Google did not answer" }, 502);
  }
};
