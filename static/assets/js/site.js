/* Dior Braid Studio — site behaviour */
(function () {
  'use strict';
  var d = document, body = d.body, L = body.getAttribute('data-lang') || 'fr';

  // language: remember choice (Netlify reads nf_lang for "/")
  function setLang(l) { try { d.cookie = 'nf_lang=' + l + ';path=/;max-age=31536000;SameSite=Lax'; } catch (e) {} }
  setLang(L);
  d.querySelectorAll('a[data-lang]').forEach(function (a) {
    a.addEventListener('click', function () {
      setLang(a.getAttribute('data-lang'));
      if (location.search && a.href.indexOf('?') < 0) a.href += location.search; // keep booking context
    });
  });

  // drawer
  var drawer = d.getElementById('drawer'), burger = d.querySelector('.burger'), open = false;
  function toggle(o) {
    if (!drawer) return; open = o;
    if (o) { drawer.hidden = false; requestAnimationFrame(function () { drawer.classList.add('open'); }); }
    else { drawer.classList.remove('open'); setTimeout(function () { if (!open) drawer.hidden = true; }, 360); }
    burger && burger.setAttribute('aria-expanded', String(o));
    body.style.overflow = o ? 'hidden' : '';
    var f = o ? drawer.querySelector('.x') : burger; f && f.focus();
  }
  burger && burger.addEventListener('click', function () { toggle(true); });
  drawer && drawer.querySelector('.x').addEventListener('click', function () { toggle(false); });

  // reveal
  var rv = d.querySelectorAll('.rv');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { rootMargin: '0px 0px -6% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // ---------------------------------------------------------------- lightbox
  var lb = d.getElementById('lb'), G = [], gi = 0;
  var gd = d.getElementById('gal-data'); if (gd) { try { G = JSON.parse(gd.textContent); } catch (e) {} }
  function lbShow(i) {
    if (!lb || !G.length) return;
    gi = (i + G.length) % G.length;
    var it = G[gi], img = lb.querySelector('img'), cap = lb.querySelector('figcaption');
    img.classList.add('swap');
    setTimeout(function () {
      img.onload = function () { img.classList.remove('swap'); };
      img.src = it.src; img.alt = it.alt || '';
      if (img.complete) img.classList.remove('swap');
      cap.textContent = it.cap || '';
      if (it.cat || it.insp) { var s = d.createElement('small'); s.textContent = [it.cat, it.insp ? (L === 'fr' ? 'Image d’inspiration' : 'Inspiration image') : ''].filter(Boolean).join(' · '); cap.appendChild(s); }
      lb.querySelector('.count').textContent = (gi + 1) + ' / ' + G.length;
    }, 120);
  }
  var lastFocus = null;
  function lbOpen(i) { lastFocus = d.activeElement; lb.hidden = false; requestAnimationFrame(function () { lb.classList.add('open'); }); body.style.overflow = 'hidden'; lbShow(i); lb.querySelector('.lb-x').focus(); }
  function lbClose() { lb.classList.remove('open'); setTimeout(function () { lb.hidden = true; }, 360); body.style.overflow = ''; lastFocus && lastFocus.focus(); }
  if (lb) {
    d.querySelectorAll('[data-lb]').forEach(function (b) { b.addEventListener('click', function () { lbOpen(+b.getAttribute('data-lb')); }); });
    lb.querySelector('.lb-x').addEventListener('click', lbClose);
    lb.querySelector('.lb-p').addEventListener('click', function () { lbShow(gi - 1); });
    lb.querySelector('.lb-n').addEventListener('click', function () { lbShow(gi + 1); });
    lb.addEventListener('click', function (ev) { if (ev.target === lb) lbClose(); });
    var sx = null;
    lb.addEventListener('touchstart', function (ev) { sx = ev.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (ev) { if (sx === null) return; var dx = ev.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) lbShow(gi + (dx < 0 ? 1 : -1)); sx = null; });
  }
  d.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { if (lb && !lb.hidden) lbClose(); else if (open) toggle(false); }
    if (lb && !lb.hidden) { if (ev.key === 'ArrowRight') lbShow(gi + 1); if (ev.key === 'ArrowLeft') lbShow(gi - 1); }
  });

  // gallery filters + mobile counter
  var gal = d.getElementById('gallery');
  if (gal) {
    var items = [].slice.call(gal.querySelectorAll('.g-item')), cnt = d.getElementById('g-count');
    var count = function () {
      var vis = items.filter(function (x) { return !x.hidden; });
      if (!cnt) return;
      var w = gal.getBoundingClientRect().left, idx = 0, best = 1e9;
      vis.forEach(function (x, i) { var dx = Math.abs(x.getBoundingClientRect().left - w - 16); if (dx < best) { best = dx; idx = i; } });
      cnt.textContent = vis.length ? (idx + 1) + ' / ' + vis.length : '';
    };
    d.querySelectorAll('.filters button').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-f');
        d.querySelectorAll('.filters button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        items.forEach(function (it) { it.hidden = !(f === 'all' || it.getAttribute('data-c') === f); });
        gal.scrollLeft = 0; count();
      });
    });
    gal.addEventListener('scroll', function () { window.requestAnimationFrame(count); }, { passive: true });
    count();
  }

  // ---------------------------------------------------------------- helpers
  function esc(s) { var x = d.createElement('div'); x.textContent = s == null ? '' : String(s); return x.innerHTML; }
  function money(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v), s = n % 1 ? n.toFixed(2) : String(Math.round(n));
    s = s.replace(/\B(?=(\d{3})+(?!\d))/g, L === 'fr' ? ' ' : ',');
    return L === 'fr' ? s.replace('.', ',') + ' $' : '$' + s;
  }
  function dur(m) {
    if (!m) return null; m = +m; var h = Math.floor(m / 60), mi = m % 60;
    return L === 'fr' ? ((h ? h + ' h' : '') + (mi ? (h ? ' ' + (mi < 10 ? '0' : '') + mi : mi + ' min') : '')) : ((h ? h + 'h' : '') + (mi ? (h ? ' ' : '') + mi + ' min' : ''));
  }

  // ---------------------------------------------------------------- estimator (services page)
  var est = d.getElementById('est'), sd = d.getElementById('svc-data');
  if (est && sd) {
    var SV = JSON.parse(sd.textContent);
    var selS = est.elements.service, selV = est.elements.variation, opts = est.querySelector('.opts');
    var PH = L === 'fr' ? 'Sélectionner un style' : 'Select a style', PP = L === 'fr' ? 'Sur devis' : 'Price upon consultation', DP = L === 'fr' ? 'Durée à confirmer' : 'Duration to be confirmed';
    var estUpd = function () {
      var s = SV.filter(function (x) { return x.id === selS.value; })[0]; if (!s) return;
      var v = s.variations.filter(function (x) { return x.name === selV.value; })[0], p, from, du = v && v.dur ? v.dur : s.dur;
      if (v) { p = v.price; from = !!v.from; }
      else {
        var ps = s.variations.filter(function (x) { return x.price != null && x.price !== ''; }).map(function (x) { return +x.price; });
        p = ps.length ? Math.min.apply(null, ps) : s.price; from = true;
      }
      var add = 0;
      [].forEach.call(opts.querySelectorAll('input:checked'), function (c) { var a = s.addons.filter(function (x) { return x.name === c.value; })[0]; if (a && a.price != null && a.price !== '') add += +a.price; });
      d.getElementById('est-price').textContent = p != null && p !== '' ? (from ? (L === 'fr' ? 'À partir de ' : 'From ') : '') + money(+p + add) : PP;
      d.getElementById('est-dur').textContent = dur(du) || DP;
    };
    var fillEst = function () {
      var s = SV.filter(function (x) { return x.id === selS.value; })[0]; if (!s) return;
      selV.innerHTML = '<option value="">' + esc(PH) + '</option>' + s.variations.map(function (v) { return '<option>' + esc(v.name) + '</option>'; }).join('');
      opts.innerHTML = s.addons.length ? s.addons.map(function (a) { return '<label><input type="checkbox" name="addons" value="' + esc(a.name) + '"> ' + esc(a.label || a.name) + (money(a.price) ? ' <small>+' + esc(money(a.price)) + '</small>' : '') + '</label>'; }).join('') : '<span class="hint">—</span>';
      est.querySelector('select[name=length]').disabled = !s.lengths;
      estUpd();
    };
    selS.addEventListener('change', fillEst); selV.addEventListener('change', estUpd); opts.addEventListener('change', estUpd);
    fillEst();
  }

  // ---------------------------------------------------------------- booking
  var form = d.getElementById('bk');
  if (!form) return;
  var cfg = JSON.parse(d.getElementById('bk-cfg').textContent), T = cfg.t;
  var MAX = 8 * 1024 * 1024, mode = 'preference', av = null, calMonth = null, slotDate = '', slotTime = '';
  var q = new URLSearchParams(location.search);

  function $(n) { return form.elements[n]; }
  function val(n) {
    var r = form.querySelector('input[name="' + n + '"]:checked'); if (r) return r.value;
    var el = form.elements[n]; if (!el || !el.tagName || el.type === 'radio' || el.type === 'checkbox') return '';
    return (el.value || '').trim();
  }
  function checked(n) { return [].slice.call(form.querySelectorAll('input[name="' + n + '"]:checked')).map(function (x) { return x.value; }); }
  function need() { var r = form.querySelector('input[name="service"]:checked'); return r ? r.getAttribute('data-need') || '' : ''; }
  /* microlocs: "retie" and "installation" are two choices of the same service; each shows only its own options */
  function shown(s) { var n = need(); return n ? s.variations.filter(function (v) { return v.need === n || (n === 'install' && v.need === 'consult'); }) : s.variations; }
  function svc() { var r = form.querySelector('input[name="service"]:checked'); return r ? cfg.services.filter(function (s) { return s.id === r.getAttribute('data-id'); })[0] : null; }
  function baseVariation(s) { var v = val('variation'); return s && v ? s.variations.filter(function (x) { return x.name === v; })[0] || null : null; }
  /* "Retie — 8 weeks" (and later): the client picks the number of weeks and the price/duration are computed (+step per week). */
  function variation(s) {
    var v = baseVariation(s), pw = v && v.per_week, w = pw && +(form.elements.weeks && form.elements.weeks.value);
    if (!pw || !w) return v;
    return { name: pw.label.replace('{n}', w), price: pw.price + (w - pw.after) * pw.step, dur: pw.dur + (w - pw.after) * pw.dur_step, from: w >= pw.max };
  }
  function syncWeeks(s, pre) {
    var v = baseVariation(s), pw = v && v.per_week, wrap = d.getElementById('weeks-wrap'), sel = d.getElementById('f-weeks');
    if (!wrap) return;
    wrap.hidden = !pw;
    if (!pw) { sel.innerHTML = ''; return; }
    if (sel.getAttribute('data-for') !== v.name) {
      var h = '';
      for (var w = pw.after; w <= pw.max; w++) h += '<option value="' + w + '">' + w + (w >= pw.max ? '+' : '') + ' · ' + (w >= pw.max ? T.from + ' ' : '') + money(pw.price + (w - pw.after) * pw.step) + '</option>';
      sel.innerHTML = h; sel.setAttribute('data-for', v.name);
    }
    if (pre) sel.value = String(Math.min(pw.max, Math.max(pw.after, +pre)));
  }

  function renderOptions(pre) {
    var s = svc(), vc = d.getElementById('var-choices'), ac = d.getElementById('addon-choices'), an = d.getElementById('addon-none');
    if (!s) return;
    var tile = function (v) {
      var extra = [v.price != null && v.price !== '' ? (v.from ? T.from + ' ' : '') + money(v.price) + (v.step_txt || '') : T.price_pending, dur(v.dur)].filter(Boolean).join(' · ');
      return '<label class="vt' + (v.img ? '' : ' noimg') + '"><input type="radio" name="variation" value="' + esc(v.name) + '"><span class="vt-c">' +
        (v.img ? '<img src="' + esc(v.img) + '" alt="" loading="lazy" width="300" height="400">' : '<span class="vt-mono" aria-hidden="true">D</span>') +
        '<span class="vt-t"><b>' + esc(v.name) + '</b><i>' + esc(extra) + '</i></span></span></label>';
    };
    var list = shown(s), withImg = list.filter(function (v) { return v.img; }), noImg = list.filter(function (v) { return !v.img; });
    if (need() === 'install') { withImg = []; noImg = list; } // consultation first
    ['retie', 'install'].forEach(function (n) { var el = d.getElementById('need-' + n); if (el) el.hidden = need() !== n; });
    vc.innerHTML = s.variations.length ? withImg.concat(noImg).map(tile).join('') : '<span class="hint">' + esc(T.variation_none) + '</span>';
    var vh = d.getElementById('var-hint'); if (vh) vh.hidden = !s.variations.length;
    ac.innerHTML = s.addons.map(function (a) { return '<label><input type="checkbox" name="addons" value="' + esc(a.name) + '"><span>' + esc((a.label || a.name) + (money(a.price) ? ' · +' + money(a.price) : '')) + '</span></label>'; }).join('');
    an.hidden = !!s.addons.length;
    d.getElementById('len-wrap').hidden = !s.lengths; d.getElementById('size-wrap').hidden = !s.sizes;
    if (!s.lengths) form.querySelectorAll('input[name=length]').forEach(function (x) { x.checked = false; });
    if (!s.sizes) form.querySelectorAll('input[name=size]').forEach(function (x) { x.checked = false; });
    if (list.length === 1) form.querySelector('input[name=variation]').checked = true;
    syncWeeks(s);
    if (pre) {
      if (pre.variation) form.querySelectorAll('input[name=variation]').forEach(function (x) { if (x.value === pre.variation) x.checked = true; });
      syncWeeks(s, pre.weeks);
      (pre.addons || []).forEach(function (a) { form.querySelectorAll('input[name=addons]').forEach(function (x) { if (x.value === a) x.checked = true; }); });
    }
  }

  // ---- availability (genuine slots only when Dior has set her hours; otherwise a preference)
  function loadAvailability() {
    var s = svc(), sub = d.getElementById('date-sub');
    slotDate = ''; slotTime = ''; $('date').value = ''; $('time').value = '';
    var pf = d.getElementById('pick-first');
    if (!s) { pf.hidden = false; d.getElementById('slots').hidden = true; d.getElementById('pref').hidden = true; return; }
    pf.hidden = true;
    sub.textContent = T.loading;
    fetch('/api/availability?service=' + encodeURIComponent(s.id) + '&variation=' + encodeURIComponent((variation(s) || {}).name || val('variation')) + '&days=92', { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (data) { av = data; mode = data.mode === 'slots' ? 'slots' : 'preference'; showMode(); })
      .catch(function () { av = null; mode = 'preference'; showMode(); });
  }
  function showMode() {
    var sub = d.getElementById('date-sub');
    d.getElementById('slots').hidden = mode !== 'slots';
    d.getElementById('pref').hidden = mode === 'slots';
    if (mode === 'slots') {
      sub.textContent = av.duration_known ? (L === 'fr' ? 'Disponibilités en temps réel' : 'Live availability') : T.consult_only;
      var first = Object.keys(av.days)[0];
      calMonth = first ? first.slice(0, 7) : new Date().toISOString().slice(0, 7);
      drawCal(); drawTimes();
    } else sub.textContent = L === 'fr' ? 'Votre date et moment préférés' : 'Your preferred date and time of day';
    render();
  }
  function drawCal() {
    var grid = d.getElementById('cal-grid'), y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) - 1;
    d.getElementById('cal-title').textContent = cfg.months[m] + ' ' + y;
    var first = new Date(Date.UTC(y, m, 1)), startDow = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    var html = cfg.dows.map(function (x) { return '<span class="dow">' + esc(x) + '</span>'; }).join('');
    for (var i = 0; i < startDow; i++) html += '<span></span>';
    for (var dd = 1; dd <= days; dd++) {
      var ds = calMonth + '-' + (dd < 10 ? '0' : '') + dd, has = av.days[ds];
      html += '<button type="button" data-d="' + ds + '" class="' + (has ? 'av' : '') + (ds === slotDate ? ' sel' : '') + '"' + (has ? '' : ' disabled') + ' aria-label="' + ds + '">' + dd + '</button>';
    }
    grid.innerHTML = html;
    var keys = Object.keys(av.days);
    d.querySelector('.cal-nav[data-m="-1"]').disabled = !keys.some(function (k) { return k < calMonth + '-01'; });
    d.querySelector('.cal-nav[data-m="1"]').disabled = !keys.some(function (k) { return k > calMonth + '-31'; });
  }
  function drawTimes() {
    var box = d.getElementById('times'), list = av.days[slotDate] || [];
    d.getElementById('times-title').textContent = slotDate ? T.pick_time : T.pick_day;
    if (!Object.keys(av.days).some(function (k) { return k.slice(0, 7) === calMonth; })) { box.innerHTML = '<p class="cal-empty">' + esc(T.no_slots) + '</p>'; return; }
    box.innerHTML = list.map(function (tm) { return '<button type="button" data-t="' + tm + '" aria-pressed="' + (tm === slotTime) + '">' + (L === 'fr' ? tm.replace(':', ' h ') : tm) + '</button>'; }).join('');
  }
  d.querySelectorAll('.cal-nav').forEach(function (b) {
    b.addEventListener('click', function () {
      var y = +calMonth.slice(0, 4), m = +calMonth.slice(5, 7) - 1 + (+b.getAttribute('data-m'));
      calMonth = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); drawCal(); drawTimes();
    });
  });
  d.getElementById('cal-grid').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-d]'); if (!b || b.disabled) return;
    slotDate = b.getAttribute('data-d'); slotTime = ''; drawCal(); drawTimes(); syncSlot();
  });
  d.getElementById('times').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-t]'); if (!b) return;
    slotTime = b.getAttribute('data-t'); drawTimes(); syncSlot(); err('slot', '');
  });
  function syncSlot() { $('date').value = slotDate; $('time').value = slotTime; render(); }

  // ---- summary
  function dateText() {
    var ds = mode === 'slots' ? slotDate : d.getElementById('f-date').value, tm = mode === 'slots' ? slotTime : val('time_pref'), out = '';
    if (ds) { try { out = new Date(ds + 'T12:00:00').toLocaleDateString(L === 'fr' ? 'fr-CA' : 'en-CA', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { out = ds; } }
    if (tm) out = (out ? out + ' — ' : '') + (mode === 'slots' && L === 'fr' ? tm.replace(':', ' h ') : tm);
    return out;
  }
  function estimate() {
    var s = svc(); if (!s) return null;
    var v = variation(s), base = v && v.price != null ? v.price : s.price, du = v && v.dur ? v.dur : s.dur, add = 0;
    checked('addons').forEach(function (n) { var a = s.addons.filter(function (x) { return x.name === n; })[0]; if (a && a.price != null && a.price !== '') add += +a.price; });
    return { price: base != null && base !== '' ? +base + add : null, dur: du, from: !v || !!v.from };
  }
  function priceText(e1) { return e1 && e1.price != null ? (e1.from ? T.from + ' ' : '') + money(e1.price) : T.price_pending; }
  function setRow(k, v) { var r = d.querySelector('[data-row="' + k + '"] dd'); if (r) r.textContent = v || '—'; }
  function summaryText() {
    var lines = [T.status_request, ''], s = svc(), v = variation(s), e1 = estimate();
    [[T.summary_service, s && s.name], [T.summary_variation, v && v.name], [T.summary_style, val('style')], [T.summary_length, val('length')], [T.summary_size, val('size')],
     [T.summary_addons, checked('addons').join(', ')], [T.summary_date, dateText()]].forEach(function (r) { if (r[1]) lines.push(r[0] + ': ' + r[1]); });
    if (e1) lines.push((L === 'fr' ? 'Tarif' : 'Price') + ': ' + priceText(e1));
    lines.push('', T.name_label + ': ' + val('name'), T.phone_label + ': ' + val('phone'), T.email_label + ': ' + val('email'));
    if (val('notes')) lines.push('', T.notes_label + ': ' + val('notes'));
    return lines.join('\n');
  }
  var mb = d.getElementById('mbar');
  function nextStep() { if (!svc()) return 's1'; if (mode === 'slots' && (!slotDate || !slotTime)) return 's3'; if (!val('name') || (!val('phone') && !val('email')) || !$('consent').checked) return 's4'; return null; }
  function render() {
    var s = svc(), v = variation(s), e1 = estimate();
    setRow('service', s ? s.name : ''); setRow('style', v ? v.name : (val('style') ? val('style').slice(0, 40) : ''));
    setRow('length', [val('length'), val('size')].filter(Boolean).join(' · ')); setRow('options', checked('addons').join(', ')); setRow('date', dateText());
    d.getElementById('sum-price').textContent = priceText(e1);
    d.getElementById('sum-dur').textContent = (e1 && dur(e1.dur)) || T.duration_pending;
    var rs = d.getElementById('recap-svc');
    if (rs) {
      rs.textContent = s ? s.name + (v ? ' — ' + v.name : '') + (checked('addons').length ? ' + ' + checked('addons').join(', ') : '') : '—';
      d.getElementById('recap-date').textContent = dateText() || '—';
      d.getElementById('recap-price').textContent = s ? priceText(e1) + (e1 && dur(e1.dur) ? ' · ' + dur(e1.dur) : '') : '—';
      d.getElementById('by-text2').href = 'sms:' + cfg.sms + '?&body=' + encodeURIComponent(summaryText());
    }
    d.getElementById('by-mail').href = 'sms:' + cfg.sms + '?&body=' + encodeURIComponent(summaryText());
    if (mb) {
      d.getElementById('mbar-t').textContent = s ? s.name + ' · ' + priceText(e1) : T.mobile_choose;
      d.getElementById('mbar-b').textContent = nextStep() ? T.continue : T.send_short;
    }
  }

  // ---- validation
  function err(id, msg) { var el = d.getElementById('e-' + id); if (el) el.textContent = msg || ''; }
  function validate() {
    var bad = null;
    function fail(step, id, msg) { err(id, msg); if (!bad) bad = step; }
    if (!svc()) fail('s1', 'service', T.err_service); else err('service', '');
    var f = $('inspiration').files[0];
    if (f && f.size > MAX) fail('s2', 'photo', T.err_photo); else err('photo', '');
    if (mode === 'slots' && (!slotDate || !slotTime)) fail('s3', 'slot', T.err_slot); else if (mode === 'slots') err('slot', '');
    var name = val('name'), ph = val('phone'), em = val('email');
    var phOk = ph.replace(/\D/g, '').length >= 10, emOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em);
    if (name.length < 2) { fail('s4', 'name', T.err_name); $('name').setAttribute('aria-invalid', 'true'); } else { err('name', ''); $('name').removeAttribute('aria-invalid'); }
    if ((!ph && !em) || (ph && !phOk) || (em && !emOk)) fail('s4', 'contact', T.err_contact); else err('contact', '');
    if (!$('consent').checked) fail('s4', 'consent', T.err_consent); else err('consent', '');
    return bad;
  }
  var tried = false;

  if (mb) {
    var sumEl = d.querySelector('.summary');
    var s5 = d.getElementById('s5'), vis = function () { var r = form.getBoundingClientRect(), sr = sumEl.getBoundingClientRect(), fr = s5 ? s5.getBoundingClientRect().top : 1e9; mb.classList.toggle('show', !form.hidden && r.top < window.innerHeight * .6 && sr.top > window.innerHeight * .85 && fr > window.innerHeight * .92); };
    window.addEventListener('scroll', vis, { passive: true }); vis();
    d.getElementById('mbar-b').addEventListener('click', function () {
      var n = nextStep();
      if (!n) { if (form.requestSubmit) form.requestSubmit(); else d.getElementById('send').click(); return; }
      d.getElementById(n).scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  form.addEventListener('change', function (ev) {
    if (ev.target.name === 'service') { renderOptions(); loadAvailability(); setTimeout(function () { var s2 = d.getElementById('s2'); if (s2) s2.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); }
    else if (ev.target.name === 'variation') { syncWeeks(svc()); if (mode === 'slots') loadAvailability(); }
    else if (ev.target.name === 'weeks' && mode === 'slots') loadAvailability();
    render(); if (tried) validate();
  });
  form.addEventListener('input', function () { render(); if (tried) validate(); });
  var fp = $('inspiration'), fn = d.getElementById('f-photo-name'), fn0 = fn ? fn.textContent : '';
  fp && fn && fp.addEventListener('change', function () { fn.textContent = fp.files[0] ? fp.files[0].name : fn0; });

  var nsw = d.getElementById('need-switch');
  if (nsw) nsw.addEventListener('click', function () { var v = svc().variations.filter(function (x) { return x.need === 'consult'; })[0], r = v && [].filter.call(form.querySelectorAll('input[name=variation]'), function (x) { return x.value === v.name; })[0]; if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); r.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });

  // prefill from estimator / "book this service" links
  var qs = q.get('service');
  if (qs) {
    var sid = qs.replace(/[^a-z-]/g, ''), r0 = form.querySelector('input[name="service"][data-id="' + sid + '"]');
    var qv = (q.get('variation') || '').replace(/^Retie — (.*semaines)$/, 'Resserrage — $1').replace(/^Resserrage — (plus de )?8 semaines( et plus)?$/, 'Resserrage — 8 semaines').replace(/^Retie — (more than )?8 weeks( or more)?$/, 'Retie — 8 weeks'), qn = (q.get('need') || '').replace(/[^a-z]/g, '').replace('transfer', 'retie'); // links sent before Dec 2026 say "Retie"
    if (r0 && r0.hasAttribute('data-need')) {
      var sv0 = cfg.services.filter(function (s) { return s.id === sid; })[0];
      var hit = sv0.variations.filter(function (v) { return qv ? v.name === qv : (q.get('w') && v.need === 'retie' && String(v.weeks) === q.get('w')); })[0];
      if (hit) { qv = hit.name; qn = hit.need === 'consult' ? 'install' : hit.need; }
      r0 = form.querySelector('input[data-need="' + qn + '"]'); // no precise choice in the link: let her pick
    }
    if (r0) {
      r0.checked = true;
      renderOptions({ variation: qv, addons: q.getAll('addons'), weeks: q.get('weeks') });
      if (q.get('length')) form.querySelectorAll('input[name=length]').forEach(function (x) { if (x.value === q.get('length')) x.checked = true; });
      loadAvailability();
    }
  } else loadAvailability.call(null);
  render();

  // ---- submit: booking API first (server-side availability + double-booking protection), then Netlify Form (notification + photo)
  var sending = false;
  function newKey() { var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return [].map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  var reqKey = newKey(); // one key per filled-in form: a double tap or retry never creates a second request
  form.addEventListener('change', function (ev) { if (!sending && ev.target.name !== 'consent') reqKey = newKey(); });
  // inspiration photo: resized in the browser (max 1600 px, JPEG) and stored privately with the request
  function photoData(file) {
    return new Promise(function (res) {
      if (!file) return res('');
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = d.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        try { res(c.toDataURL('image/jpeg', 0.82)); } catch (e) { res(''); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); res(''); };
      img.src = url;
    });
  }
  // ---- submit -------------------------------------------------------------------------------
  // Order: 1) booking API (saves the request; idempotent per request_key), 2) Netlify Form copy in the
  // background (e-mail notification). Success is shown only once a save is confirmed.
  var BTNS = ['send', 'send2'].map(function (id) { return d.getElementById(id); }).filter(Boolean), LABELS = BTNS.map(function (b) { return b.innerHTML; });
  var slowTimer = null;
  function setBusy(on) {
    clearTimeout(slowTimer);
    BTNS.forEach(function (b, i) {
      b.disabled = on; b.setAttribute('aria-busy', on ? 'true' : 'false');
      if (on) { b.innerHTML = '<span class="spin" aria-hidden="true"></span> ' + esc(T.sending); b.classList.add('busy'); } else { b.innerHTML = LABELS[i]; b.classList.remove('busy'); }
    });
    var st = d.getElementById('send-status'); if (st) st.textContent = '';
    if (on) slowTimer = setTimeout(function () { var s2 = d.getElementById('send-status'); if (s2) s2.textContent = T.still_sending; }, 6000);
  }
  function timed(url, opts, ms) {
    var ctl = 'AbortController' in window ? new AbortController() : null, t = setTimeout(function () { ctl && ctl.abort(); }, ms);
    if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
  }
  function firstProblem() { // first required thing still missing, in page order
    var errs = [].slice.call(form.querySelectorAll('.err')).filter(function (e) { return e.textContent.trim(); });
    if (!errs.length) return null;
    var id = errs[0].id.replace('e-', ''), map = { service: 'input[name=service]', photo: '#f-photo', slot: '#s3', name: '#f-name', contact: '#f-phone', consent: '#f-consent' };
    return { box: errs[0].closest('.field') || errs[0].closest('.grp') || errs[0].closest('.step'), focus: form.querySelector(map[id] || '#s1') };
  }
  function goToProblem() {
    var pr = firstProblem(); if (!pr) return;
    pr.box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(function () { try { pr.focus.focus({ preventScroll: true }); } catch (e) {} }, 350);
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault(); tried = true;
    if (sending) return;                       // repeated clicks do nothing while a request is in flight
    if (validate()) { goToProblem(); return; }
    if (mode !== 'slots') { $('date').value = d.getElementById('f-date').value; $('time').value = ''; }
    form.elements.summary.value = summaryText();
    sending = true; setBusy(true); d.getElementById('fail').hidden = true;
    var s = svc(), file = $('inspiration').files[0];
    Promise.race([photoData(file), new Promise(function (r) { setTimeout(function () { r(''); }, 8000); })]).then(function (pd) { submitNow(s, pd); });
  });
  function submitNow(s, pd) {
    var payload = {
      service: s.id, variation: (variation(s) || {}).name || val('variation'), style: val('style'), length: val('length'), size: val('size'), addons: checked('addons'),
      date: mode === 'slots' ? slotDate : d.getElementById('f-date').value, time: mode === 'slots' ? slotTime : '', time_pref: mode === 'slots' ? '' : val('time_pref'),
      name: val('name'), phone: val('phone'), email: val('email'), contact_pref: val('contact_pref'), notes: val('notes'),
      consent: $('consent').checked, newsletter: !!(form.elements.newsletter && form.elements.newsletter.checked), lang: L, photo: !!pd, photo_data: pd || undefined, company: val('company'), request_key: reqKey
    };
    var body = JSON.stringify(payload);
    function finish() { sending = false; setBusy(false); }
    function post(ms) {
      return timed('/api/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body }, ms)
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
        .catch(function () { return { status: 0, j: {} }; });
    }
    function formCopy(status, id) {
      form.elements.booking_status.value = status; form.elements.booking_id.value = id || '';
      var fd = new FormData(form); fd.delete('inspiration'); // the photo is stored privately with the request
      return fd;
    }
    function handle(res, attempt) {
      if (res.status === 200 && res.j && res.j.ok) {
        // saved: confirm right away; the e-mail copy for Dior goes out in the background
        try { fetch(location.pathname, { method: 'POST', body: formCopy(res.j.status, res.j.id), keepalive: true }).catch(function () {}); } catch (e) {}
        finish(); showDone(res.j.status === 'confirmed', res.j.ref); return;
      }
      if (res.status === 409) { finish(); err('slot', T.slot_taken); loadAvailability(); goToProblem(); return; }
      if (res.status === 422) { finish(); validate(); goToProblem(); return; }
      if (res.status === 0 && attempt === 1) {
        // no answer in time: ask again with the SAME key — the server answers with the saved request if
        // the first one went through, so this can never create a second appointment
        return post(10000).then(function (r2) { return handle(r2, 2); });
      }
      // the booking service could not confirm a save: try the backup copy (Netlify Forms keeps it and e-mails Dior)
      return timed(location.pathname, { method: 'POST', body: formCopy('not-stored') }, 10000)
        .then(function (r) { if (!r.ok) throw 0; finish(); showDone(false, ''); })
        .catch(function () { finish(); showFail(); });
    }
    post(15000).then(function (r) { return handle(r, 1); });
  }
  function scrollToEl(el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  function showDone(confirmed, ref) {
    var s = svc(), v = variation(s), e1 = estimate(), box = d.getElementById('done');
    var rows = [[T.summary_service, s ? s.name + (v ? ' — ' + v.name : '') : ''], [T.summary_addons, checked('addons').join(', ')], [T.summary_date, dateText()],
      [L === 'fr' ? 'Tarif' : 'Price', e1 && e1.price != null ? priceText(e1) : ''], [T.ref_short, ref || '']].filter(function (r) { return r[1]; });
    d.getElementById('done-rows').innerHTML = rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('');
    d.getElementById('done-h').textContent = confirmed ? T.done_title_confirmed : T.done_title;
    d.getElementById('done-p').textContent = confirmed ? T.done_text_confirmed : T.done_text;
    d.getElementById('done-k').textContent = confirmed ? T.status_confirmed : T.status_request;
    var stS = d.getElementById('sum-status'); if (stS) stS.textContent = confirmed ? T.status_confirmed : T.status_sent;
    form.hidden = true; d.getElementById('fail').hidden = true; mb && mb.classList.remove('show');
    var side = d.querySelector('.summary .actions'); if (side) side.style.display = 'none';
    box.hidden = false; scrollToEl(box);
  }
  function showFail() {
    var el = d.getElementById('fail');
    d.getElementById('mailto').href = 'sms:' + cfg.sms + '?&body=' + encodeURIComponent(summaryText());
    el.hidden = false; scrollToEl(el); // everything typed stays in the form above
  }
  var retry = d.getElementById('retry');
  retry && retry.addEventListener('click', function () { if (form.requestSubmit) form.requestSubmit(); else BTNS[BTNS.length - 1].click(); });
})();

/* carousel indicators — subtle dots under horizontally scrolling rows */
(function () {
  var d = document;
  d.querySelectorAll('[data-carousel]').forEach(function (row) {
    var kids = Array.prototype.filter.call(row.children, function (c) { return c.offsetParent !== null || true; });
    if (kids.length < 2) return;
    var dots = d.createElement('div'); dots.className = 'dots'; dots.setAttribute('role', 'tablist');
    kids.forEach(function (k, i) {
      var b = d.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', (i + 1) + ' / ' + kids.length);
      b.addEventListener('click', function () { row.scrollTo({ left: k.offsetLeft - row.offsetLeft - (parseFloat(getComputedStyle(row).paddingLeft) || 0), behavior: 'smooth' }); });
      dots.appendChild(b);
    });
    row.insertAdjacentElement('afterend', dots);
    function upd() {
      var scrollable = row.scrollWidth > row.clientWidth + 4;
      dots.hidden = !scrollable;
      if (!scrollable) return;
      var x = row.scrollLeft, best = 0, bd = 1e9;
      kids.forEach(function (k, i) { var dd = Math.abs(k.offsetLeft - row.offsetLeft - x - (parseFloat(getComputedStyle(row).paddingLeft) || 0)); if (dd < bd) { bd = dd; best = i; } });
      if (row.scrollLeft + row.clientWidth >= row.scrollWidth - 4) best = kids.length - 1;
      Array.prototype.forEach.call(dots.children, function (b, i) { b.setAttribute('aria-current', i === best ? 'true' : 'false'); });
    }
    row.addEventListener('scroll', function () { window.requestAnimationFrame(upd); }, { passive: true });
    window.addEventListener('resize', upd); upd();
  });
})();

/* price menu: search, category highlight, retie calculator */
(function () {
  'use strict';
  var d = document, L = d.body.getAttribute('data-lang') || 'fr';
  function money(v) { var n = Math.round(v); return L === 'fr' ? n.toLocaleString('fr-CA').replace(/ | /g, ' ') + ' $' : '$' + n.toLocaleString('en-CA'); }

  // search
  var q = d.getElementById('pm-q');
  if (q) {
    var cats = [].slice.call(d.querySelectorAll('[data-cat]')), none = d.getElementById('pm-none');
    var norm = function (s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
    q.addEventListener('input', function () {
      var t = norm(q.value.trim()), any = false;
      cats.forEach(function (c) {
        var items = c.querySelectorAll('[data-q]'), hit = 0;
        var catText = norm(c.querySelector('h2').textContent);
        items.forEach(function (it) {
          var ok = !t || norm(it.getAttribute('data-q')).indexOf(t) > -1 || catText.indexOf(t) > -1;
          it.style.display = ok ? '' : 'none'; if (ok) hit++;
        });
        var show = !t || hit > 0 || catText.indexOf(t) > -1;
        c.hidden = !show; if (show) any = true;
        c.querySelectorAll('.pm-scale').forEach(function (s) { s.style.display = t ? 'none' : ''; });
      });
      if (none) none.hidden = any;
    });
  }

  // highlight current category in the jump bar
  var jump = d.querySelector('.pm-jump');
  if (jump && 'IntersectionObserver' in window) {
    var links = {}; jump.querySelectorAll('a').forEach(function (a) { links[a.getAttribute('data-jump')] = a; });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var a = links[en.target.id]; if (!a) return;
        jump.querySelectorAll('a.on').forEach(function (x) { x.classList.remove('on'); });
        a.classList.add('on');
        var r = a.offsetLeft - jump.clientWidth / 2 + a.clientWidth / 2; jump.scrollTo({ left: r, behavior: 'smooth' });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    d.querySelectorAll('[data-cat]').forEach(function (c) { io.observe(c); });
  }

  // retie calculator
  d.querySelectorAll('[data-retie]').forEach(function (box) {
    var c; try { c = JSON.parse(box.getAttribute('data-retie')); } catch (e) { return; }
    var r = box.querySelector('input[type=range]'), out = box.querySelector('.rt-w'), price = box.querySelector('.rt-p b'),
        f = box.querySelector('.rt-f'), g = box.querySelector('.rt-loc'), btn = box.querySelector('.btn');
    var pts = c.pts.sort(function (a, b) { return a.w - b.w; }), last = pts[pts.length - 1];
    function calc(w) {
      if (c.from && w > c.from) { // past the threshold: price of the threshold retie + the weekly increment; book the closest retie option
        var at = pts.filter(function (x) { return x.w === c.from; })[0] || last, bk = pts.filter(function (x) { return x.w >= w; })[0] || last;
        return { p: at.p + (w - at.w) * c.extra, base: bk, extra: w - at.w, at: at };
      }
      if (w > last.w) return { p: last.p + (w - last.w) * c.extra, base: last, extra: w - last.w };
      for (var i = 0; i < pts.length; i++) if (w <= pts[i].w) return { p: pts[i].p, base: pts[i], extra: 0 };
      return { p: last.p, base: last, extra: 0 };
    }
    function upd() {
      var w = +r.value, k = calc(w), min = +r.min, max = +r.max;
      out.textContent = w + ' ' + (w > 1 ? c.weeks : c.week);
      price.textContent = money(k.p);
      f.textContent = k.extra ? money((k.at || k.base).p) + ' + ' + k.extra + ' × ' + money(c.extra) : (w < k.base.w ? '≤ ' + k.base.w + ' ' + c.weeks : '');
      r.style.setProperty('--p', ((w - min) / (max - min) * 100) + '%');
      g && g.style.setProperty('--g', (10 + (w - min) / (max - min) * 60) + '%');
      if (btn) btn.href = c.book + encodeURIComponent(c.names[String(k.base.w)] || '') + (k.extra ? '&weeks=' + w : '');
    }
    r.addEventListener('input', upd); upd();
  });
})();

/* mailing list signup ("La liste Dior") */
(function () {
  'use strict';
  var d = document, L = d.body.getAttribute('data-lang') || 'fr';
  var M = L === 'fr'
    ? { ok: 'Merci ! Vous êtes inscrite à la liste Dior.', email: 'Indiquez une adresse courriel valide.', consent: 'Cochez la case pour confirmer votre inscription.', err: 'L’inscription n’a pas fonctionné. Réessayez un peu plus tard.', sending: 'Inscription…' }
    : { ok: 'Thank you! You’re on the Dior list.', email: 'Enter a valid email address.', consent: 'Tick the box to confirm your sign-up.', err: 'Sign-up didn’t work. Please try again a little later.', sending: 'Signing up…' };
  d.querySelectorAll('form[data-nl]').forEach(function (f) {
    var msg = f.querySelector('.nl-msg'), btn = f.querySelector('button'), busy = false;
    function say(t, bad) { msg.textContent = t; msg.classList.toggle('bad', !!bad); }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); if (busy) return;
      var email = (f.elements.email.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say(M.email, true); f.elements.email.focus(); return; }
      if (!f.elements.consent.checked) { say(M.consent, true); return; }
      busy = true; var lab = btn.textContent; btn.disabled = true; btn.textContent = M.sending; say('');
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email, consent: true, lang: L, source: f.getAttribute('data-nl') + ':' + location.pathname, company: f.elements.company.value }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j }; }); })
        .catch(function () { return { s: 0, j: {} }; })
        .then(function (res) {
          busy = false; btn.disabled = false; btn.textContent = lab;
          if (res.s === 200) { f.classList.add('done'); f.elements.email.value = ''; f.elements.consent.checked = false; say(M.ok); }
          else if (res.s === 422) say(res.j.error === 'consent' ? M.consent : M.email, true);
          else say(M.err, true);
        });
    });
  });
})();

/* service videos: tap to play / pause, separate sound button */
(function () {
  'use strict';
  var d = document, all = [].slice.call(d.querySelectorAll('[data-vid]'));
  all.forEach(function (box) {
    var v = box.querySelector('video'), tap = box.querySelector('.vid-tap'), snd = box.querySelector('.vid-snd'), bar = box.querySelector('.vid-bar i');
    v.muted = true;
    tap.addEventListener('click', function () {
      if (!v.paused) { v.pause(); return; }
      all.forEach(function (o) { var x = o.querySelector('video'); if (x !== v) x.pause(); });
      var p = v.play(); if (p && p.catch) p.catch(function () { box.classList.remove('on'); });
    });
    v.addEventListener('play', function () { box.classList.add('on'); snd.hidden = box.hasAttribute('data-silent'); });
    v.addEventListener('pause', function () { box.classList.remove('on'); });
    v.addEventListener('ended', function () { box.classList.remove('on'); snd.hidden = true; bar.style.width = '0'; v.load(); }); // back to the cover picture
    v.addEventListener('timeupdate', function () { if (v.duration) bar.style.width = (v.currentTime / v.duration * 100) + '%'; });
    snd.addEventListener('click', function () { v.muted = !v.muted; snd.classList.toggle('loud', !v.muted); snd.setAttribute('aria-label', snd.getAttribute(v.muted ? 'data-off' : 'data-on')); });
  });
})();
