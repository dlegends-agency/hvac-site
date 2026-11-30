import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLiveQuery } from "@/lib/admin-hooks";
import { readResults } from "@/lib/campaign";
import { parseCsv } from "@/lib/csv";
import { getSupabaseBrowser } from "@/lib/supabase";
import { Panel } from "./widgets";

interface Row {
  id: string; email: string; business_name: string | null; city: string | null; listing_id: string | null; exported_at: string;
  status: string | null; status_at: string | null; clicked_at: string | null; unsubscribed: boolean; claimed: boolean;
}

const BAD = ["bounced", "complained", "unsubscribed"];
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const filters: { id: string; label: string; match: (r: Row) => boolean }[] = [
  { id: "all", label: "All", match: () => true },
  { id: "unknown", label: "No report yet", match: (r) => !r.status },
  { id: "reached", label: "Reached", match: (r) => Boolean(r.clicked_at) || ["delivered", "opened", "clicked", "replied"].includes(r.status ?? "") },
  { id: "problem", label: "Bounced or stopped", match: (r) => r.unsubscribed || BAD.includes(r.status ?? "") },
  { id: "clicked", label: "Clicked", match: (r) => Boolean(r.clicked_at) },
  { id: "claimed", label: "Claimed", match: (r) => r.claimed },
];

/** What happened to each exported email. Delivery comes from the sending tool's report; clicks, unsubscribes and claims from this site. */
export function CampaignLog({ campaign, version, onResults }: { campaign: string; version: number; onResults: () => void }) {
  const supabase = getSupabaseBrowser();
  const file = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState("all");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const log = useLiveQuery<Row[]>([], async () => {
    const rows: Row[] = [];
    for (let offset = 0; offset < 20_000; offset += 1000) {
      const { data, error } = await supabase.rpc("admin_campaign_log", { p_campaign: campaign, p_offset: offset });
      if (error) return { data: null, error };
      rows.push(...(data as Row[]));
      if ((data as Row[]).length < 1000) break;
    }
    return { data: rows, error: null };
  }, { key: `campaign-log-${campaign}-${version}`, intervalMs: 120_000 });

  async function upload(f: File) {
    setNote(null);
    const results = readResults(parseCsv(await f.text()));
    if (file.current) file.current.value = "";
    if (results.length === 0) return setNote({ ok: false, text: "No results found. The file needs an email column and a status column (sent, delivered, opened, replied, bounced…)." });
    let updated = 0;
    for (let i = 0; i < results.length; i += 500) {
      const { data, error } = await supabase.rpc("admin_campaign_results", { p_campaign: campaign, p_rows: results.slice(i, i + 500) });
      if (error) return setNote({ ok: false, text: error.message });
      updated += data as number;
    }
    setNote({ ok: true, text: `${updated} log entries updated.` });
    void log.reload();
    onResults();
  }

  const shown = log.data.filter(filters.find((f) => f.id === filter)!.match);

  return (
    <Panel title="Email log" className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        {filters.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${filter === f.id ? "border-primary bg-primary text-white" : "border-slate-300 bg-white text-navy"}`}>
            {f.label} ({log.data.filter(f.match).length})
          </button>
        ))}
        <label className="ml-auto cursor-pointer text-sm font-semibold text-primary underline">
          Upload delivery report (CSV)
          <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        </label>
      </div>
      {note && <p role="status" className={`mt-3 text-sm ${note.ok ? "text-green-800" : "text-orange-900"}`}>{note.text}</p>}
      {shown.length === 0 ? <p className="mt-4 text-sm text-slate-500">{log.error ? "The log needs the campaign SQL." : "Nothing here yet."}</p> : (
        <div className="mt-3 max-h-[32rem] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500 uppercase"><tr><th className="py-2 pr-3">Business</th><th className="px-3">Exported</th><th className="px-3">Delivery</th><th className="px-3">Clicked</th><th className="pl-3">Result</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {shown.slice(0, 500).map((r) => (
                <tr key={r.id}>
                  <td className="py-2 pr-3">
                    {r.listing_id ? <Link to={`/admin/listings/${r.listing_id}`} className="font-semibold text-navy hover:text-primary">{r.business_name}</Link> : <span className="text-slate-500">Listing removed</span>}
                    <span className="block text-xs text-slate-500">{r.email}</span>
                  </td>
                  <td className="px-3 whitespace-nowrap">{day(r.exported_at)}</td>
                  <td className="px-3 whitespace-nowrap">
                    {r.status ? <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${BAD.includes(r.status) ? "bg-red-100 text-red-800" : "bg-green-100 text-green-800"}`}>{r.status}</span> : <span className="text-xs text-slate-500">No report yet</span>}
                    {r.status_at && <span className="ml-1 text-xs text-slate-500">{day(r.status_at)}</span>}
                  </td>
                  <td className="px-3 whitespace-nowrap">{day(r.clicked_at) || "-"}</td>
                  <td className="pl-3">{r.claimed ? <strong className="text-green-700">Claimed</strong> : r.unsubscribed ? <span className="text-red-700">Do not email</span> : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > 500 && <p className="mt-2 text-xs text-slate-500">Showing 500 of {shown.length}. Use the filters to narrow down.</p>}
        </div>
      )}
    </Panel>
  );
}
