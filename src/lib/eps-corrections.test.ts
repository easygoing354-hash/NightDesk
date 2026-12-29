import { describe, expect, it } from "vitest";
import { correctEps } from "./eps-corrections";

describe("correctEps", () => {
  const oracle = [
    { period: "2026-12-31", actual: 2.04 },
    { period: "2026-09-30", actual: 1.92 },
    { period: "2026-06-30", actual: 2.03 },
    { period: "2026-03-31", actual: 1.79 },
  ];
  const total = (list: { actual: number | null }[]) => list.reduce((sum, q) => sum + (q.actual ?? 0), 0);

  it("uses the EPS Oracle reported for its May 2026 quarter", () => {
    expect(total(correctEps("ORCL", oracle))).toBeCloseTo(7.86);
  });

  it("fixes older quarters, and stops once the numbers change, as after a split", () => {
    const old = [{ period: "2025-09-30", actual: -0.3 }, { period: "2025-06-30", actual: 0.47 }];
    expect(correctEps("CELH", old).map((q) => q.actual)).toEqual([0.42, 0.47]);
    expect(correctEps("ELF", old).map((q) => q.actual)).toEqual([-0.3, 0.47]);
    const split = [{ period: "2025-09-30", actual: -0.1 }];
    expect(correctEps("CELH", split)).toEqual(split);
  });

  it("leaves other stocks, other quarters and a number Finnhub has since changed alone", () => {
    expect(correctEps("AMD", oracle)).toEqual(oracle);
    const changed = [{ period: "2026-06-30", actual: 2.2 }, { period: "2027-06-30", actual: 2.03 }, { period: "2026-06-30", actual: null }];
    expect(correctEps("ORCL", changed)).toEqual(changed);
  });
});
