"""Verify SEO indexing invariants on the packaged dist/ directory."""
from pathlib import Path
import re
from xml.etree import ElementTree
from i18n import Tree, walk

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
SITE = 'https://korets.net'

locs = [el.text for el in ElementTree.parse(DIST / 'sitemap.xml').iterfind('.//{*}loc')]
assert len(locs) == len(set(locs)), 'Duplicate URLs in sitemap.xml'
loc_set = set(locs)
assert f'{SITE}/ru/consultation/' in loc_set and f'{SITE}/uk/consultation/' in loc_set
assert f'{SITE}/consultation/' not in loc_set

for url in locs:
    assert url.startswith(SITE + '/'), url
    rel = url[len(SITE) + 1:]
    html_file = DIST / ('index.html' if rel == '' else f'{rel}index.html')
    assert html_file.is_file(), f'Sitemap URL missing from dist/: {url}'
    nodes = list(walk(Tree(html_file.read_text()).root))
    robots = [dict(n.attrs).get('content') for n in nodes if n.tag == 'meta' and dict(n.attrs).get('name') == 'robots']
    assert robots == ['index, follow'], f'Expected index, follow on {url}, got {robots}'
    canon = [dict(n.attrs).get('href') for n in nodes if n.tag == 'link' and dict(n.attrs).get('rel') == 'canonical']
    assert canon == [url], f'Canonical mismatch on {url}: {canon}'
    alts = [(dict(n.attrs).get('hreflang'), dict(n.attrs).get('href'))
            for n in nodes if n.tag == 'link' and dict(n.attrs).get('rel') == 'alternate' and 'hreflang' in dict(n.attrs)]
    assert alts, f'Missing hreflang links on {url}'
    for code, target in alts:
        assert target in loc_set, f'{url} has hreflang={code} pointing outside sitemap: {target}'

for lang in ('ru', 'uk'):
    cons_html = (DIST / lang / 'consultation' / 'index.html').read_text()
    nodes = list(walk(Tree(cons_html).root))
    en_switch = [dict(n.attrs) for n in nodes if n.tag == 'a' and dict(n.attrs).get('data-lang') == 'en']
    assert len(en_switch) == 1 and en_switch[0].get('href') == '/#book', f'Bad EN switcher on /{lang}/consultation/: {en_switch}'
    assert 'hreflang' not in en_switch[0], f'EN fallback switcher must not claim hreflang on /{lang}/consultation/'

noindex_rel = [
    '404.html', 'ru/404.html', 'uk/404.html',
    'start/index.html', 'ru/start/index.html', 'uk/start/index.html',
    'agents/oscar/join/index.html', 'ru/agents/oscar/join/index.html', 'uk/agents/oscar/join/index.html',
]
for rel in noindex_rel:
    p = DIST / rel
    assert p.is_file(), f'Missing expected noindex page: {rel}'
    nodes = list(walk(Tree(p.read_text()).root))
    robots = [dict(n.attrs).get('content') for n in nodes if n.tag == 'meta' and dict(n.attrs).get('name') == 'robots']
    assert robots == ['noindex, nofollow'], f'Expected noindex, nofollow on {rel}, got {robots}'
    alts = [n for n in nodes if n.tag == 'link' and dict(n.attrs).get('rel') == 'alternate' and 'hreflang' in dict(n.attrs)]
    assert not alts, f'noindex page {rel} must not advertise hreflang alternates'

leak_re = re.compile(r"""['"](/api/consultation/[^'"]*|/count|/join)['"]""")
for html_file in sorted(DIST.rglob('*.html')):
    rel = html_file.relative_to(DIST).as_posix()
    text = html_file.read_text(errors='ignore')
    for script in re.findall(r'<script\b[^>]*>([\s\S]*?)</script>', text, flags=re.I):
        m = leak_re.search(script)
        assert not m, f'Crawlable JS API literal {m.group(0)} in {rel}'

headers_txt = (DIST / '_headers').read_text()
assert '/writing/feed.xml\n  X-Robots-Tag: noindex, follow' in headers_txt
robots_txt = (DIST / 'robots.txt').read_text()
assert 'Disallow: /api/\n' in robots_txt and 'Disallow: /cdn-cgi/\n' in robots_txt
print(f'Verified {len(locs)} indexable sitemap URLs, {len(noindex_rel)} noindex pages, and zero JS API literal leaks')
