// US stock market session status, based on New York time.
//
// Note: this does not know about market holidays yet (e.g. Christmas),
// so on a holiday it will still say the market is open.

export type MarketSession = "PRE-MARKET" | "OPEN" | "AFTER-HOURS" | "CLOSED";

const NY_TIME_ZONE = "America/New_York";

/** Hour, minute and weekday of a moment, as seen on a New York clock. */
export function newYorkClock(date: Date): {
  weekday: string;
  hour: number;
  minute: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: NY_TIME_ZONE,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function marketSession(date: Date): MarketSession {
  const { weekday, hour, minute } = newYorkClock(date);
  if (weekday === "Sat" || weekday === "Sun") return "CLOSED";

  const minutes = hour * 60 + minute;
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return "PRE-MARKET";
  if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) return "OPEN";
  if (minutes >= 16 * 60 && minutes < 20 * 60) return "AFTER-HOURS";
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
