import { describe, expect, it } from "vitest";
import {
  buildDailyChart,
  buildIntradayChart,
  buildRollingDayChart,
  candlesToDailyBars,
  nyClockSeconds,
  shiftDate,
  toNewYorkClock,
} from "./chart";

function day(date: string, close: number) {
  return { date, open: close, high: close + 1, low: close - 1, close, volume: 100 };
}

describe("shiftDate", () => {
  it("goes back whole months", () => {
    expect(shiftDate("2026-12-17", 1)).toBe("2026-11-17");
    expect(shiftDate("2026-12-17", 12)).toBe("2025-12-17");
    expect(shiftDate("2026-12-17", 60)).toBe("2021-12-17");
  });
  it("clamps to the end of a shorter month", () => {
    expect(shiftDate("2026-03-31", 1)).toBe("2026-02-28");
  });
});

describe("buildDailyChart", () => {
  const bars = [
    day("2026-12-17", 120),
    day("2026-11-16", 100), // just before the 1M window
    day("2026-11-17", 105),
    day("2026-12-01", 110),
  ];

  it("keeps one month, sorted oldest first", () => {
    const chart = buildDailyChart("AAPL", bars, "1M")!;
    expect(chart.points.map((p) => p.t)).toEqual(["2026-11-17", "2026-12-01", "2026-12-17"]);
  });

  it("measures the change from the close before the window", () => {
    const chart = buildDailyChart("AAPL", bars, "1M")!;
    expect(chart.first).toBe(100);
    expect(chart.last).toBe(120);
    expect(chart.change).toBe(20);
    expect(chart.changePercent).toBeCloseTo(20);
    expect(chart.high).toBe(121);
    expect(chart.low).toBe(104);
  });

  it("returns null without data", () => {
    expect(buildDailyChart("AAPL", [], "1Y")).toBeNull();
  });

  it("starts YTD on 1 January, measured from the last close of the year before", () => {
    const chart = buildDailyChart("AAPL", [day("2025-12-31", 80), day("2026-01-02", 90), day("2026-12-17", 120)], "YTD")!;
    expect(chart.points.map((p) => p.t)).toEqual(["2026-01-02", "2026-12-17"]);
    expect(chart.first).toBe(80);
  });
});

describe("buildIntradayChart", () => {
  const bar = (date: string, close: number) => ({ ...day(date, close), date });
  const bars = [
    bar("2026-12-16 15:55:00", 90),
    bar("2026-12-17 09:30:00", 100),
    bar("2026-12-17 09:35:00", 101),
    bar("2026-12-17 16:00:00", 999), // after the close: left out
    bar("2026-12-17 08:00:00", 999), // pre-market: left out
  ];

  it("keeps only regular hours of the newest day", () => {
    const chart = buildIntradayChart("AAPL", bars, 95)!;
    expect(chart.points).toHaveLength(2);
    expect(chart.points[0].t).toBe(nyClockSeconds("2026-12-17 09:30:00"));
    expect(chart.first).toBe(95);
    expect(chart.last).toBe(101);
  });

  it("keeps five days for 1W, measured from the first price", () => {
    const week = ["10", "11", "14", "15", "16", "17"].map((d, i) => bar(`2026-12-${d} 10:00:00`, 100 + i));
    const chart = buildIntradayChart("AAPL", week, 95, "1W")!;
    expect(chart.range).toBe("1W");
    expect(chart.points.map((p) => p.c)).toEqual([101, 102, 103, 104, 105]);
    expect(chart.first).toBe(101);
  });

  it("ends the 1D chart at the quote's official close", () => {
    const closeBars = [bar("2026-12-17 15:50:00", 510), bar("2026-12-17 15:55:00", 513.02)];
    // Quote stamped at 4 pm or later: a 4 pm point at the official close is added.
    const after = buildIntradayChart("AMD", closeBars, 507.18, "1D", {
      price: 512.84,
      t: nyClockSeconds("2026-12-17 16:00:00"),
    })!;
    expect(after.last).toBe(512.84);
    expect(after.points.at(-1)!.t).toBe(nyClockSeconds("2026-12-17 16:00:00"));
    expect(after.change).toBeCloseTo(5.66, 2);
    // A quote from another day is ignored.
    const old = buildIntradayChart("AMD", closeBars, 507.18, "1D", {
      price: 500,
      t: nyClockSeconds("2026-12-16 16:00:00"),
    })!;
    expect(old.last).toBe(513.02);
  });

  it("ignores a previous close that does not match today's prices", () => {
    expect(buildIntradayChart("AAPL", bars, 300)!.first).toBe(100);
  });

  it("stores New York clock time as if it were UTC", () => {
    expect(new Date(nyClockSeconds("2026-12-17 09:30:00") * 1000).toISOString()).toBe(
      "2026-12-17T09:30:00.000Z",
    );
  });
});

describe("crypto charts", () => {
  const now = Date.UTC(2026, 11, 17, 22, 0) / 1000;
  const candle = (t: number, close: number): [number, number, number, number, number, number] => [
    t, close - 1, close + 1, close - 0.5, close, 10,
  ];

  it("keeps the last 24 hours and starts from the open 24 hours ago", () => {
    const chart = buildRollingDayChart("BTC", [
      candle(now - 90_000, 1), // older than a day: left out
      candle(now - 300, 120),
      candle(now - 86_000, 100),
    ], now)!;
    expect(chart.points.map((p) => p.c)).toEqual([100, 120]);
    expect(chart.first).toBe(99.5);
    expect(chart.high).toBe(121);
  });

  it("shows New York clock times (UTC-5 in December)", () => {
    expect(toNewYorkClock(now)).toBe(now - 5 * 3600);
  });

  it("dates daily candles by UTC day", () => {
    expect(candlesToDailyBars([candle(Date.UTC(2026, 11, 17) / 1000, 5)])[0].date).toBe("2026-12-17");
  });
});
