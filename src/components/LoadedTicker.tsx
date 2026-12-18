"use client";

import { isCrypto } from "@/lib/crypto";
import type { DesData } from "@/lib/des";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/** The top bar's loaded ticker: "AMD US · EQUITY", "BTC · CRYPTO" or "ZZZZ · NOT FOUND". */
export function LoadedTicker({ ticker }: { ticker: string }) {
  if (isCrypto(ticker)) {
    return (
      <>
        <span className={styles.ticker}>{ticker}</span>
        <span className={styles.dim}> · CRYPTO</span>
      </>
    );
  }
  return <StockTicker ticker={ticker} />;
}

function StockTicker({ ticker }: { ticker: string }) {
  // The same answer the stock page uses; the server keeps it, so this is cheap.
  const des = useApi<DesData>(`/api/des/${encodeURIComponent(ticker)}`);
  const missing = des.status === "error" && des.message.startsWith("No stock found");
  return (
    <>
      <span className={styles.ticker}>
        {ticker}
        {missing || des.status === "loading" ? "" : " US"}
      </span>
      {missing ? (
        <span className={styles.down}> · NOT FOUND</span>
      ) : des.status === "loading" ? null : (
        <span className={styles.dim}> · EQUITY</span>
      )}
    </>
  );
}
