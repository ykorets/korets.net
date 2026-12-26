# korets-waitlist

> Since December 25, 2026 no page posts here: agent sign-ups moved to Growth Control Solo (gcsolo.com). The Worker and its D1 database stay for the people who signed up earlier and for Oscar's traffic report.

Cloudflare Worker behind the waitlist forms on `korets.net/agents/`. Source of truth for the deployed script `korets-waitlist` (account Korets Infrastructure).

- `POST /join` `{ agent, email, note? }` adds one row per agent and email; repeats are ignored. The page builds `note` from the form: ticked platforms and the budget slider on Hunter, free text on the others.
- `GET /count` returns sign-ups per agent and the goal (10) the pages show.
- Bindings: `DB` = D1 database `korets-waitlist` (schema in `schema.sql`); `LIMIT` = rate limit, 5 requests a minute per address.
- Only korets.net may post. No secrets. IP addresses are not stored.
- To add an agent: add its slug to `AGENTS` here and an entry in `src/data/agents.ts`, then redeploy the Worker.

Read the list: `SELECT agent, email, note, created_at FROM waitlist ORDER BY created_at DESC` on the D1 database.

This folder is not part of the published site (`public-files.json` does not list it).
