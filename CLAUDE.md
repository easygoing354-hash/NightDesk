@AGENTS.md

# NightDesk – notes for Claude

- The owner does not code. Claude writes all code; explain changes in plain language.
- Work happens in ~30-minute sessions. Keep each session's change small, working, and
  committed. Update the session log in `ROADMAP.md` at the end of every session.
- Commands follow `TICKER FUNCTION`. New functions are registered in `FUNCTIONS` in
  `src/lib/commands.ts`, then rendered in `src/components/Terminal.tsx`.
- Each screen has its own address (`/AMD/DES`, `/MKT`; `src/lib/urls.ts`, rewrites in
  `next.config.ts`), counted by free Vercel Web Analytics page views (no custom events).
- API keys never go in browser code: call data providers from server-side route
  handlers and read keys from environment variables.
- Data (all server only):
  - Finnhub via `src/lib/finnhub.ts` (key in `FINNHUB_API_KEY`): quotes, profile, search.
  - Twelve Data via `src/lib/twelvedata.ts` (key in `TWELVEDATA_API_KEY`, 800 calls/day,
    8/minute): 1D/1W five-minute prices for the price chart (`/api/gp`, used by the stock
    page and the crypto card), and the five-year daily prices for that chart and CH
    (`src/lib/price-history.ts`, kept six hours with `unstable_cache`).
  - FMP via `src/lib/fmp.ts` (key in `FMP_API_KEY`, 250 calls/day): only a backup for daily
    prices when Twelve Data fails (its free plan refuses many stocks: 402 for ORCL, ELF, CELH),
    and MKT movers.
  - `MKT` (`src/lib/mkt.ts`, `mkt-server.ts`): Finnhub quotes for index/sector ETFs and
    big names; movers from FMP `/biggest-gainers` and `/biggest-losers`, else from big names.
  - SEC EDGAR via `src/lib/sec.ts` (no key; optional `SEC_USER_AGENT`): FA statements
    (annual and quarterly), and the filings list for EXP deal notices.
  - Coinbase via `src/lib/coinbase.ts` (no key): BTC and ETH prices and candles.
  - EPS on DES and EXP's "beat" slide come from `getEps` (`src/lib/eps-server.ts`, `trustedEps` in
    `stock.ts`), so they always agree. The owner wants a blank rather than a doubtful number: every stock
    shows Finnhub's last four quarters; older ones show only from `src/data/checked-eps.json`, EPS checked by
    hand against the company's own releases (the four PORTFOLIO stocks, 2026-12-29). Keep that list up to date
    for new quarters, and restate it after a stock split. Alpha Vantage's EPS is never shown (it mixes in GAAP).
    A wrong Finnhub quarter goes in `src/lib/eps-corrections.ts` (also used by PROJ).
  - Command-bar search (`/api/search`, `searchIndex` in `src/lib/search.ts`): tickers and
    company names from `src/data/search-index.json` (made with `sec-tickers.json` by
    `scripts/update-sec-tickers.mjs`); Finnhub `/search` only when that finds nothing.
  - `CH` (`src/lib/charts.ts`, `/api/charts/[symbol]`): quarterly SEC series from
    `buildQuarterSeries` in `financials.ts`, quarter-end prices via
    `src/lib/price-history.ts` (one cached five-year download shared with the price chart).
  - `DES` stock page (`src/lib/stock.ts`, `/api/stock/[symbol]` plus `/api/des` and `/api/gp`):
    EPS vs estimate (see above; Alpha Vantage `EARNINGS`, `src/lib/alphavantage.ts`, key in
    `ALPHAVANTAGE_API_KEY`, 25 calls/day, kept a day with `unstable_cache`, gives only older estimates and
    announcement days); Finnhub `/stock/insider-transactions`; the income flow
    from the cached SEC quarters. When the newest EPS quarter is announced but not yet in the
    SEC filings, that quarter's flow comes from Alpha Vantage `INCOME_STATEMENT` (only then,
    cached a day), else a note says when the filing is due.
  - `COMP` (`src/lib/compare.ts`, `/api/compare?symbols=A,B,C`): measures from the same
    cached SEC quarters (`src/lib/quarter-cache.ts`, shared with CH) plus a Finnhub quote.
  - `PROJ` (`src/lib/projection.ts`, `/api/proj/[symbol]`): first column = the calendar year of
    the newest reported quarter, non-GAAP (`nonGaapYear`): reported EPS (Finnhub `/stock/earnings`) and
    revenue (SEC), plus analysts' average estimates (Finnhub `/calendar/earnings`) for quarters still
    to come. If any is missing: the last four reported quarters; with no non-GAAP EPS,
    SEC net income after preferred shareholders' cut, labelled GAAP. Shares = diluted, latest filing.
    The owner works in non-GAAP EPS. Projections save in the browser (`nightdesk.projections`): change
    one stock with `withSaved`, never by writing back the parsed list (it would drop saves it can't read).
    `src/data/starter-projections.json` (made 2026-12-28 from analysts' forecasts; five taken out on 12-29) is added once per browser,
    only for stocks without a save. When the reported EPS is really the filings' (`isFiledEps`), it's labelled GAAP.
  - Earnings alerts (`src/lib/alerts.ts`, `/api/alerts`, `EarningsAlerts.tsx` under the command
    bar): Finnhub `/calendar/earnings` for the PORTFOLIO tickers; reports in the next 14 days
    or results from the last 3. Closed alerts are remembered in the browser
    (`nightdesk.alertsClosed`).
  - Watchlist (`W`, browser storage): up to 200 tickers, shown in sector tabs (`WATCH_GROUPS`
    in `src/lib/watchlist.ts`; only the open tab is fetched); `/api/quotes` refreshes at most 40
    a request, oldest first, so long lists update in turns. The Webull "Drive" list is
    `DRIVE_WATCHLIST` in `src/lib/watchlist.ts`, added once per browser (SPY taken out).
  - `PORTFOLIO` (server only) holds the TFSA as `SYMBOL:shares:cost,...`. Show
    percentages only, never dollar amounts or share counts.
  - `FINNHUB_BASE_URL`, `FMP_BASE_URL`, `TWELVEDATA_BASE_URL`, `SEC_BASE_URL`, `COINBASE_BASE_URL`, `ALPHAVANTAGE_BASE_URL` can point at a stand-in server
    for local testing.
- Computer only (a Chromebook, about 1366 px wide): no phone or narrow-screen layouts.
  Layout like 1000xStocks: the functions are a menu in the top bar (no bottom row of keys), and
  every screen sits in one centered column (`.screen` max-width 71rem, no per-screen widths).
  One panel only: the PANELS 1 · 2 · 4 buttons were removed (saved panel data is still read).
  Text: base font 15px, with the smaller label sizes from before 2026-12-20 (the owner found
  17px too cramped, "smushed"). Don't enlarge text without being asked.
- `EXP` is the Earnings Presentation (`src/components/ExpScreen.tsx`): a slideshow of the
  scenes from `/api/exp/[symbol]` (`src/lib/explainer.ts`), drawn by `ExpScenes.tsx`. No
  autoplay; it fills its panel with no scrolling (graphs shrink to fit). The explanation
  sits under the graph, which uses the full width. ← → turn slides
  only when the command bar (`data-command-bar`) is empty and only in the active panel.
- Removed functions: `GP` (price chart is on DES; `PriceChart` lives in
  `src/components/PriceChart.tsx`) and `HELP` (the home screen lists commands).
- Before finishing: `npm test`, `npm run lint`, `npm run build`.

## Agents (`.claude/agents/`)

- `researcher`: looks up official docs and current best practice before building something,
  adding a library or using an unfamiliar API. Read-only.
- `tester`: runs the tests and the app, tries the main features, reports what works and what's
  broken. Doesn't fix anything.
- `debugger`: when something breaks, reproduces it, finds the root cause, makes the smallest
  fix and proves it works.
- `simplifier`: after a feature works, cleans up the recently changed code without changing
  what it does.
- `reviewer`: reviews anything (code, plans, writing, reports) and gives a verdict plus ranked
  fixes. Doesn't change what it reviews.
- `comparer`: compares two or more things of any kind and lays out the differences and
  trade-offs.

Use them on your own judgment, one or several at once, whenever the work is worth it. Never
wait for Shamos to ask, because he will forget. Skip them for tiny changes.

## Done means it passed

Before building, write down a short pass/fail list for the job: what it must do, plus these.
- The "Before finishing" checks above all pass.
- The changed screen was opened and used, not just compiled.
- Numbers on screen match their data source.
- Nothing that worked before is broken.

Then loop: check the work against the list, fix what fails, check again. Use the tester or
reviewer agent for the check, so the work isn't judged by the one who made it. Stop after
three rounds. Show Shamos finished work that passed; if something still fails, say what and
why. For tiny changes, a quick test is enough.
