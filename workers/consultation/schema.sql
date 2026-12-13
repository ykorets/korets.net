-- D1 schema for korets-consultation (paid $200 / 60-min 1:1 business consultations, max 1 per LA day).
CREATE TABLE IF NOT EXISTS consultations (
  id TEXT PRIMARY KEY,
  la_day TEXT NOT NULL,
  start_utc TEXT NOT NULL,
  end_utc TEXT NOT NULL,
  time_zone TEXT NOT NULL,
  lang TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL,
  hold_expires_at INTEGER NOT NULL,
  stripe_session_id TEXT UNIQUE,
  stripe_payment_intent TEXT,
  cal_booking_uid TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_consultations_la_day_status
  ON consultations (la_day, status, hold_expires_at);

CREATE TABLE IF NOT EXISTS stripe_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL
);
