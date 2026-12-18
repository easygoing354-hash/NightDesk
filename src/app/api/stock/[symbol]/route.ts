// GET /api/stock/AAPL → the stock page's EPS results, insider trades and
// quarterly income statements. Each part can fail on its own; the page
// shows the rest.

import { shiftDate } from "@/lib/chart";
import { isTicker } from "@/lib/commands";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getEarningsSurprises, getInsiderTransactions } from "@/lib/finnhub";
import { newYorkDay } from "@/lib/market";
import { getQuarterSeries } from "@/lib/quarter-cache";
import { buildEpsResults, buildIncomeFlows, pickInsiderTrades, type StockPageData } from "@/lib/stock";

// Earnings and insider filings change a few times a month at most.
const cache = new TimedCache<StockPageData>(3 * 60 * 60 * 1000, 300);

function reason(err: unknown): string {
  return err instanceof DataError ? err.message : "Could not load this part.";
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ symbol: string }> },
) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }

  try {
    const hit = cache.get(symbol);
    if (hit) return Response.json(hit);

    const yearAgo = shiftDate(newYorkDay(new Date()), 12);
    const [earnings, insiders, quarters] = await Promise.allSettled([
      getEarningsSurprises(symbol),
      getInsiderTransactions(symbol, yearAgo),
      getQuarterSeries(symbol),
    ]);

    const data: StockPageData = { symbol, eps: null, insiders: null, income: null, notes: {} };
    if (earnings.status === "fulfilled") {
      data.eps = buildEpsResults(Array.isArray(earnings.value) ? earnings.value : []);
    } else {
      data.notes.eps = reason(earnings.reason);
    }
    if (insiders.status === "fulfilled") {
      data.insiders = pickInsiderTrades(insiders.value.data ?? []);
    } else {
      data.notes.insiders = reason(insiders.reason);
    }
    if (quarters.status === "fulfilled") {
      data.income = buildIncomeFlows(quarters.value);
    } else {
      data.notes.income = reason(quarters.reason);
    }

    // Don't keep an answer made of passing failures (rate limits, timeouts).
    const failed = [earnings, insiders, quarters].some(
      (r) => r.status === "rejected" && !(r.reason instanceof DataError && r.reason.status === 404),
    );
    if (!failed) cache.set(symbol, data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `STOCK ${symbol}`);
  }
}
