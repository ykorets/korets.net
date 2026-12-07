// korets-go: counts clicks on the link-in-bio short links of korets.net (/ig, /fb, ...).
// Runs on Worker routes korets.net/<slug>* (links with ?fbclid= count too), adds one to the day's counter, then passes the
// request on to the site, where _redirects sends the visitor to the page. If counting fails, the
// visitor is still redirected. Stores only day, short link and a bot flag: no IP, no user agent,
// no cookies.
const SLUGS = ['ig', 'th', 'yt', 'tt', 'fb', 'x', 'in'];
// Link previews and crawlers fetch the link too; they are counted separately.
const BOT = /bot\b|bot\/|crawl|spider|facebookexternalhit|facebookcatalog|whatsapp|embedly|preview|curl|wget|python|headless|go-http|okhttp/i;
const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());

export default {
  async fetch(request, env, ctx) {
    const slug = new URL(request.url).pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (SLUGS.includes(slug) && env.DB) {
      const ua = request.headers.get('User-Agent') || '';
      const bot = request.method !== 'GET' || !ua || BOT.test(ua) ? 1 : 0;
      ctx.waitUntil(
        env.DB.prepare('INSERT INTO clicks (day, slug, bot, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, slug, bot) DO UPDATE SET n = n + 1')
          .bind(day(), slug, bot).run().catch(() => {}),
      );
    }
    return fetch(request);
  },
};
