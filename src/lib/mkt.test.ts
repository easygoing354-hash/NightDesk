import { describe, expect, it } from "vitest";
import { BIG_NAMES, SECTORS, byChange, findSector, fromFmpMovers, pickMovers, type MarketQuote } from "./mkt";

const q = (symbol: string, changePercent: number | null, price: number | null = 10): MarketQuote => ({
  symbol,
  name: symbol,
  price,
  change: changePercent,
  changePercent,
});

describe("MKT lists", () => {
  it("has the 11 sectors, each with its biggest companies", () => {
    expect(SECTORS).toHaveLength(11);
    expect(new Set(SECTORS.map((s) => s.etf)).size).toBe(11);
    for (const s of SECTORS) expect(s.names.length).toBeGreaterThanOrEqual(5);
    expect(findSector("xlk")?.names.map((n) => n.symbol)).toContain("AMD");
    expect(findSector("NOPE")).toBeUndefined();
    expect(BIG_NAMES).toHaveLength(33);
  });
});

describe("movers", () => {
  it("sorts by change with unknown changes last", () => {
    expect(byChange([q("A", 1), q("B", null), q("C", 3), q("D", -2)]).map((x) => x.symbol)).toEqual([
      "C",
      "A",
      "D",
      "B",
    ]);
  });

  it("picks gainers biggest first and losers biggest drop first", () => {
    const m = pickMovers([q("A", 1), q("B", -5), q("C", 3), q("D", -2), q("E", 0), q("F", 4, null)], 2);
    expect(m.gainers.map((x) => x.symbol)).toEqual(["C", "A"]);
    expect(m.losers.map((x) => x.symbol)).toEqual(["B", "D"]);
  });

  it("cleans FMP's lists: listed stocks over $1 only", () => {
    const rows = fromFmpMovers(
      [
        { symbol: "BACK", name: "Penny", price: 0.0001, change: 0.0001, changesPercentage: 9900, exchange: "OTC" },
        { symbol: "OTCX", name: "Otc", price: 5, change: 2, changesPercentage: 80, exchange: "OTC" },
        { symbol: "AAA", name: "Aaa", price: 12, change: 3, changesPercentage: 33, exchange: "NASDAQ" },
        { symbol: "BBB", name: "Bbb", price: 40, change: 20, changesPercentage: 50, exchange: "NYSE" },
        { name: "No symbol", price: 40, changesPercentage: 50 },
        { symbol: "DPU", name: "Split glitch", price: 18.5, changesPercentage: 4768, exchange: "NASDAQ" },
        { symbol: "MWEFX", name: "MFS Global Equity", price: 26, changesPercentage: 40, exchange: "NASDAQ" },
        { symbol: "SOXS", name: "Direxion Daily Semiconductor Bear 3X ETF", price: 32, changesPercentage: 26 },
        { symbol: "MIGH", name: "Investors Growth Stock Fund", price: 27, changesPercentage: 25 },
      ],
      "up",
    );
    expect(rows.map((r) => r.symbol)).toEqual(["BBB", "AAA"]);

    const down = fromFmpMovers(
      [
        { symbol: "X", price: 5, changesPercentage: -10, exchange: "NYSE" },
        { symbol: "Y", price: 5, changesPercentage: -30, exchange: "NASDAQ" },
      ],
      "down",
    );
    expect(down.map((r) => r.symbol)).toEqual(["Y", "X"]);
    expect(down[0].name).toBe("Y");
  });
});
