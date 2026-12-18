// Five years of daily prices from FMP, shared by GP (price charts) and CH
// (P/E history), so a stock costs one FMP call for both. The free plan
// allows 250 calls a day, so each download is kept for hours.

import "server-only";
import { shiftDate } from "./chart";
import { TimedCache } from "./data-error";
import { getDailyHistory, type FmpDailyBar } from "./fmp";
import { newYorkDay } from "./market";

const daily = new TimedCache<FmpDailyBar[]>(6 * 60 * 60 * 1000);

/** About five years of daily bars (newest first), from cache when possible. */
export async function getFiveYearHistory(symbol: string): Promise<FmpDailyBar[]> {
  const hit = daily.get(symbol);
  if (hit) return hit;
  const today = newYorkDay(new Date());
  const bars = await getDailyHistory(symbol, shiftDays(shiftDate(today, 60), -10), today);
  daily.set(symbol, bars);
  return bars;
}

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
