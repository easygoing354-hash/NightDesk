import { describe, expect, it } from "vitest";
import { buildPortfolio, parsePortfolio } from "./portfolio";

describe("parsePortfolio", () => {
  it("reads symbol:shares:cost and skips junk", () => {
    expect(parsePortfolio("amd:10:100, ORCL:5:50,bad,X:0:1")).toEqual([
      { symbol: "AMD", shares: 10, cost: 100 },
      { symbol: "ORCL", shares: 5, cost: 50 },
    ]);
    expect(parsePortfolio(undefined)).toEqual([]);
  });
});

describe("buildPortfolio", () => {
  const holdings = parsePortfolio("AMD:10:100,ORCL:30:50");
  const quotes = new Map([
    ["AMD", { price: 200, previousClose: 190 }], // 2000 now, cost 1000
    ["ORCL", { price: 100, previousClose: 100 }], // 3000 now, cost 1500
  ]);
  const data = buildPortfolio(holdings, quotes);

  it("gives each holding's share of the value, largest first", () => {
    expect(data.rows.map((r) => [r.symbol, r.weight])).toEqual([
      ["ORCL", 60],
      ["AMD", 40],
    ]);
  });

  it("works out today's and since-bought changes in percent", () => {
    expect(data.rows[1].dayChangePercent).toBeCloseTo((200 / 190 - 1) * 100);
    expect(data.rows[1].gainPercent).toBeCloseTo(100);
    expect(data.dayChangePercent).toBeCloseTo((5000 / 4900 - 1) * 100);
    expect(data.gainPercent).toBeCloseTo(100);
  });

  it("never includes dollar amounts or share counts", () => {
    expect(JSON.stringify(data)).not.toMatch(/shares|cost|value/);
  });
});
