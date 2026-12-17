// korets-consultation: paid 1:1 business AI consultation ($200 / 60 min, max 1 per LA day)
// Routes on korets.net/api/consultation/*:
//   GET  /api/consultation/slots                 -> { days: [{ date, booked, slots: [isoUtc] }] }
//   POST /api/consultation/checkout              -> { checkoutUrl, sessionId }
//   POST /api/consultation/webhook/stripe        -> { received: true }
//   GET  /api/consultation/status?session_id=... -> { status, startUtc, endUtc, laDay }
//
// Security (SECURITY-STANDARD.md):
// - workers_dev = false, preview_urls = false; mounted only on korets.net/api/consultation/*.
// - Secrets live exclusively in Cloudflare Worker secrets via korets-secret:
//   STRIPE_SECRET_KEY (HutFlex LLC restricted key: Checkout Sessions Write),
//   STRIPE_WEBHOOK_SECRET (whsec_...),
//   CALCOM_PAID_EVENT_ID + CALCOM_PAID_EVENT_SLUG (hidden 60-min event type on book.korets.net).
// - Strict 1 consultation per America/Los_Angeles calendar day, enforced in D1 + live Cal.com schedule.
// - No IP addresses are persisted in D1.

import {
  verifyInviteToken,
  parseInviteRoute,
  detectInviteLang,
  renderInviteNotFoundResponse,
  renderInvitePageResponse,
} from './invite-page.js';

const ORIGINS = new Set(['https://korets.net', 'https://www.korets.net']);
const LA_TZ = 'America/Los_Angeles';
const STRIPE_API = 'https://api.stripe.com/v1';
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const KEY_RE = {
  live: /^(?:sk|rk)_live_[A-Za-z0-9]{10,200}$/,
  test: /^(?:sk|rk)_test_[A-Za-z0-9]{10,200}$/,
};
const WHSEC_RE = /^whsec_[A-Za-z0-9+/=_-]{10,200}$/;
const SESSION_ID_RE = /^cs_(?:live|test)_[A-Za-z0-9]{10,200}$/;
const DURATION_MS = 60 * 60 * 1000;
const INVITE_DURATION_MS = 30 * 60 * 1000;
const HOLD_SECONDS = 30 * 60; // Matches Stripe Checkout 30-minute session expiry

const encoder = new TextEncoder();

function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

function tidy(value, max = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max);
}

export function laDateOf(utcIso) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: LA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(utcIso));
}

function laMinutesOf(utcIso) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: LA_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(utcIso));
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return h * 60 + m;
}

export function formEncode(value, prefix = '', out = new URLSearchParams()) {
  if (value === undefined || value === null) return out;
  if (Array.isArray(value)) {
    value.forEach((v, i) => formEncode(v, `${prefix}[${i}]`, out));
  } else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      formEncode(v, prefix ? `${prefix}[${k}]` : k, out);
    }
  } else {
    out.append(prefix, String(value));
  }
  return out;
}

export async function verifyStripeSignature(secret, header, rawBody, nowMs = Date.now(), toleranceSec = 300) {
  if (typeof secret !== 'string' || !WHSEC_RE.test(secret)) return false;
  let ts = null;
  const sigs = [];
  for (const part of String(header || '').split(',')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k === 't') ts = v;
    else if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v)) sigs.push(v.toLowerCase());
  }
  if (!/^\d{9,11}$/.test(ts || '') || !sigs.length) return false;
  if (Math.abs(nowMs / 1000 - Number(ts)) > toleranceSec) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${ts}.${rawBody}`)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  return sigs.some((s) => {
    let diff = 0;
    for (let i = 0; i < 64; i++) diff |= expected.charCodeAt(i) ^ s.charCodeAt(i);
    return diff === 0;
  });
}

export async function verifyCalcomSignature(secret, header, rawBody) {
  if (typeof secret !== 'string' || secret.length < 16) return false;
  const candidate = String(header || '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(candidate)) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  let diff = 0;
  for (let i = 0; i < 64; i++) diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
  return diff === 0;
}

function maskEmail(addr) {
  const s = String(addr || '');
  const at = s.indexOf('@');
  if (at <= 0) return '';
  const local = s.slice(0, at);
  const dom = s.slice(at);
  return (local.length <= 2 ? local[0] + '*' : local.slice(0, 2) + '***') + dom;
}

function stripeMode(env) {
  return env?.STRIPE_MODE === 'test' ? 'test' : 'live';
}

function stripeReady(env) {
  const mode = stripeMode(env);
  return typeof env?.STRIPE_SECRET_KEY === 'string' && KEY_RE[mode].test(env.STRIPE_SECRET_KEY);
}

function originAllowed(request, env) {
  const origin = request.headers.get('Origin') || '';
  if (ORIGINS.has(origin)) return origin;
  if (stripeMode(env) === 'test' && (/^https:\/\/[a-z0-9-]+\.korets-net\.pages\.dev$/.test(origin) || origin === 'http://127.0.0.1:4380')) {
    return origin;
  }
  return null;
}

async function fetchCalSlotStartsMs(env, eventTypeId, startIso, endIso, fetcher) {
  const calOrigin = env.CALCOM_ORIGIN || 'https://book.korets.net';
  const calUser = env.CALCOM_USER || 'korets';

  const url = new URL('/api/trpc/slots/getSchedule', calOrigin);
  url.searchParams.set(
    'input',
    JSON.stringify({
      json: {
        isTeamEvent: false,
        usernameList: [calUser],
        eventTypeId,
        startTime: startIso,
        endTime: endIso,
        timeZone: LA_TZ,
      },
    }),
  );

  const res = await fetcher(url.href, {
    method: 'GET',
    redirect: 'manual',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`cal_slots_http_${res.status}`);
  const body = await res.json();
  const rawSlots = body?.result?.data?.json?.slots;
  if (!rawSlots || typeof rawSlots !== 'object') throw new Error('cal_slots_malformed');

  const allStartsMs = new Set();
  for (const list of Object.values(rawSlots)) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (item?.away) continue;
      const ms = Date.parse(item?.time);
      if (Number.isFinite(ms)) allStartsMs.add(ms);
    }
  }
  return allStartsMs;
}

async function fetchCalSlots(env, startIso, endIso, fetcher) {
  const direct60Id = Number(env.CALCOM_PAID_EVENT_ID || 0);
  const fallback15Id = Number(env.CALCOM_FALLBACK_15M_ID || 1);
  const useDirect60 = Number.isSafeInteger(direct60Id) && direct60Id > 0;
  const eventTypeId = useDirect60 ? direct60Id : fallback15Id;
  const allStartsMs = await fetchCalSlotStartsMs(env, eventTypeId, startIso, endIso, fetcher);

  // If querying a 15-min public schedule, require 4 consecutive 15-min free slots [T, T+15, T+30, T+45]
  // to prove a genuine 60-minute conflict-free window on yaroslav@korets.net.
  const valid60Iso = [];
  const sortedMs = [...allStartsMs].sort((a, b) => a - b);
  for (const ms of sortedMs) {
    if (useDirect60) {
      valid60Iso.push(new Date(ms).toISOString());
    } else if (
      allStartsMs.has(ms + 15 * 60_000) &&
      allStartsMs.has(ms + 30 * 60_000) &&
      allStartsMs.has(ms + 45 * 60_000)
    ) {
      valid60Iso.push(new Date(ms).toISOString());
    }
  }
  return valid60Iso;
}

async function fetchInvite30Slots(env, startIso, endIso, fetcher) {
  const inviteId = Number(env.CALCOM_INVITE_EVENT_ID || 20);
  const allStartsMs = await fetchCalSlotStartsMs(env, inviteId, startIso, endIso, fetcher);
  return [...allStartsMs].sort((a, b) => a - b).map((ms) => new Date(ms).toISOString());
}

export async function buildInviteDays(env, { nowMs = Date.now(), fetcher = fetch, maxDays = 7 } = {}) {
  const minStartMs = nowMs + 2 * 60 * 60_000;
  const startIso = new Date(nowMs).toISOString();
  const endIso = new Date(nowMs + 21 * 86_400_000).toISOString();
  const slots30 = await fetchInvite30Slots(env, startIso, endIso, fetcher);

  const activeHolds = [];
  if (env.DB) {
    const nowSec = Math.floor(nowMs / 1000);
    const res = await env.DB.prepare(
      "SELECT start_utc, end_utc FROM consultations WHERE status = 'pending' AND hold_expires_at > ?",
    )
      .bind(nowSec)
      .all();
    for (const r of res?.results || []) {
      const hs = Date.parse(r.start_utc);
      const he = Date.parse(r.end_utc);
      if (Number.isFinite(hs) && Number.isFinite(he)) activeHolds.push([hs, he]);
    }
  }

  const byDay = new Map();
  for (const iso of slots30) {
    const ms = Date.parse(iso);
    if (ms < minStartMs) continue;
    const mins = laMinutesOf(iso);
    if (mins % 30 !== 0) continue;
    const endMs = ms + INVITE_DURATION_MS;
    if (activeHolds.some(([hs, he]) => ms < he && endMs > hs)) continue;
    const day = laDateOf(iso);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(iso);
  }

  const days = [];
  for (const day of [...byDay.keys()].sort()) {
    if (days.length >= maxDays) break;
    const daySlots = byDay.get(day) || [];
    if (!daySlots.length) continue;
    days.push({ date: day, slots: daySlots });
  }
  return days;
}

export async function buildAvailableDays(env, { nowMs = Date.now(), fetcher = fetch, maxDays = 5 } = {}) {
  const minStartMs = nowMs + 2 * 60 * 60_000;
  const startIso = new Date(nowMs).toISOString();
  const endIso = new Date(nowMs + 28 * 86_400_000).toISOString();
  const valid60 = await fetchCalSlots(env, startIso, endIso, fetcher);

  const byDay = new Map();
  for (const iso of valid60) {
    const ms = Date.parse(iso);
    if (ms < minStartMs) continue;
    const mins = laMinutesOf(iso);
    // Keep clean :00 and :30 start times so the time picker stays concise and executive.
    if (mins % 30 !== 0) continue;
    const day = laDateOf(iso);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(iso);
  }

  const candidateDays = [...byDay.keys()].sort().slice(0, maxDays + 2);
  const takenDays = new Set();
  if (env.DB && candidateDays.length) {
    const nowSec = Math.floor(nowMs / 1000);
    const placeholders = candidateDays.map(() => '?').join(',');
    const { results } = await env.DB.prepare(
      `SELECT DISTINCT la_day FROM consultations
       WHERE la_day IN (${placeholders})
         AND (status IN ('booked', 'paid_booking', 'paid_manual_confirm')
              OR (status = 'pending' AND hold_expires_at > ?))`,
    )
      .bind(...candidateDays, nowSec)
      .all();
    for (const r of results || []) takenDays.add(r.la_day);
  }

  const days = [];
  for (const day of candidateDays) {
    if (days.length >= maxDays) break;
    const booked = takenDays.has(day);
    const daySlots = booked ? [] : selectDisplaySlots(byDay.get(day) || []);
    if (!booked && !daySlots.length) continue;
    days.push({ date: day, booked, slots: daySlots });
  }
  return days;
}

function selectDisplaySlots(slots) {
  // Prefer clean hourly starts (plus earliest start if on :30, e.g. 09:30 LA), up to 6 choices per day.
  const out = [];
  let lastMs = -Infinity;
  for (const iso of slots) {
    const ms = Date.parse(iso);
    if (ms - lastMs >= 60 * 60_000) {
      out.push(iso);
      lastMs = ms;
    }
    if (out.length >= 6) break;
  }
  return out;
}

async function createStripeCheckout(env, order, fetcher) {
  const mode = stripeMode(env);
  const priceCents = Number(env.PRICE_CENTS || 20000);
  const isUk = order.lang === 'uk';
  const productName = isUk
    ? 'Консультація з Ярославом Корцем (60 хв)'
    : 'Консультация с Ярославом Корцем (60 мин)';
  const productDesc = isUk
    ? 'Індивідуальний розбір у Google Meet. $200 повністю зараховуються у вартість впровадження.'
    : 'Индивидуальный разбор в Google Meet. $200 полностью засчитываются в стоимость внедрения.';
  const submitNote = isUk
    ? 'Оплата через американську компанію Ярослава Корця (HutFlex LLC · korets.net). Квитанція та посилання на Google Meet надійдуть на пошту одразу після оплати.'
    : 'Оплата через американскую компанию Ярослава Корца (HutFlex LLC · korets.net). Квитанция и ссылка на Google Meet придут на почту сразу после оплаты.';

  const baseSite = order.siteOrigin || 'https://korets.net';
  const body = formEncode({
    mode: 'payment',
    expires_at: order.holdExpiresAt,
    customer_email: order.email,
    client_reference_id: order.id,
    locale: isUk ? 'auto' : 'ru',
    success_url: `${baseSite}/${order.lang}/consultation/?booked=1&session_id={CHECKOUT_SESSION_ID}#consult-book`,
    cancel_url: `${baseSite}/${order.lang}/consultation/?cancelled=1#consult-book`,
    custom_text: {
      submit: {
        message: submitNote,
      },
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: priceCents,
          product_data: {
            name: productName,
            description: productDesc,
            images: ['https://korets.net/img/yaro-portrait.webp'],
          },
        },
      },
    ],
    metadata: {
      consultation_id: order.id,
      la_day: order.laDay,
      start_utc: order.startUtc,
      lang: order.lang,
      company: order.company.slice(0, 120),
    },
    payment_intent_data: {
      receipt_email: order.email,
      description: `${productName} — ${order.company.slice(0, 80)}`,
      metadata: {
        consultation_id: order.id,
        la_day: order.laDay,
        start_utc: order.startUtc,
        lang: order.lang,
      },
    },
  });

  const res = await fetcher(`${STRIPE_API}/checkout/sessions`, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': `korets-consult:${order.id}`,
    },
    body: body.toString(),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) throw new Error(`stripe_http_${res.status}`);
  const data = await res.json();
  if (typeof data?.livemode === 'boolean' && data.livemode !== (mode === 'live')) {
    throw new Error('stripe_livemode_mismatch');
  }
  if (!SESSION_ID_RE.test(data?.id || '') || typeof data?.url !== 'string' || !data.url.startsWith('https://checkout.stripe.com/')) {
    throw new Error('stripe_invalid_session');
  }
  return { sessionId: data.id, checkoutUrl: data.url };
}

async function bookCalEvent(env, row, fetcher) {
  const isUk = row.lang === 'uk';
  const eventTypeId = Number(
    (isUk && env.CALCOM_PAID_EVENT_ID_UK) ? env.CALCOM_PAID_EVENT_ID_UK : (env.CALCOM_PAID_EVENT_ID || 0),
  );
  const eventTypeSlug = tidy(
    (isUk && env.CALCOM_PAID_EVENT_SLUG_UK) ? env.CALCOM_PAID_EVENT_SLUG_UK : (env.CALCOM_PAID_EVENT_SLUG || ''),
    120,
  );
  if (!Number.isSafeInteger(eventTypeId) || eventTypeId <= 0 || !eventTypeSlug) {
    return { booked: false, reason: 'calcom_paid_event_not_configured' };
  }
  const calOrigin = env.CALCOM_ORIGIN || 'https://book.korets.net';
  const calUser = env.CALCOM_USER || 'korets';
  const notes = `${row.company}\n${row.notes}`;

  const payload = {
    eventTypeId,
    eventTypeSlug,
    user: calUser,
    start: row.start_utc,
    end: row.end_utc,
    timeZone: row.time_zone || LA_TZ,
    language: isUk ? 'uk' : 'ru',
    metadata: {
      consultationId: row.id,
      stripeSessionId: row.stripe_session_id || '',
    },
    responses: {
      name: row.name,
      email: row.email,
      location: { value: 'integrations:google:meet', optionValue: '' },
      notes,
    },
  };

  const res = await fetcher(`${calOrigin}/api/book/event`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) return { booked: false, reason: `cal_http_${res.status}` };
  const data = await res.json();
  if (typeof data?.uid !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(data.uid)) {
    return { booked: false, reason: 'cal_uid_missing' };
  }
  return { booked: true, uid: data.uid };
}

async function bookInviteCalEvent(env, details, fetcher) {
  const lang = details.lang === 'uk' ? 'uk' : details.lang === 'ru' ? 'ru' : 'en';
  const rawId =
    lang === 'uk' && env.CALCOM_INVITE_EVENT_ID_UK
      ? env.CALCOM_INVITE_EVENT_ID_UK
      : lang === 'ru' && env.CALCOM_INVITE_EVENT_ID_RU
        ? env.CALCOM_INVITE_EVENT_ID_RU
        : env.CALCOM_INVITE_EVENT_ID || 20;
  const rawSlug =
    lang === 'uk' && env.CALCOM_INVITE_EVENT_SLUG_UK
      ? env.CALCOM_INVITE_EVENT_SLUG_UK
      : lang === 'ru' && env.CALCOM_INVITE_EVENT_SLUG_RU
        ? env.CALCOM_INVITE_EVENT_SLUG_RU
        : env.CALCOM_INVITE_EVENT_SLUG || 'private-dm-30m-k7v2';

  const eventTypeId = Number(rawId);
  const eventTypeSlug = tidy(rawSlug, 120);
  if (!Number.isSafeInteger(eventTypeId) || eventTypeId <= 0 || !eventTypeSlug) {
    return { booked: false, reason: 'calcom_invite_not_configured' };
  }
  const calOrigin = env.CALCOM_ORIGIN || 'https://book.korets.net';
  const calUser = env.CALCOM_USER || 'korets';

  const payload = {
    eventTypeId,
    eventTypeSlug,
    user: calUser,
    start: details.startUtc,
    end: details.endUtc,
    timeZone: details.timeZone || LA_TZ,
    language: lang,
    metadata: {
      source: 'private_dm_invite',
    },
    responses: {
      name: details.name,
      email: details.email,
      location: { value: 'integrations:google:meet', optionValue: '' },
      notes: details.notes || '',
    },
  };

  const res = await fetcher(`${calOrigin}/api/book/event`, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) return { booked: false, reason: `cal_http_${res.status}` };
  const data = await res.json();
  if (typeof data?.uid !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(data.uid)) {
    return { booked: false, reason: 'cal_uid_missing' };
  }
  return { booked: true, uid: data.uid };
}

export function createHandler({ fetcher = fetch, now = () => Date.now() } = {}) {
  return async function handle(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const nowMs = now();
    const nowSec = Math.floor(nowMs / 1000);
    const nowIso = new Date(nowMs).toISOString();

    const inviteRoute = parseInviteRoute(path);
    if (inviteRoute) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return json(405, { error: 'method_not_allowed' });
      }
      if (env.LIMIT) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.LIMIT.limit({ key: `invite_view:${ip}` });
        if (!success) return json(429, { error: 'rate_limited' });
      }
      const ok = await verifyInviteToken(env?.INVITE_TOKEN, inviteRoute.key);
      if (!ok) {
        return renderInviteNotFoundResponse();
      }
      const qLang = (url.searchParams.get('lang') || '').toLowerCase();
      const forcedLang = Boolean(
        inviteRoute.routeLang || qLang === 'uk' || qLang === 'ru' || qLang === 'en',
      );
      const initialLang = detectInviteLang(
        inviteRoute.routeLang,
        url.searchParams,
        request.headers.get('Accept-Language') || '',
      );
      const cfCity = tidy(String(request.cf?.city || ''), 64);
      return renderInvitePageResponse({ inviteKey: inviteRoute.key, initialLang, forcedLang, cfCity });
    }

    if (request.method === 'GET' && path === '/api/consultation/invite/slots') {
      const ok = await verifyInviteToken(env?.INVITE_TOKEN, request.headers.get('X-Invite-Key') || '');
      if (!ok) return json(404, { error: 'not_found' });
      try {
        const days = await buildInviteDays(env, { nowMs, fetcher });
        return json(200, { days, durationMinutes: 30 });
      } catch {
        return json(502, { error: 'slots_unavailable' });
      }
    }

    if (request.method === 'POST' && path === '/api/consultation/invite/book') {
      const allowedOrigin = originAllowed(request, env);
      if (!allowedOrigin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return json(403, { error: 'origin_denied' });
      }
      if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) {
        return json(415, { error: 'json_required' });
      }
      const ok = await verifyInviteToken(env?.INVITE_TOKEN, request.headers.get('X-Invite-Key') || '');
      if (!ok) return json(404, { error: 'not_found' });
      if (env.LIMIT) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.LIMIT.limit({ key: `invite:${ip}` });
        if (!success) return json(429, { error: 'rate_limited' });
      }

      const raw = await request.text();
      if (raw.length > 4000) return json(413, { error: 'payload_too_large' });
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return json(400, { error: 'invalid_json' });
      }

      const startMs = Date.parse(data?.startUtc || '');
      if (!Number.isFinite(startMs) || startMs < nowMs + 2 * 60 * 60_000 || startMs > nowMs + 35 * 86_400_000) {
        return json(400, { error: 'invalid_slot' });
      }
      const startUtc = new Date(startMs).toISOString();
      const endUtc = new Date(startMs + INVITE_DURATION_MS).toISOString();
      const lang = data?.lang === 'ru' ? 'ru' : data?.lang === 'en' ? 'en' : 'uk';
      const name = tidy(data?.name, 120);
      const email = tidy(data?.email, 254).toLowerCase();
      const notes = tidy(data?.notes, 1500);
      const timeZone = tidy(data?.timeZone, 64) || LA_TZ;
      if (name.length < 2 || !EMAIL_RE.test(email) || tidy(data?.website, 80) !== '') {
        return json(400, { error: 'invalid_fields' });
      }

      let free30;
      try {
        const winStart = new Date(startMs - 3_600_000).toISOString();
        const winEnd = new Date(startMs + INVITE_DURATION_MS + 3_600_000).toISOString();
        free30 = await fetchInvite30Slots(env, winStart, winEnd, fetcher);
      } catch {
        return json(502, { error: 'calendar_unavailable' });
      }
      if (!free30.includes(startUtc)) {
        return json(409, { error: 'slot_taken' });
      }

      let calResult;
      try {
        calResult = await bookInviteCalEvent(
          env,
          { startUtc, endUtc, name, email, notes, timeZone, lang },
          fetcher,
        );
      } catch {
        return json(502, { error: 'booking_failed' });
      }
      if (!calResult.booked) {
        return json(409, { error: 'slot_taken' });
      }
      return json(200, { booked: true, uid: calResult.uid, startUtc, endUtc });
    }

    if (request.method === 'GET' && path === '/api/consultation/slots') {
      try {
        const days = await buildAvailableDays(env, { nowMs, fetcher });
        return json(200, { days, priceUsd: 200, durationMinutes: 60 });
      } catch {
        return json(502, { error: 'slots_unavailable' });
      }
    }

    if (request.method === 'GET' && path === '/api/consultation/status') {
      const sessionId = url.searchParams.get('session_id') || '';
      if (!SESSION_ID_RE.test(sessionId)) return json(400, { error: 'invalid_session_id' });
      if (!env.DB) return json(503, { error: 'db_unavailable' });
      const row = await env.DB.prepare(
        'SELECT status, start_utc, end_utc, la_day, email FROM consultations WHERE stripe_session_id = ?',
      )
        .bind(sessionId)
        .first();
      if (!row) return json(404, { error: 'not_found' });
      return json(200, {
        status: row.status,
        paid: ['booked', 'paid_booking', 'paid_manual_confirm'].includes(row.status),
        startUtc: row.start_utc,
        endUtc: row.end_utc,
        laDay: row.la_day,
        maskedEmail: maskEmail(row.email),
      });
    }

    if (request.method === 'POST' && path === '/api/consultation/webhook/calcom') {
      if (!env.DB || typeof env.CALCOM_WEBHOOK_SECRET !== 'string' || env.CALCOM_WEBHOOK_SECRET.length < 16) {
        return json(503, { error: 'calcom_webhook_not_configured' });
      }
      const raw = await request.text();
      if (raw.length > 65536) return json(413, { error: 'payload_too_large' });
      const sig = request.headers.get('X-Cal-Signature-256') || '';
      const valid = await verifyCalcomSignature(env.CALCOM_WEBHOOK_SECRET, sig, raw);
      if (!valid) return json(401, { error: 'invalid_signature' });

      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        return json(400, { error: 'invalid_json' });
      }

      const trigger = tidy(body?.triggerEvent, 64);
      const pl = body?.payload || {};
      const uid = tidy(pl?.uid, 128);
      const rescheduleUid = tidy(pl?.rescheduleUid, 128);
      const consultId = tidy(pl?.metadata?.consultationId, 80);

      if (trigger === 'BOOKING_CANCELLED') {
        const res = await env.DB.prepare(
          "UPDATE consultations SET status = 'cancelled', updated_at = ? WHERE (cal_booking_uid = ? OR (id = ? AND ? != '')) AND status IN ('booked', 'paid_booking', 'paid_manual_confirm')",
        )
          .bind(nowIso, uid, consultId, consultId)
          .run();
        return json(200, { received: true, action: 'cancelled', updated: Number(res?.meta?.changes || 0) });
      }

      if (trigger === 'BOOKING_RESCHEDULED') {
        const newStartMs = Date.parse(pl?.startTime || '');
        const newEndMs = Date.parse(pl?.endTime || '');
        if (!Number.isFinite(newStartMs) || !Number.isFinite(newEndMs) || !uid) {
          return json(200, { received: true, ignored: true });
        }
        const newStartUtc = new Date(newStartMs).toISOString();
        const newEndUtc = new Date(newEndMs).toISOString();
        const newLaDay = laDateOf(newStartUtc);
        const matchUid = rescheduleUid || uid;

        const res = await env.DB.prepare(
          "UPDATE consultations SET la_day = ?, start_utc = ?, end_utc = ?, cal_booking_uid = ?, updated_at = ? WHERE (cal_booking_uid = ? OR cal_booking_uid = ? OR (id = ? AND ? != '')) AND status IN ('booked', 'paid_booking', 'paid_manual_confirm')",
        )
          .bind(newLaDay, newStartUtc, newEndUtc, uid, nowIso, matchUid, uid, consultId, consultId)
          .run();
        return json(200, { received: true, action: 'rescheduled', laDay: newLaDay, updated: Number(res?.meta?.changes || 0) });
      }

      return json(200, { received: true, ignored: true });
    }

    if (request.method === 'POST' && path === '/api/consultation/checkout') {
      const allowedOrigin = originAllowed(request, env);
      if (!allowedOrigin || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return json(403, { error: 'origin_denied' });
      }
      if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) {
        return json(415, { error: 'json_required' });
      }
      if (env.LIMIT) {
        const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
        const { success } = await env.LIMIT.limit({ key: `checkout:${ip}` });
        if (!success) return json(429, { error: 'rate_limited' });
      }
      if (!stripeReady(env) || !env.DB) {
        return json(503, { error: 'payment_not_configured' });
      }

      const raw = await request.text();
      if (raw.length > 4000) return json(413, { error: 'payload_too_large' });
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        return json(400, { error: 'invalid_json' });
      }

      const startMs = Date.parse(data?.startUtc || '');
      if (!Number.isFinite(startMs) || startMs < nowMs + 2 * 60 * 60_000 || startMs > nowMs + 35 * 86_400_000) {
        return json(400, { error: 'invalid_slot' });
      }
      const startUtc = new Date(startMs).toISOString();
      const endUtc = new Date(startMs + DURATION_MS).toISOString();
      const lang = data?.lang === 'uk' ? 'uk' : data?.lang === 'ru' ? 'ru' : null;
      const name = tidy(data?.name, 120);
      const email = tidy(data?.email, 254).toLowerCase();
      const company = tidy(data?.company, 160);
      const notes = tidy(data?.notes, 1200);
      const timeZone = tidy(data?.timeZone, 64) || LA_TZ;
      if (!lang || name.length < 2 || !EMAIL_RE.test(email) || company.length < 2 || notes.length < 5) {
        return json(400, { error: 'invalid_fields' });
      }
      // Honeypot check
      if (tidy(data?.website_hp, 80) !== '') {
        return json(400, { error: 'invalid_fields' });
      }

      // Live re-verification against book.korets.net for the target window
      let free60;
      try {
        const winStart = new Date(startMs - 3_600_000).toISOString();
        const winEnd = new Date(startMs + DURATION_MS + 3_600_000).toISOString();
        free60 = await fetchCalSlots(env, winStart, winEnd, fetcher);
      } catch {
        return json(502, { error: 'calendar_unavailable' });
      }
      if (!free60.includes(startUtc)) {
        return json(409, { error: 'slot_taken' });
      }

      const laDay = laDateOf(startUtc);
      const id = crypto.randomUUID();
      const holdExpiresAt = nowSec + HOLD_SECONDS;

      await env.DB.prepare("DELETE FROM consultations WHERE status = 'pending' AND hold_expires_at <= ?")
        .bind(nowSec)
        .run();

      const claim = await env.DB.prepare(
        `INSERT INTO consultations (
           id, la_day, start_utc, end_utc, time_zone, lang, name, email, company, notes,
           status, hold_expires_at, created_at, updated_at
         )
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?
         WHERE NOT EXISTS (
           SELECT 1 FROM consultations
           WHERE la_day = ?
             AND (status IN ('booked', 'paid_booking', 'paid_manual_confirm')
                  OR (status = 'pending' AND hold_expires_at > ?))
         )`,
      )
        .bind(
          id,
          laDay,
          startUtc,
          endUtc,
          timeZone,
          lang,
          name,
          email,
          company,
          notes,
          holdExpiresAt,
          nowIso,
          nowIso,
          laDay,
          nowSec,
        )
        .run();

      if (!claim?.meta?.changes) {
        return json(409, { error: 'day_taken' });
      }

      try {
        const session = await createStripeCheckout(
          env,
          {
            id,
            laDay,
            startUtc,
            lang,
            email,
            company,
            holdExpiresAt,
            siteOrigin: ORIGINS.has(allowedOrigin) ? 'https://korets.net' : allowedOrigin,
          },
          fetcher,
        );
        await env.DB.prepare('UPDATE consultations SET stripe_session_id = ?, updated_at = ? WHERE id = ?')
          .bind(session.sessionId, nowIso, id)
          .run();
        return json(200, session);
      } catch {
        await env.DB.prepare("DELETE FROM consultations WHERE id = ? AND status = 'pending'")
          .bind(id)
          .run();
        return json(502, { error: 'stripe_checkout_failed' });
      }
    }

    if (request.method === 'POST' && path === '/api/consultation/webhook/stripe') {
      if (!env.DB || typeof env.STRIPE_WEBHOOK_SECRET !== 'string' || !WHSEC_RE.test(env.STRIPE_WEBHOOK_SECRET)) {
        return json(503, { error: 'webhook_not_configured' });
      }
      const raw = await request.text();
      if (raw.length > 65536) return json(413, { error: 'payload_too_large' });
      const sig = request.headers.get('Stripe-Signature') || '';
      const valid = await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, sig, raw, nowMs);
      if (!valid) return json(401, { error: 'invalid_signature' });

      let event;
      try {
        event = JSON.parse(raw);
      } catch {
        return json(400, { error: 'invalid_json' });
      }
      if (typeof event?.livemode === 'boolean' && event.livemode !== (stripeMode(env) === 'live')) {
        return json(400, { error: 'livemode_mismatch' });
      }
      const eventId = tidy(event?.id, 120);
      const eventType = tidy(event?.type, 120);
      if (!/^evt_[A-Za-z0-9_]{6,120}$/.test(eventId)) return json(400, { error: 'invalid_event' });

      const dedup = await env.DB.prepare(
        'INSERT OR IGNORE INTO stripe_events (event_id, event_type, processed_at) VALUES (?, ?, ?)',
      )
        .bind(eventId, eventType, nowIso)
        .run();
      if (!dedup?.meta?.changes) {
        return json(200, { received: true, duplicate: true });
      }

      const obj = event?.data?.object || {};
      const consultId = tidy(obj?.metadata?.consultation_id || obj?.client_reference_id, 80);
      const sessionId = tidy(obj?.id, 200);

      if (eventType === 'checkout.session.expired') {
        await env.DB.prepare(
          "UPDATE consultations SET status = 'expired', updated_at = ? WHERE (id = ? OR stripe_session_id = ?) AND status = 'pending'",
        )
          .bind(nowIso, consultId, sessionId)
          .run();
        return json(200, { received: true });
      }

      if (eventType === 'checkout.session.completed' || eventType === 'checkout.session.async_payment_succeeded') {
        const expectedCents = Number(env.PRICE_CENTS || 20000);
        if (obj?.payment_status !== 'paid' || Number(obj?.amount_total) !== expectedCents || String(obj?.currency || '').toLowerCase() !== 'usd') {
          return json(200, { received: true, ignored: true });
        }

        const row = await env.DB.prepare(
          'SELECT * FROM consultations WHERE id = ? OR stripe_session_id = ? LIMIT 1',
        )
          .bind(consultId, sessionId)
          .first();
        if (!row) return json(200, { received: true, unknown_consultation: true });
        if (row.status === 'booked') return json(200, { received: true, already_booked: true });

        const paymentIntent = tidy(String(obj?.payment_intent || ''), 120);
        await env.DB.prepare(
          "UPDATE consultations SET status = 'paid_booking', stripe_session_id = COALESCE(stripe_session_id, ?), stripe_payment_intent = ?, updated_at = ? WHERE id = ?",
        )
          .bind(sessionId || null, paymentIntent || null, nowIso, row.id)
          .run();

        const updatedRow = { ...row, stripe_session_id: row.stripe_session_id || sessionId, stripe_payment_intent: paymentIntent };
        let calResult = { booked: false };
        try {
          calResult = await bookCalEvent(env, updatedRow, fetcher);
        } catch {
          calResult = { booked: false };
        }

        if (calResult.booked) {
          await env.DB.prepare(
            "UPDATE consultations SET status = 'booked', cal_booking_uid = ?, updated_at = ? WHERE id = ?",
          )
            .bind(calResult.uid, nowIso, row.id)
            .run();
        } else {
          await env.DB.prepare(
            "UPDATE consultations SET status = 'paid_manual_confirm', updated_at = ? WHERE id = ?",
          )
            .bind(nowIso, row.id)
            .run();
        }
        return json(200, { received: true, booked: calResult.booked });
      }

      return json(200, { received: true, ignored: true });
    }

    return json(404, { error: 'not_found' });
  };
}

export default {
  fetch: createHandler(),
};
