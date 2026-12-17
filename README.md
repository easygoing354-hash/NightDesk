# NightDesk

A personal, Bloomberg-style stock research terminal, built a little at a time
(about 30 minutes a day). Type `TICKER FUNCTION` (for example `AAPL DES`) into
the command bar and the screen changes to that view.

See [ROADMAP.md](ROADMAP.md) for what's built, what's next, and the session log.

## The terminal

| Command | What it does | Status |
|---|---|---|
| `AAPL DES` | Company description with live price | Live |
| `AAPL GP` | Price chart | Phase 2 |
| `AAPL FA` | Financial statements | Phase 3 |
| `AAPL CN` | Company news | Phase 4 |
| `W` | Watchlist | Phase 5 |
| `HELP` | List of commands | Live |
| `HOME` | Start screen | Live |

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
- `src/components/` – the terminal UI (top bar, command bar, screens, function strip)
- `src/lib/commands.ts` – the command language (`AAPL DES` → which screen to show)
- `src/lib/finnhub.ts` – fetches market data from Finnhub (server only; needs `FINNHUB_API_KEY`, see `.env.example`)
- `src/app/api/des/[symbol]/route.ts` – the DES data endpoint
- `src/lib/market.ts` – New York clock and market session (pre-market / open / after-hours / closed)
