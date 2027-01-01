// Head data (title, description, canonical path, share image, JSON-LD) for a directory listing and a blog post.
// Shared by the pages (after JS runs) and functions/_middleware.ts (the HTML a crawler or link preview gets), so both agree.
// Relative imports only: the Pages Functions bundler does not know the "@/" alias.
import type { SeoMeta } from "./seo-store";
import type { Listing, Post } from "./types";
import { DAYS, cleanHours } from "./hours";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Fixes "is a Electrician/HVAC..." grammar from imported category strings and cuts cleanly at a word boundary. */
export function cleanMetaDescription(raw: string | null | undefined, max = 155): string {
  const text = (raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bis a (HVAC\b|[AEIOaeio](?!ne\b|niversity\b|ni[a-z]+\b)[A-Za-z-]*)/g, "is an $1");
  if (!text) return "";
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,:;.\-–—\s]+$/, "");
  return `${base}…`;
}

/** Pass the listing as the public directory shows it (publicView), so paid-only fields never leak into the page head. */
export function listingSeo(l: Listing, siteUrl: string): SeoMeta {
  const hours = cleanHours(l.business_hours);
  return {
    title: `${l.business_name} | HVAC in ${l.city}, ${l.state}`,
    description: cleanMetaDescription(l.description) || `${l.business_name} is an HVAC business listed in ${l.city}, ${l.state}.`,
    path: `/directory/${l.slug}`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "HVACBusiness",
      name: l.business_name,
      description: l.description || undefined,
      url: `${siteUrl}/directory/${l.slug}`,
      telephone: l.phone || undefined,
      address: { "@type": "PostalAddress", streetAddress: l.address || undefined, addressLocality: l.city, addressRegion: l.state, postalCode: l.postal_code || undefined },
      openingHoursSpecification: hours
        ? DAYS.flatMap((d, i) => (hours[d.key] ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: WEEKDAYS[i], opens: hours[d.key]!.open, closes: hours[d.key]!.close }] : []))
        : undefined,
    },
  };
}

export function postSeo(post: Post, siteUrl: string, brandName: string): SeoMeta {
  const description = post.meta_description || post.excerpt || undefined;
  return {
    title: post.title,
    description,
    path: `/blog/${post.slug}`,
    type: "article",
    image: post.cover_image ?? undefined,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.title,
      description,
      image: post.cover_image ? (post.cover_image.startsWith("http") ? post.cover_image : `${siteUrl}${post.cover_image}`) : undefined,
      datePublished: post.published_at,
      dateModified: post.updated_at,
      mainEntityOfPage: `${siteUrl}/blog/${post.slug}`,
      publisher: { "@type": "Organization", name: brandName },
    },
  };
}
