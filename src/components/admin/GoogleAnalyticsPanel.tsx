import { useLiveQuery } from "@/lib/admin-hooks";
import { CLARITY_ID } from "@/lib/clarity";
import { getSupabaseBrowser } from "@/lib/supabase";
import { BarList, DailyChart, Panel, StatCard } from "./widgets";

type Pairs = [string, number][];
interface Ga {
  configured?: boolean; missing?: string[]; error?: string; activeNow: number;
  totals: { users: number; sessions: number; views: number; avgSeconds: number; engagement: number };
  byDay: { date: string; users: number; views: number }[];
  pages: Pairs; channels: Pairs; cities: Pairs; devices: Pairs; sources: Pairs; events: Pairs;
}

const link = "font-semibold text-primary underline";

/** Admin > Analytics: the numbers Google Analytics itself recorded, and where to open the heatmaps. */
export function GoogleAnalyticsPanel({ days }: { days: number }) {
  const q = useLiveQuery<Ga | null>(null, async () => {
    const { data } = await getSupabaseBrowser().auth.getSession();
    const res = await fetch("/api/analytics/google", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ days }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    return { data: body ?? { error: "Google Analytics data is only available on the deployed site." }, error: null };
  }, { key: `ga-${days}`, intervalMs: 120_000 });
  const ga = q.data;

  return (
    <section className="mb-8 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-navy">Google Analytics</h2>
        <p className="text-sm text-slate-600">
          <a className={link} href="https://analytics.google.com/" target="_blank" rel="noopener noreferrer">Open Google Analytics</a>
          {" · "}
          {CLARITY_ID
            ? <a className={link} href={`https://clarity.microsoft.com/projects/view/${CLARITY_ID}/heatmaps`} target="_blank" rel="noopener noreferrer">Open heatmaps</a>
            : <>Heatmaps are off: set <code>VITE_CLARITY_ID</code> (Microsoft Clarity project id) and redeploy.</>}
        </p>
      </div>
      {!ga ? <p className="text-sm text-slate-600">Loading…</p>
        : ga.configured === false ? (
          <p className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
            Connect your Google Analytics: add <code>{ga.missing?.join(", ")}</code> in Cloudflare Pages &gt; Settings &gt; Variables and secrets, then redeploy.
          </p>
        ) : ga.error || !ga.totals ? <p className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">{ga.error ?? "No data."}</p> : (
          <>
            <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
              <StatCard label="On the site now" value={ga.activeNow} hint="Last 30 minutes" />
              <StatCard label="Users" value={ga.totals.users.toLocaleString()} />
              <StatCard label="Sessions" value={ga.totals.sessions.toLocaleString()} />
              <StatCard label="Page views" value={ga.totals.views.toLocaleString()} />
              <StatCard label="Avg. session" value={`${Math.floor(ga.totals.avgSeconds / 60)}m ${ga.totals.avgSeconds % 60}s`} />
              <StatCard label="Engagement rate" value={`${(ga.totals.engagement * 100).toFixed(0)}%`} />
            </div>
            <Panel title="Users per day">
              {ga.byDay.length === 0 ? <p className="text-sm text-slate-600">No visits recorded in this period yet.</p>
                : <DailyChart data={ga.byDay.map((d) => ({ date: `${d.date.slice(0, 4)}-${d.date.slice(4, 6)}-${d.date.slice(6)}`, value: d.users }))} label="Users per day" />}
            </Panel>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {([["Top pages", ga.pages], ["Channels", ga.channels], ["Sources", ga.sources], ["Cities", ga.cities], ["Devices", ga.devices], ["Events", ga.events]] as const).map(([title, list]) => (
                <Panel key={title} title={title}><BarList rows={list} /></Panel>
              ))}
            </div>
          </>
        )}
    </section>
  );
}
