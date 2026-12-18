"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  FUNCTIONS,
  parseCommand,
  type FunctionCode,
} from "@/lib/commands";
import { isCrypto } from "@/lib/crypto";
import { LAYOUTS, withActiveView, withLayout, type PanelView } from "@/lib/panels";
import type { Suggestion } from "@/lib/search";
import { Clock } from "./Clock";
import { CnScreen } from "./CnScreen";
import { CryptoScreen } from "./CryptoScreen";
import { EarningsAlerts } from "./EarningsAlerts";
import { StockScreen } from "./StockScreen";
import { FaScreen } from "./FaScreen";
import { GpScreen } from "./GpScreen";
import { MktScreen } from "./MktScreen";
import { ExpScreen } from "./ExpScreen";
import { PortScreen } from "./PortScreen";
import { ProjScreen } from "./ProjScreen";
import { ChartsScreen } from "./ChartsScreen";
import { CompareScreen } from "./CompareScreen";
import { HelpScreen, HomeScreen } from "./Screens";
import styles from "./Terminal.module.css";
import { TickerTape } from "./TickerTape";
import { WatchlistScreen } from "./WatchlistScreen";
import { updatePanels, usePanels } from "./panelsStore";
import { addToWatchlist } from "./watchlistStore";

const MAX_HISTORY = 50;

export function Terminal() {
  const panels = usePanels();
  const view = panels.views[panels.active];
  const setView = (next: PanelView) => updatePanels((p) => withActiveView(p, next));
  const multi = panels.layout > 1;
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean }>({
    text: "Ready. Type HELP for commands.",
    error: false,
  });
  const [history, setHistory] = useState<string[]>([]);
  // Position while scrolling through history with ↑/↓; -1 = not browsing.
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  // Ticker suggestions for what is being typed, e.g. "APP" → AAPL, APP, APPN.
  const [suggestions, setSuggestions] = useState<{ query: string; list: Suggestion[] }>({
    query: "",
    list: [],
  });
  const query = /^[A-Z][A-Z0-9.-]{0,9}$/.test(input) && !(input in FUNCTIONS) ? input : "";
  const shownSuggestions = query && suggestions.query === query ? suggestions.list : [];

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        const body = await res.json();
        if (Array.isArray(body?.suggestions)) {
          setSuggestions({ query, list: body.suggestions });
        }
      } catch {
        // Suggestions are a nice extra: ignore failures.
      }
    }, 250);
    return () => {
      clearTimeout(id);
      controller.abort();
    };
  }, [query]);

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

    const command = parseCommand(trimmed, view.ticker);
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
    if (e.key === "Enter") {
      run(input);
    } else if (e.key === "Tab" && shownSuggestions.length > 0) {
      // Tab completes the first suggestion.
      e.preventDefault();
      setInput(`${shownSuggestions[0].symbol} `);
    } else if (e.key === "Escape") {
      setInput("");
      setHistoryIndex(-1);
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
      <div className={styles.city} aria-hidden="true" />
      <div className={styles.rain} aria-hidden="true" />
      <div className={styles.beam} aria-hidden="true" />
      <div className={styles.aura} aria-hidden="true" />
      {/* Yume: NightDesk's own hologram, standing in the rainy street. */}
      <div className={styles.yume} aria-hidden="true" />
      <div className={styles.billboard} aria-hidden="true">
        {/* "NightDesk" in katakana, like the neon signs in a night city. */}
        {["ナ", "イ", "ト", "デ", "ス", "ク"].map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </div>
      <header className={styles.topBar}>
        <div className={styles.brand}>NIGHTDESK</div>
        <div className={styles.loaded}>
          {view.ticker ? (
            <>
              <span className={styles.ticker}>
                {view.ticker}
                {isCrypto(view.ticker) ? "" : " US"}
              </span>
              <span className={styles.dim}>{isCrypto(view.ticker) ? " · CRYPTO" : " · EQUITY"}</span>
            </>
          ) : (
            <span className={styles.dim}>NO SECURITY LOADED</span>
          )}
        </div>
        <Clock />
      </header>

      <TickerTape onOpen={run} />

      <div className={styles.commandBar}>
        <span className={styles.prompt}>&gt;</span>
        <input
          ref={inputRef}
          className={styles.commandInput}
          value={input}
          onChange={(e) => {
            setInput(e.target.value.toUpperCase());
            setHistoryIndex(-1);
          }}
          onKeyDown={onKeyDown}
          placeholder="e.g. AAPL DES"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="characters"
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
                  className={styles.suggestion}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    run(sug.symbol);
                    inputRef.current?.focus();
                  }}
                >
                  <span className={styles.accent}>{sug.symbol}</span>
                  <span className={styles.dim}>{sug.name}</span>
                  {i === 0 && <span className={styles.suggestionKey}>TAB</span>}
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
        <div className={styles.layoutPicker} role="group" aria-label="Number of panels">
          <span className={styles.dim}>PANELS</span>
          {LAYOUTS.map((n) => (
            <button
              key={n}
              className={`${styles.layoutButton} ${panels.layout === n ? styles.layoutButtonActive : ""}`}
              aria-pressed={panels.layout === n}
              onClick={() => {
                updatePanels((p) => withLayout(p, n));
                inputRef.current?.focus();
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <EarningsAlerts onOpen={run} />

      <main className={`${styles.panel} ${multi ? styles.panelMulti : ""}`}>
        {multi ? (
          <div className={`${styles.panelGrid} ${panels.layout === 4 ? styles.layout4 : styles.layout2}`}>
            {panels.views.slice(0, panels.layout).map((v, i) => (
              <section
                key={i}
                className={`${styles.pane} ${i === panels.active ? styles.paneActive : ""}`}
                // Clicking a panel makes it the one the command bar talks to.
                onMouseDown={() => {
                  if (i !== panels.active) updatePanels((p) => ({ ...p, active: i }));
                }}
                aria-label={`Panel ${i + 1}`}
              >
                <div className={styles.paneLabel}>
                  {i + 1} · {v.fn ? `${FUNCTIONS[v.fn].needsTicker ? `${v.ticker} ` : ""}${v.fn}` : "HOME"}
                  {i === panels.active && <span className={styles.accent}> · ACTIVE</span>}
                </div>
                <PanelScreen view={v} onOpen={run} />
              </section>
            ))}
          </div>
        ) : (
          <PanelScreen view={view} onOpen={run} />
        )}
      </main>

      <nav className={styles.functionStrip} aria-label="Functions">
        {Object.values(FUNCTIONS).map((f) => (
          <button
            key={f.code}
            className={`${styles.functionKey} ${view.fn === f.code ? styles.functionKeyActive : ""}`}
            onClick={() => openFunction(f.code)}
            title={f.description}
          >
            <span className={styles.functionCode}>{f.code}</span>
            <span className={styles.functionName}>{f.name}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/** One panel's screen, faded in whenever it changes. */
function PanelScreen({ view, onOpen }: { view: PanelView; onOpen: (command: string) => void }) {
  return (
    <div key={`${view.fn}-${view.ticker}`} className={styles.screenEnter}>
      {view.fn === null && <HomeScreen onOpen={onOpen} />}
      {view.fn === "HELP" && <HelpScreen />}
      {view.fn === "DES" && view.ticker && !isCrypto(view.ticker) && <StockScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "DES" && view.ticker && isCrypto(view.ticker) && <CryptoScreen ticker={view.ticker} />}
      {view.fn === "GP" && view.ticker && <GpScreen ticker={view.ticker} />}
      {view.fn === "FA" && view.ticker && <FaScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "CN" && view.ticker && <CnScreen ticker={view.ticker} />}
      {view.fn === "EXP" && view.ticker && <ExpScreen ticker={view.ticker} />}
      {view.fn === "CH" && view.ticker && <ChartsScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "COMP" && <CompareScreen key={view.ticker ?? ""} ticker={view.ticker} />}
      {view.fn === "PROJ" && view.ticker && <ProjScreen ticker={view.ticker} onOpen={onOpen} />}
      {view.fn === "W" && <WatchlistScreen onOpen={onOpen} />}
      {view.fn === "PORT" && <PortScreen onOpen={onOpen} />}
      {view.fn === "MKT" && <MktScreen onOpen={onOpen} />}
    </div>
  );
}
