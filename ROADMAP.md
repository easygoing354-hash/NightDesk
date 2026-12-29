# NightDesk roadmap

Built in ~30-minute sessions. Each session ends with something working.

## Phases

- [x] **Phase 0 – Skeleton.** Dark terminal layout, command bar (`TICKER FUNCTION`),
      New York clock with market session, function strip, HELP and HOME screens.
- [x] **Phase 1 – `DES` Description.** Live price, change, market cap, P/E, 52-week range,
      volume, dividend yield, beta and company profile from Finnhub, through a server
      route (`/api/des/[symbol]`) that keeps the API key secret. Refreshes every minute.
- [x] **Phase 2 – `GP` Price chart** (removed 2026-12-20: the same chart is on `DES`). 1D / 1M / 1Y / 5Y with `lightweight-charts` and volume
      bars (`/api/gp/[symbol]`). Daily history from FMP; today's 1D chart from Twelve Data.
- [x] **Phase 3 – `FA` Financials.** Five fiscal years of income statement, margins,
      balance sheet and cash flow, read from SEC EDGAR filings (`/api/fa/[symbol]`, no key).
- [x] **Phase 4 – Company news** (removed 2026-12-21: news isn't wanted in NightDesk).
- [x] **Phase 5 – `W` Watchlist.** Saved in the browser; `TSLA W` adds, ✕ removes, click opens
      DES. Live prices from Finnhub (`/api/quotes`).
- [x] **Phase 6+ – Ideas.**
  - [x] Ticker autocomplete (suggestions under the command bar, Tab picks).
  - [x] Market holidays and 1 pm early closes on the clock.
  - [x] ~~Several panels at once (`PANELS 1 · 2 · 4`).~~ Taken out 2026-12-20: one panel only.
  - [x] Market overview (`MKT`): indices, big ETFs, sectors, gainers and losers. Replaced
        the `EQS` screener, whose data isn't in FMP's free plan (typing `EQS` opens `MKT`).
  - [x] Quarterly financials in FA (Annual / Quarterly switch).
  - [x] FA laid out like the statements on 1000xStocks: stock header, line by line, % change.
  - [x] `CH` charts like 1000xStocks: performance, financial health, valuation, returns.
  - [x] `COMP` compare like 1000xStocks: three stocks, mandatory and advanced metrics.
  - [x] `DES` stock page like 1000xStocks: key stats, price chart, EPS results, income flow, insider trades.
  - [x] Bitcoin and Ethereum lookups. FX and macro data skipped: not wanted.
  - [x] `PORT`: the TFSA as a pie chart; defaults tuned to AMD, ORCL, ELF, CELH.
  - [x] Animations: ticker tape, price flashes, smooth screen changes, stronger aura.
  - [x] `EXP`: Earnings Presentation, a click-through slideshow of the latest earnings report, with acquisitions.
  - [x] `PROJ`: five-year share price projection (one case). First year is the last 12
        months from SEC filings; you enter growth and P/E for later years. Saves per browser.

## Design

Look: "Miami night" (since 2026-12-21). A calm Miami skyline at night, no rain: navy
sky into indigo, a magenta glow at the horizon with a soft pink-orange haze and a small
pale moon; Brickell glass towers with thin aqua and pink neon edges, art deco hotels,
palms and dark water with neon reflections (`public/miami.svg`); an art deco neon sign
reading NIGHT DESK on the right. Only transform and opacity animate (water shimmer, a rare
sign flicker, two palms swaying, a red light on the tallest tower), all still when motion
is turned off. Pink marks what is selected; aqua lines the panels. Before that:
"Blade Runner night" (rain, a hologram, a searchlight and a katakana billboard).
Fonts: Michroma (titles) and IBM Plex Mono (text). The earlier look, "Monolith + Aura"
(black and gold), was Draft E on the design canvas
(https://claude.ai/artifact/UofqEAEqXfQQ8fGsyDQq7K, private to the owner).

## Data

- **Finnhub** (free plan: 60 calls a minute, US stocks): quotes, company profile,
  key metrics, ticker search. Key: `FINNHUB_API_KEY`.
- **Financial Modeling Prep** (free plan: 250 calls a day): daily price history for `GP`
  1M / 1Y / 5Y. Key: `FMP_API_KEY`. One five-year download per stock is kept for 6 hours.
  The free plan has no intraday prices.
- **Twelve Data** (free plan: 800 calls a day, 8 a minute): five-minute prices for the
  `GP` 1D chart. Key: `TWELVEDATA_API_KEY`.
- **SEC EDGAR** (free, no key): annual and quarterly statements for `FA` and `EXP`, and
  deal notices (8-K item 2.01) for `EXP`. Optional `SEC_USER_AGENT`
  (e.g. "NightDesk you@example.com"), as SEC asks.
- **MKT** uses Finnhub quotes for the index ETFs, sector ETFs and their biggest companies
  (kept a minute). Gainers and losers are the 10 biggest moves among about 80 well-known US
  companies worth roughly $10 billion or more (`MOVER_NAMES` in `src/lib/mkt.ts`), from
  Finnhub quotes fetched 20 at a time, each group kept 5 minutes in a shared cache and
  refreshed in turn. The VIX tries FMP's ^VIX quote (kept 15 minutes), then Cboe's free
  delayed quote, then the VIXY ETF from Finnhub (labelled as VIX futures, not the VIX).
- **Coinbase** (free, no key): Bitcoin and Ethereum prices and charts.
- **Portfolio**: the `PORTFOLIO` setting on Vercel holds the TFSA holdings
  (`SYMBOL:shares:cost,...`, copied from Questrade). The site shows percentages only.

## Going live

- [x] Free Finnhub API key.
- [x] GitHub default branch set to `main`.
- [x] Site online on Vercel (free), with `FINNHUB_API_KEY` set in its settings:
      https://night-desk-tawny.vercel.app/ (updates itself whenever `main` changes).
- [x] Free FMP API key added on Vercel as `FMP_API_KEY` (for `GP` 1M / 1Y / 5Y).
- [x] Free Twelve Data key added on Vercel as `TWELVEDATA_API_KEY` (for `GP` 1D).

## Session log

| Date | What got done |
|---|---|
| 2026-12-17 | Added the general-purpose `comparer` and `reviewer` agents. |
| 2026-12-17 | Session 1: project created; Phase 0 skeleton built and tested. |
| 2026-12-17 | Created `main`, combining the terminal and the agents. |
| 2026-12-17 | New look chosen from five drafts: "Monolith + Aura" (black and gold, glowing aura). Terminal restyled to match. |
| 2026-12-17 | Phase 1: `DES` with live Finnhub data, tested against a stand-in server. Waiting on a real key and Vercel to see it live. |
| 2026-12-17 | NightDesk is online at night-desk-tawny.vercel.app with live Finnhub data. Checked AAPL, NVDA, SPY, BRK.B. |
| 2026-12-17 | Phases 2–5 in one go: `GP` charts (FMP), `FA` statements (SEC), company news (since removed), `W` watchlist. Plus ticker suggestions and market holidays. Tested against stand-in servers; FA checked against real Apple and Microsoft filings. `GP` waits on an FMP key. |
| 2026-12-17 | FMP key live: 1M / 1Y / 5Y charts show real prices. FMP's free plan has no intraday data, so 1D now uses Twelve Data (tested with real Apple prices via their demo key). Waiting on a Twelve Data key. |
| 2026-12-17 | Twelve Data key live: all four GP ranges show real prices. Checked AAPL, NVDA, TSLA. |
| 2026-12-17 | Phase 6 done: Bitcoin/Ethereum lookups, `PORT` pie of the TFSA (from Questrade), ticker tape and other animations, quarterly `FA`, `EQS` screener, several panels, and `EXP` animated earnings explainers. Screener and EXP tested against stand-in servers; the live site turned out to be behind a Vercel login, so they're not yet checked live. |
| 2026-12-18 | `EQS` screener failed live (not in FMP's free plan). Replaced by `MKT`: indices and big ETFs (S&P 500, Nasdaq, Dow, Russell 2000, Canada, bonds, gold…), the 11 sectors with their biggest companies, and today's biggest gainers and losers (FMP's free plan does include these; funds and split glitches filtered out). Checked live. |
| 2026-12-18 | Started the 1000xStocks-style rebuild with `PROJ`, the projection tool: revenue and net income for the last 12 months (SEC), today's price, market cap and share count (Finnhub); you type growth and P/E per year and it works out EPS, low/high share prices and yearly returns. Load / Save keeps projections in the browser. No price chart, as asked. |
| 2026-12-18 | Rebuild, part 2: `FA` redone like 1000xStocks' financials. Stock header (search, price, market cap, logo); income statement (revenue → opex → EPS), full balance sheet (assets, liabilities, equity, with 'other' lines worked out so totals add up) and cash flow, each number with its change against the year before. No analyst estimate columns (not in the free data). |
| 2026-12-18 | Rebuild, part 3: `CH` (Charts), like 1000xStocks' charts page. 13 charts over five years of quarters in four sections: performance (revenue, margins, EPS, cash flow), financial health (current assets vs liabilities, cash/securities/debt, shares, equity), valuation (P/E and P/FCF with 4-year medians, operating income) and returns (ROE/ROIC/ROA, buybacks and dividends, CapEx and R&D). Header with today's and year-to-date change and the 52-week range. Hover any bar for its numbers. No analyst-forecast bars (not free). GP and CH share one FMP price download. |
| 2026-12-18 | Rebuild, part 4: `COMP` (Compare), like 1000xStocks' compare page. Three stock boxes and a Compare button; colour-banded rows (P/E; EPS growth; revenue growth; margins and P/S; then last-year and latest-quarter growth, PEG, ROE, P/B, P/FCF, FCF yield, dividend yield and payout) with a 'many stocks trade at' guide and a '?' on each. Worked out from SEC filings and today's price; remembers the last three stocks. Forward P/E and expected-growth rows left out (need paid analyst forecasts). |
| 2026-12-18 | Rebuild, part 5: `DES` becomes the stock page, like 1000xStocks'. Key stats box and a price chart with 1D, 1W, 1MO, 3MO, 6MO, YTD, 1Y, 3Y, 5Y; historical EPS results (actual against estimate, from Finnhub); the quarter's income statement as a flow from revenue to net profit (from SEC filings, arrows for earlier quarters); recent insider open-market buys and sells (Finnhub). Left out: ownership, revenue and EPS estimates, price targets (paid data) and MAX (free history is five years). Also: one row per insider sale, and R&D now found for software companies like Adobe (FA, CH, stock page). |
| 2026-12-18 | New look: "Blade Runner night". Gold swapped for neon pink and violet; a rainy skyline, searchlight and a katakana neon billboard behind the terminal. Chart colours re-checked on the new background. |
| 2026-12-18 | Stock page EPS history: 16 quarters of EPS against estimates from Alpha Vantage (free key, `ALPHAVANTAGE_API_KEY`), falling back to Finnhub's 4. Quarter names turn sideways when crowded. |
| 2026-12-18 | Stock page income flow fills the gap after results day: a quarter that's announced but not yet in the SEC filings comes from Alpha Vantage, marked "early figures"; when Alpha Vantage doesn't have it either, a note under the chart says when it was announced and when the full statement is due. |
| 2026-12-18 | Yume: NightDesk's own hologram, a woman in a long coat under a neon umbrella, standing in the rainy street behind the terminal. She flickers and glitches now and then; her name is on a small katakana sign. Hidden on phones and still when motion is turned off. |
| 2026-12-18 | Master bug check. Fixed: price charts (1M to 5Y) and CH prices failed for Oracle, e.l.f. and Celsius because FMP's free plan now refuses them, so Twelve Data fills in; Oracle's stock page had no income flow (it reports no gross profit), now revenue flows straight into costs and profit; EPS quarters are named by the company's fiscal quarter (Oracle's November quarter is Q2 FY27, not Q4 '26); Alpha Vantage answers are kept a day in a shared cache so new deploys don't use up the 25 daily calls. Checked every data address and every screen on desktop and phone. |
| 2026-12-18 | Earnings alerts for the holdings: a strip under the command bar on every screen. Cyan when a holding reports within two weeks (day, before or after the market, the EPS analysts expect; button opens the last results' explainer); green or red for three days after results (EPS against expected, beat or miss by how much; button opens the stock page). Each alert can be closed. From Finnhub's earnings calendar. |
| 2026-12-18 | One price source: daily prices for GP and CH now come from Twelve Data for every stock (FMP's free plan keeps dropping stocks), kept six hours in a shared cache. FMP stays only as a backup. |
| 2026-12-18 | Cleaner "not found": an unknown ticker on the stock page shows one message with close matches to click ("did you mean") and a tip, instead of empty cards. Stock page footnote now names Twelve Data for the chart. |
| 2026-12-18 | Small fixes: when Finnhub says "too many requests this minute", the site waits a moment and asks once more (no more blank P/E in COMP after a burst); the top bar says "NOT FOUND" for a mistyped ticker and "US · EQUITY" only once the stock is confirmed. |
| 2026-12-20 | Faster, smoother stock search in the command bar. The suggestion list no longer blinks off on every letter; answers come from a saved list of SEC companies (search by ticker or company name, e.g. APPLE → AAPL), so typing costs no Finnhub calls, and Finnhub is asked only when the list has nothing (funds like SPY, new listings). Answers seen once come back instantly. ↑/↓ move through the list, Enter opens the highlighted stock, mouse hover highlights too. Opening a stock loads its quote once instead of twice. |
| 2026-12-20 | Five fixes. Typing a ticker alone keeps the screen you're on (on AMD PROJ, "MSFT" opens MSFT PROJ; from home, W, PORT or MKT it still opens the stock page). PROJ: Enter moves to the next box, Shift+Enter back, text selected so you can type over it. MKT gainers and losers now come only from about 80 well-known large companies (Finnhub, kept 5 minutes), no more tiny unknowns from FMP. MKT shows the VIX ("fear gauge"), red when it rises (Cboe refuses Vercel's servers; FMP's ^VIX is tried first on the live site, else VIXY, labelled). |
| 2026-12-20 | Trim and bigger text. Removed `GP` (the stock page has the same price chart; old `GP` panels open the stock page, typing `AAPL GP` says to use `AAPL DES`), `HELP` (the home screen lists the commands; old `HELP` panels show home) and the phone layouts (NightDesk is used on a computer only). The default 4-panel layout shows `AMD CH` instead of `AMD GP`. Text is bigger everywhere for the Chromebook: base size 15 → 17 px, nothing under 0.8rem, chart labels about 25% bigger, grey labels brighter. Crowded chart labels fixed: the EPS chart writes every other quarter name, the income flow got room for its right-hand labels, narrow CH charts show years only, and EXP's headline and bar names no longer collide. |
| 2026-12-20 | `EXP` is now the "Earnings Presentation": a slideshow you click through instead of scenes that play by themselves. Same data and graphs. One framed slide at a time, sized to fit the screen with no scrolling: a small header (stock · quarter · slide n of n), the title, then the graph on the left and the full explanation on the right. Big ‹ › arrows on the slide's edges (greyed at the first and last slide), ← → keys when the command bar is empty, and a row of dots to jump to any slide. Slides slide in quickly; each graph draws itself once. Always starts on slide 1. In 2 and 4 panels the slide shrinks to fit its pane (only the arrow keys of the active pane turn slides). In 4 panels at this screen size the pane is too small for every explanation, so the text box scrolls inside itself there. |
| 2026-12-20 | EXP fits without scrolling. Each slide now shrinks its text, then its numbers and graph, step by step until everything fits its frame (never below the 0.8rem text minimum). At 1366×768 every AMD slide fits in 1 and 2 panels, including "Buying other companies". In 2 panels the explanation sits under the graph across the full width, slide 1's three numbers sit side by side, the deal links are one line ("Deal notices (8-K): date ↗ date ↗"), and the footnote wraps beside the dots instead of being cut off. Slide 1's big numbers show straight away (no more $0 count-up). Home page: "AMD's latest earnings as a click-through presentation". 4 panels at this size are still too short for the longer explanations, so the text there still scrolls inside its box. |
| 2026-12-20 | One panel only: the PANELS 1 · 2 · 4 buttons are gone, and NightDesk always shows one screen. Anyone who had 2 or 4 panels saved now sees the screen they were last using. |
| 2026-12-21 | New look: "Miami night". The rainy "Blade Runner" city is replaced by a calm Miami skyline at night: navy-to-magenta sky with a small moon, glass towers with aqua and pink neon edges, art deco hotels, palms and dark water with neon reflections, and an art deco NIGHT DESK neon sign. Gone: the rain, Yume the hologram, the searchlight, the blurred glow and the katakana billboard (they cost the most on the Chromebook). The only movement left is light: the water shimmers, the sign flickers now and then, two palms sway, a red light blinks on the tallest tower; all of it stops when motion is turned off. New screens fade in faster (250 ms, no blur). New colours: aqua and pink neon, panel lines aqua; small violet labels (command-bar `>`, section titles, MKT arrows, "not found") use a lighter violet so they read on the navy. Stock page, CH and PORT checked on the new background. |
| 2026-12-21 | Miami night touch-ups. The NIGHT DESK sign hides on screens under 1600 px wide (at 1366 it sat under the stock page's price labels, CH's top row and EXP's next-slide arrow) and on EXP at any width (its slide spans the whole screen). The moon is smaller and half as bright, so text over it reads easily. Footnotes have a soft dark halo so they read over the lit skyline (MKT, EXP and the rest). Checked at 1366×768 and 1920×1080. |
| 2026-12-21 | Polish. EXP: each graph is now drawn to the exact size of its box, so it fills the room between the title and the dots and every chart label is at least 14 px on screen (before, the graphs were shrunk to about 73% at 1366×768, so labels showed at 9–10 px). Long date labels break after a hyphen; when quarters are crowded, every other sales number is written. The slide card is 90% opaque, so the skyline no longer shows through the graph. All 8 slides fit with no scrolling for AMD and ORCL at 1366×768 and 1366×657. Command bar: the row picked with ↑/↓ has a pink bar on the left and a brighter background. |
| 2026-12-21 | Seven fixes. Company news is gone: its function key, command, screen, data route and Finnhub news calls are removed; the old command and old saved screens open the stock page. FA Quarterly starts scrolled to the newest quarter on the right (8 quarters don't fit at 1366 px); the row labels stay put while scrolling. Every new screen or ticker starts at the top instead of where the last one was scrolled. EXP "beat" slide dates the quarter by the company's own quarter end from its filings (ORCL: November 30, not December 31). DES income flow shows a green "+tax benefit" note when tax is negative, so the flow adds up (AMD Q3 FY2026: +$555M). DES 1D chart ends at the official close from the quote, matching key stats. BTC/ETH on stock screens: FA shows the coin's price (no fund price or market cap), CH shows no fund price. EXP "Buying other companies" says when newer years don't report the figure (ORCL after FY2025). CH shows "—" for R&D % rev when the latest quarters have no R&D (Celsius). Checked at 1366×768; the 1D close fix is checked by a test only (no market-data keys in this session). |
| 2026-12-21 | Watchlist, MKT, text size, EXP layout. The Webull "Drive" watchlist (139 stocks) is added to the NightDesk watchlist, after what was already there, and SPY is taken out (once per browser). The watchlist holds up to 200; prices refresh 40 at a time, oldest first, so a long list is fully updated every 3–4 minutes within Finnhub's free limit. MKT adds SMH (semiconductors) and the Nasdaq Composite (followed through the ONEQ fund; the VIX now sits after the five big US indices). Text back to the size before 2026-12-20: base 15px and the smaller labels, chart text included (the brighter grey stays). EXP: the explanation now sits under the graph, which uses the full width; all slides fit at 1366×768 with no shrinking. |
| 2026-12-21 | Narrower, centered screens like 1000xStocks. Every screen now sits in a centered column with dark space on both sides (command bar and function keys stay full width). PROJ: ticker, search box and price on one centered line, the stats (price, market cap, shares, revenue, profit) in a bordered box centered below, logo on the right. Watchlist: sector tabs from the Webull lists (Holdings, Semiconductors, AI infra & hardware, Software, Internet & media, Power & energy, Industrials & space, Financials & fintech, Consumer, Healthcare, Mag 7, Other, All); only the open tab's prices are fetched, so each tab updates at once. Only the PROJ 1000x picture was available this session; other screens follow the same centered column. |
| 2026-12-21 | More room, like 1000xStocks. The function buttons moved from a row at the bottom into the top bar as a menu (code and name, the open one underlined in pink). The top bar and command bar are slimmer, and the loaded stock and the clock now sit on the small line under the command bar. Each screen gets about 120 px more height at 1366×768. Every screen (DES, FA, CH, COMP, PROJ and the rest) now uses the same centered column, about 1065 px wide like 1000x's, instead of each having its own width. The moon moved into the left margin, so it no longer sits behind the screens. COMP's long row names end in "…" on one line (full name on hover). Text sizes unchanged. |
| 2026-12-21 | Accuracy check of the live site. FA (AMD, ORCL, ELF, CELH, annual and quarterly), the stock page's income flow, CH, COMP, PROJ and EXP checked against the SEC's own figures; prices, day ranges and 52-week ranges against Yahoo Finance; BTC against Coinbase; every screen loads with no errors. One fix: FA SG&A for Celsius FY2021 showed $207.0M instead of $132.3M, because a later filing relabelled the year's whole operating cost as "general and administrative" and the old selling cost was added on top; a sum bigger than the total operating cost is no longer used. Open: the EPS beat on EXP (Finnhub) and on the stock page (Alpha Vantage) use different adjusted-EPS numbers. |
| 2026-12-21 | EXP's "beat" slide and the stock page's EPS chart now use one source (`getEps` in `src/lib/eps-server.ts`: Alpha Vantage, else Finnhub), so they always show the same reported and expected EPS. Before, EXP used Finnhub and the stock page Alpha Vantage, which gave different adjusted EPS (AMD Q3 FY2026: $2.09 vs $1.97 on EXP, $1.84 vs $1.68 on the stock page). Alpha Vantage answers are already kept a day and shared, so this uses no extra calls. |
| 2026-12-26 | Free usage tracking: Vercel Web Analytics counts page views, and each screen now has its own address (`/AMD/DES`, `/MKT`) that works with back, forward and bookmarks. |
| 2026-12-28 | PROJ starts from full-year non-GAAP earnings instead of the last 12 months of GAAP net income: quarters already reported plus analysts' average estimate for the rest of the calendar year (Finnhub), same for revenue (SEC plus Finnhub), diluted shares, and a line saying what the first column adds up. Without estimates it uses the last four reported quarters; without non-GAAP EPS, GAAP net income after preferred shareholders' cut (before, Celsius's and Oracle's preferred dividends counted as common shareholders' profit). The first column stays 2026 until a 2027 quarter is reported. |
| 2026-12-28 | Master check of every screen against SEC filings, Webull and company releases. Projections added (once per browser, never over your own saves) for META, MCD, PLTR, AVGO, ONDS, CRWV, IREN, APLD, WULF, CIFR, CORZ and HUT, each with bearish, base and bullish cases from analysts' forecasts; Nebius can't be projected (no US quarterly filings). Saves are safer: one stock's save can't erase another's, a save from another tab isn't replaced without asking, entries stay with their years. Fixed: stale Applied Digital and Keel quarters, Hut 8 and McDonald's share counts, GAAP earnings labelled non-GAAP, recent adjusted EPS on the stock page and EXP, P/E, dividend yield and market cap on the stock page, debt / net cash / ROIC on CH, McDonald's on COMP, Hut 8 capital spending, fourth-quarter EPS and share counts, Oracle's FY2021 and FY2022 sales counted as one quarter on CH, cut-off income flow labels on the stock page. Open: McDonald's gross margin counts only some costs; Kinder Morgan's total opex is G&A only. |
| 2026-12-29 | PROJ: Oracle's first year uses the $2.11 non-GAAP EPS it reported for the May 2026 quarter (Finnhub has $2.03, without investment gains), so 2026 is $7.86. Every EPS on the stock page for AMD, Oracle, Celsius and e.l.f. (16 quarters each) was checked against the companies' own releases: AMD's were all right; one e.l.f. quarter (Sep 2025: $0.68, not $0.30) and six older Celsius ones (Sep 2025: $0.42, not −$0.30) were wrong at Alpha Vantage and are corrected in `src/lib/eps-corrections.ts`. The ready-made projections for Applied Digital, TeraWulf, Cipher, Core Scientific and Hut 8 are taken out again, also from browsers that already have them, unless you saved your own version. |
| 2026-12-29 | DES EPS chart: a blank rather than a doubtful number. Every stock shows the last four quarters (Finnhub); older ones only when checked against the company's own releases (`src/data/checked-eps.json`: AMD, Oracle, Celsius and e.l.f., 16 quarters each). Alpha Vantage's EPS is no longer shown anywhere. A weekly check of the whole app runs on Sundays. |
