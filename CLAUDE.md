@AGENTS.md

# NightDesk – notes for Claude

- The owner does not code. Claude writes all code; explain changes in plain language.
- Work happens in ~30-minute sessions. Keep each session's change small, working, and
  committed. Update the session log in `ROADMAP.md` at the end of every session.
- Commands follow `TICKER FUNCTION`. New functions are registered in `FUNCTIONS` in
  `src/lib/commands.ts`, then rendered in `src/components/Terminal.tsx`.
- API keys never go in browser code: call data providers from server-side route
  handlers and read keys from environment variables.
- Before finishing: `npm test`, `npm run lint`, `npm run build`.

## Agents list
- The agents live in `.claude/agents/`, one file each.
- The README has an **Agents** table listing every one. Whenever you add, rename, change the purpose of, or remove an agent, update that table in the same commit, so it always matches the folder.
- When the user asks which agents they have ("what agents do I have?", "list my agents"), list every agent with a one-line description of what it does and an example of how to ask for it.
