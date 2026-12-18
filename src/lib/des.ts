// The data behind the DES (Description) screen, in NightDesk's own shape.
// Shared by the server (which builds it) and the browser (which shows it).

export interface DesData {
  symbol: string;
  name: string;
  exchange: string | null;
  industry: string | null;
  country: string | null;
  currency: string | null;
  ipo: string | null;
  website: string | null;
  logo: string | null;

  price: number;
  change: number | null;
  changePercent: number | null;
  open: number | null;
  high: number | null;
  low: number | null;
  previousClose: number | null;
  /** When the price was last updated, ISO time. */
  asOf: string | null;

  /** In dollars (not millions). */
  marketCap: number | null;
  sharesOutstanding: number | null;
  pe: number | null;
  week52High: number | null;
  week52Low: number | null;
  beta: number | null;
  dividendYield: number | null;
  /** Average daily volume over 10 days, in shares. */
  avgVolume: number | null;
  /** Earnings per share over the last 12 months. */
  eps: number | null;
  /** Dividend per share over a year, in dollars. */
  dividendPerShare: number | null;
  /** Share of profit paid as dividends, in %. */
  payoutRatio: number | null;
}

/** Big numbers the way terminals write them: 3.73T, 48.2M, 912K. */
export function formatBig(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) return `${(value / size).toFixed(2)}${suffix}`;
  }
  return value.toFixed(0);
}

export function formatPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatSigned(value: number | null, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(2)}${suffix}`;
}

export function formatNumber(value: number | null, digits = 2, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}${suffix}`;
}

/** "NASDAQ NMS - GLOBAL MARKET" → "NASDAQ", "NEW YORK STOCK EXCHANGE, INC." → "NYSE". */
export function shortExchange(name: string | null): string | null {
  if (!name) return null;
  const upper = name.toUpperCase();
  if (upper.startsWith("NASDAQ")) return "NASDAQ";
  if (upper.startsWith("NEW YORK STOCK EXCHANGE")) return "NYSE";
  if (upper.startsWith("NYSE")) return upper.split(/[ ,]/)[0] === "NYSE" && upper.includes("ARCA") ? "NYSE ARCA" : "NYSE";
  return name;
}
