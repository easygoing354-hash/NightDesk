"use client";

import { useEffect, useState } from "react";
import {
  formatNewYorkDate,
  formatNewYorkTime,
  marketSession,
  type MarketSession,
} from "@/lib/market";
import styles from "./Terminal.module.css";

const SESSION_CLASS: Record<MarketSession, string> = {
  OPEN: styles.sessionOpen,
  "PRE-MARKET": styles.sessionExtended,
  "AFTER-HOURS": styles.sessionExtended,
  CLOSED: styles.sessionClosed,
};

/** New York clock and market session badge, ticking every second. */
export function Clock() {
  // The time is only read in the browser, after the page has loaded,
  // so the server never bakes a stale time into the page.
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) {
    return <div className={styles.clock}>--:--:-- NY</div>;
  }

  const session = marketSession(now);
  return (
    <div className={styles.clock}>
      <span className={`${styles.session} ${SESSION_CLASS[session]}`}>
        {session}
      </span>
      <span className={styles.dim}>{formatNewYorkDate(now)}</span>
      <span>{formatNewYorkTime(now)} NY</span>
    </div>
  );
}
