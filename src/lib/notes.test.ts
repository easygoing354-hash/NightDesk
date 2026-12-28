import { describe, expect, it } from "vitest";
import {
  EMPTY_NOTES,
  addEntry,
  canSave,
  editEntry,
  entriesFor,
  latestGrade,
  newDraftKey,
  noteSymbols,
  parseNotes,
  removeEntry,
  withDraft,
} from "./notes";

const draft = (grade: string, note = "", about = "") => ({ grade, about, note });
const two = addEntry(
  addEntry(EMPTY_NOTES, "ORCL", draft("B+", "Debt is high", "Q1 FY27"), "1", "2026-09-10T12:00:00Z"),
  "ORCL",
  draft("", "Call notes"),
  "2",
  "2026-12-11T12:00:00Z",
);

describe("notes", () => {
  it("adds entries per stock, newest first, and reads them back", () => {
    const back = parseNotes(JSON.stringify(two));
    expect(back).toEqual(two);
    expect(entriesFor(back, "ORCL").map((e) => e.id)).toEqual(["2", "1"]);
    expect(entriesFor(back, "AMD")).toEqual([]);
  });

  it("shows the newest entry that has a grade", () => {
    expect(latestGrade(two, "ORCL")?.id).toBe("1");
    expect(latestGrade(two, "AMD")).toBeNull();
  });

  it("edits an entry without changing its date or the others", () => {
    const edited = editEntry(two, "1", draft("A-", " Better "), "2026-12-28T12:00:00Z");
    expect(edited.entries[0]).toMatchObject({
      grade: "A-",
      note: "Better",
      createdAt: "2026-09-10T12:00:00Z",
      editedAt: "2026-12-28T12:00:00Z",
    });
    expect(edited.entries[1]).toEqual(two.entries[1]);
  });

  it("keeps unsaved typing until it is saved or the entry is deleted", () => {
    const typing = withDraft(two, newDraftKey("ORCL"), draft("A", "half a tho"));
    expect(parseNotes(JSON.stringify(typing)).drafts).toEqual({ "new:ORCL": draft("A", "half a tho") });
    expect(addEntry(typing, "ORCL", draft("A"), "3", "2026-12-28T12:00:00Z").drafts).toEqual({});
    expect(removeEntry(withDraft(two, "1", draft("A")), "1")).toEqual({ entries: [two.entries[1]], drafts: {} });
  });

  it("needs a grade or a note to save", () => {
    expect(canSave(draft("A"))).toBe(true);
    expect(canSave(draft("", "text"))).toBe(true);
    expect(canSave(draft("", "  ", "Q2"))).toBe(false);
  });

  it("skips broken saved data but keeps the rest", () => {
    expect(parseNotes("not json")).toEqual(EMPTY_NOTES);
    expect(parseNotes("null")).toEqual(EMPTY_NOTES);
    const mixed = { entries: [null, { id: 5 }, two.entries[0], { ...two.entries[1], grade: "Z" }] };
    expect(parseNotes(JSON.stringify(mixed)).entries).toEqual(two.entries);
  });

  it("lists the holdings, then other stocks with notes, then the open one", () => {
    const more = addEntry(two, "MSFT", draft("A"), "4", "2026-12-28T12:00:00Z");
    expect(noteSymbols(more, ["AMD", "ORCL"], "TSLA")).toEqual(["AMD", "ORCL", "MSFT", "TSLA"]);
    expect(noteSymbols(more, ["AMD", "ORCL"], "AMD")).toEqual(["AMD", "ORCL", "MSFT"]);
  });
});
