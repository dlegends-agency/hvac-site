import { useState } from "react";
import { AlertTriangle, CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { callApi } from "./api";

export interface BriefData {
  summary: string;
  fit: "strong" | "possible" | "weak";
  fit_reasons: string[];
  concerns: string[];
  checklist: { text: string; stated: boolean }[];
  next_step: string;
}
interface Reply { brief?: BriefData; created_at?: string; cached?: boolean; upgrade?: boolean }

const FIT: Record<BriefData["fit"], { label: string; style: string }> = {
  strong: { label: "Strong fit", style: "bg-green-100 text-green-900" },
  possible: { label: "Possible fit", style: "bg-amber-100 text-amber-900" },
  weak: { label: "Weak fit", style: "bg-slate-200 text-slate-700" },
};

/**
 * The AI brief of one building permit or government bid: what it is in plain words, whether it fits this business, what to line up and the next step.
 * It is for Featured and Premium businesses; the server saves each brief, so opening it again is free. The AI only reads, it never sends or saves anything else.
 */
export function AiBrief({ kind, id, paid }: { kind: "permit" | "bid"; id: string; paid: boolean }) {
  const [brief, setBrief] = useState<BriefData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState(false);

  async function run(refresh = false) {
    setBusy(true);
    setError(null);
    const res = await callApi<Reply>("/api/opportunities/brief", { kind, id, refresh });
    setBusy(false);
    if (res.status === 200 && res.data.brief) return setBrief(res.data.brief);
    if (res.data.upgrade || res.status === 403) setUpgrade(true);
    setError(res.status === 501 ? "The AI is not switched on for this site yet." : res.status === 429 ? (res.error ?? "Daily AI limit reached. Try again tomorrow.") : res.error === "network" ? "Could not reach the server. Check your connection." : (res.error ?? "The brief could not be written. Please try again."));
  }

  if (!paid) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
        <Sparkles className="size-4 text-primary" aria-hidden /> The AI brief (plain-language summary, fit and what to line up) is part of the Featured plan.
        <Link to="/contractor/billing" className="font-semibold text-primary hover:underline">See plans</Link>
      </p>
    );
  }
  if (!brief) {
    return (
      <div>
        <button type="button" disabled={busy} onClick={() => void run()} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white hover:bg-primary/90 disabled:opacity-60">
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />} {busy ? "Reading it…" : "Get the AI brief"}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}{upgrade && <> <Link to="/contractor/billing" className="font-semibold underline">See plans</Link></>}</p>}
      </div>
    );
  }
  const fit = FIT[brief.fit];
  return (
    <div className="space-y-3 text-sm text-slate-800">
      <p className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${fit.style}`}>{fit.label}</span><span className="text-xs text-slate-500">Written by AI from the notice and your profile. Check it before you rely on it.</span></p>
      <p>{brief.summary}</p>
      {brief.fit_reasons.length > 0 && <ul className="list-disc space-y-0.5 pl-5">{brief.fit_reasons.map((t) => <li key={t}>{t}</li>)}</ul>}
      {brief.concerns.length > 0 && (
        <div className="rounded-lg bg-amber-50 p-2.5">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-amber-900"><AlertTriangle className="size-3.5" aria-hidden /> Watch out for</p>
          <ul className="list-disc space-y-0.5 pl-5 text-amber-950">{brief.concerns.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {brief.checklist.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-bold tracking-wide text-slate-500 uppercase">What to line up</p>
          <ul className="space-y-1">
            {brief.checklist.map((c) => (
              <li key={c.text} className="flex items-start gap-2">
                {c.stated ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden /> : <Circle className="mt-0.5 size-4 shrink-0 text-slate-300" aria-hidden />}
                <span>{c.text} <span className="text-xs text-slate-500">{c.stated ? "(stated in the notice)" : "(typical, not stated)"}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="rounded-lg bg-blue-50 p-2.5 font-semibold text-navy">Next: {brief.next_step}</p>
      <button type="button" disabled={busy} onClick={() => void run(true)} className="text-xs font-semibold text-primary hover:underline disabled:opacity-60">{busy ? "Rewriting…" : "Rewrite the brief"}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
