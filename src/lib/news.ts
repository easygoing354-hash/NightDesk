// Company news for the CN screen, in NightDesk's own shape.
// Shared by the server (which builds it) and the browser (which shows it).
//
// CN shows fewer, correct articles rather than many loose ones. An article is
// kept only when it is (1) from a source that is free to read and (2) about
// this company: its headline names the company or the ticker, and it isn't a
// market roundup or a list of many stocks.

export interface NewsItem {
  id: string;
  headline: string;
  source: string;
  summary: string;
  url: string;
  /** ISO time. */
  time: string;
  /** A company press release (Business Wire, GlobeNewswire, PR Newswire…). */
  pressRelease?: boolean;
}

export interface NewsData {
  symbol: string;
  items: NewsItem[];
}

/** One article from any source, before checking. */
export interface RawNews {
  id: number | string;
  /** Unix seconds. */
  datetime: number;
  headline: string;
  source?: string;
  summary?: string;
  url: string;
  /** Finnhub: the tickers the article is tagged with, comma-separated. */
  related?: string;
}

// ---- Free-to-read sources ------------------------------------------------
//
// EDIT HERE to change which sources CN shows. Only these are kept: each is
// free to read without a subscription. `names` are how Finnhub spells the
// source (compared without spaces, dots or case); `domains` are the article
// links' websites (for Yahoo's headline feed, which links to the article).
//
// Left out on purpose (paywalled or metered): Seeking Alpha, The Wall Street
// Journal, Barron's, Bloomberg, Financial Times, Investor's Business Daily,
// MarketWatch, The Information.
export const FREE_SOURCES: {
  label: string;
  names: string[];
  domains: string[];
  pressRelease?: boolean;
}[] = [
  { label: "Yahoo Finance", names: ["Yahoo", "Yahoo Finance"], domains: ["finance.yahoo.com"] },
  { label: "CNBC", names: ["CNBC"], domains: ["cnbc.com"] },
  { label: "Reuters", names: ["Reuters"], domains: ["reuters.com"] },
  { label: "AP", names: ["AP", "Associated Press", "AP News"], domains: ["apnews.com"] },
  { label: "Benzinga", names: ["Benzinga"], domains: ["benzinga.com"] },
  { label: "The Motley Fool", names: ["Motley Fool", "The Motley Fool", "Fool"], domains: ["fool.com"] },
  { label: "Investopedia", names: ["Investopedia"], domains: ["investopedia.com"] },
  { label: "TipRanks", names: ["TipRanks"], domains: ["tipranks.com"] },
  // Company press releases.
  { label: "Business Wire", names: ["Business Wire", "BusinessWire"], domains: ["businesswire.com"], pressRelease: true },
  { label: "GlobeNewswire", names: ["GlobeNewswire", "Globe Newswire"], domains: ["globenewswire.com"], pressRelease: true },
  { label: "PR Newswire", names: ["PR Newswire", "PRNewswire"], domains: ["prnewswire.com"], pressRelease: true },
];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * The free source an article comes from, or null if it isn't on FREE_SOURCES.
 * Finnhub's links all go through finnhub.io, so its `source` name decides;
 * otherwise (Yahoo's feed) the link's website does.
 */
export function freeSource(source: string | undefined, url: string): { label: string; pressRelease: boolean } | null {
  const host = hostOf(url);
  const byLink = host && !host.endsWith("finnhub.io");
  const name = squash(source ?? "");
  for (const s of FREE_SOURCES) {
    const match = byLink
      ? s.domains.some((d) => host === d || host.endsWith(`.${d}`))
      : s.names.some((n) => squash(n) === name);
    if (match) return { label: s.label, pressRelease: !!s.pressRelease };
  }
  return null;
}

// ---- Is it about this company? -------------------------------------------

/**
 * Company names that are also everyday words: for these the short name alone
 * doesn't count, only the ticker or the full name ("Celsius Holdings").
 * Edit freely.
 */
export const EVERYDAY_NAMES = new Set([
  "apple", "amazon", "target", "block", "visa", "oracle", "celsius", "elf", "e.l.f.",
  "shell", "gap", "match", "snap", "unity", "carnival", "progressive", "meta", "coherent",
  "general", "chewy", "zoom", "dollar", "ross", "best", "southern", "dominion", "edison",
]);

// Legal endings and "Holdings"-type words dropped to get the short name.
const SUFFIX =
  /[\s,]+(inc\.?|incorporated|corp\.?|corporation|co\.?|company|holdings?|group|ltd\.?|limited|plc|llc|l\.?p\.?|n\.?v\.?|s\.?a\.?|se|ag|technologies|platforms|class [a-c]|\(the\)|&)$/i;

export interface CompanyNames {
  ticker: string;
  /** e.g. "Advanced Micro Devices". Empty when it's an everyday word. */
  short: string;
  /** e.g. "Celsius Holdings Inc", "Celsius Holdings": always count. */
  full: string[];
}

/** The names a headline may use for the company, from Finnhub's profile name. */
export function companyNames(ticker: string, profileName: string | undefined): CompanyNames {
  const full = (profileName ?? "").replace(/\s+/g, " ").trim();
  let short = full.replace(/^the\s+/i, "");
  for (let prev = ""; prev !== short; ) {
    prev = short;
    short = short.replace(SUFFIX, "").trim();
  }
  const everyday = EVERYDAY_NAMES.has(short.toLowerCase());
  // Full names: the profile's name, without "Inc"/"Corp", and "Corp" spelled out.
  const fullNames = new Set<string>();
  if (full) {
    fullNames.add(full);
    fullNames.add(full.replace(/\bCorp\.?$/i, "Corporation"));
    const noLegal = full.replace(/[\s,]+(inc\.?|incorporated|corp\.?|corporation|ltd\.?|plc|llc)$/i, "").trim();
    if (noLegal.toLowerCase() !== short.toLowerCase() || !everyday) fullNames.add(noLegal);
  }
  return {
    ticker,
    short: everyday || short.length < 2 ? "" : short,
    full: [...fullNames].filter((n) => n.length > 1 && !(everyday && n.toLowerCase() === short.toLowerCase())),
  };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when `text` names the company: its name, or the ticker as a whole word. */
export function namesCompany(text: string, names: CompanyNames): boolean {
  const words = [names.short, ...names.full].filter(Boolean);
  for (const w of words) {
    if (new RegExp(`(?<![A-Za-z0-9])${escape(w)}(?![A-Za-z0-9])`, "i").test(text)) return true;
  }
  const t = escape(names.ticker);
  // "$AMD", "(AMD)", "NASDAQ: AMD", "NYSE:ORCL" always count.
  if (new RegExp(`\\$${t}\\b|\\(${t}\\)|\\b(NASDAQ|NYSE|AMEX)\\s*:\\s*${t}\\b`, "i").test(text)) return true;
  // The bare ticker counts in capitals only, and only if it's 3+ letters
  // (so "F" or "ON" in ordinary text don't match Ford or ON Semi).
  return names.ticker.length >= 3 && new RegExp(`(?<![A-Za-z0-9.$])${t}(?![A-Za-z0-9])`).test(text);
}

/** Market roundups and lists of many stocks. Edit freely. */
const ROUNDUP =
  /stocks? to watch|top movers|biggest (gainers|losers|movers)|market wrap|stock market today|stocks making the biggest moves|premarket movers|midday movers|movers and shakers|s&p 500 futures|nasdaq futures|stock futures|^\d+\s+(?:\S+\s+){0,3}stocks\b|week in review|morning bid|trending stocks|industry outlook/i;
// "Dow" (the Dow Jones average), except on Dow Inc's own page.
const DOW = /\bDow\b/;

export function isRoundup(headline: string, ticker = ""): boolean {
  return ROUNDUP.test(headline) || (ticker !== "DOW" && DOW.test(headline));
}

/** The text up to the first full stop that ends a sentence. */
export function firstSentence(text: string): string {
  const m = text.trim().match(/^[\s\S]*?[.!?](?=\s+["“'A-Z]|\s*$)/);
  return (m ? m[0] : text).slice(0, 300);
}

const tagCount = (related: string | undefined) =>
  related ? related.split(",").filter((t) => t.trim()).length : null;

/**
 * Is the article about this company? The headline must name it, or else the
 * summary's first sentence, but only when Finnhub tagged at most 3 tickers.
 * Roundups and anything tagged with more than 5 tickers are dropped.
 */
export function isAboutCompany(n: RawNews, names: CompanyNames): boolean {
  const headline = n.headline ?? "";
  if (isRoundup(headline, names.ticker)) return false;
  const tags = tagCount(n.related);
  if (tags !== null && tags > 5) return false;
  if (namesCompany(headline, names)) return true;
  return tags !== null && tags <= 3 && namesCompany(firstSentence(n.summary ?? ""), names);
}

// ---- Putting it together --------------------------------------------------

export const MAX_ITEMS = 20;
const DAY = 24 * 60 * 60;

const headlineKey = (h: string) => squash(h).slice(0, 80);

/**
 * CN's list: free sources only, about the company only, no repeats across
 * sources, from the last 30 days, newest first, at most 20.
 */
export function buildCompanyNews(
  symbol: string,
  profileName: string | undefined,
  raw: RawNews[],
  nowSeconds: number,
): NewsData {
  const names = companyNames(symbol, profileName);
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const n of [...raw].sort((a, b) => b.datetime - a.datetime)) {
    const headline = n.headline?.trim();
    if (!headline || !n.url || n.datetime < nowSeconds - 30 * DAY) continue;
    const key = headlineKey(headline);
    if (seen.has(key)) continue;
    const source = freeSource(n.source, n.url);
    if (!source || !isAboutCompany(n, names)) continue;
    seen.add(key);
    items.push({
      id: String(n.id),
      headline,
      source: source.label,
      summary: (n.summary ?? "").trim(),
      url: n.url,
      time: new Date(n.datetime * 1000).toISOString(),
      ...(source.pressRelease ? { pressRelease: true } : {}),
    });
    if (items.length >= MAX_ITEMS) break;
  }
  return { symbol, items };
}

/** Newest first, without repeats or empty headlines, at most `limit` items (crypto news). */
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

// ---- Yahoo Finance's per-ticker headline feed (RSS, no key) ---------------

function decode(s: string): string {
  return s
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
    .trim();
}

/** Yahoo's RSS → RawNews. The source is worked out later from each link. */
export function parseYahooRss(xml: string): RawNews[] {
  const items: RawNews[] = [];
  for (const [, body] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (name: string) => {
      const m = body.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
      return m ? decode(m[1]) : "";
    };
    const time = Date.parse(tag("pubDate"));
    const url = tag("link").replace(/\?\.tsrc=rss$/, "");
    if (!url || Number.isNaN(time)) continue;
    items.push({
      id: tag("guid") || url,
      datetime: Math.floor(time / 1000),
      headline: tag("title"),
      summary: tag("description"),
      url,
    });
  }
  return items;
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
