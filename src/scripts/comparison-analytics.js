// Loaded before the inline Cal and checkout handlers. Never read form values.
(() => {
  const key = 'korets-comparison-v1';
  const callsKey = 'korets-intro-calls-v1';
  const topic = location.pathname.match(/^\/(?:uk\/|ru\/)?build-vs-buy\/(ai-(?:document-automation|appointment-booking|social-media-manager))\/$/)?.[1];
  const choices = ['oscar_profile', 'oscar_preview', 'oscar_join', 'workflow_call', 'workflow_consult'];
  const seen = new Set();
  const calls = new Set();
  let used = false;
  let revoked = false;
  const allowed = () => {
    try { return !revoked && localStorage.getItem('korets-consent') === 'yes'; }
    catch { return false; }
  };
  const clear = () => { try { sessionStorage.removeItem(key); } catch {} };
  function consentChanged(choice) {
    revoked = choice !== 'yes';
    if (!allowed()) {
      clear();
      try { sessionStorage.removeItem(callsKey); } catch {}
    }
  }
  window.addEventListener('korets:consent', e => consentChanged(e.detail));
  window.addEventListener('storage', e => {
    if (e.key === 'korets-consent' || e.key === null) consentChanged(e.newValue);
  });
  if (!allowed()) consentChanged('no');

  async function opaqueId(id) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
    return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  }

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
    try {
      if (typeof window.gtag !== 'function') return false;
      window.gtag('event', event, params);
      return true;
    } catch { return false; } // Analytics cannot block a booking.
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
    newsletter(page, source) {
      if (!allowed() || !['start', 'footer'].includes(page) || seen.has('newsletter')) return;
      const params = { method: 'newsletter', page };
      if (typeof source === 'string' && /^(?:instagram|threads|youtube|tiktok|facebook|x|linkedin)(?:-en)?$/.test(source)) {
        params.lead_source = source;
      } else if (page === 'start' && !source) params.lead_source = 'direct';
      if (send('sign_up', params)) seen.add('newsletter');
    },
    async call(data) {
      const uid = data?.uid;
      if (!allowed() || typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid) ||
          data.paymentRequired !== false || typeof data.status !== 'string' ||
          data.status.toUpperCase() !== 'ACCEPTED' || calls.has(uid)) return;
      // Claim synchronously so concurrent callbacks cannot both pass the check.
      calls.add(uid);
      let marker;
      try { marker = await opaqueId(uid); } catch { /* In-memory deduplication still works. */ }
      if (!allowed()) return;
      let previous = [];
      if (marker) {
        try {
          const stored = JSON.parse(sessionStorage.getItem(callsKey));
          if (Array.isArray(stored)) previous = stored.filter(id => typeof id === 'string' && /^[0-9a-f]{64}$/.test(id));
        } catch {}
        if (previous.includes(marker)) return;
      }
      const source = context('workflow_call');
      if (!send('generate_lead', { ...source, lead_type: 'intro_call' })) {
        calls.delete(uid);
        return;
      }
      // Session-only replay protection. Neither the booking UID nor its digest goes to GA4.
      if (marker) {
        try { sessionStorage.setItem(callsKey, JSON.stringify([...previous.slice(-15), marker])); } catch {}
      }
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
        const transaction_id = await opaqueId(id);
        const source = context('workflow_consult');
        send('purchase', { ...source, transaction_id, value: 200, currency: 'USD',
          items: [{ item_id: 'consultation', item_name: 'AI consultation', price: 200, quantity: 1 }] });
        if (source.comparison_topic) clear();
      } catch { seen.delete(id); }
    },
  };
})();
