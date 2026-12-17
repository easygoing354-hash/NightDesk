// Turns raw price history into what the GP chart draws.
// Pure functions (no network), so they can be tested.

export type ChartRange = "1D" | "1M" | "1Y" | "5Y";
export const CHART_RANGES: ChartRange[] = ["1D", "1M", "1Y", "5Y"];

export function isChartRange(value: string): value is ChartRange {
  return (CHART_RANGES as string[]).includes(value);
}

/**
 * One point on the chart. `t` is a day ("2026-12-17") for daily charts, or
 * seconds for 1D charts. 1D times are New York clock times stored as if they
 * were UTC, so the chart's axis shows New York times without conversion.
 */
export interface ChartPoint {
  t: string | number;
  c: number; // close
  v: number; // volume
}

export interface ChartData {
  symbol: string;
  range: ChartRange;
  points: ChartPoint[];
  first: number;
  last: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
}

interface Bar {
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
}

/** "2026-12-17" minus whole months or years, as "YYYY-MM-DD". */
export function shiftDate(day: string, months: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 - months, d));
  // Going back from 31 March lands on 3 March, not 28 February: clamp.
  if (date.getUTCDate() !== d) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

const RANGE_MONTHS: Record<Exclude<ChartRange, "1D">, number> = {
  "1M": 1,
  "1Y": 12,
  "5Y": 60,
};

function summarize(
  symbol: string,
  range: ChartRange,
  points: ChartPoint[],
  first: number,
  highs: number[],
  lows: number[],
): ChartData | null {
  if (points.length === 0) return null;
  const last = points[points.length - 1].c;
  const change = last - first;
  return {
    symbol,
    range,
    points,
    first,
    last,
    change,
    changePercent: first ? (change / first) * 100 : 0,
    high: Math.max(...highs),
    low: Math.min(...lows),
  };
}

/** Daily bars (any order) → the chart for 1M, 1Y or 5Y, ending at the newest bar. */
export function buildDailyChart(
  symbol: string,
  bars: Bar[],
  range: Exclude<ChartRange, "1D">,
): ChartData | null {
  const sorted = bars
    .filter((b) => Number.isFinite(b.close) && b.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return null;

  const newest = sorted[sorted.length - 1].date;
  const cutoff = shiftDate(newest, RANGE_MONTHS[range]);
  const startIndex = sorted.findIndex((b) => b.date >= cutoff);
  const window = sorted.slice(startIndex);
  // Measure the change from the last close before the window, when we have it.
  const base = startIndex > 0 ? sorted[startIndex - 1].close : window[0].close;

  return summarize(
    symbol,
    range,
    window.map((b) => ({ t: b.date, c: b.close, v: b.volume })),
    base,
    window.map((b) => b.high || b.close),
    window.map((b) => b.low || b.close),
  );
}

/** "2026-12-17 09:35:00" (New York time) → seconds, stored as if UTC. */
export function nyClockSeconds(date: string): number {
  const [day, time = "00:00:00"] = date.split(" ");
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm, ss = 0] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, ss) / 1000;
}

/** Five-minute bars (any order) → the chart of the newest trading day. */
export function buildIntradayChart(
  symbol: string,
  bars: Bar[],
  previousClose: number | null,
): ChartData | null {
  const valid = bars.filter((b) => Number.isFinite(b.close) && b.close > 0);
  if (valid.length === 0) return null;
  const newestDay = valid.reduce((max, b) => (b.date > max ? b.date : max), "").slice(0, 10);
  const day = valid
    .filter((b) => {
      if (!b.date.startsWith(newestDay)) return false;
      const time = b.date.slice(11, 16);
      return time >= "09:30" && time < "16:00";
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (day.length === 0) return null;

  // Only trust the previous close if it is near today's prices (it comes
  // from a different provider, so a mismatch would show a nonsense change).
  const open = day[0].open || day[0].close;
  const base =
    previousClose && Math.abs(previousClose / open - 1) < 0.25 ? previousClose : open;

  return summarize(
    symbol,
    "1D",
    day.map((b) => ({ t: nyClockSeconds(b.date), c: b.close, v: b.volume })),
    base,
    day.map((b) => b.high || b.close),
    day.map((b) => b.low || b.close),
  );
}
