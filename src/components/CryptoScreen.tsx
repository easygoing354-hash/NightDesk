"use client";

import type { ChartData } from "@/lib/chart";
import type { CryptoData } from "@/lib/crypto";
import { formatBig, formatPrice, formatSigned } from "@/lib/des";
import { formatNewYorkTime } from "@/lib/market";
import { PriceChart } from "./GpScreen";
import { ErrorPanel, LoadingPanel, ScreenTags, directionClass } from "./ScreenParts";
import { Flash } from "./Flash";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/** DES for Bitcoin and Ethereum: live price, 24-hour numbers and a 24-hour chart. */
export function CryptoScreen({ ticker }: { ticker: string }) {
  const state = useApi<CryptoData>(`/api/crypto/${ticker}`, 15_000);
  const chart = useApi<ChartData>(`/api/gp/${ticker}?range=1D`, 60_000);

  if (state.status === "loading") return <LoadingPanel what={ticker} />;
  if (state.status === "error") {
    return <ErrorPanel title={`${ticker} · DES`} message={state.message} />;
  }

  const d = state.data;
  const stats: [string, string][] = [
    ["24h high", formatPrice(d.high24h)],
    ["24h low", formatPrice(d.low24h)],
    ["Price 24h ago", formatPrice(d.open24h)],
    [`24h volume (${d.symbol})`, formatBig(d.volume24h)],
    ["24h volume (USD)", formatBig(d.volumeUsd)],
  ];

  return (
    <div className={styles.screen}>
      <ScreenTags parts={[d.symbol, "Crypto", "Coinbase"]} />
      <h1 className={styles.desName}>{d.name}</h1>
      <div className={styles.priceRow}>
        <Flash value={d.price} className={styles.price}>
          {formatPrice(d.price)}
        </Flash>
        <span className={`${styles.change} ${directionClass(d.change)}`}>
          {formatSigned(d.change)} · {formatSigned(d.changePercent, "%")}
        </span>
      </div>
      <p className={styles.asOf}>
        USD · change over 24 hours · last trade {formatNewYorkTime(new Date(d.time))} ET · trades
        around the clock · refreshes every 15 seconds
      </p>
      <div className={styles.statGrid}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <div className={styles.statLabel}>{label}</div>
            <div className={styles.statValue}>{value}</div>
          </div>
        ))}
      </div>
      {chart.status === "ready" && <PriceChart data={chart.data} />}
      <p className={styles.asOf}>Data: Coinbase · type {d.symbol} GP for 1M, 1Y and 5Y charts</p>
    </div>
  );
}
