import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";

describe("parseCommand", () => {
  it("reads TICKER FUNCTION", () => {
    expect(parseCommand("aapl des", null)).toEqual({
      kind: "function",
      fn: "DES",
      ticker: "AAPL",
    });
  });

  it("accepts FUNCTION TICKER too", () => {
    expect(parseCommand("GP msft", null)).toEqual({
      kind: "function",
      fn: "GP",
      ticker: "MSFT",
    });
  });

  it("opens DES when only a ticker is typed", () => {
    expect(parseCommand("  nvda ", null)).toEqual({
      kind: "function",
      fn: "DES",
      ticker: "NVDA",
    });
  });

  it("keeps the current ticker when only a function is typed", () => {
    expect(parseCommand("fa", "AAPL")).toEqual({
      kind: "function",
      fn: "FA",
      ticker: "AAPL",
    });
  });

  it("asks for a ticker when a stock function has none", () => {
    expect(parseCommand("GP", null)).toMatchObject({ kind: "error" });
  });

  it("opens functions that need no ticker", () => {
    expect(parseCommand("help", null)).toEqual({
      kind: "function",
      fn: "HELP",
      ticker: null,
    });
    expect(parseCommand("?", "AAPL")).toMatchObject({ fn: "HELP" });
    expect(parseCommand("w", null)).toMatchObject({ fn: "W" });
  });

  it("supports tickers with a dot or dash", () => {
    expect(parseCommand("BRK.B DES", null)).toMatchObject({ ticker: "BRK.B" });
  });

  it("goes home", () => {
    expect(parseCommand("home", "AAPL")).toEqual({ kind: "home" });
  });

  it("rejects unknown functions and junk", () => {
    expect(parseCommand("AAPL XYZ", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("a b c", null)).toMatchObject({ kind: "error" });
    expect(parseCommand("$$$", null)).toMatchObject({ kind: "error" });
  });
});
