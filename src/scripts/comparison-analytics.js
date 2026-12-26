// Loaded before the inline Cal and checkout handlers. Never read form values.
(() => {
  const key = 'korets-comparison-v1';
  const topic = location.pathname.match(/^\/(?:uk\/|ru\/)?build-vs-buy\/(ai-(?:document-automation|appointment-booking|social-media-manager))\/$/)?.[1];
  const choices = ['oscar_profile', 'oscar_preview', 'oscar_join', 'workflow_call', 'workflow_consult'];
  const seen = new Set();
  let used = false;
  const allowed = () => {
    try { return localStorage.getItem('korets-consent') === 'yes'; }
    catch { return false; }
  };
  const clear = () => { try { sessionStorage.removeItem(key); } catch {} };
  window.addEventListener('korets:consent', e => { if (e.detail !== 'yes') clear(); });
  if (!allowed()) clear();

  function context(destination) {
    if (!allowed()) return {};
    try {
      const item = JSON.parse(sessionStorage.getItem(key));
      if (!item || !(item.expires > Date.now())) return {};
      const social = item.topic === 'ai-social-media-manager';
      const service = ['ai-appointment-booking', 'ai-document-automation'].includes(item.topic);
      if (!social && !service) return {};
      if (destination === 'oscar') {
        if (!social || !['oscar_preview', 'oscar_join', 'oscar_profile'].includes(item.destination)) return {};
      } else if (item.destination !== destination) return {};
      return { comparison_topic: item.topic, calculator_used: item.used === true ? 'yes' : 'no' };
    } catch { return {}; }
  }

  function send(event, params) {
    try { window.gtag?.('event', event, params); } catch { /* Analytics cannot block a booking. */ }
  }

  window.comparisonAnalytics = {
    calculate() {
      if (!topic || used) return;
      used = true;
      send('calculator_use', { comparison_topic: topic, calculator_used: 'yes' });
    },
    click(destination) {
      if (!topic || !choices.includes(destination)) return;
      if (allowed()) {
        try {
          sessionStorage.setItem(key, JSON.stringify({ topic, used, destination, expires: Date.now() + 1800000 }));
        } catch {}
      }
      send('comparison_click', { comparison_topic: topic, calculator_used: used ? 'yes' : 'no', destination });
    },
    solo(page) {
      if (seen.has(page)) return;
      seen.add(page);
      const source = page === 'oscar-app' ? context('oscar') : {};
      // A click through to gcsolo.com or oscar.gcsolo.com; the sign-up itself is counted there.
      send('select_content', { ...source, content_type: page === 'oscar-app' ? 'oscar_waitlist' : 'growth_control_solo', content_id: page });
      if (source.comparison_topic) clear();
    },
    call(data) {
      if (!data?.uid || data.paymentRequired || String(data.status).toUpperCase() !== 'ACCEPTED' || seen.has(data.uid)) return;
      seen.add(data.uid);
      const source = context('workflow_call');
      send('generate_lead', { ...source, lead_type: 'intro_call' });
      if (source.comparison_topic) clear();
    },
    checkout() {
      send('begin_checkout', { ...context('workflow_consult'), value: 200, currency: 'USD' });
    },
    async purchase(id, status) {
      if (status?.paid !== true || !/^cs_live_[a-zA-Z0-9]{10,200}$/.test(id) || seen.has(id)) return;
      seen.add(id);
      // A stable, opaque transaction ID lets GA4 deduplicate refreshes without receiving the checkout URL.
      try {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
        const transaction_id = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
        const source = context('workflow_consult');
        send('purchase', { ...source, transaction_id, value: 200, currency: 'USD',
          items: [{ item_id: 'consultation', item_name: 'AI consultation', price: 200, quantity: 1 }] });
        if (source.comparison_topic) clear();
      } catch { seen.delete(id); }
    },
  };
})();
