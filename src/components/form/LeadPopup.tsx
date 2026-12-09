import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { LeadCaptureForm } from "@/components/form/LeadCaptureForm";
import { onOpenLeadPopup } from "@/lib/lead-events";

/**
 * The request form in a popup. Put one on a page and every "Find HVAC Help" button on it (including the header's) opens it,
 * instead of scrolling to a form that isn't there. The form is only mounted while the popup is open, so each opening starts fresh.
 */
export function LeadPopup({ source }: { source?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [openCount, setOpenCount] = useState(0);
  const open = openCount > 0;

  useEffect(() => onOpenLeadPopup(() => setOpenCount((n) => n + 1)), []);

  // Links such as "/#lead-form" from other pages land here and open the form.
  const { hash } = useLocation();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to the address
    if (hash === "#lead-form" || hash === "#request") setOpenCount((n) => n + 1);
  }, [hash]);

  useEffect(() => {
    const el = dialog.current;
    if (!el || !open || el.open) return;
    el.showModal();
    document.body.style.overflow = "hidden";
  }, [open, openCount]);

  function close() {
    dialog.current?.close();
  }
  function closed() {
    document.body.style.overflow = "";
    setOpenCount(0);
  }
  useEffect(() => () => { document.body.style.overflow = ""; }, []);

  return (
    <dialog
      ref={dialog}
      aria-label="Request HVAC help"
      onClose={closed}
      onClick={(e) => e.target === dialog.current && close()}
      className="m-auto max-h-[94vh] w-[min(96vw,46rem)] overflow-y-auto rounded-3xl bg-transparent p-0 backdrop:bg-slate-900/60 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="relative">
          <button type="button" onClick={close} aria-label="Close" className="absolute top-3 right-3 z-10 grid size-9 place-items-center rounded-full bg-white text-slate-600 shadow ring-1 ring-slate-200 hover:text-navy">
            <X className="size-5" aria-hidden />
          </button>
          <LeadCaptureForm key={openCount} id="lead-form-popup" title="Let Us Connect You" description="Tell us what's going on and where you are. We'll help you find a local contractor." source={source} />
        </div>
      )}
    </dialog>
  );
}
