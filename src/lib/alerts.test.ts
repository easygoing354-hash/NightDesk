import { describe, expect, it } from "vitest";
import { addDays, alertText, alertTone, dayWords, pickEarningsAlerts } from "./alerts";

const TODAY = "2026-12-18"; // a Friday

describe("pickEarningsAlerts", () => {
  it("keeps recent results and the next earnings day within two weeks", () => {
    const alerts = pickEarningsAlerts(
      [
        { symbol: "ORCL", date: "2026-12-22", hour: "amc", epsActual: null, epsEstimate: 1.9 },
        { symbol: "AMD", date: "2026-12-16", hour: "amc", epsActual: 1.2, epsEstimate: 1.1 },
        { symbol: "ELF", date: "2027-01-20", epsActual: null, epsEstimate: 0.5 },
        { symbol: "CELH", date: "2026-12-10", epsActual: 0.3, epsEstimate: 0.2 },
        { symbol: "ADBE", date: "2026-12-19", hour: "bmo", epsActual: null, epsEstimate: null },
      ],
      TODAY,
    );
    expect(alerts.map((a) => `${a.symbol}:${a.kind}`)).toEqual(["AMD:reported", "ADBE:upcoming", "ORCL:upcoming"]);
  });

  it("prefers results over a later earnings day for the same stock", () => {
    const alerts = pickEarningsAlerts(
      [
        { symbol: "AMD", date: "2026-12-17", epsActual: 1.2, epsEstimate: 1.1 },
        { symbol: "AMD", date: "2026-12-30", epsActual: null, epsEstimate: 1.3 },
      ],
      TODAY,
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0].kind).toBe("reported");
  });

  it("treats today's earnings without results yet as upcoming", () => {
    const [a] = pickEarningsAlerts([{ symbol: "ORCL", date: TODAY, hour: "amc", epsActual: null }], TODAY);
    expect(a.kind).toBe("upcoming");
    expect(alertText(a, TODAY)).toBe("ORCL reports earnings today, after the market closes.");
  });
});

describe("alert words", () => {
  it("names the day", () => {
    expect(dayWords("2026-12-18", TODAY)).toBe("today");
    expect(dayWords("2026-12-19", TODAY)).toBe("tomorrow");
    expect(dayWords("2026-12-17", TODAY)).toBe("yesterday");
    expect(dayWords("2026-12-22", TODAY)).toBe("on Tue Dec 22");
    expect(addDays(TODAY, 14)).toBe("2027-01-01");
  });

  it("says a beat, a miss or in line", () => {
    const base = { symbol: "AMD", kind: "reported" as const, date: "2026-12-17", hour: "amc" };
    const beat = { ...base, epsActual: 1.2, epsEstimate: 1.0 };
    const miss = { ...base, epsActual: 0.9, epsEstimate: 1.0 };
    const even = { ...base, epsActual: 1.0, epsEstimate: 1.0 };
    expect(alertText(beat, TODAY)).toBe("AMD reported yesterday: EPS $1.20 against $1.00 expected, a beat by 20%.");
    expect(alertText(miss, TODAY)).toBe("AMD reported yesterday: EPS $0.90 against $1.00 expected, a miss by 10%.");
    expect(alertText(even, TODAY)).toBe("AMD reported yesterday: EPS $1.00 against $1.00 expected, in line.");
    expect([beat, miss, even].map(alertTone)).toEqual(["beat", "miss", "even"]);
  });

  it("mentions the estimate before results", () => {
    const a = { symbol: "ORCL", kind: "upcoming" as const, date: "2026-12-22", hour: "bmo", epsActual: null, epsEstimate: -0.05 };
    expect(alertText(a, TODAY)).toBe(
      "ORCL reports earnings on Tue Dec 22, before the market opens. Analysts expect EPS of −$0.05.",
    );
    expect(alertTone(a)).toBe("upcoming");
  });
});
