"use client";

import { useState, type FormEvent } from "react";
import { isTicker } from "@/lib/commands";
import { formatBig, formatPrice, type DesData } from "@/lib/des";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/**
 * The top of a stock's screens: a search box, the ticker, price and market
 * cap, and the company logo. Searching opens the same screen for another stock.
 */
export function StockHeader({
  ticker,
  fn,
  onOpen,
}: {
  ticker: string;
  /** The function to open for a searched ticker, e.g. "FA". */
  fn: string;
  onOpen: (command: string) => void;
}) {
  const state = useApi<DesData>(`/api/des/${encodeURIComponent(ticker)}`, 60_000);
  const des = state.status === "ready" ? state.data : null;
  const [search, setSearch] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const symbol = search.trim().toUpperCase();
    if (isTicker(symbol)) {
      setSearch("");
      onOpen(`${symbol} ${fn}`);
    }
  }

  return (
    <header className={styles.stockHeader}>
      <div className={styles.stockHeaderMiddle}>
        <form className={styles.projSearch} onSubmit={submit} role="search">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="SEARCH STOCK"
            aria-label="Search stock"
            spellCheck={false}
            autoCapitalize="characters"
          />
          <button type="submit" aria-label="Open">
            ⌕
          </button>
        </form>
        <h1 className={styles.stockHeaderTicker}>{ticker}</h1>
        {des?.name && <div className={styles.stockHeaderName}>{des.name}</div>}
        <div className={styles.stockHeaderStats}>
          <span>
            STOCK PRICE <b>{des ? `$${formatPrice(des.price)}` : "—"}</b>
          </span>
          <span>
            MKT CAP <b>{des ? formatBig(des.marketCap) : "—"}</b>
          </span>
        </div>
      </div>
      <div className={styles.stockHeaderLogo}>
        {des?.logo && (
          // A small logo from Finnhub's server; next/image would need it allowed in the config.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={des.logo} alt={`${des.name} logo`} />
        )}
      </div>
    </header>
  );
}
