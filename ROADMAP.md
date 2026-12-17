# NightDesk roadmap

Built in ~30-minute sessions. Each session ends with something working.

## Phases

- [x] **Phase 0 – Skeleton.** Dark terminal layout, command bar (`TICKER FUNCTION`),
      New York clock with market session, function strip, HELP and HOME screens.
- [x] **Phase 1 – `DES` Description.** Live price, change, market cap, P/E, 52-week range,
      volume, dividend yield, beta and company profile from Finnhub, through a server
      route (`/api/des/[symbol]`) that keeps the API key secret. Refreshes every minute.
- [ ] **Phase 2 – `GP` Price chart.** 1D / 1M / 1Y / 5Y with `lightweight-charts`.
- [ ] **Phase 3 – `FA` Financials.** Income statement, balance sheet, cash flow.
- [ ] **Phase 4 – `CN` Company news.**
- [ ] **Phase 5 – `W` Watchlist.** Saved tickers with prices.
- [ ] **Phase 6+ – Ideas.** Several panels at once, screener, ticker autocomplete,
      market holidays, crypto / FX / macro data.

## Design

Look: "Monolith + Aura", Draft E on the design canvas
(https://claude.ai/artifact/UofqEAEqXfQQ8fGsyDQq7K, private to the owner).
Black and gold, large thin numbers, a soft golden aura behind the main panel,
a faint blue-green beam. Fonts: Michroma (titles) and IBM Plex Mono (text).

## Data

- **Finnhub** (free plan: 60 calls a minute, US stocks): quotes, company profile,
  key metrics, company news. Key goes in the `FINNHUB_API_KEY` environment variable.
- Finnhub's free plan has **no price history**, so `GP` charts will need a second
  provider (e.g. Twelve Data or Financial Modeling Prep) in Phase 2.

## Going live

- [x] Free Finnhub API key.
- [x] GitHub default branch set to `main`.
- [x] Site online on Vercel (free), with `FINNHUB_API_KEY` set in its settings:
      https://night-desk-tawny.vercel.app/ (updates itself whenever `main` changes).

## Session log

| Date | What got done |
|---|---|
| 2026-12-17 | Added the general-purpose `comparer` and `reviewer` agents. |
| 2026-12-17 | Session 1: project created; Phase 0 skeleton built and tested. |
| 2026-12-17 | Created `main`, combining the terminal and the agents. |
| 2026-12-17 | New look chosen from five drafts: "Monolith + Aura" (black and gold, glowing aura). Terminal restyled to match. |
| 2026-12-17 | Phase 1: `DES` with live Finnhub data, tested against a stand-in server. Waiting on a real key and Vercel to see it live. |
| 2026-12-17 | NightDesk is online at night-desk-tawny.vercel.app with live Finnhub data. Checked AAPL, NVDA, SPY, BRK.B. |
