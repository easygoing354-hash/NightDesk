// Five years of daily prices from FMP, shared by GP (price charts) and CH
// (P/E history), so a stock costs one FMP call for both. The free plan
// allows 250 calls a day, so each download is kept for hours. For stocks
// the free plan leaves out (Oracle, e.l.f., Celsius...), Twelve Data instead.

import "server-only";
import { shiftDate } from "./chart";
import { DataError, TimedCache } from "./data-error";
import { getDailyHistory, type FmpDailyBar } from "./fmp";
import { newYorkDay } from "./market";
import { getDailyBars } from "./twelvedata";

const daily = new TimedCache<FmpDailyBar[]>(6 * 60 * 60 * 1000);

/** About five years of daily bars (newest first), from cache when possible. */
export async function getFiveYearHistory(symbol: string): Promise<FmpDailyBar[]> {
  const hit = daily.get(symbol);
  if (hit) return hit;
  const today = newYorkDay(new Date());
  const from = shiftDays(shiftDate(today, 60), -10);
  let bars: FmpDailyBar[];
  try {
    bars = await getDailyHistory(symbol, from, today);
  } catch (err) {
    // 402: FMP's free plan doesn't cover this stock.
    if (!(err instanceof DataError && err.status === 402)) throw err;
    bars = (await getDailyBars(symbol, from)).map((b) => ({ ...b, date: b.date.slice(0, 10) }));
  }
  daily.set(symbol, bars);
  return bars;
}

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
