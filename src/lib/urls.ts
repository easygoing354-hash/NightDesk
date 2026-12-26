// Each screen has its own address, e.g. /AMD/DES, /ORCL/FA or /MKT ("/" is home),
// so Vercel Web Analytics counts each screen as its own page view.
// next.config.ts serves the app at these addresses.

import { FUNCTIONS, isTicker, type FunctionCode } from "./commands";
import type { PanelView } from "./panels";

/** The address of a screen. */
export function viewPath({ fn, ticker }: PanelView): string {
  if (!fn) return "/";
  // W, PORT and MKT are not about one stock; COMP may start from one.
  if (ticker && (FUNCTIONS[fn].needsTicker || fn === "COMP")) return `/${ticker}/${fn}`;
  return `/${fn}`;
}

/**
 * The screen at an address, or null if it isn't one. `current` is the loaded
 * ticker, kept on screens whose address has none.
 */
export function viewFromPath(path: string, current: string | null): PanelView | null {
  const words = path.toUpperCase().split("/").filter(Boolean);
  if (words.length === 0) return { fn: null, ticker: current };
  if (words.length > 2) return null;
  const fn = words[words.length - 1];
  if (!(fn in FUNCTIONS)) return null;
  const code = fn as FunctionCode;
  if (words.length === 2) {
    const [ticker] = words;
    if (!isTicker(ticker) || !(FUNCTIONS[code].needsTicker || code === "COMP")) return null;
    return { fn: code, ticker };
  }
  if (FUNCTIONS[code].needsTicker) return null;
  return { fn: code, ticker: code === "COMP" ? null : current };
}
