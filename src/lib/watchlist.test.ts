import { describe, expect, it } from "vitest";
import { DEFAULT_WATCHLIST, MAX_WATCHLIST, addTicker, parseWatchlist, removeTicker } from "./watchlist";

describe("watchlist", () => {
  it("adds at the top, once", () => {
    expect(addTicker(["MSFT"], "aapl")).toEqual(["AAPL", "MSFT"]);
    expect(addTicker(["AAPL"], "AAPL")).toEqual(["AAPL"]);
    expect(addTicker(["AAPL"], "$$")).toEqual(["AAPL"]);
  });

  it("keeps at most the maximum", () => {
    const full = Array.from({ length: MAX_WATCHLIST }, (_, i) => `T${i}`);
    expect(addTicker(full, "NEW")).toHaveLength(MAX_WATCHLIST);
  });

  it("removes", () => {
    expect(removeTicker(["AAPL", "MSFT"], "AAPL")).toEqual(["MSFT"]);
  });

  it("reads saved lists safely", () => {
    expect(parseWatchlist(null)).toEqual(DEFAULT_WATCHLIST);
    expect(parseWatchlist("not json")).toEqual(DEFAULT_WATCHLIST);
    expect(parseWatchlist('["AAPL", 3, "bad ticker"]')).toEqual(["AAPL"]);
    expect(parseWatchlist("[]")).toEqual([]);
  });
});
