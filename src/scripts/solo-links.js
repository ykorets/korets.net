// Links to Growth Control Solo keep the social profile the visitor came from, so sign-ups there
// can be compared by channel. Nothing about the visitor is added: only the profile's name.
const SOURCE = 'korets-src';
let source = '';
try {
  source = (new URLSearchParams(location.search).get('utm_source') || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
  if (source) sessionStorage.setItem(SOURCE, source);
  else source = sessionStorage.getItem(SOURCE) || '';
} catch { /* Storage can be blocked; the link still works. */ }

document.querySelectorAll('a[data-solo]').forEach((link) => {
  if (source) {
    const url = new URL(link.href);
    url.searchParams.set('utm_source', source);
    url.searchParams.set('utm_medium', 'social');
    link.href = url.href;
  }
  link.addEventListener('click', () => window.comparisonAnalytics?.solo(link.dataset.solo));
});
