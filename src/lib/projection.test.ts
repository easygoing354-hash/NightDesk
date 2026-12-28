import { describe, expect, it } from "vitest";
import {
  adjustedEps,
  cagr,
  dollarsAndCents,
  emptyCases,
  emptyInputs,
  isBlank,
  nextEntryIndex,
  parseNumber,
  outlook,
  parseSaved,
  project,
  shiftToYear,
  toSaved,
  wholeDollars,
  wholePercent,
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

    const nextYear = shiftToYear(saved.CELH, 2027).base;
    expect(nextYear.revGrowth).toEqual(["25", "20", "15", ""]);
    expect(nextYear.peLow).toEqual(["21", "22", "23", "24", ""]);
    expect(shiftToYear(saved.CELH, 2026).base).toEqual(saved.CELH.inputs);
  });
});

describe("bearish, base and bullish cases", () => {
  const now = new Date("2026-12-28T00:00:00Z");
  const grown = (rate: string) => ({ ...emptyInputs(), revGrowth: [rate, rate, rate, rate], niGrowth: [rate, rate, rate, rate] });

  it("opens a save from before there were three cases as the base case", () => {
    const old = JSON.stringify({ AMD: { inputs: grown("20"), savedAt: now.toISOString(), firstYear: 2026 } });
    const cases = shiftToYear(parseSaved(old).AMD, 2026);
    expect(cases.base).toEqual(grown("20"));
    expect(isBlank(cases.bear)).toBe(true);
    expect(isBlank(cases.bull)).toBe(true);
  });

  it("saves and reads back all three, and moves them all to a new year", () => {
    const cases = { bear: grown("-5"), base: grown("20"), bull: grown("40") };
    const saved = parseSaved(JSON.stringify({ AMD: toSaved(cases, 2026, now) })).AMD;
    expect(shiftToYear(saved, 2026)).toEqual(cases);
    expect(shiftToYear(saved, 2027).bear.revGrowth).toEqual(["-5", "-5", "-5", ""]);
    expect(shiftToYear(saved, 2027).bull.revGrowth).toEqual(["40", "40", "40", ""]);
  });

  it("leaves blank cases out of the save, and a broken one doesn't lose the rest", () => {
    const saved = toSaved({ ...emptyCases(), base: grown("20") }, 2026, now);
    expect(saved).not.toHaveProperty("bear");
    const read = parseSaved(JSON.stringify({ AMD: { ...saved, bear: { peLow: [] }, bull: grown("40") } })).AMD;
    expect(read.inputs).toEqual(grown("20"));
    expect(read.bear).toBeUndefined();
    expect(read.bull).toEqual(grown("40"));
  });

  it("sums a case up by its last priced year", () => {
    expect(outlook(project(adobe, emptyInputs(), 202.45))).toBeNull();
    const inputs = { ...grown("10"), peLow: ["20", "20", "20", "20", ""], peHigh: ["30", "30", "30", "30", ""] };
    expect(outlook(project(adobe, inputs, 202.45))?.year).toBe(2029);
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

describe("adjustedEps (the last four quarters, non-GAAP)", () => {
  const today = new Date("2026-12-28T00:00:00Z");
  // Celsius's adjusted EPS from its own reports.
  const quarters = [
    { period: "2026-09-30", actual: 0.41 },
    { period: "2026-06-30", actual: 0.36 },
    { period: "2026-03-31", actual: 0.41 },
    { period: "2025-12-31", actual: 0.26 },
  ];

  it("adds up the last four quarters, in any order", () => {
    expect(adjustedEps(quarters, today)).toBeCloseTo(1.44);
    expect(adjustedEps([{ period: "2025-09-30", actual: 9 }, ...quarters], today)).toBeCloseTo(1.44);
  });

  it("gives nothing when a quarter is missing, skipped or old", () => {
    expect(adjustedEps(quarters.slice(1), today)).toBeNull();
    expect(adjustedEps([{ ...quarters[0], actual: null }, ...quarters.slice(1)], today)).toBeNull();
    expect(adjustedEps([...quarters.slice(0, 3), { period: "2025-09-30", actual: 0.42 }], today)).toBeNull();
    expect(adjustedEps(quarters, new Date("2027-08-01T00:00:00Z"))).toBeNull();
  });
});
