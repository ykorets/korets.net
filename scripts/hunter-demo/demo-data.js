// Synthetic data for the public Hunter dashboard demo. Nothing here comes from a real ad account.
// It answers the dashboard's own requests (/dashboard/api…) in the browser, so the interface runs unchanged.
(function () {
  'use strict';
  var API = '/dashboard/api';
  var LA = 'America/Los_Angeles';
  var today = new Intl.DateTimeFormat('en-CA', { timeZone: LA }).format(new Date());
  var DAY = 86400000;
  function shift(day, n) { return new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10); }
  function span(from, to) { var out = []; for (var d = from; d <= to && out.length < 370; d = shift(d, 1)) out.push(d); return out; }
  function hash(text) { var h = 2166136261; for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rand(text) { var t = hash(text) + 0x6D2B79F5; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  var round2 = function (n) { return Math.round(n * 100) / 100; };

  // Per platform: average spend a day, cost per click, click rate, share of clicks that convert.
  var PLATFORM = {
    google: { spend: 96, cpc: 4.35, ctr: 0.034, conv: 0.062 },
    local_services: { spend: 31, cpc: 2.75, ctr: 0.088, conv: 0.11 },
    meta: { spend: 38, cpc: 1.18, ctr: 0.013, conv: 0, noConversions: true },
    microsoft: { spend: 17, cpc: 2.9, ctr: 0.027, conv: 0.048 },
    openai: { spend: 9, cpc: 1.95, ctr: 0.021, conv: 0, noConversions: true },
  };
  var CAMPAIGNS = {
    google: [
      { id: '21840017731', name: 'Search | Emergency Repair | Los Angeles', status: 'ENABLED', budget: 45, share: 0.42 },
      { id: '21840017902', name: 'Search | Water Heater Install | LA County', status: 'ENABLED', budget: 30, share: 0.27 },
      { id: '21840018114', name: 'Search | Drain Cleaning | Long Beach', status: 'ENABLED', budget: 20, share: 0.19 },
      { id: '21840018377', name: 'Search | Brand', status: 'ENABLED', budget: 8, share: 0.12 },
      { id: '21840018540', name: 'Search | Remodel Plumbing | Test', status: 'PAUSED', budget: 25, share: 0 },
      { id: '21840018766', name: 'Performance Max | All Services', status: 'PAUSED', budget: 40, share: 0 },
    ],
    local_services: [
      { id: '7700412', name: 'Local Services | Plumber', status: 'ENABLED', budget: 35, share: 1 },
    ],
    meta: [
      { id: '120218800431', name: 'Leads | Homeowners 35+ | 15 mi', status: 'ACTIVE', budget: 25, share: 0.66 },
      { id: '120218800778', name: 'Retargeting | Site visitors 30d', status: 'ACTIVE', budget: 12, share: 0.34 },
      { id: '120218801120', name: 'Leads | Water Heater Offer', status: 'PAUSED', budget: 20, share: 0 },
    ],
    microsoft: [
      { id: '5310022871', name: 'Search | Emergency Repair | Los Angeles', status: 'Active', budget: 15, share: 0.7 },
      { id: '5310022990', name: 'Search | Water Heater Install', status: 'Active', budget: 8, share: 0.3 },
    ],
    openai: [
      { id: 'cmp_demo_4f1c', name: 'ChatGPT | Emergency plumber answers', status: 'active', budget: 300, share: 1 },
    ],
  };
  function campaign(name, id) { return CAMPAIGNS[name].find(function (c) { return c.id === id; }); }

  // One platform on one day. Weekends are quieter; every figure follows from spend, so totals always add up.
  function dayOf(name, key, date, share) {
    var p = PLATFORM[name];
    name = name + key;
    var weekday = new Date(date + 'T12:00:00Z').getUTCDay();
    var week = weekday === 0 ? 0.55 : weekday === 6 ? 0.7 : 1;
    var cost = round2(p.spend * week * (0.7 + rand(name + date) * 0.6) * share);
    var clicks = Math.round(cost / (p.cpc * (0.85 + rand(name + date + 'c') * 0.3)));
    var impressions = Math.round(clicks / (p.ctr * (0.85 + rand(name + date + 'i') * 0.3)));
    var expected = clicks * p.conv * (0.4 + rand(name + date + 'v') * 1.2);
    var conversions = p.noConversions ? 0 : Math.floor(expected + rand(name + date + 'r'));
    return { date: date, impressions: impressions, clicks: clicks, cost: cost, conversions: conversions };
  }
  function sum(rows) {
    return rows.reduce(function (t, r) {
      return { impressions: t.impressions + r.impressions, clicks: t.clicks + r.clicks, cost: round2(t.cost + r.cost), conversions: t.conversions + r.conversions };
    }, { impressions: 0, clicks: 0, cost: 0, conversions: 0 });
  }
  function period(q) {
    var to = q.get('to') || today;
    var from = q.get('from') || shift(to, 1 - Number(q.get('days') || 30));
    var length = span(from, to).length;
    return { from: from, to: to, previousFrom: shift(from, -length), previousTo: shift(from, -1) };
  }
  function campaignDays(name, c, from, to) { return span(from, to).map(function (d) { return dayOf(name, c.id, d, c.share); }); }
  function leadsOf(from, to) {
    var days = span(from, to).length;
    var total = Math.round(days * 0.62), charged = Math.round(total * 0.78);
    var recent = [];
    for (var i = 0; i < Math.min(total, 6); i++) {
      recent.push({ created: shift(to, -i * 2) + ' ' + (9 + (i * 3) % 8) + ':1' + i + ':00', type: i % 3 ? 'PHONE_CALL' : 'MESSAGE',
        status: i === 2 ? 'DISPUTED' : 'ACTIVE', charged: i !== 2 });
    }
    return { total: total, charged: charged, capped: false, byType: { PHONE_CALL: Math.round(total * 0.7), MESSAGE: total - Math.round(total * 0.7) }, recent: recent };
  }
  function summary(name, q) {
    var p = period(q);
    var campaigns = {}, daily = {}, before = [];
    CAMPAIGNS[name].forEach(function (c) {
      if (!c.share) return;
      var rows = campaignDays(name, c, p.from, p.to);
      campaigns[c.id] = sum(rows);
      rows.forEach(function (r) { daily[r.date] = daily[r.date] ? sum([daily[r.date], r]) : r; });
      before = before.concat(campaignDays(name, c, p.previousFrom, p.previousTo));
    });
    var rows = Object.keys(daily).sort().map(function (d) { return Object.assign({ date: d }, daily[d]); });
    var out = Object.assign({ currency: 'USD', totals: sum(rows), previous: sum(before), daily: rows, campaigns: campaigns,
      conversionsUnavailable: !!PLATFORM[name].noConversions, collectedAt: new Date(Date.now() - 25 * 60000).toISOString(), stale: false }, p);
    if (name === 'local_services') out.leads = leadsOf(p.from, p.to);
    return out;
  }
  function detail(name, id, q) {
    var c = campaign(name, id);
    if (!c) return null;
    var p = period(q);
    var rows = c.share ? campaignDays(name, c, p.from, p.to).filter(function (r) { return r.impressions; }) : [];
    var totals = sum(rows);
    var out = { currency: 'USD', from: p.from, to: p.to, totals: totals, daily: rows, conversionsUnavailable: !!PLATFORM[name].noConversions };
    function split(names, key) {
      var weights = names.map(function (n, i) { return 1 / (i + 1.4); });
      var all = weights.reduce(function (a, b) { return a + b; }, 0);
      return names.map(function (n, i) {
        var part = weights[i] / all;
        var row = { impressions: Math.round(totals.impressions * part), clicks: Math.round(totals.clicks * part), cost: round2(totals.cost * part), conversions: Math.round(totals.conversions * part) };
        row[key] = n;
        return row;
      });
    }
    if (name === 'google' || name === 'microsoft') {
      out.settings = { channel: /Performance Max/.test(c.name) ? 'PERFORMANCE_MAX' : 'SEARCH', bidding: 'MAXIMIZE_CONVERSIONS' };
      out.adGroups = split(['Emergency plumber', 'Burst pipe', 'Leak repair'], 'name').map(function (r) { r.status = 'ENABLED'; return r; });
      out.keywords = split(['emergency plumber near me', '24 hour plumber', 'burst pipe repair', 'plumber los angeles', 'leak repair cost'], 'keyword')
        .map(function (r, i) { r.match = i % 2 ? 'PHRASE' : 'EXACT'; r.adGroup = ['Emergency plumber', 'Emergency plumber', 'Burst pipe', 'Emergency plumber', 'Leak repair'][i]; return r; });
    }
    if (name === 'local_services') out.leads = leadsOf(p.from, p.to);
    return out;
  }

  var started = shift(today, -9);
  var board = {
    available: true,
    decisions: [{
      id: 'dec-demo-1', experiment_id: 'exp-demo-2', status: 'pending',
      question: 'Move $15 a day from Drain Cleaning to Emergency Repair?',
      recommended_option: 'shift', recommended_label: 'Move $15 a day to Emergency Repair',
      reasoning: 'Over the last 14 days Emergency Repair brought a lead for about a third of what Drain Cleaning paid, and it ran out of budget before 3 PM on nine of those days. Drain Cleaning spent its full budget and brought far fewer leads.',
      options: [
        { id: 'shift', label: 'Move $15 a day to Emergency Repair', plan: { summary: 'Emergency Repair $45 → $60 a day, Drain Cleaning $20 → $5 a day.',
          steps: ['Raise the daily budget of Search | Emergency Repair | Los Angeles from $45 to $60', 'Lower the daily budget of Search | Drain Cleaning | Long Beach from $20 to $5'] } },
        { id: 'keep', label: 'Keep both budgets as they are', plan: { summary: 'Budgets stay as they are.', steps: [] } },
        { id: 'pause', label: 'Pause Drain Cleaning and review in two weeks' },
      ],
    }],
    experiments: [
      { id: 'exp-demo-1', title: 'Water heater installs: price in the headline', channel: 'google', status: 'running', health: 'on_track',
        hypothesis: 'Showing the starting price in the headline will lower the cost per lead for water heater installs, because people who click already accept the price.',
        started_on: started, ends_on: shift(started, 20), budget_usd: 630, lean: 'positive',
        lean_reason: 'Cost per click is under the goal and the first leads arrived in week one.',
        next_step: 'Keep running to the decision date, then compare cost per lead with the previous three weeks.',
        targets: [{ metric: 'cost_per_click', direction: 'below', goal: 5 }, { metric: 'leads', label: 'Real leads', direction: 'above', goal: 6 }],
        readings: [{ metric: 'leads', value: 4, as_of: shift(today, -1) }],
        campaign_refs: [{ channel: 'google', id: '21840017902' }], updated_at: new Date().toISOString() },
      { id: 'exp-demo-2', title: 'Emergency Repair is limited by budget', channel: 'google', status: 'needs_decision', health: 'at_risk',
        hypothesis: 'Emergency Repair loses afternoon and evening searches because its budget runs out. More budget there should bring more leads at the same cost.',
        started_on: shift(today, -14), end_condition: 'your team decides on the budget', lean: 'positive',
        lean_reason: 'Budget ran out before 3 PM on nine of fourteen days.', next_step: 'Waiting for your decision above.',
        targets: [{ metric: 'cost_per_click', direction: 'below', goal: 5.5 }],
        campaign_refs: [{ channel: 'google', id: '21840017731' }], updated_at: new Date().toISOString() },
      { id: 'exp-demo-3', title: 'Meta: before-and-after photos for water heaters', channel: 'meta', status: 'planned',
        hypothesis: 'Before-and-after install photos will bring cheaper leads than the current offer image.',
        end_condition: '14 days after launch', next_step: 'Starts when the photos are approved.', updated_at: new Date().toISOString() },
    ],
    report: { week_ending: shift(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 1) % 7)),
      text: 'Weekly report from Hunter Agent (demo data)\n\nSpend was close to plan. Emergency Repair stayed the cheapest source of leads and ran out of budget most afternoons.\n\nDone this week\n- Added 14 negative keywords to Emergency Repair (job seekers, DIY, wholesale).\n- Started the water heater price test.\n- Paused two Microsoft keywords with spend and no leads in 30 days.\n\nNeeds you\n- One decision: move $15 a day from Drain Cleaning to Emergency Repair.\n\nNext week\n- Read the first two weeks of the price test.\n- Prepare the Meta photo test.' },
  };
  function at(daysAgo, hour, minute) { return new Date(Date.parse(shift(today, -daysAgo) + 'T' + String(hour + 8).padStart(2, '0') + ':' + String(minute).padStart(2, '0') + ':00Z')).toISOString(); }
  var core = [
    { id: 'act-1', at: at(-1, 9, 0), stage: 'scheduled', platform: 'Google Ads', operation: 'keyword_manage', text: 'Pause 2 keywords with spend and no leads',
      reason: 'Both keywords spent over $40 in 30 days and brought no leads. Hunter pauses them tomorrow morning unless someone cancels.',
      journal: { what: 'Pause 2 keywords with spend and no leads', where: 'Search | Brand', items: ['plumbing supply (phrase)', 'plumber jobs (phrase)'] } },
    { id: 'act-2', at: at(1, 8, 12), stage: 'done', platform: 'Google Ads', operation: 'negative_manage', text: 'Added 14 negative keywords',
      reason: 'Search terms from job seekers and DIY searches were spending without leads.',
      journal: { what: 'Added 14 negative keywords', where: 'Search | Emergency Repair | Los Angeles', items: ['jobs', 'salary', 'diy', 'how to', 'wholesale'] } },
    { id: 'act-3', at: at(3, 10, 41), stage: 'done', platform: 'Google Ads', operation: 'ad_manage', text: 'Started the water heater price test',
      reason: 'Approved experiment: price in the headline.', journal: { what: 'Started the water heater price test', where: 'Search | Water Heater Install | LA County', items: [] } },
    { id: 'act-4', at: at(5, 8, 5), stage: 'done', platform: 'Microsoft Ads', operation: 'keyword_manage', text: 'Paused 2 keywords with spend and no leads',
      reason: 'No leads in 30 days.', journal: { what: 'Paused 2 keywords with spend and no leads', where: 'Search | Water Heater Install', items: ['tankless water heater price (phrase)', 'water heater brands (phrase)'] } },
    { id: 'act-5', at: at(12, 9, 30), stage: 'done', platform: 'Meta Ads', operation: 'budget_change', text: 'Lowered the retargeting budget from $18 to $12 a day',
      reason: 'Frequency passed 6 and click rate fell by half.', journal: { what: 'Lowered the retargeting budget from $18 to $12 a day', where: 'Retargeting | Site visitors 30d', items: [] } },
    { id: 'act-6', at: at(19, 11, 2), stage: 'done', platform: 'Google Ads', operation: 'campaign_update', text: 'Turned off auto-applied recommendations',
      reason: 'Google had switched on broad match expansion on its own.', journal: { what: 'Turned off auto-applied recommendations', where: 'Account', items: [] } },
  ];
  function clock(daysAgo, time) { return shift(today, -daysAgo) + ' ' + time; }
  var people = [
    { at: clock(2, '14:22:10'), actor: 'person', who: 'Dana Reyes', via: 'Google Ads', text: 'Changed the ad schedule', campaign: 'Search | Brand' },
    { at: clock(9, '16:03:44'), actor: 'person', who: 'Dana Reyes', via: 'Google Ads', text: 'Edited a headline', campaign: 'Search | Water Heater Install | LA County' },
  ];

  function answer(body, status) {
    return Promise.resolve(new Response(JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } }));
  }
  function get(q) {
    if (q.has('board')) return answer(board);
    if (q.has('activity')) {
      var since = Date.now() - Number(q.get('days') || 30) * DAY;
      if (q.get('source') === 'google') return answer({ actions: people.filter(function (a) { return Date.parse(a.at.replace(' ', 'T') + 'Z') > since; }), unavailable: [] });
      return answer({ actions: core.filter(function (a) { return Date.parse(a.at) > since; }) });
    }
    var name = q.get('provider');
    if (!name) return answer({ google: true, local_services: true, openai: true, microsoft: true, meta: true, writes: false, website: false, source: 'direct' });
    if (!CAMPAIGNS[name]) return answer({ error: 'connection_unavailable' }, 404);
    if (q.has('id')) { var d = detail(name, q.get('id'), q); return d ? answer(d) : answer({ error: 'campaign_detail_unavailable' }, 404); }
    if (q.has('days') || q.has('from')) return answer(summary(name, q));
    return answer({ cursor: null, items: CAMPAIGNS[name].map(function (c) { return { id: c.id, name: c.name, status: c.status, budget: c.budget, currency: 'USD', shared: false }; }) });
  }
  function post(input) {
    if (input.action === 'collect' || input.action === 'decide-change') return answer({ ok: true });
    if (input.action === 'decide' || input.action === 'run-plan') {
      var d = board.decisions.find(function (x) { return x.id === input.id; });
      if (!d) return answer({ error: 'invalid_decision' }, 400);
      if (d.status !== 'pending' && input.action === 'decide') return answer({ error: 'decision_closed' }, 409);
      var option = d.options.find(function (o) { return o.id === (input.option || (d.team && d.team.option)); });
      if (!option) return answer({ error: 'invalid_decision' }, 400);
      d.status = 'decided';
      d.team = { option: option.id, label: option.label, decided_by: 'You (demo)', decided_at: new Date().toISOString() };
      var steps = option.plan ? option.plan.steps : [];
      steps.forEach(function (step, i) {
        core.unshift({ id: 'act-d' + i, decision: d.id, at: new Date().toISOString(), stage: 'done', platform: 'Google Ads', operation: 'budget_change', text: step,
          reason: d.reasoning, journal: { what: option.plan.summary, where: 'Search campaigns', items: [] } });
      });
      return answer({ decision: d, run: option.plan ? { state: steps.length ? 'approved' : 'no_change', steps: steps.map(function (s) { return { summary: s, outcome: 'done' }; }) } : null });
    }
    // Creating, renaming, pausing and budget edits stay off in the demo.
    return answer({ error: 'campaign_writes_disabled' }, 403);
  }
  var real = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input.url;
    if (url.indexOf(API) !== 0) return real(input, init);
    try {
      if (init && init.method === 'POST') return post(JSON.parse(init.body));
      return get(new URLSearchParams(url.slice(API.length).replace(/^\?/, '')));
    } catch (error) {
      return answer({ error: 'summary_unavailable' }, 500);
    }
  };
})();
