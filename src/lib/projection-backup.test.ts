import { describe, expect, it } from "vitest";
import { emptyInputs, parseSaved, type SavedProjection } from "./projection";
import { backupFileName, makeBackup, mergeBackup, readBackup } from "./projection-backup";

const projection = (savedAt: string, growth: string): SavedProjection => ({
  inputs: { ...emptyInputs(), revGrowth: [growth, "", "", ""] },
  savedAt,
  firstYear: 2026,
});
const old = projection("2026-12-01T00:00:00.000Z", "10");
const recent = projection("2026-12-20T00:00:00.000Z", "20");
const now = new Date(2026, 11, 28, 14);

describe("projection backup", () => {
  it("brings everything back after the browser is cleared", () => {
    const saved = { AMD: old, "BRK.B": recent };
    const backup = readBackup(makeBackup(saved, now));
    const result = mergeBackup(parseSaved(null), backup!);
    expect(result).toEqual({ all: saved, restored: ["AMD", "BRK.B"], kept: [] });
    expect(parseSaved(JSON.stringify(result.all))).toEqual(saved);
  });

  it("never deletes, and the one saved last wins", () => {
    const result = mergeBackup({ AMD: recent, CELH: old, ORCL: old }, { AMD: old, ORCL: recent });
    expect(result.all).toEqual({ AMD: recent, CELH: old, ORCL: recent });
    expect(result.restored).toEqual(["ORCL"]);
    expect(result.kept).toEqual(["AMD"]);
  });

  it("refuses files that aren't a backup and skips broken entries", () => {
    expect(readBackup("not json")).toBeNull();
    expect(readBackup("null")).toBeNull();
    expect(readBackup(JSON.stringify({ AMD: old }))).toBeNull();
    expect(readBackup(makeBackup({}, now))).toBeNull();
    const mixed = { AMD: old, ORCL: { inputs: {} }, "not a ticker": old, ELF: { ...old, savedAt: "?" } };
    expect(readBackup(makeBackup(mixed as never, now))).toEqual({ AMD: old });
  });

  it("dates the file name", () => {
    expect(backupFileName(now)).toBe("nightdesk-projections-2026-12-28.json");
  });
});
