"use client";

import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { isTicker } from "@/lib/commands";
import { formatBig, formatPrice } from "@/lib/des";
import {
  FIRST_CAGR_COLUMN,
  YEARS,
  dollarsAndCents,
  emptyInputs,
  nextEntryIndex,
  parseSaved,
  project,
  shiftToYear,
  wholeDollars,
  wholePercent,
  type ProjectionBase,
  type ProjectionInputs,
  type SavedProjection,
  type SavedProjections,
} from "@/lib/projection";
import { ProjBackup } from "./ProjBackup";
import { ErrorPanel, LoadingPanel } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

type Open = (command: string) => void;

const STORAGE_KEY = "nightdesk.projections";

function loadSaved(): SavedProjections {
  if (typeof window === "undefined") return {};
  return parseSaved(localStorage.getItem(STORAGE_KEY));
}

function storeSaved(all: SavedProjections) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
}

/** PROJ: a five-year share price projection for one stock. */
export function ProjScreen({ ticker, onOpen }: { ticker: string; onOpen: Open }) {
  const state = useApi<ProjectionBase>(`/api/proj/${encodeURIComponent(ticker)}`, 60_000);

  return (
    <div className={`${styles.screen} ${styles.projScreen}`}>
      {state.status === "loading" && <LoadingPanel what={`${ticker}'s numbers`} />}
      {state.status === "error" && (
        <>
          <ProjHeader ticker={ticker} onOpen={onOpen} />
          <ErrorPanel title="PROJ" message={state.message} />
        </>
      )}
      {state.status === "ready" && (
        <>
          <ProjHeader ticker={ticker} base={state.data} onOpen={onOpen} />
          <ProjTable key={ticker} base={state.data} onOpen={onOpen} />
        </>
      )}
    </div>
  );
}

function ProjHeader({ ticker, base, onOpen }: { ticker: string; base?: ProjectionBase; onOpen: Open }) {
  const [search, setSearch] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const symbol = search.trim().toUpperCase();
    if (isTicker(symbol)) {
      setSearch("");
      onOpen(`${symbol} PROJ`);
    }
  }

  return (
    <header className={styles.projHeader}>
      <div className={styles.projTop}>
        <h1 className={styles.projTicker}>{ticker}</h1>
        <form className={styles.projSearch} onSubmit={submit} role="search">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="SEARCH STOCK"
            aria-label="Search stock"
            spellCheck={false}
          />
          <button type="submit" aria-label="Open projection">
            ⌕
          </button>
        </form>
        {base && <div className={styles.projPrice}>${formatPrice(base.price)}</div>}
        {base?.logo && (
          // A small logo from Finnhub's server; next/image would need it allowed in the config.
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.projLogo} src={base.logo} alt={`${base.name} logo`} />
        )}
      </div>
      {base && (
        <div className={styles.projStats}>
          <span>
            STOCK PRICE: <b>${formatPrice(base.price)}</b>
          </span>
          <span>
            MKT.CAP: <b>{formatBig(base.marketCap)}</b>
          </span>
          <span>
            SHARES OUTSTANDING: <b>{base.shares ? Math.round(base.shares).toLocaleString("en-US") : "—"}</b>
          </span>
        </div>
      )}
    </header>
  );
}

const HELP = {
  revenue:
    "Money the company takes in from sales. The first year is the actual last 12 months from its SEC filings; each later year grows by the rate below.",
  revGrowth: "How much revenue grows that year, in percent. Type 15 for 15%.",
  eps: "Earnings per share: net income ÷ shares outstanding. The share count stays at today's number in every year.",
  peLow:
    "Price-to-earnings: how many years of earnings investors pay for one share. Many stocks trade around 15–25; fast growers higher. Low share price = EPS × this.",
  peHigh: "The optimistic P/E. High share price = EPS × this.",
  cagr:
    "Compound annual growth rate: the yearly return from today's price to that year's share price. Shown from the third year on.",
};

function ProjTable({ base, onOpen }: { base: ProjectionBase; onOpen: Open }) {
  const [inputs, setInputs] = useState<ProjectionInputs>(() => {
    const saved = loadSaved()[base.symbol];
    return saved ? shiftToYear(saved, base.firstYear) : emptyInputs();
  });
  const [changed, setChanged] = useState(false);
  const years = project(base, inputs, base.price);

  function setCell(field: keyof ProjectionInputs, index: number, value: string) {
    setInputs({ ...inputs, [field]: inputs[field].map((v, i) => (i === index ? value : v)) });
    setChanged(true);
  }

  const growthCells = (field: "revGrowth" | "niGrowth", label: string) => [
    <span key="first" />,
    ...inputs[field].map((value, i) => (
      <Entry
        key={i}
        value={value}
        suffix="%"
        label={`${label} ${base.firstYear + i + 1}`}
        onChange={(v) => setCell(field, i, v)}
      />
    )),
  ];
  const peCells = (field: "peLow" | "peHigh", label: string) =>
    inputs[field].map((value, i) => (
      <Entry
        key={i}
        value={value}
        label={`${label} ${base.firstYear + i}`}
        onChange={(v) => setCell(field, i, v)}
      />
    ));
  const out = (text: string, key: number) => (
    <span key={key} className={styles.projOut}>
      {text}
    </span>
  );
  const gold = (text: string | null, key: number) =>
    text === null ? (
      <span key={key} />
    ) : (
      <span key={key} className={styles.projGold}>
        {text}
      </span>
    );

  return (
    <section className={styles.projPanel} aria-label={`${base.symbol} projection`}>
      <div className={styles.projPanelTop}>
        <span className={styles.projTag}>
          <span className={styles.projDot} />
          PROJECTION
        </span>
        <SaveMenu
          symbol={base.symbol}
          inputs={inputs}
          firstYear={base.firstYear}
          changed={changed}
          onSaved={() => setChanged(false)}
          onClear={() => {
            setInputs(emptyInputs());
            setChanged(true);
          }}
          onRestored={(saved) => {
            // Show the restored numbers, unless you typed something you haven't saved.
            if (!changed) setInputs(shiftToYear(saved, base.firstYear));
          }}
          onOpen={onOpen}
        />
      </div>

      <div className={styles.projScroll}>
        <div className={styles.projGrid} data-proj-grid>
          <Row label="YEAR">
            {years.map((y) => (
              <span key={y.year} className={styles.projYear}>
                {y.year}
              </span>
            ))}
          </Row>
          <Row label="REVENUE" help={HELP.revenue}>
            {years.map((y, i) => out(wholeDollars(y.revenue), i))}
          </Row>
          <Row label="REV GROWTH" help={HELP.revGrowth}>
            {growthCells("revGrowth", "Revenue growth")}
          </Row>

          <Row label="NET INCOME" gap>
            {years.map((y, i) => out(wholeDollars(y.netIncome), i))}
          </Row>
          <Row label="NET INC. GROWTH">{growthCells("niGrowth", "Net income growth")}</Row>

          <Row label="NET INC. MARGINS" gap>
            {years.map((y, i) => out(wholePercent(y.margin), i))}
          </Row>

          <Row label="EPS" help={HELP.eps} gap>
            {years.map((y, i) => out(dollarsAndCents(y.eps), i))}
          </Row>

          <Row label="PE LOW EST" help={HELP.peLow} gap>
            {peCells("peLow", "P/E low")}
          </Row>
          <Row label="PE HIGH EST" help={HELP.peHigh}>
            {peCells("peHigh", "P/E high")}
          </Row>

          <Row label="SHARE PRICE LOW" gap>
            {years.map((y, i) => gold(wholeDollars(y.priceLow), i))}
          </Row>
          <Row label="SHARE PRICE HIGH">{years.map((y, i) => gold(wholeDollars(y.priceHigh), i))}</Row>

          <Row label="CAGR LOW" help={HELP.cagr} gap>
            {years.map((y, i) => gold(i < FIRST_CAGR_COLUMN ? null : wholePercent(y.cagrLow ?? 0), i))}
          </Row>
          <Row label="CAGR HIGH">
            {years.map((y, i) => gold(i < FIRST_CAGR_COLUMN ? null : wholePercent(y.cagrHigh ?? 0), i))}
          </Row>
        </div>
      </div>

      <p className={styles.asOf}>
        {base.firstYear}: {base.name}&apos;s last 12 months (through {base.through}) from SEC filings ·
        shares kept at today&apos;s count · returns from today&apos;s price · {YEARS} years
      </p>
    </section>
  );
}

function Row({ label, help, gap, children }: { label: string; help?: string; gap?: boolean; children: ReactNode }) {
  return (
    <>
      <span className={`${styles.projLabel} ${gap ? styles.projGap : ""}`}>
        {label}
        {help && <Help text={help} />}
      </span>
      <span className={`${styles.projCells} ${gap ? styles.projGap : ""}`}>{children}</span>
    </>
  );
}

function Help({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <span className={styles.projHelpWrap}>
      <button
        type="button"
        className={styles.projHelp}
        aria-label="What is this?"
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

/**
 * Enter jumps to the next box (to the right, then the next row's first box);
 * Shift+Enter goes back one. The new box scrolls into view with its text
 * selected, so you can type straight over it.
 */
function moveOnEnter(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const grid = e.currentTarget.closest("[data-proj-grid]");
  if (!grid) return;
  // Boxes in page order: row by row, left to right.
  const boxes = Array.from(grid.querySelectorAll<HTMLInputElement>("input[data-proj-entry]"));
  const next = boxes[nextEntryIndex(boxes.indexOf(e.currentTarget), boxes.length, e.shiftKey)];
  if (!next || next === e.currentTarget) return;
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  next.select();
}

/** A box you type in. Empty shows "ENTER VALUES", like the original. */
function Entry({
  value,
  suffix,
  label,
  onChange,
}: {
  value: string;
  suffix?: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.projEntry}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.\-]/g, ""))}
        onKeyDown={moveOnEnter}
        onFocus={(e) => e.currentTarget.select()}
        placeholder="ENTER VALUES"
        inputMode="decimal"
        enterKeyHint="next"
        data-proj-entry
        aria-label={label}
        spellCheck={false}
      />
      {suffix && value !== "" && <span className={styles.projSuffix}>{suffix}</span>}
    </label>
  );
}

function SaveMenu({
  symbol,
  inputs,
  firstYear,
  changed,
  onSaved,
  onClear,
  onRestored,
  onOpen,
}: {
  symbol: string;
  inputs: ProjectionInputs;
  firstYear: number;
  changed: boolean;
  onSaved: () => void;
  onClear: () => void;
  /** This stock's projection came back from a backup file. */
  onRestored: (saved: SavedProjection) => void;
  onOpen: Open;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<SavedProjections>(loadSaved);

  function save() {
    const all = { ...loadSaved(), [symbol]: { inputs, firstYear, savedAt: new Date().toISOString() } };
    storeSaved(all);
    setSaved(all);
    onSaved();
  }

  function remove(name: string) {
    const all = { ...loadSaved() };
    delete all[name];
    storeSaved(all);
    setSaved(all);
  }

  const names = Object.keys(saved).sort();

  return (
    <div className={styles.projSaveWrap}>
      <button
        type="button"
        className={styles.projSave}
        aria-expanded={open}
        onClick={() => {
          setSaved(loadSaved());
          setOpen(!open);
        }}
      >
        <span className={styles.projSaveIcon} aria-hidden>
          ⤓
        </span>
        LOAD / SAVE
        {changed && <span className={styles.projUnsaved} title="Not saved yet" />}
      </button>
      {open && (
        <div className={styles.projMenu}>
          <button type="button" className={styles.projMenuMain} onClick={save}>
            SAVE {symbol}
            {!changed && saved[symbol] && <span className={styles.dim}> · saved</span>}
          </button>
          <button type="button" className={styles.projMenuItem} onClick={onClear}>
            Clear my entries
          </button>
          <div className={styles.projMenuTitle}>Saved in this browser</div>
          {names.length === 0 && <p className={styles.dim}>Nothing saved yet.</p>}
          {names.map((name) => (
            <div key={name} className={styles.projMenuRow}>
              <button
                type="button"
                className={styles.tickerButton}
                onClick={() => {
                  setOpen(false);
                  onOpen(`${name} PROJ`);
                }}
              >
                {name}
              </button>
              <span className={styles.dim}>
                {new Date(saved[name].savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
              <button
                type="button"
                className={styles.projMenuDelete}
                aria-label={`Delete saved ${name}`}
                onClick={() => remove(name)}
              >
                ✕
              </button>
            </div>
          ))}
          <ProjBackup
            load={loadSaved}
            store={storeSaved}
            onRestored={(all, restored) => {
              setSaved(all);
              if (restored.includes(symbol)) onRestored(all[symbol]);
            }}
          />
        </div>
      )}
    </div>
  );
}
