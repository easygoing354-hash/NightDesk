import { describe, expect, it } from "vitest";
import {
  buildCompanyNews,
  buildNews,
  companyNames,
  firstSentence,
  freeSource,
  isAboutCompany,
  parseYahooRss,
  timeAgo,
  type RawNews,
} from "./news";

const NOW = Date.parse("2026-12-20T12:00:00Z") / 1000;
const HOUR = 3600;

// Shaped like Finnhub's /company-news answers (links go through finnhub.io).
const finnhub = (id: number, hoursAgo: number, headline: string, source: string, extra: Partial<RawNews> = {}) => ({
  id,
  datetime: NOW - hoursAgo * HOUR,
  headline,
  source,
  summary: "",
  related: "AMD",
  url: `https://finnhub.io/api/news?id=${id}`,
  ...extra,
});

describe("CN: only free articles about the company", () => {
  const amd = (raw: RawNews[]) => buildCompanyNews("AMD", "Advanced Micro Devices Inc", raw, NOW);

  it("drops a market roundup that mentions AMD", () => {
    const news = amd([
      finnhub(1, 2, "Stocks to watch this week: AMD, Nike, FedEx and Micron", "Yahoo", { related: "AMD" }),
      finnhub(2, 3, "Dow, S&P 500 futures slip as chip stocks including AMD fall", "CNBC"),
      finnhub(3, 4, "Biggest gainers today: Advanced Micro Devices leads chipmakers", "Benzinga"),
      finnhub(4, 5, "Zacks Industry Outlook Highlights NVIDIA, AMD, Intel and Qualcomm", "Yahoo"),
    ]);
    expect(news.items).toEqual([]);
  });

  it("keeps an AMD headline from Yahoo", () => {
    const news = amd([
      finnhub(10, 1, "AMD unveils new MI400 AI chips, takes aim at Nvidia", "Yahoo", {
        summary: "Advanced Micro Devices showed its next accelerators.",
      }),
    ]);
    expect(news.items).toHaveLength(1);
    expect(news.items[0]).toMatchObject({ id: "10", source: "Yahoo Finance", headline: expect.stringContaining("AMD") });
    expect(news.items[0].pressRelease).toBeUndefined();
  });

  // Real headlines from Yahoo's AMD feed (2026-12-21), each kept or dropped for
  // the reason in its name. Only 20 headlines fit in that feed, about two days
  // for a stock as busy as AMD, so few articles there is not the filter's doing.
  it("keeps AMD articles however the headline names it, and drops lists and other sites", () => {
    const yahooItem = (id: string, hoursAgo: number, headline: string, url: string): RawNews => ({
      id,
      datetime: NOW - hoursAgo * HOUR,
      headline,
      url,
    });
    const news = amd([
      yahooItem("full", 1, "Advanced Micro Devices stock jumps after OpenAI expands chip deal", "https://finance.yahoo.com/news/a.html"),
      yahooItem("legal", 2, "Advanced Micro Devices, Inc. (NASDAQ:AMD) shares rise on MI450 orders", "https://finance.yahoo.com/news/b.html"),
      yahooItem("possessive", 3, "AMD's data center sales could double in 2027", "https://www.fool.com/investing/2026/12/19/c/"),
      yahooItem("ticker", 4, "Prediction: A $10,000 Investment in AMD Made Now Will Be Worth This Much by the End of 2027", "https://www.fool.com/investing/2026/12/20/d/"),
      // A list of eight stocks, not about AMD.
      yahooItem("list", 5, "Wells Fargo Names 8 Semiconductor “Top Picks” for 2027, Expects 42% Industry Growth", "https://finance.yahoo.com/news/e.html"),
      // About AMD, but TIKR is not on the free-to-read list.
      yahooItem("site", 6, "OpenAI’s IPO Plans Are Good News for AMD. Here’s the Number That Matters", "https://www.tikr.com/blog/f"),
    ]);
    expect(news.items.map((n) => n.id)).toEqual(["full", "legal", "possessive", "ticker"]);
  });

  it("drops an AMD headline from Seeking Alpha (paywalled)", () => {
    expect(amd([finnhub(20, 1, "AMD: Buy The Dip Before The MI400 Ramp", "SeekingAlpha")]).items).toEqual([]);
    expect(amd([finnhub(21, 1, "AMD stock slides after analyst downgrade", "MarketWatch")]).items).toEqual([]);
  });

  it("drops a 'Celsius' weather story but keeps CELH news", () => {
    const celh = (raw: RawNews[]) => buildCompanyNews("CELH", "Celsius Holdings Inc", raw, NOW);
    const weather = finnhub(30, 1, "Temperatures to drop below 0 degrees Celsius across the Midwest", "AP", {
      related: "CELH",
    });
    const company = finnhub(31, 2, "Celsius Holdings stock jumps after PepsiCo deal expands", "Reuters", {
      related: "CELH",
    });
    const ticker = finnhub(32, 3, "Energy drink maker Celsius (CELH) beats estimates", "Benzinga", { related: "CELH" });
    expect(celh([weather, company, ticker]).items.map((n) => n.id)).toEqual(["31", "32"]);
  });

  it("counts the summary's first sentence only when few tickers are tagged", () => {
    const summary = "Advanced Micro Devices said on Tuesday it will buy a server maker. Shares rose.";
    const few = finnhub(40, 1, "Chipmaker agrees $5 billion server deal", "Reuters", { summary, related: "AMD,SMCI" });
    const many = finnhub(41, 2, "Chipmaker agrees $5 billion server deal again", "Reuters", {
      summary,
      related: "AMD,NVDA,INTC,QCOM",
    });
    expect(amd([few, many]).items.map((n) => n.id)).toEqual(["40"]);
  });

  it("drops anything tagged with more than 5 tickers", () => {
    const n = finnhub(50, 1, "AMD and five rivals race to build AI chips", "CNBC", {
      related: "AMD,NVDA,INTC,QCOM,AVGO,MRVL",
    });
    expect(amd([n]).items).toEqual([]);
  });

  it("labels press releases and drops repeats across sources", () => {
    const pr = finnhub(60, 1, "AMD Reports Fourth Quarter and Full Year 2026 Financial Results", "Business Wire");
    const yahoo: RawNews = {
      id: "y1",
      datetime: NOW - 2 * HOUR,
      headline: "AMD reports fourth quarter and full year 2026 financial results",
      url: "https://finance.yahoo.com/news/amd-results-120000.html",
    };
    const news = amd([pr, yahoo]);
    expect(news.items).toHaveLength(1);
    expect(news.items[0]).toMatchObject({ source: "Business Wire", pressRelease: true });
  });

  it("keeps the last 30 days, newest first, at most 20", () => {
    const raw = Array.from({ length: 30 }, (_, i) => finnhub(100 + i, i, `AMD story number ${i}`, "CNBC"));
    raw.push(finnhub(999, 31 * 24, "AMD story from long ago", "CNBC"));
    const news = amd(raw);
    expect(news.items).toHaveLength(20);
    expect(news.items[0].id).toBe("100");
    expect(news.items.some((n) => n.id === "999")).toBe(false);
  });

  it("needs the ticker or full name for everyday-word names", () => {
    const celh = companyNames("CELH", "Celsius Holdings Inc");
    expect(celh.short).toBe("");
    const about = (headline: string) => isAboutCompany({ id: 1, datetime: 0, headline, url: "x" }, celh);
    expect(about("Celsius shares rise")).toBe(false);
    expect(about("Celsius Holdings shares rise")).toBe(true);
    expect(about("Celsius (CELH) shares rise")).toBe(true);
    expect(about("Is CELH a buy?")).toBe(true);

    const elf = companyNames("ELF", "e.l.f. Beauty Inc");
    expect(isAboutCompany({ id: 1, datetime: 0, headline: "e.l.f. Beauty raises outlook", url: "x" }, elf)).toBe(true);
    expect(isAboutCompany({ id: 1, datetime: 0, headline: "Elf on the Shelf sales soar", url: "x" }, elf)).toBe(false);
  });

  it("reads Finnhub's profile names with commas", () => {
    expect(companyNames("AMD", "Advanced Micro Devices, Inc.").short).toBe("Advanced Micro Devices");
    const celh = companyNames("CELH", "Celsius Holdings, Inc.");
    expect(celh.short).toBe("");
    expect(celh.full).toContain("Celsius Holdings");
  });

  it("lets 'Oracle' alone count for Oracle", () => {
    const orcl = companyNames("ORCL", "Oracle Corporation");
    expect(orcl.short).toBe("Oracle");
    const about = (headline: string) => isAboutCompany({ id: 1, datetime: 0, headline, url: "x" }, orcl);
    expect(about("Oracle's Stock Collapsed in 2026. Is It a Buy for 2027?")).toBe(true);
    expect(about("Stocks to watch: Oracle, Nike and FedEx")).toBe(false);
  });

  it("matches tickers as whole words only", () => {
    const names = companyNames("AMD", "Advanced Micro Devices Inc");
    const about = (headline: string) => isAboutCompany({ id: 1, datetime: 0, headline, url: "x" }, names);
    expect(about("$AMD rallies")).toBe(true);
    expect(about("Advanced Micro Devices (AMD) rallies")).toBe(true);
    expect(about("AMDOCS rallies")).toBe(false);
    expect(companyNames("F", "Ford Motor Co")).toMatchObject({ short: "Ford Motor" });
    expect(isAboutCompany({ id: 1, datetime: 0, headline: "Plan F for markets", url: "x" }, companyNames("F", "Ford Motor Co"))).toBe(false);
  });
});

describe("freeSource", () => {
  it("uses Finnhub's source name, or the link's website", () => {
    expect(freeSource("Yahoo", "https://finnhub.io/api/news?id=1")?.label).toBe("Yahoo Finance");
    expect(freeSource("SeekingAlpha", "https://finnhub.io/api/news?id=1")).toBeNull();
    expect(freeSource(undefined, "https://www.fool.com/investing/2026/12/20/amd/")?.label).toBe("The Motley Fool");
    expect(freeSource(undefined, "https://www.barrons.com/articles/amd")).toBeNull();
    expect(freeSource(undefined, "https://www.globenewswire.com/news-release/x")).toEqual({
      label: "GlobeNewswire",
      pressRelease: true,
    });
  });
});

describe("parseYahooRss", () => {
  it("reads Yahoo's headline feed", () => {
    const xml = `<rss><channel><title>Yahoo! Finance: AMD News</title>
      <item>
        <description>AMD&apos;s stock is still expensive.</description>
        <guid isPermaLink="false">cb56af5e</guid>
        <link>https://www.fool.com/investing/2026/12/20/amd/?.tsrc=rss</link>
        <pubDate>Sun, 20 Dec 2026 11:41:01 +0000</pubDate>
        <title>Prediction: AMD &amp; the AI trade in 2027</title>
      </item></channel></rss>`;
    expect(parseYahooRss(xml)).toEqual([
      {
        id: "cb56af5e",
        datetime: Date.parse("2026-12-20T11:41:01Z") / 1000,
        headline: "Prediction: AMD & the AI trade in 2027",
        summary: "AMD's stock is still expensive.",
        url: "https://www.fool.com/investing/2026/12/20/amd/",
      },
    ]);
  });
});

describe("firstSentence", () => {
  it("doesn't stop at Inc.", () => {
    expect(firstSentence("Advanced Micro Devices, Inc. (NASDAQ: AMD) today announced X. More.")).toBe(
      "Advanced Micro Devices, Inc. (NASDAQ: AMD) today announced X.",
    );
  });
});

describe("buildNews (crypto)", () => {
  it("sorts newest first and drops repeats and blanks", () => {
    const item = (id: number, datetime: number, headline: string) => ({
      id,
      datetime,
      headline,
      source: "Reuters",
      summary: " Text ",
      url: `https://example.com/${id}`,
    });
    const news = buildNews("BTC", [item(1, 100, "Old"), item(2, 300, "New"), item(3, 200, "new "), item(4, 400, " ")]);
    expect(news.items.map((n) => n.id)).toEqual(["2", "1"]);
    expect(news.items[0].summary).toBe("Text");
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
