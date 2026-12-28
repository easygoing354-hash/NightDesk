"use client";

import { useRef, useState, type ChangeEvent } from "react";
import type { SavedProjections } from "@/lib/projection";
import { backupFileName, makeBackup, mergeBackup, readBackup } from "@/lib/projection-backup";
import styles from "./Terminal.module.css";

const plural = (n: number) => `${n} projection${n === 1 ? "" : "s"}`;

/** Saves the projections to a file on the computer, and reads that file back. */
export function ProjBackup({
  load,
  store,
  onRestored,
}: {
  load: () => SavedProjections;
  store: (all: SavedProjections) => void;
  /** Called with everything now saved, and the tickers that came from the file. */
  onRestored: (all: SavedProjections, restored: string[]) => void;
}) {
  const [message, setMessage] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  function backUp() {
    const saved = load();
    const count = Object.keys(saved).length;
    if (count === 0) {
      setMessage("Nothing to back up yet. Save a projection first.");
      return;
    }
    const now = new Date();
    const url = URL.createObjectURL(new Blob([makeBackup(saved, now)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName(now);
    link.click();
    // Wait before letting go of the file, so the download has started.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage(`${plural(count)} sent to your Downloads folder as ${link.download}.`);
  }

  async function restore(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const backup = readBackup(await file.text());
      if (!backup) {
        setMessage("That file isn't a NightDesk projections backup. Nothing was changed.");
        return;
      }
      const { all, restored, kept } = mergeBackup(load(), backup);
      store(all);
      onRestored(all, restored);
      setMessage(
        [
          restored.length > 0 && `Restored ${restored.join(", ")}.`,
          kept.length > 0 && `Kept your newer save of ${kept.join(", ")}.`,
        ]
          .filter(Boolean)
          .join(" "),
      );
    } catch {
      setMessage("The backup couldn't be restored. Nothing was changed.");
    } finally {
      // So picking the same file again works.
      input.value = "";
    }
  }

  return (
    <>
      <div className={styles.projMenuTitle}>Backup file</div>
      <button type="button" className={styles.projMenuItem} onClick={backUp}>
        Back up to a file
      </button>
      <button type="button" className={styles.projMenuItem} onClick={() => picker.current?.click()}>
        Restore from a file
      </button>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label="Projections backup file"
        onChange={restore}
      />
      <p className={`${styles.dim} ${styles.projBackupNote}`} role="status">
        {message}
      </p>
    </>
  );
}
