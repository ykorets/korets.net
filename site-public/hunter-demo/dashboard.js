/* Hunter dashboard, from growthcontrol-platform 90c3271d9eca. Demo copy: data comes from demo-data.js. */
'use strict';

const byId = id => document.getElementById(id);
const labels = { google: 'Google Ads', local_services: 'Local Services Ads', openai: 'OpenAI Ads', microsoft: 'Microsoft Ads',
  meta: 'Meta Ads' };
const readOnly = new Set(['microsoft', 'meta']);
const titles = { create: 'Create paused campaign', rename: 'Rename campaign', budget: 'Change budget',
  pause: 'Pause campaign', activate: 'Activate campaign' };
const bids = { google: { MANUAL_CPC: 'Manual CPC', TARGET_SPEND: 'Maximize clicks' },
  openai: { impressions: 'Impressions', clicks: 'Clicks' } };
const apiPath = '/dashboard/api';
const pendingKey = 'hunter-demo-pending-operation';
const editor = byId('editor');
const form = byId('operation');
let provider = 'google';
let settings;
let cursor;
let listed = [];
let summaries = {};
let overviewRequest = 0;
let collecting = false;
let collectionNote = '';
const collectionTried = new Set();
let listRequest = 0;
let target;
let preview;
let busy = false;

const errors = {
  dashboard_role_forbidden: 'Your Hunter campaign access is unavailable. Contact your Demo Company administrator.',
  campaign_writes_disabled: 'This workspace is in preview mode.',
  google_budget_unavailable: 'This campaign needs its own USD budget before Hunter can edit it.',
  invalid_campaign_request: 'Check the name, budget and comma-separated location IDs.',
  preview_unavailable: 'Hunter could not preview this change. Check the campaign, targeting and current budget policy.',
  operation_unconfirmed: 'Hunter could not confirm the outcome. Reconcile the operation before trying again.',
  connection_unavailable: 'This advertising connection is unavailable.',
  campaign_list_unavailable: 'Hunter could not load campaigns from this advertising account. Try again in a minute.',
  campaign_detail_unavailable: 'Hunter could not load the results for this campaign. Try again in a minute.',
  summary_unavailable: 'Hunter could not load results from this platform.',
  collection_unavailable: 'Hunter could not collect new data from this platform. The figures shown are the last collected.',
  warehouse_unavailable: 'The data warehouse is unavailable.',
  website_unavailable: 'The website figures could not be read. Try again in a minute.',
  website_not_collected: 'Google Analytics has not been collected yet. The collector runs every hour.',
  invalid_website_request: 'Choose a period to see the website results.',
  activity_unavailable: 'Hunter could not read the change history right now. Try again in a minute.',
  invalid_activity_request: 'Choose 7 or 30 days.',
  board_unavailable: 'Hunter could not load its experiments right now. Try again in a minute.',
  decision_closed: 'Someone on your team has already decided this one. Refresh to see the choice.',
  invalid_decision: 'This option is not available any more. Refresh the page.',
  decision_unavailable: 'Hunter could not record the decision. Try again in a minute.',
  decision_open: 'Nobody has chosen an option for this decision yet.',
  invalid_change_decision: 'This change can no longer be decided here. Refresh the page.',
  change_decision_channel: 'Decisions from this page are not switched on yet: Control Center → Rules → Where a decision may come from must list growth_panel.',
  change_decision_forbidden: 'Your account cannot approve ad changes. Ask the owner to add you as an approver.',
  change_decision_signin: 'Your sign-in has expired. Refresh the page and sign in again.',
  change_decision_expired: 'The approval window has closed; Hunter has to propose it again.',
  change_decision_off: 'Decisions from this page are not switched on for this workspace.',
  change_decision_gone: 'This change is no longer waiting. Refresh to see where it stands.',
  change_decision_changed: 'This change was decided or changed meanwhile. Refresh to see where it stands.',
  change_decision_unavailable: 'The decision could not be recorded right now. Try again in a minute.',
};

async function api(query = '', operation) {
  const response = await fetch(apiPath + query, {
    redirect: 'error',
    cache: 'no-store',
    ...(operation && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(operation) }),
  });
  const result = await response.json();
  if (!response.ok) throw Error(errors[result.error] || 'Hunter could not complete the request. Refresh to check your session.');
  return result;
}

function append(parent, tag, content, className) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (content !== undefined) item.textContent = content;
  parent.append(item);
  return item;
}

const money = (amount, currency) => amount === null ? '—' :
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);

const iconPaths = {
  edit: 'M11.6 2.4a1.4 1.4 0 0 1 2 2L5.5 12.5 2.5 13.5l1-3z',
  pause: 'M5 3v10M11 3v10',
  play: 'M5 3l8 5-8 5z',
};
function iconButton(parent, icon, label, onclick) {
  const button = append(parent, 'button', undefined, 'icon');
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', iconPaths[icon]);
  svg.append(path);
  button.append(svg);
  button.onclick = onclick;
  return button;
}

function renderCampaign(campaign) {
  const row = append(byId('rows'), 'tr');
  const status = campaign.status.toLowerCase();
  const active = isActive(campaign);
  const editable = active || status === 'paused';
  const name = append(row, 'td');
  const title = append(name, 'span', undefined, 'with-action');
  const open = append(title, 'button', campaign.name, 'link');
  open.type = 'button';
  open.setAttribute('aria-label', 'Open results for ' + campaign.name);
  open.onclick = () => openDetail(campaign);
  if (editable && provider !== 'local_services' && !readOnly.has(provider)) {
    iconButton(title, 'edit', 'Rename ' + campaign.name, () => openEditor('rename', campaign));
  }
  append(name, 'small', campaign.id);
  const state = append(append(row, 'td'), 'span', undefined, 'with-action');
  append(state, 'span', active ? 'Active' : words(campaign.status), active ? 'status active' : 'status');
  if (editable && !readOnly.has(provider)) {
    iconButton(state, active ? 'pause' : 'play', (active ? 'Pause ' : 'Activate ') + campaign.name,
      () => openEditor(active ? 'pause' : 'activate', campaign));
  }
  const budget = append(row, 'td');
  const amount = append(budget, 'span', money(campaign.budget, campaign.currency), 'with-action');
  if (editable && !readOnly.has(provider) && !campaign.shared && campaign.currency === 'USD') {
    iconButton(amount, 'edit', 'Change budget of ' + campaign.name, () => openEditor('budget', campaign));
  }
  if (campaign.shared) append(budget, 'small', 'Shared budget');
  const summary = summaries[provider]?.data;
  const results = summary && (summary.campaigns[campaign.id] ?? zero);
  append(row, 'td', results ? money(results.cost, summary.currency) : '…', 'number');
  append(row, 'td', results ? whole(results.clicks) : '…', 'number');
  append(row, 'td', results ? percent(results.clicks, results.impressions) : '…', 'number');
  append(row, 'td', !results ? '…' : summary.conversionsUnavailable ? '—' : decimal(results.conversions), 'number');
}

function renderRows() {
  byId('rows').replaceChildren();
  const spent = campaign => summaries[provider]?.data?.campaigns[campaign.id]?.cost ?? 0;
  [...listed].sort((a, b) => isActive(b) - isActive(a) || spent(b) - spent(a)).forEach(renderCampaign);
}

async function load(more = false) {
  const current = ++listRequest;
  const notice = byId('notice');
  byId('refresh').disabled = !settings;
  byId('create').disabled = !settings?.[provider];
  byId('create').hidden = provider === 'local_services' || readOnly.has(provider) || !settings?.writes;
  byId('next').disabled = true;
  if (!more) {
    byId('campaigns').hidden = true;
    byId('next').hidden = true;
    byId('rows').replaceChildren();
    listed = [];
    cursor = null;
  }
  if (!settings) return;
  if (!settings[provider]) {
    notice.textContent = 'This advertising connection is unavailable.';
    return;
  }
  notice.textContent = 'Loading campaigns…';
  const query = new URLSearchParams({ provider });
  if (more && cursor) query.set('cursor', cursor);
  try {
    const page = await api('?' + query);
    if (current !== listRequest) return;
    listed.push(...page.items);
    renderRows();
    const count = listed.length;
    byId('campaigns').hidden = !count;
    notice.textContent = count ? count + (count === 1 ? ' campaign' : ' campaigns') + ' · results for the ' + periodName() : 'No campaigns to show.';
    cursor = page.cursor;
    byId('next').hidden = !cursor;
  } catch (error) {
    if (current === listRequest) notice.textContent = error.message;
  } finally {
    if (current === listRequest) byId('next').disabled = !cursor;
  }
}

const budgetNames = { google: 'Daily budget', local_services: 'Average daily budget', openai: 'Lifetime budget',
  microsoft: 'Daily budget', meta: 'Daily budget' };
const whole = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
const decimal = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
const percent = (part, total) => total ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 2 }).format(part / total) : '—';
const ratio = (cost, count, currency) => count ? money(cost / count, currency) : '—';
const words = value => value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replaceAll('_', ' ') : '—';
const zero = { impressions: 0, clicks: 0, cost: 0, conversions: 0 };
const isActive = campaign => ['active', 'enabled'].includes(campaign.status.toLowerCase());
const accountDay = (offset = 0) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
  return new Date(Date.parse(today + 'T00:00:00Z') - offset * 86400000).toISOString().slice(0, 10);
};
const monthName = (day, style = 'long') => dayDate(day).toLocaleDateString('en-US', { month: style, year: 'numeric', timeZone: 'UTC' });
const periodQuery = () => (period.days ? { days: period.days } : { from: period.from, to: period.to });
const periodName = () => period.days ? 'last ' + period.days + ' days' : period.month ? monthName(period.from) :
  shortDay(period.from) + ' – ' + shortDay(period.to);
const priorName = () => period.days ? 'prior ' + period.days + ' days' : period.month ?
  monthName(new Date(Date.UTC(Number(period.from.slice(0, 4)), Number(period.from.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10), 'short') :
  'previous period';
const dayDate = day => new Date(day + 'T12:00:00Z');
const shortDay = day => dayDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const longDay = day => dayDate(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const add = (a, b) => ({ impressions: a.impressions + b.impressions, clicks: a.clicks + b.clicks,
  cost: a.cost + b.cost, conversions: a.conversions + b.conversions });
function daysBetween(from, to) {
  const list = [];
  for (let time = dayDate(from).getTime(); time <= dayDate(to).getTime() && list.length < 370; time += 86400000) {
    list.push(new Date(time).toISOString().slice(0, 10));
  }
  return list;
}
function change(now, before) {
  if (now === null || before === null) return '';
  if (!before) return now ? 'Nothing in the ' + priorName() : '';
  const share = (now - before) / Math.abs(before);
  if (Math.abs(share) < 0.005) return 'Same as the ' + priorName();
  return (share > 0 ? '▲ ' : '▼ ') + new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: Math.abs(share) < 0.1 ? 1 : 0 })
    .format(Math.abs(share)) + ' vs ' + priorName();
}
const rate = (part, total) => total ? part / total : null;
function tile(parent, label, value, note, lead) {
  const item = append(parent, 'div', undefined, lead ? 'tile lead' : 'tile');
  append(item, 'span', label);
  append(item, 'strong', value);
  append(item, 'small', note ?? '');
}
function metricTiles(parent, totals, previous, currency, conversions) {
  tile(parent, 'Spend', money(totals.cost, currency), previous && change(totals.cost, previous.cost), true);
  tile(parent, 'Impressions', whole(totals.impressions), previous && change(totals.impressions, previous.impressions));
  tile(parent, 'Clicks', whole(totals.clicks), previous && change(totals.clicks, previous.clicks));
  tile(parent, 'Click rate', percent(totals.clicks, totals.impressions),
    previous && change(rate(totals.clicks, totals.impressions), rate(previous.clicks, previous.impressions)));
  tile(parent, 'Cost per click', ratio(totals.cost, totals.clicks, currency),
    previous && change(rate(totals.cost, totals.clicks), rate(previous.cost, previous.clicks)));
  if (!conversions) return;
  tile(parent, 'Conversions', decimal(totals.conversions), previous && change(totals.conversions, previous.conversions));
  tile(parent, 'Cost per conversion', ratio(totals.cost, totals.conversions, currency),
    previous && change(rate(totals.cost, totals.conversions), rate(previous.cost, previous.conversions)));
}

let opened;
let period = { days: '30' };
let detailRequest = 0;

function table(parent, columns, rows) {
  const scroll = append(parent, 'div', undefined, 'table-scroll');
  const body = append(scroll, 'table');
  const head = append(append(body, 'thead'), 'tr');
  for (const [label, , number] of columns) append(head, 'th', label, number ? 'number' : '').scope = 'col';
  const content = append(body, 'tbody');
  for (const row of rows) {
    const line = append(content, 'tr');
    for (const [, value, number] of columns) append(line, 'td', value(row), number ? 'number' : '');
  }
}

function block(title, note) {
  const section = append(byId('detail-body'), 'section', undefined, 'block');
  append(section, 'h3', title);
  if (note) append(section, 'p', note, 'help');
  return section;
}

function niceTop(value) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map(step => step * power).find(step => step >= value);
}
function chart(parent, dates, series, currency, counts) {
  const value = amount => counts ? whole(amount) : money(amount, currency);
  parent.replaceChildren();
  const totals = dates.map((_, index) => series.reduce((total, item) => total + Math.max(item.values[index], 0), 0));
  if (!totals.some(Boolean)) {
    append(parent, 'p', counts ? counts.empty : 'No spend in this period.', 'empty');
    return;
  }
  const top = niceTop(Math.max(...totals));
  const axisMoney = amount => counts ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(amount) :
    new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(top / 2) ? 0 : 2 }).format(amount);
  const plot = append(parent, 'div', undefined, 'plot');
  const axis = append(plot, 'div', undefined, 'axis');
  for (const value of [top, top / 2, 0]) append(axis, 'span', axisMoney(value));
  const bars = append(plot, 'div', undefined, 'bars');
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', (counts ? counts.name : 'Spend') + ' per day, ' + shortDay(dates[0]) + ' to ' + shortDay(dates[dates.length - 1]) +
    '. Highest day ' + value(Math.max(...totals)) + '.');
  const tip = append(bars, 'div', undefined, 'tip');
  tip.hidden = true;
  dates.forEach((date, index) => {
    const column = append(bars, 'div', undefined, 'col');
    for (const item of series) {
      const amount = item.values[index];
      if (amount <= 0) continue;
      append(column, 'div', undefined, 'seg s-' + item.key).style.height = 'calc(' + (amount / top * 100) + '% - 2px)';
    }
    column.onmouseenter = () => {
      tip.replaceChildren();
      append(tip, 'b', longDay(date));
      for (const item of series) {
        if (series.length > 1 && !item.values[index]) continue;
        const line = append(tip, 'div');
        const name = append(line, 'span');
        append(name, 'i', undefined, 'swatch s-' + item.key);
        name.append(item.label);
        append(line, 'span', value(item.values[index]));
      }
      if (series.length > 1) {
        const total = append(tip, 'div');
        append(total, 'span', 'Total');
        append(total, 'span', value(series.reduce((sum, item) => sum + item.values[index], 0)));
      }
      tip.hidden = false;
      const left = column.offsetLeft + column.offsetWidth / 2;
      const flip = left > bars.offsetWidth / 2;
      tip.style.left = flip ? '' : (left + 12) + 'px';
      tip.style.right = flip ? (bars.offsetWidth - left + 12) + 'px' : '';
      tip.style.top = '.5rem';
    };
    column.onmouseleave = () => { tip.hidden = true; };
  });
  const labels = append(plot, 'div', undefined, 'dates');
  const marks = dates.length > 2 ? [0, Math.floor((dates.length - 1) / 2), dates.length - 1] : dates.map((_, index) => index);
  for (const index of marks) append(labels, 'span', shortDay(dates[index]));
}

const ago = iso => {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + ' min ago';
  const hours = Math.round(minutes / 60);
  return hours < 48 ? hours + (hours === 1 ? ' hour ago' : ' hours ago') : Math.round(hours / 24) + ' days ago';
};

function renderCollected() {
  const line = byId('overview-collected');
  line.replaceChildren();
  if (settings?.source !== 'warehouse') return;
  const times = Object.keys(labels).map(name => summaries[name]?.data).filter(Boolean).map(data => data.collectedAt);
  const oldest = times.includes(null) ? null : times.sort()[0];
  line.append(collectionNote, collecting ? 'Collecting the latest data from the advertising accounts… ' :
    oldest ? 'Data collected from the advertising accounts ' + ago(oldest) + '. ' :
      times.length ? 'No data has been collected yet. ' : '');
  const button = append(line, 'button', 'Update now', 'link');
  button.type = 'button';
  button.disabled = collecting;
  button.onclick = () => collectNow(Object.keys(labels).filter(name => settings[name]));
}

async function collectNow(all) {
  const names = all.filter(name => !readOnly.has(name));
  if (collecting || !names.length) return;
  collecting = true;
  collectionNote = '';
  renderCollected();
  const results = await Promise.all(names.map(name => {
    collectionTried.add(name);
    return api('', { action: 'collect', provider: name }).then(() => null, error => labels[name] + ': ' + error.message);
  }));
  collecting = false;
  collectionNote = results.filter(Boolean).map(text => text + ' ').join('');
  loadOverview();
}

function renderOverview() {
  const names = Object.keys(labels).filter(name => settings?.[name]);
  const ready = names.filter(name => summaries[name]?.data);
  const loading = names.filter(name => summaries[name]?.loading);
  const failed = names.filter(name => summaries[name]?.error);
  const blended = ready.filter(name => summaries[name].data.currency === 'USD');
  const tiles = byId('overview-tiles');
  tiles.replaceChildren();
  byId('overview-chart').replaceChildren();
  byId('overview-legend').replaceChildren();
  const first = summaries[ready[0]]?.data;
  byId('overview-range').textContent = !first ? '' : shortDay(first.from) + ' – ' + shortDay(first.to) +
    (first.previousFrom ? ', compared with ' + shortDay(first.previousFrom) + ' – ' + shortDay(first.previousTo) : ', compared with the ' + priorName());
  if (!names.length) {
    byId('overview-notice').textContent = settings ? 'No advertising platform is connected yet.' : '';
  } else if (!blended.length) {
    for (const label of ['Spend', 'Impressions', 'Clicks', 'Click rate', 'Cost per click', 'Conversions', 'Cost per conversion']) {
      tile(tiles, label, loading.length ? '…' : '—', '', label === 'Spend');
    }
    append(byId('overview-chart'), 'p', loading.length ? 'Loading results…' : 'No results to show.', 'empty');
  } else {
    const totals = blended.map(name => summaries[name].data.totals).reduce(add, zero);
    const known = blended.every(name => summaries[name].data.previous);
    const previous = known ? blended.map(name => summaries[name].data.previous).reduce(add, zero) : null;
    metricTiles(tiles, totals, loading.length ? null : previous, 'USD', true);
    const leads = summaries.local_services?.data?.leads;
    if (leads) tile(tiles, 'Local Services leads', (leads.capped ? '1,000+' : whole(leads.total)), leads.charged + ' charged');
    const dates = daysBetween(first.from, first.to);
    const series = blended.map(name => {
      const byDay = new Map(summaries[name].data.daily.map(day => [day.date, day.cost]));
      return { key: name, label: labels[name], values: dates.map(date => byDay.get(date) ?? 0) };
    });
    chart(byId('overview-chart'), dates, series, 'USD');
    for (const name of blended) {
      const item = append(byId('overview-legend'), 'li');
      append(item, 'i', undefined, 'swatch s-' + name);
      item.append(labels[name]);
    }
  }
  if (names.length) {
    const notes = [];
    if (loading.length) notes.push('Still loading: ' + loading.map(name => labels[name]).join(', ') + '.');
    if (failed.length) notes.push('Not included, could not be loaded: ' + failed.map(name => labels[name]).join(', ') + '.');
    const uncollected = names.filter(name => summaries[name]?.uncollected);
    if (uncollected.length) notes.push('Not included, nothing collected yet: ' + uncollected.map(name => labels[name]).join(', ') + '.');
    const kept = ready.map(name => summaries[name].data.coverageFrom).filter(Boolean).sort().at(-1);
    if (kept && first && kept > first.from) notes.push('History before ' + shortDay(kept) + ' is still being collected; earlier days are not included yet.');
    if (ready.includes('openai') || ready.includes('meta')) {
      notes.push('Conversions come from Google Ads, Local Services Ads and Microsoft Ads; OpenAI Ads and Meta Ads report spend, impressions and clicks.');
    }
    byId('overview-notice').textContent = notes.join(' ');
  }
  renderCollected();

  const platforms = byId('overview-platforms');
  platforms.replaceChildren();
  const spend = blended.map(name => summaries[name].data.totals.cost).reduce((a, b) => a + Math.max(b, 0), 0);
  const scroll = append(platforms, 'div', undefined, 'table-scroll');
  const body = append(scroll, 'table');
  const head = append(append(body, 'thead'), 'tr');
  for (const [label, number] of [['Platform'], ['Spend', true], ['Share of spend'], ['Impressions', true], ['Clicks', true],
    ['Click rate', true], ['Cost per click', true], ['Conversions', true], ['Cost per conversion', true]]) {
    append(head, 'th', label, number ? 'number' : '').scope = 'col';
  }
  const content = append(body, 'tbody');
  for (const name of Object.keys(labels)) {
    const row = append(content, 'tr');
    const cell = append(row, 'td');
    append(cell, 'i', undefined, 'swatch s-' + name);
    const data = summaries[name]?.data;
    if (!data) {
      cell.append(labels[name]);
      const state = append(row, 'td', !settings ? '' : !settings[name] ? 'Not connected' : summaries[name]?.error ? 'Could not be loaded' : summaries[name]?.uncollected ? 'No data collected yet. Check the ' + labels[name] + ' connection in Hunter.' : 'Loading…');
      state.colSpan = 8;
      state.className = 'muted';
      continue;
    }
    const open = append(cell, 'button', labels[name], 'link');
    open.type = 'button';
    open.setAttribute('aria-label', 'Show ' + labels[name] + ' campaigns');
    open.onclick = () => { setProvider(name); byId('campaigns-title').scrollIntoView({ behavior: 'smooth' }); };
    const { totals, currency } = data;
    append(row, 'td', money(totals.cost, currency), 'number');
    const share = append(row, 'td');
    if (currency === 'USD' && spend > 0) {
      const part = Math.max(totals.cost, 0) / spend;
      append(append(share, 'span', undefined, 'share'), 'i', undefined, 's-' + name).style.width = (part * 100) + '%';
      share.append(new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 }).format(part));
    } else share.textContent = '—';
    append(row, 'td', whole(totals.impressions), 'number');
    append(row, 'td', whole(totals.clicks), 'number');
    append(row, 'td', percent(totals.clicks, totals.impressions), 'number');
    append(row, 'td', ratio(totals.cost, totals.clicks, currency), 'number');
    append(row, 'td', data.conversionsUnavailable ? '—' : decimal(totals.conversions), 'number');
    append(row, 'td', data.conversionsUnavailable ? '—' : ratio(totals.cost, totals.conversions, currency), 'number');
  }
}

const cacheKey = () => 'hunter-demo-overview-v1-' + new URLSearchParams(periodQuery());
function cachedOverview() {
  try { const value = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); return value && typeof value === 'object' ? value : null; } catch { return null; }
}
function keepOverview(value) {
  try { localStorage.setItem(cacheKey(), JSON.stringify(value)); } catch {}
}

function afterOverview() {
  renderOverview();
  if (listed.length) renderRows();
  const waiting = Object.keys(labels).some(key => summaries[key]?.loading && !summaries[key]?.first);
  const stale = Object.keys(labels).filter(key => (summaries[key]?.data?.stale || summaries[key]?.first) && !collectionTried.has(key));
  if (!waiting && stale.length) collectNow(stale);
}

function loadOverview() {
  const current = ++overviewRequest;
  summaries = {};
  if (settings?.source === 'warehouse') {
    const names = Object.keys(labels).filter(name => settings[name]);
    const cached = cachedOverview();
    for (const name of names) summaries[name] = cached?.[name] && !cached[name].error ? { data: cached[name] } : { loading: true };
    renderOverview();
    api('?' + new URLSearchParams(periodQuery())).then(result => {
      if (current !== overviewRequest) return;
      for (const name of names) {
        const data = result[name];
        summaries[name] = !data || data.error ? { error: true } : data.collectedAt !== null ? { data } : readOnly.has(name) ? { uncollected: true } : { loading: true, first: true };
      }
      keepOverview(result);
      afterOverview();
    }, () => {
      if (current !== overviewRequest) return;
      for (const name of names) if (!summaries[name].data) summaries[name] = { error: true };
      renderOverview();
    });
    return;
  }
  for (const name of Object.keys(labels)) {
    if (!settings?.[name]) continue;
    summaries[name] = { loading: true };
    api('?' + new URLSearchParams({ provider: name, ...periodQuery() })).then(data => ({ data }), () => ({ error: true })).then(result => {
      if (current !== overviewRequest) return;
      summaries[name] = result;
      renderOverview();
      if (name === provider && listed.length) renderRows();
      const waiting = Object.keys(labels).some(key => summaries[key]?.loading);
      const stale = Object.keys(labels).filter(key => summaries[key]?.data?.stale && !collectionTried.has(key));
      if (!waiting && stale.length) collectNow(stale);
    });
  }
  renderOverview();
}

let websiteRequestId = 0;
const engagement = (engaged, sessions) => percent(engaged, sessions);
function renderWebsite(state) {
  const tiles = byId('website-tiles');
  const notice = byId('website-notice');
  tiles.replaceChildren();
  for (const id of ['website-chart', 'website-channels', 'website-pages']) byId(id).replaceChildren();
  const data = state.data;
  const names = ['Sessions', 'Users', 'New users', 'Engagement rate', 'Leads (form)', 'Lead rate', 'Call clicks'];
  if (!data) {
    for (const name of names) tile(tiles, name, state.loading ? '…' : '—', '', name === 'Sessions');
    notice.textContent = state.loading ? 'Loading website figures…' : state.error;
    return;
  }
  const t = data.totals;
  const p = data.previous ?? { sessions: null, users: null, newUsers: null, engaged: null, leads: null, calls: null };
  const ratio = (a, b) => (a === null || b === null ? null : rate(a, b));
  tile(tiles, 'Sessions', whole(t.sessions), change(t.sessions, p.sessions), true);
  tile(tiles, 'Users', t.users === null ? '—' : whole(t.users), t.users === null ? 'Shown for the last 7 or 30 days' : change(t.users, p.users));
  tile(tiles, 'New users', whole(t.newUsers), change(t.newUsers, p.newUsers));
  tile(tiles, 'Engagement rate', engagement(t.engaged, t.sessions), change(rate(t.engaged, t.sessions), ratio(p.engaged, p.sessions)));
  tile(tiles, 'Leads (form)', whole(t.leads), change(t.leads, p.leads));
  tile(tiles, 'Lead rate', percent(t.leads, t.sessions), change(rate(t.leads, t.sessions), ratio(p.leads, p.sessions)));
  tile(tiles, 'Call clicks', whole(t.calls), change(t.calls, p.calls));
  notice.textContent = 'Collected from Google Analytics ' + ago(data.collectedAt) + (data.stale ? ' (overdue)' : '') + '. ' +
    'Leads are website form submissions (generate_lead); call clicks are taps on the phone number. ' +
    'Google Analytics counts days in UTC, so totals can differ slightly from the advertising platforms. ' +
    (data.previous ? 'Compared with ' + shortDay(data.previousFrom) + ' – ' + shortDay(data.previousTo) + '.' :
      'The previous period is before the kept year.');
  const dates = daysBetween(data.from, data.to);
  const byDay = new Map(data.daily.map(item => [item.date, item.sessions]));
  chart(byId('website-chart'), dates, [{ key: 'single', label: 'Sessions', values: dates.map(date => byDay.get(date) ?? 0) }], null,
    { name: 'Sessions', empty: 'No website sessions in this period.' });
  if (data.channels.length) {
    table(byId('website-channels'), [
      ['Channel', row => row.channel],
      ['Sessions', row => whole(row.sessions), true],
      ['Share', row => percent(row.sessions, t.sessions), true],
      ['Users', row => whole(row.users), true],
      ['Engagement rate', row => engagement(row.engaged, row.sessions), true],
      ['Leads (form)', row => whole(row.leads), true],
      ['Lead rate', row => percent(row.leads, row.sessions), true],
      ['Call clicks', row => whole(row.calls), true],
    ], data.channels);
  } else append(byId('website-channels'), 'p', 'No website sessions in this period.', 'empty');
  if (data.pages.length) {
    table(byId('website-pages'), [
      ['Landing page', row => row.page],
      ['Sessions', row => whole(row.sessions), true],
      ['Engagement rate', row => engagement(row.engaged, row.sessions), true],
      ['Leads (form)', row => whole(row.leads), true],
      ['Lead rate', row => percent(row.leads, row.sessions), true],
    ], data.pages);
  } else append(byId('website-pages'), 'p', 'No landing pages in this period.', 'empty');
}

function loadWebsite() {
  if (!settings?.website || view !== 'website') return;
  const current = ++websiteRequestId;
  renderWebsite({ loading: true });
  api('?' + new URLSearchParams({ website: '1', ...periodQuery() })).then(data => {
    if (current === websiteRequestId) renderWebsite({ data });
  }, error => {
    if (current === websiteRequestId) renderWebsite({ error: error.message });
  });
}

let boardState = null;
let deciding = false;
const statusWords = { planned: 'Planned', running: 'Running', needs_decision: 'Needs your decision', completed: 'Completed', stopped: 'Stopped' };
const healthWords = { on_track: 'On track', at_risk: 'At risk', off_track: 'Off track' };
const leanWords = { positive: 'Leaning positive', negative: 'Leaning negative', unclear: 'Too early to tell' };
const boardOrder = { needs_decision: 0, running: 1, planned: 2, completed: 3, stopped: 4 };
const recent = iso => !!iso && Date.now() - Date.parse(iso) < 30 * 864e5;
function showBoard() {
  const decided = boardState?.available && boardState.decisions.some(d => d.status !== 'pending' && recent(d.team?.decided_at));
  const content = boardState?.available && (boardState.experiments.length || decided || boardState.report);
  byId('board').hidden = !content || view !== 'ads' || !!opened;
  showNeeds();
}
let needsShown = false;
function showNeeds() { byId('needs').hidden = !needsShown || view !== 'ads' || !!opened; }
function pill(parent, text, kind) { return append(parent, 'span', text, 'pill' + (kind ? ' ' + kind : '')); }
function renderExperiment(parent, e) {
  const card = append(parent, 'article', undefined, 'experiment');
  const head = append(card, 'div', undefined, 'experiment-head');
  append(head, 'h3', e.title);
  const settled = e.status === 'needs_decision' && decidedFor(e);
  pill(head, settled ? 'Decision made · being carried out' : statusWords[e.status] ?? e.status, e.status === 'needs_decision' && !settled ? 'warn' : e.status === 'running' || settled ? 'good' : '');
  append(card, 'p', e.hypothesis, 'help');
  const facts = append(card, 'dl', undefined, 'facts');
  const fact = (label, value) => { if (!value) return; append(facts, 'dt', label); append(facts, 'dd', value); };
  const open = e.status === 'running' || e.status === 'needs_decision';
  if (open) {
    fact('Progress', healthWords[e.health] ?? e.health);
    fact('Direction', (leanWords[e.lean] ?? e.lean) + (e.lean_reason ? ' — ' + e.lean_reason : ''));
  }
  if (e.started_on) fact('Started', shortDay(e.started_on));
  if (e.status !== 'completed' && e.status !== 'stopped') fact('Ends', e.ends_on ? shortDay(e.ends_on) : e.end_condition);
  if (e.result) fact('Result', e.result);
  if (e.next_step) fact('Next', e.next_step);
  if (open) card.classList.add('lean-' + (e.lean ?? 'unclear'));
}
function renderDecision(parent, d) {
  const card = append(parent, 'article', undefined, 'decision');
  card.id = 'decision-' + d.id;
  append(card, 'p', 'Decision for your team', 'eyebrow');
  append(card, 'h3', d.question);
  const advice = append(card, 'p', undefined, 'advice');
  append(advice, 'strong', 'Hunter recommends: ' + (d.recommended_label ?? d.recommended_option) + '. ');
  advice.append(d.reasoning);
  if (d.status !== 'pending' && d.team) {
    append(card, 'p', 'Decided: ' + (d.team.label ?? d.team.option) + ' — ' + d.team.decided_by + ', ' + shortDay(d.team.decided_at.slice(0, 10)), 'help');
    renderCarriedOut(card, d);
    return;
  }
  const options = append(card, 'div', undefined, 'decision-options');
  const ordered = [...d.options].sort((a, b) => (b.id === d.recommended_option) - (a.id === d.recommended_option));
  for (const option of ordered) {
    const recommended = option.id === d.recommended_option;
    const row = append(options, 'div', undefined, 'decision-option' + (recommended ? ' recommended' : ''));
    const button = append(row, 'button', recommended ? 'Approve: ' + option.label : option.label, recommended ? 'primary' : '');
    button.type = 'button';
    button.onclick = () => decideOption(d, option);
    const what = append(row, 'div', undefined, 'option-plan');
    if (!option.plan) { append(what, 'p', 'Hunter carries this out later.', 'help'); continue; }
    append(what, 'p', option.plan.steps.length ? 'Applies now: ' + option.plan.summary : option.plan.summary + ' Nothing changes in the ad accounts.', 'help');
    if (option.plan.steps.length > 1) {
      const list = append(what, 'ul', undefined, 'plan-steps');
      for (const step of option.plan.steps) append(list, 'li', step);
    }
  }
  append(card, 'p', 'Your team makes the call. Choosing an option that applies now counts as your approval of those changes.', 'help');
}
const chosenOption = d => d?.team ? d.options.find(o => o.id === d.team.option) : null;
const blockOf = d => activityState.data[7]?.core ? activityLines(activityState.data[7]).find(l => l.kind === 'decision' && l.decision === d.id) : null;
function needsItems() {
  const items = [];
  const decisions = boardState?.available ? boardState.decisions : [];
  for (const d of decisions.filter(x => x.status === 'pending')) items.push({ kind: 'decision', d });
  const data = activityState.data[7];
  if (!data?.core) return { items, ready: false };
  const lines = activityLines(data);
  for (const l of lines.filter(x => x.source === 'core' && x.stage === 'waiting')) items.push({ kind: 'waiting', line: l });
  for (const d of decisions.filter(x => x.status !== 'pending' && x.team && Date.now() - Date.parse(x.team.decided_at) < 3 * 864e5)) {
    const plan = chosenOption(d)?.plan;
    const block = blockOf(d);
    if (plan?.steps.length && (!block || block.steps.length < plan.steps.length && !['running', 'scheduled', 'waiting'].includes(block.stage)))
      items.push({ kind: 'unfinished', d, block });
  }
  const weekAgo = Date.now() - 7 * 864e5, retried = new Set(items.filter(i => i.kind === 'unfinished').map(i => i.d.id));
  for (const l of lines.filter(x => x.source === 'core' && ['failed', 'partial'].includes(x.stage) && !retried.has(x.decision) &&
    Date.parse(x.at.replace(' ', 'T') + 'Z') > weekAgo).slice(0, 3)) items.push({ kind: 'failed', line: l });
  return { items, ready: true };
}
function renderNeeds() {
  const list = byId('needs-list');
  list.replaceChildren();
  const { items, ready } = needsItems();
  needsShown = items.length > 0 || ready;
  showNeeds();
  byId('needs-count').textContent = items.length ? String(items.length) : '';
  if (!items.length) { append(list, 'p', 'Nothing needs you right now. Hunter will ask here when it does.', 'needs-empty'); return; }
  for (const item of items) {
    if (item.kind === 'decision') { renderDecision(list, item.d); continue; }
    const card = append(list, 'article', undefined, 'need need-' + item.kind);
    if (item.kind === 'unfinished') {
      append(card, 'p', 'Chosen, not applied yet', 'eyebrow');
      append(card, 'h3', item.d.question);
      append(card, 'p', (item.d.team.label ?? item.d.team.option) + ' — ' + item.d.team.decided_by + '. ' +
        (item.block ? 'Some of its changes did not go through.' : 'Its changes have not reached Growth Control.'), 'help');
      retryButton(card, item.d);
      continue;
    }
    const l = item.line;
    append(card, 'p', item.kind === 'waiting' ? 'Waiting for an approver' : l.stage === 'partial' ? 'Partly applied' : 'Not applied', 'eyebrow');
    append(card, 'h3', l.kind === 'decision' ? blockTitle(l) : l.text);
    const where = l.kind === 'decision' ? blockScope(l) : [l.campaign, l.platform].filter(Boolean).join(' · ');
    if (where) append(card, 'p', where, 'help');
    const why = l.kind === 'decision' ? l.steps[0]?.reason : l.reason;
    if (why) append(card, 'p', 'Why: ' + firstSentences(why, 2), 'help');
    const row = item.kind === 'waiting' ? blockButtons(card, l.kind === 'decision' ? l : { steps: [l], decision: null, kind: 'single', text: l.text })
      : append(card, 'div', undefined, 'change-actions');
    const open = append(row ?? append(card, 'div', undefined, 'change-actions'), 'button', 'See it in Activity →', 'link small-link');
    open.type = 'button';
    open.onclick = () => setView('activity');
  }
}
function decidedFor(e) {
  const own = (boardState?.decisions ?? []).filter(d => d.experiment_id === e.id);
  return own.length > 0 && own.every(d => d.status !== 'pending');
}
function renderCarriedOut(card, d) {
  const box = append(card, 'div', undefined, 'carried');
  if (!activityState.data[7]?.core) { append(box, 'p', 'Reading what Hunter has done…', 'help'); return; }
  const block = blockOf(d);
  if (!block) {
    const plan = chosenOption(d)?.plan;
    if (plan && !plan.steps.length) { append(box, 'p', 'No change to the ad accounts.', 'help'); return; }
    append(box, 'p', plan ? 'Not applied yet. Try again under Needs you.' : 'Hunter has not started this yet.', 'help');
    return;
  }
  const line = append(box, 'p', undefined, 'carried-line');
  append(line, 'span', blockStageLabel(block), 'stage stage-' + block.stage);
  line.append(blockScope(block));
  const row = blockButtons(box, block) ?? append(box, 'div', undefined, 'change-actions');
  const open = append(row, 'button', 'See it in Activity →', 'link small-link');
  open.type = 'button';
  open.onclick = () => setView('activity');
}
function blockButtons(parent, block) {
  const open = block.steps.filter(st => ['scheduled', 'waiting'].includes(st.stage) && st.payloadDigest);
  if (!open.length) return;
  const row = append(parent, 'div', undefined, 'change-actions');
  const button = (label, decision, className) => {
    const b = append(row, 'button', label, className);
    b.type = 'button';
    b.onclick = () => decideBlock(block, open, decision);
  };
  button(open.some(st => st.stage === 'waiting') ? 'Approve' : 'Apply now', 'approve', 'primary small');
  button('Cancel', 'reject', 'small');
  return row;
}
async function decideBlock(block, steps, decision) {
  if (deciding) return;
  const what = blockTitle(block);
  if (!confirm(decision === 'approve' ? 'Apply now: ' + what + '?' : 'Cancel: ' + what + '? None of its changes will be made.')) return;
  deciding = true;
  const notice = byId(view === 'activity' ? 'activity-notice' : 'board-notice');
  notice.textContent = decision === 'approve' ? 'Applying…' : 'Cancelling…';
  const failed = [];
  for (const st of steps) {
    try { await api('', { action: 'decide-change', actionId: st.id, payloadDigest: st.payloadDigest, decision }); }
    catch (error) { failed.push(error.message); }
  }
  const ok = steps.length - failed.length;
  notice.textContent = !failed.length ? (decision === 'approve' ? 'Approved. Hunter applies it now; the log shows the result.' : 'Cancelled. Nothing was changed.')
    : (ok ? ok + ' of ' + steps.length + ' changes were ' + (decision === 'approve' ? 'approved' : 'cancelled') + '. ' : '') + failed[0];
  for (const days of Object.keys(activityState.data)) delete activityState.data[days];
  try { await loadActivitySummary(); renderBoard(); if (view === 'activity') await loadActivity(); }
  finally { deciding = false; }
}
const channelWords = { google: 'Google Search', microsoft: 'Microsoft Ads', meta: 'Meta', openai: 'ChatGPT ads',
  local_services: 'Local Services', other: 'Advertising' };
const metricWords = { cost_per_click: 'Cost per click', leads: 'Real leads', cost_per_lead: 'Cost per lead', clicks: 'Clicks',
  impressions: 'Impressions', spend: 'Spent', ctr: 'Click-through rate', conversions: 'Conversions' };
const moneyMetrics = new Set(['cost_per_click', 'cost_per_lead', 'spend']);
const chartable = new Set(['google', 'microsoft', 'meta', 'openai', 'local_services']);
const experimentFigures = {};
const accountToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const dayIndex = day => Math.round(Date.parse(day + 'T00:00:00Z') / 864e5);
const addDay = (day, n) => new Date((dayIndex(day) + n) * 864e5).toISOString().slice(0, 10);
const usd = n => n === null || n === undefined || !Number.isFinite(n) ? '—' :
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 100 || Number.isInteger(n) ? 0 : 2 }).format(n);
function metricText(metric, n) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (moneyMetrics.has(metric)) return usd(n);
  if (metric === 'ctr') return n.toFixed(1) + '%';
  return whole(n);
}
function goalLine(t) {
  const amount = t.goal_max !== undefined && t.goal_max !== t.goal ? metricText(t.metric, t.goal) + '–' + metricText(t.metric, t.goal_max) :
    metricText(t.metric, t.goal);
  return 'Goal ' + (t.direction === 'below' ? 'under ' : 'at least ') + amount;
}
function actualOf(metric, e, totals) {
  const reading = (e.readings ?? []).filter(r => r.metric === metric).sort((a, b) => b.as_of.localeCompare(a.as_of))[0];
  if (reading) return { value: reading.value, as_of: reading.as_of };
  if (!totals) return null;
  const leads = (e.readings ?? []).filter(r => r.metric === 'leads').sort((a, b) => b.as_of.localeCompare(a.as_of))[0]?.value;
  const value = { clicks: totals.clicks, impressions: totals.impressions, spend: totals.cost, conversions: totals.conversions,
    cost_per_click: totals.clicks ? totals.cost / totals.clicks : null, ctr: totals.impressions ? totals.clicks / totals.impressions * 100 : null,
    cost_per_lead: leads ? totals.cost / leads : null, leads: undefined }[metric];
  return value === undefined ? null : { value };
}
function svgEl(parent, tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  parent.append(node);
  return node;
}
function experimentChart(parent, e, figures) {
  const draw = () => { parent.replaceChildren(); drawExperimentChart(parent, e, figures, parent.clientWidth); };
  draw();
  if ('ResizeObserver' in window) {
    let width = parent.clientWidth;
    new ResizeObserver(() => { if (parent.clientWidth !== width) { width = parent.clientWidth; draw(); } }).observe(parent);
  }
}
function drawExperimentChart(parent, e, figures, measured) {
  const days = [];
  const last = e.ends_on ?? addDay(e.started_on, 13);
  for (let d = e.started_on; d <= last && days.length < 92; d = addDay(d, 1)) days.push(d);
  const byDay = Object.fromEntries((figures?.daily ?? []).map(row => [row.date, row]));
  const clicks = days.map(d => byDay[d]?.clicks ?? null);
  const cpc = days.map(d => byDay[d] && byDay[d].clicks ? byDay[d].cost / byDay[d].clicks : null);
  const goal = (e.targets ?? []).find(t => t.metric === 'cost_per_click' && t.direction === 'below')?.goal;
  const W = Math.max(280, measured || 640), H = W < 480 ? 150 : 180, L = 4, R = 46, T = 16, B = 22, w = W - L - R, h = H - T - B;
  const topClicks = Math.max(4, ...clicks.filter(v => v !== null)) * 1.25;
  const topCpc = niceTop(Math.max(goal ?? 0, ...cpc.filter(v => v !== null), 1) * 1.25);
  const slot = w / days.length;
  const svg = svgEl(parent, 'svg', { viewBox: `0 0 ${W} ${H}`, class: 'xchart', role: 'img',
    'aria-label': 'Daily clicks and cost per click from ' + shortDay(days[0]) + ' to ' + shortDay(days[days.length - 1]) + '.' });
  for (const f of [0, .5, 1]) {
    const y = T + h - f * h;
    svgEl(svg, 'line', { x1: L, x2: L + w, y1: y, y2: y, class: 'xgrid' });
    svgEl(svg, 'text', { x: L + w + 6, y: y + 4, class: 'xaxis' }).textContent = usd(topCpc * f);
  }
  const today = accountToday();
  days.forEach((d, i) => {
    const x = L + i * slot;
    if (d === today) svgEl(svg, 'rect', { x, y: T, width: slot, height: h, class: 'xtoday' });
    if (clicks[i]) {
      const bh = clicks[i] / topClicks * h;
      svgEl(svg, 'rect', { x: x + slot * .2, y: T + h - bh, width: slot * .6, height: bh, rx: 2, class: 'xbar' });
      if (slot >= 16) svgEl(svg, 'text', { x: x + slot / 2, y: T + h - bh - 4, class: 'xcount', 'text-anchor': 'middle' }).textContent = clicks[i];
    }
  });
  if (goal !== undefined) {
    const y = T + h - goal / topCpc * h;
    svgEl(svg, 'line', { x1: L, x2: L + w, y1: y, y2: y, class: 'xgoal' });
  }
  const points = cpc.map((v, i) => v === null ? null : [L + i * slot + slot / 2, T + h - v / topCpc * h]).filter(Boolean);
  if (points.length > 1) svgEl(svg, 'polyline', { points: points.map(p => p.join(',')).join(' '), class: 'xline' });
  for (const [x, y] of points) svgEl(svg, 'circle', { cx: x, cy: y, r: 3.5, class: 'xdot' });
  const marks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  for (const i of [...new Set(marks)]) {
    svgEl(svg, 'text', { x: L + i * slot + slot / 2, y: H - 6, class: 'xaxis', 'text-anchor': 'middle' }).textContent = shortDay(days[i]);
  }
  const legend = append(parent, 'div', undefined, 'xlegend');
  append(append(legend, 'span'), 'i', undefined, 'key k-bar');
  legend.lastChild.append('Clicks');
  append(append(legend, 'span'), 'i', undefined, 'key k-line');
  legend.lastChild.append('Cost per click');
  if (goal !== undefined) {
    append(append(legend, 'span'), 'i', undefined, 'key k-goal');
    legend.lastChild.append('Goal ' + usd(goal));
  }
}
function renderHero(parent, e) {
  const card = append(parent, 'article', undefined, 'hero');
  const top = append(card, 'div', undefined, 'hero-top');
  append(top, 'span', 'Experiment' + (e.channel ? ' · ' + (channelWords[e.channel] ?? e.channel) : ''), 'eyebrow');
  const health = e.status === 'needs_decision' ? (decidedFor(e) ? ['Decision made · being carried out', 'good'] : ['Needs your decision', 'warn']) :
    { on_track: ['On track', 'good'], at_risk: ['At risk', 'warn'], off_track: ['Off track', 'bad'] }[e.health] ?? ['Running', ''];
  pill(top, health[0], health[1]);
  append(card, 'h3', e.title, 'hero-title');
  append(card, 'p', e.hypothesis, 'help hero-question');

  const today = accountToday();
  const total = e.ends_on ? dayIndex(e.ends_on) - dayIndex(e.started_on) + 1 : null;
  const day = Math.max(1, Math.min(total ?? Infinity, dayIndex(today) - dayIndex(e.started_on) + 1));
  const time = append(card, 'div', undefined, 'hero-time');
  append(time, 'span', shortDay(e.started_on));
  append(time, 'strong', total ? 'Day ' + day + ' of ' + total : 'Day ' + day);
  append(time, 'span', e.ends_on ? 'Decision ' + shortDay(e.ends_on) : e.end_condition ? 'Ends when ' + e.end_condition : '');
  const track = append(card, 'div', undefined, 'meter');
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', String(total ?? day));
  track.setAttribute('aria-valuenow', String(day));
  append(track, 'div').style.width = (total ? Math.round(day / total * 100) : 100) + '%';

  const figures = experimentFigures[e.id];
  const totals = figures?.totals ?? null;
  const tiles = append(card, 'div', undefined, 'hero-tiles');
  const shown = new Set();
  for (const t of (e.targets ?? []).slice(0, 4)) {
    shown.add(t.metric);
    const actual = actualOf(t.metric, e, totals);
    const tile = append(tiles, 'div', undefined, 'tile');
    append(tile, 'span', t.label ?? metricWords[t.metric], 'tile-label');
    append(tile, 'strong', actual ? metricText(t.metric, actual.value) : '—', 'tile-value');
    const met = actual && actual.value !== null && (t.direction === 'below' ? actual.value < t.goal : actual.value >= t.goal);
    const note = append(tile, 'span', (met ? '✓ ' : '') + goalLine(t), 'tile-note' + (met ? ' met' : ''));
    if (t.metric === 'leads' && actual?.as_of) note.title = 'Counted in the CRM on ' + shortDay(actual.as_of);
  }
  if (e.budget_usd && !shown.has('spend') && tiles.childElementCount < 4) {
    const spent = totals ? totals.cost : null;
    const tile = append(tiles, 'div', undefined, 'tile');
    append(tile, 'span', 'Spent', 'tile-label');
    append(tile, 'strong', usd(spent), 'tile-value');
    const bar = append(tile, 'div', undefined, 'meter small');
    append(bar, 'div').style.width = Math.min(100, spent ? spent / e.budget_usd * 100 : 0) + '%';
    append(tile, 'span', 'of ' + usd(e.budget_usd) + ' budget', 'tile-note');
    shown.add('spend');
  }
  if (totals && !shown.has('clicks') && tiles.childElementCount < 4) {
    const tile = append(tiles, 'div', undefined, 'tile');
    append(tile, 'span', 'Clicks', 'tile-label');
    append(tile, 'strong', whole(totals.clicks), 'tile-value');
    append(tile, 'span', whole(totals.impressions) + ' impressions', 'tile-note');
  }
  if (!tiles.childElementCount) tiles.remove();

  if (figures?.daily) {
    append(card, 'p', 'Daily clicks and cost per click', 'eyebrow hero-chart-title');
    experimentChart(append(card, 'div', undefined, 'hero-chart'), e, figures);
  } else if (figures?.error) {
    append(card, 'p', 'Daily figures could not be loaded right now.', 'help');
  }

  const notes = append(card, 'dl', undefined, 'hero-notes');
  const row = (label, value) => { if (!value) return; append(notes, 'dt', label); append(notes, 'dd', value); };
  row('Leaning', (leanWords[e.lean] ?? e.lean) + (e.lean_reason ? ' — ' + e.lean_reason : ''));
  row('Next', e.next_step);
  append(card, 'p', 'From Hunter Agent · your team decides', 'hero-sign');
}
async function loadExperimentFigures(e) {
  const refs = (e.campaign_refs ?? []).filter(r => chartable.has(r.channel) && settings?.[r.channel] !== false);
  if (!refs.length || !e.started_on) return;
  const to = [accountToday(), e.ends_on ?? accountToday()].sort()[0];
  if (to < e.started_on) return;
  try {
    const answers = await Promise.all(refs.map(r => api('?' + new URLSearchParams({ provider: r.channel, id: r.id, from: e.started_on, to }))));
    const byDay = {};
    for (const answer of answers) {
      for (const row of answer.daily ?? []) {
        const day = byDay[row.date] ??= { date: row.date, impressions: 0, clicks: 0, cost: 0, conversions: 0 };
        for (const key of ['impressions', 'clicks', 'cost', 'conversions']) day[key] += Number(row[key]) || 0;
      }
    }
    const daily = Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));
    const totals = daily.reduce((t, r) => ({ impressions: t.impressions + r.impressions, clicks: t.clicks + r.clicks,
      cost: t.cost + r.cost, conversions: t.conversions + r.conversions }), { impressions: 0, clicks: 0, cost: 0, conversions: 0 });
    experimentFigures[e.id] = { daily, totals };
  } catch {
    experimentFigures[e.id] = { error: true };
  }
  renderBoard();
}

function renderBoard() {
  const decisions = byId('board-decisions'), experiments = byId('board-experiments');
  decisions.replaceChildren();
  experiments.replaceChildren();
  renderNeeds();
  if (!boardState?.available) { showBoard(); return; }
  const decided = boardState.decisions.filter(d => d.status !== 'pending' && recent(d.team?.decided_at)).slice(0, 3);
  for (const d of decided) renderDecision(decisions, d);
  const shown = boardState.experiments
    .filter(e => !['completed', 'stopped'].includes(e.status) || recent(e.updated_at))
    .sort((a, b) => (boardOrder[a.status] ?? 9) - (boardOrder[b.status] ?? 9) || a.title.localeCompare(b.title));
  const live = shown.filter(e => (e.status === 'running' || e.status === 'needs_decision') && e.started_on);
  const rest = shown.filter(e => !live.includes(e));
  for (const e of live) renderHero(experiments, e);
  if (rest.length) append(experiments, 'h3', live.length ? 'Other experiments' : 'Experiments', 'board-subtitle');
  for (const e of rest) renderExperiment(experiments, e);
  const report = boardState.report;
  byId('board-report').hidden = !report;
  if (report) {
    byId('board-report-title').textContent = 'Latest weekly report · week ending ' + shortDay(report.week_ending);
    byId('board-report-text').textContent = report.text;
  }
  showBoard();
  showActivityStrip();
}
async function decideOption(d, option) {
  if (deciding) return;
  const recommended = option.id === d.recommended_option;
  const applies = option.plan?.steps.length;
  const question = (recommended ? 'Approve Hunter\'s recommendation: ' + option.label + '?' :
    'Choose "' + option.label + '" instead of Hunter\'s recommendation?') +
    (applies ? '\n\nThis applies now: ' + option.plan.summary + '\nYour choice is your approval of these changes.' :
      option.plan ? '\n\nNothing changes in the ad accounts.' : '\n\nHunter will carry out your choice later.');
  if (!confirm(question)) return;
  deciding = true;
  const notice = byId('needs-notice');
  notice.textContent = applies ? 'Recording your decision and applying it…' : 'Recording your decision…';
  try {
    const answer = await api('', { action: 'decide', id: d.id, option: option.id });
    boardState.decisions = boardState.decisions.map(x => x.id === d.id ? answer.decision : x);
    notice.textContent = runText(answer.run, option);
    await afterRun();
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    deciding = false;
  }
}
async function retryPlan(d) {
  if (deciding) return;
  deciding = true;
  const notice = byId('needs-notice');
  notice.textContent = 'Applying "' + (chosenOption(d)?.plan?.summary ?? d.team?.label) + '"…';
  try {
    const answer = await api('', { action: 'run-plan', id: d.id });
    notice.textContent = runText(answer.run, chosenOption(d));
    await afterRun();
  } catch (error) {
    notice.textContent = error.message;
  } finally {
    deciding = false;
  }
}
function retryButton(parent, d) {
  const row = append(parent, 'div', undefined, 'change-actions');
  const b = append(row, 'button', 'Try again', 'primary small');
  b.type = 'button';
  b.onclick = () => retryPlan(d);
  return row;
}
function runText(run, option) {
  const what = option?.plan?.summary ?? option?.label ?? 'the change';
  const steps = run?.steps ?? [];
  const failed = steps.find(st => !['approved', 'done'].includes(st.outcome));
  const why = failed ? (errors[failed.error] ?? failed.error ?? 'it was not confirmed') : '';
  switch (run?.state) {
    case 'approved': return 'Done. Hunter is applying "' + what + '" now. Activity shows each change.';
    case 'partial': return steps.filter(st => ['approved', 'done'].includes(st.outcome)).length + ' of ' + steps.length +
      ' changes went through. "' + (failed?.summary ?? '') + '" did not: ' + why + '. Use Try again under Needs you.';
    case 'failed': return 'Your choice is recorded, but the changes did not go through' + (why ? ': ' + why : '') + '. Use Try again under Needs you.';
    case 'no_change': return 'Recorded. Nothing changes in the ad accounts.';
    case 'invalid': return 'Your choice is recorded, but Hunter\'s plan for it could not be read. Hunter will carry it out.';
    default: return 'Recorded. Hunter will carry out "' + (option?.label ?? what) + '".';
  }
}
async function afterRun() {
  for (const days of Object.keys(activityState.data)) delete activityState.data[days];
  renderBoard();
  await loadActivitySummary();
  if (view === 'activity') await loadActivity();
}
async function loadBoard() {
  try {
    boardState = await api('?board=1').catch(() => new Promise(done => setTimeout(done, 1500)).then(() => api('?board=1')));
    byId('board-notice').textContent = '';
    for (const e of boardState.experiments ?? []) {
      if ((e.status === 'running' || e.status === 'needs_decision') && !experimentFigures[e.id]) loadExperimentFigures(e);
    }
  } catch (error) {
    boardState = null;
    byId('board-notice').textContent = error.message;
  }
  renderBoard();
}

const activityState = { days: 30, who: 'all', data: {}, request: 0 };
let activitySummary = null;
const clockOf = at => new Date(at.replace(' ', 'T') + 'Z').toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const accountClock = iso => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const STAGE = { scheduled: 'Scheduled', waiting: 'Waiting for a person', running: 'Being applied', cancelled: 'Cancelled', failed: 'Not applied', expired: 'Expired', partial: 'Partly applied', done: 'Applied' };
function coreLine(r) {
  return { ...r, text: r.journal?.what ?? r.text, campaign: r.journal?.where ?? null, details: r.journal?.items?.length ? r.journal.items : r.details,
    at: accountClock(r.at), actor: 'hunter', who: 'Hunter Agent', via: r.platform ?? 'Growth Control', source: 'core' };
}
function foldDecisions(lines) {
  const out = [], blocks = new Map();
  for (const l of lines) {
    if (!l.decision) { out.push(l); continue; }
    let b = blocks.get(l.decision);
    if (!b) { b = { kind: 'decision', decision: l.decision, actor: 'hunter', who: 'Hunter Agent', via: l.via, source: 'core', steps: [] }; blocks.set(l.decision, b); out.push(b); }
    b.steps.push(l);
  }
  for (const b of blocks.values()) {
    const n = k => b.steps.filter(st => st.stage === k).length, all = b.steps.length;
    b.stage = n('running') ? 'running' : n('waiting') ? 'waiting' : n('scheduled') ? 'scheduled' : n('done') === all ? 'done'
      : n('cancelled') === all ? 'cancelled' : n('done') ? 'partial' : n('failed') ? 'failed' : 'expired';
    const times = b.steps.map(st => st.at).sort(), runs = b.steps.filter(st => st.stage === 'scheduled').map(st => st.at).sort();
    b.at = b.stage === 'scheduled' ? runs[0] : times.at(-1);
    b.done = n('done');
  }
  return out;
}
const decisionOf = id => (boardState?.decisions ?? []).find(d => d.id === id);
function blockTitle(b) {
  if (b.kind === 'single') return b.text;
  const d = decisionOf(b.decision);
  return d?.team?.label ?? d?.recommended_label ?? b.steps.find(st => st.journal)?.journal.what ?? 'Team decision ' + b.decision;
}
function blockStageLabel(b) {
  if (b.stage === 'scheduled') return 'Scheduled · ' + clockOf(b.at);
  if (b.stage === 'done') return 'Applied · ' + clockOf(b.at);
  if (b.stage === 'partial') return 'Partly applied · ' + b.done + ' of ' + b.steps.length;
  return STAGE[b.stage] ?? b.stage;
}
function blockScope(b) {
  const items = b.steps.reduce((n, st) => n + (st.journal?.items?.length ?? 0), 0);
  const places = new Set(b.steps.map(st => st.journal?.where).filter(Boolean)).size;
  const kind = b.steps.every(st => st.operation === 'keyword_manage') ? 'keyword' : b.steps.every(st => /negative/.test(st.operation ?? '')) ? 'negative keyword' : 'item';
  return items ? plural(items, kind) + (places > 1 ? ' in ' + places + (kind === 'item' ? ' places' : ' ad groups') : '') : plural(b.steps.length, 'change');
}
function itemText(verb, item) {
  const m = /^(.*?)( \((?:exact|phrase|broad)\))?$/i.exec(item);
  return verb + ' "' + m[1] + '"' + (m[2] ?? '');
}
const firstSentences = (text, n) => (String(text).match(/[^.!?]+[.!?]+/g) ?? [String(text)]).slice(0, n).join('').trim();
function activityLines(data) {
  const core = foldDecisions((data.core ?? []).map(coreLine));
  const done = core.flatMap(l => l.steps ?? [l]).filter(l => l.stage === 'done').map(l => Date.parse(l.at.replace(' ', 'T') + 'Z'));
  const google = (data.google?.actions ?? []).filter(a => a.actor !== 'hunter' ||
    !done.some(t => Math.abs(t - Date.parse(a.at.replace(' ', 'T') + 'Z')) <= 180_000));
  return [...core, ...google];
}
function activityTotals(lines, days) {
  const today = accountClock(new Date().toISOString()).slice(0, 10), past = l => !['scheduled', 'waiting', 'running'].includes(l.stage);
  const shown = lines.filter(l => past(l) && !['cancelled', 'expired', 'failed'].includes(l.stage));
  const count = f => shown.filter(f).length;
  return { days, today: count(l => l.at.slice(0, 10) === today), hunterToday: count(l => l.at.slice(0, 10) === today && l.actor === 'hunter'),
    total: shown.length, hunter: count(l => l.actor === 'hunter'), people: count(l => l.actor === 'person'), google: count(l => l.actor === 'google'),
    coming: lines.filter(l => !past(l)).length };
}
function showActivityStrip() {
  const strip = byId('activity-strip');
  const s = activitySummary;
  strip.hidden = !s || view !== 'ads' || !!opened;
  if (!s) return;
  strip.replaceChildren();
  append(strip, 'span', 'Activity', 'eyebrow');
  append(strip, 'strong', s.coming ? plural(s.coming, 'change') + ' coming up' : plural(s.today, 'change') + ' today');
  append(strip, 'span', plural(s.total, 'change') + ' in 7 days · Hunter ' + s.hunter + ' · people ' + s.people + (s.google ? ' · Google ' + s.google : ''));
  append(strip, 'span', 'Open log →', 'link-text');
}
function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
async function readActivityPeriod(days, onUpdate) {
  const slot = activityState.data[days] ?? (activityState.data[days] = { core: null, google: null });
  if (!slot.core) slot.core = (await api('?' + new URLSearchParams({ activity: '1', days: String(days) }))).actions;
  onUpdate?.();
  if (!slot.google && !slot.googleLoading) {
    slot.googleLoading = true;
    try { slot.google = await api('?' + new URLSearchParams({ activity: '1', days: String(days), source: 'google' })); }
    catch { slot.googleError = true; }
    slot.googleLoading = false;
    onUpdate?.();
  }
  return slot;
}
async function loadActivitySummary() {
  const update = () => { activitySummary = activityTotals(activityLines(activityState.data[7]), 7); showActivityStrip(); renderBoard(); };
  try { await readActivityPeriod(7, update); } catch { activitySummary = null; showActivityStrip(); }
}
byId('activity-strip').onclick = () => setView('activity');
for (const button of byId('activity').querySelectorAll('[data-days]')) {
  button.onclick = () => { activityState.days = Number(button.dataset.days); loadActivity(); };
}
for (const button of byId('activity').querySelectorAll('[data-who]')) {
  button.onclick = () => { activityState.who = button.dataset.who; renderActivity(); };
}
async function loadActivity() {
  const current = ++activityState.request;
  const days = activityState.days;
  for (const b of byId('activity').querySelectorAll('[data-days]')) b.setAttribute('aria-pressed', String(Number(b.dataset.days) === days));
  if (!activityState.data[days]?.core) {
    byId('activity-notice').textContent = 'Reading the journal…';
    byId('activity-list').replaceChildren();
  }
  try {
    await readActivityPeriod(days, () => { if (current === activityState.request && activityState.days === days) renderActivity(); });
  } catch (error) {
    if (current === activityState.request) byId('activity-notice').textContent = error.message;
  }
}
function decisionItem(list, b) {
  const item = append(list, 'li', undefined, 'activity-item activity-block a-hunter s-' + b.stage);
  append(item, 'span', clockOf(b.at), 'activity-time');
  const body = append(item, 'div', undefined, 'activity-body');
  const head = append(body, 'span', undefined, 'activity-text');
  append(head, 'span', blockStageLabel(b), 'stage stage-' + b.stage);
  head.append(blockTitle(b));
  const d = decisionOf(b.decision);
  const who = append(body, 'span', undefined, 'activity-who');
  who.append('Team decision');
  if (d?.team) { who.append(' · '); append(who, 'b', d.team.decided_by); who.append(' · ' + shortDay(d.team.decided_at.slice(0, 10))); }
  const approvers = [...new Set(b.steps.map(st => st.approvedBy).filter(Boolean))];
  if (approvers.length) { who.append(' · Approved by '); append(who, 'b', approvers.join(', ')); }
  else if (b.stage === 'scheduled') who.append(' · Hunter\'s rules (level 2) apply it at ' + clockOf(b.at) + ' unless someone cancels it');
  else if (b.stage === 'waiting') who.append(' · Needs a person');
  const why = d && d.team?.option === d.recommended_option ? d.reasoning : b.steps[0]?.reason;
  if (why) append(body, 'span', 'Why: ' + firstSentences(why, 2), 'activity-why');
  const holder = b.stage === 'done' || b.stage === 'cancelled' ? append(body, 'details', undefined, 'activity-details') : body;
  if (holder !== body) append(holder, 'summary', 'Show what changed (' + blockScope(b) + ')');
  const places = new Map();
  for (const st of b.steps) {
    const where = st.journal?.where ?? st.platform ?? 'Google Ads';
    if (!places.has(where)) places.set(where, []);
    places.get(where).push(st);
  }
  const steps = append(holder, 'div', undefined, 'block-steps');
  for (const [where, list_] of places) {
    append(steps, 'p', where, 'block-place');
    const ul = append(steps, 'ul');
    for (const st of list_) {
      const lines = st.journal?.items?.length && st.verb ? st.journal.items.map(x => itemText(st.verb, x)) : [st.journal?.what ?? st.text];
      for (const text of lines) {
        const li = append(ul, 'li', undefined, 'block-step');
        if (st.stage !== b.stage && STAGE[st.stage]) append(li, 'span', STAGE[st.stage], 'stage stage-' + st.stage);
        li.append(text);
      }
    }
  }
  blockButtons(body, b);
  append(item, 'span', blockScope(b), 'activity-count');
}
function activityItem(list, a) {
  if (a.kind === 'decision') return decisionItem(list, a);
  const item = append(list, 'li', undefined, 'activity-item a-' + a.actor + (a.stage && a.stage !== 'done' ? ' s-' + a.stage : ''));
  append(item, 'span', clockOf(a.at), 'activity-time');
  const body = append(item, 'div', undefined, 'activity-body');
  const title = append(body, 'span', undefined, 'activity-text');
  if (STAGE[a.stage]) append(title, 'span', STAGE[a.stage], 'stage stage-' + a.stage);
  title.append(a.text);
  const meta = append(body, 'span', undefined, 'activity-meta');
  append(meta, 'b', a.who);
  meta.append(' · ' + a.via + (a.campaign ? ' · ' + a.campaign : '') + (a.adGroup ? ' · ' + a.adGroup : '') +
    (a.account === 'local_services' ? ' · Local Services' : ''));
  if (a.actor === 'hunter') {
    const who = append(body, 'span', undefined, 'activity-who');
    if (a.source === 'core') {
      who.append('Asked by '); append(who, 'b', a.askedBy ?? 'Hunter Agent');
      if (a.approvedBy) { who.append(' · Approved by '); append(who, 'b', a.approvedBy); }
      else if (a.stage === 'scheduled') who.append(' · Hunter\'s rules (level 2) apply it at ' + clockOf(a.at) + ' unless someone cancels it');
      else if (a.stage === 'waiting') who.append(' · Needs a person');
      if (a.decision) { who.append(' · Team decision '); append(who, 'b', a.decision); }
    } else who.textContent = 'Who asked and approved: not recorded for changes before the Growth Control journal';
    if (a.reason) append(body, 'span', 'Why: ' + a.reason, 'activity-why');
  }
  if (a.details?.length === 1) append(body, 'span', a.details[0], 'activity-why');
  else if (a.details?.length) {
    const more = append(body, 'details', undefined, 'activity-details');
    append(more, 'summary', 'Show what changed (' + a.details.length + ')');
    const lines = append(more, 'ul');
    for (const line of a.details) append(lines, 'li', line);
  }
  if (a.source === 'core') blockButtons(body, { steps: [a], decision: null, kind: 'single', text: a.text });
  if (a.changes > 1) append(item, 'span', a.changes + ' changes', 'activity-count');
}
function emptyActivityNotice() {
  if (activityState.days === 30 || activityState.who !== 'all') return 'No changes in this period.';
  const longer = activityState.data[30];
  const latest = longer?.core ? activityLines(longer).filter(l => l.stage === 'done' || !l.stage)
    .map(l => l.at).sort().pop() : null;
  const day = latest ? new Date(latest.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
  return day ? 'No changes in the last 7 days. The latest change was on ' + day + '; switch to 30 days to see it.' : 'No changes in the last 7 days.';
}
function renderActivity() {
  const data = activityState.data[activityState.days];
  for (const b of byId('activity').querySelectorAll('[data-who]')) b.setAttribute('aria-pressed', String(b.dataset.who === activityState.who));
  if (!data?.core) return;
  const lines = activityLines(data), s = activityTotals(lines, activityState.days);
  if (activityState.days === 7) { activitySummary = s; showActivityStrip(); }
  const tiles = byId('activity-tiles');
  tiles.replaceChildren();
  const tile = (label, value, note) => {
    const t = append(tiles, 'div', undefined, 'tile');
    append(t, 'span', label, 'tile-label');
    append(t, 'strong', Number.isFinite(value) ? whole(value) : String(value), 'tile-value');
    append(t, 'span', note ?? '', 'tile-note');
  };
  tile('Coming up', s.coming, 'Scheduled or waiting');
  tile('Today', s.today, s.hunterToday + ' by Hunter');
  tile('Last ' + s.days + ' days', s.total, 'By Hunter ' + s.hunter);
  tile('By people', data.google ? s.people : '…', 'In Google Ads directly');
  const shown = lines.filter(a => activityState.who === 'all' || a.actor === activityState.who);
  const coming = shown.filter(a => ['running', 'scheduled', 'waiting'].includes(a.stage));
  const past = shown.filter(a => !coming.includes(a)).sort((a, b) => b.at.localeCompare(a.at));
  byId('activity-notice').textContent = !shown.length ? emptyActivityNotice() :
    data.googleLoading ? 'Changes made directly in Google Ads are still loading.' :
      data.googleError || data.google?.unavailable?.includes('search') ? 'Changes made directly in Google Ads could not be read right now.' :
        s.google ? plural(s.google, 'change') + (s.google === 1 ? ' was' : ' were') + ' applied automatically by Google in this period.' : '';
  const list = byId('activity-list');
  list.replaceChildren();
  if (coming.length) {
    append(list, 'li', 'Coming up', 'activity-day activity-coming');
    for (const a of coming) activityItem(list, a);
  }
  let lastDay = '';
  for (const a of past) {
    const day = a.at.slice(0, 10);
    if (day !== lastDay) {
      append(list, 'li', longDay(day), 'activity-day');
      lastDay = day;
    }
    activityItem(list, a);
  }
}

let view = 'ads';
const pageTexts = {
  ads: ['Demo Company · Advertising', 'Advertising overview', 'Results across your advertising platforms, then each campaign on its own.'],
  website: ['Demo Company · Google Analytics', 'Website analytics',
    'Visits, leads and phone-number taps on example.com, by channel and landing page.'],
  activity: ['Demo Company · Activity', 'What changed in the ad accounts',
    'Who changed what in Google Ads, and when: Hunter Agent or a person on your team.'],
};
const viewLinks = [...document.querySelectorAll('.gc-views a')];
function setView(next, { remember = true } = {}) {
  view = next === 'website' && settings?.website ? 'website' : next === 'activity' ? 'activity' : 'ads';
  if (opened && view === 'website') closeDetail();
  for (const link of viewLinks) {
    if (link.hash === '#' + view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('overview').hidden = view !== 'ads' || !!opened;
  showBoard();
  showActivityStrip();
  byId('list').hidden = view !== 'ads' || !!opened;
  byId('website').hidden = view !== 'website';
  byId('activity').hidden = view !== 'activity';
  showActivityStrip();
  byId('page-help').hidden = view !== 'ads';
  if (!opened) {
    const [eyebrow, title, lead] = pageTexts[view];
    byId('page-eyebrow').textContent = eyebrow;
    byId('page-title').textContent = title;
    byId('page-lead').textContent = lead;
  }
  byId('crumb').textContent = { ads: 'Advertising', website: 'Website analytics', activity: 'Activity' }[view];
  if (remember) history.replaceState(null, '', view === 'ads' ? location.pathname + location.search : '#' + view);
  loadWebsite();
  if (view === 'activity') loadActivity();
}
window.addEventListener('hashchange', () => setView(location.hash.slice(1), { remember: false }));

function themeChoice() {
  const value = /(?:^|;\s*)gc_theme=(dark|light|auto)(?:;|$)/.exec(document.cookie)?.[1];
  return value ?? 'dark';
}
function setTheme(choice) {
  if (choice === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  document.cookie = 'gc_theme=' + choice + '; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
  for (const button of byId('theme').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.themeSet === choice));
}
for (const button of byId('theme').querySelectorAll('button')) {
  button.setAttribute('aria-pressed', String(button.dataset.themeSet === themeChoice()));
  button.onclick = () => setTheme(button.dataset.themeSet);
}

function renderDetail(detail) {
  const body = byId('detail-body');
  body.replaceChildren();
  const { totals, currency } = detail;
  const conversions = !detail.conversionsUnavailable;
  metricTiles(append(body, 'div', undefined, 'tiles'), totals, null, currency, conversions);
  if (detail.settings?.channel) {
    byId('detail-meta').textContent = [...opened.meta, words(detail.settings.channel) + ' campaign',
      detail.settings.bidding && 'Bidding: ' + words(detail.settings.bidding)].filter(Boolean).join(' · ');
  }
  const metricColumns = [
    ['Impressions', row => whole(row.impressions), true], ['Clicks', row => whole(row.clicks), true],
    ['Spend', row => money(row.cost, currency), true],
    ...(conversions ? [['Conversions', row => decimal(row.conversions), true]] : []),
  ];
  const day = block('Spend by day', detail.daily.length ? undefined : 'No impressions or spend in this period.');
  if (detail.daily.length) {
    const dates = daysBetween(detail.from, detail.to);
    const byDay = new Map(detail.daily.map(item => [item.date, item.cost]));
    chart(append(day, 'div'), dates, [{ key: 'single', label: 'Spend', values: dates.map(date => byDay.get(date) ?? 0) }], currency);
  }
  const part = (key, title, empty, columns) => {
    if (!(key in detail)) return;
    const rows = detail[key];
    const section = block(title, rows === null ? 'Hunter could not load this part. The rest of the page is current.' :
      rows.length ? undefined : empty);
    if (rows?.length) table(section, columns, rows);
  };
  part('adGroups', 'Ad groups', 'This campaign has no ad groups yet.',
    [['Ad group', row => row.name], ['Status', row => words(row.status)], ...metricColumns]);
  part('keywords', 'Keywords', 'No keywords with activity in this period.',
    [['Keyword', row => row.keyword], ['Match', row => words(row.match)], ['Ad group', row => row.adGroup], ...metricColumns]);
  if (detail.partsUnavailable) block('Ad groups and keywords', 'Kept for the last 7 and 30 days. Choose one of those periods to see them.');
  if ('leads' in detail) {
    const leads = detail.leads;
    const section = block('Leads', leads === null ? 'Hunter could not load leads. The rest of the page is current.' :
      !leads.total ? 'No leads in this period.' :
        (leads.capped ? 'More than ' + leads.total : leads.total) + (leads.total === 1 ? ' lead' : ' leads') + ' for the Local Services account in this period, ' +
        leads.charged + ' charged. ' + Object.entries(leads.byType).map(([type, count]) => words(type) + ': ' + count).join(', ') + '.');
    if (leads?.recent.length) table(section, [['Received', row => row.created.slice(0, 16)], ['Type', row => words(row.type)],
      ['Status', row => words(row.status)], ['Charged', row => row.charged ? 'Yes' : 'No']], leads.recent);
  }
  if (detail.daily.length) {
    const fold = append(append(body, 'section', undefined, 'block'), 'details', undefined, 'daily');
    append(fold, 'summary', 'Daily figures · ' + detail.daily.length + (detail.daily.length === 1 ? ' day' : ' days') + ' with activity');
    table(fold, [['Date', row => longDay(row.date)], ...metricColumns], [...detail.daily].reverse());
  }
}

async function loadDetail() {
  const current = ++detailRequest;
  const notice = byId('detail-notice');
  byId('detail-body').replaceChildren();
  notice.textContent = 'Loading results…';
  try {
    const detail = await api('?' + new URLSearchParams({ provider, id: opened.id, ...periodQuery() }));
    if (current !== detailRequest) return;
    notice.textContent = detail.source !== 'warehouse' ? '' : !detail.collectedAt ? 'No data has been collected for this period yet.' :
      detail.partsCollectedAt || provider === 'openai' ? 'Collected from the advertising account ' + ago(detail.collectedAt) + '.' :
        'Totals and daily figures were collected ' + ago(detail.collectedAt) + '. Ad groups, keywords and leads are read live from the account.';
    renderDetail(detail);
  } catch (error) {
    if (current === detailRequest) notice.textContent = error.message;
  }
}

function openDetail(campaign) {
  const status = campaign.status.toLowerCase();
  opened = { id: campaign.id, meta: [campaign.id, ['active', 'enabled'].includes(status) ? 'Active' : words(campaign.status),
    campaign.budget === null ? undefined : budgetNames[provider] + ' ' + money(campaign.budget, campaign.currency)].filter(Boolean) };
  byId('detail-provider').textContent = labels[provider];
  byId('detail-title').textContent = campaign.name;
  byId('detail-meta').textContent = opened.meta.join(' · ');
  byId('list').hidden = true;
  byId('overview').hidden = true;
  showBoard();
  showActivityStrip();
  byId('page-title').textContent = 'Campaign results';
  byId('page-lead').textContent = 'Results for this campaign only, for the ' + periodName() + '.';
  byId('detail').hidden = false;
  byId('back').focus();
  loadDetail();
}

function closeDetail() {
  detailRequest++;
  opened = null;
  byId('detail').hidden = true;
  byId('list').hidden = view !== 'ads';
  byId('overview').hidden = view !== 'ads';
  showBoard();
  showActivityStrip();
  const [eyebrow, title, lead] = pageTexts[view];
  byId('page-eyebrow').textContent = eyebrow;
  byId('page-title').textContent = title;
  byId('page-lead').textContent = lead;
}

function setPeriod(next) {
  period = next;
  byId('period-label').textContent = period.days ? 'Last ' + period.days + ' days' :
    period.month ? monthName(period.from) + (period.from.slice(0, 7) === accountDay().slice(0, 7) ? ' (so far)' : '') :
      shortDay(period.from) + ' – ' + shortDay(period.to) + (period.from.slice(0, 4) !== accountDay().slice(0, 4) ? ', ' + period.from.slice(0, 4) : '');
  markPeriod();
  closePeriod();
  loadOverview();
  loadWebsite();
  if (opened) {
    byId('page-lead').textContent = 'Results for this campaign only, for the ' + periodName() + '.';
    loadDetail();
  } else if (listed.length) {
    byId('notice').textContent = listed.length + (listed.length === 1 ? ' campaign' : ' campaigns') + ' · results for the ' + periodName();
  }
}

function setProvider(value) {
  provider = value;
  for (const name of Object.keys(labels)) byId(name).setAttribute('aria-pressed', String(name === provider));
  byId('provider-title').textContent = labels[provider];
  byId('budget-heading').textContent = budgetNames[provider];
  byId('page-help').textContent = provider === 'local_services' ?
    'Select a campaign to see its results and leads. Local Services campaigns are created in Google\u2019s Local Services Ads; here you can change the budget and pause or activate them.' :
    readOnly.has(provider) ? 'Select a campaign to see its results. ' + labels[provider] + ' campaigns are managed through Hunter; ' +
      'results are collected from the advertising account automatically.' :
    'Select a campaign to see its results. New campaigns start paused. Review the details before applying a change.';
  closeDetail();
  load();
}

function clearPreview() {
  preview = null;
  byId('review').hidden = true;
  byId('apply').hidden = true;
  byId('operation-notice').textContent = '';
}

function openEditor(action, campaign) {
  target = { provider, action, campaign };
  const fields = {
    name: ['create', 'rename'].includes(action), budget: ['create', 'budget'].includes(action),
    locations: action === 'create', bidding: action === 'create',
  };
  form.reset();
  for (const [field, visible] of Object.entries(fields)) {
    byId(field + '-field').hidden = !visible;
    byId(field).required = visible;
  }
  byId('operation-provider').textContent = labels[provider];
  byId('operation-title').textContent = titles[action];
  byId('operation-context').textContent = campaign ? campaign.name + ' · ' + campaign.id :
    (provider === 'google' ? 'Creates a paused Search campaign. Ad groups and ads are managed separately.' :
      'Creates a paused campaign. Ad groups and ads are managed separately.');
  byId('budget-label').textContent = budgetNames[provider] + ' (USD)';
  if (fields.name) byId('name').value = campaign?.name ?? '';
  if (fields.budget) byId('budget').value = campaign?.budget ?? '';
  byId('bidding').replaceChildren();
  for (const [value, label] of Object.entries(bids[provider] ?? {})) append(byId('bidding'), 'option', label).value = value;
  clearPreview();
  editor.showModal();
}

function setBusy(value) {
  busy = value;
  for (const id of ['close', 'preview', 'apply', 'name', 'budget', 'locations', 'bidding']) byId(id).disabled = value;
}

function operationInput() {
  const { provider, action, campaign } = target;
  const input = { provider, action, mode: 'preview' };
  if (campaign) input.id = campaign.id;
  if (['create', 'rename'].includes(action)) input.name = byId('name').value.trim();
  if (['create', 'budget'].includes(action)) input.budget = byId('budget').valueAsNumber;
  if (action === 'create') {
    input.locations = byId('locations').value.split(',').map(value => value.trim());
    input.bidding = byId('bidding').value;
  }
  return input;
}

form.addEventListener('input', clearPreview);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  clearPreview();
  setBusy(true);
  try {
    const input = operationInput();
    const result = await api('', input);
    preview = { ...input, mode: 'apply', operationId: crypto.randomUUID() };
    const details = byId('review-details');
    details.replaceChildren();
    const entries = {
      Action: titles[input.action],
      Campaign: input.name || target.campaign?.name,
      'Campaign ID': input.id,
      Budget: input.budget === undefined ? undefined :
        money(input.budget, 'USD') + (input.provider === 'openai' ? ' lifetime' : ' per day'),
      Locations: input.locations?.join(', '),
      Bidding: bids[input.provider]?.[input.bidding],
    };
    for (const [key, value] of Object.entries(entries)) {
      if (value === undefined) continue;
      append(details, 'dt', key);
      append(details, 'dd', value);
    }
    const notes = ['Preview complete. No campaign changes were sent.'];
    if (input.action === 'activate') notes.push('Activation can start ad delivery and incur spend.');
    if (result.warnings.length) notes.push(...result.warnings);
    const canApply = settings.writes || (settings.googlePause && input.provider === 'google' && input.action === 'pause');
    if (!canApply) notes.push('Applying changes is disabled for this action.');
    byId('review-note').textContent = notes.join(' ');
    byId('review').hidden = false;
    byId('apply').textContent = ['pause', 'activate'].includes(input.action) ? titles[input.action] : 'Apply change';
    byId('apply').hidden = !canApply || result.warnings.length > 0;
  } catch (error) {
    byId('operation-notice').textContent = error.message;
  } finally {
    setBusy(false);
  }
});

byId('apply').onclick = async () => {
  if (!preview || busy) return;
  const notice = byId('operation-notice');
  const { operationId } = preview;
  setBusy(true);
  try {
    const existing = sessionStorage.getItem(pendingKey);
    if (existing) {
      notice.textContent = 'Reconcile the previous operation before applying another change. Reference: ' + existing;
      return;
    }
    sessionStorage.setItem(pendingKey, operationId);
    byId('apply').hidden = true;
    const result = await api('', preview);
    if (result.status === 'succeeded' || result.status === 'blocked') {
      sessionStorage.removeItem(pendingKey);
      const applied = result.status === 'succeeded';
      editor.close();
      loadOverview();
      await load();
      byId('notice').textContent = applied ? 'Campaign change applied.' : 'Hunter blocked the change before execution.';
    } else if (result.recordedByCore && result.status !== 'unknown') {
      sessionStorage.removeItem(pendingKey);
      editor.close();
      const message = {
        awaiting_approval: 'Campaign change is waiting for approval. See Activity.',
        scheduled: 'Campaign change is scheduled. See Activity.',
        failed: 'Campaign change failed. See Activity for details.',
      };
      byId('notice').textContent = message[result.status] ?? 'Campaign change submitted. See Activity for its status.';
    } else {
      notice.textContent = 'The result is ' + result.status + '. Reconcile before applying another change. Reference: ' + operationId;
    }
  } catch (error) {
    notice.textContent = error.message + ' Reference: ' + operationId;
  } finally {
    setBusy(false);
  }
};

editor.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
byId('close').onclick = () => editor.close();
byId('google').onclick = () => setProvider('google');
byId('local_services').onclick = () => setProvider('local_services');
byId('openai').onclick = () => setProvider('openai');
byId('microsoft').onclick = () => setProvider('microsoft');
byId('meta').onclick = () => setProvider('meta');
byId('back').onclick = closeDetail;
const panel = byId('period-panel'), periodButton = byId('period-button');
function monthRange(first) {
  const last = new Date(Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5, 7)), 0)).toISOString().slice(0, 10);
  return { from: first, to: last > accountDay() ? accountDay() : last, month: true };
}
const firstOfMonth = back => {
  const today = accountDay();
  return new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - back, 1)).toISOString().slice(0, 10);
};
const presets = { 7: () => ({ days: '7' }), 30: () => ({ days: '30' }),
  'this-month': () => monthRange(firstOfMonth(0)), 'last-month': () => monthRange(firstOfMonth(1)) };
function markPeriod() {
  for (const button of panel.querySelectorAll('[data-preset]')) {
    const choice = presets[button.dataset.preset]();
    button.setAttribute('aria-pressed', String(choice.days ? choice.days === period.days : choice.from === period.from && choice.to === period.to));
  }
  for (const button of byId('period-months').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(!!period.month && button.value === period.from));
  }
}
function fillMonths() {
  const grid = byId('period-months');
  grid.replaceChildren();
  const months = [];
  for (let back = 0; back < 13 && firstOfMonth(back) >= accountDay(365); back++) months.unshift(firstOfMonth(back));
  for (const first of months) {
    const button = append(grid, 'button');
    button.type = 'button';
    button.value = first;
    button.append(dayDate(first).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }));
    append(button, 'small', first.slice(0, 4));
    button.setAttribute('aria-label', monthName(first));
    button.onclick = () => setPeriod(monthRange(first));
  }
}
function openPeriod() {
  panel.hidden = false;
  periodButton.setAttribute('aria-expanded', 'true');
  byId('range-from').min = byId('range-to').min = accountDay(365);
  byId('range-from').max = byId('range-to').max = accountDay();
  byId('range-from').value = period.from ?? accountDay(29);
  byId('range-to').value = period.to ?? accountDay();
  byId('range-notice').textContent = '';
  markPeriod();
  (panel.querySelector('[aria-pressed="true"]') ?? panel.querySelector('button')).focus();
}
function closePeriod(restore = false) {
  if (panel.hidden) return;
  panel.hidden = true;
  periodButton.setAttribute('aria-expanded', 'false');
  if (restore) periodButton.focus();
}
periodButton.onclick = () => (panel.hidden ? openPeriod() : closePeriod());
for (const button of panel.querySelectorAll('[data-preset]')) button.onclick = () => setPeriod(presets[button.dataset.preset]());
document.addEventListener('click', event => { if (!event.target.closest('.period-picker')) closePeriod(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) closePeriod(true); });
byId('custom-range').onsubmit = event => {
  event.preventDefault();
  const from = byId('range-from').value, to = byId('range-to').value;
  if (!from || !to || from > to || to > accountDay() || from < accountDay(365)) {
    byId('range-notice').textContent = 'Choose dates within the last year, with the start before the end.';
    return;
  }
  setPeriod({ from, to });
};
byId('refresh').onclick = () => { loadOverview(); load(); };
byId('next').onclick = () => load(true);
byId('create').onclick = () => openEditor('create');
api().then(status => {
  settings = status;
  byId('mode').textContent = settings.writes ? 'Campaign editing on' : '';
  byId('mode').hidden = !settings.writes;
  if (settings.source === 'warehouse') {
    fillMonths();
  } else {
    for (const part of panel.querySelectorAll('[data-kept]')) part.hidden = true;
  }
  viewLinks.find(link => link.hash === '#website').hidden = !settings.website;
  setView(location.hash.slice(1) || 'ads', { remember: false });
  loadOverview();
  load();
  loadBoard();
  loadActivitySummary();
}).catch(error => {
  byId('mode').textContent = 'Access unavailable';
  byId('notice').textContent = error.message;
});
