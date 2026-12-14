"""Check the built comparison guides, including static content available without JS."""
import json
from pathlib import Path
import re
from xml.etree import ElementTree
from i18n import Tree, walk, render

out = Path(__file__).resolve().parents[1] / 'dist'
site = 'https://korets.net'
urls = [loc.text for loc in ElementTree.parse(out/'sitemap.xml').iterfind('.//{*}loc') if '/build-vs-buy/' in loc.text]
assert len(set(urls)) == len(urls) == 9
for url in urls:
    path = url[len(site):]
    html = (out/path.strip('/')/'index.html').read_text()
    nodes = list(walk(Tree(html).root))
    def find(tag, **attrs):
        return [n for n in nodes if n.tag == tag and dict(n.attrs).items() >= attrs.items()]
    def text(n):
        return ''.join(render(c) for c in n.children).strip()
    lang = dict(find('html')[0].attrs)['lang']
    assert lang == ('en' if path.startswith('/build-') else path.split('/')[1])
    assert url in (out/'llms.txt').read_text()
    assert len(find('h1')) == 1 and find('link', rel='canonical', href=url)
    assert find('meta', name='robots', content='index, follow')
    for code in ['en','ru','uk','x-default']:
        prefix = '/' + code if code in ('ru','uk') else ''
        other = site + prefix + '/build-vs-buy/' + path.split('/build-vs-buy/')[1]
        assert other in urls and find('link', hreflang=code, href=other)
    graph = json.loads(text(find('script', type='application/ld+json')[0]))['@graph']
    page, = [g for g in graph if g['@type'] == 'WebPage']
    assert page['url'] == url and page['inLanguage'] == lang
    assert page['name'] == text(find('title')[0])
    assert page['description'] == dict(find('meta', name='description')[0].attrs)['content']
    assert page['breadcrumb']['itemListElement'][-1]['item'] == url
    assert find('a', href=page['citation'])
    assert [i['name'] for i in page['mainEntity']['itemListElement']] == [text(n) for n in find('legend')]
    assert len(find('td')) == 12
    nums = [int(re.sub(r'\D','',text(n))) for n in find('td')]
    inputs = [int(dict(n.attrs)['value']) for n in find('input',type='number')]
    assert inputs == [40,nums[2],*nums[:2],*nums[4:7],*nums[8:11]]
    for i in range(0,12,4):
        setup, monthly, hours, total = nums[i:i+4]
        assert total == setup + 12*(monthly+hours*40)
    assert 'comparisonAnalytics?.calculate' in html and 'G-YMZ2F20D4V' in html
    print(lang, path, nums[3::4])
