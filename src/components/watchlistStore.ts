"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_WATCHLIST, addTicker, parseWatchlist, removeTicker } from "@/lib/watchlist";

// The watchlist lives in this browser's storage, so it survives reloads
// without an account. Other tabs pick up changes too.

const KEY = "nightdesk.watchlist";
const EVENT = "nightdesk-watchlist";

let cachedRaw: string | null | undefined;
let cachedList: string[] = DEFAULT_WATCHLIST;

function read(): string[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedList = parseWatchlist(raw);
  }
  return cachedList;
}

function write(list: string[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useWatchlist(): string[] {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_WATCHLIST);
}

export function addToWatchlist(ticker: string) {
  write(addTicker(read(), ticker));
}

export function removeFromWatchlist(ticker: string) {
  write(removeTicker(read(), ticker));
}
