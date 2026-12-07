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
  email: 'mailto:yaroslav@korets.net',
};

// Google Analytics 4: property "www.korets.net - GA4" (392662768), same stream as the previous site.
export const GA_ID = 'G-YMZ2F20D4V';
