import { describe, expect, it } from "vitest";
import { buildSuggestions } from "./search";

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
