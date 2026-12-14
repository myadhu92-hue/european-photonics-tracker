/* European Photonics Investment Tracker: charts. */
(() => {
  const PI = window.PI;
  const KEYS = [
    { key: 'private_m', label: 'Private', cap: 'Private' },
    { key: 'public_m', label: 'Public', cap: 'Public' },
    { key: 'mixed_m', label: 'Pledges & mixed', cap: 'Mixed' },
  ];
  const ON = (v) => v != null && v !== '' && v !== 'all';
  const reduce = typeof matchMedia === 'function' && !matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const played = new Set();

  function message(el, text) {
    const p = document.createElement('p');
    p.className = 'pi-msg';
    p.textContent = text;
    el.replaceChildren(p);
  }
  function state(el, st) {
    el.classList.toggle('dash-skeleton', st === 'loading');
    if (st === 'loading') { el.replaceChildren(); return; }
    message(el, st === 'error' ? 'Failed to load.' : 'Waiting for data…');
  }
  function measure(svg, texts, cls) {
    const t = svg.append('text').attr('class', cls).attr('x', -9999).attr('y', -9999);
    let w = 0;
    texts.forEach((s) => { t.text(s); w = Math.max(w, t.node().getComputedTextLength()); });
    t.remove();
    return w;
  }
  // Path with only the far end rounded (data end), anchored square on the baseline.
  function vbar(x, y, w, h, r) {
    if (h <= 0 || w <= 0) return '';
    const rr = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
  }
  function hbar(x, y, w, h, r) {
    if (h <= 0 || w <= 0) return '';
    const rr = Math.min(r, h / 2, w);
    return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`;
  }
  function tooltip(el) {
    const tip = document.createElement('div');
    tip.className = 'pi-tip';
    tip.hidden = true;
    el.appendChild(tip);
    return {
      show(event, title, lines) {
        const h = document.createElement('p');
        h.className = 'pi-tip-h';
        h.textContent = title;
        const rows = lines.map(([k, v]) => {
          const p = document.createElement('p');
          p.className = 'pi-tip-r';
          const a = document.createElement('span'); a.textContent = k;
          const b = document.createElement('b'); b.textContent = v;
          p.append(a, b);
          return p;
        });
        tip.replaceChildren(h, ...rows);
        tip.hidden = false;
        const box = el.getBoundingClientRect();
        const tw = tip.offsetWidth;
        const th = tip.offsetHeight;
        let left = event.clientX - box.left + 14;
        let top = event.clientY - box.top - th - 10;
        if (left + tw > box.width) left = Math.max(0, event.clientX - box.left - tw - 14);
        if (top < 0) top = event.clientY - box.top + 16;
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
      },
      hide() { tip.hidden = true; },
    };
  }
  // Amounts in the currency chosen at the top of the page.
  const sym = () => PI.cur().symbol;
  const eur = (v) => `${sym()}${PI.fmt1(v)}M`;

  // ---------- stacked columns (quarter, year, dataset by year) ----------
  // opt: key, series [{key,label,color}], height, aria, tickText(r), tipTitle(r), param (click filters), extraTip(r)
  function columns(name, source, opt) {
    dash.draw(name, (el) => {
      const d = dash.data(source);
      if (d.status !== 'ok') { state(el, d.status); return; }
      el.classList.remove('dash-skeleton');
      const rows = d.data;
      if (!rows.length || !rows.some((r) => r.deals > 0)) { message(el, 'No funding events match these filters.'); return; }
      el.replaceChildren();
      const W = Math.max(280, el.clientWidth || 600);
      const H = opt.height || 300;
      const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H)
        .attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', opt.aria);
      const max = d3.max(rows, (r) => r.total_m) || 1;
      const y = d3.scaleLinear([0, max * 1.08], [0, 1]).nice();
      const ticks = y.ticks(4);
      const ml = Math.ceil(measure(svg, ticks.map((t) => PI.fmt0(t)), 'pi-tick')) + 10;
      const mt = 22; const mr = 4;
      const x = d3.scaleBand(rows.map((r) => r[opt.key]), [ml, W - mr]).padding(0.28);
      // Second line under a year: coverage notes ("lower coverage", "to 17 Nov"), on one line or two, dropped if neither fits.
      const subFits = (t) => measure(svg, [t], 'pi-sub') + 4 <= x.step();
      const subs = rows.map((r) => {
        if (!opt.notes || !r.note) return null;
        if (subFits(r.note)) return [r.note];
        const words = r.note.split(' ');
        const lines = words.length > 1 ? [words[0], words.slice(1).join(' ')] : [];
        return lines.length && lines.every(subFits) ? lines : null;
      });
      const subLines = Math.max(0, ...subs.map((l) => (l ? l.length : 0)));
      const mb = 26 + subLines * 13;
      y.range([H - mb, mt]);
      const g = svg.append('g').attr('class', 'pi-grid');
      g.selectAll('line').data(ticks).join('line')
        .attr('x1', ml).attr('x2', W - mr).attr('y1', (t) => y(t)).attr('y2', (t) => y(t));
      svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'pi-tick')
        .attr('x', ml - 8).attr('y', (t) => y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text((t) => PI.fmt0(t));
      svg.append('line').attr('class', 'pi-base').attr('x1', ml).attr('x2', W - mr).attr('y1', y(0)).attr('y2', y(0));
      const bw = x.bandwidth();
      const step = x.step();
      // Axis labels: full labels when they fit, every other one, or (quarters) just the year at each Q1.
      const full = rows.map((r) => opt.tickText(r));
      const lw = measure(svg, full, 'pi-tick') + 8;
      let label = (r, i) => full[i];
      if (lw > step) {
        if (opt.yearTicks) {
          const yw = measure(svg, ['2026'], 'pi-tick') + 8;
          const yearsEvery = Math.max(1, Math.ceil(yw / (step * 4)));
          label = (r, i) => (r[opt.key].endsWith('Q1') && (Number(r[opt.key].slice(0, 4)) % yearsEvery === 0) ? r[opt.key].slice(0, 4) : '');
        } else {
          const every = Math.ceil(lw / step);
          label = (r, i) => (i % every === 0 ? full[i] : '');
        }
      }
      svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'pi-tick')
        .attr('x', (r) => x(r[opt.key]) + (opt.yearTicks && lw > step ? 0 : bw / 2)).attr('y', H - mb + 18)
        .attr('text-anchor', opt.yearTicks && lw > step ? 'start' : 'middle')
        .text((r, i) => label(r, i));
      rows.forEach((r, i) => {
        (subs[i] || []).forEach((t, j) => {
          svg.append('text').attr('class', 'pi-sub').attr('x', x(r[opt.key]) + bw / 2).attr('y', H - mb + 32 + j * 13)
            .attr('text-anchor', 'middle').text(t);
        });
      });
      const sel = opt.param ? dash.params()[opt.param] : null;
      const animate = !reduce && !played.has(name);
      played.add(name);
      const bars = svg.append('g');
      rows.forEach((r) => {
        let base = y(0);
        const pr = dash.params();
        const outside = opt.param === 'year' && ((ON(pr.yfrom) && Number(r[opt.key]) < Number(pr.yfrom)) || (ON(pr.yto) && Number(r[opt.key]) > Number(pr.yto)));
        const dim = opt.param && ((ON(sel) && String(sel) !== String(r[opt.key])) || outside);
        const segs = opt.series.filter((k) => r[k.key] > 0);
        segs.forEach((k, i) => {
          const h = y(0) - y(r[k.key]);
          const top = i === segs.length - 1;
          const gap = i > 0 ? 2 : 0;
          const hh = Math.max(0, h - gap);
          const yy = base - h;
          const path = bars.append('path').style('fill', k.color()).style('opacity', dim ? 0.35 : 1)
            .attr('d', top ? vbar(x(r[opt.key]), yy, bw, hh, 4) : `M${x(r[opt.key])},${yy}h${bw}v${hh}h${-bw}Z`);
          if (animate) path.style('opacity', 0).transition().duration(400).style('opacity', dim ? 0.35 : 1);
          base = yy;
        });
      });
      // Name a multi-year programme booked in full where it makes up most of a bar, if the label clears the other bars.
      rows.forEach((r) => {
        if (!r.programme) return;
        const text = `${r.programme.split(' ')[0]} programme`;
        const tw = measure(svg, [text], 'pi-ann');
        const cx = x(r[opt.key]) + bw / 2;
        const lx = Math.max(ml, Math.min(W - mr - tw, cx - tw / 2));
        const by = y(r.total_m) - 6;
        const clear = by - 11 >= 0 && rows.every((o) => {
          const ox = x(o[opt.key]);
          return o === r || ox + bw < lx || ox > lx + tw || y(o.total_m) > by + 3;
        });
        if (!clear) return;
        svg.append('text').attr('class', 'pi-ann').attr('x', lx).attr('y', by).text(text);
      });
      const tip = tooltip(el);
      const hit = svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'pi-hit')
        .attr('x', (r) => x(r[opt.key]) - (step - bw) / 2).attr('width', step)
        .attr('y', mt).attr('height', H - mt - mb)
        .on('pointermove', (event, r) => tip.show(event, opt.tipTitle(r), [
          ...opt.series.map((k) => [k.label, eur(r[k.key])]),
          ['Total', eur(r.total_m)], ['Events', PI.fmt0(r.deals)],
          ...(r.programme ? [['Includes', `${r.programme}, ${eur(r.programme_m)} (multi-year, booked in full)`]] : []),
          ...(r.note === 'lower coverage' ? [['Coverage', 'Lower than later years']] : r.note ? [['Runs', r.note]] : []),
          ...(opt.param ? [['', ON(sel) && String(sel) === String(r[opt.key]) ? 'Click to clear' : 'Click to filter']] : [])]))
        .on('pointerleave', () => tip.hide());
      if (opt.param) {
        const toggle = (r) => dash.setParams({ [opt.param]: ON(sel) && String(sel) === String(r[opt.key]) ? 'all' : String(r[opt.key]) });
        hit.attr('tabindex', 0).attr('role', 'button').attr('aria-label', (r) => `Filter to ${r[opt.key]}`)
          .on('click', (event, r) => toggle(r))
          .on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(r); } });
      } else hit.style('cursor', 'default');
    });
  }
  const CAP_SERIES = KEYS.map((k) => ({ key: k.key, label: k.label, color: () => PI.capColor(k.cap) }));
  columns('chart-quarter', 'by_quarter', {
    key: 'quarter', series: CAP_SERIES, height: 300, yearTicks: true,
    aria: 'Stacked columns of disclosed funding per quarter in millions of the chosen currency, split into private rounds, public funding, and pledges and mixed rounds',
    tickText: (r) => `${r.quarter.slice(5)} '${r.quarter.slice(2, 4)}`,
    tipTitle: (r) => r.quarter.replace('-', ' '),
  });
  columns('chart-year', 'by_year', {
    key: 'year', series: CAP_SERIES, height: 270, param: 'year', notes: true,
    aria: 'Stacked columns of disclosed funding per year in millions of the chosen currency, split into private rounds, public funding, and pledges and mixed rounds; select a year to filter the page',
    tickText: (r) => r.year,
    tipTitle: (r) => r.year,
  });

  // ---------- horizontal stacked bars (country, segment) ----------
  function hbars(name, source, field, paramName, aria) {
    dash.draw(name, (el) => {
      const d = dash.data(typeof source === 'function' ? source() : source);
      if (d.status !== 'ok') { state(el, d.status); return; }
      el.classList.remove('dash-skeleton');
      const rows = d.data;
      if (!rows.length) { message(el, 'No funding events match these filters.'); return; }
      el.replaceChildren();
      const W = Math.max(280, el.clientWidth || 480);
      const rowH = 30;
      const mt = 4; const mb = 4;
      const H = mt + mb + rows.length * rowH;
      const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H)
        .attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', aria);
      const labelW = Math.min(W * 0.42, Math.ceil(measure(svg, rows.map((r) => r[field]), 'pi-tick')) + 10);
      const endTexts = rows.map((r) => (r.total_m > 0 ? `${sym()}${PI.fmt0(Math.round(r.total_m))}M · ${r.deals}` : `Undisclosed · ${r.deals} ${r.deals === 1 ? 'event' : 'events'}`));
      const endW = Math.ceil(measure(svg, endTexts, 'pi-val')) + 8;
      const x0 = labelW;
      const x1 = W - endW;
      const max = d3.max(rows, (r) => r.total_m) || 1;
      const x = d3.scaleLinear([0, max], [0, Math.max(20, x1 - x0)]);
      const yb = d3.scaleBand(rows.map((r) => r[field]), [mt, H - mb]).padding(0.3);
      const bh = yb.bandwidth();
      const sel = dash.params()[paramName];
      svg.append('line').attr('class', 'pi-base').attr('x1', x0).attr('x2', x0).attr('y1', mt).attr('y2', H - mb);
      rows.forEach((r, ri) => {
        const yy = yb(r[field]);
        const dim = ON(sel) && sel !== r[field];
        svg.append('text').attr('class', r.others ? 'pi-tick pi-tick-others' : 'pi-tick').attr('x', x0 - 8).attr('y', yy + bh / 2).attr('dy', '0.32em')
          .attr('text-anchor', 'end').text(r[field]);
        let pos = x0;
        const segs = KEYS.filter((k) => r[k.key] > 0);
        segs.forEach((k, i) => {
          const w = x(r[k.key]);
          const gap = i > 0 ? 2 : 0;
          const ww = Math.max(0, w - gap);
          const xx = pos + gap;
          const last = i === segs.length - 1;
          svg.append('path').style('fill', PI.capColor(k.cap)).style('opacity', dim ? 0.35 : 1)
            .attr('d', last ? hbar(xx, yy, ww, bh, 4) : `M${xx},${yy}h${ww}v${bh}h${-ww}Z`);
          pos += w;
        });
        svg.append('text').attr('class', 'pi-val').attr('x', x0 + x(r.total_m) + 6).attr('y', yy + bh / 2)
          .attr('dy', '0.32em').text(endTexts[ri]);
      });
      const tip = tooltip(el);
      svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'pi-hit')
        .attr('x', 0).attr('width', W).attr('y', (r) => yb(r[field]) - (yb.step() - bh) / 2).attr('height', yb.step())
        .attr('tabindex', 0).attr('role', 'button')
        .attr('aria-label', (r) => (r.others ? `Show all countries` : `Filter by ${r[field]}`))
        .on('pointermove', (event, r) => tip.show(event, r[field], [
          ['Private', eur(r.private_m)], ['Public', eur(r.public_m)], ['Pledges & mixed', eur(r.mixed_m)],
          ['Total', r.total_m > 0 ? eur(r.total_m) : 'Not disclosed'], ['Events', PI.fmt0(r.deals)],
          ['', r.others ? 'Click to show each one' : ON(sel) && sel === r[field] ? 'Click to clear' : 'Click to filter']]))
        .on('pointerleave', () => tip.hide())
        .on('click', (event, r) => pick(r))
        .on('keydown', (event, r) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            pick(r);
          }
        });
      function pick(r) {
        if (r.others) { tip.hide(); if (window.piCountriesShow) window.piCountriesShow(true); return; }
        dash.setParams({ [paramName]: sel === r[field] ? 'all' : r[field] });
      }
    });
  }
  hbars('chart-country', () => (window.piCountriesAll ? 'by_country' : 'by_country_top'), 'country', 'country', 'Horizontal bars of disclosed funding by headquarters country in millions of the chosen currency, split by capital type, with event counts');
  hbars('chart-segment', 'by_segment', 'segment', 'segment', 'Horizontal bars of disclosed funding by technology segment in millions of the chosen currency, split by capital type, with event counts');
  hbars('chart-category', 'by_category', 'category', 'category', "Horizontal bars of disclosed funding by funding category in millions of the chosen currency, split by capital type, with event counts");

  // ---------- single-series clickable bars (stage, investor) ----------
  function bars1(name, source, field, paramName, aria, endText, tipLines, emptyText) {
    dash.draw(name, (el) => {
      const d = dash.data(source);
      if (d.status !== 'ok') { state(el, d.status); return; }
      el.classList.remove('dash-skeleton');
      const rows = d.data;
      if (!rows.length) { message(el, emptyText); return; }
      el.replaceChildren();
      const W = Math.max(280, el.clientWidth || 480);
      const rowH = 30; const mt = 4; const mb = 4;
      const H = mt + mb + rows.length * rowH;
      const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H)
        .attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', aria);
      const labelW = Math.min(W * 0.45, Math.ceil(measure(svg, rows.map((r) => r[field]), 'pi-tick')) + 10);
      const ends = rows.map(endText);
      const endW = Math.ceil(measure(svg, ends, 'pi-val')) + 8;
      const metric = paramName === 'investor' ? 'deals' : 'total_m';
      const x = d3.scaleLinear([0, d3.max(rows, (r) => r[metric]) || 1], [0, Math.max(20, W - endW - labelW)]);
      const yb = d3.scaleBand(rows.map((r) => r[field]), [mt, H - mb]).padding(0.3);
      const bh = yb.bandwidth();
      const sel = dash.params()[paramName];
      svg.append('line').attr('class', 'pi-base').attr('x1', labelW).attr('x2', labelW).attr('y1', mt).attr('y2', H - mb);
      rows.forEach((r, i) => {
        const yy = yb(r[field]);
        const dim = ON(sel) && sel !== r[field];
        const lab = svg.append('text').attr('class', 'pi-tick').attr('x', labelW - 8).attr('y', yy + bh / 2).attr('dy', '0.32em').attr('text-anchor', 'end').text(r[field]);
        // Trim labels that would collide with the axis on narrow screens.
        let t = r[field];
        while (lab.node().getComputedTextLength() > labelW - 10 && t.length > 4) { t = t.slice(0, -2); lab.text(`${t}…`); }
        svg.append('path').style('fill', PI.colors()[0]).style('opacity', dim ? 0.35 : 1).attr('d', hbar(labelW, yy, x(r[metric]), bh, 4));
        svg.append('text').attr('class', 'pi-val').attr('x', labelW + x(r[metric]) + 6).attr('y', yy + bh / 2).attr('dy', '0.32em').text(ends[i]);
      });
      const tip = tooltip(el);
      const toggle = (r) => dash.setParams({ [paramName]: sel === r[field] ? 'all' : r[field] });
      svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'pi-hit')
        .attr('x', 0).attr('width', W).attr('y', (r) => yb(r[field]) - (yb.step() - bh) / 2).attr('height', yb.step())
        .attr('tabindex', 0).attr('role', 'button').attr('aria-label', (r) => `Filter by ${r[field]}`)
        .on('pointermove', (event, r) => tip.show(event, r[field], [...tipLines(r), ['', ON(sel) && sel === r[field] ? 'Click to clear' : 'Click to filter']]))
        .on('pointerleave', () => tip.hide())
        .on('click', (event, r) => toggle(r))
        .on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(r); } });
    });
  }
  bars1('chart-stage', 'by_stage', 'stage', 'stage',
    'Horizontal bars of disclosed private equity by round stage in millions of the chosen currency, with round counts; select a stage to filter the page',
    (r) => `${sym()}${PI.fmt0(Math.round(r.total_m))}M · ${r.deals} ${r.deals === 1 ? 'round' : 'rounds'}`,
    (r) => [['Disclosed', eur(r.total_m)], ['Rounds', PI.fmt0(r.deals)]],
    'No private equity rounds match these filters.');
  bars1('chart-investor', 'by_investor', 'investor', 'investor',
    'Horizontal bars of the investors named most often in equity rounds in view, by number of rounds; select one to filter the page',
    (r) => `${r.deals} rounds · ${sym()}${PI.fmt0(Math.round(r.total_m))}M`,
    (r) => [['Rounds joined', PI.fmt0(r.deals)], ['Size of those rounds', eur(r.total_m)]],
    'No investor appears in two or more rounds with these filters.');

  // ---------- segment × year heatmap ----------
  dash.draw('heat-seg-year', (el) => {
    const d = dash.data('seg_year');
    if (d.status !== 'ok') { state(el, d.status); return; }
    el.classList.remove('dash-skeleton');
    const rows = d.data;
    if (!rows.length) { message(el, 'No funding events match these filters.'); return; }
    el.replaceChildren();
    const segs = [...new Set(rows.map((r) => r.segment))];
    const years = [...new Set(rows.map((r) => r.year))];
    const W = Math.max(280, el.clientWidth || 480);
    const cellH = 34; const mt = 22; const mb = 4;
    const H = mt + mb + segs.length * cellH;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H)
      .attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', 'Grid of disclosed funding by technology segment (rows) and year (columns); darker cells hold more money; select a cell to filter the page');
    const labelW = Math.min(W * 0.42, Math.ceil(measure(svg, segs, 'pi-tick')) + 10);
    const x = d3.scaleBand(years, [labelW, W]).paddingInner(0.06);
    const y = d3.scaleBand(segs, [mt, H - mb]).paddingInner(0.08);
    const max = d3.max(rows, (r) => r.total_m) || 1;
    // Sequential: one hue, light to dark; square-root scale so mid-sized cells stay readable.
    const share = d3.scaleSqrt([0, max], [0, 1]);
    const p = dash.params();
    const selS = ON(p.segment) ? p.segment : null;
    const selY = ON(p.year) ? String(p.year) : null;
    svg.append('g').selectAll('text').data(years).join('text').attr('class', 'pi-tick')
      .attr('x', (yr) => x(yr) + x.bandwidth() / 2).attr('y', 12).attr('text-anchor', 'middle').text((yr) => yr);
    segs.forEach((sname) => {
      const lab = svg.append('text').attr('class', 'pi-tick').attr('x', labelW - 8).attr('y', y(sname) + y.bandwidth() / 2)
        .attr('dy', '0.32em').attr('text-anchor', 'end').text(sname);
      let t = sname;
      while (lab.node().getComputedTextLength() > labelW - 10 && t.length > 4) { t = t.slice(0, -2); lab.text(`${t}…`); }
    });
    const showText = x.bandwidth() >= measure(svg, ['€1,234M'], 'pi-val') + 6;
    const g = svg.append('g');
    rows.forEach((r) => {
      const k = share(r.total_m);
      const on = (!selS || selS === r.segment) && (!selY || selY === r.year);
      g.append('rect').attr('x', x(r.year)).attr('y', y(r.segment)).attr('width', x.bandwidth()).attr('height', y.bandwidth())
        .attr('rx', 3)
        .style('fill', r.deals ? `color-mix(in srgb, ${PI.colors()[0]} ${Math.round(10 + k * 80)}%, var(--color-panel))` : 'var(--color-panel)')
        .style('stroke', r.deals ? 'none' : 'var(--color-border-line)')
        .style('opacity', on ? 1 : 0.3);
      if (showText && r.deals) {
        g.append('text').attr('class', 'pi-val').attr('x', x(r.year) + x.bandwidth() / 2).attr('y', y(r.segment) + y.bandwidth() / 2)
          .attr('dy', '0.32em').attr('text-anchor', 'middle').style('opacity', on ? 1 : 0.4)
          .style('fill', k > 0.55 ? 'var(--color-panel)' : 'var(--color-fg)')
          .text(r.total_m >= 1 ? `${sym()}${PI.fmt0(Math.round(r.total_m))}M` : r.total_m > 0 ? `<${sym()}1M` : 'n/d');
      }
    });
    const tip = tooltip(el);
    const toggle = (r) => {
      const same = selS === r.segment && selY === r.year;
      dash.setParams(same ? { segment: 'all', year: 'all' } : { segment: r.segment, year: r.year });
    };
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('class', 'pi-hit')
      .attr('x', (r) => x(r.year)).attr('y', (r) => y(r.segment)).attr('width', x.bandwidth()).attr('height', y.bandwidth())
      .attr('tabindex', 0).attr('role', 'button').attr('aria-label', (r) => `${r.segment}, ${r.year}: filter`)
      .on('pointermove', (event, r) => tip.show(event, `${r.segment} · ${r.year}`, [['Disclosed', r.deals && !r.total_m ? 'not disclosed' : eur(r.total_m)], ['Events', PI.fmt0(r.deals)],
        ['', selS === r.segment && selY === r.year ? 'Click to clear' : 'Click to filter']]))
      .on('pointerleave', () => tip.hide())
      .on('click', (event, r) => toggle(r))
      .on('keydown', (event, r) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(r); } });
  });

  // ---------- the spectrum in the header: every funding event as a line, placed by date ----------
  // Line height grows with the amount (square-root scale, so small rounds stay visible); colours stack by kind of
  // capital like the bars below. Events with no published amount are short dotted stubs.
  dash.draw('spectrum', (el) => {
    const d = dash.data('spectrum');
    if (d.status !== 'ok') { state(el, d.status); return; }
    el.classList.remove('dash-skeleton');
    const rows = d.data.filter((r) => r.date);
    if (!rows.length) { message(el, 'No funding events yet.'); return; }
    el.replaceChildren();
    const W = Math.max(260, el.clientWidth || 600);
    const H = W < 520 ? 120 : 156;
    const mb = 22; const mt = 8;
    const col = PI.dark; // the header is always the dark field
    const t0 = PI.parse(rows[0].date); const t1 = PI.parse(rows[rows.length - 1].date);
    const pad = 20 * 864e5;
    const x = d3.scaleUtc([new Date(+t0 - pad), new Date(+t1 + pad)], [2, W - 2]);
    const max = d3.max(rows, (r) => r.total_m || 0) || 1;
    const y = d3.scaleSqrt([0, max], [0, H - mb - mt]);
    const base = H - mb;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('height', H).attr('viewBox', `0 0 ${W} ${H}`)
      .attr('role', 'img')
      .attr('aria-label', `Every funding event from ${PI.month(t0)} to ${PI.month(t1)} as a vertical line placed by date; taller lines are larger amounts, coloured by kind of capital.`);
    const fid = `pi-glow-${Math.random().toString(36).slice(2, 8)}`;
    const f = svg.append('defs').append('filter').attr('id', fid).attr('x', '-200%').attr('y', '-10%').attr('width', '500%').attr('height', '120%');
    f.append('feGaussianBlur').attr('stdDeviation', W < 520 ? 2 : 3).attr('result', 'b');
    const m = f.append('feMerge'); m.append('feMergeNode').attr('in', 'b'); m.append('feMergeNode').attr('in', 'b'); m.append('feMergeNode').attr('in', 'SourceGraphic');
    // year marks
    const years = d3.utcYear.range(d3.utcYear.ceil(x.domain()[0]), x.domain()[1]);
    const ax = svg.append('g');
    ax.selectAll('line').data(years).join('line').attr('class', 'pi-spec-yr')
      .attr('x1', (t) => x(t)).attr('x2', (t) => x(t)).attr('y1', mt).attr('y2', base + 6);
    // each year's label sits just right of where it starts; the first, partial year is labelled at the left edge
    const labels = [x.domain()[0], ...years];
    ax.selectAll('text').data(labels).join('text').attr('class', 'pi-spec-lbl')
      .attr('x', (t, i) => (i === 0 ? 2 : x(t) + 5)).attr('y', H - 5).text((t) => t.getUTCFullYear())
      .style('display', (t, i) => (i === 0 && years.length && x(years[0]) - 2 < 40 ? 'none' : null));
    svg.append('line').attr('class', 'pi-spec-base').attr('x1', 0).attr('x2', W).attr('y1', base + 0.5).attr('y2', base + 0.5);
    // lines
    const g = svg.append('g').attr('filter', `url(#${fid})`);
    const sw = W < 520 ? 1.8 : 2.4;
    const segs = [];
    rows.forEach((r, i) => {
      const cx = Math.round(x(PI.parse(r.date))) + 0.5;
      if (r.total_m == null) {
        segs.push({ r, i, cx, y0: base, y1: base - 9, c: col[r.capital === 'Private' ? 0 : r.capital === 'Public' ? 1 : 2], stub: true });
        return;
      }
      const h = y(r.total_m);
      let b = base;
      KEYS.forEach((k, j) => {
        const part = r[k.key] || 0;
        if (!part) return;
        const hh = h * (part / r.total_m);
        segs.push({ r, i, cx, y0: b, y1: b - hh, c: col[j] });
        b -= hh;
      });
    });
    const lines = g.selectAll('line').data(segs).join('line')
      .attr('x1', (s) => s.cx).attr('x2', (s) => s.cx).attr('y1', (s) => s.y0).attr('y2', (s) => s.y1)
      .attr('stroke-width', sw).attr('stroke-linecap', 'butt').attr('stroke-dasharray', (s) => (s.stub ? '2 2' : null))
      .style('stroke', (s) => s.c).style('opacity', (s) => (s.stub ? 0.55 : 1));
    if (!reduce && !played.has('spectrum')) {
      played.add('spectrum');
      lines.attr('y2', (s) => s.y0).transition().delay((s) => 240 + (s.cx / W) * 900).duration(520).ease(d3.easeCubicOut).attr('y2', (s) => s.y1);
    }
    // Pointer, touch, keyboard and screen readers: the chart snaps to calendar months, so a reader aims at a month
    // (17-25px wide on a laptop or desktop) rather than at a 2px line. Hovering a month lights its lines and lists its
    // events, largest first; a click or tap, or Enter, opens the month's full list, with Earlier / Later to step along.
    // The keyboard and screen-reader control is an HTML slider laid over the picture (the picture itself stays an image).
    const tip = tooltip(el);
    const monthKey = (t) => t.toISOString().slice(0, 7);
    const mFirst = d3.utcMonth.floor(t0);
    const months = d3.utcMonth.range(mFirst, d3.utcMonth.offset(d3.utcMonth.floor(t1), 1)).map((t) => ({
      t, key: monthKey(t), x0: Math.max(0, x(t)), x1: Math.min(W, x(d3.utcMonth.offset(t, 1))), ids: [],
    }));
    const byKey = new Map(months.map((m) => [m.key, m]));
    rows.forEach((r, i) => { const m = byKey.get(r.date.slice(0, 7)); if (m) m.ids.push(i); });
    months.forEach((m) => {
      m.sorted = m.ids.slice().sort((a, b) => (rows[b].total_m ?? -1) - (rows[a].total_m ?? -1) || (rows[a].date < rows[b].date ? -1 : 1));
      m.top = m.ids.length ? d3.min(m.ids, (i) => (rows[i].total_m == null ? base - 9 : base - y(rows[i].total_m))) : base - 20;
    });
    const active = months.filter((m) => m.ids.length);
    const amt = (r) => (r.total_m == null ? 'Not disclosed' : eur(r.total_m));
    const short = (t) => (t.length > 30 ? `${t.slice(0, 28).trimEnd()}…` : t);
    const label = (m) => PI.month(m.t);
    const count = (n) => `${n} funding event${n === 1 ? '' : 's'}`;
    const monthAt = (px) => {
      if (px < months[0].x0 - 12 || px > months[months.length - 1].x1 + 12) return null;
      return months.find((m) => px < m.x1) || months[months.length - 1];
    };
    const band = svg.insert('rect', 'g').attr('class', 'pi-spec-band').attr('y', mt).attr('height', base - mt).style('display', 'none');
    const light = (m) => {
      if (!m) { band.style('display', 'none'); lines.style('opacity', (s) => (s.stub ? 0.55 : 1)); return; }
      band.style('display', null).attr('x', m.x0).attr('width', Math.max(1, m.x1 - m.x0));
      const on = new Set(m.ids);
      lines.style('opacity', (s) => (on.has(s.i) ? 1 : 0.22));
    };
    // where a month sits on screen, for the tooltip when there is no pointer (keyboard)
    const at = (m) => {
      const b = svg.node().getBoundingClientRect(); const k = b.width / W;
      return { clientX: b.left + ((m.x0 + m.x1) / 2) * k, clientY: b.top + m.top * k };
    };
    const showTip = (event, m) => {
      if (!m.ids.length) { tip.show(event, label(m), [['', 'No funding events announced']]); return; }
      const list = m.sorted.slice(0, 5).map((i) => [short(rows[i].entity), amt(rows[i])]);
      const more = m.ids.length - list.length;
      tip.show(event, `${label(m)} · ${count(m.ids.length)}`, [...list, ...(more ? [['', `+${more} more`]] : []), ['', 'Click to open the list']]);
    };
    // the slider: one tab stop; arrows step month by month, Page Up / Page Down by a year, Enter opens the list
    const scrub = document.createElement('div');
    scrub.className = 'pi-spec-scrub';
    scrub.style.height = `${H}px`;
    scrub.tabIndex = 0;
    scrub.setAttribute('role', 'slider');
    scrub.setAttribute('aria-label', 'Funding events by month. Use the arrow keys to move between months and Enter to list a month’s events.');
    scrub.setAttribute('aria-valuemin', '1');
    scrub.setAttribute('aria-valuemax', String(active.length));
    el.appendChild(scrub);
    let cur = null;
    const setCur = (m) => {
      cur = m;
      if (!m || !m.ids.length) return;
      const top = rows[m.sorted[0]];
      scrub.setAttribute('aria-valuenow', String(active.indexOf(m) + 1));
      scrub.setAttribute('aria-valuetext', `${label(m)}: ${count(m.ids.length)}${top.total_m != null ? `, largest ${top.entity}, ${amt(top)}` : ''}`);
    };
    // the month's list, pinned under the chart's baseline so the lit lines stay in view
    let pick = null;
    const close = () => { if (pick) { pick.remove(); pick = null; } light(null); };
    el._piSpecClose = close;
    // focus: 'first' (the first event), 'prev' or 'next' (the Earlier / Later button), or null (leave focus alone)
    const pin = (m, focus) => {
      if (pick) pick.remove();
      tip.hide();
      setCur(m);
      light(m);
      const k = active.indexOf(m);
      pick = document.createElement('div');
      pick.className = 'pi-spec-pick';
      pick.setAttribute('role', 'dialog');
      pick.setAttribute('aria-label', `${label(m)}: ${count(m.ids.length)}`);
      const head = document.createElement('div'); head.className = 'pi-pick-head';
      const h = document.createElement('b'); h.textContent = `${label(m)} · ${count(m.ids.length)}`;
      const x0 = document.createElement('button'); x0.type = 'button'; x0.className = 'pi-pick-x'; x0.textContent = '×'; x0.setAttribute('aria-label', 'Close the list');
      x0.onclick = () => { close(); scrub.focus(); };
      head.append(h, x0);
      const ul = document.createElement('ul');
      m.sorted.forEach((i) => {
        const r = rows[i];
        const li = document.createElement('li');
        const b = document.createElement('button'); b.type = 'button';
        const n = document.createElement('span'); n.textContent = r.entity;
        const dd = document.createElement('small'); dd.textContent = PI.dateText(r); n.append(dd);
        const v = document.createElement('b'); v.textContent = amt(r);
        b.append(n, v);
        b.onclick = () => { close(); if (window.piOpenEvent) window.piOpenEvent(r.id); };
        li.append(b); ul.append(li);
      });
      const nav = document.createElement('div'); nav.className = 'pi-pick-nav';
      const prev = document.createElement('button'); prev.type = 'button'; prev.textContent = '‹ Earlier'; prev.disabled = k <= 0;
      const next = document.createElement('button'); next.type = 'button'; next.textContent = 'Later ›'; next.disabled = k >= active.length - 1;
      if (k > 0) prev.setAttribute('aria-label', `Earlier: ${label(active[k - 1])}`);
      if (k < active.length - 1) next.setAttribute('aria-label', `Later: ${label(active[k + 1])}`);
      prev.onclick = () => pin(active[k - 1], 'prev');
      next.onclick = () => pin(active[k + 1], 'next');
      nav.append(prev, next);
      pick.append(head, ul, nav);
      pick.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close(); scrub.focus(); }
        else if (e.key === 'ArrowLeft' && k > 0) { e.preventDefault(); pin(active[k - 1], 'first'); }
        else if (e.key === 'ArrowRight' && k < active.length - 1) { e.preventDefault(); pin(active[k + 1], 'first'); }
      });
      el.appendChild(pick);
      const box = el.getBoundingClientRect();
      const sb = svg.node().getBoundingClientRect(); const sk = sb.width / W;
      const pw = pick.offsetWidth;
      const gx = sb.left - box.left + ((m.x0 + m.x1) / 2) * sk;
      pick.style.left = `${Math.min(Math.max(0, gx - pw / 2), Math.max(0, box.width - pw))}px`;
      pick.style.top = `${sb.top - box.top + (base + 8) * sk}px`;
      const f = focus === 'first' ? pick.querySelector('li button') : focus === 'prev' ? (prev.disabled ? next : prev) : focus === 'next' ? (next.disabled ? prev : next) : null;
      if (f) f.focus({ preventScroll: true });
    };
    scrub.addEventListener('pointermove', (event) => {
      if (pick || event.pointerType === 'touch') return;
      const m = monthAt(d3.pointer(event, svg.node())[0]);
      light(m);
      scrub.style.cursor = m && m.ids.length ? 'pointer' : 'default';
      if (!m) { tip.hide(); return; }
      setCur(m);
      showTip(event, m);
    });
    scrub.addEventListener('pointerleave', () => { if (!pick) { light(null); tip.hide(); } });
    scrub.addEventListener('click', (event) => {
      const m = monthAt(d3.pointer(event, svg.node())[0]);
      if (!m || !m.ids.length) { close(); return; }
      pin(m, null);
    });
    scrub.addEventListener('focus', () => {
      if (scrub.matches(':focus-visible') || !cur) { const m = cur && cur.ids.length ? cur : active[active.length - 1]; setCur(m); light(m); showTip(at(m), m); }
    });
    scrub.addEventListener('blur', () => { if (!pick) { light(null); tip.hide(); } });
    scrub.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12, Home: -Infinity, End: Infinity }[event.key];
      if (step != null) {
        event.preventDefault();
        if (pick) close();
        let k = cur && cur.ids.length ? active.indexOf(cur) : active.length - 1;
        if (Math.abs(step) === 12) {
          // a year on: the active month nearest the same month a year earlier or later
          const target = +d3.utcMonth.offset(active[k].t, step);
          k = d3.minIndex(active, (m) => Math.abs(+m.t - target));
        } else k = Math.max(0, Math.min(active.length - 1, k + step));
        const m = active[k]; setCur(m); light(m); showTip(at(m), m);
      } else if ((event.key === 'Enter' || event.key === ' ') && cur && cur.ids.length) {
        event.preventDefault(); pin(cur, 'first');
      } else if (event.key === 'Escape') { close(); tip.hide(); }
    });
    // a click or tap anywhere outside the chart closes the list (one listener per chart, kept across redraws)
    if (!el._piSpecOutside) {
      el._piSpecOutside = true;
      document.addEventListener('pointerdown', (e) => { if (el._piSpecClose && !el.contains(e.target)) el._piSpecClose(); });
    }
  });
})();
