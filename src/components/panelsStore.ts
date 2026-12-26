"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_PANELS, parsePanels, type PanelsState } from "@/lib/panels";

// The panel layout lives in this browser's storage, so it survives reloads.

const KEY = "nightdesk.panels";
const EVENT = "nightdesk-panels";

let cachedRaw: string | null | undefined;
let cached: PanelsState = DEFAULT_PANELS;

function read(): PanelsState {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parsePanels(raw);
  }
  return cached;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** The saved panels right now, for use outside rendering. */
export const getPanels = read;

export function usePanels(): PanelsState {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PANELS);
}

export function updatePanels(change: (state: PanelsState) => PanelsState) {
  localStorage.setItem(KEY, JSON.stringify(change(read())));
  window.dispatchEvent(new Event(EVENT));
}
