"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Period, StatementKey, StatementRow, StatementsData } from "@/lib/financials";
import { ErrorPanel, LoadingPanel } from "./ScreenParts";
import { StockHeader } from "./StockHeader";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

const STATEMENTS: { key: StatementKey; label: string }[] = [
  { key: "income", label: "Income statement" },
  { key: "balance", label: "Balance sheet" },
  { key: "cash", label: "Cash flow" },
];

const PERIODS: { value: Period; label: string }[] = [
  { value: "annual", label: "Annual" },
  { value: "quarterly", label: "Quarterly" },
];

const commas = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * The income statement in millions ("$116,609"), like the filings; the
 * balance sheet and cash flow in billions ("$14.68 B"), or millions when small.
 */
function formatValue(value: number, row: StatementRow, statement: StatementKey): string {
  const minus = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (row.format === "perShare") return `${minus}$${commas(abs, 2)}`;
  if (statement === "income") return `${minus}$${commas(abs / 1e6)}`;
  if (abs >= 1e9) return `${minus}$${commas(abs / 1e9, 2)} B`;
  return `${minus}$${commas(abs / 1e6, abs >= 1e8 ? 0 : 1)} M`;
}

function formatChange(change: number): string {
  const text = `${Math.abs(change).toFixed(1)}%`;
  return change < 0 ? `(${text})` : text;
}

/** FA: income statement, balance sheet and cash flow, by fiscal year or quarter. */
export function FaScreen({ ticker, onOpen }: { ticker: string; onOpen: (command: string) => void }) {
  const [period, setPeriod] = useState<Period>("annual");
  const [statement, setStatement] = useState<StatementKey>("income");
  const state = useApi<StatementsData>(
    `/api/fa/${encodeURIComponent(ticker)}${period === "quarterly" ? "?period=quarterly" : ""}`,
  );

  return (
    <div className={`${styles.screen} ${styles.faScreen}`}>
      <StockHeader ticker={ticker} fn="FA" onOpen={onOpen} />

      <div className={styles.faSwitches}>
        <div className={styles.tabs} role="tablist" aria-label="Statement">
          {STATEMENTS.map((s) => (
            <button
              key={s.key}
              role="tab"
              aria-selected={s.key === statement}
              className={`${styles.tab} ${s.key === statement ? styles.tabActive : ""}`}
              onClick={() => setStatement(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className={styles.tabs} role="tablist" aria-label="Annual or quarterly">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              role="tab"
              aria-selected={p.value === period}
              className={`${styles.tab} ${p.value === period ? styles.tabActive : ""}`}
              onClick={() => setPeriod(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {state.status === "loading" && <LoadingPanel what={`${ticker} financials`} />}
      {state.status === "error" && <ErrorPanel title={`${ticker} · FA`} message={state.message} />}
      {state.status === "ready" && <StatementPanel data={state.data} statement={statement} />}
    </div>
  );
}

function StatementPanel({ data, statement }: { data: StatementsData; statement: StatementKey }) {
  const shown = data.statements.find((s) => s.key === statement);
  const quarterly = data.period === "quarterly";
  // The newest period is the right-hand column. When the columns don't all fit
  // (8 quarters at 1366 px), start scrolled to the right so it is always seen.
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [data, statement]);

  return (
    <section className={styles.faPanel} aria-label={shown?.title ?? "Statement"}>
      <h2 className={styles.faTitle}>{shown?.title ?? STATEMENTS.find((s) => s.key === statement)!.label}</h2>
      {!shown ? (
        <p className={styles.dim}>{data.symbol} doesn&apos;t report this statement in a form we can read.</p>
      ) : (
        <div ref={scrollRef} className={styles.tableScroll}>
          <table className={styles.faGrid} style={{ minWidth: `${14 + data.years.length * 9}rem` }}>
            <thead>
              <tr className={styles.faReportedRow}>
                <th />
                <th colSpan={data.years.length}>
                  <span className={styles.faReportedText}>Reported</span>
                </th>
              </tr>
            </thead>
            {shown.groups.map((group, g) => (
              <tbody key={group.title ?? g}>
                <tr className={styles.faGroupRow}>
                  <th scope="rowgroup">{group.title ?? ""}</th>
                  {g === 0
                    ? data.years.map((y) => (
                        <th key={y.end} scope="col" title={`${quarterly ? "Quarter" : "Year"} ended ${y.end}`}>
                          {quarterly ? y.label : y.label.replace("FY", "")}
                        </th>
                      ))
                    : data.years.map((y) => <th key={y.end} />)}
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.label} className={row.total ? styles.faTotal : undefined}>
                    <th scope="row">
                      <span className={styles.faLabel}>{row.label}</span>
                    </th>
                    {row.values.map((v, i) => (
                      <td key={data.years[i].end}>
                        {v === null ? (
                          <span className={styles.dim}>—</span>
                        ) : (
                          <>
                            <span className={v < 0 ? styles.down : undefined}>{formatValue(v, row, statement)}</span>
                            {row.changes[i] !== null && (
                              <span className={styles.faChange}>{formatChange(row.changes[i]!)}</span>
                            )}
                          </>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <p className={styles.asOf}>
        {statement === "income" ? "In millions of US dollars, except EPS" : "B billion · M million (US dollars)"} ·{" "}
        {quarterly
          ? "% change against the same quarter a year before · fourth quarter = full year minus the first three"
          : "% change against the year before"}{" "}
        · from SEC filings (10-K{quarterly ? ", 10-Q" : ""})
      </p>
    </section>
  );
}
