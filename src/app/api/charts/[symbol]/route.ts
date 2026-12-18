// GET /api/charts/AAPL → five years of quarterly figures (SEC filings) and
// quarter-end prices (FMP) for the CH charts.

import { pricesAt, type ChartsData } from "@/lib/charts";
import { isTicker } from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { errorResponse } from "@/lib/data-error";
import type { FmpDailyBar } from "@/lib/fmp";
import { getFiveYearHistory } from "@/lib/price-history";
import { getQuarterSeries } from "@/lib/quarter-cache";

export async function GET(_request: Request, { params }: { params: Promise<{ symbol: string }> }) {
  const symbol = decodeURIComponent((await params).symbol).toUpperCase();
  if (!isTicker(symbol)) {
    return Response.json({ error: `${symbol} is not a valid ticker.` }, { status: 400 });
  }
  if (isCrypto(symbol)) {
    return Response.json(
      { error: `${symbol} is a cryptocurrency: it has no company filings to chart.` },
      { status: 404 },
    );
  }

  try {
    const quarters = await getQuarterSeries(symbol);

    // Without price history the fundamentals still show; only P/E and yields go blank.
    const bars: FmpDailyBar[] = await getFiveYearHistory(symbol).catch((err) => {
      console.error("CH prices failed", symbol, err instanceof Error ? err.message : err);
      return [];
    });
    const newest = [...bars].sort((a, b) => b.date.localeCompare(a.date));
    const thisYear = newest[0]?.date.slice(0, 4);
    const data: ChartsData = {
      symbol,
      name: quarters.name,
      ends: quarters.ends,
      labels: quarters.labels,
      series: quarters.series,
      prices: pricesAt(quarters.ends, bars),
      price: newest[0]?.close ?? null,
      yearStartPrice: newest.find((b) => b.date.slice(0, 4) !== thisYear)?.close ?? null,
    };
    return Response.json(data);
  } catch (err) {
    return errorResponse(err, `CH ${symbol}`);
  }
}
