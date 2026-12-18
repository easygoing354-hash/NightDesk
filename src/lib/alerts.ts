// Earnings-day alerts for the owner's holdings: a stock that reports in the
// next two weeks, or reported in the last three days. Pure functions, shared
// by the server route and the banner in the browser.

export interface EarningsAlert {
  symbol: string;
  kind: "upcoming" | "reported";
  /** Earnings day, "YYYY-MM-DD". */
  date: string;
  /** "bmo" before the open, "amc" after the close, "dmh" during the day, or "". */
  hour: string;
  epsActual: number | null;
  epsEstimate: number | null;
}

export interface AlertsData {
  /** Today in New York, "YYYY-MM-DD": the alerts' words ("tomorrow") count from it. */
  today: string;
  alerts: EarningsAlert[];
}

interface CalendarRow {
  symbol: string;
  date: string;
  hour?: string;
  epsActual?: number | null;
  epsEstimate?: number | null;
}

export const DAYS_AHEAD = 14;
export const DAYS_BACK = 3;

const DAY = 24 * 60 * 60 * 1000;
const daysFrom = (today: string, date: string) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);
const num = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** "2026-12-18" moved by `days` days. */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * At most one alert per stock: results from the last three days first, else
 * the next earnings day within two weeks. Reported ones come first (newest
 * first), then upcoming ones (soonest first).
 */
export function pickEarningsAlerts(rows: CalendarRow[], today: string): EarningsAlert[] {
  const bySymbol = new Map<string, EarningsAlert>();
  const sorted = rows
    .filter((r) => r.symbol && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const r of sorted) {
    const days = daysFrom(today, r.date);
    const actual = num(r.epsActual);
    const alert: EarningsAlert = {
      symbol: r.symbol.toUpperCase(),
      kind: actual !== null ? "reported" : "upcoming",
      date: r.date,
      hour: r.hour ?? "",
      epsActual: actual,
      epsEstimate: num(r.epsEstimate),
    };
    if (alert.kind === "reported" && days >= -DAYS_BACK && days <= 0) {
      bySymbol.set(alert.symbol, alert);
    } else if (alert.kind === "upcoming" && days >= 0 && days <= DAYS_AHEAD && !bySymbol.has(alert.symbol)) {
      bySymbol.set(alert.symbol, alert);
    }
  }
  return [...bySymbol.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "reported" ? -1 : 1;
    return a.kind === "reported" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
  });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "today", "tomorrow", "yesterday", or "on Mon Dec 21". */
export function dayWords(date: string, today: string): string {
  const days = daysFrom(today, date);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const d = new Date(`${date}T12:00:00Z`);
  return `on ${WEEKDAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

const HOURS: Record<string, string> = {
  bmo: "before the market opens",
  amc: "after the market closes",
  dmh: "during the day",
};

const money = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`;

/** The alert as one plain sentence. */
export function alertText(a: EarningsAlert, today: string): string {
  const when = dayWords(a.date, today);
  if (a.kind === "upcoming") {
    const hour = HOURS[a.hour];
    const est = a.epsEstimate !== null ? ` Analysts expect EPS of ${money(a.epsEstimate)}.` : "";
    return `${a.symbol} reports earnings ${when}${hour ? `, ${hour}` : ""}.${est}`;
  }
  const actual = a.epsActual ?? 0;
  if (a.epsEstimate === null) return `${a.symbol} reported ${when}: EPS ${money(actual)}.`;
  const est = a.epsEstimate;
  const gap = est !== 0 ? Math.abs(((actual - est) / Math.abs(est)) * 100) : null;
  const by = gap !== null ? ` by ${gap.toFixed(0)}%` : "";
  const verdict = actual > est ? `a beat${by}` : actual < est ? `a miss${by}` : "in line";
  return `${a.symbol} reported ${when}: EPS ${money(actual)} against ${money(est)} expected, ${verdict}.`;
}

/** How the alert is coloured: a beat, a miss, in line, or still to come. */
export function alertTone(a: EarningsAlert): "beat" | "miss" | "even" | "upcoming" {
  if (a.kind === "upcoming") return "upcoming";
  if (a.epsEstimate === null || a.epsActual === a.epsEstimate) return "even";
  return (a.epsActual ?? 0) > a.epsEstimate ? "beat" : "miss";
}
