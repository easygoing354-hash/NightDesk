# NightDesk

A stock research terminal in the browser, inspired by the way professional
market terminals work: type `TICKER FUNCTION` (for example `AAPL DES`) into
the command bar and the screen changes to that view.

See [ROADMAP.md](ROADMAP.md) for what's built and what's next.

## Commands

| Command | What it does | Status |
|---|---|---|
| `AAPL DES` | Company description | Phase 1 |
| `AAPL GP` | Price chart | Phase 2 |
| `AAPL FA` | Financial statements | Phase 3 |
| `AAPL CN` | Company news | Phase 4 |
| `W` | Watchlist | Phase 5 |
| `HELP` | List of commands | Live |
| `HOME` | Start screen | Live |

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
- `src/lib/market.ts` – New York clock and market session (pre-market / open / after-hours / closed)
