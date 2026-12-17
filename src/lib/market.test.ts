import { describe, expect, it } from "vitest";
import {
  earlyCloses,
  formatNewYorkDate,
  marketHolidays,
  marketSession,
  newYorkDay,
} from "./market";

// December: New York is UTC-5.
const nyDec = (day: number, hh: number, mm: number) =>
  new Date(Date.UTC(2026, 11, day, hh + 5, mm));

describe("marketSession", () => {
  it("follows the US trading day (Thu 17 Dec 2026)", () => {
    expect(marketSession(nyDec(17, 3, 59))).toBe("CLOSED");
    expect(marketSession(nyDec(17, 4, 0))).toBe("PRE-MARKET");
    expect(marketSession(nyDec(17, 9, 29))).toBe("PRE-MARKET");
    expect(marketSession(nyDec(17, 9, 30))).toBe("OPEN");
    expect(marketSession(nyDec(17, 15, 59))).toBe("OPEN");
    expect(marketSession(nyDec(17, 16, 0))).toBe("AFTER-HOURS");
    expect(marketSession(nyDec(17, 20, 0))).toBe("CLOSED");
  });

  it("is closed on weekends", () => {
    expect(marketSession(nyDec(19, 12, 0))).toBe("CLOSED"); // Saturday
    expect(marketSession(nyDec(20, 12, 0))).toBe("CLOSED"); // Sunday
  });

  it("handles summer time (New York is UTC-4 in July)", () => {
    expect(marketSession(new Date(Date.UTC(2026, 6, 15, 13, 30)))).toBe("OPEN");
    expect(marketSession(new Date(Date.UTC(2026, 6, 15, 13, 29)))).toBe(
      "PRE-MARKET",
    );
  });
});

describe("formatNewYorkDate", () => {
  it("formats in capitals", () => {
    expect(formatNewYorkDate(nyDec(17, 12, 0))).toBe("THU 17 DEC 2026");
  });
});

describe("market holidays", () => {
  it("knows the 2026 NYSE holidays", () => {
    expect([...marketHolidays(2026).keys()]).toEqual([
      "2026-01-01",
      "2026-01-19",
      "2026-02-16",
      "2026-04-03",
      "2026-05-25",
      "2026-06-19",
      "2026-07-03",
      "2026-09-07",
      "2026-11-26",
      "2026-12-25",
    ]);
  });

  it("moves weekend holidays, except a Saturday New Year", () => {
    const h2027 = marketHolidays(2027);
    expect(h2027.get("2027-12-24")).toBe("Christmas Day"); // 25th is a Saturday
    expect(h2027.has("2027-12-31")).toBe(false); // 1 Jan 2028 is a Saturday
    expect(marketHolidays(2028).has("2028-01-01")).toBe(false);
  });

  it("knows the 1 pm early closes", () => {
    expect([...earlyCloses(2026)].sort()).toEqual(["2026-11-27", "2026-12-24"]);
    expect([...earlyCloses(2025)].sort()).toEqual(["2025-07-03", "2025-11-28", "2025-12-24"]);
  });

  it("is a holiday on Christmas and closes early on Christmas Eve", () => {
    expect(marketSession(nyDec(25, 12, 0))).toBe("HOLIDAY");
    expect(marketSession(nyDec(24, 12, 59))).toBe("OPEN");
    expect(marketSession(nyDec(24, 13, 0))).toBe("AFTER-HOURS");
    expect(marketSession(nyDec(24, 17, 0))).toBe("CLOSED");
  });

  it("gives the New York date", () => {
    expect(newYorkDay(new Date(Date.UTC(2026, 11, 18, 3, 0)))).toBe("2026-12-17");
  });
});
