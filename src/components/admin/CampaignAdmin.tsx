import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { useLiveQuery } from "@/lib/admin-hooks";
import { DEFAULT_MESSAGE, render, toCsv, type Message, type Recipient } from "@/lib/campaign";
import { getSupabaseBrowser } from "@/lib/supabase";
import { PageTitle, Panel, StatCard } from "./widgets";

const CAMPAIGN = "free-trial-15";
const STORE = "campaign_message";

function savedMessage(): Message {
  try {
    return { ...DEFAULT_MESSAGE, ...(JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Message>) };
  } catch {
    return DEFAULT_MESSAGE;
  }
}

/** Admin > Campaigns: the 15-day free trial announcement. Builds batches for an outreach tool; the site itself sends nothing. */
export function CampaignAdmin() {
  const supabase = getSupabaseBrowser();
  const [message, setMessage] = useState(savedMessage);
  const [city, setCity] = useState("");
  const [size, setSize] = useState(100);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [stop, setStop] = useState("");
  const counts = useLiveQuery<{ waiting: number; exported: number; unsubscribed: number } | null>(
    null, () => supabase.rpc("admin_campaign_counts", { p_campaign: CAMPAIGN, p_city: city || null }), { key: `campaign-${city}`, intervalMs: 60_000 });

  function edit(patch: Partial<Message>) {
    const next = { ...message, ...patch };
    setMessage(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* private window */ }
  }

  function download(rows: Recipient[], name: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([toCsv(rows, message)], { type: "text/csv;charset=utf-8" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function exportBatch() {
    if (!message.address.trim()) return setNote({ ok: false, text: "Add your postal address first: the law requires it in every email." });
    if (!window.confirm(`Export up to ${size} businesses? They are marked as contacted and will not be exported again for this campaign.`)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("admin_campaign_export", { p_campaign: CAMPAIGN, p_limit: size, p_city: city || null });
    setBusy(false);
    if (error) return setNote({ ok: false, text: `Export failed: ${error.message}` });
    const rows = (data ?? []) as Recipient[];
    if (rows.length === 0) return setNote({ ok: false, text: "No one left to export for this choice." });
    download(rows, `${CAMPAIGN}-${new Date().toISOString().slice(0, 10)}-${rows.length}.csv`);
    setNote({ ok: true, text: `${rows.length} businesses exported. Import the file into your sending tool.` });
    void counts.reload();
  }

  /** Everyone already exported who has not unsubscribed since, for a lost file or a follow-up. */
  async function exportAgain() {
    if (!message.address.trim()) return setNote({ ok: false, text: "Add your postal address first." });
    setBusy(true);
    const stopped = new Set<string>();
    const rows: Recipient[] = [];
    let failed = "";
    for (let from = 0; !failed; from += 1000) {
      const { data, error } = await supabase.from("email_suppressions").select("email").range(from, from + 999);
      if (error) failed = error.message;
      data?.forEach((s) => stopped.add((s as { email: string }).email));
      if ((data?.length ?? 0) < 1000) break;
    }
    for (let from = 0; !failed; from += 1000) {
      const { data, error } = await supabase.from("campaign_recipients").select("email,token,listings(business_name,city,slug)").eq("campaign", CAMPAIGN).order("exported_at").order("id").range(from, from + 999);
      if (error) failed = error.message;
      for (const r of (data ?? []) as unknown as { email: string; token: string; listings: { business_name: string; city: string; slug: string } | null }[]) {
        if (r.listings && !stopped.has(r.email)) rows.push({ email: r.email, token: r.token, ...r.listings });
      }
      if ((data?.length ?? 0) < 1000) break;
    }
    setBusy(false);
    if (failed) return setNote({ ok: false, text: `Export failed: ${failed}` });
    if (rows.length === 0) return setNote({ ok: false, text: "Nothing exported yet." });
    download(rows, `${CAMPAIGN}-already-sent-${rows.length}.csv`);
    setNote({ ok: true, text: `${rows.length} previously exported businesses downloaded (unsubscribed ones left out).` });
  }

  async function addStops() {
    const emails = stop.split(/[\s,;]+/).filter((e) => e.includes("@"));
    if (emails.length === 0) return;
    const { data, error } = await supabase.rpc("admin_suppress_emails", { p_emails: emails });
    if (error) return setNote({ ok: false, text: error.message });
    setStop("");
    setNote({ ok: true, text: `${data as number} added to the do-not-email list.` });
    void counts.reload();
  }

  const preview = render({ email: "owner@example.com", business_name: "Lone Star Air", city: city || "Austin", slug: "lone-star-air", token: "preview" }, message);

  return (
    <div>
      <PageTitle title="Campaigns" description="Announce the 15-day free Featured trial to businesses that have not claimed their listing. Download a batch here and send it with an outreach tool from a separate sending domain." />
      {counts.error && <p className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">Run <code>supabase/update-2026-11-30-campaign.sql</code> in the Supabase SQL Editor first.</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Waiting to be contacted" value={counts.data?.waiting.toLocaleString() ?? "…"} hint={city ? `In ${city}` : "One per email address"} />
        <StatCard label="Exported so far" value={counts.data?.exported.toLocaleString() ?? "…"} />
        <StatCard label="Do not email" value={counts.data?.unsubscribed.toLocaleString() ?? "…"} hint="Unsubscribed or added by you" />
      </div>

      {note && <p role="status" className={`mt-4 rounded-xl border p-3 text-sm ${note.ok ? "border-green-200 bg-green-50 text-green-900" : "border-orange-200 bg-orange-50 text-orange-900"}`}>{note.text}</p>}

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Panel title="Message">
          <label className="block text-sm font-semibold text-navy">Subject
            <input className={`${inputClass} mt-1`} value={message.subject} onChange={(e) => edit({ subject: e.target.value })} />
          </label>
          <label className="mt-3 block text-sm font-semibold text-navy">Email text
            <textarea className={`${inputClass} mt-1 font-normal`} rows={14} value={message.body} onChange={(e) => edit({ body: e.target.value })} />
          </label>
          <p className="mt-1 text-xs text-slate-500">You can use {"{{business_name}}, {{city}}, {{listing_link}}, {{signup_link}}"}. The footer with your address and the unsubscribe link is added for you.</p>
          <label className="mt-3 block text-sm font-semibold text-navy">Your business postal address (required)
            <input className={`${inputClass} mt-1`} value={message.address} onChange={(e) => edit({ address: e.target.value })} placeholder="Company name, street or PO box, city, state ZIP" />
          </label>
        </Panel>
        <Panel title="Preview">
          <p className="text-sm font-semibold text-navy">{preview.subject}</p>
          <pre className="mt-3 font-sans text-sm break-words whitespace-pre-wrap text-slate-700">{preview.body}</pre>
        </Panel>
      </div>

      <Panel title="Download a batch" className="mt-6">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold text-navy">City (empty for all)
            <input className={`${inputClass} mt-1`} value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className="text-sm font-semibold text-navy">Batch size
            <select className={`${inputClass} mt-1`} value={size} onChange={(e) => setSize(Number(e.target.value))}>
              {[25, 50, 100, 250, 500, 1000].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <Button onClick={exportBatch} disabled={busy}><Download className="size-4" aria-hidden /> Download next batch</Button>
          <button type="button" onClick={exportAgain} disabled={busy} className="text-sm font-semibold text-primary underline disabled:opacity-60">Download already exported again</button>
        </div>
        <p className="mt-3 text-xs text-slate-500">Start small (25 to 50 a day) and grow slowly, so your sending domain is not marked as spam.</p>
      </Panel>

      <Panel title="Do not email" className="mt-6">
        <p className="mb-2 text-sm text-slate-600">Paste addresses that replied &quot;stop&quot;, bounced or complained. The unsubscribe link adds people here by itself.</p>
        <textarea className={inputClass} rows={3} value={stop} onChange={(e) => setStop(e.target.value)} aria-label="Email addresses to stop" />
        <Button onClick={addStops} disabled={!stop.trim()} className="mt-2">Add to the list</Button>
      </Panel>
    </div>
  );
}
