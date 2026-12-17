# NightDesk roadmap

Built in ~30-minute sessions. Each session ends with something working.

## Phases

- [x] **Phase 0 – Skeleton.** Dark terminal layout, command bar (`TICKER FUNCTION`),
      New York clock with market session, function strip, HELP and HOME screens.
- [ ] **Phase 1 – `DES` Description.** Pick a market-data provider, add a backend route
      that keeps the API key secret, show price, % change, market cap, sector, profile.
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

## Before Phase 1

- [ ] Put the site online (Vercel, free) so it opens from any browser.
- [ ] Choose a data provider and create a free API key.

## Session log

| Date | What got done |
|---|---|
| 2026-12-17 | Added the general-purpose `comparer` and `reviewer` agents. |
| 2026-12-17 | Session 1: project created; Phase 0 skeleton built and tested. |
| 2026-12-17 | Created `main`, combining the terminal and the agents. |
| 2026-12-17 | New look chosen from five drafts: "Monolith + Aura" (black and gold, glowing aura). Terminal restyled to match. |
