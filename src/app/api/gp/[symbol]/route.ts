// GET /api/gp/AAPL?range=1Y → the GP price chart for one stock.

import {
  buildDailyChart,
  buildIntradayChart,
  isChartRange,
  shiftDate,
  type ChartData,
} from "@/lib/chart";
import { isTicker } from "@/lib/commands";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { getDailyHistory, getIntraday, type FmpDailyBar, type FmpIntradayBar } from "@/lib/fmp";
import { newYorkDay } from "@/lib/market";

// The free FMP plan allows 250 calls a day. One five-year download serves the
// 1M, 1Y and 5Y charts, so it is kept for hours; 1D bars for a few minutes.
const daily = new TimedCache<FmpDailyBar[]>(6 * 60 * 60 * 1000);
const intraday = new TimedCache<FmpIntradayBar[]>(3 * 60 * 1000);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }
  const range = new URL(request.url).searchParams.get("range")?.toUpperCase() ?? "1Y";
  if (!isChartRange(range)) {
    return Response.json({ error: `Unknown range ${range}. Use 1D, 1M, 1Y or 5Y.` }, { status: 400 });
  }

  try {
    const today = newYorkDay(new Date());
    let chart: ChartData | null;

    if (range === "1D") {
      let bars = intraday.get(symbol);
      if (!bars) {
        // Five days back, so weekends and holidays still show the last session.
        bars = await getIntraday(symbol, shiftDays(today, -5), today);
        intraday.set(symbol, bars);
      }
      const previousClose = await getQuote(symbol)
        .then((q) => (q.pc > 0 ? q.pc : null))
        .catch(() => null);
      chart = buildIntradayChart(symbol, bars, previousClose);
    } else {
      let bars = daily.get(symbol);
      if (!bars) {
        bars = await getDailyHistory(symbol, shiftDays(shiftDate(today, 60), -10), today);
        daily.set(symbol, bars);
      }
      chart = buildDailyChart(symbol, bars, range);
    }

    if (!chart) {
      throw new DataError(`No price history found for ${symbol}.`, 404);
    }
    return Response.json(chart);
  } catch (err) {
    return errorResponse(err, `GP ${symbol} ${range}`);
  }
}

function shiftDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
