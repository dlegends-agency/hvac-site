import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { getConsent, onOpenCookieSettings, setConsent, type ConsentChoice } from "@/lib/consent";
import { loadTagManager, revokeTagManager } from "@/lib/gtm";
import { syncHeatmap } from "@/lib/clarity";

/**
 * Cookie banner for the optional analytics (Google Analytics via Tag Manager, Microsoft Clarity). Shown until the visitor chooses;
 * nothing optional loads before "Accept". "Cookie settings" in the footer opens it again. Rendered only in the browser (after
 * hydration), so prerendered pages stay identical to the server HTML.
 */
export function CookieBanner() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<ConsentChoice | null>(null);
  const firstButton = useRef<HTMLButtonElement>(null);
  const reopened = useRef(false);

  useEffect(() => {
    const c = getConsent();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser only: the stored choice is unknown while prerendering
    setCurrent(c);
    if (c === null) setOpen(true);
    return onOpenCookieSettings(() => {
      reopened.current = true;
      setCurrent(getConsent());
      setOpen(true);
    });
  }, []);

  useEffect(() => {
    if (open && reopened.current) firstButton.current?.focus();
  }, [open]);

  if (!open) return null;

  const choose = (choice: ConsentChoice) => {
    setConsent(choice);
    setCurrent(choice);
    setOpen(false);
    reopened.current = false;
    if (choice === "granted") loadTagManager();
    else revokeTagManager();
    syncHeatmap(pathname);
  };

  const btn = "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  return (
    <section role="region" aria-label="Cookie choices"
      className="fixed inset-x-3 bottom-3 z-[1000] mx-auto max-w-3xl rounded-2xl bg-navy p-4 text-sm text-white shadow-[0_8px_30px_rgb(15_42_74/0.35)] sm:p-5">
      <h2 className="text-base font-bold">Cookies and analytics</h2>
      <p className="mt-1.5 leading-relaxed text-slate-100">
        With your OK we use Google Analytics and Microsoft Clarity (which records how pages are used, with form fields hidden) to see
        what works on this site. They set cookies, including Microsoft/Bing cookies. Nothing loads unless you accept, and you can change
        your mind any time under &ldquo;Cookie settings&rdquo; at the bottom of the page.{" "}
        <Link to="/privacy-policy" className="font-semibold underline underline-offset-2">Privacy Policy</Link>
        {current && <span className="mt-1 block text-slate-200">Current choice: {current === "granted" ? "accepted" : "declined"}.</span>}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button ref={firstButton} type="button" className={`${btn} bg-white text-navy hover:bg-slate-100`} onClick={() => choose("granted")}>Accept</button>
        <button type="button" className={`${btn} border border-white text-white hover:bg-white/10`} onClick={() => choose("denied")}>Decline</button>
      </div>
    </section>
  );
}
