"use client";

import { useState } from "react";
import { formatPrice, formatSigned } from "@/lib/des";
import { HOLDINGS_TAB, tickersInTab, watchTabs, type WatchQuote } from "@/lib/watchlist";
import { ErrorPanel, ScreenTags, directionClass } from "./ScreenParts";
import { Flash } from "./Flash";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";
import { removeFromWatchlist, useWatchlist } from "./watchlistStore";

/** W: saved tickers with live prices. Click a ticker to open it. */
export function WatchlistScreen({ onOpen }: { onOpen: (command: string) => void }) {
  const all = useWatchlist();
  // One sector tab at a time, so the list is short and only its prices are fetched.
  const tabs = watchTabs(all);
  const [picked, setPicked] = useState(HOLDINGS_TAB);
  const tab = tabs.includes(picked) ? picked : tabs[0];
  const list = tickersInTab(all, tab);
  const state = useApi<{ quotes: WatchQuote[] }>(
    list.length ? `/api/quotes?symbols=${list.map(encodeURIComponent).join(",")}` : null,
    60_000,
  );
  const quotes = new Map(
    state.status === "ready" ? state.data.quotes.map((q) => [q.symbol, q]) : [],
  );

  return (
    <div className={styles.screen}>
      <ScreenTags parts={["W", "Watchlist"]} />
      <p className={styles.asOf}>
        Add with <span className={styles.accent}>TICKER W</span> (e.g. TSLA W) · click a ticker
        to open it · saved in this browser · All refreshes in turns
      </p>

      {all.length > 0 && (
        <div className={styles.tabs} role="tablist" aria-label="Watchlist groups">
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={t === tab}
              className={`${styles.tab} ${t === tab ? styles.tabActive : ""}`}
              onClick={() => setPicked(t)}
            >
              {t} <span className={styles.dim}>{tickersInTab(all, t).length}</span>
            </button>
          ))}
        </div>
      )}

      {state.status === "error" && list.length > 0 && (
        <ErrorPanel title="Watchlist" message={state.message} />
      )}

      {all.length === 0 ? (
        <div className={styles.comingSoon}>
          <p className={styles.dim}>Your watchlist is empty. Type e.g. AAPL W to add Apple.</p>
        </div>
      ) : (
        <div className={styles.tableScroll}>
          <table className={`${styles.table} ${styles.numberTable} ${styles.watchTable}`}>
            <thead>
              <tr>
                <th>Ticker</th>
                <th>Last</th>
                <th>Change</th>
                <th>%</th>
                <th>Day range</th>
                <th>Prev close</th>
                <th aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {list.map((symbol) => {
                const q = quotes.get(symbol);
                const dir = directionClass(q?.change);
                return (
                  <tr key={symbol}>
                    <td>
                      <button className={styles.tickerButton} onClick={() => onOpen(`${symbol} DES`)}>
                        {symbol}
                      </button>
                    </td>
                    {q?.error ? (
                      <td colSpan={5} className={styles.dim}>
                        {q.error}
                      </td>
                    ) : (
                      <>
                        <td className={styles.watchPrice}>
                          <Flash value={q?.price}>{q ? formatPrice(q.price) : "…"}</Flash>
                        </td>
                        <td className={dir}>{q ? formatSigned(q.change) : ""}</td>
                        <td className={dir}>{q ? formatSigned(q.changePercent, "%") : ""}</td>
                        <td>
                          {q?.low && q.high ? `${formatPrice(q.low)}–${formatPrice(q.high)}` : q ? "—" : ""}
                        </td>
                        <td>{q ? formatPrice(q.previousClose) : ""}</td>
                      </>
                    )}
                    <td>
                      <button
                        className={styles.removeButton}
                        onClick={() => removeFromWatchlist(symbol)}
                        aria-label={`Remove ${symbol}`}
                        title={`Remove ${symbol}`}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.asOf}>Data: Finnhub</p>
    </div>
  );
}
