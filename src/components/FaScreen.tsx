"use client";

import { useState } from "react";
import { formatBig } from "@/lib/des";
import type { FinancialRow, FinancialsData, Period } from "@/lib/financials";
import { ErrorPanel, LoadingPanel, ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

function formatCell(value: number | null, row: FinancialRow): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const minus = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  switch (row.format) {
    case "perShare":
      return `${minus}${abs.toFixed(2)}`;
    case "percent":
      return `${minus}${abs.toFixed(1)}%`;
    default:
      return `${minus}${formatBig(abs)}`;
  }
}

const PERIODS: { value: Period; label: string }[] = [
  { value: "annual", label: "Annual" },
  { value: "quarterly", label: "Quarterly" },
];

/** FA: income statement, margins, balance sheet and cash flow, by fiscal year or quarter. */
export function FaScreen({ ticker }: { ticker: string }) {
  const [period, setPeriod] = useState<Period>("annual");
  const state = useApi<FinancialsData>(
    `/api/fa/${encodeURIComponent(ticker)}${period === "quarterly" ? "?period=quarterly" : ""}`,
  );

  const tabs = (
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
  );

  if (state.status === "loading") {
    return (
      <div className={styles.screen}>
        <ScreenTags parts={[`${ticker} US`, "FA", "Financial analysis"]} />
        {tabs}
        <LoadingPanel what={`${ticker} financials`} />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className={styles.screen}>
        <ScreenTags parts={[`${ticker} US`, "FA", "Financial analysis"]} />
        {tabs}
        <ErrorPanel title={`${ticker} · FA`} message={state.message} />
      </div>
    );
  }

  const d = state.data;
  const quarterly = d.period === "quarterly";
  return (
    <div className={styles.screen}>
      <ScreenTags parts={[`${d.symbol} US`, "FA", "Financial analysis"]} />
      <h1 className={styles.desName}>{d.name}</h1>
      {tabs}
      <p className={styles.asOf}>
        {quarterly
          ? "Quarterly figures in US dollars, from 10-Q and 10-K filings (fourth quarter = full year minus the first three)"
          : "Annual figures in US dollars, from 10-K filings"}{" "}
        · T trillion · B billion · M million
      </p>

      {d.sections.map((section) => (
        <section key={section.title}>
          <h2 className={styles.sectionTitle}>{section.title}</h2>
          <div className={styles.tableScroll}>
            <table
              className={`${styles.table} ${styles.numberTable} ${styles.faTable} ${quarterly ? styles.faWide : ""}`}
            >
              <thead>
                <tr>
                  <th />
                  {d.years.map((y) => (
                    <th key={y.end} title={`${quarterly ? "Quarter" : "Year"} ended ${y.end}`}>
                      {y.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.rows.map((row) => (
                  <tr key={row.label} className={row.total ? styles.totalRow : undefined}>
                    <td>{row.label}</td>
                    {row.values.map((v, i) => (
                      <td key={d.years[i].end} className={v !== null && v < 0 ? styles.down : undefined}>
                        {formatCell(v, row)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <p className={styles.asOf}>Data: SEC EDGAR (company filings)</p>
    </div>
  );
}
