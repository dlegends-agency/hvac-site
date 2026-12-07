import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Send, Star, Trash2, Upload, UserPlus } from "lucide-react";
import { PageTitle, Panel } from "@/components/admin/widgets";
import { Button, buttonClass } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { useLiveQuery } from "@/lib/admin-hooks";
import { isFeatured } from "@/lib/plans";
import { DEFAULT_REVIEW, PLACEHOLDERS, readCustomerCsv, reviewLink, type ImportRow } from "@/lib/review-requests";
import { getSupabaseBrowser } from "@/lib/supabase";
import { useContractor } from "./context";

interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: "manual" | "import" | "project";
  marketing_ok: boolean;
  sms_consent_at: string | null;
  last_job_on: string | null;
}
interface Settings {
  auto_request: boolean;
  delay_hours: number;
  use_email: boolean;
  use_sms: boolean;
  email_subject: string | null;
  email_body: string | null;
  sms_body: string | null;
  reminder: boolean;
  reminder_days: number;
}
interface Message {
  id: string;
  kind: "review" | "reminder" | "campaign";
  channel: "email" | "sms";
  status: "queued" | "sending" | "sent" | "failed" | "skipped" | "cancelled";
  send_after: string;
  sent_at: string | null;
  clicked_at: string | null;
  error: string | null;
  contractor_customers: { name: string } | null;
  contractor_campaigns: { name: string } | null;
}
type Note = { ok: boolean; text: string };
type Tab = "customers" | "automation" | "history";

const DEFAULTS: Settings = { auto_request: false, delay_hours: 24, use_email: true, use_sms: false, email_subject: null, email_body: null, sms_body: null, reminder: false, reminder_days: 4 };
const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const check = "mt-0.5 size-4 shrink-0 accent-primary";
const small = "!rounded-full !px-4 !py-1.5 text-sm";
/** Database messages written for the contractor are shown; anything else becomes a plain sentence. */
const friendly = (message: string | undefined) => (message && !/violates|syntax|permission denied|schema cache|function public/i.test(message) ? message : "Could not save that. Please try again.");

export default function ContractorCustomers() {
  const { listing } = useContractor();
  const supabase = getSupabaseBrowser();
  const [tab, setTab] = useState<Tab>("customers");
  const [note, setNote] = useState<Note | null>(null);
  const [channels, setChannels] = useState<{ email: boolean; sms: boolean } | null>(null);
  const paid = listing ? isFeatured(listing) : false;

  const customers = useLiveQuery<Customer[]>([], () => supabase.from("contractor_customers").select("*").order("created_at", { ascending: false }).limit(1000), { key: "my-customers", intervalMs: null });
  const usage = useLiveQuery<{ email_used: number; email_limit: number; sms_used: number; sms_limit: number } | null>(null, () => supabase.rpc("my_message_usage"), { key: "my-message-usage", intervalMs: 60_000 });

  useEffect(() => {
    fetch("/api/reviews/send")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { email?: boolean; sms?: boolean } | null) => j && typeof j.email === "boolean" && setChannels({ email: j.email, sms: Boolean(j.sms) }))
      .catch(() => {});
  }, []);

  if (!listing || !paid) {
    return (
      <>
        <PageTitle title="Review Requests" />
        <Panel title={listing ? "Part of the Featured plan" : "Not connected yet"}>
          <p className="text-sm text-slate-700">Ask customers for Google reviews automatically after a job, and send your past customers emails and texts.</p>
          <Link to={listing ? "/contractor/billing" : "/contractor"} className={buttonClass("primary", "mt-4 !rounded-full")}>{listing ? "See plans" : "Connect your business"}</Link>
        </Panel>
      </>
    );
  }

  const done = (n: Note) => {
    setNote(n);
    if (n.ok) {
      void customers.reload();
      void usage.reload();
    }
  };
  const u = usage.data;

  return (
    <>
      <PageTitle title="Review Requests" description="Ask customers for a Google review after a job, and stay in touch with past customers.">
        {u && <p className="text-xs text-slate-500">This month: {u.email_used}/{u.email_limit} emails · {u.sms_used}/{u.sms_limit} texts</p>}
      </PageTitle>

      {customers.error && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">This feature is not switched on yet. Site owner: run supabase/update-2026-12-07-review-requests.sql in the Supabase SQL Editor.</p>}
      {!reviewLink(listing) && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Review requests need your Google listing. <Link to="/contractor/reviews" className="font-semibold underline">Connect it first</Link>.</p>}
      {channels && !channels.sms && <p className="mb-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700">Text messaging is not switched on for this site yet, so texts will not be sent. Email works{channels.email ? "" : " once the site's email is set up"}.</p>}
      {note && <p role="status" className={`mb-4 rounded-xl border p-3 text-sm ${note.ok ? "border-green-200 bg-green-50 text-green-900" : "border-red-200 bg-red-50 text-red-800"}`}>{note.text}</p>}

      <div className="mb-5 flex flex-wrap gap-2" role="tablist">
        {(["customers", "automation", "history"] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setNote(null); }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t ? "border-primary bg-primary text-white" : "border-slate-300 bg-white text-slate-700"}`}>
            {t === "customers" ? `Customers (${customers.data.length})` : t === "automation" ? "Automation and messages" : "History"}
          </button>
        ))}
      </div>

      {tab === "customers" && <Customers customers={customers.data} done={done} />}
      {tab === "automation" && <Automation done={done} />}
      {tab === "history" && <History done={done} />}
    </>
  );
}

function Customers({ customers, done }: { customers: Customer[]; done: (n: Note) => void }) {
  const supabase = getSupabaseBrowser();
  const [form, setForm] = useState<Customer | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [composing, setComposing] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const q = search.trim().toLowerCase();
  const shown = customers.filter((c) => !q || `${c.name} ${c.email ?? ""} ${c.phone ?? ""}`.toLowerCase().includes(q));
  const chosen = customers.filter((c) => picked.has(c.id));
  const allShown = shown.length > 0 && shown.every((c) => picked.has(c.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function ask(ids: string[]) {
    setBusy(true);
    const { data, error } = await supabase.rpc("request_review", { p_customers: ids });
    setBusy(false);
    if (error) return done({ ok: false, text: friendly(error.message) });
    const r = data as { queued: number; skipped: number };
    done(r.queued > 0
      ? { ok: true, text: `Review request queued for ${r.queued} ${r.queued === 1 ? "customer" : "customers"}.${r.skipped ? ` ${r.skipped} skipped (asked in the last 90 days, opted out, no consent, or limit reached).` : ""}` }
      : { ok: false, text: "Nothing was sent: asked in the last 90 days, opted out, no consent for the chosen channel, or your monthly limit is used up." });
  }

  async function remove(c: Customer) {
    if (!window.confirm(`Delete ${c.name}? Their message history is deleted too.`)) return;
    const { error } = await supabase.from("contractor_customers").delete().eq("id", c.id);
    setPicked((p) => { const n = new Set(p); n.delete(c.id); return n; });
    done(error ? { ok: false, text: "Could not delete that customer." } : { ok: true, text: "Customer deleted." });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => { setForm("new"); setImporting(false); }} className={small}><UserPlus className="size-4" aria-hidden /> Add customer</Button>
        <Button variant="secondary" onClick={() => { setImporting(!importing); setForm(null); }} className={small}><Upload className="size-4" aria-hidden /> Import CSV</Button>
        <input aria-label="Search customers" className={`${inputClass} !w-auto !py-1.5 text-sm`} placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {form && <CustomerForm key={form === "new" ? "new" : form.id} customer={form === "new" ? null : form} close={() => setForm(null)} done={done} />}
      {importing && <ImportPanel close={() => setImporting(false)} done={done} />}

      {chosen.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3">
          <span className="text-sm font-semibold text-navy">{chosen.length} chosen</span>
          <Button onClick={() => ask(chosen.map((c) => c.id))} disabled={busy} className={small}><Star className="size-4" aria-hidden /> Ask for a review</Button>
          <Button variant="secondary" onClick={() => setComposing(true)} className={small}><Send className="size-4" aria-hidden /> Write a campaign</Button>
        </div>
      )}
      {composing && chosen.length > 0 && <Composer chosen={chosen} close={() => setComposing(false)} done={done} />}

      <Panel title="Your customers">
        {customers.length === 0 ? (
          <p className="text-sm text-slate-600">No customers yet. Add one, import a list, or mark a project completed and its client appears here.</p>
        ) : (
          <>
            <label className="mb-2 flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" className={check} checked={allShown} onChange={() => setPicked(allShown ? new Set() : new Set(shown.map((c) => c.id)))} /> Select all shown
            </label>
            <ul className="divide-y divide-slate-100">
              {shown.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                  <input type="checkbox" className={check} aria-label={`Choose ${c.name}`} checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-navy">{c.name}</p>
                    <p className="text-xs break-all text-slate-600">{[c.email, c.phone].filter(Boolean).join(" · ")}</p>
                    <p className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
                      {c.phone && <span className={`rounded-full px-2 py-0.5 ${c.sms_consent_at ? "bg-green-50 text-green-800" : "bg-slate-100 text-slate-600"}`}>{c.sms_consent_at ? "Texts OK" : "No text consent"}</span>}
                      {!c.marketing_ok && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">Review requests only</span>}
                      {c.last_job_on && <span className="text-slate-500">Job completed {new Date(`${c.last_job_on}T12:00:00`).toLocaleDateString("en-US")}</span>}
                    </p>
                  </div>
                  <button type="button" onClick={() => ask([c.id])} disabled={busy} className="text-xs font-semibold text-primary hover:underline disabled:opacity-60">Ask for review</button>
                  <button type="button" onClick={() => setForm(c)} aria-label={`Edit ${c.name}`} className="text-slate-500 hover:text-navy"><Pencil className="size-4" /></button>
                  <button type="button" onClick={() => remove(c)} aria-label={`Delete ${c.name}`} className="text-slate-500 hover:text-red-700"><Trash2 className="size-4" /></button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}

function CustomerForm({ customer, close, done }: { customer: Customer | null; close: () => void; done: (n: Note) => void }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { error } = await getSupabaseBrowser().rpc("save_customer", {
      p_id: customer?.id ?? null, p_name: String(f.get("name")), p_email: String(f.get("email")), p_phone: String(f.get("phone")),
      p_sms: f.get("sms") === "on", p_marketing: f.get("marketing") === "on",
    });
    setBusy(false);
    if (error) return done({ ok: false, text: friendly(error.message) });
    done({ ok: true, text: "Customer saved." });
    close();
  }
  return (
    <Panel title={customer ? "Edit customer" : "Add customer"}>
      <form onSubmit={submit} data-clarity-mask="True" className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="c-name" label="Name">{(a) => <input id="c-name" name="name" required maxLength={120} defaultValue={customer?.name} className={inputClass} {...a} />}</Field>
          <Field id="c-email" label="Email" optional>{(a) => <input id="c-email" name="email" type="email" maxLength={200} defaultValue={customer?.email ?? ""} className={inputClass} {...a} />}</Field>
          <Field id="c-phone" label="Mobile phone" optional>{(a) => <input id="c-phone" name="phone" type="tel" maxLength={30} defaultValue={customer?.phone ?? ""} className={inputClass} {...a} />}</Field>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" name="sms" className={check} defaultChecked={Boolean(customer?.sms_consent_at)} /> This customer agreed to receive text messages from my business.</label>
        <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" name="marketing" className={check} defaultChecked={customer?.marketing_ok ?? true} /> This customer may receive offers and campaigns, not only review requests.</label>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy} className={small}>Save</Button>
          <Button variant="ghost" onClick={close} className={small}>Cancel</Button>
        </div>
      </form>
    </Panel>
  );
}

function ImportPanel({ close, done }: { close: () => void; done: (n: Note) => void }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [sms, setSms] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!rows) return;
    setBusy(true);
    const { data, error } = await getSupabaseBrowser().rpc("import_customers", { p_rows: rows, p_marketing: true, p_sms: sms });
    setBusy(false);
    if (error) return done({ ok: false, text: friendly(error.message) });
    const r = data as { saved: number; skipped: number };
    done({ ok: true, text: `${r.saved} customers saved.${r.skipped ? ` ${r.skipped} skipped (no usable email or US phone).` : ""}` });
    close();
  }

  return (
    <Panel title="Import customers from a CSV file">
      <p className="text-sm text-slate-600">The first line names the columns: name, email, phone. Up to 1,000 rows.</p>
      <input type="file" accept=".csv,text/csv" aria-label="CSV file" className="mt-3 block text-sm"
        onChange={(e) => { const file = e.target.files?.[0]; if (file) void file.text().then((t) => setRows(readCustomerCsv(t).slice(0, 1000))); }} />
      {rows && <p className="mt-2 text-sm font-medium text-navy">{rows.length > 0 ? `${rows.length} rows found.` : "No rows found. Check that the first line has an email or phone column."}</p>}
      <label className="mt-3 flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className={check} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> These are my own customers, who gave me their contact details. This is not a bought or collected list.</label>
      <label className="mt-2 flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className={check} checked={sms} onChange={(e) => setSms(e.target.checked)} /> Every phone number here belongs to someone who agreed to receive texts from my business.</label>
      <div className="mt-3 flex gap-2">
        <Button onClick={run} disabled={busy || !agreed || !rows?.length} className={small}>Import</Button>
        <Button variant="ghost" onClick={close} className={small}>Cancel</Button>
      </div>
    </Panel>
  );
}

function Composer({ chosen, close, done }: { chosen: Customer[]; close: () => void; done: (n: Note) => void }) {
  const [channel, setChannel] = useState<"email" | "sms">("email");
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("Hi {{first_name}},\n\n");
  const [at, setAt] = useState("");
  const [busy, setBusy] = useState(false);
  const eligible = chosen.filter((c) => c.marketing_ok && (channel === "email" ? c.email : c.phone && c.sms_consent_at)).length;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(`${at ? "Schedule" : "Send"} this ${channel === "email" ? "email" : "text"} to ${eligible} ${eligible === 1 ? "customer" : "customers"}?`)) return;
    setBusy(true);
    const { data, error } = await getSupabaseBrowser().rpc("queue_campaign", {
      p_name: name, p_channel: channel, p_subject: subject, p_body: body, p_customers: chosen.map((c) => c.id), p_send_at: at ? new Date(at).toISOString() : null,
    });
    setBusy(false);
    if (error) return done({ ok: false, text: friendly(error.message) });
    const r = data as { queued: number; skipped: number };
    done({ ok: true, text: `Campaign queued for ${r.queued} ${r.queued === 1 ? "customer" : "customers"}.${r.skipped ? ` ${r.skipped} skipped.` : ""}` });
    close();
  }

  return (
    <Panel title="New campaign">
      <form onSubmit={send} className="space-y-3">
        <div className="flex gap-4 text-sm">
          {(["email", "sms"] as const).map((c) => (
            <label key={c} className="flex items-center gap-2"><input type="radio" name="channel" className="accent-primary" checked={channel === c} onChange={() => setChannel(c)} /> {c === "email" ? "Email" : "Text message"}</label>
          ))}
        </div>
        <p className="text-sm text-slate-600">{eligible} of {chosen.length} chosen customers can receive this. Texts go only to customers marked &quot;Texts OK&quot;.</p>
        <Field id="m-name" label="Campaign name" hint="Only you see this.">{(a) => <input id="m-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Spring AC tune-up" className={inputClass} {...a} />}</Field>
        {channel === "email" && <Field id="m-subject" label="Subject">{(a) => <input id="m-subject" required maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} {...a} />}</Field>}
        <Field id="m-body" label="Message" hint={`You can use ${PLACEHOLDERS.join(", ")}.${channel === "sms" ? ` ${body.length}/300. Your business name and "Reply STOP to opt out" are added.` : " An unsubscribe link and your address are added."}`}>
          {(a) => <textarea id="m-body" required rows={channel === "sms" ? 3 : 7} maxLength={channel === "sms" ? 300 : 2000} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} {...a} />}
        </Field>
        <Field id="m-at" label="Send at" optional hint="Leave empty to send now.">{(a) => <input id="m-at" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={inputClass} {...a} />}</Field>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || eligible === 0} className={small}>{at ? "Schedule" : "Send"}</Button>
          <Button variant="ghost" onClick={close} className={small}>Cancel</Button>
        </div>
      </form>
    </Panel>
  );
}

function Automation({ done }: { done: (n: Note) => void }) {
  const q = useLiveQuery<Settings | null>(null, () => getSupabaseBrowser().from("review_settings").select("*").maybeSingle(), { key: "my-review-settings", intervalMs: null });
  if (q.loading) return <p className="text-sm text-slate-500">Loading…</p>;
  return <SettingsForm initial={q.data ?? DEFAULTS} done={done} />;
}

function SettingsForm({ initial, done }: { initial: Settings; done: (n: Note) => void }) {
  const [s, setS] = useState<Settings>({
    ...initial,
    email_subject: initial.email_subject ?? DEFAULT_REVIEW.email_subject,
    email_body: initial.email_body ?? DEFAULT_REVIEW.email_body,
    sms_body: initial.sms_body ?? DEFAULT_REVIEW.sms_body,
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));
  const box = (k: "auto_request" | "use_email" | "use_sms" | "reminder", label: string) => (
    <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" className={check} checked={s[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>
  );

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await getSupabaseBrowser().rpc("save_review_settings", { p: s });
    setBusy(false);
    done(error ? { ok: false, text: friendly(error.message) } : { ok: true, text: "Settings saved." });
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <Panel title="Automatic review requests">
        <div className="space-y-3">
          {box("auto_request", "Ask for a review automatically when I mark a project completed.")}
          <Field id="s-delay" label="Send it">
            {(a) => (
              <select id="s-delay" value={s.delay_hours} onChange={(e) => set("delay_hours", Number(e.target.value))} className={`${inputClass} sm:max-w-xs`} {...a}>
                {[[0, "Right away"], [2, "2 hours later"], [24, "The next day"], [72, "3 days later"], [168, "A week later"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
          </Field>
          {box("use_email", "By email")}
          {box("use_sms", "By text message (only to customers who agreed to texts)")}
          {box("reminder", "Send one reminder if they have not opened the link")}
          {s.reminder && <Field id="s-days" label="Days before the reminder">{(a) => <input id="s-days" type="number" min={2} max={14} value={s.reminder_days} onChange={(e) => set("reminder_days", Number(e.target.value))} className={`${inputClass} sm:max-w-[8rem]`} {...a} />}</Field>}
        </div>
      </Panel>

      <Panel title="What the request says">
        <div className="space-y-3">
          <p className="text-sm text-slate-600">You can use {PLACEHOLDERS.join(", ")}. The review link is added if you leave it out.</p>
          <Field id="s-subject" label="Email subject">{(a) => <input id="s-subject" maxLength={150} value={s.email_subject ?? ""} onChange={(e) => set("email_subject", e.target.value)} className={inputClass} {...a} />}</Field>
          <Field id="s-email" label="Email message">{(a) => <textarea id="s-email" rows={8} maxLength={2000} value={s.email_body ?? ""} onChange={(e) => set("email_body", e.target.value)} className={inputClass} {...a} />}</Field>
          <Field id="s-sms" label="Text message" hint={`${(s.sms_body ?? "").length}/300`}>{(a) => <textarea id="s-sms" rows={3} maxLength={300} value={s.sms_body ?? ""} onChange={(e) => set("sms_body", e.target.value)} className={inputClass} {...a} />}</Field>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">Google does not allow offering anything in return for a review, asking for a good review only, or asking only happy customers. Breaking this can get your reviews removed.</p>
        </div>
      </Panel>
      <Button type="submit" disabled={busy} className="!rounded-full px-6">Save</Button>
    </form>
  );
}

function History({ done }: { done: (n: Note) => void }) {
  const supabase = getSupabaseBrowser();
  const q = useLiveQuery<Message[]>([], () => supabase.from("outbound_messages").select("*, contractor_customers(name), contractor_campaigns(name)").order("created_at", { ascending: false }).limit(200), { key: "my-outbound", intervalMs: 30_000 });
  const queued = q.data.filter((m) => m.status === "queued");

  async function cancel(ids: string[]) {
    const { error } = await supabase.rpc("cancel_messages", { p_ids: ids });
    done(error ? { ok: false, text: friendly(error.message) } : { ok: true, text: "Cancelled." });
    void q.reload();
  }
  const label = (m: Message) => (m.kind === "campaign" ? (m.contractor_campaigns?.name ?? "Campaign") : m.kind === "reminder" ? "Review reminder" : "Review request");
  const status = (m: Message) =>
    m.clicked_at ? "Link opened" : m.status === "queued" ? `Scheduled for ${when(m.send_after)}` : m.status === "sent" && m.sent_at ? `Sent ${when(m.sent_at)}` : { sending: "Sending", failed: "Failed", skipped: "Not sent", cancelled: "Cancelled", sent: "Sent", queued: "Scheduled" }[m.status];

  return (
    <Panel title="Messages">
      {queued.length > 1 && <button type="button" onClick={() => window.confirm(`Cancel all ${queued.length} scheduled messages?`) && void cancel(queued.map((m) => m.id))} className="mb-3 text-xs font-semibold text-red-700 hover:underline">Cancel all scheduled</button>}
      {q.data.length === 0 ? <p className="text-sm text-slate-600">Nothing sent yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {q.data.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold text-navy">{m.contractor_customers?.name} <span className="font-normal text-slate-500">· {label(m)} · {m.channel === "sms" ? "Text" : "Email"}</span></p>
                {m.error && m.status !== "sent" && <p className="text-xs text-slate-500">{m.error}</p>}
              </div>
              <span className="flex items-center gap-3">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${m.clicked_at || m.status === "sent" ? "bg-green-50 text-green-800" : m.status === "failed" ? "bg-red-50 text-red-800" : "bg-slate-100 text-slate-700"}`}>{status(m)}</span>
                {m.status === "queued" && <button type="button" onClick={() => cancel([m.id])} className="text-xs font-semibold text-primary hover:underline">Cancel</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500">&quot;Sent&quot; means the email or text service accepted it. Google does not tell us who wrote a review.</p>
    </Panel>
  );
}
