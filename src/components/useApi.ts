"use client";

import { useEffect, useState } from "react";

/** One finished request: whether the server said OK, and its JSON (or null). */
interface Answer {
  ok: boolean;
  body: unknown;
}

// Requests started in the last few seconds, by URL, so two parts of the page asking
// for the same thing (e.g. the top bar and the stock page both loading /api/des)
// share one request instead of each making their own.
const SHARE_MS = 5_000;
const recent = new Map<string, { at: number; answer: Promise<Answer> }>();

function sharedFetch(url: string): Promise<Answer> {
  const now = Date.now();
  for (const [key, entry] of recent) if (now - entry.at > SHARE_MS) recent.delete(key);
  const hit = recent.get(url);
  if (hit) return hit.answer;
  const answer = fetch(url).then(async (res) => ({
    ok: res.ok,
    body: await res.json().catch(() => null),
  }));
  recent.set(url, { at: now, answer });
  // A failed request is not shared, so the next try asks again.
  answer.catch(() => recent.delete(url));
  return answer;
}

export type ApiState<T> =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; data: T };

/**
 * Loads JSON from one of NightDesk's own API routes, and optionally reloads it
 * every `refreshMs`. A failed reload keeps showing the last good data. Components
 * asking for the same URL within a few seconds share one request.
 */
export function useApi<T>(url: string | null, refreshMs?: number): ApiState<T> {
  const [state, setState] = useState<ApiState<T>>({ status: "loading" });

  useEffect(() => {
    if (!url) return;
    let cancelled = false;

    async function load(first: boolean) {
      if (first) setState({ status: "loading" });
      try {
        const { ok, body } = await sharedFetch(url!);
        if (cancelled) return;
        if (!ok || !body || (typeof body === "object" && "error" in body)) {
          if (first) {
            const message = (body as { error?: string } | null)?.error;
            setState({ status: "error", message: message ?? "Could not load the data." });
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
