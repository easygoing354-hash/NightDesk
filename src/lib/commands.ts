// The command language of NightDesk.
//
// You type things like "AAPL DES" or "MSFT FA" into the command bar.
// This file turns that text into a structured command the screen can act on.

import { isCrypto } from "./crypto";
import { HOLDING_SYMBOLS } from "./portfolio";

export type FunctionCode = "DES" | "FA" | "W" | "PORT" | "MKT" | "EXP" | "PROJ" | "CH" | "COMP" | "NOTES";

export interface FunctionInfo {
  code: FunctionCode;
  name: string;
  description: string;
  /** Whether this function is about a single stock (needs a ticker). */
  needsTicker: boolean;
}

export const FUNCTIONS: Record<FunctionCode, FunctionInfo> = {
  DES: {
    code: "DES",
    name: "Stock page",
    description: "Price chart, key stats, EPS results, income statement flow, insider trades",
    needsTicker: true,
  },
  FA: {
    code: "FA",
    name: "Financial Analysis",
    description: "Income statement, balance sheet, cash flow",
    needsTicker: true,
  },
  EXP: {
    code: "EXP",
    name: "Earnings Presentation",
    description: "The latest earnings report as a slideshow you click through",
    needsTicker: true,
  },
  CH: {
    code: "CH",
    name: "Charts",
    description: "Five years of quarterly charts: revenue, margins, cash flow, debt, P/E, returns",
    needsTicker: true,
  },
  COMP: {
    code: "COMP",
    name: "Compare",
    description: "Up to three stocks side by side: P/E, growth, margins, returns, yields",
    needsTicker: false,
  },
  PROJ: {
    code: "PROJ",
    name: "Projection",
    description: "Project the share price to five years out from your own growth and P/E guesses",
    needsTicker: true,
  },
  NOTES: {
    code: "NOTES",
    name: "Grades",
    description: "Your own grades and written notes for each holding",
    needsTicker: true,
  },
  W: {
    code: "W",
    name: "Watchlist",
    description: "Your saved tickers with live prices. TICKER W adds one",
    needsTicker: false,
  },
  PORT: {
    code: "PORT",
    name: "Portfolio",
    description: "Your TFSA as a pie chart, with live prices",
    needsTicker: false,
  },
  MKT: {
    code: "MKT",
    name: "Market",
    description: "Indices, big ETFs, sectors and today's biggest movers",
    needsTicker: false,
  },
};

/**
 * The function used when you type a ticker alone, e.g. "AAPL", from a screen
 * that isn't about one stock (home, W, PORT, MKT…). On a stock screen
 * (PROJ, CH, FA…) a ticker alone keeps that screen instead.
 */
export const DEFAULT_FUNCTION: FunctionCode = "DES";

export type Command =
  | {
      kind: "function";
      fn: FunctionCode;
      ticker: string | null;
      /** True when the ticker was typed in this command (not carried over). */
      typedTicker: boolean;
    }
  | { kind: "home" }
  | { kind: "error"; message: string };

// Tickers: 1–10 characters, letters/digits, may contain "." or "-" (e.g. BRK.B, RDS-A).
const TICKER_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;

const ALIASES: Record<string, FunctionCode> = {
  // The stock screener EQS became MKT.
  EQS: "MKT",
  CHARTS: "CH",
  COMPARE: "COMP",
  STOCK: "DES",
  GRADES: "NOTES",
  // Company news was removed: its old command opens the stock page.
  CN: "DES",
};

/** Removed functions: typing one says where its screen went. */
const REMOVED: Record<string, (ticker: string) => string> = {
  GP: (ticker) => `GP was removed. The price chart is on the stock page: ${ticker} DES`,
};

function toFunctionCode(word: string): FunctionCode | null {
  if (word in FUNCTIONS) return word as FunctionCode;
  if (word in ALIASES) return ALIASES[word];
  return null;
}

export function isTicker(word: string): boolean {
  return TICKER_PATTERN.test(word);
}

/**
 * Parse what was typed in the command bar.
 *
 * @param input         Raw text, any case.
 * @param currentTicker The ticker already loaded, used when you type a
 *                      function alone (e.g. "FA" after looking at AAPL).
 * @param currentFn     The screen being shown (null = home). A ticker typed
 *                      alone keeps it when it is about one stock, e.g. "MSFT"
 *                      on AAPL PROJ opens MSFT PROJ.
 */
export function parseCommand(
  input: string,
  currentTicker: string | null,
  currentFn: FunctionCode | null = null,
): Command {
  const words = input.trim().toUpperCase().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return { kind: "error", message: "Type a ticker, e.g. AAPL DES" };
  }

  if (words.length === 1 && (words[0] === "HOME" || words[0] === "MENU")) {
    return { kind: "home" };
  }

  if (words.length > 2) {
    return {
      kind: "error",
      message: `Too many words. Use TICKER FUNCTION, e.g. AAPL DES`,
    };
  }

  // A removed function, e.g. "AAPL GP" or "GP".
  const removed = words.find((w) => w in REMOVED);
  if (removed) {
    const other = words.find((w) => w !== removed);
    const ticker = other && isTicker(other) ? other : (currentTicker ?? "AAPL");
    return { kind: "error", message: REMOVED[removed](ticker) };
  }

  // One word: either a function ("FA") or a ticker ("AAPL").
  if (words.length === 1) {
    const [word] = words;
    const fn = toFunctionCode(word);
    if (fn) {
      return withTicker(fn, currentTicker, false);
    }
    if (isTicker(word)) {
      return { kind: "function", fn: bareTickerFunction(currentFn, word), ticker: word, typedTicker: true };
    }
    return { kind: "error", message: `Unknown command: ${word}` };
  }

  // Two words: "TICKER FUNCTION". Also accept "FUNCTION TICKER".
  const [first, second] = words;
  const secondFn = toFunctionCode(second);
  const firstFn = toFunctionCode(first);

  if (secondFn && isTicker(first) && !firstFn) {
    return withTicker(secondFn, first, true);
  }
  if (firstFn && isTicker(second) && !secondFn) {
    return withTicker(firstFn, second, true);
  }
  if (!secondFn && isTicker(first) && !firstFn) {
    return { kind: "error", message: `Unknown function: ${second}, e.g. ${first} DES` };
  }
  return { kind: "error", message: `Could not understand "${input.trim()}"` };
}

/** Where a ticker typed alone goes: the current stock screen, else DES. */
function bareTickerFunction(currentFn: FunctionCode | null, ticker: string): FunctionCode {
  // Bitcoin and Ethereum only have the DES card.
  if (isCrypto(ticker)) return DEFAULT_FUNCTION;
  if (currentFn && FUNCTIONS[currentFn].needsTicker) return currentFn;
  return DEFAULT_FUNCTION;
}

function withTicker(fn: FunctionCode, ticker: string | null, typedTicker: boolean): Command {
  const info = FUNCTIONS[fn];
  if (!info.needsTicker) {
    return { kind: "function", fn, ticker, typedTicker };
  }
  if (!ticker && fn === "NOTES") {
    // NOTES lists every holding, so it opens without a ticker too, on the first one.
    return { kind: "function", fn, ticker: HOLDING_SYMBOLS[0], typedTicker };
  }
  if (!ticker) {
    return {
      kind: "error",
      message: `${fn} needs a ticker, e.g. AAPL ${fn}`,
    };
  }
  return { kind: "function", fn, ticker, typedTicker };
}
