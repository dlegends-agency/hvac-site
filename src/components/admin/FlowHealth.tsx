import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { useLiveQuery } from "@/lib/admin-hooks";
import { money } from "@/lib/flow";
import { getSupabaseBrowser } from "@/lib/supabase";

interface Health {
  leads_24h: number;
  leads_7d: number;
  unmatched: number;
  alerts_failed: number;
  alerts_waiting: number;
  unlocked_not_contacted: number;
  unlocks_30d: number;
  unlock_cents_30d: number;
}

function Tile({ label, value, hint, tone = "neutral", onOpen }: { label: string; value: string | number; hint: string; tone?: "neutral" | "bad" | "warn"; onOpen: () => void }) {
  const ring = tone === "bad" ? "border-red-300 bg-red-50" : tone === "warn" ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white";
  return (
    <button type="button" onClick={onOpen} aria-haspopup="dialog" className={`rounded-2xl border p-4 text-left shadow-sm transition hover:border-primary hover:shadow-md ${ring}`}>
      <span className="block text-sm font-medium text-slate-700">{label}</span>
      <span className="mt-1 block text-2xl font-bold text-navy">{value}</span>
      <span className="mt-1 block text-xs text-slate-600">{hint}</span>
      <span className="mt-2 block text-xs font-semibold text-primary">View list →</span>
    </button>
  );
}

type Kind = "requests" | "unmatched" | "alerts_failed" | "alerts_waiting" | "not_contacted" | "unlocks";
const LISTS: Record<Kind, { title: string; help: string }> = {
  requests: { title: "Requests, last 7 days", help: "Every customer request received this week, spam excluded." },
  unmatched: { title: "Not sent to anyone", help: "No business serves the area, or routing failed. Open a request and use \"Send to matching contractors\", or add a business by hand." },
  alerts_failed: { title: "Alert emails that failed", help: "The business did not get the email. The reason is shown on each line." },
  alerts_waiting: { title: "Alert emails waiting", help: "Queued for over 30 minutes, usually because email sending is not set up." },
  not_contacted: { title: "Unlocked, not contacted", help: "The business paid 48 hours ago or more and has not marked the customer as contacted. Follow up with the business." },
  unlocks: { title: "Unlocks, last 30 days", help: "Customer requests that businesses unlocked." },
};

interface Item {
  lead_id: string; happened_at: string; customer: string; issue: string; city: string; state: string; postal_code: string | null;
  listing_id: string | null; business: string | null; detail: string | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** The popup behind a tile: the requests it counts, each linking to the request and the business. Escape or a click outside closes it. */
function FlowList({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  const q = useLiveQuery<Item[]>([], () => getSupabaseBrowser().rpc("admin_flow_list", { p_kind: kind }), { key: `flow-list-${kind}`, intervalMs: 30_000 });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={LISTS[kind].title} onClick={(e) => e.stopPropagation()} className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="text-lg font-bold text-navy">{LISTS[kind].title}</h2>
            <p className="mt-1 text-sm text-slate-600">{LISTS[kind].help}</p>
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="size-5" aria-hidden /></button>
        </div>
        <div className="overflow-y-auto p-5 pt-2">
          {q.error ? <p className="py-3 text-sm text-orange-900">Run <code>supabase/update-2026-12-01-flow-lists.sql</code> in the Supabase SQL Editor to see this list.</p>
            : q.loading ? <p className="py-3 text-sm text-slate-500">Loading…</p>
              : q.data.length === 0 ? <p className="py-3 text-sm text-slate-500">Nothing in this list right now.</p> : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {q.data.map((r, i) => (
                    <li key={`${r.lead_id}-${r.listing_id ?? i}`} className="py-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <Link to={`/admin/leads/${r.lead_id}`} onClick={onClose} className="font-semibold text-primary hover:underline">{r.customer}: {r.issue}</Link>
                        <span className="text-xs whitespace-nowrap text-slate-500">{when(r.happened_at)}</span>
                      </div>
                      <p className="text-slate-600">{r.city}, {r.state} {r.postal_code}</p>
                      {r.business && r.listing_id && <p><Link to={`/admin/listings/${r.listing_id}`} onClick={onClose} className="font-medium text-navy underline">{r.business}</Link></p>}
                      {r.detail && <p className="text-xs break-words text-slate-500">{r.detail}</p>}
                    </li>
                  ))}
                </ul>
              )}
          {q.data.length === 200 && <p className="mt-2 text-xs text-slate-500">Showing the latest 200.</p>}
        </div>
      </div>
    </div>
  );
}

/** What is stuck in the request flow right now. A tile turns red or amber when something needs a person. */
export function FlowHealth({ showLink = true, compact = false }: { showLink?: boolean; compact?: boolean }) {
  const [open, setOpen] = useState<Kind | null>(null);
  const q = useLiveQuery<Health | null>(null, () => getSupabaseBrowser().rpc("admin_flow_health"), { key: "flow-health", intervalMs: 30_000 });
  const h = q.data;

  if (q.error) {
    return <p className="mb-5 rounded-2xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">The request flow health could not be loaded. Run <code>supabase/schema-flow.sql</code> in the Supabase SQL Editor.</p>;
  }
  if (!h) return null;
  const clear = h.unmatched === 0 && h.alerts_failed === 0 && h.alerts_waiting === 0 && h.unlocked_not_contacted === 0;
  // Compact: when nothing is stuck, one slim line instead of six tiles.
  if (compact && clear) {
    return (
      <p className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-900">
        <span className="font-semibold">Request flow: all clear.</span> {h.leads_24h} requests in the last 24 hours.
        {showLink && <Link to="/admin/logs" className="ml-auto font-semibold text-primary hover:underline">Open the logs →</Link>}
      </p>
    );
  }

  return (
    <section aria-label="Request flow health" className="mb-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-navy">Request flow health <span className={`ml-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${clear ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-900"}`}>{clear ? "All clear" : "Needs a look"}</span></h2>
        {showLink && <Link to="/admin/logs" className="text-sm font-semibold text-primary hover:underline">Open the logs →</Link>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <Tile onOpen={() => setOpen("requests")} label="Requests, last 24 hours" value={h.leads_24h} hint={`${h.leads_7d} in the last 7 days`} />
        <Tile onOpen={() => setOpen("unmatched")} label="Not sent to anyone" value={h.unmatched} hint="Older than 10 minutes, no business received it" tone={h.unmatched > 0 ? "bad" : "neutral"} />
        <Tile onOpen={() => setOpen("alerts_failed")} label="Alert emails failed" value={h.alerts_failed} hint="Check the Resend setup" tone={h.alerts_failed > 0 ? "bad" : "neutral"} />
        <Tile onOpen={() => setOpen("alerts_waiting")} label="Alert emails waiting" value={h.alerts_waiting} hint="Queued for over 30 minutes" tone={h.alerts_waiting > 0 ? "warn" : "neutral"} />
        <Tile onOpen={() => setOpen("not_contacted")} label="Unlocked, not contacted" value={h.unlocked_not_contacted} hint="Paid for 48 hours ago or more" tone={h.unlocked_not_contacted > 0 ? "warn" : "neutral"} />
        <Tile onOpen={() => setOpen("unlocks")} label="Unlocks, last 30 days" value={h.unlocks_30d} hint={`${money(h.unlock_cents_30d)} paid`} />
      </div>
      {open && <FlowList kind={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
