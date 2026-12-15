export interface NavItem {
  label: string;
  href: string;
}

export interface SiteConfig {
  brand: { name: string; tagline: string; description: string };
  /** Production origin used for canonical URLs (override with VITE_SITE_URL). */
  url: string;
  contact: { phone?: string; phoneHref?: string; email?: string; address?: string };
  nav: NavItem[];
  seo: { title: string; description: string };
  /** The homeowner page (/find-a-contractor): the map, the directory search and the request form. */
  findSeo: { title: string; description: string };
  /** Leave empty until the page exists; the footer renders plain text for empty hrefs. */
  legal: { privacyHref: string; termsHref: string; contactHref: string };
  /** Name used in the Privacy Policy and Terms (defaults to the brand name). Set VITE_LEGAL_ENTITY to the registered business name. */
  legalEntity: string;
  /** US state whose law governs the Terms. The governing-law clause is omitted when unset (VITE_LEGAL_GOVERNING_STATE). */
  governingState?: string;
}

const phone = import.meta.env.VITE_CONTACT_PHONE || undefined;

export const siteConfig: SiteConfig = {
  brand: {
    name: "Texas HVAC Network",
    tagline: "Find · Connect · Get it fixed",
    description:
      "An AI-powered lead and bidding platform for HVAC contractors in Texas, and a referral service that helps people with heating and cooling problems find independent local HVAC contractors, where suitable contractors are available.",
  },
  url: ((import.meta.env.VITE_SITE_URL as string | undefined) || (import.meta.env.DEV ? "http://localhost:3100" : "https://texashvacnetwork.com")).replace(/\/+$/, ""),
  // Click-to-call is hidden unless a real number is configured.
  contact: {
    phone,
    phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined,
    email: import.meta.env.VITE_CONTACT_EMAIL || undefined,
    address: import.meta.env.VITE_CONTACT_ADDRESS || undefined,
  },
  nav: [
    { label: "Home", href: "/" },
    { label: "How It Works", href: "/#how-it-works" },
    { label: "Pricing", href: "/pricing" },
    { label: "Find a Contractor", href: "/find-a-contractor" },
    { label: "Directory", href: "/directory" },
    { label: "Blog", href: "/blog" },
    { label: "About Us", href: "/about" },
  ],
  seo: {
    title: "Texas HVAC Bidding Platform | Building Permit Leads and Government Bids",
    description:
      "Find HVAC work in Texas: building permit leads, government bids and customer requests in one place, with AI briefs, proposals and a pipeline from first contact to closed job.",
  },
  findSeo: {
    title: "Emergency HVAC Repair | Find Local Heating and AC Help",
    description:
      "Need emergency HVAC repair? Tell us about your heating or AC problem and location. We'll help you find suitable local HVAC repair options.",
  },
  legal: { privacyHref: "/privacy-policy", termsHref: "/terms-of-use", contactHref: "/contact" },
  legalEntity: (import.meta.env.VITE_LEGAL_ENTITY as string | undefined) || "Texas HVAC Network",
  governingState: (import.meta.env.VITE_LEGAL_GOVERNING_STATE as string | undefined) || undefined,
};
