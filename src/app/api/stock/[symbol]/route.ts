// GET /api/stock/AAPL → the stock page's EPS results, insider trades and
// quarterly income statements. Each part can fail on its own; the page
// shows the rest. When a quarter is announced but not yet in the SEC filings,
// its income statement comes from Alpha Vantage, or a note says when to expect it.

import { shiftDate } from "@/lib/chart";
import { isTicker } from "@/lib/commands";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getEarningsHistory, getIncomeStatements, hasAlphaVantageKey, type AlphaVantageIncome } from "@/lib/alphavantage";
import { getEarningsSurprises, getInsiderTransactions } from "@/lib/finnhub";
import { newYorkDay } from "@/lib/market";
import { getQuarterSeries } from "@/lib/quarter-cache";
import {
  announcedNotFiled,
  buildEpsHistory,
  buildEpsResults,
  buildIncomeFlows,
  earlyIncomeFlow,
  fiscalEpsLabels,
  nextQuarterLabel,
  pickInsiderTrades,
  waitingNote,
  type EpsResult,
  type IncomeFlow,
  type StockPageData,
} from "@/lib/stock";

// Earnings and insider filings change a few times a month at most.
const cache = new TimedCache<StockPageData>(3 * 60 * 60 * 1000, 300);
// Alpha Vantage's free plan allows 25 calls a day: keep each stock's history a day.
const epsHistory = new TimedCache<EpsResult[]>(24 * 60 * 60 * 1000, 300);
const avIncome = new TimedCache<AlphaVantageIncome[]>(24 * 60 * 60 * 1000, 300);

/**
 * Four years of EPS against estimates from Alpha Vantage when its key is set;
 * otherwise, or when its daily limit is used up, Finnhub's last four quarters.
 */
async function getEps(symbol: string): Promise<EpsResult[]> {
  const hit = epsHistory.get(symbol);
  if (hit) return hit;
  if (hasAlphaVantageKey()) {
    try {
      const history = buildEpsHistory(await getEarningsHistory(symbol));
      if (history.length > 0) {
        epsHistory.set(symbol, history);
        return history;
      }
    } catch (err) {
      console.warn("Alpha Vantage EPS failed, using Finnhub", symbol, err instanceof Error ? err.message : err);
    }
  }
  const recent = await getEarningsSurprises(symbol);
  return buildEpsResults(Array.isArray(recent) ? recent : []);
}

/**
 * The newest quarter's income flow from Alpha Vantage, for a quarter that is
 * announced but not yet filed with the SEC; null when it doesn't have it yet.
 */
async function getEarlyFlow(symbol: string, period: string, label: string): Promise<IncomeFlow | null> {
  if (!hasAlphaVantageKey()) return null;
  try {
    let reports = avIncome.get(symbol);
    if (!reports) {
      reports = await getIncomeStatements(symbol);
      avIncome.set(symbol, reports);
    }
    return earlyIncomeFlow(reports, period, label);
  } catch (err) {
    console.warn("Alpha Vantage income statement failed", symbol, err instanceof Error ? err.message : err);
    return null;
  }
}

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
      getEps(symbol),
      getInsiderTransactions(symbol, yearAgo),
      getQuarterSeries(symbol),
    ]);

    const data: StockPageData = { symbol, eps: null, insiders: null, income: null, notes: {} };
    if (earnings.status === "fulfilled") {
      data.eps = earnings.value;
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
      if (data.eps) data.eps = fiscalEpsLabels(data.eps, quarters.value.ends, quarters.value.labels);
      const pending = announcedNotFiled(data.eps, quarters.value.ends.at(-1));
      const label = pending && nextQuarterLabel(quarters.value.labels.at(-1) ?? "");
      if (pending && label) {
        const early = await getEarlyFlow(symbol, pending.period, label);
        if (early) {
          data.income = [...data.income, early].slice(-8);
        } else {
          data.incomeNote = waitingNote(label, pending.reported);
        }
      }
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
