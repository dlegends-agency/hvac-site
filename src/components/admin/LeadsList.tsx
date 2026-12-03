import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Download, RefreshCw, Search, Trash2 } from "lucide-react";
import { downloadCsv } from "@/lib/csv-export";
import { Button } from "@/components/ui/Button";
import { useLeads } from "@/lib/admin-hooks";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/types";
import { inputClass } from "@/components/ui/Field";
import { deleteLeads, setLeadStatus } from "@/lib/lead-actions";
import { PageTitle, QueryState } from "./widgets";

export function LeadsList() {
  const { data: leads, loading, error, reload } = useLeads();
  const [filter, setFilter] = useState<LeadStatus | "all">("all");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [now] = useState(() => Date.now());
  const today = leads.filter((l) => now - Date.parse(l.created_at) < 86_400_000).length;
  const week = leads.filter((l) => now - Date.parse(l.created_at) < 7 * 86_400_000).length;
  const fresh = leads.filter((l) => l.status === "new").length;
  const urgent = leads.filter((l) => l.status === "new" && l.urgency === "Immediately").length;
  const term = q.trim().toLowerCase();
  const shown = leads.filter(
    (l) =>
      (filter === "all" || l.status === filter) &&
      (!term || [l.first_name, l.last_name, l.email, l.phone, l.city, l.issue].join(" ").toLowerCase().includes(term)),
  );

  // Only what is on screen can be acted on: a selection never reaches leads hidden by the filter or search.
  const chosen = shown.filter((l) => picked.has(l.id)).map((l) => l.id);
  const allShown = shown.length > 0 && chosen.length === shown.length;

  function toggle(id: string) {
    setPicked((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  async function run(work: Promise<{ ok: boolean; text: string }>, clear = false) {
    setBusy(true);
    const result = await work;
    setBusy(false);
    setNote(result);
    if (result.ok && clear) setPicked(new Set());
    reload();
  }

  function remove(ids: string[]) {
    if (!window.confirm(`Permanently delete ${ids.length} ${ids.length === 1 ? "lead" : "leads"}? This also removes who received ${ids.length === 1 ? "it" : "them"}, any unlocks, messages and history. It cannot be undone. (Export CSV first if you want a copy.)`)) return;
    void run(deleteLeads(ids), true);
  }

  return (
    <>
      <PageTitle title="Leads">
        <Button variant="secondary" onClick={() => downloadCsv("leads", [["Name", "Email", "Phone", "City", "State", "Issue", "Urgency", "Status", "Received"], ...shown.map((l) => [`${l.first_name} ${l.last_name}`, l.email, l.phone, l.city, l.state, l.issue, l.urgency, l.status, l.created_at])])} disabled={shown.length === 0}>
          <Download className="size-4" aria-hidden /> Export CSV
        </Button>
        <Button variant="secondary" onClick={reload} disabled={loading} aria-label="Refresh leads">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden /> Refresh
        </Button>
      </PageTitle>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "New, not handled", value: fresh, hint: "Status New", tone: fresh ? "border-blue-200 bg-blue-50/60" : "border-slate-200 bg-white" },
          { label: "Urgent and new", value: urgent, hint: "Needs help immediately", tone: urgent ? "border-red-200 bg-red-50/60" : "border-slate-200 bg-white" },
          { label: "Received today", value: today, hint: "Last 24 hours", tone: "border-slate-200 bg-white" },
          { label: "Last 7 days", value: week, hint: `${leads.length} in total`, tone: "border-slate-200 bg-white" },
        ].map((t) => (
          <div key={t.label} className={`rounded-2xl border p-3.5 ${t.tone}`}><p className="text-xs font-semibold text-slate-600">{t.label}</p><p className="mt-0.5 text-2xl font-extrabold text-navy">{loading ? "…" : t.value}</p><p className="text-xs text-slate-600">{t.hint}</p></div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-3.5 left-3 size-4 text-slate-400" aria-hidden />
          <label htmlFor="lead-search" className="sr-only">Search leads</label>
          <input id="lead-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone, city…"
            className={`${inputClass} !pl-9`} />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          {(["all", ...LEAD_STATUSES] as const).map((s) => (
            <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)}
              className={`rounded-full border px-3 py-1 text-sm font-medium capitalize ${filter === s ? "border-primary bg-primary text-white" : "border-slate-300 bg-white text-navy"}`}>
              {s} ({s === "all" ? leads.length : leads.filter((l) => l.status === s).length})
            </button>
          ))}
        </div>
      </div>

      {note && <p role="status" className={`mt-4 rounded-xl border p-3 text-sm ${note.ok ? "border-green-200 bg-green-50 text-green-900" : "border-orange-200 bg-orange-50 text-orange-900"}`}>{note.text}</p>}

      {shown.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2 font-semibold text-navy">
            <input type="checkbox" checked={allShown} onChange={() => setPicked(allShown ? new Set() : new Set(shown.map((l) => l.id)))} />
            Select all shown
          </label>
          <span className="text-slate-600">{chosen.length} selected</span>
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <label htmlFor="bulk-status" className="sr-only">Set status of selected leads</label>
            <select id="bulk-status" value="" disabled={busy || chosen.length === 0} onChange={(e) => e.target.value && void run(setLeadStatus(chosen, e.target.value as LeadStatus), true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 disabled:opacity-50">
              <option value="">Set status…</option>
              {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
            </select>
            <button type="button" disabled={busy || chosen.length === 0} onClick={() => remove(chosen)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
              <Trash2 className="size-4" aria-hidden /> Delete selected
            </button>
          </span>
        </div>
      )}

      <div className="mt-3">
        <QueryState loading={loading} error={error}>
          {shown.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-600">No leads to show.</p>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {shown.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-x-3 px-5 hover:bg-slate-50 sm:flex-nowrap">
                  <input type="checkbox" checked={picked.has(l.id)} onChange={() => toggle(l.id)} aria-label={`Select ${l.first_name} ${l.last_name}`} />
                  <Link to={`/admin/leads/${l.id}`} className="flex min-w-0 flex-1 items-center gap-4 py-4 pr-2">
                    <span className="grid min-w-0 flex-1 gap-x-6 gap-y-2 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 truncate font-semibold text-navy">{l.status === "new" && <span className="size-2 shrink-0 rounded-full bg-primary" aria-label="New" />}{l.first_name} {l.last_name}</span>
                        <span className="block truncate text-sm text-slate-500">{l.phone}</span>
                        <span className="block truncate text-sm text-slate-500">{l.city}, {l.state}</span>
                      </span>
                      <span className="min-w-0 md:border-l md:border-slate-100 md:pl-6">
                        <span className="block text-[0.75rem] font-bold tracking-wide text-slate-500 uppercase">Concern</span>
                        <span className="block text-sm text-slate-800 md:line-clamp-2">{l.issue}</span>
                        <span className="mt-1 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{l.urgency}</span>
                      </span>
                    </span>
                    <span className="hidden text-sm text-slate-500 sm:block">{new Date(l.created_at).toLocaleDateString()}</span>
                    <ChevronRight className="size-5 shrink-0 text-slate-400" aria-hidden />
                  </Link>
                  <span className="flex w-full items-center justify-end gap-2 pb-3 sm:w-auto sm:pb-0">
                    <select value={l.status} disabled={busy} onChange={(e) => void run(setLeadStatus([l.id], e.target.value as LeadStatus))} aria-label={`Status of ${l.first_name} ${l.last_name}`}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-medium text-navy capitalize">
                      {LEAD_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <button type="button" disabled={busy} onClick={() => remove([l.id])} aria-label={`Delete ${l.first_name} ${l.last_name}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
    </>
  );
}
