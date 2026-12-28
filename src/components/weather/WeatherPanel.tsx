// 7-day NWS forecast strip + freeze/heat alert banner for the location pages.
// Deliberately plain markup and site tokens only, so the look is easy to restyle. Data and wording rules live in src/lib/weather.ts.
import { useEffect, useState } from "react";
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Sun, Wind, type LucideIcon } from "lucide-react";
import type { ServiceLocation } from "@/config/locations";
import type { HvacIssue } from "@/config/services";
import { LEAD_FORM_ID, openLeadForm } from "@/lib/lead-events";
import { NWS_CREDIT, PREP_CHECKLISTS, toDays, untilLabel, type ForecastDay, type WeatherAlert, type WeatherData } from "@/lib/weather";

/** Fetches our cached /api/weather (never NWS directly). Renders nothing while loading or if anything fails. */
export function WeatherPanel({ location }: { location: ServiceLocation }) {
  const [data, setData] = useState<WeatherData | null>(null);
  useEffect(() => {
    if (!location.weather) return;
    let live = true;
    fetch(`/api/weather?loc=${encodeURIComponent(location.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: WeatherData | null) => live && setData(d && Array.isArray(d.forecast) ? d : null))
      .catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [location.slug, location.weather]);
  return <WeatherView data={data} />;
}

export function WeatherView({ data }: { data: WeatherData | null }) {
  if (!data || (!data.alert && data.forecast.length === 0)) return null;
  const days = toDays(data.forecast);
  return (
    <section aria-labelledby="weather-heading" className="bg-white py-10">
      <div className="mx-auto max-w-site px-4 sm:px-6">
        {data.alert && <AlertBanner alert={data.alert} place={data.place} />}
        {days.length > 0 && (
          <>
            <h2 id="weather-heading" className="text-xl font-bold text-navy">7-day forecast for {data.label}</h2>
            <Forecast days={days} />
          </>
        )}
        {days.length === 0 && <h2 id="weather-heading" className="sr-only">Weather for {data.label}</h2>}
        <p className="mt-3 text-xs text-slate-600">
          {NWS_CREDIT}. <a href="https://www.weather.gov/" className="underline hover:text-navy" rel="noopener">weather.gov</a>
        </p>
      </div>
    </section>
  );
}

/** Picks an icon from the NWS wording. "Sunny then Slight Chance Showers" is drawn as what it starts as. */
function weatherIcon(text: string, night: boolean): { Icon: LucideIcon; color: string } {
  const t = text.split(/ then /i)[0].toLowerCase();
  if (/thunder/.test(t)) return { Icon: CloudLightning, color: "text-violet-500" };
  if (/snow|sleet|freezing|\bice\b|flurr|blizzard/.test(t)) return { Icon: CloudSnow, color: "text-sky-400" };
  if (/rain|shower|drizzle/.test(t)) return { Icon: CloudRain, color: "text-blue-500" };
  if (/fog|haze|smoke|mist/.test(t)) return { Icon: CloudFog, color: "text-slate-400" };
  const partly = night ? { Icon: CloudMoon, color: "text-indigo-400" } : { Icon: CloudSun, color: "text-amber-500" };
  if (/partly|mostly sunny|mostly clear/.test(t)) return partly;
  if (/cloud|overcast/.test(t)) return { Icon: Cloud, color: "text-slate-400" };
  if (/sunny|clear|hot/.test(t)) return night ? { Icon: Moon, color: "text-indigo-400" } : { Icon: Sun, color: "text-amber-500" };
  if (/wind|breezy|blustery/.test(t)) return { Icon: Wind, color: "text-teal-500" };
  return partly;
}

const deg = (t: number | null) => (t === null ? "–" : `${t}°`);

/** Weather-app layout: a large card for the first day, then one row (phone) or column (desktop) per following day. */
function Forecast({ days }: { days: ForecastDay[] }) {
  const [today, ...rest] = days;
  const night = today.high === null;
  const { Icon: TodayIcon } = weatherIcon(today.shortForecast, night);
  // Shared scale so the temperature bars are comparable across the week.
  const temps = days.flatMap((d) => [d.high, d.low]).filter((t): t is number => t !== null);
  const min = Math.min(...temps);
  const span = Math.max(...temps) - min || 1;

  return (
    <div className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-surface">
      <div className={`flex flex-wrap items-center justify-between gap-6 p-6 text-white sm:p-8 ${night ? "bg-gradient-to-br from-navy to-indigo-800" : "bg-gradient-to-br from-primary-dark to-sky-700"}`}>
        <div className="flex items-center gap-5">
          <TodayIcon aria-hidden className="size-20 shrink-0 sm:size-24" strokeWidth={1.5} />
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide">{today.name}</p>
            <p className="text-5xl font-bold tabular-nums sm:text-6xl">
              <span className="sr-only">{night ? "Low " : "High "}</span>
              {deg(night ? today.low : today.high)}F
            </p>
            <p className="mt-1 text-lg">{today.shortForecast}</p>
          </div>
        </div>
        <dl className="flex gap-8 text-center">
          {!night && today.low !== null && (
            <div>
              <dt className="text-xs uppercase tracking-wide">Low</dt>
              <dd className="text-2xl font-semibold tabular-nums">{today.low}°</dd>
            </div>
          )}
          {today.precip !== null && (
            <div>
              <dt className="text-xs uppercase tracking-wide">Rain</dt>
              <dd className="flex items-center gap-1 text-2xl font-semibold tabular-nums">
                <Droplets aria-hidden className="size-5" />
                {today.precip}%
              </dd>
            </div>
          )}
        </dl>
      </div>
      <ol className="divide-y divide-slate-200 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:divide-x lg:divide-y-0">
        {rest.map((d) => {
          const { Icon, color } = weatherIcon(d.shortForecast, d.high === null);
          return (
            <li key={d.name} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1 p-4 text-sm lg:flex lg:flex-col lg:gap-2 lg:px-2 lg:text-center">
              <p className="font-semibold text-navy">{d.name}</p>
              <Icon aria-hidden className={`size-9 lg:size-11 ${color}`} strokeWidth={1.75} />
              <p className="whitespace-nowrap text-base tabular-nums">
                <span className="sr-only">High </span>
                <span className="font-bold text-navy">{deg(d.high)}</span>
                <span className="sr-only">, low </span>
                <span className="ml-2 text-slate-500">{deg(d.low)}</span>
              </p>
              {d.high !== null && d.low !== null && (
                <span aria-hidden className="relative col-span-3 block h-1.5 w-full rounded-full bg-slate-200">
                  <span
                    className="absolute inset-y-0 rounded-full bg-gradient-to-r from-sky-400 to-amber-400"
                    style={{ left: `${((d.low - min) / span) * 100}%`, right: `${100 - ((d.high - min) / span) * 100}%` }}
                  />
                </span>
              )}
              <p className="col-span-2 text-slate-600 lg:grow">{d.shortForecast}</p>
              {d.precip !== null && d.precip >= 10 && (
                <p className="flex items-center justify-end gap-1 font-medium text-blue-700 tabular-nums">
                  <Droplets aria-hidden className="size-3.5" />
                  <span className="sr-only">Chance of rain </span>
                  {d.precip}%
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const ISSUE: Record<WeatherAlert["kind"], HvacIssue> = { freeze: "Emergency Heating Repair", heat: "Emergency AC Repair" };

function AlertBanner({ alert, place }: { alert: WeatherAlert; place: string }) {
  const until = untilLabel(alert.until);
  const prep = PREP_CHECKLISTS[alert.kind];
  return (
    <div role="status" className="mb-8 rounded-2xl border-2 border-emergency bg-emergency-soft p-5 text-navy">
      <p className="text-lg font-bold">
        <span aria-hidden>{alert.kind === "freeze" ? "❄️ " : "🔥 "}</span>
        {alert.event} for {place}{until && ` until ${until}`}.
      </p>
      <p className="mt-1 text-slate-700">{alert.kind === "freeze" ? "Protect your pipes and check your heat pump before it gets cold." : "Make sure your AC is ready before the heat peaks."}</p>
      <p className="mt-4 font-semibold">{prep.title}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-700">
        {prep.steps.map((s) => <li key={s}>{s}</li>)}
      </ul>
      <a
        href={`#${LEAD_FORM_ID}`}
        onClick={(e) => {
          e.preventDefault();
          openLeadForm(ISSUE[alert.kind]);
        }}
        className="mt-4 inline-block whitespace-nowrap rounded-full bg-emergency px-5 py-2.5 font-semibold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
      >
        Find an HVAC pro now →
      </a>
    </div>
  );
}
