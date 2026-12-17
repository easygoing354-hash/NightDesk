import { describe, expect, it } from "vitest";
import { buildNews, timeAgo } from "./news";

const item = (id: number, datetime: number, headline: string) => ({
  id,
  datetime,
  headline,
  source: "Reuters",
  summary: " Text ",
  url: `https://example.com/${id}`,
});

describe("buildNews", () => {
  it("sorts newest first and drops repeats and blanks", () => {
    const news = buildNews("AAPL", [
      item(1, 100, "Old story"),
      item(2, 300, "New story"),
      item(3, 200, "new story "),
      item(4, 400, "  "),
    ]);
    expect(news.items.map((n) => n.id)).toEqual(["2", "1"]);
    expect(news.items[0].summary).toBe("Text");
    expect(news.items[0].time).toBe(new Date(300_000).toISOString());
  });

  it("keeps at most the limit", () => {
    const raw = Array.from({ length: 10 }, (_, i) => item(i, i, `Story ${i}`));
    expect(buildNews("AAPL", raw, 3).items).toHaveLength(3);
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  it("says how long ago", () => {
    expect(timeAgo("2026-12-17T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-12-17T11:55:00Z", now)).toBe("5m ago");
    expect(timeAgo("2026-12-17T09:00:00Z", now)).toBe("3h ago");
    expect(timeAgo("2026-12-15T12:00:00Z", now)).toBe("2d ago");
    expect(timeAgo("2026-11-01T12:00:00Z", now)).toBe("2026-11-01");
  });
});
