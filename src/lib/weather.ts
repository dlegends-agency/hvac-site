// National Weather Service (api.weather.gov) forecast + freeze/heat alerts for the location pages.
// Pure helpers shared by the edge function (functions/api/weather.ts) and the UI (components/weather).
// NWS data is public domain; the only requirement is a User-Agent with contact details. Always credit the source.

export const NWS_USER_AGENT = "TexasHVACNetwork (team@digitallegendsagency.com)";
export const NWS_CREDIT = "Forecast and alerts: National Weather Service";
/** Texas pages show times in Central time (El Paso is the only Mountain-time exception and has no page). */
export const WEATHER_TIME_ZONE = "America/Chicago";

export type AlertKind = "freeze" | "heat";

export interface ForecastPeriod {
  name: string;
  startTime: string;
  isDaytime: boolean;
  temperature: number;
  unit: string;
  shortForecast: string;
  /** Chance of precipitation in percent, when NWS gives one. */
  precip?: number | null;
}

export interface WeatherAlert {
  event: string;
  kind: AlertKind;
  headline: string;
  /** ISO time the hazard ends (NWS `ends`, else `expires`). */
  until: string | null;
  areaDesc: string;
}

/** What GET /api/weather returns and what the panel renders. */
export interface WeatherData {
  /** Where the forecast is for, e.g. "Houston" or "Austin (Central Texas)". */
  label: string;
  /** Used in the banner: "Freeze Warning for Houston". */
  place: string;
  forecast: ForecastPeriod[];
  alert: WeatherAlert | null;
}

export interface ForecastDay {
  name: string;
  high: number | null;
  low: number | null;
  shortForecast: string;
  precip: number | null;
}

const FREEZE = /freeze|frost|wind chill|winter storm|ice storm|extreme cold|cold weather|blizzard/i;
const HEAT = /heat/i;

/** Which banner (if any) an NWS event name gets. Everything else (rip currents, statements, floods…) is ignored. */
export function classifyEvent(event: string): AlertKind | null {
  if (FREEZE.test(event)) return "freeze";
  if (HEAT.test(event)) return "heat";
  return null;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The 14 day/night periods of an NWS /gridpoints/.../forecast response. Anything malformed is dropped. */
export function parseForecast(body: unknown): ForecastPeriod[] {
  const periods = obj(obj(body).properties).periods;
  if (!Array.isArray(periods)) return [];
  return periods
    .map((raw) => {
      const p = obj(raw);
      return {
        name: str(p.name),
        startTime: str(p.startTime),
        isDaytime: p.isDaytime === true,
        temperature: p.temperature as number,
        unit: str(p.temperatureUnit) || "F",
        shortForecast: str(p.shortForecast),
        precip: typeof obj(p.probabilityOfPrecipitation).value === "number" ? (obj(p.probabilityOfPrecipitation).value as number) : null,
      };
    })
    // NWS has sent placeholder values such as -100°F, so anything far outside what Texas can see is dropped.
    .filter((p) => p.name && Number.isFinite(p.temperature) && (p.unit !== "F" || (p.temperature >= -40 && p.temperature <= 130)))
    .slice(0, 14);
}

/** Freeze and heat alerts from an NWS /alerts/active response (GeoJSON FeatureCollection). */
export function parseAlerts(body: unknown): (WeatherAlert & { rank: number })[] {
  const features = obj(body).features;
  if (!Array.isArray(features)) return [];
  const out: (WeatherAlert & { rank: number })[] = [];
  for (const f of features) {
    const p = obj(obj(f).properties);
    const event = str(p.event);
    const kind = classifyEvent(event);
    if (!kind || p.status !== "Actual" || p.messageType === "Cancel") continue;
    out.push({ event, kind, headline: str(p.headline), until: str(p.ends) || str(p.expires) || null, areaDesc: str(p.areaDesc), rank: rankOf(event, str(p.severity)) });
  }
  return out;
}

function rankOf(event: string, severity: string) {
  const type = /warning/i.test(event) ? 3 : /watch/i.test(event) ? 2 : 1;
  const sev = ({ Extreme: 4, Severe: 3, Moderate: 2, Minor: 1 } as Record<string, number>)[severity] ?? 0;
  return type * 10 + sev;
}

/** The single alert worth a banner: still in force, Warnings before Watches before Advisories. */
export function pickAlert(alerts: (WeatherAlert & { rank: number })[], now = Date.now()): WeatherAlert | null {
  const live = alerts.filter((a) => !a.until || Date.parse(a.until) > now).sort((a, b) => b.rank - a.rank);
  const a = live[0];
  return a ? { event: a.event, kind: a.kind, headline: a.headline, until: a.until, areaDesc: a.areaDesc } : null;
}

/** Day/night periods folded into up to 7 days with a high and a low. A leading "Tonight" becomes its own day;
 *  a leading "Overnight" (the tail of last night) is skipped so it doesn't push the seventh day off. */
export function toDays(periods: ForecastPeriod[]): ForecastDay[] {
  const days: ForecastDay[] = [];
  for (const p of periods[0]?.name === "Overnight" ? periods.slice(1) : periods) {
    const last = days[days.length - 1];
    if (!p.isDaytime && last && last.low === null) {
      last.low = p.temperature;
      if (typeof p.precip === "number") last.precip = Math.max(last.precip ?? 0, p.precip);
    } else {
      days.push({ name: p.name, high: p.isDaytime ? p.temperature : null, low: p.isDaytime ? null : p.temperature, shortForecast: p.shortForecast, precip: p.precip ?? null });
    }
  }
  return days.slice(0, 7);
}

/** "Thu 8 AM" in Central time, or "" when NWS gave no end time. */
export function untilLabel(iso: string | null): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: WEATHER_TIME_ZONE, weekday: "short", hour: "numeric" }).format(new Date(iso));
}

/** Short prep checklist shown under the banner. Plain advice, no promises. */
export const PREP_CHECKLISTS: Record<AlertKind, { title: string; steps: string[] }> = {
  freeze: {
    title: "Before the freeze",
    steps: [
      "Protect pipes: wrap exposed pipes, let faucets drip and open cabinet doors under sinks.",
      "Check your heat pump: keep the outdoor unit clear of ice and debris, and don't cover it.",
      "Know your emergency (auxiliary) heat setting, and test your heating now rather than at 2 a.m.",
      "If you heat with gas, make sure your carbon monoxide alarm works.",
    ],
  },
  heat: {
    title: "Before the heat",
    steps: [
      "Replace a dirty air filter.",
      "Check your AC is cooling properly now: clear around the outdoor unit and check the condensate drain.",
      "Book any repair before the rush. Contractors fill up fast during heat waves.",
      "Close blinds on sunny windows and keep the thermostat steady instead of very low.",
    ],
  },
};
