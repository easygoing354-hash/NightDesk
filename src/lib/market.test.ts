import { describe, expect, it } from "vitest";
import { formatNewYorkDate, marketSession } from "./market";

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
