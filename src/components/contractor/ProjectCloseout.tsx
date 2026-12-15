import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Circle, FileText, ImagePlus, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { shortDate, type Project, type ProjectMedia } from "@/lib/projects";
import { getSupabaseBrowser } from "@/lib/supabase";

const BUCKET = "project-media";
const MAX_BYTES = 10 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const NEEDS_SQL = "Run supabase/update-2026-12-15-closeout.sql in the Supabase SQL Editor first.";

type Phase = ProjectMedia["phase"];

/** The photos and report file of one job: load, add and remove. The files sit in a private bucket and are shown through short-lived links. */
function useMedia(p: Project, onSaved: () => void) {
  const [rows, setRows] = useState<ProjectMedia[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const sb = getSupabaseBrowser();
    const { data, error: e } = await sb.from("project_media").select("*").eq("project_id", p.id).order("created_at");
    if (e) { setError(`${e.message}. ${NEEDS_SQL}`); setRows([]); return; }
    const list = (data as ProjectMedia[] | null) ?? [];
    setRows(list);
    if (!list.length) { setUrls({}); return; }
    const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(list.map((r) => r.storage_path), 3600);
    const map: Record<string, string> = {};
    for (const s of signed ?? []) if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
    setUrls(map);
  }, [p.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  const upload = useCallback(async (phase: Phase, files: File[]) => {
    const sb = getSupabaseBrowser();
    setBusy(true);
    setError(null);
    let added = 0;
    for (const file of files) {
      const ext = EXT[file.type];
      if (!ext || (phase !== "report" && ext === "pdf")) { setError(`${file.name}: use a JPEG, PNG or WebP photo${phase === "report" ? " or a PDF" : ""}.`); continue; }
      if (file.size > MAX_BYTES) { setError(`${file.name} is over 10 MB. Choose a smaller file.`); continue; }
      const path = `${p.listing_id}/${p.id}/${phase}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) { setError(`${file.name}: ${up.error.message}. ${NEEDS_SQL}`); continue; }
      const { error: e } = await sb.rpc("add_project_media", { p_project: p.id, p_phase: phase, p_path: path, p_name: file.name, p_type: file.type, p_size: file.size, p_caption: null });
      if (e) { await sb.storage.from(BUCKET).remove([path]); setError(e.message); continue; }
      added++;
    }
    await load();
    if (added) onSaved(); // the first "before" photo moves the job to In progress by itself
    setBusy(false);
  }, [p.id, p.listing_id, load, onSaved]);

  const remove = useCallback(async (id: string) => {
    const sb = getSupabaseBrowser();
    setBusy(true);
    setError(null);
    const { data, error: e } = await sb.rpc("remove_project_media", { p_media: id });
    if (e) setError(e.message);
    else if (typeof data === "string") await sb.storage.from(BUCKET).remove([data]);
    await load();
    setBusy(false);
  }, [load]);

  return { rows, urls, error, busy, upload, remove };
}

function Check({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {done ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600" aria-hidden /> : <Circle className="size-4 shrink-0 text-slate-300" aria-hidden />}
      <span className={done ? "text-slate-700" : "font-medium text-navy"}>{children}</span>
    </li>
  );
}

function Gallery({ title, hint, phase, media, readOnly }: { title: string; hint: string; phase: Phase; media: ReturnType<typeof useMedia>; readOnly: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const mine = (media.rows ?? []).filter((r) => r.phase === phase);
  const accept = phase === "report" ? "image/jpeg,image/png,image/webp,application/pdf" : "image/jpeg,image/png,image/webp";
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="text-sm font-bold text-navy">{title} <span className="font-normal text-slate-500">({mine.length})</span></h3><p className="text-xs text-slate-500">{hint}</p></div>
        {!readOnly && (
          <>
            <input ref={input} type="file" accept={accept} multiple capture={undefined} className="sr-only" aria-label={`Add ${title.toLowerCase()}`}
              onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) void media.upload(phase, f); }} />
            <button type="button" disabled={media.busy} onClick={() => input.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-60">
              {media.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ImagePlus className="size-4" aria-hidden />} {phase === "report" ? "Add file" : "Add photos"}
            </button>
          </>
        )}
      </div>
      {mine.length === 0 ? <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-sm text-slate-500">Nothing here yet.</p> : (
        <ul className={phase === "report" ? "space-y-1.5" : "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"}>
          {mine.map((m) => {
            const url = media.urls[m.storage_path];
            const isPdf = m.content_type === "application/pdf";
            return (
              <li key={m.id} className="group relative">
                {phase === "report" || isPdf ? (
                  <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-primary hover:bg-slate-50"><FileText className="size-4 shrink-0" aria-hidden /><span className="truncate">{m.file_name ?? "Report"}</span></a>
                ) : (
                  <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${m.file_name ?? "photo"}`}>
                    {url ? <img src={url} alt={`${phase} photo`} loading="lazy" className="aspect-[4/3] w-full rounded-lg border border-slate-200 object-cover" /> : <span className="block aspect-[4/3] w-full rounded-lg bg-slate-100" />}
                  </a>
                )}
                {!readOnly && (
                  <button type="button" disabled={media.busy} onClick={() => void media.remove(m.id)} aria-label={`Remove ${m.file_name ?? "file"}`}
                    className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1.5 text-slate-500 shadow hover:text-red-700"><Trash2 className="size-3.5" aria-hidden /></button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The last step of a job: a written report plus before and after photos. Only this closes a job (the database refuses any other way). */
export default function ProjectCloseout({ p, onSaved }: { p: Project; onSaved: () => void }) {
  const media = useMedia(p, onSaved);
  const [summary, setSummary] = useState(p.completion_summary ?? "");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const rows = media.rows ?? [];
  const before = rows.filter((r) => r.phase === "before").length;
  const after = rows.filter((r) => r.phase === "after").length;
  const reportOk = summary.trim().length >= 20;
  const ready = reportOk && before > 0 && after > 0;
  const closed = p.status === "completed";
  const open = p.status === "awarded" || p.status === "in_progress";

  async function close() {
    setBusy(true);
    setMsg(null);
    const { error } = await getSupabaseBrowser().rpc("close_project", { p_project: p.id, p_summary: summary.trim(), p_completed_on: date });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    onSaved();
  }
  async function reopen() {
    setBusy(true);
    setMsg(null);
    const { error } = await getSupabaseBrowser().from("projects").update({ status: "in_progress" }).eq("id", p.id);
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    onSaved();
  }

  if (!closed && !open) {
    return <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Close-out opens when the job is <strong>Awarded</strong> or <strong>In progress</strong>. This job is {p.status.replace(/_/g, " ")}.</p>;
  }

  return (
    <div className="space-y-4">
      {closed ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="flex items-center gap-2 text-base font-bold text-navy"><CheckCircle2 className="size-5 text-emerald-600" aria-hidden /> Closed{p.completed_on ? ` on ${shortDate(p.completed_on)}` : ""}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{p.completion_summary}</p>
          <button type="button" disabled={busy} onClick={() => void reopen()} className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-navy hover:bg-slate-50"><RotateCcw className="size-4" aria-hidden /> Reopen job</button>
          <span role="status" className="ml-3 text-sm text-red-700">{msg}</span>
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-bold text-navy">Close out this job</h2>
          <p className="mt-0.5 text-sm text-slate-600">Add the proof of the finished work. When all three are done the job becomes Completed and its lead moves to Closed.</p>
          <ul className="mt-3 space-y-1.5">
            <Check done={before > 0}>At least one <strong>before</strong> photo</Check>
            <Check done={after > 0}>At least one <strong>after</strong> photo</Check>
            <Check done={reportOk}>A completion report (a couple of sentences or more)</Check>
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Gallery title="Before photos" hint="How the site or equipment looked before you started." phase="before" media={media} readOnly={closed} />
        <Gallery title="After photos" hint="The finished work." phase="after" media={media} readOnly={closed} />
      </div>
      <Gallery title="Report file" hint="Optional: a signed work order, inspection or test report (PDF or photo)." phase="report" media={media} readOnly={closed} />

      {!closed && (
        <form className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" onSubmit={(e) => { e.preventDefault(); if (ready) void close(); }}>
          <label className="block text-sm font-semibold text-navy" htmlFor="closeout-summary">Completion report</label>
          <p className="text-xs text-slate-500">What was done, the equipment installed or repaired, tests and readings, and anything the customer should know. Shown only to you.</p>
          <textarea id="closeout-summary" value={summary} onChange={(e) => setSummary(e.target.value)} rows={6} maxLength={4000} className={`${inputClass} mt-2`} placeholder="Installed a new 3-ton unit, tested airflow and refrigerant pressures, and walked the customer through the thermostat." />
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-xs font-semibold text-slate-600">Completed on
              <input type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className={`${inputClass} !py-1.5 !text-sm mt-1 block`} />
            </label>
            <Button type="submit" disabled={!ready || busy || media.busy} className="!rounded-full !px-6 !py-2 text-sm">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Close out job</Button>
            <span role="status" className="text-sm text-red-700">{msg}</span>
          </div>
          {!ready && <p className="mt-2 text-xs text-slate-500">The button turns on when the checklist above is complete.</p>}
        </form>
      )}
      {media.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{media.error}</p>}
    </div>
  );
}
