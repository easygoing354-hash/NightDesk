import { describe, expect, it } from "vitest";
import {
  DEFAULT_WATCHLIST,
  DRIVE_WATCHLIST,
  MAX_WATCHLIST,
  addTicker,
  parseWatchlist,
  removeTicker,
  tickersInTab,
  watchTabs,
  withDriveList,
} from "./watchlist";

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

  it("adds the Drive list to a saved one, without repeats, and takes SPY out", () => {
    const merged = withDriveList(["SPY", "BTC", "AMD"]);
    expect(merged.slice(0, 3)).toEqual(["BTC", "AMD", "TTWO"]);
    expect(merged).not.toContain("SPY");
    expect(merged).toHaveLength(DRIVE_WATCHLIST.length + 1);
    expect(DEFAULT_WATCHLIST).not.toContain("SPY");
    expect(DEFAULT_WATCHLIST.length).toBeLessThanOrEqual(MAX_WATCHLIST);
  });

  it("splits the list into tabs: holdings, sectors, other, all", () => {
    const list = ["BTC", "AMD", "ELF", "NVDA", "JPM"];
    expect(watchTabs(list)).toEqual(["Holdings", "Semiconductors", "Financials & fintech", "Mag 7", "Other", "All"]);
    expect(tickersInTab(list, "Holdings")).toEqual(["AMD", "ELF"]);
    expect(tickersInTab(list, "Semiconductors")).toEqual(["AMD", "NVDA"]);
    expect(tickersInTab(list, "Other")).toEqual(["BTC"]);
    expect(tickersInTab(list, "All")).toEqual(list);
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
