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
      "A referral service that helps people with heating and cooling problems find independent local HVAC contractors, where suitable contractors are available.",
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
    { label: "About Us", href: "/about" },
    { label: "How It Works", href: "/about#how-it-works" },
    { label: "Services", href: "/services" },
    { label: "FAQ", href: "/about#faq" },
    { label: "Blog", href: "/blog" },
    { label: "For Contractors", href: "/pricing" },
  ],
  seo: {
    title: "Emergency HVAC Repair | Find Local Heating and AC Help",
    description:
      "Need emergency HVAC repair? Tell us about your heating or AC problem and location. We'll help you find suitable local HVAC repair options.",
  },
  legal: { privacyHref: "/privacy-policy", termsHref: "/terms-of-use", contactHref: "/contact" },
  legalEntity: (import.meta.env.VITE_LEGAL_ENTITY as string | undefined) || "Texas HVAC Network",
  governingState: (import.meta.env.VITE_LEGAL_GOVERNING_STATE as string | undefined) || undefined,
};
