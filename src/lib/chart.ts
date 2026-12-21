// Turns raw price history into what the price chart draws.
// Pure functions (no network), so they can be tested.

export type ChartRange = "1D" | "1W" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "5Y";
/** The ranges of the price chart. */
export const CHART_RANGES: ChartRange[] = ["1D", "1M", "1Y", "5Y"];
/** The ranges on the stock page (DES). */
export const STOCK_RANGES: ChartRange[] = ["1D", "1W", "1M", "3M", "6M", "YTD", "1Y", "3Y", "5Y"];
/** Ranges drawn from five-minute bars; the rest use daily closes. */
export type IntradayRange = "1D" | "1W";
export type DailyRange = Exclude<ChartRange, IntradayRange>;

export function isChartRange(value: string): value is ChartRange {
  return (STOCK_RANGES as string[]).includes(value);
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

const RANGE_MONTHS: Record<Exclude<DailyRange, "YTD">, number> = {
  "1M": 1,
  "3M": 3,
  "6M": 6,
  "1Y": 12,
  "3Y": 36,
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

/** Daily bars (any order) → the chart for a daily range, ending at the newest bar. */
export function buildDailyChart(
  symbol: string,
  bars: Bar[],
  range: DailyRange,
): ChartData | null {
  const sorted = bars
    .filter((b) => Number.isFinite(b.close) && b.close > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return null;

  const newest = sorted[sorted.length - 1].date;
  // YTD starts on 1 January of the newest bar's year.
  const cutoff = range === "YTD" ? `${newest.slice(0, 4)}-01-01` : shiftDate(newest, RANGE_MONTHS[range]);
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

/**
 * Five-minute bars (any order) → the chart of the newest trading day (1D),
 * or of the last five trading days (1W).
 */
export function buildIntradayChart(
  symbol: string,
  bars: Bar[],
  previousClose: number | null,
  range: IntradayRange = "1D",
  /** The quote's price and time (New York clock, see toNewYorkClock): the official close after 4 pm. */
  latest: { price: number; t: number } | null = null,
): ChartData | null {
  const valid = bars.filter((b) => {
    if (!Number.isFinite(b.close) || b.close <= 0) return false;
    const time = b.date.slice(11, 16);
    return time >= "09:30" && time < "16:00";
  });
  if (valid.length === 0) return null;
  const days = [...new Set(valid.map((b) => b.date.slice(0, 10)))].sort();
  const kept = new Set(days.slice(range === "1W" ? -5 : -1));
  const day = valid
    .filter((b) => kept.has(b.date.slice(0, 10)))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Only trust the previous close if it is near today's prices (it comes
  // from a different provider, so a mismatch would show a nonsense change).
  // A week is measured from its first price.
  const open = day[0].open || day[0].close;
  const base =
    range === "1D" && previousClose && Math.abs(previousClose / open - 1) < 0.25 ? previousClose : open;

  const points = day.map((b) => ({ t: nyClockSeconds(b.date), c: b.close, v: b.volume }));
  const highs = day.map((b) => b.high || b.close);
  const lows = day.map((b) => b.low || b.close);

  // The last five-minute bar ends on the last trade, which can differ from the
  // official close (the closing auction). When the quote is for the same day,
  // the 1D chart ends at the quote's price, so it matches the key stats.
  const lastDay = day[day.length - 1].date.slice(0, 10);
  if (
    range === "1D" &&
    latest &&
    latest.price > 0 &&
    Math.abs(latest.price / points[points.length - 1].c - 1) < 0.25 &&
    new Date(latest.t * 1000).toISOString().slice(0, 10) === lastDay
  ) {
    const close = nyClockSeconds(`${lastDay} 16:00:00`);
    const t = Math.min(latest.t, close);
    if (t > points[points.length - 1].t) {
      points.push({ t, c: latest.price, v: 0 });
      highs.push(latest.price);
      lows.push(latest.price);
    } else {
      points[points.length - 1] = { ...points[points.length - 1], c: latest.price };
    }
  }

  return summarize(symbol, range, points, base, highs, lows);
}

/** Seconds since 1970 → the same moment on a New York clock, stored as if UTC. */
export function toNewYorkClock(unixSeconds: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(unixSeconds * 1000));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) / 1000;
}

/**
 * Round-the-clock markets (crypto) → the chart of the last 24 hours, from
 * candles of [unix seconds, low, high, open, close, volume] in any order.
 */
export function buildRollingDayChart(
  symbol: string,
  candles: [number, number, number, number, number, number][],
  nowSeconds: number,
): ChartData | null {
  const day = candles
    .filter((c) => c[0] >= nowSeconds - 86_400 && c[4] > 0)
    .sort((a, b) => a[0] - b[0]);
  if (day.length === 0) return null;
  return summarize(
    symbol,
    "1D",
    day.map((c) => ({ t: toNewYorkClock(c[0]), c: c[4], v: c[5] })),
    day[0][3],
    day.map((c) => c[2]),
    day.map((c) => c[1]),
  );
}

/** Daily candles (any order) → bars for buildDailyChart, dated by UTC day. */
export function candlesToDailyBars(candles: [number, number, number, number, number, number][]) {
  return candles.map((c) => ({
    date: new Date(c[0] * 1000).toISOString().slice(0, 10),
    low: c[1],
    high: c[2],
    open: c[3],
    close: c[4],
    volume: c[5],
  }));
}
