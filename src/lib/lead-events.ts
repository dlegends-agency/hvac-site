import type { HvacIssue } from "@/config/services";

export const LEAD_FORM_ID = "lead-form";
const PRESELECT_EVENT = "hvac:preselect-issue";
const POPUP_EVENT = "hvac:open-lead-popup";

/** A page that shows the request form in a popup (LeadPopup) listens here and takes over from the scroll-to-form behaviour. */
export function onOpenLeadPopup(handler: () => void) {
  const listener = (e: Event) => {
    e.preventDefault();
    handler();
  };
  window.addEventListener(POPUP_EVENT, listener);
  return () => window.removeEventListener(POPUP_EVENT, listener);
}

/** Shows the lead form: in the popup when the page has one, otherwise by scrolling to it. Safe to call from any client component. */
export function openLeadForm(issue?: HvacIssue) {
  if (!window.dispatchEvent(new CustomEvent(POPUP_EVENT, { cancelable: true }))) return;
  if (issue) {
    window.dispatchEvent(new CustomEvent<HvacIssue>(PRESELECT_EVENT, { detail: issue }));
  }
  const el = document.getElementById(LEAD_FORM_ID);
  if (!el) {
    // Not on the homepage: a full navigation to it is intended.
    window.location.assign(`/#${LEAD_FORM_ID}`);
    return;
  }
  el.scrollIntoView({ behavior: "smooth", block: "start" });
}

export function onPreselectIssue(handler: (issue: HvacIssue) => void) {
  const listener = (e: Event) => handler((e as CustomEvent<HvacIssue>).detail);
  window.addEventListener(PRESELECT_EVENT, listener);
  return () => window.removeEventListener(PRESELECT_EVENT, listener);
}
