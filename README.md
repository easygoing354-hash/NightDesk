# NightDesk

A personal, Bloomberg-style stock research terminal, built a little at a time (about 30 minutes a day).

## What's here so far

| Piece | What it does | How to use it |
|---|---|---|
| `stock-comparer` agent | Puts 2-4 stocks (or ETFs) side by side: price, growth, margins, cash/debt, valuation, analyst view, next catalyst. Every number is sourced and dated. | Ask "compare NVDA vs AMD" |
| `research-reviewer` agent | Fact-checks a finished report: re-fetches the key numbers, redoes the maths, checks the comparison is fair, flags missing news and any buy/sell advice. Gives a ✅ / ⚠️ / ❌ verdict and a fix list. | Ask "review this report", or let `/compare` run it |
| `/compare` skill | Runs the comparer, then the reviewer, applies the fixes, and shows one checked comparison. | Type `/compare NVDA AMD` |

The agents live in `.claude/agents/`, the skill in `.claude/skills/compare/`. They work in any Claude Code session opened on this repo.

All of it is research only, never buy/sell advice.

## Progress log

- **2026-12-17**: Added the stock-comparer and research-reviewer agents, plus the `/compare` skill that chains them.

## Ideas for next sessions

- Do a first real `/compare` run and tune the report layout.
- Save checked comparisons to a `reports/` folder (or Notion) so there's a history.
- Start the terminal itself: a simple web page showing a watchlist.
