// Single place for links used across the site.
export const CAL_ORIGIN = 'https://book.korets.net';
// Event types on the self-hosted Cal.com (book.korets.net), in the order shown on the page.
// Only the 15-minute intro call is public (PP-913, PP-915). The 30-minute meeting and the
// feedback loop are hidden event types Yaro sends by link.
export const CAL_TYPES = [
  { lengths: [{ min: 15, link: 'korets/15min' }], initial: 0 },
];
export const CAL_EVENTS = CAL_TYPES.map((t) => t.lengths[t.initial].link);
export const NEWSLETTER_ENDPOINT = 'https://korets-subscribe.korets.workers.dev';
// Waitlists for hosted agents (source: workers/waitlist/).
export const WAITLIST_ENDPOINT = 'https://korets-waitlist.korets.workers.dev';
export const SOCIAL = {
  linkedin: 'https://www.linkedin.com/in/yaroslavkorets/',
  instagram: 'https://www.instagram.com/yarokorets/',
  facebook: 'https://www.facebook.com/yaroslav.korets/',
  x: 'https://x.com/ykorets',
  threads: 'https://www.threads.com/@yarokorets',
  youtube: 'https://www.youtube.com/@yaroslavkorets',
  tiktok: 'https://www.tiktok.com/@yaro.korets',
  email: 'mailto:yaroslav@korets.net',
};
// Which profiles each language edition shows (header menu and footer). Each profile is written in one
// language, so a visitor sees only the ones in theirs: English = LinkedIn and X, Ukrainian = Facebook,
// Russian = Instagram, Threads, YouTube and TikTok. Hidden by CSS on html[lang] (global.css).
// The Person entity lists all of them in sameAs for search engines.
export const SOCIAL_LINKS: { key: keyof typeof SOCIAL; label: string; langs: string }[] = [
  { key: 'linkedin', label: 'LinkedIn', langs: 'en' },
  { key: 'x', label: 'X', langs: 'en' },
  { key: 'facebook', label: 'Facebook', langs: 'uk' },
  { key: 'instagram', label: 'Instagram', langs: 'ru' },
  { key: 'threads', label: 'Threads', langs: 'ru' },
  { key: 'youtube', label: 'YouTube', langs: 'ru' },
  { key: 'tiktok', label: 'TikTok', langs: 'ru' },
];

// Google Analytics 4: property "www.korets.net - GA4" (392662768), same stream as the previous site.
export const GA_ID = 'G-YMZ2F20D4V';
