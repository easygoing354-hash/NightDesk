// GET /api/gp/AAPL?range=1Y → the GP price chart for one stock.

import {
  buildDailyChart,
  buildIntradayChart,
  buildRollingDayChart,
  candlesToDailyBars,
  isChartRange,
  shiftDate,
  type ChartData,
} from "@/lib/chart";
import { getCandles, getDailyCandles, type CoinbaseCandle } from "@/lib/coinbase";
import { isTicker } from "@/lib/commands";
import { CRYPTO, isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { getDailyHistory, type FmpDailyBar } from "@/lib/fmp";
import { newYorkDay } from "@/lib/market";
import { getIntradayBars, type IntradayBar } from "@/lib/twelvedata";

// Free plans: FMP 250 calls a day, Twelve Data 800 a day. One five-year FMP
// download serves the 1M, 1Y and 5Y charts, so it is kept for hours; the 1D
// bars from Twelve Data for a few minutes.
const daily = new TimedCache<FmpDailyBar[]>(6 * 60 * 60 * 1000);
const intraday = new TimedCache<IntradayBar[]>(3 * 60 * 1000);
// Crypto comes from Coinbase (no key, generous limits).
const cryptoDay = new TimedCache<CoinbaseCandle[]>(60 * 1000);
const cryptoDaily = new TimedCache<CoinbaseCandle[]>(60 * 60 * 1000);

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

    if (isCrypto(symbol)) {
      const product = CRYPTO[symbol].product;
      if (range === "1D") {
        let candles = cryptoDay.get(symbol);
        if (!candles) {
          candles = await getCandles(product, 300);
          cryptoDay.set(symbol, candles);
        }
        chart = buildRollingDayChart(symbol, candles, Date.now() / 1000);
      } else {
        let candles = cryptoDaily.get(symbol);
        if (!candles) {
          candles = await getDailyCandles(product, 5 * 366 + 10);
          cryptoDaily.set(symbol, candles);
        }
        chart = buildDailyChart(symbol, candlesToDailyBars(candles), range);
      }
    } else if (range === "1D") {
      let bars = intraday.get(symbol);
      if (!bars) {
        // The last few sessions, so weekends and holidays still show one.
        bars = await getIntradayBars(symbol);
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
