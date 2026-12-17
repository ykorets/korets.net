import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createHandler, verifyStripeSignature, verifyCalcomSignature, laDateOf } from './worker.js';

// Minimal in-memory D1 mock supporting consultations & stripe_events queries.
function createMockDb() {
  const consultations = new Map();
  const events = new Set();

  return {
    consultations,
    prepare(sql) {
      let bound = [];
      const stmt = {
        bind(...args) {
          bound = args;
          return stmt;
        },
        async all() {
          if (sql.includes('SELECT DISTINCT la_day FROM consultations')) {
            const nowSec = bound[bound.length - 1];
            const days = new Set(bound.slice(0, -1));
            const out = [];
            for (const r of consultations.values()) {
              const active =
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status) ||
                (r.status === 'pending' && r.hold_expires_at > nowSec);
              if (days.has(r.la_day) && active) out.push({ la_day: r.la_day });
            }
            return { results: out };
          }
          if (sql.includes("SELECT start_utc, end_utc FROM consultations WHERE status = 'pending'")) {
            const nowSec = bound[0];
            const out = [];
            for (const r of consultations.values()) {
              if (r.status === 'pending' && r.hold_expires_at > nowSec) {
                out.push({ start_utc: r.start_utc, end_utc: r.end_utc });
              }
            }
            return { results: out };
          }
          return { results: [] };
        },
        async first() {
          if (sql.includes('WHERE stripe_session_id = ?')) {
            for (const r of consultations.values()) {
              if (r.stripe_session_id === bound[0]) return r;
            }
            return null;
          }
          if (sql.includes('WHERE id = ? OR stripe_session_id = ?')) {
            for (const r of consultations.values()) {
              if (r.id === bound[0] || (bound[1] && r.stripe_session_id === bound[1])) return r;
            }
            return null;
          }
          return null;
        },
        async run() {
          if (sql.startsWith("DELETE FROM consultations WHERE status = 'pending'")) {
            const nowSec = bound[0];
            let changes = 0;
            for (const [k, r] of consultations.entries()) {
              if (r.status === 'pending' && r.hold_expires_at <= nowSec) {
                consultations.delete(k);
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (sql.startsWith("DELETE FROM consultations WHERE id = ?")) {
            const r = consultations.get(bound[0]);
            if (r && r.status === 'pending') {
              consultations.delete(bound[0]);
              return { meta: { changes: 1 } };
            }
            if (sql.includes("SET status = 'cancelled'")) {
            let changes = 0;
            for (const r of consultations.values()) {
              if (
                (r.cal_booking_uid === bound[1] || (bound[3] !== '' && r.id === bound[2])) &&
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status)
              ) {
                r.status = 'cancelled';
                r.updated_at = bound[0];
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (sql.includes('UPDATE consultations SET la_day = ?, start_utc = ?, end_utc = ?, cal_booking_uid = ?')) {
            let changes = 0;
            for (const r of consultations.values()) {
              if (
                (r.cal_booking_uid === bound[5] || r.cal_booking_uid === bound[6] || (bound[8] !== '' && r.id === bound[7])) &&
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status)
              ) {
                r.la_day = bound[0];
                r.start_utc = bound[1];
                r.end_utc = bound[2];
                r.cal_booking_uid = bound[3];
                r.updated_at = bound[4];
                changes++;
              }
            }
            return { meta: { changes } };
          }
          return { meta: { changes: 0 } };
          }
          if (sql.includes('INSERT INTO consultations')) {
            const [id, la_day, start_utc, end_utc, time_zone, lang, name, email, company, notes, hold_expires_at, created_at, updated_at, checkDay, nowSec] = bound;
            for (const r of consultations.values()) {
              const active =
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status) ||
                (r.status === 'pending' && r.hold_expires_at > nowSec);
              if (r.la_day === checkDay && active) return { meta: { changes: 0 } };
            }
            consultations.set(id, {
              id, la_day, start_utc, end_utc, time_zone, lang, name, email, company, notes,
              status: 'pending', hold_expires_at, stripe_session_id: null, stripe_payment_intent: null,
              cal_booking_uid: null, created_at, updated_at,
            });
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('UPDATE consultations SET stripe_session_id = ?')) {
            const r = consultations.get(bound[2]);
            if (r) { r.stripe_session_id = bound[0]; r.updated_at = bound[1]; }
            return { meta: { changes: r ? 1 : 0 } };
          }
          if (sql.includes('INSERT OR IGNORE INTO stripe_events')) {
            if (events.has(bound[0])) return { meta: { changes: 0 } };
            events.add(bound[0]);
            return { meta: { changes: 1 } };
          }
          if (sql.includes("SET status = 'paid_booking'")) {
            const r = consultations.get(bound[3]);
            if (r) {
              r.status = 'paid_booking';
              r.stripe_session_id = r.stripe_session_id || bound[0];
              r.stripe_payment_intent = bound[1];
              r.updated_at = bound[2];
            }
            return { meta: { changes: r ? 1 : 0 } };
          }
          if (sql.includes("SET status = 'booked'")) {
            const r = consultations.get(bound[2]);
            if (r) { r.status = 'booked'; r.cal_booking_uid = bound[0]; r.updated_at = bound[1]; }
            return { meta: { changes: r ? 1 : 0 } };
          }
          if (sql.includes("SET status = 'paid_manual_confirm'")) {
            const r = consultations.get(bound[1]);
            if (r) { r.status = 'paid_manual_confirm'; r.updated_at = bound[0]; }
            return { meta: { changes: r ? 1 : 0 } };
          }
          if (sql.includes("SET status = 'expired'")) {
            let changes = 0;
            for (const r of consultations.values()) {
              if ((r.id === bound[1] || r.stripe_session_id === bound[2]) && r.status === 'pending') {
                r.status = 'expired';
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (sql.includes("SET status = 'cancelled'")) {
            let changes = 0;
            for (const r of consultations.values()) {
              if (
                (r.cal_booking_uid === bound[1] || (bound[3] !== '' && r.id === bound[2])) &&
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status)
              ) {
                r.status = 'cancelled';
                r.updated_at = bound[0];
                changes++;
              }
            }
            return { meta: { changes } };
          }
          if (sql.includes('UPDATE consultations SET la_day = ?, start_utc = ?, end_utc = ?, cal_booking_uid = ?')) {
            let changes = 0;
            for (const r of consultations.values()) {
              if (
                (r.cal_booking_uid === bound[5] || r.cal_booking_uid === bound[6] || (bound[8] !== '' && r.id === bound[7])) &&
                ['booked', 'paid_booking', 'paid_manual_confirm'].includes(r.status)
              ) {
                r.la_day = bound[0];
                r.start_utc = bound[1];
                r.end_utc = bound[2];
                r.cal_booking_uid = bound[3];
                r.updated_at = bound[4];
                changes++;
              }
            }
            return { meta: { changes } };
          }
          return { meta: { changes: 0 } };
        },
      };
      return stmt;
    },
  };
}

function signStripe(secret, body, tsSec) {
  const mac = createHmac('sha256', secret).update(`${tsSec}.${body}`).digest('hex');
  return `t=${tsSec},v1=${mac}`;
}

test('full lifecycle: 60m slots from 15m schedule -> 1/day checkout hold -> signed Stripe webhook -> Cal.com booking', async () => {
  const fixedNow = Date.parse('2026-12-14T14:00:00.000Z'); // Mon 06:00 LA
  const db = createMockDb();
  let calBookedPayload = null;

  let stripeFormBody = '';

  const mockFetch = async (url, init = {}) => {
    if (url.includes('/api/trpc/slots/getSchedule')) {
      // 4 consecutive 15-min slots on 2026-12-16 (17:00..17:45Z = 09:00..10:00 LA), plus isolated 15-min slot at 19:00Z (not 60m!)
      return new Response(
        JSON.stringify({
          result: {
            data: {
              json: {
                slots: {
                  '2026-12-16': [
                    { time: '2026-12-16T17:00:00.000Z' },
                    { time: '2026-12-16T17:15:00.000Z' },
                    { time: '2026-12-16T17:30:00.000Z' },
                    { time: '2026-12-16T17:45:00.000Z' },
                    { time: '2026-12-16T19:00:00.000Z' },
                  ],
                },
              },
            },
          },
        }),
        { status: 200 },
      );
    }
    if (url.includes('api.stripe.com/v1/checkout/sessions')) {
      stripeFormBody = String(init.body || '');
      return new Response(
        JSON.stringify({
          id: 'cs_live_a1B2c3D4e5F6g7H8i9J0',
          url: 'https://checkout.stripe.com/c/pay/cs_live_a1B2c3D4e5F6g7H8i9J0',
          livemode: true,
        }),
        { status: 200 },
      );
    }
    if (url.includes('/api/book/event')) {
      calBookedPayload = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          uid: 'calUidPaidConsult12345',
          startTime: calBookedPayload.start,
          endTime: calBookedPayload.end,
          status: 'ACCEPTED',
        }),
        { status: 200 },
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  const env = {
    DB: db,
    STRIPE_MODE: 'live',
    STRIPE_SECRET_KEY: ['rk', 'live', 'MockUnitTestKey1234567890'].join('_'),
    STRIPE_WEBHOOK_SECRET: ['whsec', 'MockUnitTestSecret123456'].join('_'),
    CALCOM_ORIGIN: 'https://book.korets.net',
    CALCOM_USER: 'korets',
    CALCOM_PAID_EVENT_ID: '0', // tests 4x15m fallback for slots, then we enable ID for webhook booking
    PRICE_CENTS: '20000',
  };
  const handler = createHandler({ fetcher: mockFetch, now: () => fixedNow });

  // 1. GET /slots filters out isolated 15m slot and returns only genuine 60m window 17:00Z
  const slotsRes = await handler(new Request('https://korets.net/api/consultation/slots'), env);
  assert.equal(slotsRes.status, 200);
  assert.equal(slotsRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const slotsBody = await slotsRes.json();
  assert.equal(slotsBody.days.length, 1);
  assert.equal(slotsBody.days[0].date, '2026-12-16');
  assert.deepEqual(slotsBody.days[0].slots, ['2026-12-16T17:00:00.000Z']);

  // 2. POST /checkout reserves 2026-12-16 and creates HutFlex Stripe Checkout Session
  const checkoutReq = new Request('https://korets.net/api/consultation/checkout', {
    method: 'POST',
    headers: {
      Origin: 'https://korets.net',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      startUtc: '2026-12-16T17:00:00.000Z',
      timeZone: 'Europe/Kyiv',
      lang: 'uk',
      name: 'Олександр Коваль',
      email: 'alex@company.ua',
      company: 'Koval Logistics',
      notes: 'Логістична компанія, 35 працівників, хочемо прибрати ручні звірки і втрати заявок.',
    }),
  });
  const checkoutRes = await handler(checkoutReq, env);
  assert.equal(checkoutRes.status, 200);
  const checkoutBody = await checkoutRes.json();
  assert.equal(checkoutBody.sessionId, 'cs_live_a1B2c3D4e5F6g7H8i9J0');
  const stripeParams = new URLSearchParams(stripeFormBody);
  assert.equal(stripeParams.get('payment_intent_data[receipt_email]'), 'alex@company.ua');
  assert.equal(stripeParams.get('line_items[0][price_data][product_data][images][0]'), 'https://korets.net/img/yaro-portrait.webp');
  assert.ok((stripeParams.get('custom_text[submit][message]') || '').includes('HutFlex LLC · korets.net'));

  // 3. Second checkout attempt on the same LA day is rejected with 409 day_taken (max 1 slot/day!)
  const secondReq = new Request('https://korets.net/api/consultation/checkout', {
    method: 'POST',
    headers: { Origin: 'https://korets.net', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      startUtc: '2026-12-16T17:00:00.000Z',
      timeZone: 'America/Los_Angeles',
      lang: 'ru',
      name: 'Иван',
      email: 'ivan@biz.com',
      company: 'Biz LLC',
      notes: 'Строительная компания в США, 20 человек.',
    }),
  });
  const secondRes = await handler(secondReq, env);
  assert.equal(secondRes.status, 409);
  assert.equal((await secondRes.json()).error, 'day_taken');

  // 4. Signed Stripe webhook fulfills booking in book.korets.net (routing UK order to UK paid eventTypeId)
  env.CALCOM_PAID_EVENT_ID = '19';
  env.CALCOM_PAID_EVENT_SLUG = 'biz-ai-60m-p9x4';
  env.CALCOM_PAID_EVENT_ID_UK = '21';
  env.CALCOM_PAID_EVENT_SLUG_UK = 'biz-ai-60m-uk-p9x4';
  env.CALCOM_WEBHOOK_SECRET = 'mockCalcomWebhookSecret0123456789abcdef';
  const row = [...db.consultations.values()][0];
  const eventPayload = JSON.stringify({
    id: 'evt_1PaidConsultTest12345',
    type: 'checkout.session.completed',
    livemode: true,
    data: {
      object: {
        id: 'cs_live_a1B2c3D4e5F6g7H8i9J0',
        payment_status: 'paid',
        amount_total: 20000,
        currency: 'usd',
        payment_intent: 'pi_3HutFlexPaid12345',
        metadata: { consultation_id: row.id },
      },
    },
  });
  const sig = signStripe(env.STRIPE_WEBHOOK_SECRET, eventPayload, Math.floor(fixedNow / 1000));
  const whRes = await handler(
    new Request('https://korets.net/api/consultation/webhook/stripe', {
      method: 'POST',
      headers: { 'Stripe-Signature': sig },
      body: eventPayload,
    }),
    env,
  );
  assert.equal(whRes.status, 200);
  const whBody = await whRes.json();
  assert.equal(whBody.booked, true);
  assert.equal(calBookedPayload.eventTypeId, 21);
  assert.equal(calBookedPayload.language, 'uk');
  assert.equal(calBookedPayload.responses.email, 'alex@company.ua');
  assert.ok(!calBookedPayload.responses.notes.includes('Компания'));

  // 5. Status endpoint confirms booked state without leaking raw email PII
  const stRes = await handler(
    new Request('https://korets.net/api/consultation/status?session_id=cs_live_a1B2c3D4e5F6g7H8i9J0'),
    env,
  );
  assert.equal(stRes.status, 200);
  const stBody = await stRes.json();
  assert.equal(stBody.status, 'booked');
  assert.equal(stBody.paid, true);
  assert.equal(stBody.email, undefined);
  assert.equal(stBody.maskedEmail, 'al***@company.ua');

  // 6. Signed Cal.com BOOKING_RESCHEDULED webhook frees 2026-12-16 and locks 2026-12-17 in D1
  const reschedBody = JSON.stringify({
    triggerEvent: 'BOOKING_RESCHEDULED',
    payload: {
      uid: 'calUidRescheduled777',
      rescheduleUid: 'calUidPaidConsult12345',
      startTime: '2026-12-17T18:00:00.000Z',
      endTime: '2026-12-17T19:00:00.000Z',
      metadata: { consultationId: row.id },
    },
  });
  const calSig = createHmac('sha256', env.CALCOM_WEBHOOK_SECRET).update(reschedBody).digest('hex');
  assert.equal(await verifyCalcomSignature(env.CALCOM_WEBHOOK_SECRET, calSig, reschedBody), true);
  const calWhRes = await handler(
    new Request('https://korets.net/api/consultation/webhook/calcom', {
      method: 'POST',
      headers: { 'X-Cal-Signature-256': calSig },
      body: reschedBody,
    }),
    env,
  );
  assert.equal(calWhRes.status, 200);
  assert.equal((await calWhRes.json()).laDay, '2026-12-17');
  assert.equal(row.la_day, '2026-12-17');
  assert.equal(row.cal_booking_uid, 'calUidRescheduled777');

  // 7. Signed Cal.com BOOKING_CANCELLED webhook marks row cancelled so day reopens
  const cancelBody = JSON.stringify({
    triggerEvent: 'BOOKING_CANCELLED',
    payload: {
      uid: 'calUidRescheduled777',
    },
  });
  const cancelSig = createHmac('sha256', env.CALCOM_WEBHOOK_SECRET).update(cancelBody).digest('hex');
  const cancelRes = await handler(
    new Request('https://korets.net/api/consultation/webhook/calcom', {
      method: 'POST',
      headers: { 'X-Cal-Signature-256': cancelSig },
      body: cancelBody,
    }),
    env,
  );
  assert.equal(cancelRes.status, 200);
  assert.equal(row.status, 'cancelled');
});

test('Stripe webhook signature verification rejects tampered body and stale timestamp', async () => {
  const secret = ['whsec', 'MOCK_SECRET_FOR_UNIT_TEST_ONLY'].join('_');
  const nowMs = 1_760_000_000_000;
  const ts = Math.floor(nowMs / 1000);
  const raw = '{"id":"evt_123"}';
  const sig = signStripe(secret, raw, ts);

  assert.equal(await verifyStripeSignature(secret, sig, raw, nowMs), true);
  assert.equal(await verifyStripeSignature(secret, sig, '{"id":"evt_999"}', nowMs), false);
  assert.equal(await verifyStripeSignature(secret, sig, raw, nowMs + 400_000), false);
  assert.equal(laDateOf('2026-12-17T02:00:00.000Z'), '2026-12-16');
});

test('private 30-min DM invite route enforces INVITE_TOKEN on short /m/<code> and books eventTypeId 20', async () => {
  const db = createMockDb();
  const fixedNow = Date.parse('2026-12-15T18:00:00.000Z');
  const inviteToken = 'k9x4p2';
  let bookedInvitePayload = null;

  const mockFetch = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/api/trpc/slots/getSchedule')) {
      return new Response(
        JSON.stringify({
          result: {
            data: {
              json: {
                slots: {
                  '2026-12-16': [
                    { time: '2026-12-16T17:00:00.000Z' },
                    { time: '2026-12-16T17:30:00.000Z' },
                  ],
                },
              },
            },
          },
        }),
        { status: 200 },
      );
    }
    if (u.endsWith('/api/book/event')) {
      bookedInvitePayload = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          uid: 'calUidPrivateInvite30m',
          startTime: bookedInvitePayload.start,
          endTime: bookedInvitePayload.end,
          status: 'ACCEPTED',
        }),
        { status: 200 },
      );
    }
    throw new Error(`Unexpected fetch: ${u}`);
  };

  const env = {
    DB: db,
    INVITE_TOKEN: inviteToken,
    CALCOM_ORIGIN: 'https://book.korets.net',
    CALCOM_USER: 'korets',
    CALCOM_INVITE_EVENT_ID: '20',
    CALCOM_INVITE_EVENT_SLUG: 'private-dm-30m-k7v2',
    CALCOM_INVITE_EVENT_ID_RU: '22',
    CALCOM_INVITE_EVENT_SLUG_RU: 'private-dm-30m-ru-k7v2',
    CALCOM_INVITE_EVENT_ID_UK: '23',
    CALCOM_INVITE_EVENT_SLUG_UK: 'private-dm-30m-uk-k7v2',
  };
  const handler = createHandler({ fetcher: mockFetch, now: () => fixedNow });

  // Missing or wrong key returns 404 on both /m/ and /invite/
  const bad1 = await handler(new Request('https://korets.net/m/'), env);
  assert.equal(bad1.status, 404);
  const bad2 = await handler(new Request('https://korets.net/m/wrong9'), env);
  assert.equal(bad2.status, 404);
  const badSlots = await handler(new Request('https://korets.net/api/consultation/invite/slots'), env);
  assert.equal(badSlots.status, 404);

  // System language priority: English OS (even with secondary uk) renders English
  const enPage = await handler(
    new Request(`https://korets.net/m/${inviteToken}`, {
      headers: { 'Accept-Language': 'en-US,en;q=0.9,uk;q=0.8,ru;q=0.7' },
    }),
    env,
  );
  assert.equal(enPage.status, 200);
  assert.equal(enPage.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(enPage.headers.get('Referrer-Policy'), 'no-referrer');
  const enHtml = await enPage.text();
  assert.ok(enHtml.includes('Call with Yaro Korets'));
  assert.ok(enHtml.includes('Personal invitation · 30 min'));
  assert.ok(enHtml.includes('New York'));
  assert.ok(enHtml.includes('Miami'));
  assert.ok(enHtml.includes('id="tz-custom-box"'));
  assert.ok(enHtml.includes('id="done-ics-btn"'));

  // Russian OS renders Russian
  const ruPage = await handler(
    new Request(`https://korets.net/m/${inviteToken}`, {
      headers: { 'Accept-Language': 'ru-RU,ru;q=0.9,en-US;q=0.8' },
    }),
    env,
  );
  assert.ok((await ruPage.text()).includes('Встреча с Ярославом Корцем'));

  // Ukrainian OS renders Ukrainian
  const ukPage = await handler(
    new Request(`https://korets.net/m/${inviteToken}`, {
      headers: { 'Accept-Language': 'uk-UA,uk;q=0.9,en;q=0.7' },
    }),
    env,
  );
  assert.ok((await ukPage.text()).includes('Зустріч із Ярославом Корцем'));

  // Active 60m Stripe hold on 17:00-18:00 hides overlapping 30m invite slots, so let's add hold only on 17:00-17:30
  db.consultations.set('hold1', {
    id: 'hold1',
    la_day: '2026-12-16',
    start_utc: '2026-12-16T17:00:00.000Z',
    end_utc: '2026-12-16T17:30:00.000Z',
    status: 'pending',
    hold_expires_at: Math.floor(fixedNow / 1000) + 900,
  });

  const slotsRes = await handler(
    new Request('https://korets.net/api/consultation/invite/slots', {
      headers: { 'X-Invite-Key': inviteToken },
    }),
    env,
  );
  assert.equal(slotsRes.status, 200);
  const slotsJson = await slotsRes.json();
  assert.deepEqual(slotsJson.days[0].slots, ['2026-12-16T17:30:00.000Z']);

  // Book free 30-min meeting via authenticated invite endpoint
  const bookRes = await handler(
    new Request('https://korets.net/api/consultation/invite/book', {
      method: 'POST',
      headers: {
        Origin: 'https://korets.net',
        'Content-Type': 'application/json',
        'X-Invite-Key': inviteToken,
      },
      body: JSON.stringify({
        startUtc: '2026-12-16T17:30:00.000Z',
        name: 'Дмитро',
        email: 'dmytro@example.com',
        notes: 'Партнерство',
        timeZone: 'Europe/Kyiv',
        lang: 'uk',
        website: '',
      }),
    }),
    env,
  );
  assert.equal(bookRes.status, 200);
  const bookJson = await bookRes.json();
  assert.equal(bookJson.booked, true);
  assert.equal(bookedInvitePayload.eventTypeId, 23);
  assert.equal(bookedInvitePayload.language, 'uk');
  assert.equal(bookedInvitePayload.responses.notes, 'Партнерство');
  assert.equal(bookedInvitePayload.end, '2026-12-16T18:00:00.000Z');
});
