# korets-consultation

Cloudflare Worker powering the paid 1-on-1 Business AI Consultation (`$200 / 60 min`, max `1 consultation per day`) on `korets.net/ru/consultation/` and `korets.net/uk/consultation/`, backed by **HutFlex LLC Stripe** (`acct_1UOMHvFwlvYaJ2fL`) and `book.korets.net` (Cal.com DIY v6.2.0).

## Endpoints (`korets.net/api/consultation/*`)

- `GET /api/consultation/slots` — reads live 60-minute conflict-free windows from `book.korets.net` (`yaroslav@korets.net` Google Calendar, respecting `PP-913` Mon/Wed/Thu and `PP-915` hours) and closes any `America/Los_Angeles` day that already has a booked consultation or active 30-minute Checkout hold in D1.
- `POST /api/consultation/checkout` — validates origin (`korets.net`), rate-limits (`10/min`), atomically holds the LA day for 30 minutes in D1, and creates a Stripe-hosted Checkout Session (`$200.00 USD`, cards, Apple Pay, Google Pay) on HutFlex LLC Stripe.
- `POST /api/consultation/webhook/stripe` — verifies `Stripe-Signature` HMAC-SHA256 (`STRIPE_WEBHOOK_SECRET`), deduplicates by `stripe_events.event_id`, checks `payment_status === 'paid'` and `amount_total === 20000`, and books the hidden 60-minute Google Meet event on `book.korets.net`.
- `GET /api/consultation/status?session_id=cs_...` — returns non-PII booking confirmation status after Stripe redirects back to `/ru/consultation/` or `/uk/consultation/`.

## One-time secret setup (`SECURITY-STANDARD.md` §6)

Secrets are never placed in Git, chat, or plaintext files. Enter them once via `korets-secret`:

```bash
# 1. HutFlex LLC Live Restricted Key (permission: Checkout Sessions = Write)
korets-secret put hutflex-korets-consult-stripe-rk --expires 2027-12-12
korets-secret push hutflex-korets-consult-stripe-rk cloudflare korets-consultation STRIPE_SECRET_KEY

# 2. HutFlex LLC Stripe Webhook Signing Secret for https://korets.net/api/consultation/webhook/stripe
#    Events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired
korets-secret put hutflex-korets-consult-stripe-whsec --review 2027-12-12
korets-secret push hutflex-korets-consult-stripe-whsec cloudflare korets-consultation STRIPE_WEBHOOK_SECRET

# 3. Hidden 60-minute event type on book.korets.net (hidden=true, requiresConfirmation=false, Google Meet)
korets-secret put korets-calcom-paid-60m-id --review 2027-12-12
korets-secret push korets-calcom-paid-60m-id cloudflare korets-consultation CALCOM_PAID_EVENT_ID
korets-secret put korets-calcom-paid-60m-slug --review 2027-12-12
korets-secret push korets-calcom-paid-60m-slug cloudflare korets-consultation CALCOM_PAID_EVENT_SLUG
```

## Local tests

```bash
node --test workers/consultation/worker.test.mjs
```

This folder is not part of the published static files (`public-files.json` does not list it).
