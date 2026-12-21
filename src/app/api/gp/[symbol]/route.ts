// GET /api/gp/AAPL?range=1Y → the price chart for one stock (stock page and crypto card).

import {
  buildDailyChart,
  buildIntradayChart,
  buildRollingDayChart,
  candlesToDailyBars,
  isChartRange,
  toNewYorkClock,
  type ChartData,
} from "@/lib/chart";
import { getCandles, getDailyCandles, type CoinbaseCandle } from "@/lib/coinbase";
import { isTicker } from "@/lib/commands";
import { CRYPTO, isCrypto } from "@/lib/crypto";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { getFiveYearHistory } from "@/lib/price-history";
import { getIntradayBars, type IntradayBar } from "@/lib/twelvedata";

// Free plans: FMP 250 calls a day, Twelve Data 800 a day. One five-year FMP
// download (shared with CH) serves the 1M, 1Y and 5Y charts; the 1D bars
// from Twelve Data are kept for a few minutes.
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
    return Response.json({ error: `Unknown range ${range}. Use 1D, 1W, 1M, 3M, 6M, YTD, 1Y, 3Y or 5Y.` }, { status: 400 });
  }

  try {
    let chart: ChartData | null;

    if (isCrypto(symbol)) {
      const product = CRYPTO[symbol].product;
      if (range === "1W") {
        throw new DataError("The 1W chart is for stocks only.", 400);
      }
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
    } else if (range === "1D" || range === "1W") {
      let bars = intraday.get(symbol);
      if (!bars) {
        // The last few sessions, so weekends and holidays still show one.
        bars = await getIntradayBars(symbol);
        intraday.set(symbol, bars);
      }
      const quote = await getQuote(symbol).catch(() => null);
      const previousClose = quote && quote.pc > 0 ? quote.pc : null;
      // The quote's price ends the 1D chart, so it matches the key stats' close.
      const latest = quote && quote.c > 0 && quote.t > 0 ? { price: quote.c, t: toNewYorkClock(quote.t) } : null;
      chart = buildIntradayChart(symbol, bars, previousClose, range, latest);
    } else {
      chart = buildDailyChart(symbol, await getFiveYearHistory(symbol), range);
    }

    if (!chart) {
      throw new DataError(`No price history found for ${symbol}.`, 404);
    }
    return Response.json(chart);
  } catch (err) {
    return errorResponse(err, `GP ${symbol} ${range}`);
  }
}

