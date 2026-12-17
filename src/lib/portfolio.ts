// The owner's portfolio (TFSA), for the PORT pie chart.
//
// Share counts and costs live only in the PORTFOLIO environment variable on
// the server ("AMD:24.29:227.84,ORCL:47.03:125.37,..." = symbol:shares:average cost).
// The site only ever shows percentages, never dollar amounts or share counts.

/** The holdings' tickers, used for defaults around the site (no amounts). */
export const HOLDING_SYMBOLS = ["AMD", "ORCL", "ELF", "CELH"];

export interface Holding {
  symbol: string;
  shares: number;
  cost: number;
}

export function parsePortfolio(raw: string | undefined): Holding[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((part) => part.trim().split(":"))
    .map(([symbol, shares, cost]) => ({
      symbol: (symbol ?? "").toUpperCase(),
      shares: Number(shares),
      cost: Number(cost),
    }))
    .filter((h) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(h.symbol) && h.shares > 0);
}

export interface PortfolioRow {
  symbol: string;
  /** Share of the portfolio's value, in percent. */
  weight: number;
  price: number | null;
  dayChangePercent: number | null;
  /** Change since bought (average cost), in percent. */
  gainPercent: number | null;
}

export interface PortfolioData {
  rows: PortfolioRow[];
  dayChangePercent: number | null;
  gainPercent: number | null;
}

export function buildPortfolio(
  holdings: Holding[],
  quotes: Map<string, { price: number; previousClose: number }>,
): PortfolioData {
  let value = 0;
  let previous = 0;
  let cost = 0;
  const values = holdings.map((h) => {
    const q = quotes.get(h.symbol);
    const price = q && q.price > 0 ? q.price : null;
    const v = price === null ? 0 : price * h.shares;
    value += v;
    if (q && q.previousClose > 0 && price !== null) previous += q.previousClose * h.shares;
    if (price !== null && h.cost > 0) cost += h.cost * h.shares;
    return { h, q, price, v };
  });

  const rows = values
    .map(({ h, q, price, v }) => ({
      symbol: h.symbol,
      weight: value ? (v / value) * 100 : 0,
      price,
      dayChangePercent:
        price !== null && q && q.previousClose > 0 ? (price / q.previousClose - 1) * 100 : null,
      gainPercent: price !== null && h.cost > 0 ? (price / h.cost - 1) * 100 : null,
    }))
    .sort((a, b) => b.weight - a.weight);

  return {
    rows,
    dayChangePercent: previous ? (value / previous - 1) * 100 : null,
    gainPercent: cost ? (value / cost - 1) * 100 : null,
  };
}
