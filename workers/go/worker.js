// korets-go: counts clicks on the link-in-bio short links of korets.net (/ig, /fb, ...).
// Runs on Worker routes korets.net/<slug>* (links with ?fbclid= count too), adds one to the day's
// counter, then passes the request on to the site, where _redirects sends the visitor to the page.
// If counting fails, the visitor is still redirected. Stores only day, short link and a bot flag:
// no IP, no user agent, no cookies.
//
// SiteTraffic is a private RPC entrypoint for other Workers in the account (Oscar's service binding).
// It has no public URL and returns aggregates only: never an email address or a note.
import { WorkerEntrypoint } from 'cloudflare:workers';

const SLUGS = ['ig', 'th', 'yt', 'tt', 'fb', 'x', 'in', 'ig-en', 'yt-en', 'tt-en'];
const CHANNELS = { ig: 'instagram', th: 'threads', yt: 'youtube', tt: 'tiktok', fb: 'facebook', x: 'x', in: 'linkedin',
  'ig-en': 'instagram-en', 'yt-en': 'youtube-en', 'tt-en': 'tiktok-en' };
// Link previews and crawlers fetch the link too; they are counted separately.
const BOT = /bot\b|bot\/|crawl|spider|facebookexternalhit|facebookcatalog|whatsapp|embedly|preview|curl|wget|python|headless|go-http|okhttp/i;
const laDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(date);

export class SiteTraffic extends WorkerEntrypoint {
  /** Clicks per short link and waitlist sign-ups per source for the last `days` days (Los Angeles dates). */
  async report(days = 30) {
    if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('days must be an integer 1..365');
    const to = laDay();
    const from = laDay(new Date(Date.now() - (days - 1) * 86400000));
    const { results: clicks } = await this.env.DB.prepare(
      'SELECT slug, bot, SUM(n) AS n FROM clicks WHERE day >= ? GROUP BY slug, bot').bind(from).all();
    // The source is written at the end of the note as "Source: <channel>" by korets.net pages.
    const source = "CASE WHEN instr(note, 'Source: ') > 0 THEN lower(trim(substr(note, instr(note, 'Source: ') + 8))) ELSE '' END";
    const since = `datetime('now', '-${days} days')`;
    const { results: byAgent } = await this.env.WAITLIST.prepare(
      `SELECT ${source} AS source, agent, COUNT(*) AS n FROM waitlist WHERE created_at >= ${since} GROUP BY source, agent`).all();
    const { results: people } = await this.env.WAITLIST.prepare(
      `SELECT ${source} AS source, COUNT(DISTINCT email) AS n FROM waitlist WHERE created_at >= ${since} GROUP BY source`).all();

    const rows = new Map(SLUGS.map((s) => [CHANNELS[s], { channel: CHANNELS[s], short_link: `korets.net/${s}`, clicks: 0, link_previews: 0, waitlist_signups: 0, waitlist_people: 0, by_agent: {} }]));
    const other = new Map();
    const pick = (src) => rows.get(src) || other.get(src || 'none') || other.set(src || 'none', { source: src || 'none', waitlist_signups: 0, waitlist_people: 0, by_agent: {} }).get(src || 'none');
    for (const r of clicks) { const row = rows.get(CHANNELS[r.slug]); if (row) row[r.bot ? 'link_previews' : 'clicks'] += r.n; }
    for (const r of byAgent) { const row = pick(r.source); row.waitlist_signups += r.n; row.by_agent[r.agent] = (row.by_agent[r.agent] || 0) + r.n; }
    for (const r of people) pick(r.source).waitlist_people += r.n;
    const channels = [...rows.values()].sort((a, b) => b.clicks - a.clicks || b.waitlist_signups - a.waitlist_signups);
    return {
      period: { days, from, to, timezone: 'America/Los_Angeles' },
      channels,
      other_sources: [...other.values()],
      totals: { clicks: channels.reduce((s, r) => s + r.clicks, 0), waitlist_signups: channels.reduce((s, r) => s + r.waitlist_signups, 0) },
      notes: [
        'clicks: human clicks on the link-in-bio short link of each profile; link_previews are crawlers and are not people.',
        'waitlist_signups: agent waitlist sign-ups whose visit started from that profile; waitlist_people counts distinct people.',
        'other_sources "none": sign-ups without a social source (direct visits or before tracking began).',
        'Google Analytics shows only visitors who accepted cookies; use these counts to compare channels.',
      ],
    };
  }
}

export default {
  async fetch(request, env, ctx) {
    const slug = new URL(request.url).pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (SLUGS.includes(slug) && env.DB) {
      const ua = request.headers.get('User-Agent') || '';
      const bot = request.method !== 'GET' || !ua || BOT.test(ua) ? 1 : 0;
      ctx.waitUntil(
        env.DB.prepare('INSERT INTO clicks (day, slug, bot, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, slug, bot) DO UPDATE SET n = n + 1')
          .bind(laDay(), slug, bot).run().catch(() => {}),
      );
    }
    return fetch(request);
  },
};
