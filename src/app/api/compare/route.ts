// GET /api/compare?symbols=PLTR,AMD,NVDA → the COMP measures for up to three stocks.

import { isTicker } from "@/lib/commands";
import { compareMetrics, type CompareStock } from "@/lib/compare";
import { isCrypto } from "@/lib/crypto";
import { DataError } from "@/lib/data-error";
import { getQuote } from "@/lib/finnhub";
import { getQuarterSeries } from "@/lib/quarter-cache";

async function oneStock(symbol: string): Promise<CompareStock> {
  if (!isTicker(symbol)) return { symbol, name: null, metrics: {}, error: `${symbol} is not a valid ticker.` };
  if (isCrypto(symbol)) return { symbol, name: null, metrics: {}, error: `${symbol} is a cryptocurrency: no company filings.` };
  try {
    const [quarters, quote] = await Promise.all([
      getQuarterSeries(symbol),
      getQuote(symbol).catch(() => null),
    ]);
    const price = quote ? quote.c || quote.pc || null : null;
    return { symbol, name: quarters.name, metrics: compareMetrics(quarters, price) };
  } catch (err) {
    const message = err instanceof DataError ? err.message : "Something went wrong getting the data.";
    if (!(err instanceof DataError)) console.error("COMP failed", symbol, err);
    return { symbol, name: null, metrics: {}, error: message };
  }
}

export async function GET(request: Request) {
  const symbols = (new URL(request.url).searchParams.get("symbols") ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 3);
  if (symbols.length === 0) {
    return Response.json({ error: "Pick at least one stock to compare." }, { status: 400 });
  }
  return Response.json({ stocks: await Promise.all(symbols.map(oneStock)) });
}
