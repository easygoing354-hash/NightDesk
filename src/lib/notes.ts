// NOTES: your own grades and written notes for each stock, kept in this browser.
//
// A stock can have many entries (one per report, say). What you are typing is
// kept too, as a draft, so changing screens or reloading never loses it.
// Pure functions, so they can be tested.

/** Best to worst, the same scale as the /grade skill (A++ to F). */
export const GRADES = ["A++", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F"];

/** What you type in the boxes. */
export interface NoteDraft {
  /** One of GRADES, or "" for a note without a grade. */
  grade: string;
  /** What it is about, e.g. "Q2 FY27 income statement". */
  about: string;
  note: string;
}

export interface NoteEntry extends NoteDraft {
  id: string;
  symbol: string;
  /** ISO dates. `editedAt` is null until the entry is changed. */
  createdAt: string;
  editedAt: string | null;
}

export interface NotesState {
  entries: NoteEntry[];
  /** Unsaved typing: by entry id while editing, or by `newDraftKey` for a new entry. */
  drafts: Record<string, NoteDraft>;
}

export const EMPTY_NOTES: NotesState = { entries: [], drafts: {} };
export const EMPTY_DRAFT: NoteDraft = { grade: "", about: "", note: "" };

/** The draft of a new entry for a stock. */
export function newDraftKey(symbol: string): string {
  return `new:${symbol}`;
}

function parseDraft(value: unknown): NoteDraft | null {
  if (!value || typeof value !== "object") return null;
  const { grade, about, note } = value as Record<string, unknown>;
  return {
    grade: typeof grade === "string" && GRADES.includes(grade) ? grade : "",
    about: typeof about === "string" ? about : "",
    note: typeof note === "string" ? note : "",
  };
}

function isDate(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

/** Reads saved notes; broken entries are skipped, the rest are kept. */
export function parseNotes(raw: string | null): NotesState {
  if (!raw) return EMPTY_NOTES;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_NOTES;
  }
  if (!data || typeof data !== "object") return EMPTY_NOTES;
  const saved = data as Record<string, unknown>;

  const entries: NoteEntry[] = [];
  for (const value of Array.isArray(saved.entries) ? saved.entries : []) {
    const draft = parseDraft(value);
    if (!draft) continue;
    const { id, symbol, createdAt, editedAt } = value as Record<string, unknown>;
    if (typeof id !== "string" || typeof symbol !== "string" || !isDate(createdAt)) continue;
    entries.push({ ...draft, id, symbol, createdAt, editedAt: isDate(editedAt) ? editedAt : null });
  }

  const drafts: Record<string, NoteDraft> = {};
  if (saved.drafts && typeof saved.drafts === "object") {
    for (const [key, value] of Object.entries(saved.drafts)) {
      const draft = parseDraft(value);
      if (draft) drafts[key] = draft;
    }
  }
  return { entries, drafts };
}

/** An entry needs a grade or a note; the "about" line alone isn't enough. */
export function canSave(draft: NoteDraft): boolean {
  return draft.grade !== "" || draft.note.trim() !== "";
}

/** Keeps what is being typed; null drops it. */
export function withDraft(state: NotesState, key: string, draft: NoteDraft | null): NotesState {
  const drafts = { ...state.drafts };
  if (draft) drafts[key] = draft;
  else delete drafts[key];
  return { ...state, drafts };
}

function tidy(draft: NoteDraft): NoteDraft {
  return { grade: draft.grade, about: draft.about.trim(), note: draft.note.trim() };
}

/** Saves a new entry and clears its draft. */
export function addEntry(state: NotesState, symbol: string, draft: NoteDraft, id: string, now: string): NotesState {
  const entry: NoteEntry = { ...tidy(draft), id, symbol, createdAt: now, editedAt: null };
  return withDraft({ ...state, entries: [...state.entries, entry] }, newDraftKey(symbol), null);
}

/** Saves the changes to an entry and clears its draft. */
export function editEntry(state: NotesState, id: string, draft: NoteDraft, now: string): NotesState {
  const entries = state.entries.map((e) => (e.id === id ? { ...e, ...tidy(draft), editedAt: now } : e));
  return withDraft({ ...state, entries }, id, null);
}

export function removeEntry(state: NotesState, id: string): NotesState {
  return withDraft({ ...state, entries: state.entries.filter((e) => e.id !== id) }, id, null);
}

/** A stock's entries, newest first. */
export function entriesFor(state: NotesState, symbol: string): NoteEntry[] {
  return state.entries
    .filter((e) => e.symbol === symbol)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** The newest entry that has a grade, or null. */
export function latestGrade(state: NotesState, symbol: string): NoteEntry | null {
  return entriesFor(state, symbol).find((e) => e.grade) ?? null;
}

/** The stocks to show: the holdings, any other stock with notes, and the open one. */
export function noteSymbols(state: NotesState, holdings: string[], open: string): string[] {
  const others = state.entries.map((e) => e.symbol).sort();
  return [...new Set([...holdings, ...others, open])];
}
