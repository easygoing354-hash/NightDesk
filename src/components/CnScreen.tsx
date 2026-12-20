"use client";

import { useEffect, useState } from "react";
import { isCrypto } from "@/lib/crypto";
import { timeAgo, type NewsData } from "@/lib/news";
import { ErrorPanel, LoadingPanel, ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

/** CN: latest company news, refreshed every five minutes. */
export function CnScreen({ ticker }: { ticker: string }) {
  const state = useApi<NewsData>(`/api/cn/${encodeURIComponent(ticker)}`, 5 * 60_000);
  // "5m ago" needs the current time, which is only read in the browser.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  if (state.status === "loading") return <LoadingPanel what={`${ticker} news`} />;
  if (state.status === "error") {
    return <ErrorPanel title={`${ticker} · CN`} message={state.message} />;
  }

  const { items } = state.data;
  const crypto = isCrypto(ticker);
  return (
    <div className={styles.screen}>
      <ScreenTags parts={[`${ticker} US`, "CN", "Company news"]} />
      <p className={styles.asOf}>
        {crypto ? "Latest" : `Last 30 days · only free-to-read articles about ${ticker}`} · newest first · refreshes
        every 5 minutes
      </p>
      {items.length === 0 ? (
        <div className={styles.comingSoon}>
          <p className={styles.dim}>
            {crypto ? `No news for ${ticker} right now.` : `No matching free articles for ${ticker} in the last 30 days.`}
          </p>
        </div>
      ) : (
        <ol className={styles.newsList}>
          {items.map((n) => (
            <li key={n.id} className={styles.newsItem}>
              <div className={styles.newsMeta}>
                <span className={styles.accent}>{n.source}</span>
                {n.pressRelease && <span className={styles.newsPress}>PRESS RELEASE</span>}
                <span>{now ? timeAgo(n.time, now) : n.time.slice(0, 10)}</span>
              </div>
              <a className={styles.newsHeadline} href={n.url} target="_blank" rel="noreferrer">
                {n.headline}
              </a>
              {n.summary && <p className={styles.newsSummary}>{n.summary}</p>}
            </li>
          ))}
        </ol>
      )}
      <p className={styles.asOf}>Data: Finnhub{crypto ? "" : " and Yahoo Finance headlines"}</p>
    </div>
  );
}
