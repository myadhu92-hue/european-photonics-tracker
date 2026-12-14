/* Stand-in for Claude's dashboard runtime, so the tracker page runs as a plain static site.
   It offers the same calls the page uses: dash.calc, dash.data, dash.draw, dash.onData,
   dash.params, dash.setParams, dash.resetParams and dash.setLink. */
window.dash = (() => {
  const SOURCES = {
    deals: 'data/photonics_europe_deals.json',
    milestones: 'data/photonics_policy_milestones.json',
    release: 'data/photonics_release.json',
  };
  const DEFAULTS = { year: 'all', capital: 'all', segment: 'all', country: 'all', category: 'all', stage: 'all',
    investor: 'all', q: '', ccy: 'EUR', yfrom: 'all', yto: 'all', ask: '' };
  const files = {};          // id -> {status, data}
  const calcs = {};          // id -> {inputs, fn}
  const draws = {};          // name -> function(el) or {mount, update, unmount}
  const mounted = new WeakMap();
  const onDatas = [];
  let params = { ...DEFAULTS };
  let memo = {};
  let started = false;

  function data(id) {
    if (SOURCES[id]) {
      const f = files[id] || { status: 'loading', data: [] };
      return { status: f.status, data: f.data, columns: f.data && f.data[0] ? Object.keys(f.data[0]) : [], message: f.message || null, refreshing: false, truncated: false, meta: null };
    }
    const c = calcs[id];
    if (!c) return { status: 'missing', data: null };
    if (memo[id]) return memo[id];
    const ins = c.inputs.map((i) => data(i));
    const bad = ins.find((x) => x.status !== 'ok');
    let out;
    if (bad) out = { status: bad.status === 'error' ? 'error' : 'loading', data: null };
    else {
      try { out = { status: 'ok', data: c.fn(...ins.map((x) => x.data)) }; } catch (e) { console.error(`calc ${id}`, e); out = { status: 'error', data: null, message: String(e) }; }
    }
    memo[id] = out;
    return out;
  }

  function drawOne(name) {
    const d = draws[name];
    if (!d) return;
    document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => {
      if (el.closest('[hidden]')) return;   // hidden parts draw when they are shown
      try {
        if (typeof d === 'function') d(el);
        else {
          if (!mounted.has(el)) mounted.set(el, d.mount ? d.mount(el) : undefined);
          if (d.update) d.update(el, mounted.get(el));
        }
      } catch (e) { console.error(`draw ${name}`, e); }
    });
  }
  function runAll() {
    memo = {};
    onDatas.forEach((f) => { try { f(); } catch (e) { console.error('onData', e); } });
    Object.keys(draws).forEach(drawOne);
  }
  let pending = null;
  function soon() { clearTimeout(pending); pending = setTimeout(runAll, 30); }

  // the footer's data date
  const fmtDay = (s) => { const d = new Date(`${s}T00:00:00Z`); return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  draws['asof-foot'] = (el) => { const r = data('release'); el.textContent = r.status === 'ok' && r.data[0] ? fmtDay(r.data[0].as_of) : '—'; };

  async function start() {
    if (started) return;
    started = true;
    runAll();
    await Promise.all(Object.entries(SOURCES).map(async ([id, url]) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${res.status}`);
        files[id] = { status: 'ok', data: await res.json() };
      } catch (e) {
        files[id] = { status: 'error', data: [], message: String(e) };
      }
    }));
    runAll();
    // redraw when a hidden part is shown, or the page width changes
    // (only when a part's hidden state really changes: setting hidden to the value it already has must not redraw, or the page
    // redraws without end; and not for what is shown or hidden inside a chart, such as its tooltip)
    new MutationObserver((ms) => { if (ms.some((m) => (m.oldValue !== null) !== m.target.hasAttribute('hidden') && !m.target.closest('.pi-chart'))) soon(); })
      .observe(document.getElementById('dash-root'), { subtree: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
    let w = window.innerWidth;
    window.addEventListener('resize', () => { if (window.innerWidth !== w) { w = window.innerWidth; soon(); } });
  }

  return {
    calc: (id, o) => { calcs[id] = o; },
    loader: () => {},
    data,
    draw: (name, fn) => { if (fn) draws[name] = fn; else drawOne(name); },
    onData: (f) => { onDatas.push(f); if (started) f(); },
    params: () => ({ ...params }),
    setParams: (o) => { params = { ...params, ...o }; runAll(); },
    resetParams: () => { params = { ...DEFAULTS }; runAll(); },
    setLink: (name) => { try { history.replaceState(null, '', `#${encodeURIComponent(name)}`); } catch (e) { /* ignore */ } },
    refresh: () => {},
    colors: ['var(--pi-c0)', 'var(--pi-c1)', 'var(--pi-c2)'],
    _start: start,
  };
})();
