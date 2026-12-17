"use client";

import { useEffect, useState } from "react";
import {
  formatBig,
  formatNumber,
  formatPrice,
  formatSigned,
  shortExchange,
  type DesData,
} from "@/lib/des";
import { formatNewYorkTime } from "@/lib/market";
import { Flash } from "./Flash";
import styles from "./Terminal.module.css";

const REFRESH_MS = 60_000;

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: DesData };

/** DES: the company description screen, with live price and key numbers. */
export function DesScreen({ ticker }: { ticker: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    async function load(first: boolean) {
      if (first) setState({ status: "loading" });
      try {
        const res = await fetch(`/api/des/${encodeURIComponent(ticker)}`);
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !body || "error" in body) {
          // On a background refresh, keep showing the last good numbers.
          if (first) {
            setState({
              status: "error",
              message: body?.error ?? `Could not load ${ticker}.`,
            });
          }
          return;
        }
        setState({ status: "ready", data: body as DesData });
      } catch {
        if (!cancelled && first) {
          setState({
            status: "error",
            message: "Live data needs the online version of NightDesk.",
          });
        }
      }
    }

    load(true);
    const id = setInterval(() => load(false), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [ticker]);

  if (state.status === "loading") {
    return (
      <div className={styles.screen}>
        <p className={styles.dim}>Loading {ticker}…</p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className={styles.screen}>
        <h2 className={styles.sectionTitle}>{ticker} · DES</h2>
        <div className={styles.comingSoon}>
          <p className={styles.down}>{state.message}</p>
        </div>
      </div>
    );
  }

  const d = state.data;
  const direction = (d.change ?? 0) > 0 ? styles.up : (d.change ?? 0) < 0 ? styles.down : styles.dim;
  const range = (lo: number | null, hi: number | null) =>
    lo === null || hi === null ? "—" : `${formatPrice(lo)}–${formatPrice(hi)}`;

  const stats: [string, string][] = [
    ["Market cap", formatBig(d.marketCap)],
    ["P/E", formatNumber(d.pe, 1)],
    ["52w range", range(d.week52Low, d.week52High)],
    ["Avg volume (10d)", formatBig(d.avgVolume)],
    ["Div yield", formatNumber(d.dividendYield, 2, "%")],
    ["Beta", formatNumber(d.beta, 2)],
    ["Open", formatPrice(d.open)],
    ["Day range", range(d.low, d.high)],
    ["Prev close", formatPrice(d.previousClose)],
    ["Shares out", formatBig(d.sharesOutstanding)],
  ];

  const tags = [`${d.symbol} US`, shortExchange(d.exchange), d.industry].filter(Boolean).join(" · ");

  return (
    <div className={styles.screen}>
      <div className={styles.desTags}>{tags}</div>
      <h1 className={styles.desName}>{d.name}</h1>

      <div className={styles.priceRow}>
        <Flash value={d.price} className={styles.price}>
          {formatPrice(d.price)}
        </Flash>
        <span className={`${styles.change} ${direction}`}>
          {formatSigned(d.change)} · {formatSigned(d.changePercent, "%")}
        </span>
      </div>
      <p className={styles.asOf}>
        {d.currency ?? "USD"}
        {d.asOf ? ` · last trade ${formatNewYorkTime(new Date(d.asOf))} ET` : ""}
        {" · refreshes every minute"}
      </p>

      <div className={styles.statGrid}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <div className={styles.statLabel}>{label}</div>
            <div className={styles.statValue}>{value}</div>
          </div>
        ))}
      </div>

      <h2 className={styles.sectionTitle}>Profile</h2>
      <table className={styles.table}>
        <tbody>
          <tr>
            <td className={styles.dim}>Exchange</td>
            <td>{d.exchange ?? "—"}</td>
          </tr>
          <tr>
            <td className={styles.dim}>Industry</td>
            <td>{d.industry ?? "—"}</td>
          </tr>
          <tr>
            <td className={styles.dim}>Country</td>
            <td>{d.country ?? "—"}</td>
          </tr>
          <tr>
            <td className={styles.dim}>Listed since</td>
            <td>{d.ipo ?? "—"}</td>
          </tr>
          <tr>
            <td className={styles.dim}>Website</td>
            <td>
              {d.website ? (
                <a className={styles.link} href={d.website} target="_blank" rel="noreferrer">
                  {d.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                </a>
              ) : (
                "—"
              )}
            </td>
          </tr>
        </tbody>
      </table>
      <p className={styles.asOf}>Data: Finnhub</p>
    </div>
  );
}
