"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  FUNCTIONS,
  parseCommand,
  type FunctionCode,
} from "@/lib/commands";
import { Clock } from "./Clock";
import { DesScreen } from "./DesScreen";
import { ComingSoonScreen, HelpScreen, HomeScreen } from "./Screens";
import styles from "./Terminal.module.css";

/** What the main panel is showing. `null` function = home screen. */
interface View {
  fn: FunctionCode | null;
  ticker: string | null;
}

const MAX_HISTORY = 50;

export function Terminal() {
  const [view, setView] = useState<View>({ fn: null, ticker: null });
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<{ text: string; error: boolean }>({
    text: "Ready. Type HELP for commands.",
    error: false,
  });
  const [history, setHistory] = useState<string[]>([]);
  // Position while scrolling through history with ↑/↓; -1 = not browsing.
  const [historyIndex, setHistoryIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);

  // Typing anywhere on the page goes to the command bar.
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      const input = inputRef.current;
      if (!input || document.activeElement === input) return;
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
      <div className={styles.beam} aria-hidden="true" />
      <div className={styles.aura} aria-hidden="true" />
      <header className={styles.topBar}>
        <div className={styles.brand}>NIGHTDESK</div>
        <div className={styles.loaded}>
          {view.ticker ? (
            <>
              <span className={styles.ticker}>{view.ticker} US</span>
              <span className={styles.dim}> · EQUITY</span>
            </>
          ) : (
            <span className={styles.dim}>NO SECURITY LOADED</span>
          )}
        </div>
        <Clock />
      </header>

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
      </div>

      <div
        className={`${styles.message} ${message.error ? styles.down : styles.dim}`}
        role="status"
      >
        {message.text}
      </div>

      <main className={styles.panel}>
        {view.fn === null && <HomeScreen />}
        {view.fn === "HELP" && <HelpScreen />}
        {view.fn === "DES" && view.ticker && <DesScreen ticker={view.ticker} />}
        {view.fn !== null && view.fn !== "HELP" && view.fn !== "DES" && (
          <ComingSoonScreen fn={view.fn} ticker={view.ticker} />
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
