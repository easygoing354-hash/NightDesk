// Quarters where Finnhub's EPS isn't the adjusted one the company itself reported, each
// checked against the company's own release. A correction only applies while Finnhub still
// gives the wrong number listed here, so a split or a fix at their end switches it off.
// Older quarters: src/data/checked-eps.json.

import { calendarQuarter } from "./projection";

const CORRECTIONS: { symbol: string; quarterEnd: string; wrong: number; company: number }[] = [
  // Finnhub leaves out investment gains here, unlike in its other Oracle quarters.
  // https://www.oracle.com/news/announcement/q4fy26-earnings-release-2026-06-10/
  { symbol: "ORCL", quarterEnd: "2026-05-31", wrong: 2.03, company: 2.11 },
];

export function correctEps<T extends { period: string; actual: number | null }>(symbol: string, quarters: T[]): T[] {
  return quarters.map((q) => {
    const fix = CORRECTIONS.find(
      (c) =>
        c.symbol === symbol &&
        q.actual !== null &&
        Math.abs(q.actual - c.wrong) < 0.005 &&
        calendarQuarter(q.period) === calendarQuarter(c.quarterEnd),
    );
    return fix ? { ...q, actual: fix.company } : q;
  });
}
