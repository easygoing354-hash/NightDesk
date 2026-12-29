import { describe, expect, it } from "vitest";
import starters from "../data/starter-projections.json";
import {
  cagr,
  dollarsAndCents,
  emptyCases,
  emptyInputs,
  nonGaapYear,
  isBlank,
  isFiledEps,
  nextEntryIndex,
  parseNumber,
  outlook,
  parseSaved,
  pickShares,
  project,
  shiftToYear,
  shiftCases,
  toSaved,
  withSaved,
  withoutRemovedStarters,
  withStarters,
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
    const saved = parseSaved(JSON.stringify({ AMD: toSaved(cases, { firstYear: 2026, earnings: "nongaap" }, now) })).AMD;
    expect(shiftToYear(saved, 2026)).toEqual(cases);
    expect(shiftToYear(saved, 2027).bear.revGrowth).toEqual(["-5", "-5", "-5", ""]);
    expect(shiftToYear(saved, 2027).bull.revGrowth).toEqual(["40", "40", "40", ""]);
  });

  it("leaves blank cases out of the save, and a broken one doesn't lose the rest", () => {
    const saved = toSaved({ ...emptyCases(), base: grown("20") }, { firstYear: 2026, earnings: "nongaap" }, now);
    expect(saved).not.toHaveProperty("bear");
    const read = parseSaved(JSON.stringify({ AMD: { ...saved, bear: { peLow: [] }, bull: grown("40") } })).AMD;
    expect(read.inputs).toEqual(grown("20"));
    expect(read.bear).toBeUndefined();
    expect(read.bull).toEqual(grown("40"));
  });

  it("sums a case up by its last filled-in year", () => {
    expect(outlook(project(adobe, emptyInputs(), 202.45), emptyInputs())).toBeNull();
    const inputs = { ...grown("10"), peLow: ["20", "20", "20", "20", ""], peHigh: ["30", "30", "30", "30", ""] };
    expect(outlook(project(adobe, inputs, 202.45), inputs)?.year).toBe(2029);
  });

  it("shows where a case that ends in a loss ends, not its last good year", () => {
    const pe = { peLow: ["20", "20", "20", "20", "20"], peHigh: ["30", "30", "30", "30", "30"] };
    const falls = { ...emptyInputs(), ...pe, niGrowth: ["10", "10", "-150", "-10"] };
    expect(outlook(project(adobe, falls, 202.45), falls)).toMatchObject({ year: 2030, priceHigh: 0 });
    const loser = { ...adobe, netIncome: -1e9 };
    expect(outlook(project(loser, { ...falls, niGrowth: ["10", "10", "10", "10"] }, 5), { ...falls, niGrowth: ["10", "10", "10", "10"] })).toMatchObject({ year: 2030, priceHigh: 0 });
    // A negative P/E doesn't turn a loss into a price.
    expect(project(loser, { ...falls, peLow: ["-20", "", "", "", ""] }, 5)[0].priceLow).toBe(0);
  });

  it("saving one stock never touches another, even one it can't read", () => {
    const amd = toSaved({ ...emptyCases(), base: grown("20") }, { firstYear: 2026, earnings: "nongaap" }, now);
    const stored = JSON.stringify({ PLTR: { inputs: "from another version" }, META: { ...amd, bear: { peLow: [] } } });
    const next = JSON.parse(withSaved(stored, "AMD", amd)!);
    expect(next).toEqual({ ...JSON.parse(stored), AMD: amd });
    expect(JSON.parse(withSaved(JSON.stringify(next), "AMD", null)!)).toEqual(JSON.parse(stored));
    expect(withSaved("{broken", "AMD", amd)).toBeNull();
    expect(JSON.parse(withSaved(null, "AMD", amd)!)).toEqual({ AMD: amd });
  });

  it("adds the ready-made projections without touching the owner's own", () => {
    const mine = toSaved({ ...emptyCases(), base: grown("33") }, { firstYear: 2026, earnings: "nongaap" }, now);
    const stored = JSON.stringify({ META: mine, PLTR: "not readable by this version" });
    const next = JSON.parse(withStarters(stored, starters as Parameters<typeof withStarters>[1])!);
    expect(next.META).toEqual(mine);
    expect(next.PLTR).toBe("not readable by this version");
    expect(next.MCD).toEqual(starters.MCD);
    expect(withStarters("{broken", starters as Parameters<typeof withStarters>[1])).toBeNull();
    // Every ready-made one reads back whole, with its three cases.
    const read = parseSaved(withStarters(null, starters as Parameters<typeof withStarters>[1]));
    expect(read).toEqual(starters);
    expect(Object.values(read).every((s) => s.bear && s.bull)).toBe(true);
  });

  it("takes out the five removed ready-made ones, but never the owner's own version", () => {
    const readyMade = starters.IREN;
    const mine = toSaved({ ...emptyCases(), base: grown("33") }, { firstYear: 2026, earnings: "gaap" }, now);
    const stored = JSON.stringify({ META: starters.META, IREN: readyMade, APLD: readyMade, HUT: mine, WULF: "not readable", CORZ: readyMade });
    expect(JSON.parse(withoutRemovedStarters(stored)!)).toEqual({ META: starters.META, IREN: readyMade, HUT: mine, WULF: "not readable" });
    expect(withoutRemovedStarters("{broken")).toBeNull();
    expect(withoutRemovedStarters(null)).toBe("{}");
    expect(Object.keys(starters).sort()).toEqual(["AVGO", "CRWV", "IREN", "MCD", "META", "ONDS", "PLTR"]);
  });

  it("keeps entries with their years when the first year moves on while the page is open", () => {
    const cases = { ...emptyCases(), base: { ...emptyInputs(), revGrowth: ["11", "12", "13", "14"] } };
    expect(shiftCases(cases, 1).base.revGrowth).toEqual(["12", "13", "14", ""]);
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

describe("the first year, non-GAAP", () => {
  const today = new Date("2026-12-28T00:00:00Z");
  type Row = [fiscalYear: number, quarter: number, eps: number, period: string];
  const reported = (rows: Row[]) => rows.map(([year, quarter, actual, period]) => ({ year, quarter, actual, period }));
  const filed = (rows: [string, number][]) => rows.map(([end, revenue]) => ({ end, revenue }));

  // Finnhub's answers on December 28, 2026, and revenue (millions) from the SEC filings.
  const amd = {
    quarters: reported([
      [2026, 3, 2.09, "2026-09-30"],
      [2026, 2, 1.66, "2026-06-30"],
      [2026, 1, 1.37, "2026-03-31"],
      [2025, 4, 1.53, "2025-12-31"],
    ]),
    forecasts: [
      { year: 2027, quarter: 1, epsEstimate: 3.3374, revenueEstimate: 19_220 },
      { year: 2026, quarter: 4, epsEstimate: 2.9772, revenueEstimate: 17_224 },
    ],
    filed: filed([["2025-12-27", 10_270], ["2026-03-28", 10_253], ["2026-06-27", 11_536], ["2026-09-26", 13_377]]),
  };
  const oracle = {
    quarters: reported([
      [2027, 2, 2.04, "2026-12-31"],
      [2027, 1, 1.92, "2026-09-30"],
      [2026, 4, 2.03, "2026-06-30"],
      [2026, 3, 1.79, "2026-03-31"],
    ]),
    forecasts: [{ year: 2027, quarter: 3, epsEstimate: 2.1148, revenueEstimate: 24_322 }],
    filed: filed([["2026-02-28", 17_190], ["2026-05-31", 19_184], ["2026-08-31", 19_345], ["2026-11-30", 22_089]]),
  };
  const elf = {
    quarters: reported([
      [2027, 2, 1.21, "2026-09-30"],
      [2027, 1, 1.75, "2026-06-30"],
      [2026, 4, 0.32, "2026-03-31"],
      [2026, 3, 1.24, "2025-12-31"],
    ]),
    forecasts: [{ year: 2027, quarter: 3, epsEstimate: 0.7838, revenueEstimate: 551.7 }],
    filed: filed([["2025-12-31", 489.5], ["2026-03-31", 449.3], ["2026-06-30", 479.4], ["2026-09-30", 520.8]]),
  };
  const run = (c: typeof amd, date = today) => nonGaapYear(c.quarters, c.forecasts, c.filed, date);

  it("adds the estimate for the quarter not reported yet", () => {
    const year = run(amd)!;
    expect(year).toMatchObject({ year: 2026, covers: { reported: 3, estimated: 1, through: "2026-09-26" } });
    expect(year.eps).toBeCloseTo(1.37 + 1.66 + 2.09 + 2.9772);
    expect(year.revenue).toBe(10_253 + 11_536 + 13_377 + 17_224);
  });

  it("matches fiscal quarters to the calendar year (Oracle ends in May, e.l.f. in March)", () => {
    const orcl = run(oracle)!;
    expect(orcl).toMatchObject({ year: 2026, revenue: 77_808, covers: { reported: 4, estimated: 0, through: "2026-11-30" } });
    expect(orcl.eps).toBeCloseTo(7.78);
    const beauty = run(elf)!;
    expect(beauty).toMatchObject({ year: 2026, covers: { reported: 3, estimated: 1, through: "2026-09-30" } });
    expect(beauty.eps).toBeCloseTo(0.32 + 1.75 + 1.21 + 0.7838);
    expect(beauty.revenue).toBeCloseTo(2001.2);
  });

  it("uses announced revenue until the filing is out", () => {
    const justReported = {
      ...oracle,
      filed: oracle.filed.slice(0, 3),
      forecasts: [{ year: 2027, quarter: 2, epsEstimate: 1.93, revenueEstimate: 21_742, revenueActual: 22_089 }],
    };
    expect(run(justReported)!.revenue).toBe(77_808);
  });

  it("uses the last four reported quarters when an estimate is missing", () => {
    const trailing = run({ ...amd, forecasts: [] })!;
    expect(trailing).toMatchObject({ year: 2026, covers: { kind: "trailing", through: "2026-09-26" } });
    expect(trailing.eps).toBeCloseTo(6.65);
    expect(trailing.revenue).toBe(10_270 + 10_253 + 11_536 + 13_377);
  });

  it("gives nothing rather than a guess, or EPS and revenue for different quarters", () => {
    expect(run({ ...amd, filed: amd.filed.slice(0, 3) })).toBeNull();
    expect(run({ ...amd, quarters: amd.quarters.slice(1) })).toBeNull();
    const skipped = { year: 2025, quarter: 3, period: "2025-09-30", actual: 1.2 };
    expect(run({ ...amd, quarters: [...amd.quarters.slice(0, 3), skipped] })).toBeNull();
    expect(run(amd, new Date("2027-08-01T00:00:00Z"))).toBeNull();
  });

  it("knows when the reported EPS is only the filings' GAAP EPS, and adds up the filed dollars", () => {
    const eps = [1.53, 1.37, 1.66, 2.09];
    const gaap = { ...amd, filed: amd.filed.map((q, i) => ({ ...q, eps: eps[i], netIncome: 100 * i })) };
    expect(run(gaap)!.gaap).toEqual({ filedIncome: 600, estimatedEps: 2.9772 });
    expect(run({ ...gaap, filed: gaap.filed.map((q) => ({ ...q, eps: 0.9 })) })!.gaap).toBeNull();
    expect(run(amd)!.gaap).toBeNull();
  });

  it("tells adjusted EPS from the filings' own (figures of December 28, 2026)", () => {
    const pairs = (reported: number[], filed: number[]) => reported.map((r, i) => ({ reported: r, filed: filed[i] }));
    expect(isFiledEps(pairs([-1.06, -3.13, 0.47], [-1.06, -3.32, 0.47]))).toBe(true); // Core Scientific
    expect(isFiledEps(pairs([-0.92, -1.92, -0.2], [-1.01, -1.94, -0.03]))).toBe(true); // TeraWulf
    expect(isFiledEps(pairs([0.33, 0.41, 0.44], [0.34, 0.41, 0.44]))).toBe(false); // Palantir
    expect(isFiledEps(pairs([-0.57, -0.46, -0.48], [-0.33, -0.63, -0.63]))).toBe(false); // Rivian
    expect(isFiledEps(pairs([-1.12, -1.03, -0.95], [-1.4, -1.14, -1.27]))).toBe(false); // CoreWeave
    expect(isFiledEps([{ reported: 1, filed: null }])).toBe(false);
  });

  it("keeps an estimate when the calendar lists the quarter again without one", () => {
    const twice = { ...amd, forecasts: [...amd.forecasts, { year: 2026, quarter: 4 }] };
    expect(run(twice as typeof amd)).toEqual(run(amd));
  });

  it("skips a newest quarter listed without its result yet", () => {
    const listed = { year: 2026, quarter: 4, period: "2026-12-31", actual: null };
    expect(nonGaapYear([listed, ...amd.quarters], amd.forecasts, amd.filed, today)).toEqual(run(amd));
  });

  it("stays on 2026 on January 1, and moves on when a 2027 quarter is reported", () => {
    expect(run(amd, new Date("2027-01-01T00:00:00Z"))!.year).toBe(2026);
    const spring = {
      quarters: reported([
        [2027, 1, 3.4, "2027-03-31"],
        [2026, 4, 3, "2026-12-31"],
        [2026, 3, 2.09, "2026-09-30"],
        [2026, 2, 1.66, "2026-06-30"],
      ]),
      forecasts: [2, 3, 4].map((quarter) => ({ year: 2027, quarter, epsEstimate: 4, revenueEstimate: 20_000 })),
      filed: filed([["2027-03-27", 19_000]]),
    };
    expect(run(spring, new Date("2027-05-10T00:00:00Z"))).toMatchObject({ year: 2027, covers: { reported: 1, estimated: 3 } });
  });

  it("keeps entries on their own years if the first column moves back", () => {
    const inputs = { ...emptyInputs(), revGrowth: ["28", "29", "30", "31"] };
    const saved = { inputs, firstYear: 2027, savedAt: "2027-03-20T00:00:00Z" };
    expect(shiftToYear(saved, 2026).base.revGrowth).toEqual(["", "28", "29", "30"]);
  });

  it("labels trailing results with the year they mostly fall in", () => {
    expect(yearCovered("2026-09-26")).toBe(2026);
    expect(yearCovered("2027-06-26")).toBe(2026);
    expect(yearCovered("2027-09-25")).toBe(2027);
  });
});

describe("pickShares", () => {
  it("uses diluted shares when they're near the shares outstanding", () => {
    expect(pickShares(2_573e6, 2_584e6, null, 729)).toEqual({ shares: 2_573e6, sharesAre: "diluted" });
  });

  it("checks market cap ÷ price too, because Finnhub's outstanding count can be old", () => {
    // Hut 8: 93.51M from Finnhub, but 120.6M behind its market cap (120.0M on the 10-Q cover).
    expect(pickShares(134_004_577, 93.51e6, 7_070_211_989, 58.62)).toEqual({ shares: 134_004_577, sharesAre: "diluted" });
  });

  it("falls back to shares outstanding when diluted is far from both, or missing", () => {
    // Galaxy: the diluted count covers one share class only.
    expect(pickShares(255_698_332, 389.1e6, 4_127_385_038, 10.65)).toEqual({ shares: 389.1e6, sharesAre: "outstanding" });
    expect(pickShares(null, 100, 1_000, 10)).toEqual({ shares: 100, sharesAre: "outstanding" });
    expect(pickShares(100, null, null, 10)).toEqual({ shares: null, sharesAre: "outstanding" });
  });
});
