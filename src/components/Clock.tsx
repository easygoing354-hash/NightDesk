"use client";

import { useEffect, useState } from "react";
import {
  formatNewYorkDate,
  formatNewYorkTime,
  holidayName,
  marketSession,
  newYorkDay,
  type MarketSession,
} from "@/lib/market";
import styles from "./Terminal.module.css";

const SESSION_LABEL: Record<MarketSession, string> = {
  OPEN: "MARKET OPEN",
  "PRE-MARKET": "PRE-MARKET",
  "AFTER-HOURS": "AFTER-HOURS",
  CLOSED: "MARKET CLOSED",
  HOLIDAY: "MARKET HOLIDAY",
};

const SESSION_DOT: Record<MarketSession, string> = {
  OPEN: styles.sessionOpen,
  "PRE-MARKET": styles.sessionExtended,
  "AFTER-HOURS": styles.sessionExtended,
  CLOSED: styles.sessionClosed,
  HOLIDAY: styles.sessionClosed,
};

/** New York clock and market session, ticking every second. */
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
    return <div className={styles.clock}>--:--:-- ET</div>;
  }

  const session = marketSession(now);
  return (
    <div className={styles.clock}>
      <span
        className={styles.session}
        title={session === "HOLIDAY" ? (holidayName(newYorkDay(now)) ?? undefined) : undefined}
      >
        <span className={`${styles.dot} ${SESSION_DOT[session]}`} />
        {SESSION_LABEL[session]}
      </span>
      <span>{formatNewYorkDate(now)}</span>
      <span className={styles.clockTime}>{formatNewYorkTime(now)} ET</span>
    </div>
  );
}
