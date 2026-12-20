import styles from "./Terminal.module.css";

/** Title line for a screen: "AAPL US · FA · FINANCIAL ANALYSIS". */
export function ScreenTags({ parts }: { parts: (string | null | undefined)[] }) {
  return <div className={styles.desTags}>{parts.filter(Boolean).join(" · ")}</div>;
}

export function LoadingPanel({ what }: { what: string }) {
  return (
    <div className={styles.screen}>
      <p className={styles.dim}>Loading {what}…</p>
    </div>
  );
}

export function ErrorPanel({ title, message }: { title: string; message: string }) {
  return (
    <div className={styles.screen}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <div className={styles.comingSoon}>
        <p className={styles.down}>{message}</p>
      </div>
    </div>
  );
}

/** Teal for up, red for down, grey for flat. */
export function directionClass(value: number | null | undefined): string {
  if (!value) return styles.dim;
  return value > 0 ? styles.up : styles.down;
}
