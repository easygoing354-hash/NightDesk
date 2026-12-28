"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_NOTES, parseNotes, type NotesState } from "@/lib/notes";

// Grades and notes live in this browser's storage, like the watchlist and the
// projections. Other tabs pick up changes too.

const KEY = "nightdesk.notes";
const EVENT = "nightdesk-notes";

let cachedRaw: string | null | undefined;
let cachedNotes: NotesState = EMPTY_NOTES;

function read(): NotesState {
  const raw = localStorage.getItem(KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedNotes = parseNotes(raw);
  }
  return cachedNotes;
}

/** Changes the saved notes. False when the browser refused (storage full or blocked). */
export function updateNotes(change: (notes: NotesState) => NotesState): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(change(read())));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVENT));
  return true;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useNotes(): NotesState {
  return useSyncExternalStore(subscribe, read, () => EMPTY_NOTES);
}
