// Live Google data (star rating, review count, opening hours) for a paid listing. Our server asks Google each time; the only
// thing kept here is the answer for the page that is open, so a page that shows both stars and hours asks once.
export interface LiveRating {
  rating: number;
  count: number;
  url: string | null;
}

export interface LiveHours {
  lines: string[];
  openNow: boolean | null;
}

export interface LivePhoto {
  name: string;
  attribution: string | null;
}

export interface LiveReview {
  author: string;
  authorUrl: string | null;
  authorPhoto: string | null;
  rating: number;
  text: string;
  when: string;
  url: string | null;
}

export interface GoogleLive {
  rating: LiveRating | null;
  hours: LiveHours | null;
  photo: LivePhoto | null;
  reviews: LiveReview[];
}

const inFlight = new Map<string, Promise<GoogleLive>>();

export function fetchGoogleLive(slug: string): Promise<GoogleLive> {
  let p = inFlight.get(slug);
  if (!p) {
    // The listing's own page also shows the review texts; everything on it shares this one request.
    const reviews = window.location.pathname.replace(/\/$/, "") === `/directory/${slug}` ? "&reviews=1" : "";
    p = fetch(`/api/google/rating?slug=${encodeURIComponent(slug)}${reviews}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Partial<GoogleLive> | null) => ({ rating: j?.rating ?? null, hours: j?.hours ?? null, photo: j?.photo ?? null, reviews: j?.reviews ?? [] }))
      .catch(() => ({ rating: null, hours: null, photo: null, reviews: [] }));
    inFlight.set(slug, p);
    // Forget it shortly after so a later visit to the page asks Google again instead of showing an old answer.
    void p.then(() => setTimeout(() => inFlight.delete(slug), 30_000));
  }
  return p;
}
