# NightDesk roadmap

Built in ~30-minute sessions. Each session ends with something working and saved.

**How to use this:** open a chat on this project and say *"let's do the next session"*.
Claude does the first unticked session below, ticks it, and adds a line to the
session log at the bottom. Sessions marked 👤 need a few minutes from you
(signing up for something or making a choice). Claude does everything else.

This is a plan, not a contract. Reorder, skip or add sessions whenever you like.

## Where things stand

The terminal screen exists (Phase 0): dark layout, command bar, New York clock,
HELP and HOME. Two things are still missing: it only runs on a developer's computer,
not at a web address you can open, and it shows no real market data yet.

## Phase 0.5 – Online, with a data source

- [ ] **Session 1 – Put NightDesk online.** 👤 Create a free Vercel account and connect
      it to GitHub. Claude walks you through it click by click (~10 min).
      *Done when:* NightDesk opens at a web address on your phone and computer.
- [ ] **Session 2 – Choose a data provider.** Claude uses the `comparer` agent on a few
      free options (for example Finnhub, Financial Modeling Prep, Twelve Data,
      Financial Datasets). It compares them on free daily limits, how delayed prices
      are, and which of DES / GP / FA / CN each one covers. 👤 You pick one and
      create a free API key. Using two providers is fine if no single one covers
      everything.
      *Done when:* the key is saved in Vercel's settings. It never goes in the code,
      because this repository is public.
- [ ] **Session 3 – First live number.** A small behind-the-scenes connection that
      fetches one stock price using the key.
      *Done when:* Apple's current price shows up on the live site.

## Phase 1 – `DES` Description

- [ ] **Session 4 – Price header.** `AAPL DES` shows the company name, price, change
      and % change, in green or red.
- [ ] **Session 5 – Company facts.** Market cap, sector, industry, exchange, employees,
      website and a short company description.
- [ ] **Session 6 – When things go wrong.** Clear messages for an unknown ticker, a
      provider outage or a used-up daily limit (instead of a blank screen), plus
      "price as of 3:42 PM" so you can tell whether a price is delayed.

## Phase 2 – `GP` Price chart

- [ ] **Session 7 – One-year chart.** A line chart of daily closing prices.
- [ ] **Session 8 – Time ranges.** 1D / 1M / 1Y / 5Y buttons. (1D needs minute-by-minute
      data, which some free plans don't include. If so, it waits or is skipped.)
- [ ] **Session 9 – Reading the chart.** Hover to see the date and price, plus volume
      bars underneath.

## Phase 3 – `FA` Financials

- [ ] **Session 10 – Income statement.** The last 5 years: revenue, gross profit,
      operating income, net income, EPS, with the % change from each year to the next.
- [ ] **Session 11 – Balance sheet and cash flow.** Two more tabs in the same style.
- [ ] **Session 12 – Quarterly and ratios.** An annual / quarterly switch, plus a few
      key ratios (margins, debt-to-equity, free cash flow).

## Phase 4 – `CN` Company news

- [ ] **Session 13 – Headlines.** `AAPL CN` lists recent headlines with the time and
      source. Choosing one opens the article.
- [ ] **Session 14 – Market news on HOME.** Top market headlines on the start screen.

## Phase 5 – `W` Watchlist

- [ ] **Session 15 – Add and remove tickers.** `W ADD MSFT` / `W DEL MSFT`. 👤 Choose
      whether the list is saved in your browser only (simple, ready today) or synced
      across devices (needs a small database and a login, so it takes a few extra
      sessions).
- [ ] **Session 16 – Live watchlist.** A table of your tickers with prices that refresh
      every minute while the market is open.
- [ ] **Session 17 – Jump from the list.** Choose a row to open that stock's DES.

## Phase 6 – Polish

- [ ] **Session 18 – Ticker search.** Suggestions as you type ("APP" → AAPL, APP…).
- [ ] **Session 19 – Market holidays.** The clock knows when the market is closed for
      a holiday or closes early.
- [ ] **Session 20 – Phone layout.** NightDesk is usable on a small screen.

## Later ideas (not scheduled yet)

Several panels side by side · stock screener · compare two stocks · crypto, currencies
and economic data · your brokerage holdings · price alerts.

## Choices you'll be asked to make

| Session | Choice | Claude's starting suggestion |
|---|---|---|
| 1 | Where the site lives | Vercel (free, made by the same people as the framework NightDesk uses) |
| 2 | Which data provider | Decided after the comparison |
| 15 | Watchlist in one browser, or synced across devices | One browser first; sync can come later |

## Session log

| Date | What got done |
|---|---|
| 2026-12-17 | Added the general-purpose `comparer` and `reviewer` agents. |
| 2026-12-17 | Project created; Phase 0 skeleton built and tested. |
| 2026-12-17 | Created `main`, combining the terminal and the agents. |
| 2026-12-17 | Broke the roadmap into 30-minute sessions with a clear "done when" for each. |
