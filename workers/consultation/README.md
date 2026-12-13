# korets-consultation

Cloudflare Worker powering:
1. Paid 1-on-1 Business AI Consultation (`$200 / 60 min`, max `1 consultation per day`) on `korets.net/ru/consultation/` and `korets.net/uk/consultation/`, backed by **HutFlex LLC Stripe** (`acct_1UOMHvFwlvYaJ2fL`) and `book.korets.net` (`EventType.id = 19`).
2. Private 30-minute DM Invite Page (`korets.net/invite/<INVITE_TOKEN>`, plus `/uk/invite/<INVITE_TOKEN>` and `/ru/invite/<INVITE_TOKEN>`), gated by `INVITE_TOKEN` in constant time (`noindex`, `no-referrer`, `no-store`) and booking `EventType.id = 20` on `book.korets.net`.

## Endpoints

- `GET /api/consultation/slots` — live 60-minute conflict-free windows from `book.korets.net` (`EventType.id = 19`), closing any `America/Los_Angeles` day with a booked consultation or active 30-minute Checkout hold in D1.
- `POST /api/consultation/checkout` — validates origin (`korets.net`), rate-limits (`10/min`), atomically holds the LA day for 30 minutes in D1, and creates a Stripe-hosted Checkout Session (`$200.00 USD`) on HutFlex LLC Stripe.
- `POST /api/consultation/webhook/stripe` — verifies `Stripe-Signature` HMAC-SHA256 (`STRIPE_WEBHOOK_SECRET`), deduplicates by `stripe_events.event_id`, checks `payment_status === 'paid'` and `amount_total === 20000`, and books the hidden 60-minute Google Meet event on `book.korets.net`.
- `GET /api/consultation/status?session_id=cs_...` — non-PII booking confirmation status after Stripe redirects back.
- `GET /invite/<INVITE_TOKEN>` (also `/uk/invite/<INVITE_TOKEN>`, `/ru/invite/<INVITE_TOKEN>`, `/en/invite/<INVITE_TOKEN>`) — private 30-minute booking UI (`404` when `INVITE_TOKEN` is missing or invalid).
- `GET /api/consultation/invite/slots` + `POST /api/consultation/invite/book` — authenticated via `X-Invite-Key` header.

## Secrets (`SECURITY-STANDARD.md` §6)

Secrets live exclusively in Cloudflare Worker secrets via `korets-secret` (never in Git):
- `STRIPE_SECRET_KEY` (`KEY-179`) — HutFlex LLC restricted key (`Checkout Sessions: Write`)
- `STRIPE_WEBHOOK_SECRET` (`KEY-180`) — HutFlex LLC webhook signing secret
- `INVITE_TOKEN` — private 30-minute DM invite URL key (rotatable/revocable via `korets-invite`)

## Local tests

```bash
node --test workers/consultation/worker.test.mjs
```

This folder is not part of the published static files (`public-files.json` does not list it).
