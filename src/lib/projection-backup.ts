// PROJ backup: saved projections as a file you keep, and putting them back.
//
// The file holds the projections exactly as the browser saves them, and
// parseSaved reads both, so a backup restores the same way an old save opens.

import { isTicker } from "./commands";
import { parseSaved, type SavedProjections } from "./projection";

const KIND = "nightdesk.projections";
const VERSION = 1;

/** The text of a backup file. */
export function makeBackup(saved: SavedProjections, now: Date): string {
  return JSON.stringify({ kind: KIND, version: VERSION, exportedAt: now.toISOString(), projections: saved }, null, 2);
}

/** "nightdesk-projections-2026-12-28.json", dated by the computer's own clock. */
export function backupFileName(now: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `nightdesk-projections-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/**
 * Reads a backup file. Returns null when it isn't one of ours, or holds no
 * projection that can be read.
 */
export function readBackup(text: string): SavedProjections | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const file = data as { kind?: unknown; projections?: unknown } | null;
  if (!file || file.kind !== KIND) return null;
  const good = Object.entries(parseSaved(JSON.stringify(file.projections ?? null))).filter(
    ([symbol, p]) => isTicker(symbol) && !Number.isNaN(Date.parse(p.savedAt)),
  );
  return good.length > 0 ? Object.fromEntries(good) : null;
}

export interface RestoreResult {
  all: SavedProjections;
  /** Tickers taken from the backup. */
  restored: string[];
  /** Tickers left alone: the browser's own save is newer than the backup's. */
  kept: string[];
}

/**
 * Adds a backup to what the browser has. Nothing is ever deleted; when both
 * have the same ticker, the one saved last wins.
 */
export function mergeBackup(current: SavedProjections, backup: SavedProjections): RestoreResult {
  const all = { ...current };
  const restored: string[] = [];
  const kept: string[] = [];
  for (const symbol of Object.keys(backup).sort()) {
    const mine = current[symbol];
    if (mine && Date.parse(mine.savedAt) > Date.parse(backup[symbol].savedAt)) {
      kept.push(symbol);
    } else {
      all[symbol] = backup[symbol];
      restored.push(symbol);
    }
  }
  return { all, restored, kept };
}
