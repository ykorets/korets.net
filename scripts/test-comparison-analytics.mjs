import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const script = new vm.Script(readFileSync(new URL('../src/scripts/comparison-analytics.js', import.meta.url), 'utf8'));
function visitor(consent = 'yes') {
  const events = [];
  const store = new Map();
  const listeners = {};
  const open = (pathname, overrides = {}) => {
    const window = { gtag: (_, name, data) => events.push({name,...data}), addEventListener(name, fn) { listeners[name] = fn; } };
    script.runInNewContext({
      window, location: { pathname }, localStorage: { getItem: () => consent },
      sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) },
      crypto: webcrypto, TextEncoder, ...overrides,
    });
    return window.comparisonAnalytics;
  };
  return { events, open, store, listeners, choose(value) { consent = value; listeners['korets:consent']({ detail: value }); } };
}
test('one calculation, click and one waitlist click from Oscar', () => {
  const {open, events} = visitor();
  const page = open('/uk/build-vs-buy/ai-social-media-manager/');
  page.calculate(); page.calculate(); page.click('oscar_join');
  const oscar = open('/uk/agents/oscar/');
  oscar.solo('oscar-app'); oscar.solo('oscar-app');
  assert.deepEqual(events.map(e => e.name), ['calculator_use','comparison_click','select_content']);
  assert.ok(events.every(e => e.comparison_topic === 'ai-social-media-manager' && e.calculator_used === 'yes'));
});
const booking = { uid: 'fake-opaque-uid', title: 'private', status: 'ACCEPTED', paymentRequired: false };
test('only accepted free calls count, including concurrent callbacks and same-tab reloads', async () => {
  const {open,events,store} = visitor();
  open('/build-vs-buy/ai-document-automation/').click('workflow_call');
  const home = open('/');
  for (const invalid of [{status:'PENDING'},{status:'CANCELLED'},{status:undefined},{paymentRequired:true},
    {paymentRequired:undefined},{uid:''},{uid:' '},{uid:42},{uid:'foo@example.com'}]) {
    await home.call({...booking,...invalid});
  }
  assert.equal(events.length,1);
  await Promise.all([home.call(booking), home.call(booking)]);
  await open('/').call(booking);
  assert.equal(events.length,2);
  assert.deepEqual(events[1], {name:'generate_lead', comparison_topic:'ai-document-automation', calculator_used:'no', lead_type:'intro_call'});
  assert.doesNotMatch(JSON.stringify([...store]),/fake-opaque-uid|private/);
  await open('/').call({...booking,uid:'other-booking',status:'accepted'});
  assert.deepEqual(events[2], {name:'generate_lead', lead_type:'intro_call'});
});
test('booking and subscription conversion events require consent, including while hashing', async () => {
  const {open,events,store,choose,listeners} = visitor('no');
  const home = open('/');
  await home.call(booking);
  home.newsletter('footer');
  assert.equal(events.length,0);
  assert.equal(store.size,0);
  choose('yes');
  const pending = home.call({...booking,uid:'revoked-before-send'});
  choose('no');
  await pending;
  assert.equal(events.length,0);
  assert.equal(store.size,0);
  choose('yes');
  await home.call({...booking,uid:'confirmed'});
  assert.equal(events.length,1);
  assert.equal(store.size,1);
  listeners.storage({key:'korets-consent',newValue:'no'});
  assert.equal(store.size,0);
  await home.call({...booking,uid:'no-consent'});
  assert.equal(events.length,1);
});
test('unavailable session storage or digest falls back to page deduplication, unreadable consent fails closed', async () => {
  for (const overrides of [{sessionStorage:undefined},{crypto:undefined}]) {
    const {open,events} = visitor();
    const home = open('/', overrides);
    await home.call(booking);
    await home.call(booking);
    assert.deepEqual(events,[{name:'generate_lead',lead_type:'intro_call'}]);
  }
  const {open,events} = visitor();
  await open('/', {localStorage:undefined}).call(booking);
  assert.equal(events.length,0);
});
test('subscriptions stay separate from leads, with a fixed source list and no form contents', () => {
  const {open,events} = visitor();
  const start = open('/uk/start/');
  start.newsletter('start','instagram-en');
  start.newsletter('start','instagram-en');
  open('/ru/').newsletter('footer');
  open('/start/').newsletter('start','private@example.com');
  assert.deepEqual(events.map(e => e.name),['sign_up','sign_up','sign_up']);
  assert.equal(events[0].lead_source,'instagram-en');
  assert.equal(events[1].page,'footer');
  assert.doesNotMatch(JSON.stringify(events),/private|example/);
});
for (const file of ['components/SiteFooter.astro', 'pages/start/index.astro']) {
  test(file + ' reports only after a successful subscription response', async () => {
    const markup = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
    const handler = markup.match(/<script [^>]+>([\s\S]*?)<\/script>/)[1];
    const {open,events} = visitor();
    const email = { value:'demo@example.com' }, button = {};
    let submit, ok = false, requests = 0;
    const form = {
      email, dataset:{endpoint:'/mock'}, parentElement:{querySelector:()=>({})},
      addEventListener(type,fn) { if (type === 'submit') submit = fn; },
      querySelector:selector=>selector === 'button' ? button : email, querySelectorAll:()=>[],
    };
    vm.runInNewContext(handler, {
      window:{comparisonAnalytics:open('/')}, endpoint:'/mock',
      document:{querySelector:()=>form, querySelectorAll:selector=>selector === 'form[data-newsletter]' ? [form] : []},
      fetch:async () => { requests++; return {ok}; },
    });
    const sendTwice = async () => {
      submit({preventDefault() {}}); submit({preventDefault() {}});
      await new Promise(resolve=>setImmediate(resolve));
    };
    await sendTwice();
    assert.equal(requests,1);
    assert.equal(events.length,0);
    ok = true;
    await sendTwice();
    assert.equal(requests,2);
    assert.deepEqual(events.map(e=>e.name),['sign_up']);
    assert.doesNotMatch(JSON.stringify(events),/demo|example/);
  });
}
test('paid server status only, stable transaction ID and no checkout credentials', async () => {
  const {open,events} = visitor();
  open('/ru/build-vs-buy/ai-appointment-booking/').click('workflow_consult');
  const pay = open('/ru/consultation/');
  pay.checkout();
  const id = 'cs_live_1234567890abcdef';
  await pay.purchase(id,{paid:false});
  await pay.purchase(id.replace('live','test'),{paid:true});
  assert.equal(events.length,2);
  await pay.purchase(id,{paid:true}); await pay.purchase(id,{paid:true});
  assert.deepEqual(events.map(e=>e.name),['comparison_click','begin_checkout','purchase']);
  assert.equal(events[2].comparison_topic,'ai-appointment-booking');
  assert.doesNotMatch(JSON.stringify(events),/cs_live/);
  await open('/ru/consultation/').purchase(id,{paid:true});
  assert.equal(events[2].transaction_id,events.at(-1).transaction_id);
});
test('no cross-page storage without consent, no attribution to unrelated forms', () => {
  const {open,store} = visitor('no');
  open('/build-vs-buy/ai-appointment-booking/').click('workflow_call');
  assert.equal(store.size,0);
  const other = visitor();
  other.open('/build-vs-buy/ai-social-media-manager/').click('oscar_preview');
  other.open('/agents/hunter/').solo('hunter');
  assert.equal(other.events.at(-1).comparison_topic,undefined);
});
