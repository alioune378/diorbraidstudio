/* Dior Braid Studio — owner dashboard (bookings) */
(function () {
  'use strict';
  var d = document, ID = window.netlifyIdentity, user = null, DATA = { appointments: [], blocks: [], settings: null, services: [] };
  var TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]test=1/.test(location.search);
  var view = 'week', cursor = today();
  var DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var STATUS = { pending: 'En attente', proposed: 'Horaire proposé', confirmed: 'Confirmé', declined: 'Refusé', cancelled: 'Annulé' };

  function today() { var n = new Date(); return n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate()); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function addDays(ds, n) { var x = new Date(ds + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function dow(ds) { return new Date(ds + 'T12:00:00Z').getUTCDay(); }
  function fmtDate(ds, long) { if (!ds) return '—'; var x = new Date(ds + 'T12:00:00Z'); return (long ? DAYS[x.getUTCDay()] + ' ' : '') + x.getUTCDate() + ' ' + MONTHS[x.getUTCMonth()]; }
  function fmtT(t) { return t ? t.replace(':', ' h ') : ''; }
  function dur(m) { if (!m) return 'durée à définir'; var h = Math.floor(m / 60), mi = m % 60; return (h ? h + ' h' : '') + (mi ? ' ' + p2(mi) : ''); }
  function esc(s) { var x = d.createElement('div'); x.textContent = s == null ? '' : String(s); return x.innerHTML; }
  function toast(msg) { var t = d.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 3200); }

  // ---------------------------------------------------------------- auth
  function pinTok() { try { return localStorage.getItem('dior_pin_tok') || ''; } catch (e) { return ''; } }
  function token() {
    if (TEST) return Promise.resolve('test');
    if (pinTok()) return Promise.resolve('pin.' + pinTok());
    var u = ID && ID.currentUser(); if (!u) return Promise.reject(new Error('auth'));
    return u.jwt();
  }
  function api(method, action, body, qs) {
    return token().then(function (tk) {
      var h = { 'Content-Type': 'application/json' };
      if (TEST) h['x-test-owner'] = '1'; else h.Authorization = 'Bearer ' + tk;
      return fetch('/api/owner?action=' + action + (qs || ''), { method: method, headers: h, body: body ? JSON.stringify(Object.assign({ action: action }, body)) : undefined });
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; }); });
  }
  function showApp(u) {
    user = u; d.getElementById('login').hidden = true; d.getElementById('app').hidden = false; d.getElementById('logout').hidden = TEST;
    d.getElementById('who').textContent = TEST ? 'mode test' : (u.email || '');
    load();
  }
  function showLogin() { d.getElementById('login').hidden = false; d.getElementById('app').hidden = true; d.getElementById('logout').hidden = true; }
  if (TEST) showApp({ email: 'test' });
  else {
    if (pinTok()) showApp({ email: 'Dior' });
    if (ID) {
      ID.on('init', function (u) { if (pinTok()) return; u ? showApp(u) : showLogin(); });
      ID.on('login', function (u) { ID.close(); showApp(u); });
      ID.on('logout', showLogin);
      ID.on('error', function (e) { d.getElementById('login-err').textContent = 'Connexion impossible : ' + (e && e.message || e); });
      ID.init();
    } else if (!pinTok()) showLogin();
  }
  d.getElementById('login-btn').addEventListener('click', function () { ID ? ID.open('login') : null; });
  d.getElementById('logout').addEventListener('click', function () { try { localStorage.removeItem('dior_pin_tok'); } catch (e) {} if (ID && ID.currentUser()) ID.logout(); else showLogin(); });
  d.getElementById('pin-form').addEventListener('submit', function (ev) {
    ev.preventDefault(); var err = d.getElementById('login-err'), btn = ev.target.querySelector('button');
    err.style.color = '#6B5141'; err.textContent = 'Connexion…'; btn.disabled = true; d.getElementById('pin').blur();
    fetch('/api/owner?action=login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'login', pin: d.getElementById('pin').value }) })
      .then(function (r) { return r.json().then(function (j) { j._status = r.status; return j; }); })
      .then(function (j) {
        if (j.ok && j.token) { try { localStorage.setItem('dior_pin_tok', j.token); } catch (e) {} d.getElementById('pin').value = ''; err.textContent = ''; showApp({ email: 'Dior' }); return; }
        err.style.color = ''; err.textContent = j._status === 429 ? 'Trop d’essais. Réessayez dans 15 minutes.' : j._status === 401 ? 'Code incorrect. Réessayez.' : 'Connexion impossible pour le moment (' + j._status + ').';
        toast(err.textContent);
      }).catch(function () { err.style.color = ''; err.textContent = 'Pas de connexion internet ?'; toast(err.textContent); })
      .then(function () { btn.disabled = false; });
  });

  // ---------------------------------------------------------------- data
  function load() {
    return api('GET', 'list').then(function (j) {
      if (j._status === 401) { try { localStorage.removeItem('dior_pin_tok'); } catch (e) {} toast('Session expirée — reconnectez-vous.'); showLogin(); return; }
      if (j._status !== 200) { toast('Le service de réservation ne répond pas (' + j._status + ').'); return; }
      DATA = j; d.getElementById('mail-banner').hidden = !!j.email; renderAll();
      // opened from the "new request" e-mail: go straight to that request
      var m = /^#a=([\w-]+)/.exec(location.hash), a0 = m && find(m[1]);
      if (a0) { dialog('<h2>' + esc(a0.name) + '</h2>' + apptCard(a0, true), null); history.replaceState(null, '', location.pathname); }
    });
  }
  function svcName(id) { var s = (DATA.services || []).filter(function (x) { return x.id === id; })[0]; return s ? s.name : id; }
  function svcVar(id, variation) { var s = (DATA.services || []).filter(function (x) { return x.id === id; })[0]; return s ? (s.variations || []).filter(function (x) { return x.name === String(variation || '').replace(/^Retie — (.*semaines)$/, 'Resserrage — $1') || x.name_en === variation; })[0] || null : null; }
  function svcDur(id, variation) { var s = (DATA.services || []).filter(function (x) { return x.id === id; })[0]; if (!s) return null; var v = (s.variations || []).filter(function (x) { return x.name === String(variation || '').replace(/^Retie — (.*semaines)$/, 'Resserrage — $1') || x.name_en === variation; })[0]; return (v && v.duration_min) || s.duration_min || null; }
  function renderAll() { renderAppts(); renderReq(); renderCal(); renderBlocks(); renderHours(); renderDates(); renderClients(); loadSubs(); }

  // ---------------------------------------------------------------- messages to clients
  function msgText(a, kind) {
    var en = a.lang === 'en', when = a.date ? fmtDate(a.date, true) + (a.time ? (en ? ' at ' + a.time : ' à ' + fmtT(a.time)) : '') : '';
    var M = en ? {
      confirm: 'Hello ' + a.name + ', your ' + a.service_name + ' appointment at Dior Braid Studio is confirmed for ' + when + '.' + (a.price_confirmed != null ? ' Price: $' + a.price_confirmed + ' CAD.' : '') + ' Please send the $30 deposit by Interac e-Transfer to 438-922-9243 (deducted from the price). See you soon!',
      propose: 'Hello ' + a.name + ', thank you for your ' + a.service_name + ' request. I am not available at that time, but I can offer you ' + when + '. Does that work for you?' + (a.price_confirmed != null ? ' Price: $' + a.price_confirmed + ' CAD.' : ''),
      decline: 'Hello ' + a.name + ', thank you for your request. Unfortunately I am not available' + (when ? ' on ' + when : '') + '. Could you suggest another date?',
      info: 'Hello ' + a.name + ', this is Dior from Dior Braid Studio about your ' + a.service_name + ' request.'
    } : {
      confirm: 'Bonjour ' + a.name + ', votre rendez-vous « ' + a.service_name + ' » chez Dior Braid Studio est confirmé le ' + when + '.' + (a.price_confirmed != null ? ' Tarif : ' + a.price_confirmed + ' $.' : '') + ' Merci d’envoyer le dépôt de 30 $ par virement Interac au 438 922-9243 (déduit du prix). À bientôt !',
      propose: 'Bonjour ' + a.name + ', merci pour votre demande « ' + a.service_name + ' ». Je ne suis pas disponible à ce moment-là, mais je peux vous proposer le ' + when + '. Est-ce que cela vous convient ?' + (a.price_confirmed != null ? ' Tarif : ' + a.price_confirmed + ' $.' : ''),
      decline: 'Bonjour ' + a.name + ', merci pour votre demande. Malheureusement, je ne suis pas disponible' + (when ? ' le ' + when : '') + '. Pourriez-vous proposer une autre date ?',
      info: 'Bonjour ' + a.name + ', c’est Dior de Dior Braid Studio au sujet de votre demande « ' + a.service_name + ' ».'
    };
    return M[kind] || M.info;
  }
  function msgButtons(a, kind) {
    var txt = msgText(a, kind || (a.status === 'confirmed' ? 'confirm' : a.status === 'proposed' ? 'propose' : 'info')), ph = (a.phone || '').replace(/[^\d+]/g, ''), out = '';
    if (ph) { var intl = ph.replace(/^\+/, ''); if (intl.length === 10) intl = '1' + intl;
      out += '<a class="ghost sm" href="sms:' + esc(ph) + '?&body=' + encodeURIComponent(txt) + '">Texto</a>';
      out += '<a class="ghost sm" href="https://wa.me/' + intl + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">WhatsApp</a>';
      out += '<a class="ghost sm" href="tel:' + esc(ph) + '">Appeler</a>'; }
    if (a.email) out += '<a class="ghost sm" href="mailto:' + esc(a.email) + '?subject=' + encodeURIComponent('Dior Braid Studio') + '&body=' + encodeURIComponent(txt) + '">Courriel</a>';
    return out;
  }

  // ---------------------------------------------------------------- requests
  function apptCard(a, full) {
    var when = a.date ? fmtDate(a.date, true) + (a.time ? ' · ' + fmtT(a.time) : (a.time_pref ? ' · ' + esc(a.time_pref) + ' (souhait)' : ' (date souhaitée)')) : 'Date non précisée';
    var rows = [['Référence', a.ref], ['Cliente', a.name], ['Téléphone', a.phone], ['Courriel', a.email], ['Préférence', a.contact_pref], ['Style', [a.variation, a.style].filter(Boolean).join(' — ')],
      ['Longueur / taille', [a.length, a.size].filter(Boolean).join(' / ')], ['Options', (a.addons || []).join(', ')], ['Photo', a.photo ? 'Oui' : (a.photo_deleted ? 'Supprimée' : '')], ['Tarif confirmé', a.price_confirmed != null ? a.price_confirmed + ' $' : ''],
      ['Message', a.notes], ['Durée', (a.status === 'confirmed' || a.status === 'proposed') ? dur(a.duration) : ''], ['Langue', a.lang === 'en' ? 'English' : 'Français'], ['Messages', a.channel === 'text' ? 'Par texto (depuis votre téléphone)' : 'Par courriel (automatiques)'], ['Note privée', a.owner_note]];
    var acts = '';
    if (a.status === 'pending') acts = '<button class="gold sm" data-act="confirm" data-id="' + a.id + '">Confirmer</button><button class="ghost sm" data-act="propose" data-id="' + a.id + '">Proposer un autre horaire</button><button class="ghost sm danger" data-act="decline" data-id="' + a.id + '">Refuser</button>';
    if (a.status === 'proposed') acts = '<button class="gold sm" data-act="confirm" data-id="' + a.id + '">Confirmer (acceptée)</button><button class="ghost sm" data-act="propose" data-id="' + a.id + '">Changer la proposition</button><button class="ghost sm danger" data-act="decline" data-id="' + a.id + '">Refuser</button>';
    if (a.status === 'confirmed') acts = '<button class="ghost sm" data-act="reschedule" data-id="' + a.id + '">Déplacer</button><button class="ghost sm danger" data-act="cancel" data-id="' + a.id + '">Annuler</button>';
    if (a.status === 'confirmed' && a.date && a.date <= today()) acts = '<button class="gold sm" data-act="receipt" data-id="' + a.id + '">' + (a.receipt_sent ? 'Voir / modifier le reçu' : 'Payée — envoyer le reçu') + '</button>' + acts;
    if (a.photo) acts += '<button class="ghost sm" data-act="photo" data-id="' + a.id + '">Voir la photo</button>';
    if (a.email && a.channel !== 'text' && a.status !== 'cancelled' && a.status !== 'declined') acts += '<button class="ghost sm" data-act="message" data-id="' + a.id + '">Écrire à la cliente</button>';
    acts += '<button class="ghost sm" data-act="note" data-id="' + a.id + '">Note</button>';
    if (a.status !== 'confirmed') acts += '<button class="ghost sm danger" data-act="delete" data-id="' + a.id + '">Supprimer</button>';
    return '<article class="cardx ' + a.status + '"><div class="row-between" style="margin:0"><h3>' + esc(a.service_name || svcName(a.service)) + '</h3><span class="badge ' + a.status + '">' + STATUS[a.status] + '</span></div>' +
      '<div class="meta">' + when + '</div><dl class="kv">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      '<div class="acts">' + acts + msgButtons(a) + '</div></article>';
  }
  function renderReq() {
    var list = DATA.appointments.filter(function (a) { return a.status === 'pending' || a.status === 'proposed'; });
    d.getElementById('c-req').textContent = list.length;
    d.getElementById('req-list').innerHTML = list.length ? list.map(function (a) { return apptCard(a); }).join('') : '<p class="empty">Aucune demande en attente.</p>';
  }

  // ---------------------------------------------------------------- appointments list (all confirmed, upcoming + past)
  function nowKey() { var n = new Date(); return today() + 'T' + p2(n.getHours()) + ':' + p2(n.getMinutes()); }
  function endKey(a) { var m = (+a.time.slice(0, 2)) * 60 + (+a.time.slice(3, 5)) + (a.duration || 60), dd = a.date; if (m >= 1440) { dd = addDays(dd, 1); m -= 1440; } return dd + 'T' + p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
  function dayLabel(ds) { var t = today(); return ds === t ? 'Aujourd’hui' : ds === addDays(t, 1) ? 'Demain' : ds === addDays(t, -1) ? 'Hier' : fmtDate(ds, true); }
  function renderAppts() {
    var nk = nowKey(), conf = DATA.appointments.filter(function (a) { return a.status === 'confirmed' && a.date && a.time; });
    var up = DATA.appointments.filter(function (a) { return (a.status === 'confirmed' || a.status === 'pending' || a.status === 'proposed') && a.date && a.time && endKey(a) > nk; }).sort(function (x, y) { return (x.date + x.time).localeCompare(y.date + y.time); });
    var past = conf.filter(function (a) { return endKey(a) <= nk; }).sort(function (x, y) { return (y.date + y.time).localeCompare(x.date + x.time); }).slice(0, 40);
    d.getElementById('c-appts').textContent = up.length;
    function grp(list, pastMode) {
      var last = '', h = '';
      list.forEach(function (a) { if (a.date !== last) { h += '<div class="daygrp">' + dayLabel(a.date) + '</div>'; last = a.date; } h += pastMode ? pastCard(a) : apptCard(a); });
      return h;
    }
    d.getElementById('appt-list').innerHTML = up.length ? grp(up) : '<p class="empty">Aucun rendez-vous à venir.</p>';
    d.getElementById('past-list').innerHTML = past.length ? grp(past, true) : '<p class="empty">Aucun rendez-vous passé.</p>';
  }
  function pastCard(a) {
    var rv = a.receipt_sent ? '<span class="badge rv">Reçu envoyé ✓</span>' : a.review_sent ? '<span class="badge rv">Avis demandé ✓</span>' : '';
    return '<article class="cardx confirmed"><div class="row-between" style="margin:0"><h3>' + esc(a.name) + '</h3>' + rv + '</div><div class="meta">' + fmtT(a.time) + ' · ' + esc(a.service_name) + (a.price_confirmed != null ? ' · ' + a.price_confirmed + ' $' : '') + '</div>' +
      '<div class="acts"><button class="' + (a.receipt_sent ? 'ghost' : 'gold') + ' sm" data-act="receipt" data-id="' + a.id + '">' + (a.receipt_sent ? 'Voir / modifier le reçu' : 'Payée — envoyer le reçu') + '</button>' + (a.receipt_sent ? '' : '<button class="ghost sm" data-act="review" data-id="' + a.id + '">' + (a.review_sent ? 'Redemander un avis' : 'Demander un avis') + '</button>') + '<button class="ghost sm" data-act="note" data-id="' + a.id + '">Note</button>' + msgButtons(a, 'info') + '</div></article>';
  }
  function reviewLink() { return (DATA.site_url || location.origin).replace(/\/$/, '') + '/avis'; }
  function reviewText(a) {
    var f = (a.name || '').split(' ')[0];
    return a.lang === 'en' ? 'Hello ' + f + ', thank you for coming to Dior Braid Studio! If you loved your braids, a short Google review would mean a lot to me: ' + reviewLink() + ' 💛 Dior'
      : 'Bonjour ' + f + ', merci d’être venue chez Dior Braid Studio ! Si vous avez aimé vos tresses, un petit avis Google m’aiderait énormément : ' + reviewLink() + ' 💛 Dior';
  }
  d.getElementById('avis-copy').addEventListener('click', function () {
    var l = reviewLink(); (navigator.clipboard ? navigator.clipboard.writeText(l) : Promise.reject()).then(function () { toast('Lien copié : ' + l); }, function () { prompt('Copiez le lien :', l); });
  });

  // ---------------------------------------------------------------- calendar
  function range() {
    if (view === 'day') return [cursor, cursor];
    if (view === 'week') { var s = addDays(cursor, -((dow(cursor) + 6) % 7)); return [s, addDays(s, 6)]; }
    var m = cursor.slice(0, 7); return [m + '-01', m + '-' + p2(new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate())];
  }
  function evsOn(ds) {
    var a = DATA.appointments.filter(function (x) { return x.date === ds && (x.status === 'confirmed' || x.status === 'pending' || x.status === 'proposed'); })
      .sort(function (x, y) { return (x.time || '99').localeCompare(y.time || '99'); });
    var b = DATA.blocks.filter(function (x) { return ds >= x.date && ds <= (x.end_date || x.date); });
    return { a: a, b: b };
  }
  function evHtml(a) { return '<button class="ev ' + a.status + '" data-open="' + a.id + '"><b>' + (a.time ? fmtT(a.time) : 'souhait') + (a.duration ? ' · ' + dur(a.duration) : '') + '</b>' + esc(a.name) + ' — ' + esc(a.service_name) + '</button>'; }
  function blHtml(b) { return '<span class="ev block"><b>' + (b.all_day ? 'Journée' : fmtT(b.start) + ' – ' + fmtT(b.end)) + '</b>' + esc(b.label || 'Bloqué') + '</span>'; }
  function renderCal() {
    var r = range(), el = d.getElementById('cal-view'), lab = d.getElementById('cal-label'), td = today();
    d.querySelectorAll('.seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)); });
    if (view === 'month') {
      lab.textContent = MONTHS[+cursor.slice(5, 7) - 1] + ' ' + cursor.slice(0, 4);
      var html = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(function (x) { return '<span class="dow">' + x + '</span>'; }).join('');
      for (var i = 0; i < (dow(r[0]) + 6) % 7; i++) html += '<span></span>';
      for (var ds = r[0]; ds <= r[1]; ds = addDays(ds, 1)) {
        var e = evsOn(ds);
        html += '<button data-day="' + ds + '" class="' + (ds === td ? 'today' : '') + '">' + (+ds.slice(8)) + '<span class="dots">' + e.a.map(function (a) { return '<i class="' + (a.status === 'pending' ? 'p' : '') + '"></i>'; }).join('') + (e.b.length ? '<i class="b"></i>' : '') + '</span></button>';
      }
      el.innerHTML = '<div class="month">' + html + '</div>';
      return;
    }
    if (view === 'week') {
      lab.textContent = fmtDate(r[0]) + ' – ' + fmtDate(r[1]);
      var w = '';
      for (var ds2 = r[0]; ds2 <= r[1]; ds2 = addDays(ds2, 1)) {
        var e2 = evsOn(ds2);
        w += '<div class="day' + (ds2 === td ? ' today' : '') + '"><h4>' + DAYS[dow(ds2)].slice(0, 3) + ' ' + (+ds2.slice(8)) + '</h4>' + e2.b.map(blHtml).join('') + e2.a.map(evHtml).join('') + '</div>';
      }
      el.innerHTML = '<div class="week">' + w + '</div>';
      return;
    }
    lab.textContent = fmtDate(cursor, true);
    var e3 = evsOn(cursor);
    el.innerHTML = '<div class="dayview">' + (e3.b.map(function (b) { return '<div class="slot"><span class="t">' + (b.all_day ? '—' : fmtT(b.start)) + '</span>' + blHtml(b) + '</div>'; }).join('') +
      e3.a.map(function (a) { return '<div class="slot"><span class="t">' + (a.time ? fmtT(a.time) : '?') + '</span><div>' + apptCard(a) + '</div></div>'; }).join('') || '<p class="empty">Aucun rendez-vous ce jour-là.</p>') + '</div>';
  }
  d.querySelectorAll('.seg button').forEach(function (b) { b.addEventListener('click', function () { view = b.getAttribute('data-view'); renderCal(); }); });
  d.querySelectorAll('[data-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      var s = +b.getAttribute('data-step');
      if (view === 'day') cursor = addDays(cursor, s);
      else if (view === 'week') cursor = addDays(cursor, 7 * s);
      else { var y = +cursor.slice(0, 4), m = +cursor.slice(5, 7) - 1 + s; var nd = new Date(Date.UTC(y, m, 1)); cursor = nd.toISOString().slice(0, 10); }
      renderCal();
    });
  });
  d.querySelector('[data-today]').addEventListener('click', function () { cursor = today(); renderCal(); });
  d.getElementById('cal-view').addEventListener('click', function (ev) {
    var day = ev.target.closest('[data-day]'); if (day) { cursor = day.getAttribute('data-day'); view = 'day'; renderCal(); return; }
    var o = ev.target.closest('[data-open]'); if (o) { var a = find(o.getAttribute('data-open')); dialog('<h2>' + esc(a.name) + '</h2>' + apptCard(a), null); }
  });

  // ---------------------------------------------------------------- blocks
  function renderBlocks() {
    var td = today(), list = DATA.blocks.filter(function (b) { return (b.end_date || b.date) >= td; }).sort(function (x, y) { return x.date.localeCompare(y.date); });
    d.getElementById('blocks').innerHTML = list.length ? list.map(function (b) {
      return '<div class="cardx"><div class="row-between" style="margin:0"><span><b>' + fmtDate(b.date, true) + (b.end_date && b.end_date !== b.date ? ' → ' + fmtDate(b.end_date, true) : '') + '</b> · ' + (b.all_day ? 'journée entière' : fmtT(b.start) + ' – ' + fmtT(b.end)) + (b.label ? ' · ' + esc(b.label) : '') + '</span><button class="ghost sm danger" data-unblock="' + b.id + '">Retirer</button></div></div>';
    }).join('') : '<p class="empty">Aucun temps bloqué à venir.</p>';
  }
  d.getElementById('blocks').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-unblock]'); if (!b) return;
    api('POST', 'unblock', { id: b.getAttribute('data-unblock') }).then(function (j) { if (j.ok) { toast('Temps débloqué.'); load(); } });
  });
  d.querySelector('[data-block]').addEventListener('click', function () {
    dialog('<h2>Bloquer du temps</h2><label>Du<input type="date" name="date" required value="' + cursor + '"></label><label>Au (facultatif)<input type="date" name="end_date"></label>' +
      '<label class="check"><input type="checkbox" name="all_day" checked> Journée entière</label><div class="grid2" style="margin:0"><label>De<input type="time" name="start" value="09:00"></label><label>À<input type="time" name="end" value="17:00"></label></div><label>Motif (privé)<input name="label" placeholder="Congé, formation…"></label>',
      function (f) {
        return api('POST', 'block', { date: f.date.value, end_date: f.end_date.value || f.date.value, all_day: f.all_day.checked, start: f.start.value, end: f.end.value, label: f.label.value })
          .then(function (j) { if (j.ok) { toast('Temps bloqué : il n’est plus proposé aux clientes.'); load(); return true; } toast('Vérifiez les dates et heures.'); return false; });
      });
  });

  // ---------------------------------------------------------------- my dates (open / close chosen days)
  var mdMonth = today().slice(0, 7), picked = {}, mdBusy = false;
  function hoursOn(ds) { var s = DATA.settings, own = (s.dates || {})[ds]; return own ? own : (s.open_only || ds > addDays(today(), s.horizon_days)) ? [] : (s.weekly[String(dow(ds))] || []); }
  function dayBlocked(ds) { return DATA.blocks.some(function (b) { return b.all_day && ds >= b.date && ds <= (b.end_date || b.date); }); }
  function isOpen(ds) { return hoursOn(ds).length > 0 && !dayBlocked(ds); }
  function shiftMonth(m, n) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7); }
  function renderDates() {
    var s = DATA.settings; if (!s) return;
    var td = today(), last = addDays(td, 90), n = Object.keys(picked).length;
    d.getElementById('open-only').checked = !!s.open_only;
    d.getElementById('open-only-msg').textContent = s.open_only ? 'Tout est fermé, sauf les dates que vous ouvrez ici.' : 'En ce moment, tous les jours de votre horaire habituel sont ouverts d’office pour les ' + s.horizon_days + ' prochains jours, sauf ceux que vous fermez.';
    d.getElementById('weekly-msg').textContent = s.open_only ? 'Non utilisé en ce moment : seules les dates ouvertes dans « Mes dates » sont proposées.' : 'Ces heures s’appliquent à tous les jours que vous n’avez pas modifiés dans « Mes dates ».';
    d.getElementById('md-label').textContent = MONTHS[+mdMonth.slice(5, 7) - 1] + ' ' + mdMonth.slice(0, 4);
    d.querySelector('[data-md="-1"]').disabled = mdMonth <= td.slice(0, 7);
    d.querySelector('[data-md="1"]').disabled = mdMonth >= last.slice(0, 7);
    var h = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(function (x) { return '<span class="dow">' + x + '</span>'; }).join('');
    var first = mdMonth + '-01', nb = new Date(+mdMonth.slice(0, 4), +mdMonth.slice(5, 7), 0).getDate();
    for (var i = 0; i < (dow(first) + 6) % 7; i++) h += '<span></span>';
    for (var k = 1; k <= nb; k++) {
      var ds = mdMonth + '-' + p2(k), op = isOpen(ds), off = ds < td || ds > last, ap = evsOn(ds).a.length;
      h += '<button type="button" data-pick="' + ds + '" class="' + (op ? 'open' : 'closed') + '" aria-pressed="' + !!picked[ds] + '" aria-label="' + fmtDate(ds, true) + (op ? ', ouvert' : ', fermé') + (ap ? ', ' + ap + ' rendez-vous' : '') + '"' + (off ? ' disabled' : '') + '>' + k + '<span class="dots">' + (ap ? '<i></i>' : '') + '</span></button>';
    }
    d.getElementById('md-grid').innerHTML = h;
    d.getElementById('md-bar').hidden = !n;
    d.getElementById('md-count').textContent = n + (n > 1 ? ' jours choisis' : ' jour choisi');
  }
  d.querySelectorAll('[data-md]').forEach(function (b) { b.addEventListener('click', function () { mdMonth = shiftMonth(mdMonth, +b.getAttribute('data-md')); renderDates(); }); });
  d.getElementById('md-grid').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-pick]'); if (!b || b.disabled) return;
    var ds = b.getAttribute('data-pick'); if (picked[ds]) delete picked[ds]; else picked[ds] = 1;
    renderDates();
  });
  d.querySelector('[data-md-clear]').addEventListener('click', function () { picked = {}; renderDates(); });
  function mdSend(action, body, msg) {
    if (mdBusy) return; mdBusy = true;
    api('POST', action, body).then(function (j) {
      if (j.ok) { DATA.settings = j.settings; if (j.blocks) DATA.blocks = j.blocks; if (action === 'dates') picked = {}; toast(msg); renderCal(); renderBlocks(); }
      else toast(j.error === 'hours' ? 'L’heure de fin doit être après l’heure de début.' : 'Non enregistré, réessayez.');
    }, function () { toast('Non enregistré. Vérifiez votre connexion.'); }).then(function () { mdBusy = false; renderDates(); });
  }
  d.querySelectorAll('[data-md-set]').forEach(function (b) {
    b.addEventListener('click', function () {
      var op = b.getAttribute('data-md-set') === 'open', list = Object.keys(picked).sort(); if (!list.length) return;
      mdSend('dates', { dates: list, open: op, start: d.getElementById('md-start').value, end: d.getElementById('md-end').value }, list.length > 1 ? (op ? list.length + ' jours ouverts aux clientes.' : list.length + ' jours fermés aux clientes.') : fmtDate(list[0], true) + (op ? ' : ouvert aux clientes.' : ' : fermé aux clientes.'));
    });
  });
  d.getElementById('open-only').addEventListener('change', function (ev) {
    var on = ev.target.checked;
    if (on && !confirm('Tous les jours seront fermés aux clientes, sauf les dates que vous ouvrez vous-même. Vos rendez-vous déjà pris ne changent pas. Continuer ?')) { ev.target.checked = false; return; }
    mdSend('open_only', { on: on }, on ? 'Seules vos dates choisies sont ouvertes.' : 'Votre horaire habituel est de nouveau ouvert.');
  });

  // ---------------------------------------------------------------- hours / settings
  function renderHours() {
    var s = DATA.settings; if (!s) return;
    var order = [1, 2, 3, 4, 5, 6, 0];
    d.getElementById('week-hours').innerHTML = order.map(function (i) {
      var rs = s.weekly[String(i)] || [];
      return '<div class="hours-row" data-dow="' + i + '"><b>' + DAYS[i] + '</b><div class="ranges">' + (rs.length ? rs.map(function (r) { return rangeHtml(r[0], r[1]); }).join('') : '<span class="small">Fermé</span>') + '<button class="ghost sm" data-add-range>+ plage</button></div></div>';
    }).join('');
    d.getElementById('s-step').value = s.step; d.getElementById('s-buffer').value = s.buffer; d.getElementById('s-lead').value = s.lead_hours; d.getElementById('s-horizon').value = s.horizon_days; d.getElementById('s-instant').checked = !!s.instant;
  }
  function rangeHtml(a, b) { return '<span class="range"><input type="time" value="' + a + '" aria-label="Début"> – <input type="time" value="' + b + '" aria-label="Fin"><button type="button" data-del-range aria-label="Supprimer">×</button></span>'; }
  d.getElementById('week-hours').addEventListener('click', function (ev) {
    if (ev.target.closest('[data-add-range]')) { var box = ev.target.closest('.ranges'); var c = box.querySelector('.small'); if (c) c.remove(); ev.target.insertAdjacentHTML('beforebegin', rangeHtml('09:00', '17:00')); }
    if (ev.target.closest('[data-del-range]')) { var r = ev.target.closest('.range'), bx = r.parentNode; r.remove(); if (!bx.querySelector('.range')) bx.insertAdjacentHTML('afterbegin', '<span class="small">Fermé</span>'); }
  });
  d.getElementById('save-hours').addEventListener('click', function () {
    var weekly = {};
    d.querySelectorAll('.hours-row').forEach(function (row) {
      weekly[row.getAttribute('data-dow')] = [].slice.call(row.querySelectorAll('.range')).map(function (r) { var i = r.querySelectorAll('input'); return [i[0].value, i[1].value]; }).filter(function (x) { return x[0] && x[1] && x[1] > x[0]; });
    });
    var settings = { weekly: weekly, step: +d.getElementById('s-step').value, buffer: +d.getElementById('s-buffer').value, lead_hours: +d.getElementById('s-lead').value, horizon_days: +d.getElementById('s-horizon').value, instant: d.getElementById('s-instant').checked };
    api('POST', 'settings', { settings: settings }).then(function (j) {
      d.getElementById('hours-msg').textContent = j.ok ? 'Enregistré. Le site propose maintenant ces créneaux.' : 'Erreur, réessayez.';
      if (j.ok) { DATA.settings = j.settings; renderHours(); renderDates(); }
    });
  });

  // ---------------------------------------------------------------- clients
  function renderClients() {
    var map = {};
    DATA.appointments.forEach(function (a) { var k = (a.phone || '').replace(/\D/g, '') || (a.email || '').toLowerCase() || a.name; (map[k] = map[k] || []).push(a); });
    var qv = (d.getElementById('client-q').value || '').toLowerCase();
    var list = Object.keys(map).map(function (k) { var arr = map[k].sort(function (x, y) { return (y.date || y.created).localeCompare(x.date || x.created); }); return { a: arr[0], all: arr }; })
      .filter(function (c) { return !qv || (c.a.name + ' ' + c.a.phone + ' ' + c.a.email).toLowerCase().indexOf(qv) >= 0; })
      .sort(function (x, y) { return x.a.name.localeCompare(y.a.name); });
    d.getElementById('client-list').innerHTML = list.length ? list.map(function (c) {
      return '<article class="cardx"><h3>' + esc(c.a.name) + '</h3><div class="meta">' + esc([c.a.phone, c.a.email].filter(Boolean).join(' · ')) + ' · ' + c.all.length + ' visite(s)/demande(s)</div><ul class="small" style="margin:8px 0;padding-left:18px">' +
        c.all.map(function (a) { return '<li>' + fmtDate(a.date) + (a.time ? ' ' + fmtT(a.time) : '') + ' — ' + esc(a.service_name) + ' (' + STATUS[a.status].toLowerCase() + ')</li>'; }).join('') + '</ul><div class="acts">' + msgButtons(c.a, 'info') + '</div></article>';
    }).join('') : '<p class="empty">Aucune cliente pour le moment.</p>';
  }
  d.getElementById('client-q').addEventListener('input', renderClients);

  // ---------------------------------------------------------------- mailing list
  var SUBS = [];
  function loadSubs() {
    return api('GET', 'subscribers').then(function (j) {
      SUBS = j.subscribers || [];
      d.getElementById('sub-count').textContent = '(' + SUBS.length + ')';
      d.getElementById('sub-list').innerHTML = SUBS.length ? SUBS.map(function (x) {
        return '<div class="cardx"><div class="row-between" style="margin:0"><span><b>' + esc(x.email) + '</b>' + (x.name ? ' · ' + esc(x.name) : '') + ' · ' + (x.lang === 'en' ? 'EN' : 'FR') + ' · depuis le ' + fmtDate((x.since || '').slice(0, 10)) + '</span><button class="ghost sm danger" data-unsub="' + esc(x.key) + '">Retirer</button></div></div>';
      }).join('') : '<p class="empty">Personne n’est encore inscrit.</p>';
    });
  }
  d.getElementById('sub-list').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-unsub]'); if (!b) return;
    if (!confirm('Retirer cette adresse de la liste ?')) return;
    api('POST', 'unsubscribe', { key: b.getAttribute('data-unsub') }).then(function (j) { if (j.ok) { toast('Adresse retirée de la liste.'); loadSubs(); } });
  });
  d.getElementById('sub-export').addEventListener('click', function () {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var rows = [['EMAIL', 'PRENOM', 'LANGUE', 'INSCRIPTION', 'CONSENTEMENT_DATE', 'CONSENTEMENT_SOURCE', 'CONSENTEMENT_TEXTE']].concat(SUBS.map(function (x) { return [x.email, x.name, x.lang, x.since, x.consent_at, x.source, x.consent_text]; }));
    var blob = new Blob(['﻿' + rows.map(function (r) { return r.map(q).join(','); }).join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = d.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'liste-dior-' + today() + '.csv'; d.body.appendChild(a); a.click(); a.remove();
  });

  // ---------------------------------------------------------------- actions
  function find(id) { return DATA.appointments.filter(function (a) { return a.id === id; })[0]; }
  d.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b) return;
    var a = find(b.getAttribute('data-id')), act = b.getAttribute('data-act'); if (!a) return;
    if (d.getElementById('dlg').open) d.getElementById('dlg').close();
    if (act === 'photo') {
      api('GET', 'photo', null, '&id=' + encodeURIComponent(a.id)).then(function (j) { if (j.data) dialog('<h2>Photo — ' + esc(a.name) + '</h2><img alt="Photo d’inspiration" style="max-width:100%;border-radius:12px" src="data:' + esc(j.type) + ';base64,' + j.data + '">', null); else toast('Photo introuvable.'); });
      return;
    }
    if (act === 'delete') {
      if (!confirm('Supprimer définitivement la demande de ' + a.name + ' ? (pour les tests ou les fausses demandes — la cliente n’est pas prévenue)')) return;
      api('POST', 'delete', { id: a.id }).then(function (j) { toast(j.ok ? 'Demande supprimée.' : 'Suppression impossible.'); load(); });
      return;
    }
    if (act === 'receipt') {
      var r0 = a.receipt, sv0 = svcVar(a.service, a.variation);
      var price0 = a.price_confirmed != null ? a.price_confirmed : (sv0 && sv0.price_cad != null ? sv0.price_cad : (a.price_est != null ? a.price_est : ''));
      var lines0 = r0 ? r0.lines : [{ label: (a.service_name || '') + (a.variation ? ' — ' + a.variation : '') + ((a.addons || []).length ? ' (' + a.addons.join(', ') + ')' : ''), amount: price0 }];
      var dep0 = r0 ? r0.deposit : (price0 === '' ? 30 : Math.min(30, +price0));
      var lineHtml = function (l) { return '<div class="rline"><input name="ll" value="' + esc(l.label) + '" placeholder="Description"><input name="la" type="number" step="0.01" inputmode="decimal" value="' + esc(l.amount) + '" placeholder="$"><button type="button" class="ghost sm" data-del-line aria-label="Retirer">×</button></div>'; };
      var ch = a.channel || (a.email ? 'email' : 'text');
      dialog('<h2>Reçu — ' + esc(a.name) + '</h2><p class="small">' + fmtDate(a.date, true) + ' · ' + fmtT(a.time) + '. Modifiez si besoin, puis envoyez : la cliente reçoit le reçu avec le lien d’avis Google.</p>' +
        '<div id="rlines">' + lines0.map(lineHtml).join('') + '</div><button type="button" class="ghost sm" data-add-line>+ Ajouter une ligne (option, pourboire, rabais…)</button>' +
        '<div class="grid2" style="margin:10px 0 0"><label>Dépôt déjà reçu ($)<input name="deposit" type="number" step="0.01" min="0" value="' + dep0 + '"></label><label>Solde payé<select name="method"><option value="cash">En argent comptant</option><option value="interac"' + (r0 && r0.method === 'interac' ? ' selected' : '') + '>Par Interac</option></select></label></div>' +
        '<p class="rtotal" id="rtotal"></p><label>Petit mot (facultatif)<textarea name="note" rows="2" placeholder="Ex. : Revenez dans 6 à 8 semaines pour l’entretien.">' + esc(r0 ? r0.note : '') + '</textarea></label>' +
        (a.service === 'locs' ? '<label>Prochain resserrage conseillé dans<select name="next_weeks">' + [4, 6, 8].map(function (w) { var cur = r0 ? (r0.next ? r0.next.weeks : 0) : 6; return '<option value="' + w + '"' + (cur === w ? ' selected' : '') + '>' + w + ' semaines</option>'; }).join('') + '<option value="0"' + (r0 && !r0.next ? ' selected' : '') + '>Ne pas rappeler</option></select></label><p class="small">Le reçu propose de réserver cette date. Un rappel part 10 jours avant (par courriel, ou un texto prêt à envoyer pour vous), sauf si elle a déjà réservé.</p>' : '') +
        '<label>Envoyer par<select name="via">' + (a.email ? '<option value="email"' + (ch === 'email' ? ' selected' : '') + '>Courriel (automatique)</option>' : '') + (a.phone ? '<option value="text"' + (ch === 'text' ? ' selected' : '') + '>Texto (depuis votre téléphone)</option>' : '') + '<option value="none">Ne pas envoyer (enregistrer seulement)</option></select></label>' +
        '<p class="small">Préférence de la cliente : <b>' + (ch === 'text' ? 'texto' : 'courriel') + '</b>. Aucune taxe (petit fournisseur).</p>', function (f) {
          var lines = [].slice.call(d.querySelectorAll('#rlines .rline')).map(function (r) { return { label: r.children[0].value, amount: r.children[1].value }; }).filter(function (l) { return l.label.trim() && l.amount !== ''; });
          if (!lines.length) { toast('Ajoutez au moins une ligne avec un montant.'); return false; }
          return api('POST', 'receipt', { id: a.id, lines: lines, deposit: +f.deposit.value || 0, method: f.method.value, note: f.note.value, next_weeks: f.next_weeks ? +f.next_weeks.value : 0, via: f.via.value }).then(function (j) {
            if (!j.ok) { toast('Vérifiez les montants.'); return false; }
            load();
            if (j.via === 'email') { toast(j.emailed ? 'Reçu envoyé par courriel à ' + a.name + '.' : 'Courriel impossible — envoyez-le par texto.'); if (j.emailed) return true; }
            if (j.via === 'none') { toast('Reçu enregistré.'); return true; }
            var ph = (a.phone || '').replace(/[^\d+]/g, ''), intl = ph.replace(/^\+/, ''); if (intl.length === 10) intl = '1' + intl;
            setTimeout(function () { dialog('<h2>Envoyer le reçu à ' + esc(a.name) + '</h2><p class="small">' + esc(j.sms) + '</p><div class="acts">' + (ph ? '<a class="gold sm" href="sms:' + esc(ph) + '?&body=' + encodeURIComponent(j.sms) + '">Envoyer par texto</a><a class="ghost sm" href="https://wa.me/' + intl + '?text=' + encodeURIComponent(j.sms) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '<a class="ghost sm" href="' + esc(j.url) + '" target="_blank" rel="noopener">Voir le reçu</a></div>', null); }, 50);
            return true;
          });
        });
      var box = d.getElementById('rlines'), upd = function () {
        var t = [].slice.call(box.querySelectorAll('[name=la]')).reduce(function (s, i) { return s + (+i.value || 0); }, 0), dp = +d.querySelector('#dlg [name=deposit]').value || 0;
        d.getElementById('rtotal').innerHTML = 'Total : <b>' + t.toFixed(2).replace('.00', '') + ' $</b> · Dépôt : −' + dp + ' $ · Solde payé : <b>' + Math.max(0, t - dp).toFixed(2).replace('.00', '') + ' $</b>';
      };
      d.getElementById('dlg-body').addEventListener('input', upd); upd();
      d.querySelector('#dlg [data-add-line]').addEventListener('click', function () { box.insertAdjacentHTML('beforeend', lineHtml({ label: '', amount: '' })); });
      box.addEventListener('click', function (ev) { if (ev.target.closest('[data-del-line]') && box.children.length > 1) { ev.target.closest('.rline').remove(); upd(); } });
      return;
    }
    if (act === 'review') {
      var txt = reviewText(a), ph = (a.phone || '').replace(/[^\d+]/g, ''), intl = ph.replace(/^\+/, ''); if (intl.length === 10) intl = '1' + intl;
      var mark = function () { api('POST', 'review', { id: a.id }).then(function () { load(); }); };
      dialog('<h2>Demander un avis — ' + esc(a.name) + '</h2><p class="small">' + esc(txt) + '</p><div class="acts">' +
        (ph ? '<a class="gold sm" data-mark href="sms:' + esc(ph) + '?&body=' + encodeURIComponent(txt) + '">Texto</a><a class="ghost sm" data-mark href="https://wa.me/' + intl + '?text=' + encodeURIComponent(txt) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
        (a.email && a.channel !== 'text' ? '<button type="button" class="ghost sm" data-review-mail>Envoyer par courriel</button>' : '') + '</div>' +
        '<p class="small" style="margin-top:14px">Ou faites scanner ce code à la cliente :</p><div class="qr-box"><img src="/assets/brand/qr-avis.png" alt="Code QR avis Google" width="180" height="180" style="width:180px;height:180px"></div>', null);
      d.querySelectorAll('#dlg [data-mark]').forEach(function (x) { x.addEventListener('click', mark); });
      var rm = d.querySelector('#dlg [data-review-mail]');
      if (rm) rm.addEventListener('click', function () { api('POST', 'review', { id: a.id, send_email: true }).then(function (j) { toast(j.emailed ? 'Courriel envoyé à ' + a.name + '.' : 'Envoi impossible — utilisez Texto.'); d.getElementById('dlg').close(); load(); }); });
      return;
    }
    if (act === 'confirm' || act === 'reschedule' || act === 'propose') {
      var dv = a.duration || svcDur(a.service, a.variation) || '', sv = svcVar(a.service, a.variation), pv = a.price_confirmed != null ? a.price_confirmed : (sv && sv.price_cad != null ? sv.price_cad : (a.price_est != null ? a.price_est : ''));
      dialog('<h2>' + (act === 'confirm' ? 'Confirmer' : act === 'propose' ? 'Proposer un autre horaire' : 'Déplacer') + ' — ' + esc(a.name) + '</h2><p class="small">' + esc(a.service_name) + (a.time_pref ? ' · souhait : ' + esc(a.time_pref) : '') + '</p>' +
        '<label>Date<input type="date" name="date" required value="' + (a.date || '') + '"></label><label>Heure<input type="time" name="time" required value="' + (a.time || '') + '"></label>' +
        '<label>Durée réelle (minutes)<input type="number" name="duration" min="15" max="720" step="15" required value="' + dv + '" placeholder="ex. 240"></label>' +
        '<label>Tarif confirmé ($ CA, facultatif)<input type="number" name="price" min="0" max="5000" step="1" value="' + pv + '"></label>' +
        (a.email ? '<label>Petit mot pour la cliente (facultatif)<textarea name="message" rows="2" placeholder="Ex. : Venez avec les cheveux lavés et démêlés."></textarea></label>' : '') +
        '<p class="small">Le créneau est vérifié : impossible de réserver deux clientes en même temps.</p>',
        function (f) {
          return api('POST', act, { id: a.id, date: f.date.value, time: f.time.value, duration: +f.duration.value, price: f.price.value === '' ? '' : +f.price.value, message: f.message ? f.message.value : '' }).then(function (j) {
            if (j.ok) { toast((act === 'confirm' ? 'Rendez-vous confirmé' : act === 'propose' ? 'Horaire proposé (créneau réservé en attendant)' : 'Rendez-vous déplacé') + (j.emailed ? ' — courriel envoyé.' : '. Prévenez la cliente avec Texto / WhatsApp.')); load().then(function () { if (!j.emailed) dialog('<h2>Prévenir ' + esc(a.name) + '</h2><div class="acts">' + msgButtons(j.appointment, act === 'propose' ? 'propose' : 'confirm') + '</div>', null); }); return true; }
            toast(j.error === 'conflict' ? 'Ce créneau chevauche un autre rendez-vous ou un temps bloqué.' : j.error === 'need_duration' ? 'Indiquez la durée.' : 'Date ou heure invalide.'); return false;
          });
        });
    }
    if (act === 'decline' || act === 'cancel') {
      dialog('<h2>' + (act === 'decline' ? 'Refuser la demande' : 'Annuler le rendez-vous') + '</h2><p>' + esc(a.name) + ' — ' + esc(a.service_name) + '</p>' + (a.email ? '<label>Explication pour la cliente (envoyée par courriel, facultatif)<textarea name="message" rows="3" placeholder="Ex. : Je suis complète cette semaine, mais je serais ravie de vous recevoir la semaine prochaine."></textarea></label>' : '') + '<label>Note privée (pour vous seulement)<input name="reason"></label>', function (f) {
        return api('POST', act, { id: a.id, reason: f.reason.value, message: f.message ? f.message.value : '' }).then(function (j) {
          if (j.ok) { toast(act === 'decline' ? 'Demande refusée.' : 'Rendez-vous annulé, le créneau est libéré.'); load().then(function () { if (!j.emailed) dialog('<h2>Prévenir ' + esc(a.name) + '</h2><div class="acts">' + msgButtons(j.appointment, 'decline') + '</div>', null); }); return true; }
          toast('Erreur, réessayez.'); return false;
        });
      });
    }
    if (act === 'message') {
      dialog('<h2>Écrire à ' + esc(a.name) + '</h2><p class="small">La cliente reçoit un courriel aux couleurs du studio, signé Dior Braid Studio. Elle peut y répondre directement.</p><label>Votre message<textarea name="text" rows="5" required placeholder="Ex. : Pouvez-vous m’envoyer une photo de vos cheveux actuels ?"></textarea></label>', function (f) {
        if (!f.text.value.trim()) return false;
        return api('POST', 'message', { id: a.id, text: f.text.value }).then(function (j) {
          if (j.ok && j.emailed) { toast('Message envoyé à ' + a.name + '.'); load(); return true; }
          toast(j.ok ? 'Le courriel n’est pas encore activé — utilisez Texto pour l’instant.' : 'Envoi impossible.'); return !!j.ok;
        });
      });
    }
    if (act === 'note') {
      dialog('<h2>Note privée</h2><label>Visible seulement par vous<textarea name="note" rows="4">' + esc(a.owner_note || '') + '</textarea></label>', function (f) {
        return api('POST', 'note', { id: a.id, note: f.note.value }).then(function (j) { if (j.ok) { toast('Note enregistrée.'); load(); } return !!j.ok; });
      });
    }
  });
  d.querySelectorAll('[data-new]').forEach(function (nb) { nb.addEventListener('click', newAppt); });
  function newAppt() {
    var opts = (DATA.services || []).map(function (s) { return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
    dialog('<h2>Nouveau rendez-vous</h2><label>Prestation<select name="service">' + opts + '</select></label><label>Nom<input name="name" required></label><label>Téléphone<input name="phone" type="tel"></label><label>Courriel<input name="email" type="email"></label>' +
      '<div class="grid2" style="margin:0"><label>Date<input type="date" name="date" required value="' + cursor + '"></label><label>Heure<input type="time" name="time" required></label></div><label>Durée (minutes)<input type="number" name="duration" min="15" step="15" required></label>' +
      '<label>Langue<select name="lang"><option value="fr">Français</option><option value="en">English</option></select></label>',
      function (f) {
        return api('POST', 'create', { service: f.service.value, name: f.name.value, phone: f.phone.value, email: f.email.value, date: f.date.value, time: f.time.value, duration: +f.duration.value, lang: f.lang.value })
          .then(function (j) { if (j.ok) { toast('Rendez-vous ajouté.'); load(); return true; } toast(j.error === 'conflict' ? 'Ce créneau est déjà pris.' : 'Vérifiez le nom, un téléphone ou courriel, la date, l’heure et la durée.'); return false; });
      });
  }

  // ---------------------------------------------------------------- dialog
  function dialog(html, onOk) {
    var dl = d.getElementById('dlg'), f = d.getElementById('dlg-form');
    d.getElementById('dlg-body').innerHTML = html;
    d.getElementById('dlg-ok').hidden = !onOk;
    f.onsubmit = function (ev) {
      if (!onOk) return;
      if (ev.submitter && ev.submitter.value === 'cancel') return;
      ev.preventDefault();
      if (!f.reportValidity()) return;
      Promise.resolve(onOk(f)).then(function (ok) { if (ok) dl.close(); });
    };
    dl.showModal();
  }

  // tabs
  d.querySelectorAll('[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      d.querySelectorAll('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      d.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== b.getAttribute('data-tab'); });
    });
  });
})();
