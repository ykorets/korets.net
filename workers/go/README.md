# korets-go

Cloudflare Worker that counts clicks on the link-in-bio short links of korets.net. Source of truth for the deployed script `korets-go` (account Korets Infrastructure).

- Runs on Worker routes `korets.net/<slug>*` (so links with `?fbclid=` and other parameters are counted) for each slug in `SLUGS`: `ig` Instagram, `th` Threads, `yt` YouTube, `tt` TikTok, `fb` Facebook, `x` X, `in` LinkedIn, and for the English profiles `ig-en`, `yt-en`, `tt-en` (already covered by the routes `ig*`, `yt*`, `tt*`).
- Adds one to the day's counter, then passes the request to the site. Where each link leads stays in the site's `_redirects`.
- Bindings: `DB` = D1 database `korets-go` (schema in `schema.sql`); `WAITLIST` = D1 database `korets-waitlist`, read only for aggregates. No cookies, no IP addresses, no user agents stored. Link previews and crawlers are counted apart (`bot = 1`).
- If the database is unavailable the visitor is still redirected; only the count is lost.
- To add a short link: add a line to `_redirects`, add the slug to `SLUGS`, redeploy the Worker and add its route `korets.net/<slug>*`.

## Report for Oscar

`SiteTraffic.report(days)` is a private RPC entrypoint (no public URL). Oscar reads it through its service binding `SITE_TRAFFIC` (PP-916): clicks, link previews, waitlist sign-ups and distinct people per channel. It returns aggregates only, never an email address or a note.

Clicks by profile for the last 30 days, directly in D1:

```sql
SELECT slug, SUM(n) AS clicks FROM clicks WHERE bot = 0 AND day >= date('now', '-30 days') GROUP BY slug ORDER BY clicks DESC;
```

This folder is not part of the published site (`public-files.json` does not list it).
