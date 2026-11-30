// Microsoft Clarity: click and scroll heatmaps and session replays, viewed at clarity.microsoft.com. The project id is public (it is in every page that uses it); VITE_CLARITY_ID overrides it.
// Only on the live domain, never recording the signed-in areas (customer details); public forms carry data-clarity-mask.
export const CLARITY_ID = ((import.meta.env.VITE_CLARITY_ID as string | undefined) || "zlq9jykub5").replace(/[^a-z0-9]/gi, "");
const PRIVATE = /^\/(admin|contractor|account|unsubscribe)(\/|$)/;

type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] };
let loaded = false;
let stopped = false;

/** Call on every route change: loads on the first public page, pauses recording on private ones. */
export function syncHeatmap(pathname: string) {
  if (!CLARITY_ID || location.hostname !== "texashvacnetwork.com") return;
  const w = window as typeof window & { clarity?: Clarity };
  if (PRIVATE.test(pathname)) {
    if (loaded && !stopped) { w.clarity?.("stop"); stopped = true; }
    return;
  }
  if (!loaded) {
    loaded = true;
    const queue: Clarity = w.clarity ?? Object.assign((...args: unknown[]) => { (queue.q ??= []).push(args); }, {} as { q?: unknown[][] });
    w.clarity = queue;
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${CLARITY_ID}`;
    document.head.appendChild(script);
  } else if (stopped) {
    w.clarity?.("start");
    stopped = false;
  }
}
