export interface ServiceLocation {
  slug: string;
  name: string;
  state: string;
  type: "state" | "city";
  /** Landing page path, e.g. "/hvac-contractor-austin". */
  path: string;
  /** Short, factual local context used on the landing page. Keep it general and accurate. */
  context: string;
  /** Slugs of related locations for internal linking. */
  nearby: string[];
  /** Hero photo (public/images) with alt text and a CSS object-position focal point. */
  image: string;
  imageAlt: string;
  imageFocus: string;
  /** Flip to true only once contractor coverage is confirmed. */
  coverageConfirmed: boolean;
  /** NWS forecast point (and, for a state, the alert area code). Omit to hide the weather panel. */
  weather?: { lat: number; lon: number; label: string; alertArea?: string };
}

const path = (slug: string) => `/hvac-contractor-${slug}`;

// Example locations. Contractor coverage has not been confirmed for any of them.
export const locations: ServiceLocation[] = [
  {
    slug: "texas", name: "Texas", state: "Texas", type: "state", path: path("texas"), weather: { lat: 30.2672, lon: -97.7431, label: "Austin (Central Texas)", alertArea: "TX" }, image: "/images/hero.jpg", imageAlt: "Technician servicing an outdoor air conditioning unit at a home", imageFocus: "object-[50%_45%]", coverageConfirmed: false,
    context: "Texas homes and businesses rely heavily on air conditioning through long, hot summers, while heating still matters during cold snaps. Climate varies a lot from the Gulf Coast to the Panhandle, so the right equipment and service needs differ by region.",
    nearby: ["austin", "dallas", "houston", "san-antonio"],
  },
  {
    slug: "austin", name: "Austin", state: "Texas", type: "city", path: path("austin"), weather: { lat: 30.2672, lon: -97.7431, label: "Austin" }, image: "/images/form-tech.jpg", imageAlt: "Technician checking an outdoor air conditioning unit with gauges", imageFocus: "object-[45%_50%]", coverageConfirmed: false,
    context: "Central Texas has long, hot cooling seasons, so air conditioners in Austin often run for months at a time. Winters are milder, but furnaces and heat pumps still need to work during cold snaps.",
    nearby: ["san-antonio", "dallas", "houston", "texas"],
  },
  {
    slug: "dallas", name: "Dallas", state: "Texas", type: "city", path: path("dallas"), weather: { lat: 32.7767, lon: -96.797, label: "Dallas" }, image: "/images/svc-commercial.jpg", imageAlt: "Commercial rooftop air conditioning units against a blue sky", imageFocus: "object-[60%_50%]", coverageConfirmed: false,
    context: "North Texas has hot summers and winters that can swing between mild and freezing, so both cooling and heating equipment see regular use. Systems that work hard in both seasons can wear out in different ways.",
    nearby: ["austin", "houston", "san-antonio", "texas"],
  },
  {
    slug: "houston", name: "Houston", state: "Texas", type: "city", path: path("houston"), weather: { lat: 29.7604, lon: -95.3698, label: "Houston" }, image: "/images/svc-emergency-ac.jpg", imageAlt: "Technician repairing a rooftop air conditioning unit", imageFocus: "object-[50%_45%]", coverageConfirmed: false,
    context: "Houston combines heat with high humidity, which puts extra demand on air conditioners and can make moisture-related problems, such as clogged condensate drains, more noticeable.",
    nearby: ["austin", "san-antonio", "dallas", "texas"],
  },
  {
    slug: "san-antonio", name: "San Antonio", state: "Texas", type: "city", path: path("san-antonio"), weather: { lat: 29.4241, lon: -98.4936, label: "San Antonio" }, image: "/images/dir-van.jpg", imageAlt: "HVAC service worker smiling beside a white service van", imageFocus: "object-[35%_40%]", coverageConfirmed: false,
    context: "South Central Texas has a long cooling season, so air conditioning is the system most households and businesses depend on. Heating needs are lighter, but equipment should still be ready for cold spells.",
    nearby: ["austin", "houston", "dallas", "texas"],
  },
];

/** Location pages are live. */
export const locationPagesPublished = true;

export const getLocation = (slug: string | undefined) => locations.find((l) => l.slug === slug);

/** "Austin, Texas" for cities; "Texas" for states. */
export const locationLabel = (l: ServiceLocation) => (l.type === "city" ? `${l.name}, ${l.state}` : l.name);
