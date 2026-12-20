"use client";

import { useSyncExternalStore } from "react";
import { alertText, alertTone, type AlertsData, type EarningsAlert } from "@/lib/alerts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

// Alerts the owner closed stay closed in this browser. The key includes the
// kind, so a closed "reports tomorrow" alert comes back once results are out.
const KEY = "nightdesk.alertsClosed";
const EVENT = "nightdesk-alerts";
const NONE: string[] = [];

let cachedRaw: string | null | undefined;
let cachedList: string[] = NONE;

function read(): string[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      const parsed: unknown = JSON.parse(raw ?? "[]");
      cachedList = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : NONE;
    } catch {
      cachedList = NONE;
    }
  }
  return cachedList;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const alertKey = (a: EarningsAlert) => `${a.symbol}:${a.date}:${a.kind}`;

function close(a: EarningsAlert) {
  // Keep only recent keys: alerts are at most a few weeks old.
  const next = [...read().filter((k) => k !== alertKey(a)), alertKey(a)].slice(-40);
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
}

const TONE_CLASS = {
  beat: styles.alertBeat,
  miss: styles.alertMiss,
  even: styles.alertEven,
  upcoming: styles.alertUpcoming,
};

/** Earnings-day alerts for the holdings, under the command bar on every screen. */
export function EarningsAlerts({ onOpen }: { onOpen: (command: string) => void }) {
  const state = useApi<AlertsData>("/api/alerts", 30 * 60 * 1000);
  const closed = useSyncExternalStore(subscribe, read, () => NONE);
  const shown =
    state.status === "ready" ? state.data.alerts.filter((a) => !closed.includes(alertKey(a))) : [];

  // The wrapper always renders so the page layout doesn't shift.
  return (
    <div className={styles.alerts} aria-live="polite">
      {state.status === "ready" &&
        shown.map((a) => (
          <div key={alertKey(a)} className={`${styles.alert} ${TONE_CLASS[alertTone(a)]}`}>
            <span className={styles.alertTag}>{a.kind === "upcoming" ? "EARNINGS SOON" : "EARNINGS OUT"}</span>
            <span className={styles.alertText}>{alertText(a, state.data.today)}</span>
            <button
              type="button"
              className={styles.alertOpen}
              onClick={() => onOpen(a.kind === "upcoming" ? `${a.symbol} EXP` : `${a.symbol} DES`)}
              title={
                a.kind === "upcoming"
                  ? "The earnings presentation of the last quarter's results"
                  : "The stock page: EPS against estimate and the newest income statement"
              }
            >
              {a.kind === "upcoming" ? "LAST RESULTS" : "STOCK PAGE"}
            </button>
            <button type="button" className={styles.alertClose} aria-label={`Close the ${a.symbol} alert`} onClick={() => close(a)}>
              ×
            </button>
          </div>
        ))}
    </div>
  );
}
