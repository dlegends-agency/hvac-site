// Cookie consent for the optional analytics: Google Tag Manager / Google Analytics and Microsoft Clarity.
// Nothing optional loads until the visitor clicks "Accept" in the cookie banner (src/components/CookieBanner.tsx). The choice is
// remembered in this browser (localStorage, not a cookie) and can be changed at any time from "Cookie settings" in the footer.
// Google Consent Mode v2: every Google signal starts as "denied"; it is updated to "granted" only after Accept.

export type ConsentChoice = "granted" | "denied";
const KEY = "thn_cookie_consent";
const OPEN_EVENT = "thn:open-cookie-settings";
const CHANGE_EVENT = "thn:cookie-consent";

export function getConsent(): ConsentChoice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export const hasAnalyticsConsent = () => getConsent() === "granted";

export function setConsent(choice: ConsentChoice) {
  const before = getConsent();
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Private mode with storage blocked: the choice lasts for this page only.
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: choice }));
  if (before === "granted" && choice === "denied") clearAnalyticsCookies();
}

export function onConsentChange(fn: (choice: ConsentChoice) => void) {
  const h = (e: Event) => fn((e as CustomEvent<ConsentChoice>).detail);
  window.addEventListener(CHANGE_EVENT, h);
  return () => window.removeEventListener(CHANGE_EVENT, h);
}

/** Re-open the banner (the footer's "Cookie settings" button). */
export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_EVENT));
export function onOpenCookieSettings(fn: () => void) {
  window.addEventListener(OPEN_EVENT, fn);
  return () => window.removeEventListener(OPEN_EVENT, fn);
}

type Gtag = (...args: unknown[]) => void;
/** Google's gtag() shim: queues commands in the dataLayer for GTM to read. Must push the `arguments` object, not an array. */
export const gtag: Gtag = function () {
  const w = window as typeof window & { dataLayer?: unknown[] };
  w.dataLayer ??= [];
  // eslint-disable-next-line prefer-rest-params -- GTM only reads Arguments objects for gtag commands
  w.dataLayer.push(arguments);
};

let defaultsSet = false;
/** Consent Mode v2 defaults: everything denied until the visitor accepts. Safe to call more than once. */
export function setConsentDefaults() {
  if (defaultsSet) return;
  defaultsSet = true;
  gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied", wait_for_update: 500 });
}

export function updateGoogleConsent(choice: ConsentChoice) {
  setConsentDefaults();
  // Analytics only. Ads signals stay denied: the site runs no ads tags.
  gtag("consent", "update", { analytics_storage: choice, ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
}

/** On withdrawal, remove the first-party analytics cookies this site's domain holds (third-party ones expire on their own). */
function clearAnalyticsCookies() {
  const names = document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => /^(_ga|_gid|_gat|_clck|_clsk)/.test(n));
  const host = location.hostname;
  const domains = ["", host, `.${host}`, `.${host.split(".").slice(-2).join(".")}`];
  for (const n of names) for (const d of domains) document.cookie = `${n}=; Max-Age=0; path=/${d ? `; domain=${d}` : ""}`;
}
