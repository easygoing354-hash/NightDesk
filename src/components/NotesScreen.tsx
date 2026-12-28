"use client";

import { useState, type FormEvent } from "react";
import {
  EMPTY_DRAFT,
  GRADES,
  addEntry,
  canSave,
  editEntry,
  entriesFor,
  latestGrade,
  newDraftKey,
  noteSymbols,
  removeEntry,
  withDraft,
  type NoteDraft,
  type NoteEntry,
  type NotesState,
} from "@/lib/notes";
import { HOLDING_SYMBOLS } from "@/lib/portfolio";
import { updateNotes, useNotes } from "./notesStore";
import { ScreenTags } from "./ScreenParts";
import styles from "./Terminal.module.css";

const NAMES: Record<string, string> = {
  AMD: "AMD",
  ORCL: "Oracle",
  ELF: "e.l.f. Beauty",
  CELH: "Celsius",
};

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Green for A, aqua for B, amber for C, red for D and F. */
function gradeClass(grade: string): string {
  if (grade.startsWith("A")) return styles.gradeA;
  if (grade.startsWith("B")) return styles.gradeB;
  if (grade.startsWith("C")) return styles.gradeC;
  return grade ? styles.gradeD : styles.dim;
}

/** NOTES: your own grades and written notes for each holding. */
export function NotesScreen({ ticker, onOpen }: { ticker: string; onOpen: (command: string) => void }) {
  const notes = useNotes();
  const entries = entriesFor(notes, ticker);

  return (
    <div className={styles.screen}>
      <ScreenTags parts={[ticker, "NOTES", "Grades and notes"]} />

      <nav className={styles.noteTiles} aria-label="Stocks">
        {noteSymbols(notes, HOLDING_SYMBOLS, ticker).map((symbol) => (
          <Tile key={symbol} symbol={symbol} notes={notes} open={symbol === ticker} onOpen={onOpen} />
        ))}
      </nav>

      <EntryForm
        draftKey={newDraftKey(ticker)}
        title={`New entry for ${ticker}`}
        start={notes.drafts[newDraftKey(ticker)] ?? EMPTY_DRAFT}
        onSave={(draft) =>
          updateNotes((n) => addEntry(n, ticker, draft, crypto.randomUUID(), new Date().toISOString()))
        }
      />

      <h2 className={styles.sectionTitle}>Saved for {ticker}</h2>
      {entries.length === 0 && <p className={styles.dim}>Nothing saved yet.</p>}
      {entries.map((entry) =>
        // An entry with a draft is being edited.
        notes.drafts[entry.id] ? (
          <EntryForm
            key={entry.id}
            draftKey={entry.id}
            title={`Editing ${shortDate(entry.createdAt)}`}
            start={notes.drafts[entry.id]}
            onSave={(draft) => updateNotes((n) => editEntry(n, entry.id, draft, new Date().toISOString()))}
            onCancel={() => updateNotes((n) => withDraft(n, entry.id, null))}
          />
        ) : (
          <Entry key={entry.id} entry={entry} />
        ),
      )}

      <p className={styles.asOf}>Your own grades (A++ to F) and notes · saved only in this browser</p>
    </div>
  );
}

function Tile({
  symbol,
  notes,
  open,
  onOpen,
}: {
  symbol: string;
  notes: NotesState;
  open: boolean;
  onOpen: (command: string) => void;
}) {
  const latest = latestGrade(notes, symbol);
  const count = entriesFor(notes, symbol).length;
  return (
    <button
      type="button"
      className={`${styles.noteTile} ${open ? styles.noteTileOpen : ""}`}
      aria-current={open || undefined}
      onClick={() => onOpen(`${symbol} NOTES`)}
    >
      <span>
        <b>{symbol}</b>
        <span className={styles.noteTileSub}>
          {NAMES[symbol] && NAMES[symbol] !== symbol ? `${NAMES[symbol]} · ` : ""}
          {count === 0 ? "no entries" : count === 1 ? "1 entry" : `${count} entries`}
        </span>
      </span>
      <span className={`${styles.noteTileGrade} ${gradeClass(latest?.grade ?? "")}`} title="Latest grade">
        {latest?.grade ?? "—"}
      </span>
    </button>
  );
}

/** The boxes for a new entry or for changing a saved one. Typing is kept as a draft. */
function EntryForm({
  draftKey,
  title,
  start,
  onSave,
  onCancel,
}: {
  draftKey: string;
  title: string;
  start: NoteDraft;
  onSave: (draft: NoteDraft) => boolean;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(start);
  const [failed, setFailed] = useState(false);

  function change(part: Partial<NoteDraft>) {
    const next = { ...draft, ...part };
    setDraft(next);
    setFailed(!updateNotes((n) => withDraft(n, draftKey, next)));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSave(draft)) return;
    if (onSave(draft)) {
      setDraft(EMPTY_DRAFT);
      setFailed(false);
    } else {
      setFailed(true);
    }
  }

  return (
    <form className={styles.noteForm} onSubmit={submit} aria-label={title}>
      <div className={styles.noteFormTop}>
        <span className={styles.noteFormTitle}>{title}</span>
        <label>
          Grade{" "}
          <select value={draft.grade} onChange={(e) => change({ grade: e.target.value })}>
            <option value="">No grade</option>
            {GRADES.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <input
          value={draft.about}
          onChange={(e) => change({ about: e.target.value })}
          placeholder="What it's about, e.g. Q2 FY27 income statement"
          aria-label="What it's about"
          maxLength={100}
        />
      </div>
      <textarea
        value={draft.note}
        onChange={(e) => change({ note: e.target.value })}
        placeholder="Write your note here"
        aria-label="Note"
        rows={5}
      />
      <div className={styles.noteActions}>
        {failed && (
          <span className={styles.down} role="alert">
            This browser couldn&apos;t save it. Copy your text before leaving.
          </span>
        )}
        {onCancel && (
          <button type="button" className={styles.tab} onClick={onCancel}>
            CANCEL
          </button>
        )}
        <button type="submit" className={`${styles.tab} ${styles.noteSave}`} disabled={!canSave(draft)}>
          SAVE
        </button>
      </div>
    </form>
  );
}

function Entry({ entry }: { entry: NoteEntry }) {
  // Deleting takes two clicks, because it can't be undone.
  const [sure, setSure] = useState(false);
  const { id, grade, about, note } = entry;
  return (
    <article className={styles.noteEntry}>
      <span className={`${styles.noteGrade} ${gradeClass(grade)}`}>{grade || "—"}</span>
      <div className={styles.noteBody}>
        <div className={styles.noteAbout}>
          {about && <b>{about}</b>}
          <span className={styles.dim}>
            {shortDate(entry.createdAt)}
            {entry.editedAt && ` · edited ${shortDate(entry.editedAt)}`}
          </span>
        </div>
        {note && <p className={styles.noteText}>{note}</p>}
      </div>
      <div className={styles.noteActions}>
        <button
          type="button"
          className={styles.tab}
          onClick={() => updateNotes((n) => withDraft(n, id, { grade, about, note }))}
        >
          EDIT
        </button>
        <button
          type="button"
          className={`${styles.tab} ${sure ? styles.noteDelete : ""}`}
          onClick={() => (sure ? updateNotes((n) => removeEntry(n, id)) : setSure(true))}
          onBlur={() => setSure(false)}
        >
          {sure ? "REALLY DELETE?" : "DELETE"}
        </button>
      </div>
    </article>
  );
}
