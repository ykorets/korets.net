// korets-waitlist: per-agent waitlists for korets.net/agents/.
// POST /join  { agent, email, note?, lang?, company? }  -> { ok, count, goal }
// GET  /count                                          -> { counts: { hunter: n, ... }, goal }
// Stores only what the visitor typed. No IP addresses are written.
const AGENTS = ['hunter', 'marco', 'figaro', 'oscar'];
const GOAL = 10;
const ORIGINS = ['https://korets.net', 'https://www.korets.net'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cors(request) {
  const origin = request.headers.get('Origin') || '';
  const allowed = ORIGINS.includes(origin) || /^https:\/\/[a-z0-9-]+\.korets-net\.pages\.dev$/.test(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
    __allowed: allowed,
  };
}

function json(body, status, headers, extra = {}) {
  const { __allowed, ...h } = headers;
  return new Response(JSON.stringify(body), { status, headers: { ...h, ...extra, 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
}

async function counts(env) {
  const out = Object.fromEntries(AGENTS.map((a) => [a, 0]));
  const { results } = await env.DB.prepare('SELECT agent, COUNT(*) AS n FROM waitlist GROUP BY agent').all();
  for (const r of results || []) if (r.agent in out) out[r.agent] = r.n;
  return out;
}

export default {
  async fetch(request, env) {
    const headers = cors(request);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') { const { __allowed, ...h } = headers; return new Response(null, { status: 204, headers: h }); }

    if (request.method === 'GET' && url.pathname === '/count') {
      return json({ counts: await counts(env), goal: GOAL }, 200, headers, { 'Cache-Control': 'public, max-age=30' });
    }

    if (request.method === 'POST' && url.pathname === '/join') {
      if (!headers.__allowed) return json({ error: 'Not allowed' }, 403, headers);
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (env.LIMIT) {
        const { success } = await env.LIMIT.limit({ key: ip });
        if (!success) return json({ error: 'Too many requests. Try again in a minute.' }, 429, headers);
      }
      const raw = await request.text();
      if (raw.length > 4000) return json({ error: 'Too long' }, 413, headers);
      let data;
      try { data = JSON.parse(raw); } catch { return json({ error: 'Bad request' }, 400, headers); }
      const agent = String(data.agent || '').toLowerCase();
      const email = String(data.email || '').trim().toLowerCase();
      const note = String(data.note || '').trim().slice(0, 500);
      const lang = String(data.lang || '').trim().slice(0, 12);
      if (!AGENTS.includes(agent)) return json({ error: 'Unknown agent' }, 400, headers);
      if (email.length > 254 || !EMAIL.test(email)) return json({ error: 'Invalid email address' }, 400, headers);
      // Honeypot: real visitors never see or fill "company". Answer as success, store nothing.
      if (String(data.company || '').trim() === '') {
        await env.DB.prepare('INSERT OR IGNORE INTO waitlist (agent, email, note, lang) VALUES (?, ?, ?, ?)').bind(agent, email, note, lang).run();
      }
      const c = await counts(env);
      return json({ ok: true, count: c[agent], goal: GOAL }, 200, headers);
    }

    return json({ error: 'Not found' }, 404, headers);
  },
};
