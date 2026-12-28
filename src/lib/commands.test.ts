import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

describe("parseCommand", () => {
  it("reads TICKER FUNCTION", () => {
    expect(parseCommand("aapl des", null)).toEqual({
      kind: "function",
      fn: "DES",
      ticker: "AAPL",
      typedTicker: true,
    });
  });

  it("accepts FUNCTION TICKER too", () => {
    expect(parseCommand("FA msft", null)).toEqual({
      kind: "function",
      fn: "FA",
      ticker: "MSFT",
      typedTicker: true,
    });
  });

  it("opens DES when only a ticker is typed", () => {
    expect(parseCommand("  nvda ", null)).toEqual({
      kind: "function",
      fn: "DES",
      ticker: "NVDA",
      typedTicker: true,
    });
  });

  it("keeps the current ticker when only a function is typed", () => {
    expect(parseCommand("fa", "AAPL")).toEqual({
      kind: "function",
      fn: "FA",
      ticker: "AAPL",
      typedTicker: false,
    });
  });

  it("asks for a ticker when a stock function has none", () => {
    expect(parseCommand("FA", null)).toMatchObject({ kind: "error" });
  });

  it("opens functions that need no ticker", () => {
    expect(parseCommand("mkt", null)).toEqual({
      kind: "function",
      fn: "MKT",
      ticker: null,
      typedTicker: false,
    });
    expect(parseCommand("w", null)).toMatchObject({ fn: "W" });
  });

  it("tells W whether a ticker was typed (to add it to the watchlist)", () => {
    expect(parseCommand("tsla w", "AAPL")).toMatchObject({ fn: "W", ticker: "TSLA", typedTicker: true });
    expect(parseCommand("w", "AAPL")).toMatchObject({ fn: "W", ticker: "AAPL", typedTicker: false });
  });

  it("supports tickers with a dot or dash", () => {
    expect(parseCommand("BRK.B DES", null)).toMatchObject({ ticker: "BRK.B" });
  });

  it("goes home", () => {
    expect(parseCommand("home", "AAPL")).toEqual({ kind: "home" });
  });

  it("says GP was removed and points to DES", () => {
    for (const text of ["aapl gp", "gp aapl"]) {
      const command = parseCommand(text, null);
      expect(command).toMatchObject({ kind: "error" });
      expect(command.kind === "error" && command.message).toContain("AAPL DES");
    }
    expect(parseCommand("gp", "MSFT")).toMatchObject({ kind: "error" });
  });

  it("gives an example, not HELP, for an unknown function", () => {
    const command = parseCommand("AAPL XYZ", null);
    expect(command.kind === "error" && command.message).toBe("Unknown function: XYZ, e.g. AAPL DES");
  });

  it("opens the stock page for the removed company news command", () => {
    expect(parseCommand("AMD CN", null)).toEqual({ kind: "function", fn: "DES", ticker: "AMD", typedTicker: true });
    expect(parseCommand("CN", "ORCL", "FA")).toEqual({ kind: "function", fn: "DES", ticker: "ORCL", typedTicker: false });
    expect(parseCommand("BTC CN", null)).toMatchObject({ fn: "DES", ticker: "BTC" });
  });

  it("opens NOTES on the loaded stock, or the first holding when none is loaded", () => {
    expect(parseCommand("NOTES", null)).toMatchObject({ fn: "NOTES", ticker: "AMD" });
    expect(parseCommand("grades", "ORCL")).toMatchObject({ fn: "NOTES", ticker: "ORCL" });
  });

  it("rejects unknown functions and junk", () => {
    expect(parseCommand("AAPL XYZ", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("a b c", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("$$$", null)).toMatchObject({ kind: "error" });
  });

  describe("a ticker typed alone", () => {
    it("keeps the stock screen you are on", () => {
      for (const fn of ["DES", "FA", "CH", "EXP", "PROJ", "NOTES"] as const) {
        expect(parseCommand("msft", "AAPL", fn)).toEqual({
          kind: "function",
          fn,
          ticker: "MSFT",
          typedTicker: true,
        });
      }
    });

    it("opens DES from screens without a ticker", () => {
      for (const fn of [null, "W", "PORT", "MKT", "COMP"] as const) {
        expect(parseCommand("msft", "AAPL", fn)).toMatchObject({ fn: "DES", ticker: "MSFT" });
      }
    });

    it("opens the crypto card for BTC and ETH even on a stock screen", () => {
      expect(parseCommand("btc", "AAPL", "PROJ")).toMatchObject({ fn: "DES", ticker: "BTC" });
    });

    it("still follows TICKER FUNCTION when both are typed", () => {
      expect(parseCommand("msft des", "AAPL", "PROJ")).toMatchObject({ fn: "DES", ticker: "MSFT" });
      expect(parseCommand("msft fa", "AAPL", "CH")).toMatchObject({ fn: "FA", ticker: "MSFT" });
    });
  });
});
