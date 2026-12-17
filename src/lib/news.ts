// Company news for the CN screen, in NightDesk's own shape.
// Shared by the server (which builds it) and the browser (which shows it).

export interface NewsItem {
  id: string;
  headline: string;
  source: string;
  summary: string;
  url: string;
  /** ISO time. */
  time: string;
}

export interface NewsData {
  symbol: string;
  items: NewsItem[];
}

interface RawNews {
  id: number;
  datetime: number;
  headline: string;
  source?: string;
  summary?: string;
  url: string;
}

/** Newest first, without repeats or empty headlines, at most `limit` items. */
export function buildNews(symbol: string, raw: RawNews[], limit = 40): NewsData {
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const n of [...raw].sort((a, b) => b.datetime - a.datetime)) {
    const headline = n.headline?.trim();
    const key = headline?.toLowerCase();
    if (!headline || !key || !n.url || seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: String(n.id),
      headline,
      source: n.source?.trim() || "—",
      summary: (n.summary ?? "").trim(),
      url: n.url,
      time: new Date(n.datetime * 1000).toISOString(),
    });
    if (items.length >= limit) break;
  }
  return { symbol, items };
}

/** "5m ago", "3h ago", "2d ago" or a date for anything older than a week. */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return iso.slice(0, 10);
}
