// GET /r/<token>  the review link in a message: records that it was opened and sends the customer to the business's Google
// "write a review" page. Everyone gets the same page: Google does not allow screening who is asked to review.
import { reviewLink } from "../../src/lib/review-requests";
import { db, siteOrigin, type Env } from "../_lib/stripe";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const onRequestGet = async ({ env, request, params }: { env: Env; request: Request; params: { token: string } }) => {
  let to = `${siteOrigin(env, request)}/directory`;
  if (UUID.test(params.token) && env.SUPABASE_SERVICE_ROLE_KEY) {
    const res = await db(env, "rpc/open_review_link", { method: "POST", body: JSON.stringify({ p_token: params.token }) });
    const row = res.ok ? ((await res.json()) as { place_id: string | null; url: string | null } | null) : null;
    to = (row && reviewLink({ google_place_id: row.place_id, google_reviews_url: row.url })) || to;
  }
  return new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
};
