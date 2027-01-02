"""Verify the deployed commit and representative existing routes without submitting forms."""
from pathlib import Path
import concurrent.futures, json, re, subprocess, sys, time
from robots_parity import robots_match
ROOT = Path(__file__).resolve().parents[1]
BASE = sys.argv[1].rstrip('/')

def normalize(data):
    s = data.decode('utf-8')
    s = re.sub(r'<script\b[^>]*\bsrc=["\']https://static\.cloudflareinsights\.com/beacon\.min\.js[^>]*>\s*</script>', '', s)
    s = re.sub(r'<!-- Cloudflare Web Analytics -->|<!-- End Cloudflare Web Analytics -->', '', s)
    def email(m):
        raw = bytes.fromhex(m.group(1))
        return 'mailto:' + ''.join(chr(x ^ raw[0]) for x in raw[1:])
    # Cloudflare Email Address Obfuscation (kept on to hide addresses from scrapers) rewrites
    # visible addresses too: <span|a class="__cf_email__" data-cfemail="HEX">[email&#160;protected]</…>.
    def text(m):
        raw = bytes.fromhex(m.group(1))
        return ''.join(chr(x ^ raw[0]) for x in raw[1:])
    s = re.sub(r'<(?:span|a)\b[^>]*\bclass="__cf_email__"[^>]*\bdata-cfemail="([a-fA-F0-9]+)"[^>]*>\[email(?:&#160;|\xa0| )protected\]</(?:span|a)>', text, s)
    s = re.sub(r'/cdn-cgi/l/email-protection#([a-fA-F0-9]+)', email, s)
    s = re.sub(r'<script data-cfasync="false" src="/cdn-cgi/scripts/[^" ]+/cloudflare-static/email-decode.min.js"></script>', '', s)
    return s.strip()

def fetch(path):
    # Use curl's standard HTTP client: Cloudflare rejects Python urllib's default
    # client signature with 403/1010 even for these public, unauthenticated files.
    return subprocess.check_output([
        'curl', '--fail', '--silent', '--show-error', '--location',
        '--max-time', '30', '--header', 'Cache-Control: no-cache',
        BASE + '/' + path + '?release=' + expected['commit'],
    ])

expected = json.loads((ROOT / 'dist/release.json').read_text())
last_error = 'Published commit differs from expected commit'
for attempt in range(12):
    try:
        actual = json.loads(fetch('release.json'))
        if actual == expected:
            break
    except Exception as exc:
        last_error = str(exc)
    time.sleep(5)
else:
    raise SystemExit('Cannot verify expected release: ' + last_error)

paths = ['cpa/references/index.html','cpa/data/index.html','cpa/data/model-bundle.json','cpa/shared.css','index.html','cpa/index.html','cpa/model.js','cpa/app.js','cpa/scenarios.js','cpa/glossary.js','cpa/audit/index.html','cpa/structures/index.html','cpa/overview/index.html','cpa/overview/plan.js','cpa/market/index.html','cpa/market/app.js','cpa/market/style.css','cpa/market/data.json','andy/index.html','andy/sw.js',
         'blackincdashboard/index.html','growthcontroldemo/index.html',
         'sanctuary/index.html','cv/index.html','ru/consultation/index.html','uk/consultation/index.html',
         'ru/index.html','uk/index.html','ru/start/index.html','uk/start/index.html','robots.txt','sitemap.xml']
for prefix in ('', 'ru/', 'uk/'):
    paths.extend(prefix + route + '/index.html' for route in (
        'ai-for-tax-and-cpa-firms', 'ai-implementation', 'ai-for-event-rental-companies',
        'build-vs-buy/ai-appointment-booking', 'build-vs-buy/ai-document-automation',
        'writing/ai-operating-principle', 'case/stretch-tent',
    ))
paths += [name for name in json.loads((ROOT / 'public-files.json').read_text())
          if name.startswith('cpa/data/') and name not in paths]
paths += ['cpa/structures.js','cpa/venture.js','llms.txt']
def protected(path):
    """The /cpa/ investor model sits behind Cloudflare Access (one-time code by email):
    without a session every path must answer with a redirect to the Access sign-in page."""
    out = subprocess.check_output([
        'curl', '--silent', '--show-error', '--max-time', '30', '--output', '/dev/null',
        '--write-out', '%{http_code} %{redirect_url}', BASE + '/' + path,
    ]).decode()
    code, _, target = out.partition(' ')
    return code == '302' and re.match(r'https://[a-z0-9-]+\.cloudflareaccess\.com/cdn-cgi/access/login/', target) is not None

def check(path):
    if path.startswith('cpa/'):
        assert (ROOT / 'dist' / path).is_file(), f'Missing from the build: {path}'
        for attempt in range(12):
            if protected(path):
                return path + ' (sign-in required)'
            time.sleep(5)
        raise AssertionError(f'Publicly readable, expected Cloudflare Access sign-in: {path}')
    expected_data = (ROOT / 'dist' / path).read_bytes()
    # A new release manifest may reach an edge before every asset does.
    # Require exact parity, but allow the deployment to finish propagating.
    last_error = f'Content mismatch: {path}'
    for attempt in range(12):
        try:
            actual_data = fetch(path)
            if path == 'robots.txt':
                matches = robots_match(actual_data, expected_data)
            else:
                matches = (normalize(actual_data) == normalize(expected_data)
                           if path.endswith('.html') else actual_data == expected_data)
            if matches:
                return path
        except Exception as exc:
            last_error = f'{path}: {exc}'
        if attempt < 11:
            time.sleep(5)
    raise AssertionError(last_error)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    for path in pool.map(check, paths):
        print('PASS', path)
print('Verified deployed commit', expected['commit'])
