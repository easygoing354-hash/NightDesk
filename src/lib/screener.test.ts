import { describe, expect, it } from "vitest";
import { parseFilters, screenerParams, toScreenerRows, type FmpScreenerItem } from "./screener";

describe("screener filters", () => {
  it("reads filters and ignores unknown values", () => {
    const f = parseFilters(new URLSearchParams("sector=Energy&size=mega&dividend=yes&swing=nope"));
    expect(f).toEqual({ sector: "Energy", size: "mega", dividend: "yes", swing: "any" });
    expect(parseFilters(new URLSearchParams("sector=Hacking")).sector).toBe("");
  });

  it("turns filters into the provider's question", () => {
    const p = screenerParams({ sector: "Energy", size: "mid", dividend: "yes", swing: "calm" });
    expect(p).toMatchObject({
      sector: "Energy",
      marketCapMoreThan: "2000000000",
      marketCapLowerThan: "10000000000",
      dividendMoreThan: "0",
      betaLowerThan: "1",
      country: "US",
      isEtf: "false",
    });
    const any = screenerParams({ sector: "", size: "any", dividend: "any", swing: "any" });
    expect(any.sector).toBeUndefined();
    expect(any.marketCapMoreThan).toBeUndefined();
  });
});

describe("screener rows", () => {
  const item = (symbol: string, marketCap: number, extra: Partial<FmpScreenerItem> = {}): FmpScreenerItem => ({
    symbol,
    companyName: `${symbol} Inc`,
    marketCap,
    sector: "Technology",
    industry: "Semiconductors",
    beta: 1.2,
    price: 100,
    lastAnnualDividend: 2,
    exchangeShortName: "NASDAQ",
    ...extra,
  });

  it("keeps main exchanges, largest first, with dividend yield", () => {
    const rows = toScreenerRows([
      item("SMALL", 1e9),
      item("BIG", 9e9),
      item("OTCX", 5e9, { exchangeShortName: "OTC" }),
      item("BIG", 9e9),
      item("NODIV", 2e9, { lastAnnualDividend: 0, price: null }),
    ]);
    expect(rows.map((r) => r.symbol)).toEqual(["BIG", "NODIV", "SMALL"]);
    expect(rows[0].dividendYield).toBe(2);
    expect(rows[1].dividendYield).toBeNull();
  });
});
