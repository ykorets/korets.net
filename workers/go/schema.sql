CREATE TABLE IF NOT EXISTS clicks (
  day TEXT NOT NULL,          -- YYYY-MM-DD, Los Angeles time
  slug TEXT NOT NULL,         -- short link: ig, th, yt, tt, fb, x, in, ig-en, yt-en, tt-en
  bot INTEGER NOT NULL,       -- 1 = link preview, crawler or non-GET request
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, slug, bot)
);
