"""Ukrainian and Russian editions of the Astro pages.

English is the source. After Astro builds the English pages, this module makes a copy of
every page under /uk/ and /ru/ and replaces each piece of text with its translation from
src/i18n/<lang>/*.tsv (`id<TAB>translation`). The id is a short hash of the English text,
listed in src/i18n/strings.json; inline tags inside a piece of text are written as numbered
markers (<1>link</1>), so translators never touch attributes.

    python3 scripts/i18n.py extract   # list every English string -> src/i18n/strings.json
    python3 scripts/i18n.py check     # fail if a string has no translation

build_site.py calls build() on the Astro output.
"""
from html.parser import HTMLParser
from pathlib import Path
import hashlib, html, json, re, sys

ROOT = Path(__file__).resolve().parents[1]
I18N = ROOT / 'src' / 'i18n'
LANGS = {'uk': {'html': 'uk', 'og': 'uk_UA', 'locale': 'uk-UA', 'thousand': 'тис.'},
         'ru': {'html': 'ru', 'og': 'ru_RU', 'locale': 'ru-RU', 'thousand': 'тыс.'}}
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
RAW = {'script', 'style'}
SKIP = {'script', 'style', 'svg', 'code', 'pre', 'noscript'}
ATTRS = ('alt', 'title', 'aria-label', 'placeholder', 'data-close-label')
META = {'description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'}
# Pages that are not translated: feeds and legacy static sections keep their English URLs.
NOT_PAGES = re.compile(r'^/(_astro|img|fonts|hunter-demo|cpa|andy|blackink|blackincdashboard|growthcontroldemo|sanctuary|subpilot|tax-operations|revenue-recovery|ai|ru|uk)(/|$)|\.[a-z0-9]+$')


class Node:
    __slots__ = ('tag', 'start', 'attrs', 'children', 'end', 'text')

    def __init__(self, tag=None, start='', attrs=None, text=None):
        self.tag, self.start, self.attrs, self.children, self.end, self.text = tag, start, attrs or [], [], '', text


class Tree(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.root = Node('#root')
        self.stack = [self.root]
        self.feed(source)
        self.close()

    def add(self, node):
        self.stack[-1].children.append(node)

    def handle_starttag(self, tag, attrs):
        node = Node(tag, self.get_starttag_text(), attrs)
        self.add(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.add(Node(tag, self.get_starttag_text(), attrs))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                self.stack[i].end = f'</{tag}>'
                del self.stack[i:]
                return

    def handle_data(self, data): self.add(Node(text=data))
    def handle_entityref(self, name): self.add(Node(text=f'&{name};'))
    def handle_charref(self, name): self.add(Node(text=f'&#{name};'))
    def handle_comment(self, data): self.add(Node('#raw', f'<!--{data}-->'))
    def handle_decl(self, decl): self.add(Node('#raw', f'<!{decl}>'))


def render(node):
    if node.text is not None:
        return node.text
    return node.start + ''.join(render(c) for c in node.children) + node.end


def has_text(node):
    return any(c.text is not None and c.text.strip() for c in node.children)


def norm(s):
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def flatten(node, slots):
    """Text of a unit with child elements replaced by numbered markers."""
    out = []
    for c in node.children:
        if c.text is not None:
            out.append(html.unescape(c.text))
        elif c.tag == '#raw':
            continue
        elif c.tag in SKIP or (c.tag in VOID and c.tag != 'br'):
            slots.append(c)
            out.append(f'<{len(slots)}/>')
        elif c.tag == 'br':
            slots.append(c)
            out.append(f'<{len(slots)}/>')
        else:
            slots.append(c)
            n = len(slots)
            out.append(f'<{n}>{flatten(c, slots)}</{n}>')
    return ''.join(out)


def sid(key):
    return hashlib.sha1(key.encode()).hexdigest()[:8]


SCRIPT_STRINGS = json.loads((I18N / 'script-strings.json').read_text())


def worth(key):
    return bool(re.search(r'[A-Za-z]{2}', re.sub(r'<[^>]+>', '', key)))


def units(node, found):
    """Elements that carry text directly; each is translated as one piece."""
    for c in node.children:
        if c.text is not None or c.tag in SKIP or c.tag == '#raw':
            continue
        if dict(c.attrs).get('translate') == 'no':
            continue
        if has_text(c):
            found.append(c)
        else:
            units(c, found)
    return found


def key_of(node, strip=True):
    slots = []
    text = re.sub(r'\s+', ' ', flatten(node, slots))
    return (text.strip() if strip else text), slots


def fill(text, slots):
    """Rebuild children from a translated string with markers."""
    out, pos = [], 0
    for m in re.finditer(r'<(\d+)/>|<(\d+)>(.*?)</\2>', text, re.S):
        if m.start() > pos:
            out.append(Node(text=html.escape(text[pos:m.start()], quote=False)))
        if m.group(1):
            out.append(slots[int(m.group(1)) - 1])
        else:
            el = slots[int(m.group(2)) - 1]
            el.children = fill(m.group(3), slots)
            out.append(el)
        pos = m.end()
    if pos < len(text):
        out.append(Node(text=html.escape(text[pos:], quote=False)))
    return out


def walk(node):
    yield node
    for c in node.children:
        if c.text is None:
            yield from walk(c)


def set_attr(node, name, value):
    pat = re.compile(r'(\s' + re.escape(name) + r'=)("[^"]*"|\'[^\']*\')', re.I)
    assert pat.search(node.start), (name, node.start[:120])
    node.start = pat.sub(lambda m: m.group(1) + '"' + html.escape(value, quote=True) + '"', node.start, count=1)
    node.attrs = [(k, value if k == name else v) for k, v in node.attrs]


def strings_of(tree, lang=None):
    """Every translatable string of a page: (kind, key, apply)."""
    if lang:
        prune_lang(tree.root, lang)
    out = []
    for el in walk(tree.root):
        a = dict(el.attrs)
        if el.tag == 'title' and el.children:
            out.append(('text', norm(render(el)[len(el.start):-len(el.end)]), el))
            continue
        if el.tag == 'meta' and (a.get('name') in META or a.get('property') in META) and a.get('content'):
            out.append(('attr:content', norm(a['content']), el))
        for name in ATTRS:
            if a.get(name) and el.tag not in SKIP:
                out.append((f'attr:{name}', norm(a[name]), el))
        if el.tag == 'script' and a.get('type') != 'application/ld+json' and el.children:
            body = ''.join(c.text or '' for c in el.children)
            for lit in SCRIPT_STRINGS:
                if f"'{lit}'" in body:
                    out.append(('script', lit, el))
    head_done = {id(el) for _, _, el in out if el.tag == 'title'}
    for el in units(tree.root, []):
        if id(el) in head_done or el.tag == 'title':
            continue
        key, _ = key_of(el)
        out.append(('unit', key, el))
    return [(k, s, el) for k, s, el in out if s and worth(s)]


def page_paths(out_dir):
    return sorted(p for p in out_dir.rglob('*.html') if not NOT_PAGES.search('/' + p.relative_to(out_dir).parent.as_posix() + '/'))


def url_of(out_dir, page):
    rel = page.relative_to(out_dir).as_posix()
    return '/' + rel[:-len('index.html')] if rel.endswith('index.html') else '/' + rel


def extract(out_dir):
    seen = {}
    for page in page_paths(out_dir):
        rel = url_of(out_dir, page)
        # /consultation/ exists only in /ru/ and /uk/; for shared pages extract only strings visible in ru/uk or en.
        src = page.read_text()
        langs = ('ru',) if rel == '/consultation/' else ('en', 'ru')
        for lg in langs:
            tree = Tree(src)
            for kind, key, _ in strings_of(tree, lg):
                seen.setdefault(key, rel)
            for _, graph in schema_scripts(tree.root):
                for obj in schema_nodes(graph):
                    for field in schema_labels(obj):
                        seen.setdefault(norm(obj[field]), rel)
    return seen


def prune_lang(node, lang):
    """Remove elements marked data-only-lang when `lang` is not in their list."""
    kept = []
    for c in node.children:
        if c.text is None and c.tag != '#raw':
            only = dict(c.attrs).get('data-only-lang')
            if only and lang not in only.split():
                continue
            prune_lang(c, lang)
        kept.append(c)
    node.children = kept


def schema_scripts(root):
    for el in walk(root):
        if el.tag == 'script' and dict(el.attrs).get('type') == 'application/ld+json' and el.children:
            yield el.children[0], json.loads(el.children[0].text)


def schema_nodes(value):
    # A page may have a second, independent graph, e.g. article + site graph.
    if isinstance(value, list):
        for child in value:
            yield from schema_nodes(child)
    elif isinstance(value, dict):
        # Global author/site data stay intact. A nested author without a
        # shared ID can still link to the localized CV on the series index.
        if value.get('@type') == 'WebSite' or (value.get('@type') == 'Person' and '@id' in value):
            return
        yield value
        for child in value.values():
            yield from schema_nodes(child)


def schema_labels(obj):
    # Keep labels without corresponding HTML (e.g. serviceType) in the same
    # translation catalog. The remaining fields come from rendered page text.
    kind = obj.get('@type')
    if 'name' in obj and kind not in ('Person', 'Question', 'Blog', 'CollectionPage', 'ProfilePage', 'WebPage'):
        yield 'name'
    if 'serviceType' in obj:
        yield 'serviceType'
    if 'headline' in obj and 'mainEntityOfPage' not in obj:
        yield 'headline'  # entries on the blog and series indexes
    if 'description' in obj and kind in ('ListItem', 'SoftwareApplication'):
        yield 'description'


def plain_text(node):
    def text(el):
        if el.text is not None:
            return el.text
        if el.tag in SKIP:
            return ''
        return ' ' if el.tag == 'br' else ''.join(text(c) for c in el.children)
    return norm(text(node))


def localize_schema(root, lang, catalog, pages, missing, site, faqs):
    elements = list(walk(root))
    title = next((plain_text(el) for el in elements if el.tag == 'title'), '')
    headline = next((plain_text(el) for el in elements if el.tag == 'h1'), title)
    description = next((dict(el.attrs)['content'] for el in elements
                        if el.tag == 'meta' and dict(el.attrs).get('name') == 'description'), '')
    for script, graph in schema_scripts(root):
        for obj in schema_nodes(graph):
            kind = obj.get('@type')
            for field in ('@id', 'url', 'mainEntityOfPage', 'item'):
                link = obj.get(field)
                if link == site:  # Some article breadcrumbs omit the trailing slash.
                    link += '/'
                if not isinstance(link, str) or not link.startswith(site + '/'):
                    continue
                path = link[len(site):]
                if path in ('/#person', '/#website'):
                    continue
                if re.split(r'[?#]', path)[0] in pages:
                    obj[field] = site + '/' + lang + path
            if kind in ('BlogPosting', 'Article', 'Blog', 'CreativeWorkSeries', 'CollectionPage', 'ProfilePage', 'WebPage', 'FAQPage'):
                obj['inLanguage'] = lang
            if kind in ('Blog', 'CollectionPage', 'ProfilePage', 'WebPage'):
                obj['name'] = title
            if 'description' in obj and kind in ('Service', 'Article', 'BlogPosting', 'CollectionPage', 'WebPage'):
                obj['description'] = description
            if kind in ('Article', 'BlogPosting') and 'mainEntityOfPage' in obj:
                obj['headline'] = headline
                obj.pop('wordCount', None)  # the count in the source belongs to the English text
            if kind == 'Question':
                details = faqs[norm(obj['name'])]
                obj['name'] = plain_text(next(c for c in details.children if c.tag == 'summary'))
                obj['acceptedAnswer']['text'] = ' '.join(plain_text(c) for c in details.children if c.tag != 'summary').strip()
            for field in schema_labels(obj):
                key = norm(obj[field])
                if sid(key) in catalog:
                    obj[field] = catalog[sid(key)]
                else:
                    missing.add(key)
        script.text = json.dumps(graph, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')


def localize(source, lang, catalog, url, pages, missing):
    tree = Tree(source)
    prune_lang(tree.root, lang)
    # Keep references to the visible FAQs by English question, independent of
    # disclosure order or unrelated <details> blocks elsewhere on the page.
    faqs = {plain_text(c): el for el in walk(tree.root) if el.tag == 'details'
            for c in el.children if c.tag == 'summary'}
    for kind, key, el in strings_of(tree):
        t = catalog.get(sid(key))
        if t is None:
            missing.add(key)
            continue
        if kind == 'unit':
            raw, slots = key_of(el, strip=False)
            lead, tail = re.match(r'\s*', raw).group(), re.search(r'\s*$', raw).group()
            el.children = fill(t, slots)
            if lead:
                el.children.insert(0, Node(text=' '))
            if tail:
                el.children.append(Node(text=' '))
        elif kind == 'script':
            assert "'" not in t and '\\' not in t, t
            for c in el.children:
                if c.text:
                    c.text = c.text.replace(f"'{key}'", f"'{t}'")
        elif kind == 'text':
            el.children = [Node(text=html.escape(t, quote=False))]
        else:
            set_attr(el, kind.split(':')[1], t)
    site = 'https://korets.net'
    numbers(tree.root, lang)
    localize_schema(tree.root, lang, catalog, pages, missing, site, faqs)
    for el in walk(tree.root):
        a = dict(el.attrs)
        if el.tag == 'html':
            set_attr(el, 'lang', LANGS[lang]['html'])
        elif el.tag == 'a' and 'data-lang' not in a and a.get('href', '').startswith('/'):
            path = re.split(r'[?#]', a['href'])[0]
            if (path if path.endswith('/') else path + '/') in pages:
                set_attr(el, 'href', f'/{lang}' + a['href'])
        elif el.tag == 'a' and a.get('href', '').startswith('https://gcsolo.com/?'):
            # Growth Control Solo has the same language editions.
            set_attr(el, 'href', a['href'].replace('https://gcsolo.com/', f'https://gcsolo.com/{lang}/', 1))
        elif el.tag == 'a' and a.get('href', '').startswith('https://oscar.gcsolo.com/?'):
            set_attr(el, 'href', a['href'].replace('https://oscar.gcsolo.com/', f'https://oscar.gcsolo.com/{lang}/', 1))
        elif el.tag == 'form' and a.get('action', '').startswith('/') and a['action'] in pages:
            set_attr(el, 'action', f'/{lang}' + a['action'])
        elif el.tag == 'link' and a.get('rel') == 'canonical':
            set_attr(el, 'href', site + f'/{lang}' + url)
        elif el.tag == 'meta' and a.get('property') == 'og:url':
            set_attr(el, 'content', site + f'/{lang}' + url)
        elif el.tag == 'meta' and a.get('property') == 'og:locale':
            set_attr(el, 'content', LANGS[lang]['og'])
        elif el.tag == 'a' and 'data-lang' in a:
            cls = a.get('aria-current')
            if a['data-lang'] == lang and cls is None:
                el.start = el.start[:-1] + ' aria-current="true">'
            elif a['data-lang'] != lang and cls is not None:
                el.start = el.start.replace(' aria-current="true"', '')
    return render(tree.root)


def numbers(node, lang):
    """Figures that stand alone in the markup ($41,250, $41K) get the local number format:
    a no-break space between thousands, and the local word for K. Inline scripts that format
    numbers are switched to the page's locale."""
    for c in node.children:
        if c.text is not None:
            t = re.sub(r'(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])', lambda m: m.group().replace(',', '\u00a0'), c.text)
            c.text = re.sub(r'(\$\d+)K\b', lambda m: m.group(1) + '\u00a0' + LANGS[lang]['thousand'], t)
        elif c.tag == 'script':
            if dict(c.attrs).get('type') != 'application/ld+json':
                for d in c.children:
                    if d.text:
                        d.text = d.text.replace("toLocaleString('en-US')", f"toLocaleString('{LANGS[lang]['locale']}')")
        elif c.tag not in SKIP and c.tag != '#raw':
            numbers(c, lang)


def markers(text):
    return sorted(re.findall(r'</?\d+/?>', text))


def load(lang, source=None):
    """Catalog of one language: src/i18n/<lang>/*.tsv, one `id<TAB>translation` per line."""
    # keep.txt: strings that are the same in every language (names of products and tools).
    cat = {sid(k): k for k in (I18N / 'keep.txt').read_text().splitlines() if k.strip()}
    for f in sorted((I18N / lang).glob('*.tsv')):
        for n, line in enumerate(f.read_text().splitlines(), 1):
            if not line.strip():
                continue
            key, sep, text = line.partition('\t')
            assert sep and re.fullmatch(r'[0-9a-f]{8}', key) and text.strip(), f'{f.name}:{n}: bad line'
            assert key not in cat, f'{f.name}:{n}: duplicate id {key}'
            if source and key in source:
                assert markers(text) == markers(source[key]), f'{f.name}:{n}: markers differ from the English text'
            cat[key] = text.strip()
    return cat


def build(out_dir, strict=True):
    pages = page_paths(out_dir)
    urls = {url_of(out_dir, p) for p in pages if p.name == 'index.html'}
    source = {sid(k): k for k in extract(out_dir)}
    made = []
    for lang in LANGS:
        catalog, missing = load(lang, source), set()
        for page in pages:
            url = url_of(out_dir, page)
            text = localize(page.read_text(), lang, catalog, url, urls, missing)
            dst = out_dir / lang / page.relative_to(out_dir)
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text(text)
            made.append(dst.relative_to(out_dir).as_posix())
        if missing:
            print(f'{lang}: {len(missing)} strings without translation, e.g.:')
            for k in sorted(missing)[:15]:
                print('   ', k[:140])
            assert not strict, f'{lang}: untranslated strings'
    # Strip RU/UK-only elements from English output and remove English /consultation/ (RU/UK only).
    for page in pages:
        url = url_of(out_dir, page)
        if url == '/consultation/':
            page.unlink()
            try:
                page.parent.rmdir()
            except OSError:
                pass
            continue
        src = page.read_text()
        if 'data-only-lang=' in src:
            en_tree = Tree(src)
            prune_lang(en_tree.root, 'en')
            page.write_text(render(en_tree.root))
    return made


def sitemap(out_dir, made):
    """Add the translated URLs to the sitemap, next to their English originals."""
    f = out_dir / 'sitemap.xml'
    have = {'/' + m[:-len('index.html')] for m in made if m.endswith('index.html')}
    lines = []
    for line in f.read_text().splitlines():
        lines.append(line)
        m = re.search(r'<loc>https://korets\.net(/[^<]*)</loc>', line)
        if m:
            for lang in LANGS:
                if f'/{lang}{m.group(1)}' in have:
                    lines.append(line.replace(f'<loc>https://korets.net{m.group(1)}</loc>', f'<loc>https://korets.net/{lang}{m.group(1)}</loc>'))
    f.write_text('\n'.join(lines) + '\n')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'extract'
    out_dir = ROOT / '.astro-dist'
    if cmd == 'extract':
        found = extract(out_dir)
        (I18N / 'strings.json').write_text(json.dumps({sid(k): {'en': k, 'page': u} for k, u in found.items()}, ensure_ascii=False, indent=1) + '\n')
        print(len(found), 'strings,', sum(len(re.sub(r'<[^>]+>', '', k).split()) for k in found), 'words')
    elif cmd == 'check':
        want = {sid(k) for k in extract(out_dir)}
        bad = False
        for lang in LANGS:
            have = load(lang)
            gone = want - set(have)
            print(lang, 'missing', len(gone), 'unused', len(set(have) - want))
            bad |= bool(gone)
        sys.exit(1 if bad else 0)
