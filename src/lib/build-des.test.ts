import { describe, expect, it } from "vitest";
import { buildDes } from "./build-des";
import { formatBig, formatNumber, formatPrice, formatSigned, shortExchange } from "./des";

// Shapes match Finnhub's answers; the numbers are made up.
const quote = { c: 251.34, d: 3.12, dp: 1.2569, h: 252.1, l: 247.8, o: 248.5, pc: 248.22, t: 1797537600 };
const profile = {
  name: "Apple Inc",
  ticker: "AAPL",
  exchange: "NASDAQ NMS - GLOBAL MARKET",
  finnhubIndustry: "Technology",
  country: "US",
  currency: "USD",
  ipo: "1980-12-12",
  weburl: "https://www.apple.com/",
  logo: "",
  marketCapitalization: 3730000.5,
  shareOutstanding: 14840.39,
};
const metrics = {
  metric: {
    "52WeekHigh": 260.1,
    "52WeekLow": 169.21,
    peTTM: 33.8,
    beta: 1.21,
    dividendYieldIndicatedAnnual: 0.41,
    "10DayAverageTradingVolume": 48.2,
  },
};

describe("buildDes", () => {
  it("combines quote, profile and metrics", () => {
    const d = buildDes("AAPL", quote, profile, metrics)!;
    expect(d.name).toBe("Apple Inc");
    expect(d.price).toBe(251.34);
    expect(d.changePercent).toBeCloseTo(1.2569);
    // Finnhub's figure already uses today's price here, so it's left alone.
    expect(d.marketCap).toBeCloseTo(3.7300005e12);
    expect(d.avgVolume).toBeCloseTo(48.2e6);
    expect(d.pe).toBe(33.8);
    expect(d.logo).toBeNull(); // empty string counts as missing
    expect(d.asOf).toBe(new Date(1797537600 * 1000).toISOString());
  });

  it("moves a market cap worked out at the last close to today's price", () => {
    const atClose = { ...profile, marketCapitalization: 14840.39 * quote.pc! };
    expect(buildDes("AAPL", quote, atClose, metrics)!.marketCap).toBeCloseTo(14840.39e6 * 251.34, -3);
  });

  it("falls back to another P/E when peTTM is missing", () => {
    const d = buildDes("AAPL", quote, profile, { metric: { peBasicExclExtraTTM: 30.5 } })!;
    expect(d.pe).toBe(30.5);
  });

  it("returns null for an unknown ticker", () => {
    const zeros = { c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 };
    expect(buildDes("ZZZZ", zeros, {}, {})).toBeNull();
  });

  it("still works with a price but no profile (e.g. some ETFs)", () => {
    const d = buildDes("SPY", quote, {}, {})!;
    expect(d.name).toBe("SPY");
    expect(d.marketCap).toBeNull();
    expect(d.week52High).toBeNull();
  });
});

describe("the key stats agree with each other", () => {
  const paid = { metric: { peTTM: 223.9, epsTTM: 1.23, dividendYieldIndicatedAnnual: 1.88, dividendPerShareAnnual: 2.5134 } };

  it("works out P/E and yield from the price, EPS and dividend shown next to them", () => {
    const d = buildDes("X", quote, profile, paid, { eps: 5, paysDividend: true })!;
    expect(d.eps).toBe(5);
    expect(d.pe).toBeCloseTo(251.34 / 5);
    expect(d.dividendYield).toBeCloseTo(1);
  });

  it("shows no P/E on a loss, and no common dividend when only preferred shareholders get one", () => {
    const d = buildDes("X", quote, profile, paid, { eps: -0.05, paysDividend: false })!;
    expect(d.pe).toBeNull();
    expect([d.dividendPerShare, d.dividendYield]).toEqual([null, null]);
  });
});

describe("formatting", () => {
  it("shortens big numbers", () => {
    expect(formatBig(3.73e12)).toBe("3.73T");
    expect(formatBig(48_200_000)).toBe("48.20M");
    expect(formatBig(912_000)).toBe("912.00K");
    expect(formatBig(null)).toBe("—");
  });

  it("formats prices and signed changes", () => {
    expect(formatPrice(1234.5)).toBe("1,234.50");
    expect(formatSigned(3.12)).toBe("+3.12");
    expect(formatSigned(-0.38, "%")).toBe("−0.38%");
    expect(formatSigned(0)).toBe("0.00");
    expect(formatNumber(null)).toBe("—");
  });
});

describe("shortExchange", () => {
  it("shortens common exchange names", () => {
    expect(shortExchange("NASDAQ NMS - GLOBAL MARKET")).toBe("NASDAQ");
    expect(shortExchange("NEW YORK STOCK EXCHANGE, INC.")).toBe("NYSE");
    expect(shortExchange("NYSE ARCA")).toBe("NYSE ARCA");
    expect(shortExchange("TORONTO")).toBe("TORONTO");
    expect(shortExchange(null)).toBeNull();
  });
});
