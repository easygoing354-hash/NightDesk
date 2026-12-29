// Quarters where a data provider's EPS isn't the one the company itself reported
// (adjusted diluted EPS, or GAAP when it gave no adjusted figure). Each was checked
// against the company's own release. A correction only applies while the provider still
// gives the wrong number listed here, so a split or a fix at their end switches it off.

import { calendarQuarter } from "./projection";

const CORRECTIONS: { symbol: string; quarterEnd: string; wrong: number; company: number }[] = [
  // Finnhub leaves out investment gains here, unlike in its other Oracle quarters.
  // https://www.oracle.com/news/announcement/q4fy26-earnings-release-2026-06-10/
  { symbol: "ORCL", quarterEnd: "2026-05-31", wrong: 2.03, company: 2.11 },
  // The rest are Alpha Vantage's.
  // https://www.sec.gov/Archives/edgar/data/1600033/000160003325000053/q22026er-991.htm
  { symbol: "ELF", quarterEnd: "2025-09-30", wrong: 0.3, company: 0.68 },
  // Celsius gave no adjusted EPS before Q4 2023, so the first two are GAAP, after the 3-for-1 split.
  // https://www.sec.gov/Archives/edgar/data/1341766/000134176624000016/ex9921.htm
  { symbol: "CELH", quarterEnd: "2022-12-31", wrong: -0.28, company: -0.12 },
  // https://www.sec.gov/Archives/edgar/data/1341766/000134176624000031/ex991111q2024.htm
  { symbol: "CELH", quarterEnd: "2023-03-31", wrong: -0.0916, company: 0.13 },
  // https://www.sec.gov/Archives/edgar/data/1341766/000134176625000138/ex9913q2025.htm (both Q3s)
  { symbol: "CELH", quarterEnd: "2024-09-30", wrong: -0.0024, company: 0 },
  { symbol: "CELH", quarterEnd: "2025-09-30", wrong: -0.3, company: 0.42 },
  // Company release of 2025-02-20 (Business Wire), repeated in the 2026-02-26 one.
  { symbol: "CELH", quarterEnd: "2024-12-31", wrong: -0.13, company: 0.14 },
  // https://www.sec.gov/Archives/edgar/data/1341766/000134176625000081/ex9911q2025.htm
  { symbol: "CELH", quarterEnd: "2025-03-31", wrong: 0.15, company: 0.18 },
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
