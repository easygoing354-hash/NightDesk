---
name: compare
description: Use when the user types /compare TICKER TICKER [...] or asks to compare stocks side by side. Runs the stock-comparer agent, then the research-reviewer agent on its report, applies the fixes, and shows one checked comparison in chat.
---

# /compare TICKER TICKER [...]

Goal: one side-by-side comparison of 2-4 stocks that has already been fact-checked. Research only, never buy/sell advice.

## Steps
1. **Compare.** Launch the `stock-comparer` agent with the tickers and any angle the user gave ("for dividends", "which is cheaper"). Wait for its report.
2. **Review.** Launch the `research-reviewer` agent and pass it the **whole** report, including the "Data notes for reviewer" block.
3. **Fix.** Apply every 🔴 and 🟡 fix the reviewer listed to the report. If the verdict is ❌ Redo, run `stock-comparer` once more with the reviewer's issues as instructions, then review once more. Never loop more than once.
4. **Show the user** the corrected report in chat, without the "Data notes for reviewer" block. Add one line at the top:
   `🔍 Reviewed: [verdict] · [n] numbers spot-checked · [n] fixes applied`
   and keep any ⚠️ flags or missing context the reviewer raised.
5. **Ask before saving anywhere** (e.g. Notion). Only save if the user says yes.

## Notes
- Uses 2 agents (3-4 if a redo is needed). For a deep dive on one stock use /research instead.
- If the user only wants the raw comparison ("skip the review", "quick compare"), run step 1 alone and say it was not reviewed.
