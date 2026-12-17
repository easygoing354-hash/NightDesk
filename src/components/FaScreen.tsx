"use client";

import { formatBig } from "@/lib/des";
import type { FinancialRow, FinancialsData } from "@/lib/financials";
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

/** FA: income statement, margins, balance sheet and cash flow, by fiscal year. */
export function FaScreen({ ticker }: { ticker: string }) {
  const state = useApi<FinancialsData>(`/api/fa/${encodeURIComponent(ticker)}`);

  if (state.status === "loading") return <LoadingPanel what={`${ticker} financials`} />;
  if (state.status === "error") {
    return <ErrorPanel title={`${ticker} · FA`} message={state.message} />;
  }

  const d = state.data;
  return (
    <div className={styles.screen}>
      <ScreenTags parts={[`${d.symbol} US`, "FA", "Financial analysis"]} />
      <h1 className={styles.desName}>{d.name}</h1>
      <p className={styles.asOf}>Annual figures in US dollars, from 10-K filings · T trillion · B billion · M million</p>

      {d.sections.map((section) => (
        <section key={section.title}>
          <h2 className={styles.sectionTitle}>{section.title}</h2>
          <div className={styles.tableScroll}>
            <table className={`${styles.table} ${styles.numberTable} ${styles.faTable}`}>
              <thead>
                <tr>
                  <th />
                  {d.years.map((y) => (
                    <th key={y.end} title={`Year ended ${y.end}`}>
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
