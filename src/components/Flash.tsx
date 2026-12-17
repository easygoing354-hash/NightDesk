"use client";

import { useState, type ReactNode } from "react";
import styles from "./Terminal.module.css";

/**
 * Shows `children` and briefly glows green when `value` goes up, red when it
 * goes down, like a trading screen. Nothing happens on the first showing.
 */
export function Flash({
  value,
  children,
  className,
}: {
  value: number | null | undefined;
  children: ReactNode;
  className?: string;
}) {
  const [last, setLast] = useState(value);
  const [flash, setFlash] = useState<{ dir: "up" | "down"; n: number } | null>(null);

  // Comparing with the last value while rendering (React's recommended way
  // to react to a changed prop without an extra render pass).
  if (value !== last) {
    setLast(value);
    if (value != null && last != null && value !== last) {
      setFlash({ dir: value > last ? "up" : "down", n: (flash?.n ?? 0) + 1 });
    }
  }

  return (
    <span
      // A new key restarts the glow animation on every change.
      key={flash?.n ?? 0}
      className={`${className ?? ""} ${flash ? (flash.dir === "up" ? styles.flashUp : styles.flashDown) : ""}`}
    >
      {children}
    </span>
  );
}
