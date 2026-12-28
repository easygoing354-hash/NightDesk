# NightDesk

A personal, Bloomberg-style stock research terminal, built a little at a time
(about 30 minutes a day). Type `TICKER FUNCTION` (for example `AAPL DES`) into
the command bar and the screen changes to that view.

See [ROADMAP.md](ROADMAP.md) for what's built, what's next, and the session log.

## The terminal

| Command | What it does | Data |
|---|---|---|
| `AAPL DES` | Stock page: key stats, price chart (1D to 5Y), EPS results against estimates, income statement flow, insider buys and sells (`STOCK` works too) | Finnhub, Alpha Vantage, SEC filings, FMP, Twelve Data |
| `AAPL FA` | Income statement, balance sheet, cash flow, line by line with % change: five years or eight quarters | SEC EDGAR (free, no key) |
| `AAPL EXP` | Earnings Presentation: the latest quarterly report as a slideshow you click through: sales, where the money went, margins, beat or miss, cash, trend, acquisitions | SEC EDGAR and Finnhub |
| `W` / `TSLA W` | Watchlist with live prices (up to 200; long lists refresh in turns) / add Tesla to it | Finnhub |
| `PORT` | Your TFSA as a pie chart (percentages only, no dollar amounts) | Finnhub + the `PORTFOLIO` setting |
| `AMD CH` | Charts: five years of quarterly revenue, margins, EPS, cash flow, debt, shares, P/E, P/FCF, returns on capital, buybacks and dividends (`CHARTS` works too) | SEC filings, FMP prices |
| `AMD COMP` | Compare up to three stocks: P/E, EPS and revenue growth, margins, P/S, PEG, ROE, P/B, P/FCF, yields, with what's typical (`COMPARE` works too) | SEC filings, Finnhub price |
| `PROJ` | Your own five-year share price projection: last 12 months' revenue and net income filled in, you enter growth and P/E | SEC filings, Finnhub |
| `ORCL NOTES` | Your own grades (A++ to F) and written notes for each holding, or any other stock (`GRADES` works too) | Saved in your browser |
| `MKT` | The market: indices and big ETFs, the 11 sectors with their biggest companies, today's biggest gainers and losers | Finnhub (movers from FMP when its free plan allows) |
| `BTC` / `ETH` | Bitcoin or Ethereum: price and 24-hour chart | Coinbase (free, no key) |
| `HOME` | Start screen, with example commands | – |

Typing a ticker shows suggestions under the command bar; <kbd>Tab</kbd> picks the first.
The clock knows NYSE holidays and 1 pm early closes. A ticker tape scrolls across the
top. One screen shows at a time.

## Research agents

Two general-purpose agents, in `.claude/agents/`. They work in any Claude Code
session opened on this repo.

| Agent | What it does | How to use it |
|---|---|---|
| `comparer` | Compares two or more things of any kind. Shows a side-by-side table, the differences that matter, what they share and the trade-off. Checks the facts rather than going from memory. | Ask "compare X and Y" |
| `reviewer` | Reviews anything: writing, code, plans, reports, emails and more. Gives a ✅ / ⚠️ / ❌ verdict and a ranked list of problems, each with a specific fix. Doesn't change what it reviews. | Ask "review this" |

## For developers

Built with Next.js, React and TypeScript.

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # unit tests
npm run build   # production build
```

Code layout:

- `src/app/` – the page and global styles
- `src/components/` – the terminal UI (top bar with the function menu, command bar, screens)
- `src/lib/commands.ts` – the command language (`AAPL DES` → which screen to show)
- `src/lib/finnhub.ts`, `fmp.ts`, `twelvedata.ts`, `sec.ts` – the data providers (server only; keys in
  environment variables, see `.env.example`)
- `src/app/api/` – NightDesk's own data endpoints: `des`, `gp`, `fa`, `quotes`, `search`
- `src/lib/chart.ts`, `financials.ts`, `watchlist.ts`, `search.ts` – shape
  provider data for each screen (pure, unit-tested)
- `src/data/sec-tickers.json` – ticker → SEC company number list
  (refresh with `node scripts/update-sec-tickers.mjs "NightDesk you@example.com"`)
- `src/lib/market.ts` – New York clock, market session and NYSE holidays
