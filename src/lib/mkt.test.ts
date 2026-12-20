import { describe, expect, it } from "vitest";
import {
  MOVER_NAMES,
  MOVER_REFRESH_MS,
  SECTORS,
  byChange,
  findSector,
  moverGroups,
  moverSlot,
  pickMovers,
  vixColourValue,
  vixFromCboe,
  vixFromFmp,
  type MarketQuote,
} from "./mkt";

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
  });

  it("picks movers from about 80 well-known companies, each once", () => {
    expect(MOVER_NAMES.length).toBeGreaterThanOrEqual(75);
    expect(MOVER_NAMES.length).toBeLessThanOrEqual(85);
    expect(new Set(MOVER_NAMES.map((n) => n.symbol)).size).toBe(MOVER_NAMES.length);
    expect(MOVER_NAMES.map((n) => n.symbol)).toEqual(expect.arrayContaining(["AAPL", "JPM", "PLTR", "NKE"]));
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

  it("fetches movers in groups of 20 that take turns refreshing", () => {
    const groups = moverGroups();
    expect(groups.length).toBe(Math.ceil(MOVER_NAMES.length / 20));
    expect(groups.every((g) => g.length <= 20)).toBe(true);
    expect(groups.flat()).toEqual(MOVER_NAMES);

    // Walk through 10 minutes, a second at a time: each group changes slot every
    // 5 minutes, and never two groups in the same minute.
    const changes: { group: number; at: number }[] = [];
    const start = 1_800_000_000_000;
    for (let t = start + 1000; t <= start + 2 * MOVER_REFRESH_MS; t += 1000) {
      for (let g = 0; g < 4; g++) {
        if (moverSlot(g, 4, t) !== moverSlot(g, 4, t - 1000)) changes.push({ group: g, at: t });
      }
    }
    for (let g = 0; g < 4; g++) expect(changes.filter((c) => c.group === g)).toHaveLength(2);
    const times = changes.map((c) => c.at).sort((a, b) => a - b);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(60_000);
  });
});

describe("VIX", () => {
  it("reads FMP's quote (new and old field names)", () => {
    expect(vixFromFmp([{ symbol: "^VIX", price: 17.2, change: 1.1, changePercentage: 6.8 }])).toEqual({
      level: 17.2,
      change: 1.1,
      changePercent: 6.8,
      source: "fmp",
    });
    expect(vixFromFmp([{ price: 15, change: -1, changesPercentage: -6.25 }])?.changePercent).toBe(-6.25);
    expect(vixFromFmp([])).toBeNull();
    expect(vixFromFmp({ "Error Message": "Special Endpoint" })).toBeNull();
  });

  it("reads Cboe's delayed quote", () => {
    const body = {
      timestamp: "2026-12-18 16:15:00",
      data: { symbol: "^VIX", current_price: 16.4, price_change: -0.9, price_change_percent: -5.2 },
    };
    expect(vixFromCboe(body)).toEqual({ level: 16.4, change: -0.9, changePercent: -5.2, source: "cboe" });
    expect(vixFromCboe({ data: {} })).toBeNull();
    expect(vixFromCboe(null)).toBeNull();
  });

  it("colours a rising VIX red and a falling one green", () => {
    // directionClass shows positive values green, negative red.
    expect(vixColourValue(6.8)).toBe(-6.8);
    expect(vixColourValue(-5.2)).toBe(5.2);
    expect(vixColourValue(null)).toBeNull();
  });
});
