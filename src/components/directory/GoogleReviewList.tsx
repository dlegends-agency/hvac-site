import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { fetchGoogleLive, type LiveReview } from "@/lib/google-live";
import { isFeatured } from "@/lib/plans";
import type { Listing } from "@/lib/types";

/** Review texts exactly as Google returns them, each credited to its author. */
export function ReviewCards({ reviews }: { reviews: LiveReview[] }) {
  return (
    <ul className="mt-3 space-y-3">
      {reviews.map((r, i) => (
        <li key={i} className="rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center gap-3">
            {r.authorPhoto && <img src={r.authorPhoto} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-9 rounded-full" />}
            <div className="min-w-0">
              {r.authorUrl
                ? <a href={r.authorUrl} target="_blank" rel="noopener nofollow" className="block truncate text-sm font-semibold text-navy hover:underline">{r.author}</a>
                : <span className="block truncate text-sm font-semibold text-navy">{r.author}</span>}
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <span className="flex" role="img" aria-label={`${r.rating} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden className={`size-3.5 ${n <= r.rating ? "fill-amber-400 text-amber-400" : "text-slate-300"}`} />)}
                </span>
                {r.when}
              </span>
            </div>
          </div>
          {r.text && <p className="mt-2 text-sm whitespace-pre-line text-slate-800">{r.text}</p>}
          {r.url && <a href={r.url} target="_blank" rel="noopener nofollow" className="mt-2 inline-block text-xs font-semibold text-primary hover:underline">View on Google</a>}
        </li>
      ))}
    </ul>
  );
}

/** Google reviews on a listing page: paid listings connected to Google only. Fetched live; nothing is stored. */
export function GoogleReviewList({ listing }: { listing: Listing }) {
  const wanted = isFeatured(listing) && Boolean(listing.google_place_id);
  const [live, setLive] = useState<{ slug: string; reviews: LiveReview[] } | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    fetchGoogleLive(listing.slug).then((g) => {
      if (!cancelled) setLive({ slug: listing.slug, reviews: g.reviews });
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, listing.slug]);

  const reviews = wanted && live?.slug === listing.slug ? live.reviews : [];
  if (reviews.length === 0) return null;
  return (
    <section id="reviews" className="mt-8 scroll-mt-6" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className="flex items-center gap-2 text-lg font-semibold text-navy">
        <Star className="size-5 text-primary" aria-hidden /> Google reviews
      </h2>
      <ReviewCards reviews={reviews} />
      <p className="mt-3 text-xs text-slate-500">Reviews from Google, shown live. Google picks which ones it provides (up to five, most relevant first). The business cannot choose or edit them.</p>
    </section>
  );
}
