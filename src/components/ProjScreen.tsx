"use client";

import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import starters from "@/data/starter-projections.json";
import { isTicker } from "@/lib/commands";
import { formatBig, formatPrice } from "@/lib/des";
import {
  CASES,
  dollarsAndCents,
  emptyCases,
  emptyInputs,
  isBlank,
  nextEntryIndex,
  outlook,
  parseSaved,
  project,
  shiftCases,
  shiftToYear,
  toSaved,
  wholeDollars,
  wholePercent,
  withoutRemovedStarters,
  withSaved,
  withStarters,
  type ProjectionBase,
  type ProjectionCase,
  type ProjectionCases,
  type ProjectionInputs,
  type ProjectionYear,
  type SavedProjection,
  type SavedProjections,
} from "@/lib/projection";
import { ErrorPanel, LoadingPanel } from "./ScreenParts";
import styles from "./Terminal.module.css";
import { useApi } from "./useApi";

type Open = (command: string) => void;

const STORAGE_KEY = "nightdesk.projections";

// Once per browser: add the projections made on 2026-12-28 for stocks without a save.
const STARTERS_KEY = "nightdesk.projectionsAdded";
const STARTERS_ADDED = "2026-12-28";
// Since then: five of them taken out again.
const STARTERS_VERSION = "2026-12-29";

function addStarters() {
  try {
    const done = localStorage.getItem(STARTERS_KEY);
    if (done === STARTERS_VERSION) return;
    const stored = localStorage.getItem(STORAGE_KEY);
    // Added before: only take the five out, so one you deleted doesn't come back.
    const next =
      done === STARTERS_ADDED ? withoutRemovedStarters(stored) : withStarters(stored, starters as SavedProjections);
    if (next === null) return;
    localStorage.setItem(STORAGE_KEY, next);
    localStorage.setItem(STARTERS_KEY, STARTERS_VERSION);
  } catch {
    // Storage full or blocked: the page works without them.
  }
}

function loadSaved(): SavedProjections {
  if (typeof window === "undefined") return {};
  addStarters();
  return parseSaved(localStorage.getItem(STORAGE_KEY));
}

/** True when something is stored for this stock but this page can't read it. */
function cannotRead(raw: string | null, symbol: string): boolean {
  if (!raw || parseSaved(raw)[symbol]) return false;
  try {
    return Object.hasOwn(JSON.parse(raw), symbol);
  } catch {
    return true;
  }
}

/** Changes one stock's save and leaves the others alone. False when the browser refused. */
function storeOne(symbol: string, saved: SavedProjection | null): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    let next = withSaved(raw, symbol, saved);
    if (next === null) {
      // The stored text is damaged: keep a copy before starting again.
      localStorage.setItem(`${STORAGE_KEY}.backup`, raw ?? "");
      next = withSaved(null, symbol, saved)!;
    } else if (saved && cannotRead(raw, symbol)) {
      localStorage.setItem(`${STORAGE_KEY}.backup`, raw!);
    }
    localStorage.setItem(STORAGE_KEY, next);
    return true;
  } catch {
    return false;
  }
}

/** PROJ: a five-year share price projection for one stock, in three cases. */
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
            {base.sharesAre === "diluted" ? "DILUTED SHARES" : "SHARES OUTSTANDING"}: <b>{base.shares ? Math.round(base.shares).toLocaleString("en-US") : "—"}</b>
          </span>
        </div>
      )}
    </header>
  );
}

const HELP = {
  revenue:
    "Money the company takes in from sales. The first year adds the quarters already reported to analysts' average estimates for the rest; each later year grows by the rate below.",
  revGrowth: "How much revenue grows that year, in percent. Type 15 for 15%.",
  niGrowth:
    "How much profit grows that year, in percent. For a company losing money, growth shrinks the loss: 50 halves it, 150 turns a $100 loss into a $50 profit. Avoid exactly 100: it lands on $0, and nothing grows from zero.",
  nongaap:
    "Adjusted (non-GAAP) profit, the kind analysts' estimates are compared with: it leaves out items such as stock pay, deal costs and one-time gains. The first year is non-GAAP EPS × diluted shares: quarters already reported, plus analysts' average estimates for the rest.",
  gaap:
    "Profit under standard accounting (GAAP), from SEC filings, because no non-GAAP figure was found. It can include big one-time gains and losses. Preferred shareholders' cut is taken out. Quarters still to come use analysts' average estimates.",
  eps: "Earnings per share: net income ÷ shares. The share count stays at the latest number in every year, so buybacks and new shares aren't included.",
  peLow:
    "Price-to-earnings: how many years of earnings investors pay for one share. Many stocks trade around 15–25; fast growers higher. Low share price = EPS × this.",
  peHigh: "The optimistic P/E. High share price = EPS × this.",
  cagr:
    "Compound annual growth rate: the yearly return from today's price to that year's share price. Shown from the third year on.",
};

/** "2026 = 3 reported quarters (through September 2026) + analysts' average estimate for the other 1". */
function firstYearText({ firstYear, covers }: ProjectionBase): string {
  // A quarter that ends in the first days of January is December's.
  const through = new Date(Date.parse(covers.through) - 7 * 86_400_000).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  if (covers.kind === "trailing") return `${firstYear} = last 4 quarters reported (through ${through})`;
  const reported = `${firstYear} = ${covers.reported} reported quarter${covers.reported === 1 ? "" : "s"} (through ${through})`;
  return covers.estimated === 0
    ? reported
    : `${reported} + analysts' average estimate for the other ${covers.estimated}`;
}

const CASE_NAMES: Record<ProjectionCase, string> = { bear: "Bearish", base: "Base", bull: "Bullish" };

function ProjTable({ base, onOpen }: { base: ProjectionBase; onOpen: Open }) {
  // The entries with the year they start from. The page refreshes every minute: if its first
  // year changes, they're only shown moved, so nothing is lost when it changes back.
  const [entries, setEntries] = useState<{ cases: ProjectionCases; firstYear: number }>(() => {
    const saved = loadSaved()[base.symbol];
    return saved
      ? { cases: shiftToYear(saved, saved.firstYear), firstYear: saved.firstYear }
      : { cases: emptyCases(), firstYear: base.firstYear };
  });
  const cases = shiftCases(entries.cases, base.firstYear - entries.firstYear);
  // The earnings the entries were typed against; null with nothing saved.
  const [savedBasis, setSavedBasis] = useState(() => {
    const saved = loadSaved()[base.symbol];
    return saved ? (saved.earnings ?? "gaap") : null;
  });
  const otherBasis = savedBasis !== null && savedBasis !== base.earnings;
  const [active, setActive] = useState<ProjectionCase>("base");
  const [changed, setChanged] = useState(false);
  const inputs = cases[active];
  const years = project(base, inputs, base.price);

  function setInputs(next: ProjectionInputs) {
    setEntries({ cases: { ...cases, [active]: next }, firstYear: base.firstYear });
    setChanged(true);
  }

  function setCell(field: keyof ProjectionInputs, index: number, value: string) {
    setInputs({ ...inputs, [field]: inputs[field].map((v, i) => (i === index ? value : v)) });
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
          cases={cases}
          caseName={CASE_NAMES[active]}
          base={base}
          changed={changed}
          onSaved={() => {
            setChanged(false);
            setSavedBasis(base.earnings);
          }}
          onClear={() => setInputs(emptyInputs())}
          onOpen={onOpen}
        />
      </div>

      {otherBasis && (
        <p className={styles.asOf} role="status">
          Your saved growth and P/E numbers were entered for {base.earnings === "nongaap" ? "GAAP" : "non-GAAP"}{" "}
          earnings. This page now starts from {base.earnings === "nongaap" ? "non-GAAP" : "GAAP"} earnings, so check
          them, then save again.
        </p>
      )}
      <div className={styles.projCases} role="group" aria-label="Projection case">
        {CASES.map((name) => (
          <CaseButton
            key={name}
            name={name}
            end={outlook(project(base, cases[name], base.price), cases[name])}
            active={name === active}
            onClick={() => setActive(name)}
          />
        ))}
      </div>
      {active !== "base" && isBlank(inputs) && !isBlank(cases.base) && (
        <button type="button" className={styles.projCopy} onClick={() => setInputs(cases.base)}>
          Start from my base numbers
        </button>
      )}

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

          <Row label={base.earnings === "nongaap" ? "NON-GAAP NET INC." : "GAAP NET INCOME"} help={HELP[base.earnings]} gap>
            {years.map((y, i) => out(wholeDollars(y.netIncome), i))}
          </Row>
          <Row label="NET INC. GROWTH" help={HELP.niGrowth}>{growthCells("niGrowth", "Net income growth")}</Row>

          <Row label="NET INC. MARGINS" gap>
            {years.map((y, i) => out(wholePercent(y.margin), i))}
          </Row>

          <Row label={base.earnings === "nongaap" ? "NON-GAAP EPS" : "GAAP EPS"} help={HELP.eps} gap>
            {years.map((y, i) => out(dollarsAndCents(y.eps), i))}
          </Row>

          <Row label="PE LOW EST" help={HELP.peLow} gap>
            {peCells("peLow", "P/E low")}
          </Row>
          <Row label="PE HIGH EST" help={HELP.peHigh}>
            {peCells("peHigh", "P/E high")}
          </Row>

          <Row label="SHARE PRICE LOW" gap>
            {years.map((y, i) => gold(sharePrice(y.priceLow), i))}
          </Row>
          <Row label="SHARE PRICE HIGH">{years.map((y, i) => gold(sharePrice(y.priceHigh), i))}</Row>

          <Row label="CAGR LOW" help={HELP.cagr} gap>
            {years.map((y, i) => gold(cagrText(y.cagrLow, y.priceLow), i))}
          </Row>
          <Row label="CAGR HIGH">
            {years.map((y, i) => gold(cagrText(y.cagrHigh, y.priceHigh), i))}
          </Row>
        </div>
      </div>

      <p className={styles.asOf}>
        {firstYearText(base)} · {base.earnings === "nongaap" ? "non-GAAP" : "GAAP"} earnings · share count kept the
        same · returns from today&apos;s price
      </p>
    </section>
  );
}

/** Cents matter for a stock that costs a few dollars. */
const sharePrice = (price: number) => (price > 0 && price < 20 ? dollarsAndCents(price) : wholeDollars(price));

/** A $0 price has no yearly return: "—", not 0%, which would read as breaking even. */
function cagrText(cagr: number | null, price: number): string | null {
  if (cagr === null) return null;
  return price > 0 ? wholePercent(cagr) : "—";
}

/** Picks a case, and shows where it ends up so the three can be compared. */
function CaseButton({
  name,
  end,
  active,
  onClick,
}: {
  name: ProjectionCase;
  end: ProjectionYear | null;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.projCase} data-case={name} aria-pressed={active} onClick={onClick}>
      <span className={styles.projCaseName}>{CASE_NAMES[name]}</span>
      {end && end.priceHigh <= 0 && end.priceLow <= 0 ? (
        <span className={styles.dim}>{end.eps < 0 ? `Still losing money in ${end.year}` : `$0 in ${end.year}`}</span>
      ) : end ? (
        <>
          <b>
            {sharePrice(end.priceLow)} to {sharePrice(end.priceHigh)}
          </b>
          <span className={styles.dim}>
            in {end.year}
            {end.cagrLow !== null &&
              end.cagrHigh !== null &&
              ` · ${cagrText(end.cagrLow, end.priceLow)} to ${cagrText(end.cagrHigh, end.priceHigh)} a year`}
          </span>
        </>
      ) : (
        <span className={styles.dim}>Not filled in yet</span>
      )}
    </button>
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
  cases,
  caseName,
  base,
  changed,
  onSaved,
  onClear,
  onOpen,
}: {
  symbol: string;
  cases: ProjectionCases;
  /** The case on screen, which is the one "Clear" empties. */
  caseName: string;
  base: ProjectionBase;
  changed: boolean;
  onSaved: () => void;
  onClear: () => void;
  onOpen: Open;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<SavedProjections>(loadSaved);
  const [failed, setFailed] = useState(false);
  // This stock's save as this tab last saw it, to notice one made in another tab.
  const [seen, setSeen] = useState(() => loadSaved()[symbol]?.savedAt);

  function save() {
    const stored = loadSaved()[symbol];
    if (stored && stored.savedAt !== seen && !window.confirm(`${symbol} was saved in another tab after you opened this one. Replace that save with what's on this page?`)) return;
    if (stored && stored.firstYear > base.firstYear && !window.confirm(`Your saved ${symbol} projection starts in ${stored.firstYear}, but the page starts in ${base.firstYear} right now. Saving drops its last year. Save anyway?`)) return;
    if (cannotRead(localStorage.getItem(STORAGE_KEY), symbol) && !window.confirm(`Something is already saved in this browser for ${symbol}, but it can't be read. Replace it? A copy of the old text is kept.`)) return;
    const next = toSaved(cases, base, new Date());
    const ok = storeOne(symbol, next);
    setFailed(!ok);
    if (!ok) return;
    setSeen(next.savedAt);
    setSaved(loadSaved());
    onSaved();
  }

  function remove(name: string) {
    if (!window.confirm(`Delete your saved ${name} projection?`)) return;
    setFailed(!storeOne(name, null));
    setSaved(loadSaved());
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
          {failed && <p role="alert">Couldn&apos;t save: this browser&apos;s storage is full or blocked.</p>}
          <button type="button" className={styles.projMenuItem} onClick={onClear}>
            Clear {caseName.toLowerCase()} entries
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
        </div>
      )}
    </div>
  );
}
