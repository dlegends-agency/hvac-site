import { Link } from "react-router-dom";
import { MapPin, Phone, Siren } from "lucide-react";
import { FeaturedBadge, GoogleReviews, LicenseBadge, VerifiedBadge } from "@/components/directory/Rating";
import { imageUrl } from "@/lib/listing-images";
import { isFeatured } from "@/lib/plans";
import { trackListing, useImpression, type Placement } from "@/lib/track-listing";
import type { Listing } from "@/lib/types";

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export function ListingCard({ listing, placement = "directory" }: { listing: Listing; placement?: Placement }) {
  const avatar = imageUrl(listing.avatar_path);
  const seen = useImpression(listing.slug, placement);
  return (
    <li ref={seen} className={`flex flex-col rounded-2xl border bg-white p-5 shadow-sm ${isFeatured(listing) ? "border-amber-300 ring-1 ring-amber-200" : "border-slate-200"}`}>
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        <FeaturedBadge listing={listing} />
        <VerifiedBadge listing={listing} />
        <LicenseBadge listing={listing} />
      </div>
      <div className="mt-1 flex items-center gap-3">
        {avatar && <img src={avatar} alt="" loading="lazy" className="size-12 shrink-0 rounded-xl border border-slate-200 object-cover" />}
        <h2 className="text-lg font-bold text-navy">
          <Link to={`/directory/${listing.slug}`} className="hover:text-primary">{listing.business_name}</Link>
        </h2>
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
        <MapPin className="size-4 shrink-0" aria-hidden /> {[listing.address, listing.city, listing.state].filter(Boolean).join(", ")}
      </p>
      <GoogleReviews listing={listing} compact />
      {listing.emergency_service && (
        <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full bg-emergency-soft px-2.5 py-0.5 text-xs font-semibold text-emergency">
          <Siren className="size-3.5" aria-hidden /> Offers emergency service
        </p>
      )}
      {listing.description && <p className="mt-3 line-clamp-3 text-sm text-slate-700">{listing.description}</p>}
      {listing.services.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Services">
          {listing.services.slice(0, 4).map((s) => (
            <li key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">{s}</li>
          ))}
          {listing.services.length > 4 && <li className="px-1 text-xs text-slate-500">+{listing.services.length - 4} more</li>}
        </ul>
      )}
      <div className="mt-4 flex flex-1 flex-wrap content-end items-end justify-between gap-x-3 gap-y-1 whitespace-nowrap">
        <Link to={`/directory/${listing.slug}`} className="text-sm font-semibold text-primary">View details →</Link>
        {listing.phone && (
          <a href={telHref(listing.phone)} onClick={() => trackListing(listing.slug, "call", placement)} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy">
            <Phone className="size-4" aria-hidden /> {listing.phone}
          </a>
        )}
      </div>
    </li>
  );
}
