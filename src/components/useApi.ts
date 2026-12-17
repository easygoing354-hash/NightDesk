"use client";

import { useEffect, useState } from "react";

export type ApiState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

/**
 * Loads JSON from one of NightDesk's own API routes, and optionally reloads it
 * every `refreshMs`. A failed reload keeps showing the last good data.
 */
export function useApi<T>(url: string | null, refreshMs?: number): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: "loading" });

  useEffect(() => {
    if (!url) return;
    let cancelled = false;

    async function load(first: boolean) {
      if (first) setState({ status: "loading" });
      try {
        const res = await fetch(url!);
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !body || (typeof body === "object" && "error" in body)) {
          if (first) {
            setState({ status: "error", message: body?.error ?? "Could not load the data." });
          }
          return;
        }
        setState({ status: "ready", data: body as T });
      } catch {
        if (!cancelled && first) {
          setState({ status: "error", message: "Live data needs the online version of NightDesk." });
        }
      }
    }

    load(true);
    const id = refreshMs ? setInterval(() => load(false), refreshMs) : undefined;
    return () => {
      cancelled = true;
      if (id) clearInterval(id);
    };
  }, [url, refreshMs]);

  return state;
}
