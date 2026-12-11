// Shared data model + side drawer for the drawer variants.
// Needs data.js, shell.js and coding.js loaded first.
(function () {
  var C = window.Courses, K = window.CODING_DATA, esc = C.esc;
  var KINDS = [
    { id: 'badge', one: 'badge', many: 'badges', title: 'Badges', cls: 'b' },
    { id: 'certificate', one: 'certificate', many: 'certificates', title: 'Certificates', cls: 'c' },
    { id: 'completed', one: 'completed course', many: 'completed courses', title: 'Completed courses', cls: 'd' }
  ];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var ARROW = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var OUT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';

  var sources = C.data.academies.map(function (a) {
    var it = C.items(a.id);
    return { id: a.id, name: a.name, short: a.short, group: 'learn', items: it, stats: C.stats(it), verified: a.verified };
  }).concat(K.platforms.map(function (p) {
    return { id: p.id, name: p.name, short: p.short, group: 'code', items: p.items, stats: C.stats(p.items), metrics: p.metrics, difficulty: p.difficulty, starList: p.stars, profile: p.profile, sample: p.sample };
  }));
  function source(id) { return sources.filter(function (s) { return s.id === id; })[0]; }
  function group(g) { return sources.filter(function (s) { return s.group === g; }); }

  function mark(id, size) {
    var html;
    if (id === 'leet') html = '<span class="mark leet" aria-hidden="true">L</span>';
    else if (id === 'hr') html = '<span class="mark hr" aria-hidden="true">HR</span>';
    else if (id === 'gfg') html = '<span class="mark gfg" aria-hidden="true">GfG</span>';
    else html = C.mark(id);
    return size ? html.replace('class="mark ', 'class="mark ' + size + ' ') : html;
  }
  function plural(n, k) { return n + ' ' + (n === 1 ? k.one : k.many); }
  function kind(id) { return KINDS.filter(function (k) { return k.id === id; })[0]; }
  function when(iso) { if (!iso) return ''; var p = iso.split('-'); return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0]; }

  // "19 badges · 4 completed courses"
  function summary(s) {
    return KINDS.filter(function (k) { return count(s.items, k.id); })
      .map(function (k) { return plural(count(s.items, k.id), k); }).join(' · ');
  }
  function count(list, kindId) { return list.filter(function (i) { return i.kind === kindId; }).length; }
  function mixBar(list) {
    var n = list.length || 1;
    return '<span class="mix" aria-hidden="true">' + KINDS.map(function (k) {
      var c = count(list, k.id); return c ? '<i class="' + k.cls + '" style="width:' + (c / n * 100) + '%"></i>' : '';
    }).join('') + '</span>';
  }
  function diffBar(d) {
    var n = d.easy + d.medium + d.hard;
    return '<span class="mix" aria-hidden="true"><i class="e" style="width:' + d.easy / n * 100 + '%"></i><i class="m" style="width:' + d.medium / n * 100 + '%"></i><i class="h" style="width:' + d.hard / n * 100 + '%"></i></span>' +
      '<span class="legend"><span class="e">Easy ' + d.easy + '</span><span class="m">Medium ' + d.medium + '</span><span class="h">Hard ' + d.hard + '</span></span>';
  }
  function row(item, s) {
    var href = item.href || (s && s.profile);
    var date = item.completedOn ? '<time class="when" datetime="' + esc(item.completedOn) + '">' + esc(when(item.completedOn)) + '</time>' : '';
    var inner = '<span class="course-title">' + esc(item.title) + '</span>' + date + '<span class="pill ' + item.kind + '">' + esc(item.label) + '</span>';
    return href
      ? '<a class="course" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + inner + '<span class="ext">' + OUT + '</span></a>'
      : '<div class="course static">' + inner + '</div>';
  }

  // ---------- Drawer ----------
  var dlg = document.createElement('dialog');
  dlg.className = 'drawer';
  dlg.setAttribute('aria-labelledby', 'dTitle');
  document.body.appendChild(dlg);
  var opener = null, state = null;

  function chipsHtml(opts, active) {
    if (opts.length < 3) return '';
    return '<div class="chips" role="group" aria-label="Filter">' + opts.map(function (o) {
      return '<button type="button" data-chip="' + esc(o.id) + '" aria-pressed="' + (o.id === active) + '">' + esc(o.label) + ' <b>' + o.n + '</b></button>';
    }).join('') + '</div>';
  }

  function renderSource(s, filter) {
    var opts = [{ id: 'all', label: 'All', n: s.items.length }].concat(KINDS.map(function (k) {
      return { id: k.id, label: k.title, n: count(s.items, k.id) };
    }).filter(function (o) { return o.n; }));
    var list = s.items.filter(function (i) { return filter === 'all' || i.kind === filter; });
    var extra = '';
    if (s.group === 'code') {
      extra += '<div class="metrics">' + s.metrics.map(function (m) { return '<div><b>' + esc(m.value) + '</b><span>' + esc(m.label) + '</span></div>'; }).join('') + '</div>';
      if (s.difficulty) extra += '<div class="diff">' + diffBar(s.difficulty) + '</div>';
      if (s.starList) extra += '<div class="stars">' + s.starList.map(function (x) {
        return '<div>' + esc(x.skill) + '<span aria-label="' + x.stars + ' of 5 stars">' + '★'.repeat(x.stars) + '<i>' + '★'.repeat(5 - x.stars) + '</i></span></div>';
      }).join('') + '</div>';
    }
    var up = C.data.upNext && C.data.upNext.academy === s.id ? '<p class="tile-sub" style="margin-top:12px">Up next · ' + esc(C.data.upNext.title) + '</p>' : '';
    var profile = s.group === 'code'
      ? (s.profile ? '<a class="d-link" href="' + esc(s.profile) + '" target="_blank" rel="noopener noreferrer">View ' + esc(s.short) + ' profile ' + OUT + '</a>'
                   : '<span class="d-link" aria-disabled="true">Profile link needed</span>')
      : '';
    var head = '<div class="d-top">' + mark(s.id, 'lg') + '<div class="d-title"><h2 id="dTitle">' + esc(s.name) + '</h2><p>' + esc(summary(s)) + '</p></div>' + closeBtn() + '</div>' +
      ((profile || s.sample) ? '<div class="d-actions">' + profile + (s.sample ? '<span class="sample-tag">Sample data</span>' : '') + '</div>' : '') +
      extra + up + chipsHtml(opts, filter);
    var body = list.length ? list.map(function (i) { return row(i, s); }).join('') : '<p class="d-empty">Nothing here yet.</p>';
    return { head: head, body: body };
  }

  // Everything of one kind (or one group), grouped by issuer
  function renderCollection(spec, filter) {
    var pool = spec.group ? group(spec.group) : sources;
    var k = spec.kind && kind(spec.kind);
    var withItems = pool.map(function (s) {
      return { s: s, items: s.items.filter(function (i) { return !k || i.kind === k.id; }) };
    }).filter(function (g) { return g.items.length || spec.group; });
    var total = withItems.reduce(function (n, g) { return n + g.items.length; }, 0);
    var opts = [{ id: 'all', label: 'All', n: total }].concat(withItems.map(function (g) { return { id: g.s.id, label: g.s.short, n: g.items.length }; }));
    var title = k ? k.title : spec.title;
    var sub = k ? total + ' across ' + withItems.length + ' platforms' : spec.sub;
    var head = '<div class="d-top"><div class="d-title"><h2 id="dTitle">' + esc(title) + '</h2><p>' + esc(sub) + '</p></div>' + closeBtn() + '</div>' + chipsHtml(opts, filter);
    var body = withItems.filter(function (g) { return filter === 'all' || g.s.id === filter; }).map(function (g) {
      var stat = g.s.metrics ? '<p class="tile-sub">' + g.s.metrics.map(function (m) { return esc(m.label) + ' ' + esc(m.value); }).join(' · ') +
        (g.s.profile ? ' · <a href="' + esc(g.s.profile) + '" target="_blank" rel="noopener noreferrer">Profile</a>' : '') + '</p>' : '';
      return '<h3>' + mark(g.s.id, 'sm') + esc(g.s.name) + (g.s.sample ? ' <span class="sample-tag">Sample</span>' : '') + '</h3>' + stat +
        (g.items.length ? g.items.map(function (i) { return row(i, g.s); }).join('') : '<p class="d-empty">Nothing yet.</p>');
    }).join('');
    return { head: head, body: body };
  }

  function closeBtn() {
    return '<button class="d-close" type="button" data-close aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  }

  function paint(keepFocus) {
    var r = state.source ? renderSource(source(state.source), state.filter) : renderCollection(state, state.filter);
    dlg.innerHTML = '<div class="d-head">' + r.head + '</div><div class="d-body">' + r.body + '</div>';
    if (keepFocus) { var b = dlg.querySelector('[data-chip="' + keepFocus + '"]'); if (b) b.focus(); }
  }

  function open(spec, from) {
    opener = from || document.activeElement;
    state = Object.assign({ filter: 'all' }, spec);
    paint();
    if (!dlg.open) {
      dlg.showModal();
      document.documentElement.style.overflow = 'hidden';
      requestAnimationFrame(function () { requestAnimationFrame(function () { dlg.classList.add('in'); }); });
    }
    dlg.querySelector('.d-close').focus();
  }
  function close() {
    if (!dlg.open) return;
    dlg.classList.remove('in');
    var done = function () { dlg.close(); document.documentElement.style.overflow = ''; if (opener) opener.focus(); };
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) done(); else setTimeout(done, 300);
  }

  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  dlg.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) return close();
    var chip = e.target.closest('[data-chip]');
    if (chip) { state.filter = chip.getAttribute('data-chip'); return paint(state.filter); }
    if (e.target === dlg) { // click landed on the backdrop
      var r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    }
  });
  // Any element with data-open="source:id" | "kind:badge" | "group:code"
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open]');
    if (!t) return;
    var v = t.getAttribute('data-open').split(':');
    var spec = {};
    spec[v[0]] = v[1];
    if (v[0] === 'group') { spec.title = t.getAttribute('data-title'); spec.sub = t.getAttribute('data-sub'); }
    open(spec, t);
  });

  window.Drawer = { sources: sources, source: source, group: group, mark: mark, summary: summary, mixBar: mixBar, diffBar: diffBar, count: count, kinds: KINDS, plural: plural, open: open, close: close, ARROW: ARROW };
})();
