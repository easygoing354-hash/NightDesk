"use client";

import { useState } from "react";
import { formatPrice, formatSigned } from "@/lib/des";
import { HOLDING_SYMBOLS, type PortfolioData, type PortfolioRow } from "@/lib/portfolio";
import { ErrorPanel, LoadingPanel, ScreenTags, directionClass } from "./ScreenParts";
import { Flash } from "./Flash";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

// Categorical colours, checked for colour-blind readers on the dark panel.
// A colour belongs to a stock (not to its rank), so it never moves around.
const SLOT_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05"];
const OTHER_COLOR = "#6b7378";

function order(symbol: string): number {
  const i = HOLDING_SYMBOLS.indexOf(symbol);
  return i < 0 ? 99 : i;
}

function colorFor(symbol: string): string {
  const i = HOLDING_SYMBOLS.indexOf(symbol);
  return i >= 0 && i < SLOT_COLORS.length ? SLOT_COLORS[i] : OTHER_COLOR;
}

/** PORT: the TFSA as a pie chart, with live prices. Percentages only. */
export function PortScreen({ onOpen }: { onOpen: (command: string) => void }) {
  const state = useApi<PortfolioData>("/api/port", 60_000);
  const [hover, setHover] = useState<string | null>(null);

  if (state.status === "loading") return <LoadingPanel what="portfolio" />;
  if (state.status === "error") return <ErrorPanel title="PORT" message={state.message} />;

  const d = state.data;
  const focus = d.rows.find((r) => r.symbol === hover) ?? null;

  return (
    <div className={styles.screen}>
      <ScreenTags parts={["PORT", "Portfolio", "TFSA"]} />
      <p className={styles.asOf}>
        Share of the portfolio by today&apos;s value · live prices · refreshes every minute ·
        percentages only
      </p>

      <div className={styles.portLayout}>
        <Pie rows={d.rows} hover={hover} onHover={setHover} focus={focus} total={d} />

        <table className={`${styles.table} ${styles.numberTable} ${styles.portTable}`}>
          <thead>
            <tr>
              <th>Holding</th>
              <th>Share</th>
              <th>Last</th>
              <th>Today</th>
              <th>Since bought</th>
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <tr
                key={r.symbol}
                className={hover === r.symbol ? styles.portRowActive : undefined}
                onMouseEnter={() => setHover(r.symbol)}
                onMouseLeave={() => setHover(null)}
              >
                <td>
                  <span className={styles.swatch} style={{ background: colorFor(r.symbol) }} />
                  <button className={styles.tickerButton} onClick={() => onOpen(`${r.symbol} DES`)}>
                    {r.symbol}
                  </button>
                </td>
                <td className={styles.watchPrice}>{r.weight.toFixed(1)}%</td>
                <td>
                  <Flash value={r.price}>{formatPrice(r.price)}</Flash>
                </td>
                <td className={directionClass(r.dayChangePercent)}>{formatSigned(r.dayChangePercent, "%")}</td>
                <td className={directionClass(r.gainPercent)}>{formatSigned(r.gainPercent, "%")}</td>
              </tr>
            ))}
            <tr className={styles.totalRow}>
              <td>Whole portfolio</td>
              <td>100%</td>
              <td />
              <td className={directionClass(d.dayChangePercent)}>{formatSigned(d.dayChangePercent, "%")}</td>
              <td className={directionClass(d.gainPercent)}>{formatSigned(d.gainPercent, "%")}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className={styles.asOf}>
        Holdings from Questrade (TFSA), kept as a private server setting · prices: Finnhub ·
        a tiny DLR.TO position is left out
      </p>
    </div>
  );
}

const SIZE = 320;
const R = 118;
const THICK = 42;

function arc(start: number, end: number, r: number): string {
  const a0 = (start - 0.25) * 2 * Math.PI;
  const a1 = (end - 0.25) * 2 * Math.PI;
  const c = SIZE / 2;
  const large = end - start > 0.5 ? 1 : 0;
  const ri = r - THICK;
  const p = (a: number, rad: number) => `${c + rad * Math.cos(a)} ${c + rad * Math.sin(a)}`;
  return `M ${p(a0, r)} A ${r} ${r} 0 ${large} 1 ${p(a1, r)} L ${p(a1, ri)} A ${ri} ${ri} 0 ${large} 0 ${p(a0, ri)} Z`;
}

function Pie({
  rows,
  hover,
  onHover,
  focus,
  total,
}: {
  rows: PortfolioRow[];
  hover: string | null;
  onHover: (symbol: string | null) => void;
  focus: PortfolioRow | null;
  total: PortfolioData;
}) {
  // Slices go round in a fixed order (AMD, ORCL, ELF, CELH), so each colour
  // always sits between the same neighbours; the checked pairs stay apart.
  const ordered = [...rows].sort((a, b) => order(a.symbol) - order(b.symbol));
  const slices = ordered.map((r, i) => {
    const start = ordered.slice(0, i).reduce((sum, x) => sum + x.weight / 100, 0);
    return { r, start, end: start + r.weight / 100 };
  });
  const c = SIZE / 2;

  return (
    <svg
      className={styles.pie}
      viewBox={`-60 -10 ${SIZE + 120} ${SIZE + 20}`}
      role="img"
      aria-label={`Portfolio: ${rows.map((r) => `${r.symbol} ${r.weight.toFixed(0)}%`).join(", ")}`}
    >
      <g className={styles.pieSweep}>
        {slices.map(({ r, start, end }) => (
          <path
            key={r.symbol}
            d={arc(start, Math.max(end, start + 0.0001), hover === r.symbol ? R + 6 : R)}
            fill={colorFor(r.symbol)}
            stroke="#0c0818"
            strokeWidth={2}
            opacity={hover && hover !== r.symbol ? 0.45 : 1}
            onMouseEnter={() => onHover(r.symbol)}
            onMouseLeave={() => onHover(null)}
            className={styles.pieSlice}
          >
            <title>{`${r.symbol}: ${r.weight.toFixed(1)}% of the portfolio`}</title>
          </path>
        ))}
      </g>
      {slices.map(({ r, start, end }) => {
        // Direct label outside each slice, so a colour is never the only clue.
        const mid = ((start + end) / 2 - 0.25) * 2 * Math.PI;
        const x = c + (R + 26) * Math.cos(mid);
        const y = c + (R + 26) * Math.sin(mid);
        return (
          <text
            key={r.symbol}
            x={x}
            y={y}
            className={styles.pieLabel}
            textAnchor={Math.cos(mid) > 0.2 ? "start" : Math.cos(mid) < -0.2 ? "end" : "middle"}
            dominantBaseline="middle"
          >
            {r.symbol} {r.weight.toFixed(0)}%
          </text>
        );
      })}
      <text x={c} y={c - 14} textAnchor="middle" className={styles.pieCenterLabel}>
        {focus ? focus.symbol : "TODAY"}
      </text>
      <text
        x={c}
        y={c + 16}
        textAnchor="middle"
        className={`${styles.pieCenterValue} ${directionClass(focus ? focus.dayChangePercent : total.dayChangePercent)}`}
      >
        {formatSigned(focus ? focus.dayChangePercent : total.dayChangePercent, "%")}
      </text>
    </svg>
  );
}
