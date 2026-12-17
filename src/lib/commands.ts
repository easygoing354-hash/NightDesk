// The command language of NightDesk.
//
// You type things like "AAPL DES" or "MSFT GP" into the command bar.
// This file turns that text into a structured command the screen can act on.

export type FunctionCode = "DES" | "GP" | "FA" | "CN" | "W" | "HELP";

export interface FunctionInfo {
  code: FunctionCode;
  name: string;
  description: string;
  /** Whether this function is about a single stock (needs a ticker). */
  needsTicker: boolean;
  /** Roadmap phase in which this function gets built. */
  phase: number;
}

export const FUNCTIONS: Record<FunctionCode, FunctionInfo> = {
  DES: {
    code: "DES",
    name: "Description",
    description: "Price, market cap, sector and company profile",
    needsTicker: true,
    phase: 0,
  },
  GP: {
    code: "GP",
    name: "Graph Price",
    description: "Price chart: 1D, 1M, 1Y, 5Y",
    needsTicker: true,
    phase: 2,
  },
  FA: {
    code: "FA",
    name: "Financial Analysis",
    description: "Income statement, balance sheet, cash flow",
    needsTicker: true,
    phase: 3,
  },
  CN: {
    code: "CN",
    name: "Company News",
    description: "Latest headlines for the company",
    needsTicker: true,
    phase: 4,
  },
  W: {
    code: "W",
    name: "Watchlist",
    description: "Your saved tickers with live prices",
    needsTicker: false,
    phase: 5,
  },
  HELP: {
    code: "HELP",
    name: "Help",
    description: "List every command",
    needsTicker: false,
    phase: 0,
  },
};

/** The function used when you type a ticker alone, e.g. "AAPL". */
export const DEFAULT_FUNCTION: FunctionCode = "DES";

export type Command =
  | { kind: "function"; fn: FunctionCode; ticker: string | null }
  | { kind: "home" }
  | { kind: "error"; message: string };

// Tickers: 1–10 characters, letters/digits, may contain "." or "-" (e.g. BRK.B, RDS-A).
const TICKER_PATTERN = /^[A-Z][A-Z0-9.-]{0,9}$/;

const ALIASES: Record<string, FunctionCode> = {
  "?": "HELP",
  H: "HELP",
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
 *                      function alone (e.g. "GP" after looking at AAPL).
 */
export function parseCommand(
  input: string,
  currentTicker: string | null,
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

  // One word: either a function ("GP") or a ticker ("AAPL").
  if (words.length === 1) {
    const [word] = words;
    const fn = toFunctionCode(word);
    if (fn) {
      return withTicker(fn, currentTicker);
    }
    if (isTicker(word)) {
      return { kind: "function", fn: DEFAULT_FUNCTION, ticker: word };
    }
    return { kind: "error", message: `Unknown command: ${word}` };
  }

  // Two words: "TICKER FUNCTION". Also accept "FUNCTION TICKER".
  const [first, second] = words;
  const secondFn = toFunctionCode(second);
  const firstFn = toFunctionCode(first);

  if (secondFn && isTicker(first) && !firstFn) {
    return withTicker(secondFn, first);
  }
  if (firstFn && isTicker(second) && !secondFn) {
    return withTicker(firstFn, second);
  }
  if (!secondFn && isTicker(first) && !firstFn) {
    return { kind: "error", message: `Unknown function: ${second}. Type HELP` };
  }
  return { kind: "error", message: `Could not understand "${input.trim()}"` };
}

function withTicker(fn: FunctionCode, ticker: string | null): Command {
  const info = FUNCTIONS[fn];
  if (!info.needsTicker) {
    return { kind: "function", fn, ticker };
  }
  if (!ticker) {
    return {
      kind: "error",
      message: `${fn} needs a ticker, e.g. AAPL ${fn}`,
    };
  }
  return { kind: "function", fn, ticker };
}
