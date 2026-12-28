"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  FUNCTIONS,
  parseCommand,
  type FunctionCode,
} from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { withActiveView, type PanelView } from "@/lib/panels";
import type { Suggestion } from "@/lib/search";
import { viewFromPath, viewPath } from "@/lib/urls";
import { Clock } from "./Clock";
import { CryptoScreen } from "./CryptoScreen";
import { EarningsAlerts } from "./EarningsAlerts";
import { LoadedTicker } from "./LoadedTicker";
import { StockScreen } from "./StockScreen";
import { FaScreen } from "./FaScreen";
import { MktScreen } from "./MktScreen";
import { ExpScreen } from "./ExpScreen";
import { PortScreen } from "./PortScreen";
import { ProjScreen } from "./ProjScreen";
import { ChartsScreen } from "./ChartsScreen";
import { CompareScreen } from "./CompareScreen";
import { NotesScreen } from "./NotesScreen";
import { HomeScreen } from "./Screens";
import styles from "./Terminal.module.css";
import { TickerTape } from "./TickerTape";
import { WatchlistScreen } from "./WatchlistScreen";
import { startPageViews } from "./PageViews";
import { getPanels, updatePanels, usePanels } from "./panelsStore";
import { addToWatchlist } from "./watchlistStore";

const MAX_HISTORY = 50;

/** Shows the screen an address points to, if it is one. */
function showPath(path: string) {
  const { views, active } = getPanels();
  const next = viewFromPath(path, views[active].ticker);
  if (next) updatePanels((p) => withActiveView(p, next));
}

// Light streaks on the water, in public/miami.svg's frame: [x, y, width, colour].
const SHIMMER: [number, number, number, string][] = [
  [90, 284, 70, "#2de2e6"],
  [300, 292, 46, "#ff3ea5"],
  [470, 286, 84, "#bff7f8"],
  [690, 300, 54, "#ff3ea5"],
  [760, 284, 62, "#2de2e6"],
  [930, 292, 90, "#bff7f8"],
  [1110, 286, 50, "#ff3ea5"],
  [1270, 298, 76, "#2de2e6"],
  [1450, 288, 58, "#ff3ea5"],
  [180, 316, 96, "#bff7f8"],
  [560, 326, 60, "#2de2e6"],
  [840, 318, 110, "#ff3ea5"],
  [1180, 330, 70, "#bff7f8"],
  [1390, 320, 88, "#2de2e6"],
];

// A palm silhouette standing on the near shore; it sways from the base of its trunk.
function Palm({
  className,
  x,
  scale,
  flip,
}: {
  className: string;
  x: number;
  scale: number;
  flip?: boolean;
}) {
  const leaf = "M0 0Q28-20 60 8Q30-10 0 0Z";
  return (
    <g transform={`translate(${x} 364) scale(${flip ? -scale : scale} ${scale})`}>
      <g className={className} fill="#04030d">
        <path d="M-4 0Q0-50 9-104L13-103Q5-50 4 0Z" />
        {[-58, -28, -2, 22].map((a) => (
          <g key={a}>
            <path transform={`translate(11 -104) rotate(${a})`} d={leaf} />
            <path transform={`translate(11 -104) scale(-1 1) rotate(${a})`} d={leaf} />
          </g>
        ))}
        <path transform="translate(11 -104) rotate(-88)" d="M0 0Q14-10 30 2Q14-4 0 0Z" />
      </g>
    </g>
  );
}

// Search answers already fetched on this visit, so backspacing or retyping is instant.
const searchCache = new Map<string, Suggestion[]>();

export function Terminal() {
  const panels = usePanels();
  const view = panels.views[panels.active];
  // Every screen change also puts its address in the URL, for back and forward.
  const setView = (next: PanelView) => {
    updatePanels((p) => withActiveView(p, next));
    const path = viewPath(next);
    if (path !== window.location.pathname) window.history.pushState(null, "", path);
  };
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean }>({
    text: "Ready.",
    error: false,
  });
  const [history, setHistory] = useState<string[]>([]);
  // Position while scrolling through history with ↑/↓; -1 = not browsing.
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  // Ticker suggestions for what is being typed, e.g. "APP" → AAPL, APP, APPN.
  const [suggestions, setSuggestions] = useState<{ query: string; list: Suggestion[] }>({
    query: "",
    list: [],
  });
  const query = /^[A-Z][A-Z0-9.-]{0,9}$/.test(input) && !(input in FUNCTIONS) ? input : "";
  // While the answer for new text loads, the last list stays up instead of blinking off.
  const shownSuggestions = query ? (searchCache.get(query) ?? suggestions.list) : [];
  // The suggestion picked with ↑/↓ or the mouse; none until one is picked.
  const [picked, setPicked] = useState<string | null>(null);
  const pickedIndex = shownSuggestions.findIndex((s) => s.symbol === picked);

  useEffect(() => {
    if (!query || searchCache.has(query)) return;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        const body = await res.json();
        if (Array.isArray(body?.suggestions)) {
          searchCache.set(query, body.suggestions);
          setSuggestions({ query, list: body.suggestions });
        }
      } catch {
        // Suggestions are a nice extra: ignore failures.
      }
    }, 120);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [query]);

  // A new screen or ticker starts at the top, not where the last one was scrolled to.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [view.fn, view.ticker]);

  // An address like /AMD/DES opens that screen; "/" opens the saved one.
  useLayoutEffect(() => {
    if (window.location.pathname !== "/") showPath(window.location.pathname);
  }, []);

  useEffect(() => {
    // Waits a tick: Next.js starts following the address bar after this effect.
    const id = setTimeout(() => {
      const { views, active } = getPanels();
      const path = viewPath(views[active]);
      if (path !== window.location.pathname) window.history.replaceState(null, "", path);
      startPageViews();
    });
    // Back and forward.
    const onPopState = () => showPath(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => {
      clearTimeout(id);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // Typing anywhere on the page goes to the command bar.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const input = inputRef.current;
      if (!input || document.activeElement === input) return;
      // Leave typing alone in other boxes and menus (e.g. the screener's filters).
      const active = document.activeElement;
      if (active instanceof HTMLSelectElement || active instanceof HTMLInputElement) return;
      if (active instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 || e.key === "Escape") input.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    inputRef.current?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function run(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;

    setHistory((h) => [trimmed, ...h.filter((x) => x !== trimmed)].slice(0, MAX_HISTORY));
    setHistoryIndex(-1);
    setInput("");
    setSuggestions({ query: "", list: [] });
    setPicked(null);

    const command = parseCommand(trimmed, view.ticker, view.fn);
    switch (command.kind) {
      case "home":
        setView({ fn: null, ticker: view.ticker });
        setMessage({ text: "Home", error: false });
        break;
      case "function":
        if (command.fn === "W" && command.typedTicker && command.ticker) {
          // "TSLA W" adds Tesla to the watchlist.
          addToWatchlist(command.ticker);
          setView({ fn: "W", ticker: view.ticker });
          setMessage({ text: `Added ${command.ticker} to the watchlist`, error: false });
          break;
        }
        setView({ fn: command.fn, ticker: command.ticker });
        setMessage({
          text: FUNCTIONS[command.fn].needsTicker
            ? `${command.ticker} ${command.fn}`
            : command.fn,
          error: false,
        });
        break;
      case "error":
        setMessage({ text: command.message, error: true });
        break;
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const listOpen = shownSuggestions.length > 0;
    if (e.key === "Enter") {
      // Enter opens the picked suggestion, else runs what was typed.
      run(pickedIndex >= 0 ? shownSuggestions[pickedIndex].symbol : input);
    } else if (e.key === "Tab" && listOpen) {
      // Tab completes the picked suggestion, or the first one.
      e.preventDefault();
      setInput(`${shownSuggestions[Math.max(pickedIndex, 0)].symbol} `);
      setPicked(null);
    } else if (e.key === "ArrowDown" && listOpen) {
      // With the list open, ↑/↓ move through it; ↑ from the top goes back to the text.
      e.preventDefault();
      setPicked(shownSuggestions[Math.min(pickedIndex + 1, shownSuggestions.length - 1)].symbol);
    } else if (e.key === "ArrowUp" && listOpen) {
      e.preventDefault();
      setPicked(pickedIndex > 0 ? shownSuggestions[pickedIndex - 1].symbol : null);
    } else if (e.key === "Escape") {
      setInput("");
      setHistoryIndex(-1);
      setSuggestions({ query: "", list: [] });
      setPicked(null);
    } else if (e.key === "ArrowUp" && history.length > 0) {
      e.preventDefault();
      const next = Math.min(historyIndex + 1, history.length - 1);
      setHistoryIndex(next);
      setInput(history[next]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = historyIndex - 1;
      setHistoryIndex(Math.max(next, -1));
      setInput(next >= 0 ? history[next] : "");
    }
  }

  function openFunction(fn: FunctionCode) {
    run(FUNCTIONS[fn].needsTicker && view.ticker ? `${view.ticker} ${fn}` : fn);
    inputRef.current?.focus();
  }

  return (
    <div className={styles.terminal}>
      {/* Miami at night: the still skyline is public/miami.svg; the moving
          parts are drawn on top in the same frame, so they stay lined up. */}
      <div className={styles.skyline} aria-hidden="true">
        <svg
          className={styles.skylineLive}
          viewBox="0 0 1600 360"
          preserveAspectRatio="xMidYMax slice"
        >
          <g className={styles.shimmer}>
            {SHIMMER.map(([x, y, w, c], i) => (
              <rect key={i} x={x} y={y} width={w} height={1.4} rx={0.7} fill={c} />
            ))}
          </g>
          <g className={styles.redLight}>
            <circle cx={794} cy={22} r={7} fill="#ff2a3d" opacity={0.3} />
            <circle cx={794} cy={22} r={2.4} fill="#ff4a5a" />
          </g>
          <Palm className={styles.palmLeft} x={232} scale={1.55} />
          <Palm className={styles.palmRight} x={1352} scale={1.4} flip />
        </svg>
      </div>
      <div className={styles.sign} aria-hidden="true">
        {"NIGHT".split("").map((c, i) => (
          <span key={`n${i}`}>{c}</span>
        ))}
        <i className={styles.signRule} />
        {"DESK".split("").map((c, i) => (
          <span key={`d${i}`}>{c}</span>
        ))}
      </div>
      {/* Top bar like 1000xStocks: the name, then the functions as a menu. */}
      <header className={styles.topBar}>
        <div className={styles.brand}>NIGHTDESK</div>
        <nav className={styles.navMenu} aria-label="Functions">
          {Object.values(FUNCTIONS).map((f) => (
            <button
              key={f.code}
              className={`${styles.navItem} ${view.fn === f.code ? styles.navItemActive : ""}`}
              onClick={() => openFunction(f.code)}
              title={`${f.name}: ${f.description}`}
            >
              <span className={styles.navCode}>{f.code}</span>
              <span className={styles.navName}>{f.name}</span>
            </button>
          ))}
        </nav>
      </header>

      <TickerTape onOpen={run} />

      <div className={styles.commandBar}>
        <span className={styles.prompt}>&gt;</span>
        <input
          ref={inputRef}
          className={styles.commandInput}
          data-command-bar
          value={input}
          onChange={(e) => {
            const text = e.target.value.toUpperCase();
            setInput(text);
            setHistoryIndex(-1);
            setPicked(null);
            if (!text) setSuggestions({ query: "", list: [] });
          }}
          onKeyDown={onKeyDown}
          placeholder="e.g. AAPL DES"
          spellCheck={false}
          autoComplete="off"
          aria-label="Command"
        />
        <button className={styles.goButton} onClick={() => run(input)}>
          GO
        </button>

        {shownSuggestions.length > 0 && (
          <ul className={styles.suggestions} aria-label="Ticker suggestions">
            {shownSuggestions.map((sug, i) => (
              <li key={sug.symbol}>
                <button
                  className={`${styles.suggestion} ${i === pickedIndex ? styles.suggestionActive : ""}`}
                  aria-current={i === pickedIndex || undefined}
                  onMouseDown={(e) => e.preventDefault()}
                  // Moving the mouse over a row picks it, like ↑/↓.
                  onMouseMove={() => sug.symbol !== picked && setPicked(sug.symbol)}
                  onClick={() => {
                    run(sug.symbol);
                    inputRef.current?.focus();
                  }}
                >
                  <span className={styles.accent}>{sug.symbol}</span>
                  <span className={styles.dim}>{sug.name}</span>
                  {i === Math.max(pickedIndex, 0) && <span className={styles.suggestionKey}>TAB</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={styles.messageRow}>
        <div
          className={`${styles.message} ${message.error ? styles.down : styles.dim}`}
          role="status"
        >
          {message.text}
        </div>
        <div className={styles.loaded}>
          {view.ticker ? (
            <LoadedTicker ticker={view.ticker} />
          ) : (
            <span className={styles.dim}>NO SECURITY LOADED</span>
          )}
        </div>
        <Clock />
      </div>

      <EarningsAlerts onOpen={run} />

      {/* One panel only: the 2- and 4-panel layouts were taken out. */}
      <main ref={mainRef} className={styles.panel}>
        <PanelScreen view={view} onOpen={run} active />
      </main>

    </div>
  );
}

/** One panel's screen, faded in whenever it changes. */
function PanelScreen({
  view,
  onOpen,
  active,
}: {
  view: PanelView;
  onOpen: (command: string) => void;
  active: boolean;
}) {
  return (
    <div key={`${view.fn}-${view.ticker}`} className={styles.screenEnter}>
      {view.fn === null && <HomeScreen onOpen={onOpen} />}
      {view.fn === "DES" && view.ticker && !isCrypto(view.ticker) && <StockScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "DES" && view.ticker && isCrypto(view.ticker) && <CryptoScreen ticker={view.ticker} />}
      {view.fn === "FA" && view.ticker && <FaScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "EXP" && view.ticker && <ExpScreen ticker={view.ticker} active={active} />}
      {view.fn === "CH" && view.ticker && <ChartsScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "COMP" && <CompareScreen key={view.ticker ?? ""} ticker={view.ticker} />}
      {view.fn === "PROJ" && view.ticker && <ProjScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "NOTES" && view.ticker && <NotesScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "W" && <WatchlistScreen onOpen={onOpen} />}
      {view.fn === "PORT" && <PortScreen onOpen={onOpen} />}
      {view.fn === "MKT" && <MktScreen onOpen={onOpen} />}
    </div>
  );
}
