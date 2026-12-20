import { describe, expect, it, vi } from "vitest";
import { buildSuggestions, findSuggestions, searchIndex, type IndexRow } from "./search";

const r = (symbol: string, type = "Common Stock") => ({
  symbol,
  displaySymbol: symbol,
  description: `${symbol} INC`,
  type,
});

describe("buildSuggestions", () => {
  it("puts the exact ticker first, then tickers that start with the text", () => {
    const list = buildSuggestions("app", [r("XAPP"), r("APPN"), r("APP")]);
    expect(list.map((s) => s.symbol)).toEqual(["APP", "APPN", "XAPP"]);
  });

  it("drops odd kinds, odd symbols and repeats", () => {
    const list = buildSuggestions("a", [r("AAPL"), r("AAPL"), r("A1", "Warrant"), r("A^B"), r("SPY", "ETP")]);
    expect(list.map((s) => s.symbol)).toEqual(["AAPL", "SPY"]);
  });

  it("keeps at most the limit", () => {
    expect(buildSuggestions("a", ["A", "AA", "AB", "AC"].map((s) => r(s)), 2)).toHaveLength(2);
  });
});

// A small stand-in for src/data/search-index.json, largest companies first.
const INDEX: IndexRow[] = [
  ["AAPL", "APPLE INC."],
  ["AMZN", "AMAZON COM INC"],
  ["AMD", "ADVANCED MICRO DEVICES INC"],
  ["APLE", "APPLE HOSPITALITY REIT, INC."],
  ["AM", "ANTERO MIDSTREAM CORP"],
  ["AMDL", "SOME AMD FUND"],
  ["PINE", "ALPINE INCOME PROPERTY TRUST"],
];

describe("searchIndex", () => {
  it("puts the exact ticker first, then tickers that start with the text", () => {
    expect(searchIndex("am", INDEX).map((s) => s.symbol)).toEqual(["AM", "AMZN", "AMD", "AMDL"]);
    expect(searchIndex("AMD", INDEX).map((s) => s.symbol)).toEqual(["AMD", "AMDL"]);
  });

  it("matches the start of a word in the company name", () => {
    expect(searchIndex("APPLE", INDEX)).toEqual([
      { symbol: "AAPL", name: "APPLE INC." },
      { symbol: "APLE", name: "APPLE HOSPITALITY REIT, INC." },
    ]);
    // "ALPINE" holds "PINE", but not at the start of a word.
    expect(searchIndex("INCOME", INDEX).map((s) => s.symbol)).toEqual(["PINE"]);
  });

  it("keeps ticker matches ahead of name matches, and at most the limit", () => {
    expect(searchIndex("A", INDEX, 3).map((s) => s.symbol)).toEqual(["AAPL", "AMZN", "AMD"]);
  });
});

describe("findSuggestions", () => {
  it("answers from the saved list without calling Finnhub", async () => {
    const finnhub = vi.fn(async () => []);
    const list = await findSuggestions("AMD", INDEX, finnhub);
    expect(list[0].symbol).toBe("AMD");
    expect(finnhub).not.toHaveBeenCalled();
  });

  it("asks Finnhub only when the saved list finds nothing", async () => {
    const finnhub = vi.fn(async () => [r("SPY", "ETP"), r("SPYG", "ETP")]);
    const list = await findSuggestions("SPY", INDEX, finnhub);
    expect(finnhub).toHaveBeenCalledWith("SPY");
    expect(list.map((s) => s.symbol)).toEqual(["SPY", "SPYG"]);
  });

  it("keeps Bitcoin on top", async () => {
    const index: IndexRow[] = [["BTCS", "BTCS INC."], ["BTC", "GRAYSCALE BITCOIN MINI TRUST"]];
    const list = await findSuggestions("BTC", index, async () => []);
    expect(list.map((s) => s.symbol)).toEqual(["BTC", "BTCS"]);
    expect(list[0].name).toBe("BITCOIN (CRYPTO)");
  });
});
