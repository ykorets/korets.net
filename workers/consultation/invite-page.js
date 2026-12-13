// Private 30-minute DM invite page & token verification for korets.net/m/<key> (and /invite/<key>)
// Security:
// - INVITE_TOKEN lives exclusively in Cloudflare Worker secrets (via korets-secret), never in Git.
// - Constant-time SHA-256 comparison rejects missing/invalid keys with 404 Not Found.
// - Strict noindex/nofollow/noarchive + Referrer-Policy: no-referrer + Cache-Control: no-store
//   prevent search indexing and HTTP Referer leakage of the private URL.

const INVITE_KEY_RE = /^[A-Za-z0-9_-]{5,128}$/;
const encoder = new TextEncoder();

export async function verifyInviteToken(expected, candidate) {
  if (typeof expected !== 'string' || !INVITE_KEY_RE.test(expected)) return false;
  if (typeof candidate !== 'string' || !INVITE_KEY_RE.test(candidate)) return false;
  const [aBuf, bBuf] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(candidate)),
  ]);
  const a = new Uint8Array(aBuf);
  const b = new Uint8Array(bBuf);
  let diff = 0;
  for (let i = 0; i < 32; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function parseInviteRoute(pathname) {
  const m = /^\/(?:(uk|ru|en)\/)?(?:m|invite)(?:\/([^/]*))?\/?$/.exec(pathname);
  if (!m) return null;
  return {
    routeLang: m[1] || null,
    key: m[2] || '',
  };
}

export function detectInviteLang(routeLang, searchParams, acceptLanguage = '') {
  if (routeLang === 'uk' || routeLang === 'ru' || routeLang === 'en') return routeLang;
  const qParam = (searchParams?.get('lang') || '').toLowerCase();
  if (qParam === 'uk' || qParam === 'ru' || qParam === 'en') return qParam;

  const raw = String(acceptLanguage || '').trim();
  if (!raw) return 'en';

  const parsed = raw
    .split(',')
    .map((part, idx) => {
      const pieces = part.trim().split(';');
      const tag = (pieces[0] || '').trim().toLowerCase();
      const base = tag.split('-')[0];
      let q = 1;
      for (let i = 1; i < pieces.length; i++) {
        const m = /^q\s*=\s*([0-9.]+)$/i.exec(pieces[i].trim());
        if (m) {
          const v = Number(m[1]);
          if (Number.isFinite(v)) q = v;
        }
      }
      return { base, q, idx };
    })
    .filter((x) => x.base && x.q > 0)
    .sort((a, b) => (b.q !== a.q ? b.q - a.q : a.idx - b.idx));

  for (const item of parsed) {
    if (item.base === 'uk' || item.base === 'ua') return 'uk';
    if (item.base === 'ru') return 'ru';
    if (item.base === 'en') return 'en';
  }
  return 'en';
}

const SSR_COPY = {
  uk: {
    htmlLang: 'uk',
    title: 'Особиста зустріч (30 хв) — Ярослав Корець',
    desc: 'Закрите запрошення на 30-хвилинну онлайн-зустріч у Google Meet із Ярославом Корцем.',
    brandSub: 'korets.net',
    badge: 'Персональне запрошення · 30 хв',
    heading: 'Зустріч із Ярославом Корцем',
    sub: 'Оберіть зручний час — запрошення з посиланням на Google Meet одразу надійде на пошту.',
    pillDur: '30 хвилин',
    stepDay: 'Оберіть день',
    tzLabel: 'Часовий пояс:',
    loading: 'Завантажую вільні вікна з календаря…',
    stepTime: 'Оберіть час',
    pickedLabel: 'Обраний час',
    lblName: 'Ваше ім’я',
    phName: 'Олександр',
    lblEmail: 'Email (для запрошення)',
    lblNotes: 'Про що поговоримо? (необов’язково)',
    phNotes: 'Коротко напишіть тему або посилання, щоб я міг підготуватися.',
    submit: 'Призначити зустріч',
    fine: 'У листі з підтвердженням буде посилання на Google Meet і можливість перенести зустріч в один клік.',
    doneTag: '✓ Зустріч у календарі',
    doneTitle: 'Запрошення надіслано на пошту',
    doneSub: 'Посилання на Google Meet уже в листі та події календаря.',
    doneLblWhen: 'Дата і час',
    doneLblFmt: 'Формат',
    doneFmtVal: 'Google Meet · 30 хвилин',
    doneIcsBtn: 'Додати в календар (.ics)',
    doneNote: 'Якщо плани зміняться, у листі є посилання для перенесення в один клік. Щоб надіслати матеріали заздалегідь — просто дайте відповідь на лист.',
  },
  ru: {
    htmlLang: 'ru',
    title: 'Личная встреча (30 мин) — Ярослав Корец',
    desc: 'Закрытое приглашение на 30-минутную онлайн-встречу в Google Meet с Ярославом Корцем.',
    brandSub: 'korets.net',
    badge: 'Персональное приглашение · 30 мин',
    heading: 'Встреча с Ярославом Корцем',
    sub: 'Выберите удобное время — приглашение со ссылкой на Google Meet сразу придёт на почту.',
    pillDur: '30 минут',
    stepDay: 'Выберите день',
    tzLabel: 'Часовой пояс:',
    loading: 'Загружаю свободные окна из календаря…',
    stepTime: 'Выберите время',
    pickedLabel: 'Выбранное время',
    lblName: 'Ваше имя',
    phName: 'Александр',
    lblEmail: 'Email (для приглашения)',
    lblNotes: 'О чём поговорим? (необязательно)',
    phNotes: 'Коротко напишите тему или ссылку, чтобы я мог подготовиться.',
    submit: 'Назначить встречу',
    fine: 'В письме с подтверждением будет ссылка на Google Meet и возможность перенести встречу в один клик.',
    doneTag: '✓ Встреча в календаре',
    doneTitle: 'Приглашение отправлено на почту',
    doneSub: 'Ссылка на Google Meet уже внутри письма и события в календаре.',
    doneLblWhen: 'Дата и время',
    doneLblFmt: 'Формат',
    doneFmtVal: 'Google Meet · 30 минут',
    doneIcsBtn: 'Добавить в календарь (.ics)',
    doneNote: 'Если понадобится поменять время, в письме есть ссылка для переноса в один клик. Чтобы прислать материалы заранее — просто ответьте на письмо.',
  },
  en: {
    htmlLang: 'en',
    title: 'Call with Yaro Korets (30 min)',
    desc: 'Private invitation to a 30-minute Google Meet call with Yaro Korets.',
    brandSub: 'korets.net',
    badge: 'Personal invitation · 30 min',
    heading: 'Call with Yaro Korets',
    sub: 'Pick a time that works for you — a calendar invite with a Google Meet link will arrive right away.',
    pillDur: '30 minutes',
    stepDay: 'Select a day',
    tzLabel: 'Time zone:',
    loading: 'Loading live availability…',
    stepTime: 'Select a time',
    pickedLabel: 'Selected time',
    lblName: 'Your name',
    phName: 'Alex',
    lblEmail: 'Email (for calendar invite)',
    lblNotes: 'What would you like to discuss? (optional)',
    phNotes: 'A quick note or link so I have context before we talk.',
    submit: 'Schedule meeting',
    fine: 'Your confirmation email includes the Google Meet link plus one-click reschedule.',
    doneTag: '✓ Meeting scheduled',
    doneTitle: 'Invite sent to your email',
    doneSub: 'Your Google Meet link is in the email and calendar invite.',
    doneLblWhen: 'Date & time',
    doneLblFmt: 'Format',
    doneFmtVal: 'Google Meet · 30 minutes',
    doneIcsBtn: 'Add to calendar (.ics)',
    doneNote: 'Need a different time later? Use the one-click reschedule link in the email, or simply reply to share anything beforehand.',
  },
};

export function inviteSecurityHeaders(contentType = 'text/html; charset=utf-8') {
  return {
    'Content-Type': contentType,
    'Cache-Control': 'no-store, private',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };
}

export function renderInviteNotFoundResponse() {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <meta name="referrer" content="no-referrer">
  <title>404 — Page not found · korets.net</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08070C;color:#F5F3FF;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:24px}
    .box{max-width:420px;text-align:center}
    .code{font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#A78BFA;margin-bottom:10px}
    h1{font-size:26px;margin:0 0 10px;font-weight:650}
    p{color:#9CA3AF;font-size:15px;line-height:1.55;margin:0 0 22px}
    a{display:inline-block;padding:11px 20px;border-radius:10px;background:rgba(139,92,246,.16);border:1px solid rgba(139,92,246,.38);color:#F5F3FF;text-decoration:none;font-size:14px;font-weight:500}
    a:hover{background:rgba(139,92,246,.26)}
  </style>
</head>
<body>
  <main class="box">
    <div class="code">404</div>
    <h1>Page not found</h1>
    <p>This link is invalid or no longer active.</p>
    <a href="https://korets.net/">korets.net</a>
  </main>
</body>
</html>`;
  return new Response(html, { status: 404, headers: inviteSecurityHeaders() });
}

function escAttr(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderInvitePageResponse({ inviteKey, initialLang = 'en', forcedLang = false, cfCity = '' }) {
  const lang = SSR_COPY[initialLang] ? initialLang : 'en';
  const meta = SSR_COPY[lang];

  const html = `<!doctype html>
<html lang="${meta.htmlLang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <meta name="referrer" content="no-referrer">
  <title>${escAttr(meta.title)}</title>
  <meta name="description" content="${escAttr(meta.desc)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${escAttr(meta.title)}">
  <meta property="og:description" content="${escAttr(meta.desc)}">
  <meta property="og:image" content="https://korets.net/img/yaro-portrait.webp">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>
    :root {
      --bg: #08070C;
      --card: #100E18;
      --card-2: #151221;
      --border: rgba(255,255,255,0.09);
      --border-strong: rgba(167,139,250,0.42);
      --text: #F6F5FA;
      --muted: #A1A0B3;
      --accent: #8B5CF6;
      --accent-2: #A78BFA;
      --ok: #34D399;
      --danger: #F87171;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background:
        radial-gradient(720px 380px at 50% -80px, rgba(139,92,246,0.22), transparent 70%),
        var(--bg);
      color: var(--text);
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      padding: 24px 16px 56px;
    }
    .wrap {
      max-width: 680px;
      margin: 0 auto;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 28px;
      gap: 12px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      color: var(--text);
      text-decoration: none;
      font-weight: 700;
      font-size: 18px;
      letter-spacing: -0.02em;
    }
    .brand i { color: var(--accent-2); font-style: normal; }
    .brand-sub {
      font-size: 12px;
      font-weight: 500;
      color: var(--muted);
      padding-left: 10px;
      border-left: 1px solid var(--border);
    }
    .langs {
      display: inline-flex;
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 3px;
      gap: 2px;
    }
    .lang-btn {
      border: 0;
      background: transparent;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: all .15s ease;
    }
    .lang-btn[aria-pressed="true"] {
      background: rgba(139,92,246,0.28);
      color: #fff;
    }
    .card {
      background: linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01)), var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 28px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    }
    @media (max-width: 560px) {
      .card { padding: 20px 16px; border-radius: 16px; }
    }
    .host {
      display: flex;
      align-items: center;
      gap: 16px;
      padding-bottom: 22px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 22px;
    }
    .avatar {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      object-fit: cover;
      object-position: center 28%;
      border: 1.5px solid rgba(167,139,250,0.45);
      flex-shrink: 0;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #C4B5FD;
      background: rgba(139,92,246,0.14);
      border: 1px solid rgba(167,139,250,0.34);
      border-radius: 999px;
      padding: 4px 10px;
      margin-bottom: 8px;
    }
    .badge-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--ok);
    }
    h1 {
      font-size: clamp(21px, 3.6vw, 26px);
      line-height: 1.22;
      margin: 0 0 6px;
      letter-spacing: -0.02em;
    }
    .sub {
      margin: 0;
      color: var(--muted);
      font-size: 14.5px;
      line-height: 1.5;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 22px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: #DDD9F3;
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 7px 12px;
    }
    .step-label {
      font-size: 13px;
      font-weight: 600;
      color: #DDD9F3;
      margin: 0 0 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .tz-bar {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 12.5px;
      font-weight: 400;
      color: var(--muted);
      background: rgba(255,255,255,0.03);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 4px 6px 4px 11px;
    }
    .tz-current {
      color: #EDEBF8;
      font-weight: 550;
    }
    .tz-change-btn {
      background: rgba(139,92,246,0.2);
      border: 1px solid rgba(167,139,250,0.42);
      border-radius: 999px;
      color: #DDD6FE;
      font-size: 11.5px;
      font-weight: 600;
      font-family: inherit;
      padding: 3px 10px;
      cursor: pointer;
      transition: background .15s ease, border-color .15s ease;
    }
    .tz-change-btn:hover {
      background: rgba(139,92,246,0.34);
      border-color: var(--accent-2);
      color: #fff;
    }
    .tz-custom-box {
      margin: 2px 0 16px;
      padding: 13px;
      border-radius: 14px;
      background: var(--card-2);
      border: 1px solid var(--border-strong);
    }
    .tz-presets {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 10px;
    }
    .tz-chip {
      background: rgba(255,255,255,0.04);
      border: 1px solid var(--border);
      border-radius: 999px;
      color: #DDD9F3;
      font-size: 12px;
      font-family: inherit;
      padding: 5px 11px;
      cursor: pointer;
      transition: all .14s ease;
    }
    .tz-chip:hover {
      border-color: rgba(167,139,250,0.45);
      background: rgba(139,92,246,0.14);
    }
    .tz-chip[aria-pressed="true"] {
      background: rgba(139,92,246,0.28);
      border-color: var(--accent-2);
      color: #fff;
      font-weight: 600;
    }
    .tz-search-row {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
    }
    .tz-search-input {
      flex: 1;
      background: #0B0912;
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 8px 11px;
      color: var(--text);
      font-size: 14px;
      font-family: inherit;
      outline: none;
    }
    .tz-search-input:focus { border-color: var(--accent-2); }
    .tz-close-btn {
      background: transparent;
      border: 1px solid var(--border);
      border-radius: 9px;
      color: var(--muted);
      font-size: 12px;
      padding: 0 11px;
      cursor: pointer;
    }
    .tz-results {
      max-height: 176px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .tz-res-btn {
      text-align: left;
      background: rgba(255,255,255,0.03);
      border: 1px solid transparent;
      border-radius: 8px;
      color: var(--text);
      font-size: 13px;
      padding: 7px 10px;
      cursor: pointer;
    }
    .tz-res-btn:hover {
      background: rgba(139,92,246,0.18);
      border-color: rgba(167,139,250,0.34);
    }
    .days-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(116px, 1fr));
      gap: 8px;
      margin-bottom: 20px;
    }
    .day-btn {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 11px 10px;
      color: var(--text);
      text-align: left;
      cursor: pointer;
      transition: border-color .15s ease, background .15s ease;
    }
    .day-btn:hover { border-color: rgba(167,139,250,0.38); }
    .day-btn[aria-selected="true"] {
      border-color: var(--accent-2);
      background: rgba(139,92,246,0.18);
      box-shadow: 0 0 0 1px rgba(167,139,250,0.28) inset;
    }
    .day-wk {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin-bottom: 3px;
    }
    .day-dt {
      display: block;
      font-size: 14.5px;
      font-weight: 650;
    }
    .day-cnt {
      display: block;
      font-size: 11.5px;
      color: var(--ok);
      margin-top: 4px;
    }
    .slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
      gap: 8px;
      margin-bottom: 22px;
    }
    .slot-btn {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 11px 12px;
      color: var(--text);
      cursor: pointer;
      text-align: center;
      transition: border-color .15s ease, background .15s ease;
    }
    .slot-btn:hover { border-color: rgba(167,139,250,0.38); }
    .slot-btn[aria-selected="true"] {
      border-color: var(--accent-2);
      background: rgba(139,92,246,0.2);
      box-shadow: 0 0 0 1px rgba(167,139,250,0.3) inset;
    }
    .slot-main {
      display: block;
      font-size: 14.5px;
      font-weight: 650;
      white-space: nowrap;
    }
    .loading-box {
      padding: 18px;
      border-radius: 12px;
      background: var(--card-2);
      border: 1px solid var(--border);
      color: var(--muted);
      font-size: 14px;
      text-align: center;
      margin-bottom: 18px;
    }
    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin-bottom: 14px;
      align-items: end;
    }
    @media (max-width: 560px) {
      .form-grid { grid-template-columns: 1fr; }
    }
    .field {
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 6px;
    }
    .field label {
      font-size: 13px;
      font-weight: 500;
      color: #DDD9F3;
    }
    .field input, .field textarea {
      width: 100%;
      background: #0B0912;
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 12px 13px;
      color: var(--text);
      font-size: 16px;
      font-family: inherit;
      outline: none;
      transition: border-color .15s ease;
    }
    .field input:focus, .field textarea:focus {
      border-color: var(--accent-2);
    }
    .field textarea {
      resize: vertical;
      min-height: 84px;
    }
    .hp {
      position: absolute;
      left: -9999px;
      width: 1px;
      height: 1px;
      overflow: hidden;
    }
    .picked-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px 12px;
      padding: 11px 14px;
      border-radius: 11px;
      background: rgba(139,92,246,0.12);
      border: 1px solid rgba(167,139,250,0.3);
      font-size: 13.5px;
      margin-bottom: 16px;
    }
    .picked-bar strong { color: #fff; }
    .submit-btn {
      width: 100%;
      margin-top: 14px;
      padding: 14px 20px;
      border: 0;
      border-radius: 12px;
      background: linear-gradient(135deg, #8B5CF6, #6D28D9);
      color: #fff;
      font-size: 15.5px;
      font-weight: 650;
      cursor: pointer;
      transition: opacity .15s ease, transform .1s ease;
    }
    .submit-btn:hover:not(:disabled) { opacity: 0.94; }
    .submit-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .fine {
      margin: 10px 0 0;
      font-size: 12.5px;
      color: var(--muted);
      text-align: center;
    }
    .err {
      margin: 12px 0 0;
      padding: 11px 13px;
      border-radius: 10px;
      background: rgba(248,113,113,0.12);
      border: 1px solid rgba(248,113,113,0.34);
      color: #FCA5A5;
      font-size: 13.5px;
    }
    .done-box {
      padding: 26px 24px;
      border-radius: 18px;
      background: linear-gradient(180deg, rgba(16,185,129,0.08), rgba(16,14,24,0.96) 58%);
      border: 1px solid rgba(52,211,153,0.36);
      text-align: left;
    }
    .done-tag {
      display: inline-flex;
      align-items: center;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ok);
      background: rgba(52,211,153,0.11);
      border: 1px solid rgba(52,211,153,0.3);
      border-radius: 999px;
      padding: 4px 10px;
      margin-bottom: 10px;
    }
    .done-box h2 {
      margin: 0 0 6px;
      font-size: 22px;
      line-height: 1.25;
      word-break: break-word;
    }
    .done-sub {
      margin: 0 0 18px;
      font-size: 14px;
      color: #B8B4CC;
      line-height: 1.5;
    }
    .done-grid {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 13px;
      padding: 14px 16px;
      display: grid;
      grid-template-columns: 110px 1fr;
      gap: 9px 14px;
      font-size: 13.5px;
      margin-bottom: 16px;
    }
    @media (max-width: 480px) {
      .done-grid { grid-template-columns: 1fr; gap: 4px; }
    }
    .done-lbl {
      color: var(--muted);
    }
    .done-val {
      color: #fff;
      font-weight: 600;
    }
    .done-ics-btn {
      width: 100%;
      padding: 11px 16px;
      border-radius: 10px;
      background: rgba(139,92,246,0.2);
      border: 1px solid rgba(167,139,250,0.44);
      color: #fff;
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      margin-bottom: 14px;
      transition: background .15s ease;
    }
    .done-ics-btn:hover {
      background: rgba(139,92,246,0.32);
    }
    .done-note {
      margin: 0;
      padding-top: 12px;
      border-top: 1px solid var(--border);
      font-size: 13px;
      color: var(--muted);
      line-height: 1.55;
    }
  </style>
</head>
<body data-invite-key="${escAttr(inviteKey)}" data-init-lang="${escAttr(lang)}" data-forced-lang="${forcedLang ? '1' : '0'}" data-cf-city="${escAttr(cfCity)}">
  <div class="wrap">
    <header class="top">
      <a class="brand" href="https://korets.net/">
        <span>YK<i>.</i></span>
        <span class="brand-sub" data-t="brandSub">${escAttr(meta.brandSub)}</span>
      </a>
    </header>

    <main class="card">
      <div class="host">
        <img class="avatar" src="https://korets.net/img/yaro-portrait.webp" alt="Yaro Korets" width="64" height="64">
        <div>
          <div class="badge"><span class="badge-dot"></span><span data-t="badge">${escAttr(meta.badge)}</span></div>
          <h1 data-t="heading">${escAttr(meta.heading)}</h1>
          <p class="sub" data-t="sub">${escAttr(meta.sub)}</p>
        </div>
      </div>

      <div class="pills">
        <span class="pill">⏱ <span data-t="pillDur">${escAttr(meta.pillDur)}</span></span>
        <span class="pill">📹 <span>Google Meet</span></span>
      </div>

      <div id="booking-flow">
        <div class="step-label">
          <span data-t="stepDay">${escAttr(meta.stepDay)}</span>
          <div class="tz-bar" id="tz-bar">
            <span>🌐 <span id="tz-status-prefix"></span> <strong class="tz-current" id="tz-current-label">…</strong></span>
            <button type="button" id="tz-toggle-btn" class="tz-change-btn" aria-expanded="false">Change ▾</button>
          </div>
        </div>

        <div id="tz-custom-box" class="tz-custom-box" hidden>
          <div id="tz-presets" class="tz-presets"></div>
          <div class="tz-search-row">
            <input id="tz-search-input" class="tz-search-input" type="text" autocomplete="off" placeholder="Miami, Toronto, Lisbon, Astana, Tokyo…">
            <button type="button" id="tz-close-btn" class="tz-close-btn">✕</button>
          </div>
          <div id="tz-results" class="tz-results"></div>
        </div>

        <div id="loading" class="loading-box" data-t="loading">${escAttr(meta.loading)}</div>
        <div id="days" class="days-grid" hidden></div>

        <div id="slots-wrap" hidden>
          <div class="step-label"><span data-t="stepTime">${escAttr(meta.stepTime)}</span></div>
          <div id="slots" class="slots-grid"></div>
        </div>

        <form id="book-form" hidden novalidate>
          <div class="picked-bar">
            <span data-t="pickedLabel">${escAttr(meta.pickedLabel)}</span>
            <strong id="picked-text">—</strong>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="f-name" data-t="lblName">${escAttr(meta.lblName)}</label>
              <input id="f-name" name="name" type="text" required maxlength="120" autocomplete="name" data-ph="phName" placeholder="${escAttr(meta.phName)}">
            </div>
            <div class="field">
              <label for="f-email" data-t="lblEmail">${escAttr(meta.lblEmail)}</label>
              <input id="f-email" name="email" type="email" required maxlength="160" autocomplete="email" placeholder="you@company.com">
            </div>
          </div>

          <div class="field">
            <label for="f-notes" data-t="lblNotes">${escAttr(meta.lblNotes)}</label>
            <textarea id="f-notes" name="notes" rows="3" maxlength="1500" data-ph="phNotes" placeholder="${escAttr(meta.phNotes)}"></textarea>
          </div>

          <div class="hp" aria-hidden="true">
            <label>Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label>
          </div>

          <button type="submit" id="submit-btn" class="submit-btn" data-t="submit">${escAttr(meta.submit)}</button>
          <p class="fine" data-t="fine">${escAttr(meta.fine)}</p>
          <p id="form-err" class="err" hidden role="alert"></p>
        </form>
      </div>

      <div id="done-box" class="done-box" hidden>
        <div id="done-tag" class="done-tag" data-t="doneTag">${escAttr(meta.doneTag)}</div>
        <h2 id="done-title" data-t="doneTitle">${escAttr(meta.doneTitle)}</h2>
        <p class="done-sub" data-t="doneSub">${escAttr(meta.doneSub)}</p>
        <div class="done-grid">
          <span class="done-lbl" data-t="doneLblWhen">${escAttr(meta.doneLblWhen)}</span>
          <span id="done-when" class="done-val"></span>
          <span class="done-lbl" data-t="doneLblFmt">${escAttr(meta.doneLblFmt)}</span>
          <span class="done-val" data-t="doneFmtVal">${escAttr(meta.doneFmtVal)}</span>
        </div>
        <button type="button" id="done-ics-btn" class="done-ics-btn" data-t="doneIcsBtn">${escAttr(meta.doneIcsBtn)}</button>
        <p class="done-note" data-t="doneNote">${escAttr(meta.doneNote)}</p>
      </div>
    </main>
  </div>

  <script>
    (function () {
      var COPY = {
        uk: {
          locale: 'uk-UA',
          title: 'Особиста зустріч (30 хв) — Ярослав Корець',
          brandSub: 'korets.net',
          badge: 'Персональне запрошення · 30 хв',
          heading: 'Зустріч із Ярославом Корцем',
          sub: 'Оберіть зручний час — запрошення з посиланням на Google Meet одразу надійде на пошту.',
          pillDur: '30 хвилин',
          stepDay: 'Оберіть день',
          stepTime: 'Оберіть час',
          loading: 'Завантажую вільні вікна з календаря…',
          noSlots: 'Зараз немає вільних вікон на найближчі дні. Напишіть мені в особисті — підберемо час.',
          loadErr: 'Не вдалося завантажити календар. Оновіть сторінку за кілька секунд.',
          slotsCount: function (n) { return n + ' вільно'; },
          pickedLabel: 'Обраний час',
          lblName: 'Ваше ім’я',
          phName: 'Олександр',
          lblEmail: 'Email (для запрошення)',
          lblNotes: 'Про що поговоримо? (необов’язково)',
          phNotes: 'Коротко напишіть тему або посилання, щоб я міг підготуватися.',
          submit: 'Призначити зустріч',
          submitting: 'Бронюю зустріч у календарі…',
          fine: 'У листі з підтвердженням буде посилання на Google Meet і можливість перенести зустріч в один клік.',
          errFill: 'Будь ласка, вкажіть ваше ім’я та коректний email.',
          errTaken: 'Цей час щойно зайняли. Будь ласка, оберіть інший вільний слот.',
          errGeneric: 'Не вдалося завершити бронювання. Спробуйте ще раз або напишіть мені в особисті.',
          doneTag: '✓ Зустріч у календарі',
          doneTitle: 'Запрошення надіслано на пошту',
          doneTitleTo: function (em) { return 'Запрошення надіслано на ' + em; },
          doneSub: 'Посилання на Google Meet уже в листі та події календаря.',
          doneLblWhen: 'Дата і час',
          doneLblFmt: 'Формат',
          doneFmtVal: 'Google Meet · 30 хвилин',
          doneIcsBtn: 'Додати в календар (.ics)',
          doneNote: 'Якщо плани зміняться, у листі є посилання для перенесення в один клік. Щоб надіслати матеріали заздалегідь — просто дайте відповідь на лист.',
          icsSummary: 'Ярослав Корець',
          tzLabel: 'Часовий пояс:',
          tzAutoPrefix: 'Часовий пояс:',
          tzManualPrefix: 'Часовий пояс:',
          tzChangeBtn: 'Змінити ▾',
          tzSearchPh: 'Пошук будь-якого міста світу (Toronto, Lisbon, Tokyo…)'
        },
        ru: {
          locale: 'ru-RU',
          title: 'Личная встреча (30 мин) — Ярослав Корец',
          brandSub: 'korets.net',
          badge: 'Персональное приглашение · 30 мин',
          heading: 'Встреча с Ярославом Корцем',
          sub: 'Выберите удобное время — приглашение со ссылкой на Google Meet сразу придёт на почту.',
          pillDur: '30 минут',
          stepDay: 'Выберите день',
          stepTime: 'Выберите время',
          loading: 'Загружаю свободные окна из календаря…',
          noSlots: 'На ближайшие дни свободных окон нет. Напишите мне в личные — подберём время.',
          loadErr: 'Не удалось загрузить календарь. Обновите страницу через пару секунд.',
          slotsCount: function (n) { return n + ' свободно'; },
          pickedLabel: 'Выбранное время',
          lblName: 'Ваше имя',
          phName: 'Александр',
          lblEmail: 'Email (для приглашения)',
          lblNotes: 'О чём поговорим? (необязательно)',
          phNotes: 'Коротко напишите тему или ссылку, чтобы я мог подготовиться.',
          submit: 'Назначить встречу',
          submitting: 'Бронирую встречу в календаре…',
          fine: 'В письме с подтверждением будет ссылка на Google Meet и возможность перенести встречу в один клик.',
          errFill: 'Пожалуйста, укажите ваше имя и корректный email.',
          errTaken: 'Это время только что заняли. Пожалуйста, выберите другой свободный слот.',
          errGeneric: 'Не удалось завершить бронирование. Попробуйте ещё раз или напишите мне в личные.',
          doneTag: '✓ Встреча в календаре',
          doneTitle: 'Приглашение отправлено на почту',
          doneTitleTo: function (em) { return 'Приглашение отправлено на ' + em; },
          doneSub: 'Ссылка на Google Meet уже внутри письма и события в календаре.',
          doneLblWhen: 'Дата и время',
          doneLblFmt: 'Формат',
          doneFmtVal: 'Google Meet · 30 минут',
          doneIcsBtn: 'Добавить в календарь (.ics)',
          doneNote: 'Если понадобится поменять время, в письме есть ссылка для переноса в один клик. Чтобы прислать материалы заранее — просто ответьте на письмо.',
          icsSummary: 'Ярослав Корец',
          tzLabel: 'Часовой пояс:',
          tzAutoPrefix: 'Часовой пояс:',
          tzManualPrefix: 'Часовой пояс:',
          tzChangeBtn: 'Изменить ▾',
          tzSearchPh: 'Поиск любого города мира (Toronto, Lisbon, Tokyo…)'
        },
        en: {
          locale: 'en-US',
          title: 'Call with Yaro Korets (30 min)',
          brandSub: 'korets.net',
          badge: 'Personal invitation · 30 min',
          heading: 'Call with Yaro Korets',
          sub: 'Pick a time that works for you — a calendar invite with a Google Meet link will arrive right away.',
          pillDur: '30 minutes',
          stepDay: 'Select a day',
          stepTime: 'Select a time',
          loading: 'Loading live availability…',
          noSlots: 'No open windows in the next few days. Message me directly and we will find a time.',
          loadErr: 'Could not load calendar availability. Please refresh in a moment.',
          slotsCount: function (n) { return n + ' times'; },
          pickedLabel: 'Selected time',
          lblName: 'Your name',
          phName: 'Alex',
          lblEmail: 'Email (for calendar invite)',
          lblNotes: 'What would you like to discuss? (optional)',
          phNotes: 'A quick note or link so I have context before we talk.',
          submit: 'Schedule meeting',
          submitting: 'Scheduling your meeting…',
          fine: 'Your confirmation email includes the Google Meet link plus one-click reschedule.',
          errFill: 'Please enter your name and a valid email address.',
          errTaken: 'That slot was just taken. Please pick another available time.',
          errGeneric: 'Could not complete booking. Please try again or reply to my message.',
          doneTag: '✓ Meeting scheduled',
          doneTitle: 'Invite sent to your email',
          doneTitleTo: function (em) { return 'Invite sent to ' + em; },
          doneSub: 'Your Google Meet link is in the email and calendar invite.',
          doneLblWhen: 'Date & time',
          doneLblFmt: 'Format',
          doneFmtVal: 'Google Meet · 30 minutes',
          doneIcsBtn: 'Add to calendar (.ics)',
          doneNote: 'Need a different time later? Use the one-click reschedule link in the email, or simply reply to share anything beforehand.',
          icsSummary: 'Yaro Korets',
          tzLabel: 'Time zone:',
          tzAutoPrefix: 'Time zone:',
          tzManualPrefix: 'Time zone:',
          tzChangeBtn: 'Change ▾',
          tzSearchPh: 'Search any city worldwide (Toronto, Lisbon, Tokyo…)'
        }
      };

      var PRESET_TZS = [
        { key: 'America/Los_Angeles|Los Angeles', tz: 'America/Los_Angeles', label: { en: 'Los Angeles (PT)', ru: 'Лос-Анджелес (PT)', uk: 'Лос-Анджелес (PT)' } },
        { key: 'America/Denver|Denver', tz: 'America/Denver', label: { en: 'Denver (MT)', ru: 'Денвер (MT)', uk: 'Денвер (MT)' } },
        { key: 'America/Chicago|Chicago', tz: 'America/Chicago', label: { en: 'Chicago (CT)', ru: 'Чикаго (CT)', uk: 'Чикаго (CT)' } },
        { key: 'America/New_York|New York', tz: 'America/New_York', label: { en: 'New York (ET)', ru: 'Нью-Йорк (ET)', uk: 'Нью-Йорк (ET)' } },
        { key: 'America/New_York|Miami', tz: 'America/New_York', label: { en: 'Miami (ET)', ru: 'Майами (ET)', uk: 'Маямі (ET)' } },
        { key: 'Europe/London|London', tz: 'Europe/London', label: { en: 'London (GMT/BST)', ru: 'Лондон', uk: 'Лондон' } },
        { key: 'Europe/Berlin|Berlin', tz: 'Europe/Berlin', label: { en: 'Berlin / Paris (CET)', ru: 'Берлин / Париж', uk: 'Берлін / Париж' } },
        { key: 'Europe/Warsaw|Warsaw', tz: 'Europe/Warsaw', label: { en: 'Warsaw (CET)', ru: 'Варшава', uk: 'Варшава' } },
        { key: 'Europe/Kyiv|Kyiv', tz: 'Europe/Kyiv', label: { en: 'Kyiv (EET)', ru: 'Киев', uk: 'Київ' } },
        { key: 'Asia/Jerusalem|Tel Aviv', tz: 'Asia/Jerusalem', label: { en: 'Tel Aviv', ru: 'Тель-Авив', uk: 'Тель-Авів' } },
        { key: 'Asia/Dubai|Dubai', tz: 'Asia/Dubai', label: { en: 'Dubai (GST)', ru: 'Дубай', uk: 'Дубай' } }
      ];

      function resolveSystemLang() {
        var list = [];
        if (Array.isArray(navigator.languages) && navigator.languages.length) {
          list = navigator.languages.slice();
        } else if (navigator.language) {
          list = [navigator.language];
        }
        for (var i = 0; i < list.length; i++) {
          var base = String(list[i] || '').toLowerCase().split('-')[0];
          if (base === 'uk' || base === 'ua') return 'uk';
          if (base === 'ru') return 'ru';
          if (base === 'en') return 'en';
        }
        return 'en';
      }

      var body = document.body;
      var inviteKey = body.getAttribute('data-invite-key') || '';
      var forcedLang = body.getAttribute('data-forced-lang') === '1';
      var lang = forcedLang ? (body.getAttribute('data-init-lang') || 'en') : resolveSystemLang();
      if (!COPY[lang]) lang = 'en';

      var cfCity = (body.getAttribute('data-cf-city') || '').trim().toLowerCase();
      var userTz = 'America/Los_Angeles';
      try {
        userTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Los_Angeles';
      } catch (e) {}
      var isManualTz = false;
      var selectedTzKey = '';
      var allWorldTzs = [];
      try {
        if (typeof Intl.supportedValuesOf === 'function') {
          allWorldTzs = Intl.supportedValuesOf('timeZone');
        }
      } catch (e) {}

      var rawAllSlots = [];
      var daysData = [];
      var selectedDayIdx = 0;
      var selectedIso = '';

      var elLoading = document.getElementById('loading');
      var elDays = document.getElementById('days');
      var elSlotsWrap = document.getElementById('slots-wrap');
      var elSlots = document.getElementById('slots');
      var elForm = document.getElementById('book-form');
      var elPicked = document.getElementById('picked-text');
      var elTzPrefix = document.getElementById('tz-status-prefix');
      var elTzCurrent = document.getElementById('tz-current-label');
      var elTzToggle = document.getElementById('tz-toggle-btn');
      var elTzPresets = document.getElementById('tz-presets');
      var elTzCustomBox = document.getElementById('tz-custom-box');
      var elTzSearch = document.getElementById('tz-search-input');
      var elTzResults = document.getElementById('tz-results');
      var elTzClose = document.getElementById('tz-close-btn');
      var elSubmit = document.getElementById('submit-btn');
      var elErr = document.getElementById('form-err');
      var elFlow = document.getElementById('booking-flow');
      var elDone = document.getElementById('done-box');
      var elDoneTitle = document.getElementById('done-title');
      var elDoneWhen = document.getElementById('done-when');
      var elDoneIcs = document.getElementById('done-ics-btn');
      var bookedStartIso = '';
      var bookedEndIso = '';
      var bookedGuestName = '';

      function toIcsUtc(iso) {
        return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
      }

      if (elDoneIcs) {
        elDoneIcs.addEventListener('click', function () {
          if (!bookedStartIso) return;
          var c = COPY[lang];
          var endIso = bookedEndIso || new Date(Date.parse(bookedStartIso) + 30 * 60000).toISOString();
          var title = bookedGuestName ? c.icsSummary + ' × ' + bookedGuestName : c.icsSummary;
          var lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//korets.net//Booking//EN',
            'BEGIN:VEVENT',
            'UID:' + Date.now() + '@korets.net',
            'DTSTAMP:' + toIcsUtc(new Date().toISOString()),
            'DTSTART:' + toIcsUtc(bookedStartIso),
            'DTEND:' + toIcsUtc(endIso),
            'SUMMARY:' + title.replace(/[\r\n]/g, ' '),
            'DESCRIPTION:Google Meet · korets.net',
            'END:VEVENT',
            'END:VCALENDAR'
          ].join('\r\n');
          var blob = new Blob([lines], { type: 'text/calendar;charset=utf-8' });
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'yaro-korets-call.ics';
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
        });
      }

      function tzOffsetLabel(tzName) {
        try {
          var parts = new Intl.DateTimeFormat('en-US', {
            timeZone: tzName,
            timeZoneName: 'shortOffset'
          }).formatToParts(new Date());
          for (var i = 0; i < parts.length; i++) {
            if (parts[i].type === 'timeZoneName') return parts[i].value;
          }
        } catch (e) {}
        return '';
      }

      function resolveInitialPresetKey() {
        if (userTz === 'America/New_York' && (cfCity.indexOf('miami') !== -1 || cfCity.indexOf('fort lauderdale') !== -1 || cfCity.indexOf('boca raton') !== -1)) {
          return 'America/New_York|Miami';
        }
        for (var i = 0; i < PRESET_TZS.length; i++) {
          if (PRESET_TZS[i].tz === userTz) return PRESET_TZS[i].key;
        }
        return userTz;
      }

      function displayNameForCurrentTz() {
        var off = tzOffsetLabel(userTz);
        for (var i = 0; i < PRESET_TZS.length; i++) {
          if (PRESET_TZS[i].key === selectedTzKey) {
            var base = (PRESET_TZS[i].label[lang] || PRESET_TZS[i].label.en).replace(/\s*\([^)]*\)$/, '');
            return off ? base + ' (' + off + ')' : base;
          }
        }
        var clean = userTz.split('/').pop().replace(/_/g, ' ');
        return off ? clean + ' (' + off + ')' : clean;
      }

      function applyTzSelection(newKey, newTz, manual) {
        selectedTzKey = newKey;
        userTz = newTz;
        isManualTz = Boolean(manual);
        elTzCustomBox.hidden = true;
        elTzToggle.setAttribute('aria-expanded', 'false');
        updateTzBarUi();
        regroupSlotsForTz();
        if (daysData.length) {
          renderDays();
          renderSlots();
        }
      }

      function updateTzBarUi() {
        var c = COPY[lang];
        if (!selectedTzKey) selectedTzKey = resolveInitialPresetKey();
        elTzPrefix.textContent = isManualTz ? c.tzManualPrefix : c.tzAutoPrefix;
        elTzCurrent.textContent = displayNameForCurrentTz();
        elTzToggle.textContent = c.tzChangeBtn;
        elTzSearch.setAttribute('placeholder', c.tzSearchPh);

        elTzPresets.innerHTML = '';
        PRESET_TZS.forEach(function (item) {
          var chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'tz-chip';
          chip.setAttribute('aria-pressed', selectedTzKey === item.key ? 'true' : 'false');
          var off = tzOffsetLabel(item.tz);
          var base = (item.label[lang] || item.label.en).replace(/\s*\([^)]*\)$/, '');
          chip.textContent = off ? base + ' · ' + off : base;
          chip.addEventListener('click', function () {
            applyTzSelection(item.key, item.tz, true);
          });
          elTzPresets.appendChild(chip);
        });
      }

      function renderTzSearchResults(query) {
        var q = String(query || '').trim().toLowerCase().replace(/\s+/g, '_');
        var qSpace = String(query || '').trim().toLowerCase();
        elTzResults.innerHTML = '';
        if (!qSpace) return;
        var source = allWorldTzs.length ? allWorldTzs : PRESET_TZS.map(function (p) { return p.tz; });
        var matches = [];
        for (var i = 0; i < source.length; i++) {
          var z = source[i];
          var zLow = z.toLowerCase();
          if (zLow.indexOf(q) !== -1 || zLow.replace(/_/g, ' ').indexOf(qSpace) !== -1) {
            matches.push(z);
            if (matches.length >= 36) break;
          }
        }
        matches.forEach(function (z) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'tz-res-btn';
          var off = tzOffsetLabel(z);
          b.textContent = z.replace(/_/g, ' ') + (off ? ' · ' + off : '');
          b.addEventListener('click', function () {
            applyTzSelection(z, z, true);
          });
          elTzResults.appendChild(b);
        });
      }

      function localDateKey(iso, tz) {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }).format(new Date(iso));
      }

      function regroupSlotsForTz() {
        var map = {};
        var order = [];
        rawAllSlots.forEach(function (iso) {
          var dk = localDateKey(iso, userTz);
          if (!map[dk]) {
            map[dk] = [];
            order.push(dk);
          }
          map[dk].push(iso);
        });
        order.sort();
        daysData = order.map(function (dk) {
          return { date: dk, slots: map[dk] };
        });
        if (selectedIso) {
          var foundIdx = -1;
          for (var i = 0; i < daysData.length; i++) {
            if (daysData[i].slots.indexOf(selectedIso) !== -1) {
              foundIdx = i;
              break;
            }
          }
          selectedDayIdx = foundIdx >= 0 ? foundIdx : 0;
        } else {
          selectedDayIdx = 0;
        }
      }

      function fmtTime(iso, tz) {
        return new Intl.DateTimeFormat(COPY[lang].locale, {
          timeZone: tz,
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23'
        }).format(new Date(iso));
      }

      function fmtRange30(iso, tz) {
        var endIso = new Date(Date.parse(iso) + 30 * 60000).toISOString();
        return fmtTime(iso, tz) + ' – ' + fmtTime(endIso, tz);
      }

      function fmtDatePartsFromIso(anchorIso) {
        var d = new Date(anchorIso);
        var wk = new Intl.DateTimeFormat(COPY[lang].locale, { timeZone: userTz, weekday: 'short' }).format(d);
        var dt = new Intl.DateTimeFormat(COPY[lang].locale, { timeZone: userTz, day: 'numeric', month: 'short' }).format(d);
        return { wk: wk, dt: dt };
      }

      function fmtFullChosen(iso) {
        var c = COPY[lang];
        var d = new Date(iso);
        var localDay = new Intl.DateTimeFormat(c.locale, {
          timeZone: userTz,
          weekday: 'short',
          day: 'numeric',
          month: 'long'
        }).format(d);
        var tzShort = '';
        try {
          var parts = new Intl.DateTimeFormat(c.locale, {
            timeZone: userTz,
            timeZoneName: 'short'
          }).formatToParts(d);
          for (var i = 0; i < parts.length; i++) {
            if (parts[i].type === 'timeZoneName') {
              tzShort = parts[i].value;
              break;
            }
          }
        } catch (e) {}
        var city = '';
        for (var p = 0; p < PRESET_TZS.length; p++) {
          if (PRESET_TZS[p].key === selectedTzKey) {
            city = (PRESET_TZS[p].label[lang] || PRESET_TZS[p].label.en).replace(/\s*\([^)]*\)$/, '');
            break;
          }
        }
        if (!city) city = userTz.split('/').pop().replace(/_/g, ' ');
        var suffix = tzShort ? city + ', ' + tzShort : city;
        return localDay + ' · ' + fmtRange30(iso, userTz) + ' (' + suffix + ')';
      }

      function applyLang() {
        var c = COPY[lang];
        document.documentElement.lang = lang;
        document.title = c.title;
        var btns = document.querySelectorAll('[data-set-lang]');
        for (var i = 0; i < btns.length; i++) {
          btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-set-lang') === lang ? 'true' : 'false');
        }
        var nodes = document.querySelectorAll('[data-t]');
        for (var j = 0; j < nodes.length; j++) {
          var k = nodes[j].getAttribute('data-t');
          if (typeof c[k] === 'string') nodes[j].textContent = c[k].trim();
        }
        var phs = document.querySelectorAll('[data-ph]');
        for (var p = 0; p < phs.length; p++) {
          var pk = phs[p].getAttribute('data-ph');
          if (typeof c[pk] === 'string') phs[p].setAttribute('placeholder', c[pk]);
        }
        updateTzBarUi();
        if (daysData.length) {
          renderDays();
          renderSlots();
        }
      }

      function renderDays() {
        var c = COPY[lang];
        elDays.innerHTML = '';
        daysData.forEach(function (day, idx) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'day-btn';
          btn.setAttribute('aria-selected', idx === selectedDayIdx ? 'true' : 'false');
          var parts = fmtDatePartsFromIso(day.slots[0]);
          var wk = document.createElement('span');
          wk.className = 'day-wk';
          wk.textContent = parts.wk;
          var dt = document.createElement('span');
          dt.className = 'day-dt';
          dt.textContent = parts.dt;
          var cnt = document.createElement('span');
          cnt.className = 'day-cnt';
          cnt.textContent = c.slotsCount(day.slots.length);
          btn.appendChild(wk);
          btn.appendChild(dt);
          btn.appendChild(cnt);
          btn.addEventListener('click', function () {
            selectedDayIdx = idx;
            selectedIso = day.slots[0] || '';
            renderDays();
            renderSlots();
          });
          elDays.appendChild(btn);
        });
      }

      function renderSlots() {
        var day = daysData[selectedDayIdx];
        elSlots.innerHTML = '';
        if (!day || !day.slots.length) {
          elSlotsWrap.hidden = true;
          elForm.hidden = true;
          return;
        }
        if (!selectedIso || day.slots.indexOf(selectedIso) === -1) {
          selectedIso = day.slots[0];
        }
        day.slots.forEach(function (iso) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'slot-btn';
          btn.setAttribute('aria-selected', iso === selectedIso ? 'true' : 'false');
          var main = document.createElement('span');
          main.className = 'slot-main';
          main.textContent = fmtRange30(iso, userTz);
          btn.appendChild(main);
          btn.addEventListener('click', function () {
            selectedIso = iso;
            renderSlots();
          });
          elSlots.appendChild(btn);
        });
        elSlotsWrap.hidden = false;
        elForm.hidden = false;
        elPicked.textContent = fmtFullChosen(selectedIso);
      }

      function loadSlots() {
        elLoading.hidden = false;
        elLoading.textContent = COPY[lang].loading;
        fetch('/api/consultation/invite/slots', {
          headers: { 'X-Invite-Key': inviteKey, 'Accept': 'application/json' }
        })
          .then(function (r) { if (!r.ok) throw new Error('http_' + r.status); return r.json(); })
          .then(function (data) {
            var days = (data && Array.isArray(data.days)) ? data.days : [];
            var flat = [];
            days.forEach(function (d) {
              if (Array.isArray(d.slots)) {
                d.slots.forEach(function (s) { flat.push(s); });
              }
            });
            flat.sort();
            rawAllSlots = flat;
            regroupSlotsForTz();
            if (!daysData.length) {
              elLoading.textContent = COPY[lang].noSlots;
              elDays.hidden = true;
              elSlotsWrap.hidden = true;
              elForm.hidden = true;
              return;
            }
            elLoading.hidden = true;
            elDays.hidden = false;
            selectedDayIdx = 0;
            selectedIso = daysData[0].slots[0] || '';
            renderDays();
            renderSlots();
          })
          .catch(function () {
            elLoading.textContent = COPY[lang].loadErr;
          });
      }

      elTzToggle.addEventListener('click', function () {
        var willOpen = elTzCustomBox.hidden;
        elTzCustomBox.hidden = !willOpen;
        elTzToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (willOpen) {
          elTzSearch.value = '';
          elTzResults.innerHTML = '';
          elTzSearch.focus();
        }
      });

      elTzSearch.addEventListener('input', function () {
        renderTzSearchResults(elTzSearch.value);
      });

      elTzClose.addEventListener('click', function () {
        elTzCustomBox.hidden = true;
        elTzToggle.setAttribute('aria-expanded', 'false');
      });

      elForm.addEventListener('submit', function (ev) {
        ev.preventDefault();
        elErr.hidden = true;
        var c = COPY[lang];
        var name = (document.getElementById('f-name').value || '').trim();
        var email = (document.getElementById('f-email').value || '').trim();
        var notes = (document.getElementById('f-notes').value || '').trim();
        var website = (elForm.querySelector('input[name="website"]').value || '').trim();

        if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !selectedIso) {
          elErr.textContent = c.errFill;
          elErr.hidden = false;
          return;
        }

        elSubmit.disabled = true;
        elSubmit.textContent = c.submitting;

        fetch('/api/consultation/invite/book', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'X-Invite-Key': inviteKey
          },
          body: JSON.stringify({
            startUtc: selectedIso,
            name: name,
            email: email,
            notes: notes,
            timeZone: userTz,
            lang: lang,
            website: website
          })
        })
          .then(function (r) { return r.json().then(function (b) { return { status: r.status, body: b }; }); })
          .then(function (res) {
            if (res.status === 200 && res.body && res.body.booked) {
              bookedStartIso = res.body.startUtc || selectedIso;
              bookedEndIso = res.body.endUtc || new Date(Date.parse(bookedStartIso) + 30 * 60000).toISOString();
              bookedGuestName = name;
              elFlow.hidden = true;
              if (elDoneTitle && typeof c.doneTitleTo === 'function') {
                elDoneTitle.textContent = c.doneTitleTo(email);
              }
              elDoneWhen.textContent = fmtFullChosen(bookedStartIso);
              elDone.hidden = false;
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            elSubmit.disabled = false;
            elSubmit.textContent = c.submit;
            if (res.status === 409) {
              elErr.textContent = c.errTaken;
              elErr.hidden = false;
              loadSlots();
            } else {
              elErr.textContent = c.errGeneric;
              elErr.hidden = false;
            }
          })
          .catch(function () {
            elSubmit.disabled = false;
            elSubmit.textContent = c.submit;
            elErr.textContent = c.errGeneric;
            elErr.hidden = false;
          });
      });

      applyLang();
      loadSlots();
    })();
  </script>
</body>
</html>`;

  return new Response(html, { status: 200, headers: inviteSecurityHeaders() });
}
