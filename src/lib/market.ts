// US stock market session status, based on New York time.
//
// Knows the regular NYSE holidays and early (1 pm) closes. One-off closures
// (e.g. a national day of mourning) are not known in advance.

export type MarketSession = "PRE-MARKET" | "OPEN" | "AFTER-HOURS" | "CLOSED" | "HOLIDAY";

const NY_TIME_ZONE = "America/New_York";

/** Hour, minute and weekday of a moment, as seen on a New York clock. */
export function newYorkClock(date: Date): {
  weekday: string;
  hour: number;
  minute: number;
  day: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NY_TIME_ZONE,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    day: `${get("year")}-${get("month")}-${get("day")}`,
  };
}

/** Today's date on a New York calendar, as "YYYY-MM-DD". */
export function newYorkDay(date: Date): string {
  return newYorkClock(date).day;
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Day of the week (0 = Sunday) of a calendar date. */
function weekdayOf(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** The nth given weekday of a month (n = -1 for the last one). */
function nthWeekday(y: number, m: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = weekdayOf(y, m, 1);
    return iso(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = weekdayOf(y, m, lastDay);
  return iso(y, m, lastDay - ((last - weekday + 7) % 7));
}

/** A fixed-date holiday moved to Friday or Monday when it falls on a weekend. */
function observed(y: number, m: number, d: number): string | null {
  const wd = weekdayOf(y, m, d);
  if (wd === 6) {
    // NYSE does not close on Friday 31 December for a Saturday New Year.
    return m === 1 && d === 1 ? null : shift(y, m, d, -1);
  }
  if (wd === 0) return shift(y, m, d, 1);
  return iso(y, m, d);
}

function shift(y: number, m: number, d: number, days: number): string {
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Easter Sunday (Gregorian calendar), for Good Friday. */
function easter(y: number): { m: number; d: number } {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { m: month, d: day };
}

/** NYSE full-day holidays of a year, as "YYYY-MM-DD" → name. */
export function marketHolidays(y: number): Map<string, string> {
  const e = easter(y);
  const list: [string | null, string][] = [
    [observed(y, 1, 1), "New Year's Day"],
    [nthWeekday(y, 1, 1, 3), "Martin Luther King Jr. Day"],
    [nthWeekday(y, 2, 1, 3), "Washington's Birthday"],
    [shift(y, e.m, e.d, -2), "Good Friday"],
    [nthWeekday(y, 5, 1, -1), "Memorial Day"],
    [y >= 2022 ? observed(y, 6, 19) : null, "Juneteenth"],
    [observed(y, 7, 4), "Independence Day"],
    [nthWeekday(y, 9, 1, 1), "Labor Day"],
    [nthWeekday(y, 11, 4, 4), "Thanksgiving Day"],
    [observed(y, 12, 25), "Christmas Day"],
  ];
  // A Saturday New Year of next year is not observed this year (see `observed`).
  return new Map(list.filter((x): x is [string, string] => x[0] !== null));
}

/** Days the market closes at 1 pm: 3 July, the day after Thanksgiving, Christmas Eve. */
export function earlyCloses(y: number): Set<string> {
  const days = new Set<string>();
  const thanksgiving = nthWeekday(y, 11, 4, 4);
  days.add(shift(y, 11, Number(thanksgiving.slice(8)), 1));
  const holidays = marketHolidays(y);
  for (const [m, d] of [
    [7, 3],
    [12, 24],
  ]) {
    const wd = weekdayOf(y, m, d);
    const day = iso(y, m, d);
    if (wd >= 1 && wd <= 4 && !holidays.has(day)) days.add(day);
  }
  return days;
}

/** The holiday name if the market is closed all day on this New York date. */
export function holidayName(day: string): string | null {
  return marketHolidays(Number(day.slice(0, 4))).get(day) ?? null;
}

export function marketSession(date: Date): MarketSession {
  const { weekday, hour, minute, day } = newYorkClock(date);
  if (weekday === "Sat" || weekday === "Sun") return "CLOSED";
  if (holidayName(day)) return "HOLIDAY";

  const close = earlyCloses(Number(day.slice(0, 4))).has(day) ? 13 * 60 : 16 * 60;
  const extendedEnd = close === 16 * 60 ? 20 * 60 : 17 * 60;
  const minutes = hour * 60 + minute;
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return "PRE-MARKET";
  if (minutes >= 9 * 60 + 30 && minutes < close) return "OPEN";
  if (minutes >= close && minutes < extendedEnd) return "AFTER-HOURS";
  return "CLOSED";
}

/** "14:05:09" on a New York clock. */
export function formatNewYorkTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: NY_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** "THU 17 DEC 2026" on a New York calendar. */
export function formatNewYorkDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: NY_TIME_ZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}`.toUpperCase();
}
