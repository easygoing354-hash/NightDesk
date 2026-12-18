// GET /api/alerts → earnings-day alerts for the holdings: who reports in the
// next two weeks, and who reported in the last three days, with EPS against
// the estimate. Only tickers and public results: no amounts from the portfolio.

import { DAYS_AHEAD, DAYS_BACK, addDays, pickEarningsAlerts, type AlertsData } from "@/lib/alerts";
import { DataError, TimedCache, errorResponse } from "@/lib/data-error";
import { getEarningsCalendar, type FinnhubEarningsDay } from "@/lib/finnhub";
import { newYorkDay } from "@/lib/market";
import { HOLDING_SYMBOLS, parsePortfolio } from "@/lib/portfolio";

// Earnings days rarely move, and results show up soon after: half an hour.
const cache = new TimedCache<AlertsData>(30 * 60 * 1000, 1);

export async function GET() {
  try {
    const hit = cache.get("alerts");
    if (hit) return Response.json(hit);

    const held = parsePortfolio(process.env.PORTFOLIO).map((h) => h.symbol);
    const symbols = held.length > 0 ? held : HOLDING_SYMBOLS;
    const today = newYorkDay(new Date());
    const from = addDays(today, -DAYS_BACK);
    const to = addDays(today, DAYS_AHEAD);

    const results = await Promise.allSettled(symbols.map((s) => getEarningsCalendar(s, from, to)));
    if (results.every((r) => r.status === "rejected")) {
      const reason = (results[0] as PromiseRejectedResult | undefined)?.reason;
      throw reason instanceof DataError ? reason : new DataError("Could not load earnings days.", 502);
    }
    const rows: FinnhubEarningsDay[] = results.flatMap((r) =>
      r.status === "fulfilled" ? (r.value.earningsCalendar ?? []) : [],
    );

    const data: AlertsData = { today, alerts: pickEarningsAlerts(rows, today) };
    // Keep the answer only when every stock answered.
    if (results.every((r) => r.status === "fulfilled")) cache.set("alerts", data);
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, "ALERTS");
  }
}
