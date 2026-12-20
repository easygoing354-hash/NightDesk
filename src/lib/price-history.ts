// Five years of daily prices, shared by the price chart (/api/gp) and CH (P/E
// history), so a stock costs one download for both. From Twelve Data, which
// covers every US stock on its free plan (800 calls a day, 8 a minute); FMP
// only as a backup when Twelve Data can't answer (FMP's free plan refuses
// many stocks, such as Oracle, e.l.f. and Celsius).
//
// Each download is kept six hours in Next.js's shared cache: one saved copy
// for every server instance, kept across deploys. Errors are never kept.

import "server-only";
import { unstable_cache } from "next/cache";
import { shiftDate } from "./chart";
import { getDailyHistory, type FmpDailyBar } from "./fmp";
import { newYorkDay } from "./market";
import { getDailyBars } from "./twelvedata";

async function download(symbol: string): Promise<FmpDailyBar[]> {
  const today = newYorkDay(new Date());
  const from = shiftDays(shiftDate(today, 60), -10);
  try {
    const bars = await getDailyBars(symbol, from);
    if (bars.length > 0) return bars.map((b) => ({ ...b, date: b.date.slice(0, 10) }));
  } catch (err) {
    console.warn("Twelve Data daily prices failed, trying FMP", symbol, err instanceof Error ? err.message : err);
  }
  return getDailyHistory(symbol, from, today);
}

const cached = unstable_cache(download, ["five-year-daily-v2"], { revalidate: 6 * 60 * 60 });

/** About five years of daily bars (newest first), from cache when possible. */
export function getFiveYearHistory(symbol: string): Promise<FmpDailyBar[]> {
  return cached(symbol);
}

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
