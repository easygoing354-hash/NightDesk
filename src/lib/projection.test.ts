import { describe, expect, it } from "vitest";
import {
  cagr,
  dollarsAndCents,
  emptyInputs,
  nextEntryIndex,
  parseNumber,
  parseSaved,
  project,
  shiftToYear,
  wholeDollars,
  wholePercent,
  yearCovered,
} from "./projection";

// Adobe's numbers from the original tool's screenshot.
const adobe = { revenue: 26_642_000_000, netIncome: 7_122_360_000, shares: 389_200_000, firstYear: 2026 };

describe("projection", () => {
  it("starts from the actual year with the default P/E of 20 and 30", () => {
    const [first, second] = project(adobe, emptyInputs(), 202.45);
    expect(first.year).toBe(2026);
    expect(wholePercent(first.margin)).toBe("27%");
    expect(dollarsAndCents(first.eps)).toBe("$18.30");
    expect(Math.round(first.priceLow)).toBe(366);
    expect(Math.round(first.priceHigh)).toBe(549);
    expect(first.cagrLow).toBeNull();
    // Nothing entered yet: $0, like the original.
    expect(second.revenue).toBe(0);
    expect(second.priceHigh).toBe(0);
  });

  it("grows revenue and net income year by year and prices them", () => {
    const inputs = emptyInputs();
    inputs.revGrowth = ["10", "10%", "10", "10"];
    inputs.niGrowth = ["20", "20", "20", ""];
    inputs.peLow = ["20", "20", "20", "20", "20"];
    inputs.peHigh = ["30", "30", "30", "30", "30"];
    const years = project(adobe, inputs, 202.45);
    expect(years.map((y) => y.year)).toEqual([2026, 2027, 2028, 2029, 2030]);
    expect(years[1].revenue).toBeCloseTo(26_642_000_000 * 1.1);
    expect(years[2].netIncome).toBeCloseTo(7_122_360_000 * 1.44);
    expect(years[2].priceLow).toBeCloseTo((7_122_360_000 * 1.44 / 389_200_000) * 20);
    // CAGR from the third column on, over the number of years since today.
    expect(years[1].cagrLow).toBeNull();
    expect(years[2].cagrLow).toBeCloseTo(cagr(202.45, years[2].priceLow, 2));
    // A year without net income growth goes to $0.
    expect(years[4].netIncome).toBe(0);
    expect(years[4].cagrHigh).toBe(0);
  });

  it("moves a loss toward profit when it grows", () => {
    const loss = { ...adobe, netIncome: -100 };
    const inputs = { ...emptyInputs(), revGrowth: ["0", "", "", ""], niGrowth: ["50", "", "", ""] };
    const years = project(loss, inputs, 10);
    expect(years[1].netIncome).toBe(-50);
    expect(years[1].priceLow).toBe(0);
  });

  it("works out yearly returns", () => {
    expect(cagr(100, 121, 2)).toBeCloseTo(10);
    expect(cagr(100, 0, 3)).toBe(0);
  });

  it("reads typed numbers and formats the table", () => {
    expect(parseNumber("35%")).toBe(35);
    expect(parseNumber(" -2.5 ")).toBe(-2.5);
    expect(parseNumber("-")).toBeNull();
    expect(parseNumber("abc")).toBeNull();
    expect(wholeDollars(26_642_000_000)).toBe("$26,642,000,000");
  });

  it("keeps good saves, drops broken ones, and moves old saves to this year", () => {
    const good = { inputs: emptyInputs(), savedAt: "2026-12-18T00:00:00Z", firstYear: 2026 };
    good.inputs.revGrowth = ["30", "25", "20", "15"];
    good.inputs.peLow = ["20", "21", "22", "23", "24"];
    const saved = parseSaved(JSON.stringify({ CELH: good, BAD: { inputs: {} } }));
    expect(Object.keys(saved)).toEqual(["CELH"]);
    expect(parseSaved("not json")).toEqual({});

    const nextYear = shiftToYear(saved.CELH, 2027);
    expect(nextYear.revGrowth).toEqual(["25", "20", "15", ""]);
    expect(nextYear.peLow).toEqual(["21", "22", "23", "24", ""]);
    expect(shiftToYear(saved.CELH, 2026)).toEqual(saved.CELH.inputs);
  });
});

describe("yearCovered (the first column's year)", () => {
  // The last quarter each holding had reported on January 1, 2027, then the
  // quarters after it. Their fiscal years end in May, December, March and December.
  const holdings = {
    ORCL: { onJan1: "2026-11-30", still2026: ["2027-02-28", "2027-05-31"], first2027: "2027-08-31" },
    AMD: { onJan1: "2026-09-26", still2026: ["2026-12-26", "2027-03-27", "2027-06-26"], first2027: "2027-09-25" },
    ELF: { onJan1: "2026-09-30", still2026: ["2026-12-31", "2027-03-31", "2027-06-30"], first2027: "2027-09-30" },
    CELH: { onJan1: "2026-09-30", still2026: ["2026-12-31", "2027-03-31", "2027-06-30"], first2027: "2027-09-30" },
  };

  it.each(Object.entries(holdings))("%s moves to 2027 only once most of the results are 2027's", (_, h) => {
    expect(yearCovered(h.onJan1)).toBe(2026);
    for (const end of h.still2026) expect(yearCovered(end)).toBe(2026);
    expect(yearCovered(h.first2027)).toBe(2027);
  });

  it("keeps a projection saved in 2026 whole until then, and moves it one year after", () => {
    const inputs = { ...emptyInputs(), revGrowth: ["30", "25", "20", "15"] };
    const saved = { inputs, savedAt: "2026-12-20T00:00:00Z", firstYear: 2026 };
    expect(shiftToYear(saved, yearCovered("2026-09-26")).revGrowth).toEqual(["30", "25", "20", "15"]);
    expect(shiftToYear(saved, yearCovered("2027-09-25")).revGrowth).toEqual(["25", "20", "15", ""]);
  });
});

describe("nextEntryIndex (Enter in the PROJ boxes)", () => {
  it("moves right, and from the end of a row to the next row's first box", () => {
    // Two rows of five boxes: 0–4, then 5–9.
    expect(nextEntryIndex(0, 10, false)).toBe(1);
    expect(nextEntryIndex(4, 10, false)).toBe(5);
  });

  it("goes back one with Shift+Enter, across rows too", () => {
    expect(nextEntryIndex(5, 10, true)).toBe(4);
    expect(nextEntryIndex(3, 10, true)).toBe(2);
  });

  it("stays put at the first and last box", () => {
    expect(nextEntryIndex(0, 10, true)).toBe(0);
    expect(nextEntryIndex(9, 10, false)).toBe(9);
    expect(nextEntryIndex(-1, 10, false)).toBe(-1);
  });
});
