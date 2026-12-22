// Google Tag Manager. Loaded from the site's own code (the Content-Security-Policy blocks inline scripts), only on the live domain
// and never on the signed-in areas, whose pages show customer details. Add Google Analytics inside the container.
// Consent: GTM is not loaded at all until the visitor accepts analytics in the cookie banner (src/lib/consent.ts). Before it loads,
// Google Consent Mode v2 defaults are set to "denied" and then updated to "granted", so tags inside the container see the choice.
import { hasAnalyticsConsent, setConsentDefaults, updateGoogleConsent } from "@/lib/consent";

const CONTAINER = "GTM-WMM3SQL4";
const PRIVATE = /^\/(admin|contractor|account|unsubscribe)(\/|$)/;
let loaded = false;

/** Call at start-up and again when the visitor accepts. Does nothing without consent. */
export function loadTagManager() {
  if (location.hostname !== "texashvacnetwork.com" || PRIVATE.test(location.pathname)) return;
  setConsentDefaults();
  if (!hasAnalyticsConsent() || loaded) return;
  loaded = true;
  updateGoogleConsent("granted");
  const w = window as typeof window & { dataLayer?: unknown[] };
  (w.dataLayer ??= []).push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${CONTAINER}`;
  document.head.appendChild(script);
}

/** The visitor withdrew consent: tell the loaded tags (they stop setting analytics cookies). */
export function revokeTagManager() {
  if (loaded) updateGoogleConsent("denied");
}
