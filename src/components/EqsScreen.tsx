"use client";

import { useState } from "react";
import { formatBig, formatPrice } from "@/lib/des";
import {
  DEFAULT_FILTERS,
  DIVIDENDS,
  SECTORS,
  SIZES,
  SWINGS,
  filtersToQuery,
  type ScreenerFilters,
  type ScreenerRow,
} from "@/lib/screener";
import { ErrorPanel, LoadingPanel, ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

const STORAGE_KEY = "nightdesk.eqs";

function loadFilters(): ScreenerFilters {
  if (typeof window === "undefined") return DEFAULT_FILTERS;
  try {
    return { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") };
  } catch {
    return DEFAULT_FILTERS;
  }
}

function Select<K extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: K;
  options: [K, string][];
  onChange: (value: K) => void;
}) {
  return (
    <label className={styles.filter}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as K)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const pct = (v: number | null) => (v === null || !Number.isFinite(v) ? "—" : `${v.toFixed(2)}%`);
const num = (v: number | null) => (v === null || !Number.isFinite(v) ? "—" : v.toFixed(2));

/** EQS: find US stocks by sector, size, dividend and how much they swing. */
export function EqsScreen({ onOpen }: { onOpen: (command: string) => void }) {
  const [filters, setFilters] = useState<ScreenerFilters>(loadFilters);
  const state = useApi<{ rows: ScreenerRow[] }>(`/api/eqs?${filtersToQuery(filters)}`);

  function update(change: Partial<ScreenerFilters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  return (
    <div className={styles.screen}>
      <ScreenTags parts={["EQS", "Equity screener", "US stocks"]} />
      <div className={styles.filters}>
        <Select
          label="Sector"
          value={filters.sector}
          options={[["", "Any sector"], ...SECTORS.map((s): [string, string] => [s, s])]}
          onChange={(sector) => update({ sector })}
        />
        <Select
          label="Size"
          value={filters.size}
          options={Object.entries(SIZES).map(([k, v]) => [k as ScreenerFilters["size"], v.label])}
          onChange={(size) => update({ size })}
        />
        <Select
          label="Dividend"
          value={filters.dividend}
          options={Object.entries(DIVIDENDS) as [ScreenerFilters["dividend"], string][]}
          onChange={(dividend) => update({ dividend })}
        />
        <Select
          label="Swings"
          value={filters.swing}
          options={Object.entries(SWINGS) as [ScreenerFilters["swing"], string][]}
          onChange={(swing) => update({ swing })}
        />
      </div>

      {state.status === "loading" && <LoadingPanel what="matching stocks" />}
      {state.status === "error" && <ErrorPanel title="EQS" message={state.message} />}
      {state.status === "ready" && state.data.rows.length === 0 && (
        <div className={styles.comingSoon}>
          <p className={styles.dim}>No stocks match. Try loosening a filter.</p>
        </div>
      )}
      {state.status === "ready" && state.data.rows.length > 0 && (
        <>
          <p className={styles.asOf}>
            {state.data.rows.length} largest matches · click a ticker to open it · swings = beta
            (1 moves like the market)
          </p>
          <div className={styles.tableScroll}>
            <table className={`${styles.table} ${styles.numberTable} ${styles.eqsTable}`}>
              <thead>
                <tr>
                  <th>Ticker</th>
                  <th>Company</th>
                  <th>Price</th>
                  <th>Market cap</th>
                  <th>Div yield</th>
                  <th>Beta</th>
                </tr>
              </thead>
              <tbody>
                {state.data.rows.map((r) => (
                  <tr key={r.symbol}>
                    <td>
                      <button className={styles.tickerButton} onClick={() => onOpen(`${r.symbol} DES`)}>
                        {r.symbol}
                      </button>
                    </td>
                    <td>
                      {r.name}
                      <span className={styles.eqsIndustry}>{r.industry}</span>
                    </td>
                    <td>{r.price === null ? "—" : formatPrice(r.price)}</td>
                    <td>{r.marketCap === null ? "—" : formatBig(r.marketCap)}</td>
                    <td>{pct(r.dividendYield)}</td>
                    <td>{num(r.beta)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className={styles.asOf}>Data: Financial Modeling Prep · results kept for an hour</p>
    </div>
  );
}
