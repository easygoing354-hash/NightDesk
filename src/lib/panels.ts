// Several panels at once: the screen can show 1, 2 or 4 panels side by side.
// Each panel shows its own function and ticker; the command bar talks to the
// active one (the one with the gold border). Pure functions, so they can be tested.

import { FUNCTIONS, isTicker, type FunctionCode } from "./commands";

export type Layout = 1 | 2 | 4;
export const LAYOUTS: Layout[] = [1, 2, 4];

/** What a panel is showing. `null` function = home screen. */
export interface PanelView {
  fn: FunctionCode | null;
  ticker: string | null;
}

export interface PanelsState {
  layout: Layout;
  /** Which panel the command bar talks to (0 = first). */
  active: number;
  /** Always four panels; only the first `layout` are shown. */
  views: PanelView[];
}

export const DEFAULT_PANELS: PanelsState = {
  layout: 1,
  active: 0,
  views: [
    { fn: null, ticker: null },
    { fn: "PORT", ticker: null },
    { fn: "CH", ticker: "AMD" },
    { fn: "W", ticker: null },
  ],
};

function parseView(value: unknown, fallback: PanelView): PanelView {
  if (!value || typeof value !== "object") return fallback;
  const saved = value as Record<string, unknown>;
  const ticker = saved.ticker;
  // Removed or renamed functions: EQS (the old stock screener) became MKT,
  // GP (price chart) and the removed company news show the stock page, HELP shows home.
  const fn =
    saved.fn === "EQS" ? "MKT" : saved.fn === "GP" || saved.fn === "CN" ? "DES" : saved.fn === "HELP" ? null : saved.fn;
  const validFn = fn === null || (typeof fn === "string" && fn in FUNCTIONS);
  const validTicker = ticker === null || (typeof ticker === "string" && isTicker(ticker));
  if (!validFn || !validTicker) return fallback;
  const view = { fn: fn as FunctionCode | null, ticker: ticker as string | null };
  // A stock function needs a ticker.
  if (view.fn && FUNCTIONS[view.fn].needsTicker && !view.ticker) return fallback;
  return view;
}

/** Reads saved panels; anything broken or unknown falls back to the defaults. */
export function parsePanels(raw: string | null): PanelsState {
  if (!raw) return DEFAULT_PANELS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_PANELS;
  }
  if (!data || typeof data !== "object") return DEFAULT_PANELS;
  const { layout, active, views } = data as Record<string, unknown>;
  const validLayout = LAYOUTS.includes(layout as Layout) ? (layout as Layout) : 1;
  const validActive =
    typeof active === "number" && Number.isInteger(active) && active >= 0 && active < validLayout
      ? active
      : 0;
  const list = Array.isArray(views) ? views : [];
  return {
    layout: validLayout,
    active: validActive,
    views: DEFAULT_PANELS.views.map((fallback, i) => parseView(list[i], fallback)),
  };
}

/** Switches to 1, 2 or 4 panels, keeping the active panel inside the new layout. */
export function withLayout(state: PanelsState, layout: Layout): PanelsState {
  return { ...state, layout, active: state.active < layout ? state.active : 0 };
}

/** Changes what the active panel shows. */
export function withActiveView(state: PanelsState, view: PanelView): PanelsState {
  return { ...state, views: state.views.map((v, i) => (i === state.active ? view : v)) };
}
