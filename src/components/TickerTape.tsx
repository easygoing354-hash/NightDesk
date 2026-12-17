"use client";

import { formatPrice, formatSigned } from "@/lib/des";
import { HOLDING_SYMBOLS } from "@/lib/portfolio";
import type { WatchQuote } from "@/lib/watchlist";
import { Flash } from "./Flash";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

const TAPE = [...HOLDING_SYMBOLS, "SPY", "QQQ", "BTC", "ETH"];

/** A slowly scrolling strip of live prices: your holdings, the market and crypto. */
export function TickerTape({ onOpen }: { onOpen: (command: string) => void }) {
  const state = useApi<{ quotes: WatchQuote[] }>(`/api/quotes?symbols=${TAPE.join(",")}`, 60_000);
  if (state.status !== "ready") return <div className={styles.tape} aria-hidden="true" />;

  const items = state.data.quotes.filter((q) => q.price !== null);
  const strip = (copy: number) =>
    items.map((q) => (
      <button
        key={`${copy}-${q.symbol}`}
        className={styles.tapeItem}
        onClick={() => onOpen(`${q.symbol} DES`)}
        tabIndex={copy === 0 ? 0 : -1}
      >
        <span className={styles.tapeSymbol}>{q.symbol}</span>
        <Flash value={q.price}>{formatPrice(q.price)}</Flash>
        <span className={(q.change ?? 0) >= 0 ? styles.up : styles.down}>
          {(q.change ?? 0) >= 0 ? "▲" : "▼"} {formatSigned(q.changePercent, "%")}
        </span>
      </button>
    ));

  return (
    <div className={styles.tape} aria-label="Live prices">
      {/* Two copies side by side make the scrolling loop seamless. */}
      <div className={styles.tapeTrack}>
        {strip(0)}
        {strip(1)}
      </div>
    </div>
  );
}
