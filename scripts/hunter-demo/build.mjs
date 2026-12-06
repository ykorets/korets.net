// Builds the public Hunter dashboard demo from the real dashboard source.
// Usage: node scripts/hunter-demo/build.mjs /path/to/growthcontrol-platform
// The interface (markup, styles, script) is the dashboard's own; only the data is synthetic (demo-data.js).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const platform = process.argv[2];
if (!platform) throw Error('Pass the path to a growthcontrol-platform checkout');
const source = join(platform, 'operations/blacktax-hunter-dashboard');
const out = join(here, '../../site-public/hunter-demo');
const read = name => readFileSync(join(source, name), 'utf8');
const { railAgents, railCss, railHtml } = await import(pathToFileURL(join(platform, 'services/agent-gateway/src/growth/rail.mjs')));
const commit = execFileSync('git', ['-C', platform, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const hunterVersion = process.argv[3] ?? '2.12.1';
const shell = JSON.parse(readFileSync(join(platform, 'packages/ui-shell/package.json'), 'utf8')).version;

const COMPANY = 'Demo Company';
// Client names and internal notes stay out of the public copy.
const neutral = text => text.replaceAll('Black Inc Tax', COMPANY).replaceAll('blackinctax.com', 'example.com')
  .replaceAll('blacktax-hunter', 'hunter-demo').replaceAll('BlackTax', COMPANY);
const withoutComments = text => text.split('\n').filter(line => !/^\s*\/\//.test(line)).join('\n');

const agents = railAgents({ hunterUrl: './', figaro: true }).map(agent => agent.id === 'hunter' ? agent : { ...agent, href: '#' });
const rail = railHtml({
  name: COMPANY, agents, current: 'hunter',
  views: [
    { href: '#ads', label: 'Advertising', icon: 'overview', current: true },
    { href: '#website', label: 'Website analytics', icon: 'website', hidden: true },
    { href: '#activity', label: 'Activity', icon: 'journal' },
  ],
  foot: ['Demo · synthetic data', `Hunter ${hunterVersion} · UI shell ${shell}`, 'America/Los_Angeles'],
});

let script = neutral(withoutComments(read('browser.js')));
const themeDefault = "return value ?? 'auto';";
if (!script.includes(themeDefault)) throw Error('Theme default not found; the dashboard source changed');
script = script.replace(themeDefault, "return value ?? 'dark';");

const banner = '<p class="demo-note">Demo with synthetic data. No real ad account is connected, and campaign editing is off.</p>';
let html = neutral(read('index.html'))
  .replace('%%THEME%%', ' data-theme="dark"')
  .replace('%%RAIL%%', () => rail)
  .replace('<style nonce="%%NONCE%%">%%STYLE%%</style>', '<meta name="robots" content="noindex, nofollow">\n  <link rel="stylesheet" href="dashboard.css">')
  .replace('<script nonce="%%NONCE%%">%%SCRIPT%%</script>', '<script src="demo-data.js"></script>\n  <script src="dashboard.js"></script>')
  .replace('<main>', () => '<main>\n    ' + banner)
  .replace(/<title>[^<]*<\/title>/, '<title>Hunter dashboard demo · synthetic data</title>');
if (/%%[A-Z]+%%/.test(html)) throw Error('Unfilled placeholder in index.html');

const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '') + '\n' + railCss +
  '\n.demo-note{margin:0 0 1rem;padding:.5rem .75rem;border:1px solid var(--gc-line);border-radius:7px;font-size:13px;color:var(--gc-muted)}\n' +
  '@media (max-width:760px){.gc-rail .gc-agent:not(.hunter),.gc-rail .gc-group,.gc-rail .gc-foot{display:none}.gc-rail{gap:10px;padding:14px 16px}}\n';

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
writeFileSync(join(out, 'dashboard.css'), css);
writeFileSync(join(out, 'dashboard.js'), `/* Hunter dashboard, from growthcontrol-platform ${commit.slice(0, 12)}. Demo copy: data comes from demo-data.js. */\n` + script);
writeFileSync(join(out, 'demo-data.js'), readFileSync(join(here, 'demo-data.js'), 'utf8'));
console.log(`Hunter demo built from ${commit.slice(0, 12)} into ${out}`);
