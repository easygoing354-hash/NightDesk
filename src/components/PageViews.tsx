"use client";

import { Analytics } from "@vercel/analytics/next";
import { usePathname } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";

// Vercel Web Analytics: page views only. It waits until the terminal has put the
// shown screen's address in the URL, so opening "/" isn't counted twice.

let ready = false;
const listeners = new Set<() => void>();

/** Called by the terminal once the address matches the screen it opened on. */
export function startPageViews() {
  ready = true;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

function Counter() {
  const isReady = useSyncExternalStore(subscribe, () => ready, () => false);
  const pathname = usePathname();
  const [started, setStarted] = useState(false);
  // Next.js updates its pathname a moment after the address bar changes.
  if (!started && isReady && pathname === window.location.pathname) setStarted(true);
  return started ? <Analytics /> : null;
}

export function PageViews() {
  return (
    <Suspense fallback={null}>
      <Counter />
    </Suspense>
  );
}
