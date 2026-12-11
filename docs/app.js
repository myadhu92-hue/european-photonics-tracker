/* European Photonics Investment Tracker: calculations, filters, figures and tables. */

// ---------- calculations (readers can open these in Sources) ----------
// Every calculation re-reads the page filters, so each one is self-contained.
dash.calc('ccy', {
  inputs: ['release'],
  title: 'Display currency',
  description: 'The currency the page shows amounts in, chosen with the switch at the top (euros unless a reader picks pounds or dollars), and the column of the data that holds each row\'s amount in it. Every row carries its amount in euros, pounds and dollars, converted at the European Central Bank\'s reference rate on the day it was announced.',
  fn: (release) => {
    const p = dash.params();
    const rel = (Array.isArray(release) && release[0]) || {};
    const code = p.ccy === 'GBP' || p.ccy === 'USD' ? p.ccy : 'EUR';
    return [{ code, symbol: { EUR: '€', GBP: '£', USD: '$' }[code], name: { EUR: 'euros', GBP: 'pounds', USD: 'dollars' }[code],
      field: { EUR: 'amount_eur_m', GBP: 'amount_gbp_m', USD: 'amount_usd_m' }[code],
      rates_to: typeof rel.fx_rates_to === 'string' ? rel.fx_rates_to : null }];
  },
});

dash.calc('priced', {
  inputs: ['deals', 'ccy'],
  title: 'Rows in the chosen currency',
  description: 'Every row with its amount in the chosen currency (amount_m, millions): the amount as announced where it was announced in that currency, otherwise converted at the European Central Bank\'s reference rate on the day the deal was announced (fx_date is the rate\'s date).',
  fn: (deals, ccy) => {
    const c = (Array.isArray(ccy) && ccy[0]) || { code: 'EUR', field: 'amount_eur_m' };
    const conv = (r) => (typeof r[c.field] === 'number' ? r[c.field] : null);
    return deals.map((r) => ({ ...r, amount_m: conv(r) }));
  },
});

dash.calc('scope', {
  inputs: ['priced'],
  title: 'Rows in view',
  description: 'Every row (funding, fund closes and acquisitions) that matches the integrated photonics switch, the year (or range of years), segment, country, category and investor filters and the search box. The capital and stage filters apply to funding rows only. With the switch on integrated photonics, only rows for companies and programmes tagged as integrated photonics (photonic integrated circuits and their supply chain; see About this data) are kept.',
  fn: (deals) => {
    const p = dash.params();
    const on = (v) => v != null && v !== '' && v !== 'all';
    const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
    const q = typeof p.q === 'string' ? p.q.trim().toLowerCase() : '';
    const hit = (r) => !q || [r.entity, r.company, r.investors, r.summary, r.segment, r.country, r.city]
      .some((v) => typeof v === 'string' && v.toLowerCase().includes(q));
    return deals.filter((r) => (p.tech !== 'integrated' || r.integrated === true)
      && (!on(p.year) || String(r.year) === String(p.year))
      && (!on(p.yfrom) || r.year >= Number(p.yfrom)) && (!on(p.yto) || r.year <= Number(p.yto))
      && (r.flow !== 'Funding' || !on(p.capital) || r.capital === p.capital)
      && (r.flow !== 'Funding' || !on(p.stage) || (r.deal_type === 'Equity round' && r.stage === p.stage))
      && (!on(p.investor) || names(r.backers).includes(p.investor))
      && (!on(p.segment) || r.segment === p.segment)
      && (!on(p.country) || r.country === p.country)
      && (!on(p.category) || r.category === p.category)
      && hit(r));
  },
});

dash.calc('inv', {
  inputs: ['scope'],
  title: 'Funding counted in totals',
  description: 'Funding rows in view that add to the totals. Acquisitions, venture-fund closes and the few rows already counted inside a larger programme are left out.',
  fn: (scope) => scope.filter((r) => r.flow === 'Funding' && r.counted),
});

dash.calc('events', {
  inputs: ['scope'],
  title: 'Funding events in view',
  description: 'Every funding row in view, including rows listed for reference but left out of totals to avoid double counting.',
  fn: (scope) => scope.filter((r) => r.flow === 'Funding'),
});

dash.calc('spectrum', {
  inputs: ['priced'],
  title: 'Every funding event, by date',
  description: 'One row per funding event counted in totals, oldest first: its date and its disclosed amount in the chosen currency, split into private rounds, public funding, and pledges and mixed rounds. Ignores the filters. Drawn as the spectrum at the top of the page.',
  fn: (priced) => {
    const ev = new Map();
    priced.filter((r) => r.flow === 'Funding' && r.counted).forEach((r) => {
      if (!ev.has(r.event)) ev.set(r.event, { id: r.id, entity: r.entity, date: r.date, date_approx: r.date_approx, private_m: 0, public_m: 0, mixed_m: 0, sized: false });
      const e = ev.get(r.event);
      if (typeof r.amount_m !== 'number') return;
      e.sized = true;
      e[r.capital === 'Private' ? 'private_m' : r.capital === 'Public' ? 'public_m' : 'mixed_m'] += r.amount_m;
      if (!e.lead || r.amount_m > e.lead_m) { e.lead = r.capital; e.lead_m = r.amount_m; }
    });
    // Events with no published amount keep the capital of their first row.
    priced.filter((r) => r.flow === 'Funding' && r.counted).forEach((r) => { const e = ev.get(r.event); if (!e.lead) e.lead = r.capital; });
    const r1 = (v) => Math.round(v * 10) / 10;
    return [...ev.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).map((e) => ({
      id: e.id, entity: e.entity, date: e.date, date_approx: !!e.date_approx, capital: e.lead,
      private_m: r1(e.private_m), public_m: r1(e.public_m), mixed_m: r1(e.mixed_m),
      total_m: e.sized ? r1(e.private_m + e.public_m + e.mixed_m) : null,
    }));
  },
});

// ---------- answers to questions typed into "Ask the tracker" ----------
// A question is read into a small query: years, country, segment, kind of capital, category, stage, company,
// investor, or acquisitions instead of funding; piMatch decides which rows a question counts.
function piMatch(r, a) {
  const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
  if (a.from != null && r.year < a.from) return false;
  if (a.to != null && r.year > a.to) return false;
  if (a.country && r.country !== a.country) return false;
  if (a.segment && r.segment !== a.segment) return false;
  if (a.company && r.company !== a.company) return false;
  if (a.integrated && r.integrated !== true) return false;
  if (r.flow === 'Funding') {
    if (a.capital && r.capital !== a.capital) return false;
    if (a.category && r.category !== a.category) return false;
    if (a.stage && !(r.deal_type === 'Equity round' && r.stage === a.stage)) return false;
    if (a.investor && !names(r.backers).includes(a.investor)) return false;
  }
  return true;
}

dash.calc('answer', {
  inputs: ['priced', 'release'],
  title: 'Answer to the question asked',
  description: 'The figures for the question typed into Ask the tracker. The question is read into years, country, segment, integrated photonics, kind of capital, category, stage, company or investor (or acquisitions), and the matching funding events counted in totals, or acquisitions, are added up in the chosen currency. Totals of a billion or more are in billions, smaller ones in millions (unit). Ignores the page filters.',
  fn: (priced, release) => {
    const p = dash.params();
    let a = null;
    try { a = typeof p.ask === 'string' && p.ask ? JSON.parse(p.ask) : null; } catch (e) { a = null; }
    if (!a || typeof a !== 'object') return [];
    const rel = (Array.isArray(release) && release[0]) || {};
    const rows = priced.filter((r) => (a.ma ? r.flow === 'M&A' : r.flow === 'Funding' && r.counted) && piMatch(r, a));
    const ev = new Map();
    rows.forEach((r) => {
      if (!ev.has(r.event)) ev.set(r.event, { entity: r.entity, date: r.date, amount: null });
      if (typeof r.amount_m === 'number') ev.get(r.event).amount = (ev.get(r.event).amount || 0) + r.amount_m;
    });
    const sized = [...ev.values()].filter((e) => e.amount != null).sort((x, y) => y.amount - x.amount);
    const sum = (f) => rows.filter(f).reduce((t, r) => t + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0);
    const total = sum(() => true);
    const big = total >= 1000;
    const u = (v) => (big ? Math.round(v / 10) / 100 : Math.round(v * 10) / 10);
    const yearsAll = priced.filter((r) => r.flow === 'Funding').map((r) => r.year);
    const y0 = Math.min(...yearsAll); const y1 = Math.max(...yearsAll);
    const from = a.from != null ? a.from : y0; const to = a.to != null ? a.to : y1;
    // what the question was read as, in words
    const lead = a.ma ? 'Acquisitions' : a.stage ? `${a.stage} rounds` : a.capital ? { Private: 'Private rounds', Public: 'Public funding', Mixed: 'Pledges and mixed rounds' }[a.capital] : 'All funding';
    const yrs = from === to ? `in ${from}` : a.from == null && a.to == null ? `since ${y0}` : a.to == null || to >= y1 ? `since ${from}` : a.from == null ? `up to ${to}` : `from ${from} to ${to}`;
    const the = (c) => (/^(Netherlands|United Kingdom|EU)/.test(c) ? `the ${c}` : c);
    const understood = [`${lead} ${yrs}`, a.integrated ? 'integrated photonics only' : null, a.country ? `in ${the(a.country)}` : null, a.segment ? `in ${a.segment}` : null,
      a.category ? a.category.toLowerCase() : null, a.company ? `for ${a.company}` : null, a.investor ? `with ${a.investor} investing` : null,
      a.by ? `by ${{ capital: 'kind of capital', company: a.ma ? 'deal' : 'company' }[a.by] || a.by}` : null]
      .filter(Boolean).join(', ');
    // coverage notes that change how the answer reads
    const lower = typeof rel.lower_coverage_years === 'string' ? rel.lower_coverage_years.split(/[;,\s]+/).filter(Boolean).map(Number) : [];
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const notes = [];
    if (lower.some((y) => y >= from && y <= to)) notes.push(`${lower.join('–')} is covered less thoroughly than later years.`);
    if (to >= y1 && typeof rel.as_of === 'string' && Number(rel.as_of.slice(0, 4)) === y1) notes.push(`${y1} runs only to ${Number(rel.as_of.slice(8, 10))} ${MON[Number(rel.as_of.slice(5, 7)) - 1]}.`);
    return [{
      question: typeof a.text === 'string' ? a.text : '',
      understood,
      kind: a.ma ? 'ma' : 'funding',
      events: ev.size,
      events_label: a.ma ? (ev.size === 1 ? 'acquisition' : 'acquisitions') : (ev.size === 1 ? 'funding event' : 'funding events'),
      sized: sized.length,
      unit: big ? 'bn' : 'M',
      total: u(total),
      private_t: u(sum((r) => r.capital === 'Private')),
      public_t: u(sum((r) => r.capital === 'Public')),
      mixed_t: u(sum((r) => r.capital === 'Mixed')),
      split: !a.ma && !a.capital && !a.stage && ['Private', 'Public', 'Mixed'].filter((c) => sum((r) => r.capital === c) > 0).length > 1,
      top_entity: sized[0] ? sized[0].entity : null,
      top_amount: sized[0] ? Math.round(sized[0].amount * 10) / 10 : null,
      top_date: sized[0] ? sized[0].date : null,
      note: notes.join(' ') || null,
      by_label: a.by ? { country: 'Country', segment: 'Segment', year: 'Year', stage: 'Stage', company: a.ma ? 'Deal' : 'Company or programme', investor: 'Investor', capital: 'Kind of capital' }[a.by] : null,
      ranked_by: a.by ? (a.by === 'year' ? 'Year by year' : a.count ? 'Ranked by number of events' : 'Ranked by amount') : null,
    }];
  },
});

dash.calc('answer_rank', {
  inputs: ['priced'],
  title: 'Ranking for the question asked',
  description: 'When a question typed into Ask the tracker asks which countries, segments, years, stages, companies or investors, the matching rows grouped that way: disclosed millions in the chosen currency and number of events, ranked by amount (by number of events for questions about the most active or how many; years in order). Top eight, or every year.',
  fn: (priced) => {
    const p = dash.params();
    let a = null;
    try { a = typeof p.ask === 'string' && p.ask ? JSON.parse(p.ask) : null; } catch (e) { a = null; }
    if (!a || typeof a !== 'object' || !a.by) return [];
    const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
    const capName = { Private: 'Private rounds', Public: 'Public funding', Mixed: 'Pledges & mixed rounds' };
    const keyOf = {
      country: (r) => [r.country], segment: (r) => [r.segment], year: (r) => [String(r.year)],
      stage: (r) => (r.deal_type === 'Equity round' ? [r.stage] : []), company: (r) => [r.company || r.entity],
      investor: (r) => names(r.backers), capital: (r) => [capName[r.capital] || r.capital],
    }[a.by];
    if (!keyOf) return [];
    const rows = priced.filter((r) => (a.ma ? r.flow === 'M&A' : r.flow === 'Funding' && r.counted) && piMatch(r, a));
    const g = new Map();
    rows.forEach((r) => keyOf(r).filter(Boolean).forEach((k) => {
      if (!g.has(k)) g.set(k, { key: k, total: 0, events: new Set() });
      const e = g.get(k);
      if (typeof r.amount_m === 'number') e.total += r.amount_m;
      e.events.add(r.event);
    }));
    const list = [...g.values()];
    if (a.by === 'year') list.sort((x, y) => Number(x.key) - Number(y.key));
    else if (a.count) list.sort((x, y) => y.events.size - x.events.size || y.total - x.total);
    else list.sort((x, y) => y.total - x.total || y.events.size - x.events.size);
    return list.slice(0, a.by === 'year' ? 12 : 8).map((e, i) => ({ rank: i + 1, key: e.key, total_m: Math.round(e.total * 10) / 10, events: e.events.size }));
  },
});

dash.calc('overview', {
  inputs: ['priced'],
  title: 'All tracked funding at a glance',
  description: 'Figures for the top of the page, worked out from every funding event counted in totals and ignoring the filters: disclosed billions in the chosen currency by kind of capital, where private and public money went, and how much of the total sits in the five largest events, with the notes under each finding (the leading company, the share of multi-year programmes, whether the largest event is a programme). Pledges are partners\' commitments to public programmes (deal type "Public programme" with mixed capital); mixed rounds are equity rounds co-funded by public and private investors.',
  fn: (deals) => {
    const inv = deals.filter((r) => r.flow === 'Funding' && r.counted);
    const amt = (r) => (typeof r.amount_m === 'number' ? r.amount_m : 0);
    const sum = (rows) => rows.reduce((s, r) => s + amt(r), 0);
    const bn = (m) => Math.round(m / 10) / 100;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
    const priv = inv.filter((r) => r.capital === 'Private');
    const pub = inv.filter((r) => r.capital === 'Public');
    const pledged = inv.filter((r) => r.capital === 'Mixed' && r.deal_type === 'Public programme');
    const mixedRounds = inv.filter((r) => r.capital === 'Mixed' && r.deal_type !== 'Public programme');
    const group = (rows, key) => {
      const m = new Map();
      rows.forEach((r) => {
        if (!m.has(r[key])) m.set(r[key], { key: r[key], eur: 0, events: new Set() });
        m.get(r[key]).eur += amt(r);
        m.get(r[key]).events.add(r.event);
      });
      return [...m.values()].sort((a, b) => b.eur - a.eur);
    };
    // Private money: the two segments that drew the most.
    const segs = group(priv, 'segment').slice(0, 2);
    const segEur = segs.reduce((s, g) => s + g.eur, 0);
    const segEvents = new Set(segs.flatMap((g) => [...g.events])).size;
    // The company that drew the most private money within those two segments.
    const inSegs = priv.filter((r) => segs.some((g) => g.key === r.segment));
    const comp = group(inSegs, 'company')[0];
    // Public money: the category that drew the most, and how much of it is multi-year programmes booked in full.
    const cat = group(pub, 'category')[0];
    const progs = cat ? pub.filter((r) => r.category === cat.key && r.deal_type === 'Public programme') : [];
    // An event is one announcement; a few are split into public and private rows.
    const ev = new Map();
    inv.forEach((r) => {
      if (!ev.has(r.event)) ev.set(r.event, { entity: r.entity, amount: null });
      if (typeof r.amount_m === 'number') ev.get(r.event).amount = (ev.get(r.event).amount || 0) + r.amount_m;
    });
    inv.forEach((r) => { if (r.deal_type === 'Public programme') ev.get(r.event).programme = true; });
    const sized = [...ev.values()].filter((e) => e.amount != null).sort((a, b) => b.amount - a.amount);
    const top5 = sized.slice(0, 5).reduce((s, e) => s + e.amount, 0);
    const rounds = inv.filter((r) => r.deal_type === 'Equity round' && r.capital !== 'Public' && typeof r.amount_m === 'number')
      .map((r) => r.amount_m).sort((a, b) => a - b);
    const mid = Math.floor(rounds.length / 2);
    const median = rounds.length ? (rounds.length % 2 ? rounds[mid] : (rounds[mid - 1] + rounds[mid]) / 2) : null;
    const dates = inv.map((r) => r.date).sort();
    return [{
      events: ev.size,
      first_date: dates[0] || null,
      last_date: dates[dates.length - 1] || null,
      total_bn: bn(sum(inv)),
      private_bn: bn(sum(priv)),
      public_bn: bn(sum(pub)),
      pledged_mixed_bn: bn(sum(pledged) + sum(mixedRounds)),
      pledged_bn: bn(sum(pledged)),
      mixed_rounds_bn: bn(sum(mixedRounds)),
      private_seg_1: segs[0] ? segs[0].key : null,
      private_seg_2: segs[1] ? segs[1].key : null,
      private_top2_share_pct: pct(segEur, sum(priv)),
      private_top2_bn: bn(segEur),
      private_top2_deals: segEvents,
      private_top_company: comp ? comp.key : null,
      private_top_company_bn: comp ? bn(comp.eur) : null,
      private_top_company_rounds: comp ? comp.events.size : null,
      public_cat: cat ? cat.key : null,
      public_cat_programmes: new Set(progs.map((r) => r.event)).size,
      public_cat_programmes_bn: bn(sum(progs)),
      public_cat_share_pct: cat ? pct(cat.eur, sum(pub)) : null,
      public_cat_bn: cat ? bn(cat.eur) : null,
      public_cat_awards: cat ? cat.events.size : null,
      top5_share_pct: pct(top5, sum(inv)),
      largest_entity: sized[0] ? sized[0].entity : null,
      largest_m: sized[0] ? Math.round(sized[0].amount * 10) / 10 : null,
      largest_is_programme: !!(sized[0] && sized[0].programme),
      median_round_m: median == null ? null : Math.round(median * 10) / 10,
    }];
  },
});

dash.calc('kpis', {
  inputs: ['inv'],
  title: 'Figures for the events in view',
  description: 'Sums of disclosed amounts for the funding counted in view (billions in the chosen currency), split into private rounds, public funding, and pledges and mixed rounds; the number of events of each kind; the median disclosed equity round with private investors; and the largest event.',
  fn: (inv) => {
    const amt = (r) => (typeof r.amount_m === 'number' ? r.amount_m : 0);
    const sum = (rows) => rows.reduce((s, r) => s + amt(r), 0);
    const bn = (m) => Math.round(m / 10) / 100;
    const count = (rows) => new Set(rows.map((r) => r.event)).size;
    const priv = inv.filter((r) => r.capital === 'Private');
    const pub = inv.filter((r) => r.capital === 'Public');
    const pledged = inv.filter((r) => r.capital === 'Mixed' && r.deal_type === 'Public programme');
    const mixedRounds = inv.filter((r) => r.capital === 'Mixed' && r.deal_type !== 'Public programme');
    // An event is one announcement; a few are split into public and private rows.
    const ev = new Map();
    inv.forEach((r) => {
      if (!ev.has(r.event)) ev.set(r.event, { entity: r.entity, date: r.date, amount: null });
      if (typeof r.amount_m === 'number') ev.get(r.event).amount = (ev.get(r.event).amount || 0) + r.amount_m;
    });
    const sized = [...ev.values()].filter((e) => e.amount != null).sort((a, b) => b.amount - a.amount);
    const rounds = inv.filter((r) => r.deal_type === 'Equity round' && r.capital !== 'Public' && typeof r.amount_m === 'number')
      .map((r) => r.amount_m).sort((a, b) => a - b);
    const mid = Math.floor(rounds.length / 2);
    const median = rounds.length ? (rounds.length % 2 ? rounds[mid] : (rounds[mid - 1] + rounds[mid]) / 2) : null;
    return [{
      total_bn: bn(sum(inv)),
      deals: ev.size,
      disclosed: sized.length,
      private_bn: bn(sum(priv)),
      private_events: count(priv),
      public_bn: bn(sum(pub)),
      public_events: count(pub),
      pledged_mixed_bn: bn(sum(pledged) + sum(mixedRounds)),
      pledged_bn: bn(sum(pledged)),
      mixed_rounds_bn: bn(sum(mixedRounds)),
      median_round_m: median == null ? null : Math.round(median * 10) / 10,
      rounds_sized: rounds.length,
      largest_entity: sized[0] ? sized[0].entity : null,
      largest_m: sized[0] ? Math.round(sized[0].amount * 10) / 10 : null,
      largest_date: sized[0] ? sized[0].date : null,
    }];
  },
});

dash.calc('by_year', {
  inputs: ['priced', 'release'],
  title: 'Funding by year',
  description: 'Disclosed millions in the chosen currency per calendar year for funding counted in totals, split into private rounds, public funding, and pledges and mixed rounds, with the number of events. Applies the integrated photonics switch and every filter except year, so all years stay visible. Also notes the years covered less thoroughly, how far the latest year runs (the data date), and any multi-year public programme that makes up at least half of a year.',
  fn: (deals, release) => {
    const p = dash.params();
    const on = (v) => v != null && v !== '' && v !== 'all';
    const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
    const q = typeof p.q === 'string' ? p.q.trim().toLowerCase() : '';
    const r1 = (x) => Math.round(x * 10) / 10;
    const all = deals.filter((r) => r.flow === 'Funding' && r.counted);
    const rows = all.filter((r) => (p.tech !== 'integrated' || r.integrated === true)
      && (!on(p.capital) || r.capital === p.capital)
      && (!on(p.stage) || (r.deal_type === 'Equity round' && r.stage === p.stage))
      && (!on(p.investor) || names(r.backers).includes(p.investor))
      && (!on(p.segment) || r.segment === p.segment)
      && (!on(p.country) || r.country === p.country)
      && (!on(p.category) || r.category === p.category)
      && (!q || [r.entity, r.company, r.investors, r.summary, r.segment, r.country, r.city]
        .some((v) => typeof v === 'string' && v.toLowerCase().includes(q))));
    const years = [...new Set(all.map((r) => r.year))].sort((a, b) => a - b);
    const rel = (Array.isArray(release) && release[0]) || {};
    const listOf = (v) => {
      if (Array.isArray(v)) return v.map(String);
      if (typeof v !== 'string' || !v.trim()) return [];
      try { const j = JSON.parse(v); if (Array.isArray(j)) return j.map(String); } catch (e) { /* plain list */ }
      return v.split(/[;,\s]+/).filter(Boolean);
    };
    const lower = listOf(rel.lower_coverage_years);
    const asOf = typeof rel.as_of === 'string' ? rel.as_of : null;
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const lastYear = years[years.length - 1];
    // A multi-year public programme booked in full can dominate a year; name it so the spike is read correctly.
    const programme = (g, total) => {
      const m = new Map();
      g.filter((r) => r.deal_type === 'Public programme' && typeof r.amount_m === 'number').forEach((r) => {
        if (!m.has(r.event)) m.set(r.event, { name: r.entity, eur: 0 });
        m.get(r.event).eur += r.amount_m;
      });
      const top = [...m.values()].sort((a, b) => b.eur - a.eur)[0];
      return top && total > 0 && top.eur >= total / 2 ? top : null;
    };
    return years.map((y) => {
      const g = rows.filter((r) => r.year === y);
      const s = (c) => r1(g.filter((r) => !c || r.capital === c)
        .reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0));
      const total = s(null);
      const prog = programme(g, total);
      let note = null;
      if (lower.includes(String(y))) note = 'lower coverage';
      else if (y === lastYear && asOf && asOf.slice(0, 4) === String(y)) note = `to ${Number(asOf.slice(8, 10))} ${MON[Number(asOf.slice(5, 7)) - 1]}`;
      return { year: String(y), private_m: s('Private'), public_m: s('Public'), mixed_m: s('Mixed'), total_m: total, deals: new Set(g.map((r) => r.event)).size,
        note, programme: prog ? prog.name : null, programme_m: prog ? r1(prog.eur) : null };
    });
  },
});

dash.calc('by_quarter', {
  inputs: ['inv', 'deals'],
  title: 'Funding by quarter',
  description: 'Disclosed millions in the chosen currency per calendar quarter for the funding counted in view, split into private rounds, public funding, and pledges and mixed rounds, with the number of events, and any multi-year public programme that makes up at least half of a quarter.',
  fn: (inv, deals) => {
    const p = dash.params();
    const dates = deals.filter((r) => r.flow === 'Funding').map((r) => r.date).sort();
    if (!dates.length) return [];
    const last = dates[dates.length - 1];
    const lastYear = Number(last.slice(0, 4));
    const lastQ = Math.floor((Number(last.slice(5, 7)) - 1) / 3) + 1;
    let y0 = Number(dates[0].slice(0, 4));
    let y1 = lastYear;
    if (p.year && p.year !== 'all') { y0 = Number(p.year); y1 = Number(p.year); }
    const r1 = (x) => Math.round(x * 10) / 10;
    const out = [];
    for (let y = y0; y <= y1; y += 1) {
      for (let q = 1; q <= 4; q += 1) {
        if (y === lastYear && q > lastQ) break;
        const key = `${y}-Q${q}`;
        const rows = inv.filter((r) => r.quarter === key);
        const s = (c) => r1(rows.filter((r) => !c || r.capital === c)
          .reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0));
        const total = s(null);
        const m = new Map();
        rows.filter((r) => r.deal_type === 'Public programme' && typeof r.amount_m === 'number').forEach((r) => {
          if (!m.has(r.event)) m.set(r.event, { name: r.entity, eur: 0 });
          m.get(r.event).eur += r.amount_m;
        });
        const top = [...m.values()].sort((a, b) => b.eur - a.eur)[0];
        const prog = top && total > 0 && top.eur >= total / 2 ? top : null;
        out.push({ quarter: key, private_m: s('Private'), public_m: s('Public'), mixed_m: s('Mixed'), total_m: total, deals: new Set(rows.map((r) => r.event)).size,
          programme: prog ? prog.name : null, programme_m: prog ? r1(prog.eur) : null });
      }
    }
    return out;
  },
});

dash.calc('by_country', {
  inputs: ['inv'],
  title: 'Funding by country',
  description: 'Disclosed millions in the chosen currency per headquarters country for the funding counted in view, split by capital type, with the number of events.',
  fn: (inv) => {
    const field = 'country';
    const r1 = (x) => Math.round(x * 10) / 10;
    const m = new Map();
    inv.forEach((r) => {
      const k = r[field];
      if (!m.has(k)) m.set(k, { [field]: k, private_m: 0, public_m: 0, mixed_m: 0, total_m: 0, ev: new Set() });
      const o = m.get(k);
      const a = typeof r.amount_m === 'number' ? r.amount_m : 0;
      o.ev.add(r.event);
      o.total_m += a;
      if (r.capital === 'Private') o.private_m += a;
      else if (r.capital === 'Public') o.public_m += a;
      else o.mixed_m += a;
    });
    return [...m.values()].map(({ ev, ...o }) => ({ ...o, deals: ev.size, private_m: r1(o.private_m), public_m: r1(o.public_m), mixed_m: r1(o.mixed_m), total_m: r1(o.total_m) }))
      .sort((a, b) => b.total_m - a.total_m || b.deals - a.deals);
  },
});

dash.calc('by_country_top', {
  inputs: ['by_country'],
  title: 'Funding by country, ten largest',
  description: 'The ten countries with the most disclosed funding in view, then one row adding up all the other countries, in millions of the chosen currency, split by capital type, with the number of events. The country chart shows this until “Show all countries” is pressed.',
  fn: (byCountry) => {
    if (byCountry.length <= 11) return byCountry;
    const rest = byCountry.slice(10);
    const sum = (f) => Math.round(rest.reduce((t, r) => t + (r[f] || 0), 0) * 10) / 10;
    return [...byCountry.slice(0, 10), {
      country: `${rest.length} other countries`, others: true,
      private_m: sum('private_m'), public_m: sum('public_m'), mixed_m: sum('mixed_m'), total_m: sum('total_m'),
      deals: rest.reduce((t, r) => t + r.deals, 0),
    }];
  },
});

dash.calc('by_segment', {
  inputs: ['inv'],
  title: 'Funding by technology segment',
  description: 'Disclosed millions in the chosen currency per technology segment for the funding counted in view, split by capital type, with the number of events.',
  fn: (inv) => {
    const field = 'segment';
    const r1 = (x) => Math.round(x * 10) / 10;
    const m = new Map();
    inv.forEach((r) => {
      const k = r[field];
      if (!m.has(k)) m.set(k, { [field]: k, private_m: 0, public_m: 0, mixed_m: 0, total_m: 0, ev: new Set() });
      const o = m.get(k);
      const a = typeof r.amount_m === 'number' ? r.amount_m : 0;
      o.ev.add(r.event);
      o.total_m += a;
      if (r.capital === 'Private') o.private_m += a;
      else if (r.capital === 'Public') o.public_m += a;
      else o.mixed_m += a;
    });
    return [...m.values()].map(({ ev, ...o }) => ({ ...o, deals: ev.size, private_m: r1(o.private_m), public_m: r1(o.public_m), mixed_m: r1(o.mixed_m), total_m: r1(o.total_m) }))
      .sort((a, b) => b.total_m - a.total_m || b.deals - a.deals);
  },
});

dash.calc('by_category', {
  inputs: ['inv'],
  title: 'Funding by category',
  description: 'Disclosed millions in the chosen currency per funding category (company finance, company grants, research projects, infrastructure and pilot lines), split by capital type, with the number of events.',
  fn: (inv) => {
    const field = 'category';
    const r1 = (x) => Math.round(x * 10) / 10;
    const m = new Map();
    inv.forEach((r) => {
      const k = r[field];
      if (!m.has(k)) m.set(k, { [field]: k, private_m: 0, public_m: 0, mixed_m: 0, total_m: 0, ev: new Set() });
      const o = m.get(k);
      const a = typeof r.amount_m === 'number' ? r.amount_m : 0;
      o.ev.add(r.event);
      o.total_m += a;
      if (r.capital === 'Private') o.private_m += a;
      else if (r.capital === 'Public') o.public_m += a;
      else o.mixed_m += a;
    });
    return [...m.values()].map(({ ev, ...o }) => ({ ...o, deals: ev.size, private_m: r1(o.private_m), public_m: r1(o.public_m), mixed_m: r1(o.mixed_m), total_m: r1(o.total_m) }))
      .sort((a, b) => b.total_m - a.total_m || b.deals - a.deals);
  },
});

dash.calc('by_stage', {
  inputs: ['inv'],
  title: 'Private equity rounds by stage',
  description: 'Equity rounds with private or mixed capital in view, grouped by stage: number of rounds and disclosed millions in the chosen currency.',
  fn: (inv) => {
    const order = ['Pre-seed', 'Seed', 'Series A', 'Series B', 'Series C+', 'Growth', 'Unspecified'];
    const rows = inv.filter((r) => r.deal_type === 'Equity round' && r.capital !== 'Public');
    return order.map((s) => {
      const g = rows.filter((r) => r.stage === s);
      const t = g.reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0);
      return { stage: s, deals: new Set(g.map((r) => r.event)).size, total_m: Math.round(t * 10) / 10 };
    }).filter((o) => o.deals > 0);
  },
});

dash.calc('by_investor', {
  inputs: ['inv'],
  title: 'Most frequent backers of equity rounds',
  description: 'For equity rounds and public equity or loans in view, the investors named most often in the announcements: number of rounds each joined and the combined size of those rounds (millions in the chosen currency, whole rounds, not each investor’s share). Top 12.',
  fn: (inv) => {
    const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
    const m = new Map();
    inv.forEach((r) => {
      names(r.backers).forEach((b) => {
        if (!m.has(b)) m.set(b, { investor: b, ev: new Set(), total_m: 0 });
        const o = m.get(b);
        if (!o.ev.has(r.event)) { o.ev.add(r.event); o.total_m += typeof r.amount_m === 'number' ? r.amount_m : 0; }
      });
    });
    return [...m.values()].map(({ ev, ...o }) => ({ ...o, deals: ev.size, total_m: Math.round(o.total_m * 10) / 10 }))
      .filter((o) => o.deals >= 2)
      .sort((a, b) => b.deals - a.deals || b.total_m - a.total_m || a.investor.localeCompare(b.investor))
      .slice(0, 12);
  },
});

dash.calc('seg_year', {
  inputs: ['priced'],
  title: 'Funding by segment and year',
  description: 'Disclosed millions in the chosen currency and number of events for each technology segment in each year, for funding counted in totals. Applies the integrated photonics switch and every filter except segment and year, so the whole grid stays visible.',
  fn: (deals) => {
    const p = dash.params();
    const on = (v) => v != null && v !== '' && v !== 'all';
    const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
    const q = typeof p.q === 'string' ? p.q.trim().toLowerCase() : '';
    const all = deals.filter((r) => r.flow === 'Funding' && r.counted);
    const rows = all.filter((r) => (p.tech !== 'integrated' || r.integrated === true)
      && (!on(p.capital) || r.capital === p.capital)
      && (!on(p.stage) || (r.deal_type === 'Equity round' && r.stage === p.stage))
      && (!on(p.investor) || names(r.backers).includes(p.investor))
      && (!on(p.country) || r.country === p.country)
      && (!on(p.category) || r.category === p.category)
      && (!q || [r.entity, r.company, r.investors, r.summary, r.segment, r.country, r.city]
        .some((v) => typeof v === 'string' && v.toLowerCase().includes(q))));
    const years = [...new Set(all.map((r) => r.year))].sort((a, b) => a - b);
    const segs = [...new Set(all.map((r) => r.segment))];
    const tot = (s) => rows.filter((r) => r.segment === s).reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0);
    segs.sort((a, b) => tot(b) - tot(a) || a.localeCompare(b));
    const out = [];
    segs.forEach((s) => years.forEach((y) => {
      const g = rows.filter((r) => r.segment === s && r.year === y);
      out.push({ segment: s, year: String(y), total_m: Math.round(g.reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0) * 10) / 10, deals: new Set(g.map((r) => r.event)).size });
    }));
    return out;
  },
});

dash.calc('funds', {
  inputs: ['scope'],
  title: 'Venture-fund closes in view',
  description: 'Closes of photonics-focused venture funds. Fund money is invested later through company rounds, so it is kept out of the totals.',
  fn: (scope) => scope.filter((r) => r.flow === 'Fund').sort((a, b) => (a.date < b.date ? 1 : -1)),
});

dash.calc('ma_f', {
  inputs: ['scope'],
  title: 'Acquisitions in view',
  description: 'Acquisitions of European photonics companies matching the integrated photonics switch, the year, segment, country and category filters and the search box (the capital, stage and investor filters do not apply).',
  fn: (scope) => scope.filter((r) => r.flow === 'M&A').sort((a, b) => (a.date < b.date ? 1 : -1)),
});

dash.calc('ma_summary', {
  inputs: ['ma_f'],
  title: 'Acquisitions summary',
  description: 'Number of acquisitions in view and the sum of published prices (billions in the chosen currency).',
  fn: (ma) => [{
    deals: ma.length,
    disclosed: ma.filter((r) => typeof r.amount_m === 'number').length,
    disclosed_bn: Math.round(ma.reduce((a, r) => a + (typeof r.amount_m === 'number' ? r.amount_m : 0), 0) / 10) / 100,
  }],
});

// ---------- shared helpers for the drawing scripts ----------
window.PI = (() => {
  // Three laser lines: blue (private rounds), sodium amber (public funding), red (pledges and mixed rounds).
  // Stepped so fills pass colour-blind, lightness and contrast checks; the dark steps are used on the dark header too.
  const LIGHT = ['#3653D9', '#C07A00', '#B0153F'];
  const DARK = ['#6C86F5', '#C68512', '#E64A6C'];
  const isDark = () => {
    const el = document.querySelector('.pi') || document.body;
    const m = (getComputedStyle(el).color || '').match(/[\d.]+/g);
    if (!m || m.length < 3) return false;
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255 > 0.6;
  };
  const colors = () => (isDark() ? DARK : LIGHT);
  const capColor = (c) => colors()[c === 'Private' ? 0 : c === 'Public' ? 1 : 2];
  // Mixed capital is either partners' pledges to a public programme or a round co-funded by public and private investors.
  const capLabel = (c, dealType) => (c === 'Mixed' ? (dealType === 'Public programme' ? 'Pledges' : 'Mixed round') : c);
  const fmt1 = d3.format(',.1f');
  const fmt2 = d3.format(',.2f');
  const fmt0 = d3.format(',d');
  const day = d3.utcFormat('%-d %b %Y');
  const month = d3.utcFormat('%b %Y');
  const dm = d3.utcFormat('%-d %b');
  const parse = d3.utcParse('%Y-%m-%d');
  const dateText = (r) => { const d = parse(r.date); if (!d) return r.date; return r.date_approx ? `≈ ${month(d)}` : day(d); };
  const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : null);
  const notOk = (el, st) => {
    el.classList.toggle('dash-skeleton', st === 'loading');
    el.textContent = '—';
  };
  // The chosen display currency (from the 'ccy' calculation); euros until it has loaded.
  const cur = () => {
    const c = dash.data('ccy');
    const row = c.status === 'ok' && Array.isArray(c.data) && c.data[0];
    return row || { code: 'EUR', symbol: '€', name: 'euros', field: 'amount_eur_m' };
  };
  const money = (v, unit) => `${cur().symbol}${unit === 'bn' ? fmt2(v) : fmt1(v)}${unit === 'bn' ? 'bn' : 'M'}`;
  return { colors, dark: DARK, capColor, capLabel, cur, money, fmt1, fmt2, fmt0, day, month, dm, parse, dateText, safeUrl, notOk };
})();

// Swatches follow the series colours (and switch with the page theme).
function piSwatches() {
  document.querySelectorAll('[data-swatch]').forEach((el) => { el.style.background = PI.colors()[Number(el.getAttribute('data-swatch'))]; });
  // the beams and links in the stylesheet take the same steps as the charts (lighter ones on a dark page)
  document.querySelectorAll('.pi, .pi-drawer').forEach((el) => { PI.colors().forEach((c, i) => el.style.setProperty(`--pi-c${i}`, c)); });
  // the header is always dark, so its key uses the dark steps
  document.querySelectorAll('[data-swatch-dark]').forEach((el) => { el.style.background = PI.dark[Number(el.getAttribute('data-swatch-dark'))]; });
}
piSwatches();
dash.onData(piSwatches);
// The backers chart sits in a fold-out panel: draw it at its real width when opened.
document.querySelectorAll('#investors').forEach((d) => d.addEventListener('toggle', () => { if (d.open) dash.draw('chart-investor'); }));
// Charts measure their labels, so redraw them once the brand font has loaded.
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => ['spectrum', 'chart-quarter', 'chart-year', 'chart-country', 'chart-segment', 'chart-stage', 'chart-category', 'chart-investor', 'heat-seg-year']
    .forEach((n) => dash.draw(n)));
}

// ---------- filters ----------
const PI_ON = (v) => v != null && v !== '' && v !== 'all';

dash.draw('f-year', (sel) => {
  const d = dash.data('deals');
  const years = d.status === 'ok' ? [...new Set(d.data.filter((r) => r.flow === 'Funding').map((r) => r.year))].sort((a, b) => b - a) : [];
  sel.replaceChildren(new Option('All years', 'all'), ...years.map((y) => new Option(String(y), String(y))));
  sel.value = PI_ON(dash.params().year) ? String(dash.params().year) : 'all';
  sel.onchange = () => dash.setParams({ year: sel.value, yfrom: 'all', yto: 'all' });
});
// With the integrated photonics switch on, a list offers only the values that integrated photonics rows have,
// plus the one already chosen, so a filter in use never drops out of view.
function piOptions(rows, field, current) {
  const own = dash.params().tech === 'integrated' ? rows.filter((r) => r.integrated === true) : rows;
  const vals = new Set(own.map((r) => r[field]));
  if (PI_ON(current)) vals.add(current);
  return [...vals].sort();
}
dash.draw('f-segment', (sel) => {
  const d = dash.data('deals');
  const segs = d.status === 'ok' ? piOptions(d.data, 'segment', dash.params().segment) : [];
  sel.replaceChildren(new Option('All segments', 'all'), ...segs.map((s) => new Option(s, s)));
  sel.value = PI_ON(dash.params().segment) ? dash.params().segment : 'all';
  sel.onchange = () => dash.setParams({ segment: sel.value });
});
dash.draw('f-country', (sel) => {
  const d = dash.data('deals');
  const cs = d.status === 'ok' ? piOptions(d.data, 'country', dash.params().country) : [];
  sel.replaceChildren(new Option('All countries', 'all'), ...cs.map((s) => new Option(s, s)));
  sel.value = PI_ON(dash.params().country) ? dash.params().country : 'all';
  sel.onchange = () => dash.setParams({ country: sel.value });
});
dash.draw('f-category', (sel) => {
  const d = dash.data('deals');
  const cs = d.status === 'ok' ? piOptions(d.data.filter((r) => r.flow !== 'M&A'), 'category', dash.params().category) : [];
  sel.replaceChildren(new Option('All categories', 'all'), ...cs.map((s) => new Option(s, s)));
  sel.value = PI_ON(dash.params().category) ? dash.params().category : 'all';
  sel.onchange = () => dash.setParams({ category: sel.value });
});
document.querySelectorAll('#f-capital').forEach((sel) => {
  sel.addEventListener('change', () => dash.setParams({ capital: sel.value }));
});
document.querySelectorAll('#f-q').forEach((inp) => {
  let t = null;
  inp.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => dash.setParams({ q: inp.value.trim() }), 250);
  });
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') { inp.value = ''; dash.setParams({ q: '' }); } });
});
document.querySelectorAll('#f-reset').forEach((b) => b.addEventListener('click', () => {
  const { ccy, ask } = dash.params();
  dash.resetParams();
  dash.setParams({ ccy: ccy || 'EUR', ask: ask || '' });
}));

// ---------- integrated photonics switch ----------
// Like the filters, it narrows every view below the findings (see the 'scope' calculation).
document.querySelectorAll('.pi-tech-btn').forEach((b) => b.addEventListener('click', () => {
  dash.setParams({ tech: b.dataset.tech });
}));
dash.onData(() => {
  const on = dash.params().tech === 'integrated';
  document.querySelectorAll('.pi-tech-btn').forEach((b) => {
    const me = (b.dataset.tech === 'integrated') === on;
    b.setAttribute('aria-pressed', me ? 'true' : 'false');
    b.classList.toggle('is-on', me);
  });
});
// "What counts as integrated?" opens About this data at its definition.
document.querySelectorAll('.pi-tech-what').forEach((l) => l.addEventListener('click', (e) => {
  e.preventDefault();
  document.querySelectorAll('#about').forEach((d) => { d.open = true; });
  document.querySelectorAll('#about-integrated').forEach((li) => li.scrollIntoView({ behavior: 'smooth', block: 'center' }));
}));

// ---------- currency switch ----------
// Euros by default; pounds or dollars convert every figure on the page (see the 'ccy' and 'priced' calculations).
document.querySelectorAll('.pi-ccy-btn').forEach((b) => b.addEventListener('click', () => {
  dash.setParams({ ccy: b.dataset.ccy });
}));
dash.onData(() => {
  const code = PI.cur().code;
  document.querySelectorAll('.pi-ccy-btn').forEach((b) => {
    const on = b.dataset.ccy === code;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('is-on', on);
  });
});
// The conversion note shows only for pounds or dollars.
dash.onData(() => {
  const code = PI.cur().code;
  document.querySelectorAll('#ccy-note').forEach((n) => { n.hidden = code === 'EUR'; });
});
['ccy-name'].forEach((name) => dash.draw(name, (el) => {
  const c = dash.data('ccy');
  const row = c.status === 'ok' && c.data && c.data[0];
  const v = row ? row[el.dataset.field] : null;
  el.textContent = v == null || v === '' ? '—' : String(v);
}));
// The symbol beside each amount.
dash.draw('cur', (el) => {
  const c = dash.data('ccy');
  el.textContent = c.status === 'ok' && c.data && c.data[0] ? c.data[0].symbol : '';
});

dash.onData(() => {
  const p = dash.params();
  document.querySelectorAll('#f-capital').forEach((sel) => { sel.value = PI_ON(p.capital) ? p.capital : 'all'; });
  document.querySelectorAll('#f-q').forEach((inp) => {
    const v = typeof p.q === 'string' ? p.q : '';
    if (document.activeElement !== inp && inp.value !== v) inp.value = v;
  });
});

dash.draw('active-filters', (el) => {
  const p = dash.params();
  const names = { q: 'Search', year: 'Year', capital: 'Capital', segment: 'Segment', country: 'Country', category: 'Category', stage: 'Stage', investor: 'Investor' };
  const range = [];
  if (PI_ON(p.yfrom) || PI_ON(p.yto)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pi-chip';
    b.textContent = `Years: ${PI_ON(p.yfrom) ? p.yfrom : '…'}–${PI_ON(p.yto) ? p.yto : 'now'}  ×`;
    b.setAttribute('aria-label', 'Clear the range of years');
    b.onclick = () => dash.setParams({ yfrom: 'all', yto: 'all' });
    range.push(b);
  }
  if (p.tech === 'integrated') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pi-chip';
    b.textContent = 'Integrated photonics only  ×';
    b.setAttribute('aria-label', 'Show all photonics again');
    b.onclick = () => dash.setParams({ tech: 'all' });
    range.unshift(b);
  }
  const chips = range.concat(Object.keys(names).filter((k) => PI_ON(p[k])).map((k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pi-chip';
    b.textContent = `${names[k]}: ${k === 'q' ? `“${p[k]}”` : p[k]}  ×`;
    b.setAttribute('aria-label', `Clear ${names[k]} filter`);
    b.onclick = () => dash.setParams({ [k]: k === 'q' ? '' : 'all' });
    return b;
  }));
  if (!chips.length) { el.replaceChildren(); return; }
  const lead = document.createElement('span');
  lead.textContent = 'Filtered to';
  el.replaceChildren(lead, ...chips);
});

// ---------- headline figures ----------
function piKpi(name, field, format, after) {
  dash.draw(name, (el) => {
    const k = dash.data('kpis');
    const row = k.status === 'ok' && k.data && k.data[0];
    if (!row) { PI.notOk(el, k.status); return; }
    el.classList.remove('dash-skeleton');
    const v = row[field];
    el.textContent = v == null ? '—' : format(v);
    if (after) after(el, v, row);
  });
}
const piBn = (v) => PI.fmt2(v);
const piInt = (v) => PI.fmt0(v);
const piStr = (v) => String(v);

// The headline and the three findings use every tracked event and ignore the filters.
function piOv(name, field, format) {
  dash.draw(name, (el) => {
    const k = dash.data('overview');
    const row = k.status === 'ok' && k.data && k.data[0];
    if (!row) { PI.notOk(el, k.status); return; }
    el.classList.remove('dash-skeleton');
    const v = row[field];
    el.textContent = v == null ? '—' : format(v);
  });
}
const piMonth = (v) => { const d = PI.parse(v); return d ? PI.month(d) : String(v); };
const piBig = (v) => (v >= 100 ? PI.fmt0(Math.round(v)) : PI.fmt1(v));

piOv('hl-events', 'events', piInt);
piOv('hl-from', 'first_date', piMonth);
piOv('hl-to', 'last_date', piMonth);
piOv('hl-private', 'private_bn', piBn);
piOv('hl-public', 'public_bn', piBn);
piOv('hl-pledged-mixed', 'pledged_mixed_bn', piBn);
piOv('f1-share', 'private_top2_share_pct', piInt);
piOv('f1-seg1', 'private_seg_1', piStr);
piOv('f1-seg2', 'private_seg_2', piStr);
piOv('f1-eur', 'private_top2_bn', piBn);
piOv('f1-deals', 'private_top2_deals', piInt);
piOv('f2-share', 'public_cat_share_pct', piInt);
piOv('f2-cat', 'public_cat', piStr);
piOv('f2-eur', 'public_cat_bn', piBn);
piOv('f2-awards', 'public_cat_awards', piInt);
piOv('f3-share', 'top5_share_pct', piInt);
piOv('f3-largest', 'largest_entity', piStr);
piOv('f3-largest-eur', 'largest_m', piBig);
piOv('f3-median', 'median_round_m', (v) => PI.fmt1(v));

// Notes under each finding, so a reader knows what drives each number.
function piNote(name, build) {
  dash.draw(name, (el) => {
    const k = dash.data('overview');
    const row = k.status === 'ok' && k.data && k.data[0];
    if (!row) { el.hidden = k.status !== 'loading'; el.replaceChildren(); return; }
    const parts = build(row);
    el.hidden = !parts.length;
    el.replaceChildren(...parts.map((x) => (typeof x === 'string' ? document.createTextNode(x) : x)));
  });
}
const piWord = (n) => (['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] || PI.fmt0(n));
const piB = (t) => { const b = document.createElement('b'); b.textContent = t; return b; };
piNote('f1-note', (r) => (r.private_top_company && r.private_top_company_bn
  ? [piB(r.private_top_company), ` alone raised ${PI.money(r.private_top_company_bn, 'bn')} of this in ${piWord(r.private_top_company_rounds)} ${r.private_top_company_rounds === 1 ? 'round' : 'rounds'}.`]
  : []));
piNote('f2-note', (r) => [
  ...(r.public_cat_programmes ? [`${PI.money(r.public_cat_programmes_bn, 'bn')} of it is ${r.public_cat_programmes === 1 ? 'one multi-year programme' : `${piWord(r.public_cat_programmes)} multi-year programmes`}, booked in full on the day ${r.public_cat_programmes === 1 ? 'it was' : 'they were'} announced. `] : []),
  'Public money only: partner pledges are not included.',
]);
piNote('f3-note', (r) => (r.largest_is_programme ? ['It is a multi-year programme, booked in full on the day it was announced.'] : []));

dash.draw('owner', (el) => {
  const d = dash.data('release');
  const row = d.status === 'ok' && Array.isArray(d.data) && d.data[0];
  const who = row && typeof row.owner === 'string' ? row.owner.trim() : '';
  const how = row && typeof row.contact === 'string' ? row.contact.trim() : '';
  el.hidden = !who && !how;
  el.textContent = [who && `Project owner: ${who}`, how && `Contact: ${how}`].filter(Boolean).join(' · ');
});

dash.draw('asof', (el) => {
  const d = dash.data('release');
  const row = d.status === 'ok' && Array.isArray(d.data) && d.data[0];
  if (!row || !row.as_of) { PI.notOk(el, d.status); return; }
  el.classList.remove('dash-skeleton');
  const day = PI.parse(row.as_of);
  el.textContent = day ? PI.day(day) : String(row.as_of);
});

// Each finding's button opens the view it comes from, with only the filter it needs.
document.querySelectorAll('.pi-go[data-go]').forEach((b) => b.addEventListener('click', () => {
  const cap = b.getAttribute('data-capital') || 'all';
  dash.setParams({ tech: 'all', capital: cap, year: 'all', yfrom: 'all', yto: 'all', segment: 'all', country: 'all', category: 'all', stage: 'all', investor: 'all', q: '' });
  const sort = b.getAttribute('data-sort');
  if (sort) window.piSortBy(sort, -1);
  window.piGoTo(b.getAttribute('data-go'));
}));

piKpi('k-total', 'total_bn', piBn);
piKpi('k-deals', 'deals', piInt);
piKpi('k-disclosed', 'disclosed', piInt);
piKpi('k-private', 'private_bn', piBn);
piKpi('k-private-events', 'private_events', piInt);
piKpi('k-public', 'public_bn', piBn);
piKpi('k-public-events', 'public_events', piInt);
piKpi('k-pledged-mixed', 'pledged_mixed_bn', piBn);
piKpi('k-pledged', 'pledged_bn', piBn);
piKpi('k-mixed-rounds', 'mixed_rounds_bn', piBn);
piKpi('k-median', 'median_round_m', (v) => PI.fmt1(v));
dash.draw('ma-count', (el) => {
  const s = dash.data('ma_summary');
  const row = s.status === 'ok' && s.data && s.data[0];
  if (!row) { PI.notOk(el, s.status); return; }
  el.classList.remove('dash-skeleton');
  el.textContent = PI.fmt0(row.deals);
});
dash.draw('ma-value', (el) => {
  const s = dash.data('ma_summary');
  const row = s.status === 'ok' && s.data && s.data[0];
  if (!row) { PI.notOk(el, s.status); return; }
  el.classList.remove('dash-skeleton');
  el.textContent = PI.fmt2(row.disclosed_bn);
});

// ---------- tables ----------
function piCell(tr, text, cls) {
  const td = document.createElement('td');
  if (cls) td.className = cls;
  td.textContent = text == null || text === '' ? '—' : text;
  tr.appendChild(td);
  return td;
}
// caps: one capital or several ("Public; Mixed"); label: the text shown (defaults to the capital's name).
function piCapCell(tr, caps, label) {
  const td = document.createElement('td');
  const tag = document.createElement('span');
  tag.className = 'pi-tag';
  const list = (typeof caps === 'string' ? caps.split('; ') : []).filter((c) => c === 'Private' || c === 'Public' || c === 'Mixed');
  list.forEach((c) => {
    const sw = document.createElement('i');
    sw.className = 'pi-sw';
    sw.style.background = PI.capColor(c);
    tag.appendChild(sw);
  });
  tag.appendChild(document.createTextNode(label || caps || '—'));
  td.appendChild(tag);
  tr.appendChild(td);
}
function piSourceCell(tr, r) {
  const td = document.createElement('td');
  td.className = 'pi-nowrap';
  const u = PI.safeUrl(r.source_url);
  if (u) {
    const a = document.createElement('a');
    a.href = u;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = r.source_name || 'Link';
    td.appendChild(a);
  } else td.textContent = r.source_name || '—';
  tr.appendChild(td);
}
function piEmptyRow(tbody, cols, text) {
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = cols;
  td.className = 'pi-msg';
  td.textContent = text;
  tr.appendChild(td);
  tbody.replaceChildren(tr);
}

// Sorting: click a column header. Default newest first.
window.piSort = { key: 'date', dir: -1 };
window.piSortBy = (k, dir) => {
  window.piSort = { key: k, dir };
  document.querySelectorAll('th[data-sort]').forEach((o) => {
    const on = o.getAttribute('data-sort') === k;
    o.classList.toggle('pi-asc', on && dir > 0);
    o.classList.toggle('pi-desc', on && dir < 0);
    if (on) o.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending'); else o.removeAttribute('aria-sort');
  });
  dash.draw('events-tbody');
};
document.querySelectorAll('th[data-sort]').forEach((th) => {
  const go = () => {
    const k = th.getAttribute('data-sort');
    const cur = window.piSort;
    window.piSortBy(k, cur.key === k ? -cur.dir : (k === 'date' || k === 'amount_m' ? -1 : 1));
  };
  th.addEventListener('click', go);
  th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
});

// Event details drawer: open by clicking a row in any table.
window.piOpen = null;
window.piOpenEvent = (id) => piShow(id);
function piShow(id) {
  window.piOpen = id;
  document.querySelectorAll('#drawer').forEach((d) => { d.hidden = !id; });
  document.querySelectorAll('#drawer-backdrop').forEach((d) => { d.hidden = !id; });
  dash.draw('drawer');
  if (id) document.querySelectorAll('#drawer-close').forEach((b) => b.focus());
}
document.querySelectorAll('#drawer-close, #drawer-backdrop').forEach((b) => b.addEventListener('click', () => piShow(null)));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && window.piOpen) piShow(null); });
document.querySelectorAll('tbody[data-draw]').forEach((tb) => {
  tb.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const tr = e.target.closest('tr[data-key]');
    if (tr) piShow(tr.dataset.key);
  });
  tb.addEventListener('keydown', (e) => {
    const tr = e.target.closest('tr[data-key]');
    if (tr && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('a')) { e.preventDefault(); piShow(tr.dataset.key); }
  });
});
function piRowAttrs(tr, r) {
  tr.dataset.key = r.id;
  tr.tabIndex = 0;
  tr.className = 'pi-row';
}

function piAmountCell(tr, r) {
  if (r.amount_m == null) return piCell(tr, '—', 'pi-num');
  if (r.counted !== false || r.flow !== 'Funding') return piCell(tr, PI.fmt1(r.amount_m), 'pi-num');
  const td = piCell(tr, PI.fmt1(r.amount_m), 'pi-num pi-muted pi-uncounted');
  td.title = 'Listed for reference; not added to totals';
  return td;
}

dash.draw('events-tbody', (tbody) => {
  const d = dash.data('events');
  if (d.status !== 'ok') { piEmptyRow(tbody, 10, d.status === 'error' ? 'Failed to load.' : 'Loading…'); return; }
  const rows = [...d.data];
  const { key, dir } = window.piSort || { key: 'date', dir: -1 };
  // By amount, an event funded in parts sorts by its whole size, its parts side by side.
  const whole = new Map();
  rows.forEach((r) => { if (r.counted !== false && typeof r.amount_m === 'number') whole.set(r.event, (whole.get(r.event) || 0) + r.amount_m); });
  const size = (r) => (r.counted !== false && whole.has(r.event) ? whole.get(r.event) : (r.amount_m ?? -1));
  const val = (r) => (key === 'amount_m' ? size(r) : String(r[key] ?? '').toLowerCase());
  rows.sort((a, b) => {
    const x = val(a); const y = val(b);
    return (x < y ? -1 : x > y ? 1 : 0) * dir || (key === 'amount_m' ? (a.event < b.event ? -1 : a.event > b.event ? 1 : (b.amount_m ?? -1) - (a.amount_m ?? -1)) : 0) || (a.date < b.date ? 1 : -1);
  });
  if (!rows.length) { piEmptyRow(tbody, 10, 'No funding events match these filters.'); return; }
  tbody.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    piRowAttrs(tr, r);
    piCell(tr, PI.dateText(r), 'pi-nowrap');
    piCell(tr, r.entity, 'pi-ent');
    piCell(tr, r.city ? `${r.country} · ${r.city}` : r.country);
    piCell(tr, r.segment);
    piCapCell(tr, r.capital, PI.capLabel(r.capital, r.deal_type));
    piCell(tr, r.deal_type === 'Equity round' ? `Equity · ${r.stage}` : r.stage, 'pi-nowrap');
    piAmountCell(tr, r);
    piCell(tr, r.amount_original, 'pi-nowrap');
    piCell(tr, r.investors, 'pi-wide');
    piSourceCell(tr, r);
    return tr;
  }));
});

dash.draw('ma-tbody', (tbody) => {
  const d = dash.data('ma_f');
  if (d.status !== 'ok') { piEmptyRow(tbody, 7, d.status === 'error' ? 'Failed to load.' : 'Loading…'); return; }
  if (!d.data.length) { piEmptyRow(tbody, 7, 'No acquisitions match these filters.'); return; }
  tbody.replaceChildren(...d.data.map((r) => {
    const tr = document.createElement('tr');
    piRowAttrs(tr, r);
    piCell(tr, PI.dateText(r), 'pi-nowrap');
    piCell(tr, r.entity, 'pi-ent');
    piCell(tr, r.country);
    piCell(tr, r.segment);
    piCell(tr, r.amount_m == null ? '—' : PI.fmt1(r.amount_m), 'pi-num');
    piCell(tr, r.amount_original, 'pi-nowrap');
    piSourceCell(tr, r);
    return tr;
  }));
});

dash.draw('funds-tbody', (tbody) => {
  const d = dash.data('funds');
  if (d.status !== 'ok') { piEmptyRow(tbody, 5, d.status === 'error' ? 'Failed to load.' : 'Loading…'); return; }
  if (!d.data.length) { piEmptyRow(tbody, 5, 'No fund closes match these filters.'); return; }
  tbody.replaceChildren(...d.data.map((r) => {
    const tr = document.createElement('tr');
    piRowAttrs(tr, r);
    piCell(tr, PI.dateText(r), 'pi-nowrap');
    piCell(tr, r.entity, 'pi-ent');
    piCell(tr, r.amount_original, 'pi-nowrap');
    piCell(tr, r.note, 'pi-wide');
    piSourceCell(tr, r);
    return tr;
  }));
});

// ---------- event details drawer ----------
dash.draw('drawer', (el) => {
  const d = dash.data('priced');
  const id = window.piOpen;
  if (!id || d.status !== 'ok') { el.replaceChildren(); return; }
  const r = d.data.find((x) => x.id === id);
  if (!r) { el.replaceChildren(); return; }
  const mk = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const eyebrow = mk('p', 'pi-eyebrow', r.flow === 'M&A' ? 'Acquisition' : r.flow === 'Fund' ? 'Venture-fund close' : r.segment);
  const title = mk('h2', 'pi-drawer-title', r.entity);
  title.id = 'drawer-title';
  // Some announcements are published as separate public and private parts: show the whole event.
  const parts0 = d.data.filter((x) => x.event === r.event);
  const sized = parts0.filter((x) => typeof x.amount_m === 'number');
  const evTotal = sized.reduce((a, x) => a + x.amount_m, 0);
  const amt = mk('p', 'pi-drawer-amt', sized.length ? PI.money(evTotal) : 'Amount not disclosed');
  const split = parts0.length > 1
    ? mk('p', 'pi-note', `Published in ${parts0.length} parts: ${parts0.map((x) => `${PI.capLabel(x.capital, x.deal_type).toLowerCase()} ${x.amount_m == null ? 'undisclosed' : PI.money(x.amount_m)}`).join(' + ')}.`)
    : null;
  const facts = mk('dl', 'pi-facts');
  const fact = (k, v) => { if (v == null || v === '') return; facts.append(mk('dt', null, k), mk('dd', null, v)); };
  fact('Date', PI.dateText(r));
  fact('As reported', r.amount_original);
  fact('Where', r.city ? `${r.city}, ${r.country}` : r.country);
  if (r.flow === 'Funding') {
    fact('Capital', PI.capLabel(r.capital, r.deal_type));
    fact('Type', r.deal_type === 'Equity round' ? `Equity round · ${r.stage}` : `${r.deal_type} · ${r.stage}`);
    fact('Category', r.category);
  }
  if (typeof r.integrated === 'boolean') fact('Integrated photonics', r.integrated ? 'Yes' : 'No');
  fact(r.flow === 'M&A' ? 'Acquirer' : 'Investors / funders', r.investors);
  const parts = [eyebrow, title, amt, ...(split ? [split] : []), mk('p', 'pi-drawer-sum', r.summary), facts];
  if (r.note) parts.push(mk('p', 'pi-note', r.note));
  const backers = Array.isArray(r.backers) ? r.backers : typeof r.backers === 'string' && r.backers ? r.backers.split('; ') : [];
  if (backers.length) {
    const box = mk('div', 'pi-chips');
    box.append(mk('span', 'pi-note', 'Filter by investor:'));
    backers.forEach((b) => {
      const c = mk('button', 'pi-chip', b);
      c.type = 'button';
      c.onclick = () => { piShow(null); dash.setParams({ investor: b }); };
      box.append(c);
    });
    parts.push(box);
  }
  const u = PI.safeUrl(r.source_url);
  if (u) {
    const a = mk('a', 'pi-drawer-src', `Read the announcement (${r.source_name || 'source'}) ↗`);
    a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer';
    parts.push(a);
  }
  const others = d.data.filter((x) => x.company === r.company && x.event !== r.event).sort((a, b) => (a.date < b.date ? 1 : -1));
  if (others.length) {
    parts.push(mk('h3', 'pi-h3', `Also tracked for ${r.company}`));
    const ul = mk('ul', 'pi-hist');
    others.forEach((o) => {
      const li = mk('li');
      const b = mk('button', 'pi-linkbtn', `${PI.dateText(o)} · ${o.amount_original || 'Undisclosed'} · ${o.flow === 'Funding' ? (o.deal_type === 'Equity round' ? o.stage : o.deal_type) : o.flow}`);
      b.type = 'button';
      b.onclick = () => piShow(o.id);
      li.append(b);
      ul.append(li);
    });
    parts.push(ul);
  }
  el.replaceChildren(...parts);
});

dash.draw('milestones', (ol) => {
  const d = dash.data('milestones');
  if (d.status !== 'ok') { ol.replaceChildren(); return; }
  const p = dash.params();
  const rows = d.data.filter((r) => !PI_ON(p.year) || String(r.year) === String(p.year))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  if (!rows.length) {
    const li = document.createElement('li');
    li.textContent = 'No milestones recorded for this year.';
    ol.replaceChildren(li);
    return;
  }
  ol.replaceChildren(...rows.map((r) => {
    const li = document.createElement('li');
    li.dataset.key = r.id;
    const t = document.createElement('time');
    t.dateTime = r.date;
    t.textContent = r.date_approx ? `≈ ${PI.month(PI.parse(r.date))}` : PI.day(PI.parse(r.date));
    const body = document.createElement('div');
    const b = document.createElement('b');
    const u = PI.safeUrl(r.source_url);
    if (u) {
      const a = document.createElement('a');
      a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = r.title;
      b.appendChild(a);
    } else b.textContent = r.title;
    const s = document.createElement('span');
    s.textContent = `${r.scope} · ${r.detail}`;
    body.append(b, s);
    li.append(t, body);
    return li;
  }));
});

// ---------- Ask the tracker ----------
// A question is read into years, places, segments, kinds of capital, stages, companies, investors or a ranking,
// and the 'answer' and 'answer_rank' calculations add up the matching rows. Nothing leaves the page.
window.piAskState = { mode: 'idle', query: null };

const PI_COUNTRY_WORDS = {
  'Netherlands': ['netherlands', 'dutch', 'holland'],
  'United Kingdom': ['uk', 'u\\.k\\.', 'united kingdom', 'britain', 'british', 'england', 'english', 'scotland', 'scottish', 'wales', 'welsh'],
  'Germany': ['germany', 'german'], 'France': ['france', 'french'], 'Switzerland': ['switzerland', 'swiss'],
  'Spain': ['spain', 'spanish'], 'Denmark': ['denmark', 'danish'], 'Belgium': ['belgium', 'belgian'], 'Italy': ['italy', 'italian'],
  'Austria': ['austria', 'austrian'], 'Sweden': ['sweden', 'swedish'], 'Norway': ['norway', 'norwegian'], 'Finland': ['finland', 'finnish'],
  'Lithuania': ['lithuania', 'lithuanian'], 'Poland': ['poland'], 'Ireland': ['ireland', 'irish'], 'Estonia': ['estonia', 'estonian'],
  'Slovakia': ['slovakia', 'slovak'],
};
// first match wins, so the more specific words come first
const PI_SEGMENT_WORDS = [
  ['Quantum photonics', /quantum|qkd/],
  ['Optical computing', /optical comput|photonic comput|computing|ai chips?|ai inference|neuromorphic|processors?/],
  ['AI & datacom interconnects', /datacom|data ?cent(?:er|re)s?|interconnect|transceiver|co-?packaged|optical i\/o|networking|telecom/],
  ['Space & free-space comms', /space|satellite|free-space|laser comm|optical comm/],
  ['AR, displays & optics', /\bar\b|augmented reality|displays?|micro ?leds?|holograph|smart glasses|head-up|\boptics\b/],
  ['Sensing & imaging', /lidar|sensing|sensors?|imaging|cameras?|spectroscop|biophotonic|medical/],
  ['Foundries & manufacturing', /foundr|manufactur|\bfabs?\b|packaging|lithograph|equipment/],
  ['Lasers & laser systems', /\blasers?\b/],
];
const PI_OUTSIDE = /\b(?:the|in|from) us\b|\b(usa|u\.s\.a?\.?|united states|america|american|china|chinese|japan|japanese|korea|korean|india|indian|israel|israeli|canada|canadian|taiwan|singapore)\b/;

// Read a question into a query, or null if nothing in it points at the data.
function piParse(text, deals) {
  const raw = String(text || '').trim().slice(0, 200);
  const t = ` ${raw.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ')} `;
  const a = { text: raw };
  let hit = false;
  const fundYears = deals.filter((r) => r.flow === 'Funding').map((r) => r.year);
  const yMax = Math.max(...fundYears);
  // years and periods
  const ys = [...t.matchAll(/\b(20[12]\d)\b/g)].map((m) => Number(m[1]));
  if (/\bthis year\b/.test(t)) ys.push(yMax);
  if (/\blast year\b/.test(t)) ys.push(yMax - 1);
  if (ys.length) {
    hit = true;
    const lo = Math.min(...ys); const hi = Math.max(...ys);
    if (ys.length === 1 && /\b(since|from|starting)\s+(in\s+)?20[12]\d/.test(t)) a.from = lo;
    else if (ys.length === 1 && /\bafter\s+20[12]\d/.test(t)) a.from = lo + 1;
    else if (ys.length === 1 && /\bbefore\s+20[12]\d/.test(t)) a.to = lo - 1;
    else if (ys.length === 1 && /\b(until|up to|through|by)\s+(the end of\s+)?20[12]\d/.test(t)) a.to = lo;
    else { a.from = lo; a.to = hi; }
  }
  if (PI_OUTSIDE.test(t)) return { outside: true };
  // acquisitions instead of funding
  if (/\b(acquisitions?|acquired|acquire|m&a|takeovers?|bought|buyouts?|mergers?)\b/.test(t)) { a.ma = true; hit = true; }
  // kind of capital
  const priv = /\b(private|venture|vc|equity rounds?|startup rounds?)\b/.test(t);
  const pub = /\b(public|grants?|government|state aid|subsid\w*|eu funding|chips act|horizon europe)\b/.test(t) && !/public-private|public and private/.test(t);
  const mixed = /\b(pledges?|pledged|mixed|co-?funded)\b/.test(t);
  if (priv && !pub && !mixed) a.capital = 'Private';
  else if (pub && !priv && !mixed) a.capital = 'Public';
  else if (mixed && !priv && !pub) a.capital = 'Mixed';
  if (priv || pub || mixed) hit = true;
  // stage of an equity round
  const stage = /\bpre-?seed\b/.test(t) ? 'Pre-seed' : /\bseed\b/.test(t) ? 'Seed' : /\bseries a\b/.test(t) ? 'Series A'
    : /\bseries b\b/.test(t) ? 'Series B' : /\bseries [c-f]\b/.test(t) ? 'Series C+' : /\bgrowth (rounds?|equity)\b/.test(t) ? 'Growth' : null;
  if (stage) { a.stage = stage; hit = true; }
  // category
  if (/pilot lines?|infrastructure/.test(t)) { a.category = 'Infrastructure and pilot lines'; hit = true; }
  else if (/research (projects?|consorti\w+)/.test(t)) { a.category = 'Research projects'; hit = true; }
  // integrated photonics (photonic integrated circuits and their supply chain)
  if (/\bintegrated photonic|\bphotonic integrated circuits?\b|\bphotonic chips?\b|\bpics?\b/.test(t)) { a.integrated = true; hit = true; }
  // country
  for (const [c, words] of Object.entries(PI_COUNTRY_WORDS)) {
    if (new RegExp(`\\b(${words.join('|')})\\b`).test(t)) { a.country = c; hit = true; break; }
  }
  // company and investor, by their full names (the longest match wins)
  const esc = (x) => x.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split('; ') : []);
  const has = (name) => name && name.length >= 3 && new RegExp(`(^|[^a-z0-9])${esc(name)}([^a-z0-9]|$)`).test(t);
  const companies = [...new Set(deals.map((r) => r.company).filter(Boolean))].sort((x, y) => y.length - x.length);
  const co = companies.find(has);
  if (co) { a.company = co; hit = true; }
  if (!co) {
    const backers = [...new Set(deals.flatMap((r) => names(r.backers)))].filter((b) => b.length >= 4).sort((x, y) => y.length - x.length);
    const inv = backers.find(has);
    if (inv) { a.investor = inv; hit = true; }
  }
  // segment (after company, so a company's name doesn't read as a segment)
  if (!co) {
    const seg = PI_SEGMENT_WORDS.find(([, re]) => re.test(t));
    if (seg) { a.segment = seg[0]; hit = true; }
  }
  // a ranking: which countries, segments, years, stages, companies or investors
  const by = /\b(which|what|top|most|biggest|largest|leading)\s+(\w+\s+)?(countr\w*|nations?)\b|\b(by|per|each|every|across) countr\w*/.test(t) ? 'country'
    : /\b(which|what|top|most|leading)\s+(\w+\s+)?(segments?|sectors?|technolog\w*|areas?|fields?)\b|\b(by|per|each|across) (segment|sector|technology)/.test(t) ? 'segment'
    : /\b(investors?|backers?|vcs?|funds? (?:invested|backed))\b/.test(t) && /\b(which|who|top|most|leading|active|biggest|largest|rank\w*)\b/.test(t) ? 'investor'
    : /\b(which|what|top|most|biggest|largest)\s+(\w+\s+)?(compan\w*|startups?|deals?|rounds?|raises?)\b|\bwho raised\b|\b(by|per) company\b/.test(t) ? 'company'
    : /\b(by|per|which|each) (stage|round type)\b|\bstages?\b.*\b(which|most|compare)/.test(t) ? 'stage'
    : /\b(by|per|each|every|which|what) years?\b|\bover time\b|\btrends?\b|\bchang\w*\b|\bgrew\b|\bgrowing\b|\byear (on|by) year\b|\bannual\w*/.test(t) ? 'year'
    : /\b(public (vs\.?|versus|or|and) private|private (vs\.?|versus|or|and) public|by (kind of )?capital|split)\b/.test(t) ? 'capital' : null;
  if (by) {
    a.by = by; hit = true;
    if (by === 'capital') delete a.capital;
    if (by === 'investor' || /\b(how many|number of|most (deals|rounds|active)|most often|active)\b/.test(t)) a.count = true;
  }
  // a plain question about the whole tracker
  if (!hit && /\b(how much|how many|total|invest\w*|fund\w*|raised|money|capital|deals?|rounds?)\b/.test(t)) hit = true;
  return hit ? a : null;
}

// Which parts of the answer show, from the answer and what was asked.
function piAskView() {
  const st = window.piAskState;
  const d = dash.data('answer');
  const row = d.status === 'ok' && Array.isArray(d.data) && d.data[0];
  const on = (sel, v) => document.querySelectorAll(sel).forEach((e) => { e.hidden = !v; });
  const data = st.mode === 'data' && !!row;
  on('#ask-out', st.mode !== 'idle');
  on('#ask-read', data);
  on('#ask-funding', data && row.kind === 'funding' && row.events > 0);
  on('#ask-split', data && row.kind === 'funding' && row.split && row.sized > 0);
  on('#ask-sp-private', data && row.private_t > 0);
  on('#ask-sp-public', data && row.public_t > 0);
  on('#ask-sp-mixed', data && row.mixed_t > 0);
  on('#ask-ma', data && row.kind === 'ma' && row.events > 0);
  on('#ask-top', data && row.events > 0 && !!row.top_entity);
  on('#ask-none', data && row.events === 0);
  on('#ask-note', data && row.events > 0 && !!row.note);
  const rk = dash.data('answer_rank');
  on('#ask-rank', data && rk.status === 'ok' && Array.isArray(rk.data) && rk.data.length > 0);
  on('#ask-unknown', st.mode === 'unknown');
  on('#ask-outside', st.mode === 'outside');
  on('#ask-show', data && row.events > 0);
}
dash.onData(() => {
  const p = dash.params();
  const st = window.piAskState;
  if (st.mode === 'idle' && typeof p.ask === 'string' && p.ask) st.mode = 'data';
  if (st.mode === 'data' && !p.ask) st.mode = 'idle';
  piAskView();
});

// The figures in the answer.
[['ans-understood', 'understood'], ['ans-total', 'total'], ['ans-unit', 'unit'], ['ans-events', 'events'], ['ans-events-label', 'events_label'], ['ans-sized', 'sized'],
  ['ans-private', 'private_t'], ['ans-public', 'public_t'], ['ans-mixed', 'mixed_t'], ['ans-top', 'top_entity'],
  ['ans-top-amt', 'top_amount'], ['ans-top-date', 'top_date'], ['ans-note', 'note'], ['ans-by', 'by_label'], ['ans-ranked', 'ranked_by']].forEach(([name, field]) => dash.draw(name, (el) => {
  const d = dash.data('answer');
  const row = d.status === 'ok' && Array.isArray(d.data) && d.data[0];
  const v = row ? row[field] : null;
  if (v == null || v === '') { el.textContent = '—'; return; }
  if (field === 'top_date') el.textContent = PI.dateText({ date: v });
  else if (['total', 'private_t', 'public_t', 'mixed_t'].includes(field)) el.textContent = row.unit === 'bn' ? PI.fmt2(v) : PI.fmt1(v);
  else if (field === 'top_amount') el.textContent = PI.fmt1(v);
  else if (field === 'events' || field === 'sized') el.textContent = PI.fmt0(v);
  else el.textContent = String(v);
}));

// Ask: read the question into a query the calculations answer, or say what the tracker can answer.
function piAsk(text) {
  const st = window.piAskState;
  const q = String(text || '').trim();
  if (!q) { st.mode = 'idle'; dash.setParams({ ask: '' }); piAskView(); return; }
  const d = dash.data('deals');
  const a = d.status === 'ok' ? piParse(q, d.data) : null;
  if (a && !a.outside) {
    st.mode = 'data'; st.query = a;
    dash.setParams({ ask: JSON.stringify(a) });
    piAskView();
    return;
  }
  dash.setParams({ ask: '' });
  st.mode = a && a.outside ? 'outside' : 'unknown';
  piAskView();
}
document.querySelectorAll('#ask-form').forEach((f) => f.addEventListener('submit', (e) => {
  e.preventDefault();
  document.querySelectorAll('#ask-q').forEach((i) => piAsk(i.value));
}));
document.querySelectorAll('.pi-ask-ex').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#ask-q').forEach((i) => { i.value = b.textContent; });
  piAsk(b.textContent);
}));

// Show the answer's rows on the page, through the filters.
function piAskFilters(a) {
  const one = a.from != null && a.from === a.to;
  return {
    year: one ? String(a.from) : 'all',
    yfrom: !one && a.from != null ? String(a.from) : 'all',
    yto: !one && a.to != null ? String(a.to) : 'all',
    capital: a.capital || 'all', segment: a.segment || 'all', country: a.country || 'all', category: a.category || 'all',
    stage: a.stage || 'all', investor: a.investor || 'all', q: a.company || '', tech: a.integrated ? 'integrated' : 'all',
  };
}
document.querySelectorAll('#ask-show').forEach((b) => b.addEventListener('click', () => {
  let a = null;
  try { a = JSON.parse(dash.params().ask || 'null'); } catch (e) { a = null; }
  if (!a) return;
  dash.setParams(piAskFilters(a));
  const where = { country: 'countries', segment: 'segments', stage: 'stages', investor: 'investors', year: 'years', company: 'events' };
  if (a.by === 'company') window.piSortBy('amount_m', -1);
  window.piGoTo(a.ma ? 'ma' : (where[a.by] || 'explore'));
}));
// The ranking under an answer.
dash.draw('ask-rank-rows', (tb) => {
  const d = dash.data('answer_rank');
  const rows = d.status === 'ok' && Array.isArray(d.data) ? d.data : [];
  tb.replaceChildren(...rows.map((r) => {
    const tr = document.createElement('tr');
    const td = (text, cls) => { const c = document.createElement('td'); if (cls) c.className = cls; c.textContent = text; tr.appendChild(c); };
    td(PI.fmt0(r.rank), 'pi-num pi-muted');
    td(r.key, 'pi-ent');
    td(r.total_m > 0 ? PI.fmt1(r.total_m) : '—', 'pi-num');
    td(PI.fmt0(r.events), 'pi-num');
    return tr;
  }));
});

// A way in from the header: the button, or the / key, jumps to the question box with the cursor in it.
function piAskFocus() {
  document.querySelectorAll('#ask').forEach((sec) => sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
  document.querySelectorAll('#ask-q').forEach((i) => i.focus({ preventScroll: true }));
}
document.querySelectorAll('#hero-ask').forEach((b) => b.addEventListener('click', piAskFocus));
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && (t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'))) return;
  if (window.piOpen) return;
  e.preventDefault();
  piAskFocus();
});

// ---------- views: five tabs over one set of filters ----------
const PI_VIEWS = ['over-time', 'where', 'what-it-funds', 'all-deals', 'acquisitions'];
window.piView = 'over-time';
function piOpenView(id, opts) {
  const o = opts || {};
  if (!PI_VIEWS.includes(id)) return;
  window.piView = id;
  PI_VIEWS.forEach((v) => {
    const on = v === id;
    document.querySelectorAll(`#${v}`).forEach((s) => { s.hidden = !on; });
    document.querySelectorAll(`#tab-${v}`).forEach((t) => {
      t.classList.toggle('is-on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (on && o.focus) t.focus();
    });
  });
  if (o.link !== false) dash.setLink(id);
}
window.piOpenView = piOpenView;
document.querySelectorAll('.pi-tab').forEach((t) => {
  const id = t.id.replace(/^tab-/, '');
  t.addEventListener('click', () => piOpenView(id));
  t.addEventListener('keydown', (e) => {
    const i = PI_VIEWS.indexOf(id);
    const n = PI_VIEWS.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (j == null) return;
    e.preventDefault();
    piOpenView(PI_VIEWS[j], { focus: true });
  });
});

// Over time: by year or by quarter.
function piGrain(id) {
  document.querySelectorAll('.pi-seg-btn[data-grain]').forEach((b) => {
    const on = b.getAttribute('data-grain') === id;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('.pi-grain').forEach((g) => { g.hidden = g.id !== id; });
}
document.querySelectorAll('.pi-seg-btn[data-grain]').forEach((b) => b.addEventListener('click', () => piGrain(b.getAttribute('data-grain'))));

// Go to any part of the explorer: open the view that holds it, then scroll to it below the tab bar.
window.piGoTo = (targetId, opts) => {
  const t = document.getElementById(targetId);
  if (!t) return;
  const view = t.closest('.pi-view');
  if (view) piOpenView(view.id, opts);
  const grain = t.closest('.pi-grain');
  if (grain) piGrain(grain.id);
  if (t.tagName === 'DETAILS') t.open = true;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => t.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' }));
};

// A copied link opens on the view or part it names.
(() => {
  let h = '';
  try { h = decodeURIComponent((location.hash || '').slice(1)); } catch (e) { h = ''; }
  if (!h) return;
  if (h === 'top') { window.piSortBy('amount_m', -1); h = 'events'; }
  const t = document.getElementById(h);
  if (t && t.closest('.pi-view')) setTimeout(() => window.piGoTo(h, { link: false }), 80);
})();

// Countries: the ten largest and one bar for the rest, or every country.
window.piCountriesAll = false;
function piCountriesShow(all) {
  window.piCountriesAll = all;
  document.querySelectorAll('#country-all').forEach((b) => {
    b.setAttribute('aria-expanded', all ? 'true' : 'false');
    b.querySelectorAll('[data-when]').forEach((s) => { s.hidden = s.getAttribute('data-when') !== (all ? 'all' : 'top'); });
  });
  dash.draw('chart-country');
}
window.piCountriesShow = piCountriesShow;
document.querySelectorAll('#country-all').forEach((b) => b.addEventListener('click', () => piCountriesShow(!window.piCountriesAll)));
dash.onData(() => {
  const d = dash.data('by_country');
  const many = d.status === 'ok' && Array.isArray(d.data) && d.data.length > 11;
  document.querySelectorAll('#country-all').forEach((b) => { b.hidden = !many; });
});

// All deals: a few columns, or all of them.
document.querySelectorAll('#cols-toggle').forEach((b) => b.addEventListener('click', () => {
  const all = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', all ? 'true' : 'false');
  b.querySelectorAll('[data-when]').forEach((s) => { s.hidden = s.getAttribute('data-when') !== (all ? 'all' : 'few'); });
  document.querySelectorAll('#events-table').forEach((t) => t.classList.toggle('pi-compact', !all));
}));

// Phones: the filters fold behind one button that counts the ones in use.
document.querySelectorAll('#filters-toggle').forEach((b) => b.addEventListener('click', () => {
  const open = b.getAttribute('aria-expanded') !== 'true';
  b.setAttribute('aria-expanded', open ? 'true' : 'false');
  document.querySelectorAll('#filters').forEach((f) => f.classList.toggle('is-open', open));
}));
dash.draw('filter-count', (el) => {
  const p = dash.params();
  const n = ['year', 'capital', 'segment', 'country', 'category', 'stage', 'investor'].filter((k) => PI_ON(p[k])).length
    + (p.q ? 1 : 0) + (PI_ON(p.yfrom) || PI_ON(p.yto) ? 1 : 0);
  el.textContent = n ? ` (${n})` : '';
});

// Printing lays out every view, one to a page, then puts the page back.
window.piPrinting = null;
window.addEventListener('beforeprint', () => {
  if (window.piPrinting) return;
  window.piPrinting = {
    view: window.piView,
    grain: [...document.querySelectorAll('.pi-grain')].filter((g) => !g.hidden).map((g) => g.id),
    closed: [...document.querySelectorAll('.pi-view details')].filter((d) => !d.open),
  };
  document.querySelectorAll('.pi-view, .pi-grain').forEach((s) => { s.hidden = false; });
  window.piPrinting.closed.forEach((d) => { d.open = true; });
});
window.addEventListener('afterprint', () => {
  const p = window.piPrinting;
  if (!p) return;
  window.piPrinting = null;
  piOpenView(p.view, { link: false });
  document.querySelectorAll('.pi-grain').forEach((g) => { g.hidden = !p.grain.includes(g.id); });
  p.closed.forEach((d) => { d.open = false; });
});
