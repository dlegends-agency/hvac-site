// 7-day NWS forecast strip + freeze/heat alert banner for the location pages.
// Deliberately plain markup and site tokens only, so the look is easy to restyle. Data and wording rules live in src/lib/weather.ts.
import { useEffect, useState } from "react";
import type { ServiceLocation } from "@/config/locations";
import type { HvacIssue } from "@/config/services";
import { LEAD_FORM_ID, openLeadForm } from "@/lib/lead-events";
import { NWS_CREDIT, PREP_CHECKLISTS, toDays, untilLabel, type WeatherAlert, type WeatherData } from "@/lib/weather";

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
            <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {days.map((d) => (
                <li key={d.name} className="rounded-xl border border-slate-200 bg-surface p-3 text-sm">
                  <p className="font-semibold text-navy">{d.name}</p>
                  <p className="mt-1 text-slate-700 tabular-nums">
                    {d.high !== null && <span>High {d.high}°</span>}
                    {d.high !== null && d.low !== null && " · "}
                    {d.low !== null && <span>Low {d.low}°</span>}
                  </p>
                  <p className="mt-1 text-slate-600">{d.shortForecast}</p>
                </li>
              ))}
            </ol>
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
