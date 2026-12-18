"use client";

import { Fragment, useState, type FormEvent } from "react";
import { isTicker } from "@/lib/commands";
import { COMPARE_GROUPS, type CompareRow, type CompareStock } from "@/lib/compare";
import { ErrorPanel, LoadingPanel } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

const STORAGE_KEY = "nightdesk.compare";
const SLOTS = 3;

function loadSaved(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((s) => typeof s === "string" && isTicker(s)).slice(0, SLOTS) : [];
  } catch {
    return [];
  }
}

/** The stocks to start with: the one typed (if any) first, then the last ones compared. */
function startingStocks(ticker: string | null): string[] {
  const saved = loadSaved().filter((s) => s !== ticker);
  const list = ticker ? [ticker, ...saved] : saved;
  return Array.from({ length: SLOTS }, (_, i) => list[i] ?? "");
}

function formatValue(value: number | null | undefined, row: CompareRow): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return row.format === "percent" ? `${value.toFixed(2)}%` : value.toFixed(2);
}

/** COMP: up to three stocks' measures side by side. */
export function CompareScreen({ ticker }: { ticker: string | null }) {
  const [inputs, setInputs] = useState(() => startingStocks(ticker));
  const [compared, setCompared] = useState(inputs);
  const symbols = compared.filter(Boolean);
  const state = useApi<{ stocks: CompareStock[] }>(
    symbols.length ? `/api/compare?symbols=${symbols.map(encodeURIComponent).join(",")}` : null,
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    const cleaned = inputs.map((s) => s.trim().toUpperCase()).map((s) => (isTicker(s) ? s : ""));
    setInputs(cleaned);
    setCompared(cleaned);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned.filter(Boolean)));
  }

  const stocks = state.status === "ready" ? state.data.stocks : [];
  // Each slot's column, matched by position among the filled slots.
  const column = (slot: number): CompareStock | undefined => {
    if (!compared[slot]) return undefined;
    const index = compared.slice(0, slot).filter(Boolean).length;
    return stocks[index];
  };
  const sections = [...new Set(COMPARE_GROUPS.map((g) => g.section))];

  return (
    <div className={`${styles.screen} ${styles.compareScreen}`}>
      <form className={styles.comparePicker} onSubmit={submit}>
        <button type="submit" className={styles.compareButton}>
          Compare
        </button>
        <div className={styles.compareSlots}>
          {inputs.map((value, slot) => (
            <label key={slot} className={`${styles.compareSlot} ${styles[`compareSlot${slot}`]}`}>
              <span>Stock {slot + 1}</span>
              <input
                value={value}
                onChange={(e) => setInputs(inputs.map((v, i) => (i === slot ? e.target.value.toUpperCase() : v)))}
                placeholder="TICKER"
                aria-label={`Stock ${slot + 1}`}
                spellCheck={false}
                autoCapitalize="characters"
              />
              <small>{column(slot)?.error ?? column(slot)?.name ?? " "}</small>
            </label>
          ))}
        </div>
      </form>

      {symbols.length === 0 && <p className={styles.dim}>Type up to three tickers and press Compare.</p>}
      {state.status === "loading" && <LoadingPanel what="the numbers" />}
      {state.status === "error" && <ErrorPanel title="COMP" message={state.message} />}

      {state.status === "ready" &&
        sections.map((section) => (
          <section key={section}>
            <h2 className={styles.chartSection}>{section}</h2>
            {COMPARE_GROUPS.filter((g) => g.section === section).map((group, g) => (
              <div key={g} className={`${styles.compareGroup} ${styles[`compareTone_${group.tone}`]}`}>
                {group.rows.map((row) => (
                  <Fragment key={row.key}>
                    <div className={styles.compareLabel}>
                      <span>{row.label}</span>
                      <HelpBubble text={row.help} label={row.label} />
                    </div>
                    {Array.from({ length: SLOTS }, (_, slot) => (
                      <div key={slot} className={`${styles.compareValue} ${styles[`compareSlot${slot}`]}`}>
                        {compared[slot] ? formatValue(column(slot)?.metrics[row.key], row) : ""}
                      </div>
                    ))}
                    <div className={styles.compareTypical}>{row.typical}</div>
                  </Fragment>
                ))}
              </div>
            ))}
          </section>
        ))}

      {state.status === "ready" && (
        <p className={styles.asOf}>
          From SEC filings (last 12 months = last four quarters) and today&apos;s price · market value = price × diluted
          shares · forward P/E and expected growth need analyst forecasts, which aren&apos;t in the free data
        </p>
      )}
    </div>
  );
}

function HelpBubble({ text, label }: { text: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={styles.projHelpWrap}>
      <button
        type="button"
        className={`${styles.projHelp} ${styles.compareHelp}`}
        aria-label={`What is ${label}?`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
      >
        ?
      </button>
      <span role="tooltip" className={`${styles.projTip} ${open ? styles.projTipOpen : ""}`}>
        {text}
      </span>
    </span>
  );
}
