import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, ExternalLink, Loader2, RefreshCw, Star } from "lucide-react";
import { PageTitle, Panel } from "@/components/admin/widgets";
import { ReviewCards } from "@/components/directory/GoogleReviewList";
import { Button, buttonClass } from "@/components/ui/Button";
import type { GoogleLive } from "@/lib/google-live";
import { isFeatured } from "@/lib/plans";
import { reviewLink } from "@/lib/review-requests";
import { callApi } from "./api";
import { ConnectGoogle } from "./ConnectGoogle";
import { useContractor } from "./context";

/** The business's real Google rating and reviews, and the link customers use to write one. */
export default function ContractorReviews() {
  const { listing, reload } = useContractor();
  const paid = listing ? isFeatured(listing) : false;
  const placeId = listing?.google_place_id ?? null;
  const [data, setData] = useState<GoogleLive | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!paid || !placeId) return;
    setState("loading");
    const res = await callApi<GoogleLive>("/api/google/reviews", {});
    if (res.status !== 200) return setState("failed");
    setData(res.data);
    setState("idle");
  }, [paid, placeId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  if (!listing) {
    return (
      <>
        <PageTitle title="Google Reviews" />
        <Panel title="Not connected yet"><p className="text-sm text-slate-700">Connect your business on the <Link to="/contractor" className="font-semibold text-primary underline">dashboard</Link> first.</p></Panel>
      </>
    );
  }
  if (!paid) {
    return (
      <>
        <PageTitle title="Google Reviews" />
        <Panel title="Part of the Featured plan">
          <p className="text-sm text-slate-700">Show your real Google rating and reviews on your listing, and ask your customers for new ones automatically.</p>
          <Link to="/contractor/billing" className={buttonClass("primary", "mt-4 !rounded-full")}>See plans</Link>
        </Panel>
      </>
    );
  }

  const link = reviewLink(listing);
  const rating = data?.rating ?? null;

  return (
    <>
      <PageTitle title="Google Reviews" description="Your reviews as Google has them right now. You cannot edit or hide them here.">
        {placeId && <Button variant="secondary" onClick={load} disabled={state === "loading"} className="!rounded-full !px-4 !py-2 text-sm"><RefreshCw className="size-4" aria-hidden /> Refresh</Button>}
      </PageTitle>

      <div className="space-y-6">
        {!placeId && (
          <Panel title="Connect your Google Business listing">
            <ConnectGoogle listing={listing} reload={reload} />
          </Panel>
        )}

        {link && (
          <Panel title="Your review link">
            <p className="text-sm text-slate-600">Customers who open this go straight to writing a Google review.</p>
            <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm break-all text-slate-800">{link}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" className="!rounded-full !px-4 !py-1.5 text-sm" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>
                <Copy className="size-4" aria-hidden /> {copied ? "Copied" : "Copy link"}
              </Button>
              <Link to="/contractor/customers" className={buttonClass("primary", "!rounded-full !px-4 !py-1.5 text-sm")}>Send review requests</Link>
            </div>
          </Panel>
        )}

        {placeId && (
          <Panel title="What customers say on Google">
            {state === "loading" && !data ? (
              <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="size-4 animate-spin" aria-hidden /> Asking Google…</p>
            ) : state === "failed" ? (
              <p className="text-sm text-red-700">Google reviews could not be loaded. Please try again in a moment.</p>
            ) : (
              <>
                {rating ? (
                  <p className="flex flex-wrap items-center gap-2">
                    <Star className="size-6 fill-amber-400 text-amber-400" aria-hidden />
                    <span className="text-2xl font-bold text-navy">{rating.rating.toFixed(1)}</span>
                    <span className="text-sm text-slate-600">from {rating.count.toLocaleString()} Google reviews</span>
                    {rating.url && <a href={rating.url} target="_blank" rel="noopener nofollow" className="ml-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">See all on Google <ExternalLink className="size-3.5" aria-hidden /></a>}
                  </p>
                ) : <p className="text-sm text-slate-600">Google has no rating for this business yet.</p>}
                {data && data.reviews.length > 0 && <ReviewCards reviews={data.reviews} />}
                <p className="mt-3 text-xs text-slate-500">Google provides up to five reviews, most relevant first. To reply to a review, use your Google Business Profile.</p>
              </>
            )}
            <div className="mt-4 border-t border-slate-100 pt-2"><ConnectGoogle listing={listing} reload={reload} /></div>
          </Panel>
        )}
      </div>
    </>
  );
}
