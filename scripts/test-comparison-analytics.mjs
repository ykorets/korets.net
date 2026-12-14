import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const script = new vm.Script(readFileSync(new URL('../src/scripts/comparison-analytics.js', import.meta.url), 'utf8'));
function visitor(consent = 'yes') {
  const events = [];
  const store = new Map();
  const open = pathname => {
    const window = { gtag: (_, name, data) => events.push({name,...data}), addEventListener() {} };
    script.runInNewContext({
      window, location: { pathname }, localStorage: { getItem: () => consent },
      sessionStorage: { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k) },
      crypto: webcrypto, TextEncoder,
    });
    return window.comparisonAnalytics;
  };
  return { events, open, store };
}
test('one calculation, click and successful Oscar submission', () => {
  const {open, events} = visitor();
  const page = open('/uk/build-vs-buy/ai-social-media-manager/');
  page.calculate(); page.calculate(); page.click('oscar_join');
  const join = open('/uk/agents/oscar/join/');
  join.waitlist('oscar'); join.waitlist('oscar');
  assert.deepEqual(events.map(e => e.name), ['calculator_use','comparison_click','generate_lead']);
  assert.ok(events.every(e => e.comparison_topic === 'ai-social-media-manager' && e.calculator_used === 'yes'));
});
test('only accepted free calls count, with no customer data', () => {
  const {open,events} = visitor();
  open('/build-vs-buy/ai-document-automation/').click('workflow_call');
  const home = open('/');
  const data = { uid: 'opaque', title: 'private', status: 'ACCEPTED', paymentRequired: false };
  home.call({...data,status:'PENDING'}); home.call({...data,paymentRequired:true});
  home.call(data); home.call(data);
  assert.equal(events.length,2);
  assert.deepEqual(events[1], {name:'generate_lead', comparison_topic:'ai-document-automation', calculator_used:'no', lead_type:'intro_call'});
});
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
  other.open('/agents/hunter/').waitlist('hunter');
  assert.equal(other.events.at(-1).comparison_topic,undefined);
});
