/* Workouts app: screens, logging, timers. Talks to your Apps Script backend. */
(function () {
  'use strict';
  var VERSION = '1.8';
  var E = window.Engine, B = window.Bank, FIG = window.Figures;
  var app = document.getElementById('app');

  // ---------------------------------------------------------------- storage
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function drop(k) { try { localStorage.removeItem(k); } catch (e) { } }

  var S = {
    cfg: load('wo_cfg', null),
    data: load('wo_data', { sessions: [], sets: [], weights: [], hockey: [], dayStatus: [], custom: [], settings: {} }),
    form: load('wo_form', {}),
    active: load('wo_active', null),
    outbox: load('wo_outbox', []),
    screen: 'home', sheet: null, ui: { tips: {}, lib: { q: '', f: 'all' }, prog: {} }, toast: null, syncing: false, online: true
  };
  var today = function () { return E.ymd(new Date()); };

  function defaultsForm() {
    var f = S.form || {};
    var t = today();
    var base = { loc: f.loc || 'school', students: !!f.students, type: f.type || 'best', time: f.time || 30 };
    if (f.date === t) { base.energy = f.energy || 0; base.soreness = f.soreness || 0; base.sleep = f.sleep || 0; base.ate = !!f.ate; base.comment = f.comment || ''; }
    else { base.energy = 0; base.soreness = 0; base.sleep = 0; base.ate = false; base.comment = ''; }
    base.date = t;
    S.form = base;
  }
  defaultsForm();
  function saveForm() { save('wo_form', S.form); }
  function saveActive() { if (S.active) save('wo_active', S.active); else drop('wo_active'); }

  // ---------------------------------------------------------------- API
  function api(action, data, ms) {
    if (!S.cfg) return Promise.reject(new Error('Not connected'));
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 30000) : null;
    return fetch(S.cfg.api, { method: 'POST', body: JSON.stringify({ pass: S.cfg.pass, action: action, data: data || {} }), signal: ctrl ? ctrl.signal : undefined, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (timer) clearTimeout(timer); if (!j.ok) { var e = new Error(j.error || 'Request failed'); e.code = j.code; throw e; } return j; })
      .catch(function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  // Writes go through an outbox so nothing is lost on bad gym Wi-Fi.
  function write(action, data) {
    S.outbox.push({ action: action, data: data, at: Date.now() });
    save('wo_outbox', S.outbox);
    flush();
  }
  function flush() {
    if (S.syncing || !S.outbox.length || !S.cfg) return;
    S.syncing = true;
    var job = S.outbox[0];
    api(job.action, job.data).then(function () {
      S.outbox.shift(); save('wo_outbox', S.outbox); S.syncing = false; S.online = true;
      if (S.outbox.length) flush(); else refreshBadge();
    }).catch(function (e) {
      S.syncing = false; S.online = false; refreshBadge();
      if (e.code === 'auth') { S.outbox.shift(); save('wo_outbox', S.outbox); }
      setTimeout(flush, 20000);
    });
  }
  function refreshBadge() { var el = document.getElementById('syncnote'); if (el) el.innerHTML = syncNote(); }
  function syncNote() { return S.outbox.length ? '<span class="tiny muted">' + S.outbox.length + ' change' + (S.outbox.length > 1 ? 's' : '') + ' waiting to sync</span>' : ''; }
  function pull() {
    return api('state').then(function (j) {
      // keep local items still waiting in the outbox
      var d = j.data;
      S.outbox.forEach(function (job) { applyLocal(job.action, job.data, d); });
      S.data = d; save('wo_data', S.data); S.online = true;
      if (!S.active || S.screen === 'home') render();
    }).catch(function (e) {
      S.online = false;
      if (e.code === 'auth') { toast('Passcode was rejected. Check Settings.'); }
    });
  }
  // Mirror a write into local data immediately.
  function applyLocal(action, d, data) {
    data = data || S.data;
    if (action === 'saveSession') {
      data.sessions = data.sessions.filter(function (s) { return s.id !== d.session.id; }).concat([d.session]);
      data.sets = data.sets.filter(function (r) { return r.sid !== d.session.id; }).concat(d.sets.map(function (r) { r.sid = d.session.id; r.date = d.session.date; return r; }));
    } else if (action === 'deleteSession') {
      data.sessions = data.sessions.filter(function (s) { return s.id !== d.id; }); data.sets = data.sets.filter(function (r) { return r.sid !== d.id; });
    } else if (action === 'saveWeight') {
      data.weights = data.weights.filter(function (w) { return w.date !== d.date; }).concat([{ date: d.date, lb: String(d.lb) }]);
    } else if (action === 'setHockey') {
      data.hockey = d.dates.map(function (x) { return { date: x.date, time: x.time }; });
    } else if (action === 'setDayStatus') {
      data.dayStatus = data.dayStatus.filter(function (x) { return x.date !== d.date; }); if (d.status) data.dayStatus.push({ date: d.date, status: d.status });
    } else if (action === 'addExercise') {
      data.custom = data.custom.filter(function (x) { return x.id !== d.ex.id; }).concat([d.ex]);
    } else if (action === 'deleteExercise') {
      data.custom = data.custom.filter(function (x) { return x.id !== d.id; });
    } else if (action === 'saveSettings') {
      data.settings = data.settings || {}; for (var k in d.settings) data.settings[k] = d.settings[k];
    }
  }
  function commit(action, d) { applyLocal(action, d); save('wo_data', S.data); write(action, d); }

  // ---------------------------------------------------------------- helpers
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function fmtShort(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  var DOWS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function nice(dateStr, withDow) { var d = E.parse(dateStr); return (withDow ? DOWS[d.getDay()].slice(0, 3) + ', ' : '') + MONS[d.getMonth()] + ' ' + d.getDate(); }
  function allEx() { return E.bank((S.data.custom || []).concat(S.active && S.active.plan && S.active.plan.newEx || [])); }
  function exById(id) { return E.byIdIn(allEx(), id); }
  function settings() { var s = S.data.settings || {}; return { plannedDays: s.plannedDays || [1, 4, 5, 6], powerStart: s.powerStart || '2027-01-01', hockeyDay: s.hockeyDay == null ? 2 : s.hockeyDay, hockeyTime: s.hockeyTime || '22:30' }; }
  function toast(msg) { S.toast = msg; renderToast(); clearTimeout(S.toastT); S.toastT = setTimeout(function () { S.toast = null; renderToast(); }, 2800); }
  function renderToast() { var t = document.getElementById('toast'); if (t) t.remove(); if (S.toast) { var d = document.createElement('div'); d.id = 'toast'; d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = S.toast; document.body.appendChild(d); } }

  var IC = {
    chart: '<path d="M3 20h18M6 16v-5M11 16V6M16 16v-8"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="M6 12l4 4 8-8"/>',
    school: '<path d="M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6"/>', home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v11h14V10"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', dumbbell: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
    bike: '<circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="M6 17l4-8h5l3 8M9 6h3"/>', run: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
    ipad: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M11 17h2"/>', leaf: '<path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19l7-7"/>',
    puck: '<ellipse cx="12" cy="10" rx="8" ry="3.5"/><path d="M4 10v4c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-4"/>', scale: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 10a5 5 0 0 1 8 0M12 10l1.5-2"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', chev: '<path d="M9 6l6 6-6 6"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4"/>', book: '<path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM20 19v2H6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    play: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'
  };
  function ic(name, size, sw) { return '<svg width="' + (size || 22) + '" height="' + (size || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[name] + '</svg>'; }

  // ---------------------------------------------------------------- prescriptions
  function loadText(it) {
    if (it.kind === 'cardio' || it.kind === 'video') return '';
    if (it.unit === 'bw' || it.load === 0) return 'bodyweight';
    if (it.unit === 'stack') return it.load ? 'stack ' + it.load : 'pick a weight';
    if (it.load == null) return it.unit === 'each' ? 'pick a pair' : 'pick a weight';
    return it.load + ' lb' + (it.unit === 'each' ? ' each' : it.unit === 'total' ? ' total' : '');
  }
  function rx(it, rounds) {
    if (it.kind === 'cardio' || it.kind === 'video') return it.minutes + ' min · ' + (it.target || '');
    var core = it.kind === 'time' ? rounds + ' × ' + it.seconds + ' s' : rounds + ' × ' + it.reps;
    var l = loadText(it);
    return core + (l ? ' · ' + l : '');
  }

  // ---------------------------------------------------------------- render root
  function render() {
    var html = '';
    if (!S.cfg) html = scrSetup();
    else html = (SCREENS[S.screen] || SCREENS.home)();
    app.innerHTML = html;
    var old = document.getElementById('sheetwrap'); if (old) old.remove();
    if (S.sheet) {
      var w = document.createElement('div'); w.id = 'sheetwrap';
      w.innerHTML = '<div class="scrim" data-a="closeSheet"></div><div class="sheet" role="dialog" aria-modal="true">' + (SHEETS[S.sheet.type] || function () { return ''; })() + '</div>';
      document.body.appendChild(w);
      document.body.style.overflow = 'hidden';
    } else document.body.style.overflow = '';
    tick();
  }
  function openSheet(type, extra) { var y = window.scrollY; S.sheet = Object.assign({ type: type }, extra || {}); render(); window.scrollTo(0, y); var sh = document.querySelector('.sheet'); if (sh) sh.scrollTop = 0; }
  function closeSheet() { var y = window.scrollY; S.sheet = null; render(); window.scrollTo(0, y); }

  // ---------------------------------------------------------------- setup
  function scrSetup() {
    return '<div class="col" style="gap:18px;padding-top:30px">' +
      '<span class="eyebrow">One-time setup</span><h1>Connect your log</h1>' +
      '<p class="muted" style="margin:0;line-height:1.5">Paste the Web app address from Apps Script (it ends in <b>/exec</b>) and the passcode you chose. This phone remembers both.</p>' +
      '<label class="lab" for="su-api">Web app address</label><input id="su-api" type="url" autocomplete="off" autocapitalize="off" placeholder="https://script.google.com/macros/s/.../exec" value="' + esc(window.WORKOUT_API || (S.cfgDraft && S.cfgDraft.api) || '') + '">' +
      '<label class="lab" for="su-pass">Passcode</label><input id="su-pass" type="password" autocomplete="off" value="">' +
      '<div id="su-msg"></div>' +
      '<button class="btn" data-a="connect">Connect</button></div>';
  }
  function connect() {
    var a = document.getElementById('su-api').value.trim(), p = document.getElementById('su-pass').value.trim();
    var msg = document.getElementById('su-msg');
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(a)) { msg.innerHTML = '<div class="warn">That address should start with https://script.google.com/macros/s/ and end in /exec.</div>'; return; }
    if (!p) { msg.innerHTML = '<div class="warn">Enter your passcode.</div>'; return; }
    S.cfgDraft = { api: a };
    msg.innerHTML = '<div class="row muted"><div class="spin" style="width:24px;height:24px;border-width:3px"></div>Connecting…</div>';
    var prev = S.cfg; S.cfg = { api: a, pass: p };
    api('ping').then(function (j) {
      save('wo_cfg', S.cfg); S.screen = 'home'; render(); pull(); flush();
      if (!j.gemini) toast('Connected. Gemini key not found yet, so workouts will be built offline.'); else toast('Connected');
    }).catch(function (e) {
      S.cfg = prev;
      msg.innerHTML = '<div class="warn">' + esc(e.code === 'auth' ? 'Wrong passcode.' : 'Could not connect. Check the address, and that the deployment is set to "Anyone". (' + e.message + ')') + '</div>';
    });
  }

  // ---------------------------------------------------------------- home
  function weekDays() {
    var t = today(), ws = E.weekStart(t), st = settings(), out = [];
    var hockey = (S.data.hockey || []).map(function (h) { return h.date; });
    for (var i = 0; i < 7; i++) {
      var d = E.addDays(ws, i), dow = i;
      var sess = (S.data.sessions || []).filter(function (s) { return s.date === d && s.status !== 'sample'; });
      var ds = (S.data.dayStatus || []).filter(function (x) { return x.date === d; })[0];
      var hk = hockey.indexOf(d) >= 0, status;
      if (sess.length) status = 'done';
      else if (ds && ds.status) status = ds.status;
      else if (d < t) status = hk ? 'done' : (st.plannedDays.indexOf(dow) >= 0 ? 'skip' : 'rest');
      else if (d === t) status = 'now';
      else status = 'up';
      out.push({ date: d, dow: dow, n: E.parse(d).getDate(), status: status, hockey: hk, today: d === t, count: sess.length });
    }
    return out;
  }
  function dotHtml(st) {
    if (st === 'done') return '<span class="dot done">' + ic('check', 18, 3) + '</span>';
    if (st === 'skip') return '<span class="dot skip">' + ic('x', 15, 3) + '</span>';
    if (st === 'rest') return '<span class="dot rest"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></span>';
    if (st === 'now') return '<span class="dot now"><span style="width:10px;height:10px;border-radius:50%;background:var(--gold)"></span></span>';
    return '<span class="dot up"></span>';
  }
  var STATUS_WORD = { done: 'done', skip: 'skipped', rest: 'rest', now: 'today', up: 'upcoming' };

  function weighDue() {
    var ws = (S.data.weights || []).map(function (w) { return w.date; }).sort();
    var last = ws[ws.length - 1];
    if (load('wo_snooze', '') === today()) return null;
    if (!last) return 'Log a starting weight.';
    var d = E.diffDays(today(), last);
    return d >= 14 ? 'It\'s been ' + Math.floor(d / 7) + ' weeks. Pick a morning.' : null;
  }

  SCREENS = {};
  var SCREENS;
  SCREENS = {
    home: function () {
      var f = S.form, days = weekDays(), wd = weighDue(), t = today();
      var ws = E.weekStart(t), we = E.addDays(ws, 6);
      var resume = S.active && S.active.phase !== 'overview' ? '<button class="btn" data-a="resume">Resume workout ' + ic('arrow') + '</button>' : '';
      var h = '';
      h += '<div class="between"><div class="col" style="gap:4px"><span class="eyebrow">' + DOWS[E.parse(t).getDay()].toUpperCase() + ' · ' + nice(t).toUpperCase() + '</span><h1>Ready to train</h1></div>' +
        '<button class="iconbtn" aria-label="Menu" data-a="sheet" data-t="menu">' + ic('menu') + '</button></div>';
      h += resume;
      // week
      h += '<section class="card col" style="border-radius:18px"><div class="between"><h2>This week</h2><div class="row"><span class="small muted">' + nice(ws) + '–' + E.parse(we).getDate() + '</span>' +
        '<button class="chip row" style="gap:6px;min-height:44px" data-a="sheet" data-t="hockey">' + ic('puck', 20) + 'Hockey</button></div></div><div class="week">';
      days.forEach(function (d) {
        h += '<button class="day' + (d.today ? ' today' : '') + '" data-a="sheet" data-t="day" data-d="' + d.date + '">' +
          '<span class="tiny" style="font-weight:600;color:' + (d.today ? 'var(--gold)' : 'var(--muted)') + '">' + 'SMTWTFS'[d.dow] + '</span>' +
          '<span style="font-size:18px;font-weight:600">' + d.n + '</span>' + dotHtml(d.status) +
          '<span class="puck" style="background:' + (d.hockey ? 'var(--blue)' : 'transparent') + '"></span>' +
          '<span class="sr">' + DOWS[d.dow] + ', ' + STATUS_WORD[d.status] + (d.hockey ? ', hockey' : '') + '</span></button>';
      });
      h += '</div><div class="legend"><span><i class="puck" style="width:10px;height:10px;background:var(--green)"></i>Done</span><span><i style="width:10px;height:10px;border-radius:50%;border:2px solid var(--orange)"></i>Skipped</span>' +
        '<span><i style="width:10px;height:10px;border-radius:50%;background:var(--dim)"></i>Rest</span><span><i style="width:10px;height:10px;border-radius:50%;border:2px dashed var(--dim)"></i>Upcoming</span><span><i class="puck" style="width:16px;background:var(--blue)"></i>Hockey</span></div></section>';
      if (wd) h += '<div class="banner">' + '<span style="color:var(--gold)">' + ic('scale', 26) + '</span><div style="flex:1;min-width:0" class="col"><b style="font-size:16px">Weigh-in due</b><span class="small" style="color:#CFC6A8;margin-top:-10px">' + wd + '</span></div>' +
        '<button class="chip" style="background:var(--gold);color:#111;border-color:var(--gold);min-height:44px" data-a="sheet" data-t="weigh">Log weight</button><button class="iconbtn" style="border:none;background:none;width:44px" aria-label="Dismiss weigh-in reminder for today" data-a="snooze">' + ic('x', 20, 2.5) + '</button></div>';
      // where
      h += '<section class="col"><h2>Where</h2><div class="grid3">' +
        tile('loc', 'school', 'School', 'school', f.loc === 'school') + tile('loc', 'home', 'Home', 'home', f.loc === 'home') + tile('loc', 'out', 'Outside', 'sun', f.loc === 'out') + '</div>';
      if (f.loc === 'school') h += '<div class="between card" style="padding:10px 10px 10px 16px;border-radius:14px"><span style="font-weight:500">Students present?</span><div class="row" style="gap:6px">' +
        '<button class="seg' + (!f.students ? ' on' : '') + '" style="width:64px" aria-pressed="' + !f.students + '" data-a="form" data-k="students" data-v="0">No</button>' +
        '<button class="seg' + (f.students ? ' on' : '') + '" style="width:64px" aria-pressed="' + !!f.students + '" data-a="form" data-k="students" data-v="1">Yes</button></div></div>';
      h += '</section>';
      // type
      h += '<section class="col"><h2>Workout type</h2><div class="grid3">' +
        tile('type', 'best', 'Best fit', 'target', f.type === 'best') + tile('type', 'strength', 'Strength', 'dumbbell', f.type === 'strength') + tile('type', 'cardio', 'Machine', 'bike', f.type === 'cardio') +
        tile('type', 'run', 'Run', 'run', f.type === 'run') + tile('type', 'hiit', 'iPad HIIT', 'ipad', f.type === 'hiit') + tile('type', 'recovery', 'Recovery', 'leaf', f.type === 'recovery') + '</div></section>';
      // time
      h += '<section class="col"><h2>Time available</h2><div class="grid3">' + [20, 30, 45].map(function (m) {
        return '<button class="seg' + (f.time === m ? ' on' : '') + '" style="height:52px" aria-pressed="' + (f.time === m) + '" data-a="form" data-k="time" data-v="' + m + '">' + m + ' min</button>';
      }).join('') + '</div></section>';
      // feel
      h += '<section class="col" style="gap:14px"><h2>How do you feel?</h2>' +
        rateRow('energy', 'Energy', '1 forcing it · 4 great') + rateRow('soreness', 'Soreness', '1 none · 4 very sore') + rateRow('sleep', 'Sleep', '1 poor · 4 great') + '</section>';
      h += '<button class="togglerow' + (f.ate ? ' on' : '') + '" aria-pressed="' + !!f.ate + '" data-a="form" data-k="ate" data-v="' + (f.ate ? 0 : 1) + '"><span style="flex:1" class="col"><b style="font-size:17px;font-weight:600">Ate in the last hour</b><span class="small muted" style="margin-top:-9px">No running, jumping or hard core work</span></span><span class="switch' + (f.ate ? ' on' : '') + '"><span></span></span></button>';
      h += '<section class="col" style="gap:10px"><label class="lab" for="pre-note">Anything I should know?</label><textarea id="pre-note" rows="3" data-in="comment" placeholder="e.g., adductor a little tight, only have 25 min">' + esc(f.comment) + '</textarea></section>';
      h += '<div class="col" style="gap:8px"><button class="btn" data-a="start">' + (S.active && S.active.phase !== 'overview' ? 'Start a new workout' : 'Start workout') + ' ' + ic('arrow', 22, 2.5) + '</button>' +
        '<span class="small muted" style="text-align:center">Built from your log, this week and your answers above</span><div id="syncnote" style="text-align:center">' + syncNote() + '</div></div>';
      return h;
    },

    building: function () {
      return '<div class="col" style="gap:20px;align-items:center;justify-content:center;min-height:70vh;text-align:center"><div class="spin"></div><h1 style="font-size:32px">Building your workout</h1><p class="muted" style="margin:0" id="build-msg">Reading your log and today\'s answers. This usually takes 10 to 30 seconds.</p></div>';
    },

    overview: function () {
      var A = S.active, p = A.plan, f = A.form;
      var locTxt = f.loc === 'school' ? 'School · ' + (f.students ? 'students' : 'no students') : f.loc === 'home' ? 'Home' : 'Outside';
      var h = '<div class="row"><button class="iconbtn" aria-label="Back to home" data-a="cancelPlan">' + ic('back', 22, 2.5) + '</button><span class="eyebrow">Today\'s workout</span></div>';
      h += '<div class="col"><h1>' + esc(p.title) + '</h1><div class="row" style="flex-wrap:wrap;gap:8px"><span class="pill">' + locTxt + '</span><span class="pill">' + f.time + ' min</span><span class="pill">Effort ' + esc(p.effort) + '</span></div></div>';
      if (p.offline) h += '<div class="warn">Built offline from your rules' + (p.reason ? ' (' + esc(p.reason) + ')' : '') + '. It still follows everything in your plan.' + (p.detail ? '<div class="tiny" style="margin-top:6px;opacity:.75;word-break:break-word">' + esc(p.detail) + '</div>' : '') + '</div>';
      if (p.why) h += '<div class="card col" style="gap:6px;padding:14px 16px"><span class="tiny muted" style="font-weight:700;letter-spacing:1.2px">WHY THIS WORKOUT</span><p style="margin:0;font-size:16px;line-height:1.45;color:var(--text2)">' + esc(p.why) + '</p></div>';
      p.stations.forEach(function (st, i) {
        h += '<div class="card col" style="gap:8px;padding-bottom:8px"><div class="row" style="gap:12px"><span class="badge">' + 'ABC'[i] + '</span><div class="col" style="gap:2px;min-width:0"><b style="font-size:18px">' + esc(st.name) + '</b><span class="small muted">' + stationMeta(st) + '</span></div></div>' +
          (st.note ? '<span class="small muted">' + esc(st.note) + '</span>' : '') + '<div class="col" style="gap:0;border-top:1px solid var(--line)">';
        st.items.forEach(function (it) {
          var isNew = (p.newEx || []).some(function (x) { return x.id === it.id; }) && !(S.data.custom || []).some(function (x) { return x.id === it.id; });
          h += '<button class="exrow" data-a="guide" data-id="' + it.id + '"><span style="flex:1;min-width:0" class="col"><span style="font-size:17px;font-weight:600">' + esc(it.name) + (isNew ? ' <span class="tiny" style="color:var(--gold);font-weight:700;letter-spacing:1px">NEW</span>' : '') + '</span><span class="small muted" style="margin-top:-10px">' + esc(rx(it, st.rounds)) + '</span></span>' +
            '<span class="row small" style="gap:4px;color:var(--gold);font-weight:600;flex:none">How to' + ic('chev', 18, 2.5) + '</span></button>';
        });
        h += '</div></div>';
      });
      if (p.newExercise) h += '<div class="card col" style="gap:8px"><span class="tiny" style="color:var(--gold);font-weight:700;letter-spacing:1.2px">SUGGESTED NEW EXERCISE</span><b>' + esc(p.newExercise.name) + '</b><span class="small muted">' + esc(p.newExercise.why || '') + '</span><button class="btn2" data-a="addSuggested">' + ic('plus') + 'Add to my library</button></div>';
      h += '<div class="col" style="gap:6px"><button class="btn" data-a="go">Start Station A ' + ic('arrow', 22, 2.5) + '</button><button class="link" data-a="rebuild">Rebuild this workout</button></div>';
      return h;
    },

    station: function () {
      var A = S.active, p = A.plan, i = A.idx, st = p.stations[i], letter = 'ABC'[i];
      // Sticky header: station + total clocks stay on screen while you scroll the rounds.
      var h = '<div class="stick"><div class="between" style="gap:12px"><div class="col" style="gap:3px;min-width:0"><span class="eyebrow">Station ' + letter + ' of ' + p.stations.length + '</span>' +
        '<b class="stname">' + esc(st.name) + '</b><span class="muted" style="font-size:15px">Total <span id="clk-total" style="font-variant-numeric:tabular-nums">' + fmt((Date.now() - A.startedAt) / 1000) + '</span></span></div>' +
        '<div class="clock" role="timer" aria-label="Station time"><span class="tiny muted" style="font-weight:700;letter-spacing:1.2px">STATION</span><b id="clk-station">' + fmt((Date.now() - A.stationStart) / 1000) + '</b></div></div>';
      h += '<div class="prog" aria-hidden="true" style="grid-template-columns:repeat(' + p.stations.length + ',minmax(0,1fr))">' + p.stations.map(function (_, k) { return '<span class="' + (k < i ? 'dn' : k === i ? 'on' : '') + '"></span>'; }).join('') + '</div></div>';
      h += '<div class="callout"><span style="color:var(--gold);flex:none;margin-top:1px">' + ic('clock') + '</span><span>' + stationInstr(st) + '</span></div>';
      // The exercises at a glance, each with a How-to pop-up.
      h += '<div class="card col" style="gap:0;padding:6px 16px">';
      st.items.forEach(function (it, j) {
        var known = !!exById(it.id);
        h += '<div class="exline"><div class="col" style="gap:2px;min-width:0;flex:1"><span style="font-size:18px;font-weight:700">' + esc(it.name) + '</span>' +
          (it.added ? '<span class="small" style="color:var(--gold2);font-weight:600">Added by you · ' + it.sets + ' set' + (it.sets > 1 ? 's' : '') + '</span>' : '<span class="small muted">' + esc(rx(it, st.rounds)) + '</span>') + '</div>' +
          (known ? '<button class="howto" data-a="guide" data-id="' + esc(it.id) + '" aria-label="How to do ' + esc(it.name) + '">' + ic('info', 18) + 'How to</button>' : '') +
          (it.added ? '<button class="link" style="min-height:40px;flex:none" data-a="removeAdded" data-j="' + j + '">Remove</button>' : '') + '</div>';
      });
      h += '</div>';
      // Then the log, one section per round, every exercise listed inside it.
      var maxR = 0; A.logs[i].forEach(function (L) { maxR = Math.max(maxR, L.length); });
      var allCardio = st.items.every(function (x) { return x.kind === 'cardio' || x.kind === 'video'; });
      for (var r = 0; r < maxR; r++) {
        h += '<section class="round">';
        if (!allCardio) h += '<div class="between"><h2 class="rhead">Round ' + (r + 1) + ' <span class="muted">of ' + maxR + '</span></h2>' + (r < maxR - 1 && st.restBetweenRounds ? '<span class="tiny muted">then ' + st.restBetweenRounds + ' s rest</span>' : '') + '</div>';
        st.items.forEach(function (it, j) { if (A.logs[i][j].length > r) h += roundRow(i, j, r, it, st); });
        h += '</section>';
      }
      h += addExerciseForm(i);
      h += '<span class="small muted">Change only what you didn\'t hit as planned. Edited numbers turn gold.</span>';
      var last = i === p.stations.length - 1;
      h += '<div class="col" style="gap:8px"><button class="btn" data-a="doneStation">' + ic('check', 22, 3) + 'Completed Station ' + letter + '</button>';
      h += S.ui.confirmEnd ? '<div class="row"><button class="btn2" style="flex:1" data-a="endEarly">End now</button><button class="btn2" style="flex:1" data-a="keepGoing">Keep going</button></div>' : '<button class="link" data-a="askEnd">End workout early</button>';
      h += '</div>';
      return h;
    },

    brk: function () {
      var A = S.active, p = A.plan, nx = p.stations[A.idx + 1];
      var left = Math.max(0, (A.breakEnd - Date.now()) / 1000), C = 691.15;
      var h = '<div class="between"><h1 style="font-size:16px;font-family:Inter;letter-spacing:1.5px;color:var(--gold)">WATER BREAK</h1><span class="muted" style="font-size:15px">Total <span id="clk-total">' + fmt((Date.now() - A.startedAt) / 1000) + '</span></span></div>';
      h += '<div class="ring" role="timer" aria-label="Water break time left"><svg width="240" height="240" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="110" fill="none" stroke="#1F2227" stroke-width="12"/>' +
        '<circle id="brk-ring" cx="120" cy="120" r="110" fill="none" stroke="#F2B632" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + (C * (1 - left / A.breakTotal)).toFixed(1) + '" transform="rotate(-90 120 120)"/></svg>' +
        '<div><b id="brk-left">' + fmtShort(left) + '</b><span class="muted" style="font-size:15px" id="brk-msg">' + (left > 0 ? 'Drink some water' : 'Time\'s up. Let\'s go') + '</span></div></div>';
      h += '<div class="row muted" style="justify-content:center;font-size:15px;gap:8px">' + ic('bell', 18) + 'A chime plays at 0:00</div>';
      h += '<div class="grid2"><button class="btn2" data-a="addBreak">+15 s</button><button class="btn2" data-a="skipBreak">Skip break</button></div>';
      h += '<div class="card col" style="gap:8px"><span class="tiny muted" style="font-weight:700;letter-spacing:1.2px">UP NEXT · STATION ' + 'ABC'[A.idx + 1] + '</span><b style="font-size:22px">' + esc(nx.name) + '</b>' +
        nx.items.map(function (it) { return '<span style="color:var(--text2)">' + esc(it.name) + ' · ' + esc(rx(it, nx.rounds)) + '</span>'; }).join('') + setupNote(nx) + '</div>';
      h += '<button class="btn" data-a="nextStation">Start Station ' + 'ABC'[A.idx + 1] + ' ' + ic('arrow', 22, 2.5) + '</button>';
      return h;
    },

    finish: function () {
      var A = S.active, p = A.plan, q = B.QUOTES[A.quote || 0];
      var dur = (A.finishedAt - A.startedAt) / 1000, changes = countChanges(A);
      var done = A.endedEarly ? A.completed : p.stations.length;
      var h = '<div class="col" style="align-items:center;gap:10px;text-align:center"><span class="dot done" style="width:56px;height:56px">' + ic('check', 30, 3) + '</span><h1 style="font-size:40px">' + (A.endedEarly ? 'Workout saved early' : 'Workout complete') + '</h1><span class="muted" style="font-size:15px">' + nice(A.date, true) + ' · ' + esc(p.title) + '</span></div>';
      h += '<div class="grid3"><div class="stat"><b>' + fmt(dur) + '</b><span class="tiny muted">Total time</span></div><div class="stat"><b>' + done + ' of ' + p.stations.length + '</b><span class="tiny muted">Stations</span></div><div class="stat"><b style="color:' + (changes ? 'var(--gold2)' : 'var(--text)') + '">' + changes + '</b><span class="tiny muted">Sets changed</span></div></div>';
      h += '<figure class="quote"><svg width="28" height="22" viewBox="0 0 28 22" fill="#F2B632" aria-hidden="true"><path d="M0 22V13C0 5.5 4 1.3 11 0l1 3.5C8.5 4.6 6.8 7 6.6 10H11v12H0zm16 0V13c0-7.5 4-11.7 11-13l1 3.5c-3.5 1.1-5.2 3.5-5.4 6.5H27v12H16z"/></svg><blockquote>' + esc(q[0]) + '</blockquote><figcaption>' + esc(q[1]) + '</figcaption></figure>';
      h += '<section class="col"><h2>How hard was it? <span class="small muted" style="font-family:Inter;text-transform:none;letter-spacing:0;font-weight:500">Optional</span></h2><div class="grid3">' + ['Easier', 'About right', 'Harder'].map(function (x) {
        return '<button class="seg' + (A.feel === x ? ' on' : '') + '" style="height:52px;font-size:16px" aria-pressed="' + (A.feel === x) + '" data-a="feel" data-v="' + x + '">' + x + '</button>';
      }).join('') + '</div></section>';
      h += '<section class="col" style="gap:10px"><label class="lab" for="post-note">Feedback for next time</label><textarea id="post-note" rows="4" data-in="feedback" placeholder="Leave blank if it went as planned">' + esc(A.feedback || '') + '</textarea></section>';
      if (p.newExercise && !A.addedSuggestion) h += '<div class="card col" style="gap:8px"><span class="tiny" style="color:var(--gold);font-weight:700;letter-spacing:1.2px">SUGGESTED NEW EXERCISE</span><b>' + esc(p.newExercise.name) + '</b><span class="small muted">' + esc(p.newExercise.why || '') + '</span><button class="btn2" data-a="addSuggested">' + ic('plus') + 'Add to my library</button></div>';
      h += '<button class="btn" data-a="saveWorkout">Save workout</button>';
      return h;
    },

    library: function () {
      var h = '<div class="row"><button class="iconbtn" aria-label="Back to home" data-a="home">' + ic('back', 22, 2.5) + '</button><span class="eyebrow">Exercise library</span></div>';
      h += '<div class="between"><h1>' + allEx().length + ' exercises</h1><button class="chip row" style="gap:6px;min-height:44px" data-a="sheet" data-t="addEx">' + ic('plus', 18) + 'Add</button></div>';
      h += '<input type="search" id="lib-q" placeholder="Search" value="' + esc(S.ui.lib.q) + '" data-in="libq" aria-label="Search exercises">';
      var F = [['all', 'All'], ['legs', 'Legs'], ['push', 'Push'], ['pull', 'Pull'], ['core', 'Core'], ['power', 'Power'], ['groin', 'Hips & groin'], ['cardio', 'Cardio'], ['mobility', 'Mobility'], ['mine', 'Added by me']];
      h += '<div class="row" style="flex-wrap:wrap;gap:8px">' + F.map(function (x) { return '<button class="chip' + (S.ui.lib.f === x[0] ? ' on' : '') + '" data-a="libf" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
      h += '<div class="list" id="lib-list">' + libList() + '</div>';
      return h;
    },

    progress: function () { return progressScreen(); },
    settings: function () { return settingsScreen(); }
  };

  function tile(k, v, label, icon, on) { return '<button class="tile' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-a="form" data-k="' + k + '" data-v="' + v + '">' + ic(icon) + label + '</button>'; }
  function rateRow(k, label, hint) {
    var v = S.form[k] || 0;
    return '<div class="rate"><div class="col" style="gap:2px;min-width:0"><b style="font-size:17px;font-weight:600">' + label + '</b><span class="tiny muted">' + hint + '</span></div><div class="row" style="gap:5px">' +
      [1, 2, 3, 4].map(function (n) { return '<button class="rb' + (v === n ? ' on' : '') + '" aria-label="' + label + ' ' + n + '" aria-pressed="' + (v === n) + '" data-a="form" data-k="' + k + '" data-v="' + n + '">' + n + '</button>'; }).join('') + '</div></div>';
  }
  function stationMeta(st) {
    var cardio = st.items.every(function (x) { return x.kind === 'cardio' || x.kind === 'video'; });
    if (cardio) return st.items.map(function (x) { return x.minutes + ' min'; }).join(' + ');
    return st.rounds + ' round' + (st.rounds > 1 ? 's' : '') + ' back-to-back · ' + st.restBetweenRounds + ' s between rounds';
  }
  function stationInstr(st) {
    var cardio = st.items.every(function (x) { return x.kind === 'cardio' || x.kind === 'video'; });
    if (cardio) return esc(st.items[0].target || 'Steady effort') + (st.items[0].id === 'hiit_video' ? ' <a href="https://www.youtube.com/results?search_query=' + encodeURIComponent(searchFrom(st.items[0].target)) + '" target="_blank" rel="noopener">Open YouTube</a>' : '');
    var same = sameDumbbell(st);
    var note = (st.note || '').trim(); if (/^back[- ]to[- ]back\.?$/i.test(note)) note = '';
    return st.rounds + ' rounds, back-to-back. Rest <strong style="color:var(--text)">' + st.restBetweenRounds + ' s</strong> between rounds.' + (same ? ' ' + same : '') + (note ? ' ' + esc(note) : '');
  }
  function searchFrom(t) { var m = /"([^"]+)"/.exec(t || ''); return m ? m[1] : 'low impact HIIT workout'; }
  function sameDumbbell(st) {
    var db = st.items.filter(function (x) { return x.eq === 'db' && x.load; });
    if (db.length >= 2 && db.every(function (x) { return x.load === db[0].load; })) return 'One ' + db[0].load + ' lb ' + (db.some(function (x) { return x.unit === 'each'; }) ? 'pair' : 'dumbbell') + ' for ' + (db.length === st.items.length ? 'everything' : 'the dumbbell moves') + '.';
    return '';
  }
  function setupNote(st) {
    var gear = st.items.map(function (it) { var l = loadText(it); return it.eq === 'db' && it.load ? it.load + ' lb ' + (it.unit === 'each' ? 'pair' : 'dumbbell') : it.eq === 'cable' ? 'cable station' : it.eq === 'bar' ? 'pull-up bar' : it.eq === 'box' ? 'box' : it.eq === 'kb' ? (it.load || '') + ' lb kettlebell' : it.eq === 'machine' ? it.name.toLowerCase() : ''; }).filter(Boolean);
    gear = gear.filter(function (g, i) { return gear.indexOf(g) === i; });
    return gear.length ? '<span class="small muted">Set up: ' + esc(gear.join(', ')) + '.</span>' : '';
  }

  // ---------------------------------------------------------------- logging inputs
  function initLogs(plan) {
    return plan.stations.map(function (st) {
      return st.items.map(function (it) {
        var rounds = (it.kind === 'cardio' || it.kind === 'video') ? 1 : st.rounds, out = [];
        for (var r = 0; r < rounds; r++) out.push({ reps: it.reps || '', load: it.load == null ? '' : String(it.load), secs: it.seconds ? String(it.seconds) : '', mins: it.minutes ? String(it.minutes) : '', dist: '', setting: '' });
        return out;
      });
    });
  }
  function isEdited(i, j, r, field) {
    var it = S.active.plan.stations[i].items[j], v = S.active.logs[i][j][r][field];
    var planned = { reps: it.reps || '', load: it.load == null ? '' : String(it.load), secs: it.seconds ? String(it.seconds) : '', mins: it.minutes ? String(it.minutes) : '' }[field];
    if (field === 'dist' || field === 'setting') return false;
    return String(v).trim() !== String(planned);
  }
  function logInputs(i, j, it, st) {
    var L = S.active.logs[i][j], h = '';
    function inp(r, field, label, mode) {
      var v = L[r][field], ed = isEdited(i, j, r, field);
      return '<input type="text" inputmode="' + (mode || 'decimal') + '" aria-label="' + esc(it.name + ' ' + label + (L.length > 1 ? ' set ' + (r + 1) : '')) + '" value="' + esc(v) + '" class="' + (ed ? 'ed' : '') + '" data-log="' + i + '|' + j + '|' + r + '|' + field + '">';
    }
    if (it.kind === 'cardio' || it.kind === 'video') {
      h += '<div class="setgrid tiny muted" style="font-weight:700;letter-spacing:1px;grid-template-columns:repeat(' + (it.kind === 'video' ? 1 : 3) + ',minmax(0,1fr))"><span>MINUTES</span>' + (it.kind === 'cardio' ? '<span>MILES</span><span>LEVEL / SPEED</span>' : '') + '</div>';
      h += '<div class="setgrid" style="grid-template-columns:repeat(' + (it.kind === 'video' ? 1 : 3) + ',minmax(0,1fr))">' + inp(0, 'mins', 'minutes') + (it.kind === 'cardio' ? inp(0, 'dist', 'miles') + inp(0, 'setting', 'level or speed', 'text') : '') + '</div>';
      return h;
    }
    var showLoad = it.unit !== 'bw';
    var col2 = it.kind === 'time' ? 'SECONDS' : 'REPS', col3 = showLoad ? (it.unit === 'each' ? 'LB EACH' : it.unit === 'stack' ? 'STACK' : 'LB') : '';
    h += '<div class="setgrid tiny muted" style="font-weight:700;letter-spacing:1px' + (showLoad ? '' : ';grid-template-columns:44px minmax(0,1fr)') + '"><span>SET</span><span>' + col2 + '</span>' + (showLoad ? '<span>' + col3 + '</span>' : '') + '</div>';
    for (var r = 0; r < L.length; r++) {
      h += '<div class="setgrid"' + (showLoad ? '' : ' style="grid-template-columns:44px minmax(0,1fr)"') + '><span style="font-size:18px;font-weight:700;color:var(--muted)">' + (r + 1) + '</span>' +
        inp(r, it.kind === 'time' ? 'secs' : 'reps', it.kind === 'time' ? 'seconds' : 'reps', it.kind === 'time' || /^\d+$/.test(it.reps || '') ? 'numeric' : 'text') + (showLoad ? inp(r, 'load', 'pounds') : '') + '</div>';
    }
    return h;
  }
  // One exercise inside one round: name (tap for the form guide) and that round's numbers.
  function roundRow(i, j, r, it, st) {
    var L = S.active.logs[i][j], known = !!exById(it.id);
    function cell(field, label, mode) {
      var v = L[r][field], ed = isEdited(i, j, r, field);
      return '<label class="rcell"><span>' + label + '</span><input type="text" inputmode="' + (mode || 'decimal') + '" aria-label="' + esc(it.name + ' ' + label.toLowerCase() + ' round ' + (r + 1)) + '" value="' + esc(v) + '" class="' + (ed ? 'ed' : '') + '" data-log="' + i + '|' + j + '|' + r + '|' + field + '"></label>';
    }
    var name = known ? '<button class="rname" data-a="guide" data-id="' + esc(it.id) + '">' + esc(it.name) + ic('info', 16) + '</button>' : '<span class="rname">' + esc(it.name) + '</span>';
    var cells = '';
    if (it.kind === 'cardio') cells = cell('mins', 'Minutes') + cell('dist', 'Miles') + cell('setting', 'Level', 'text');
    else if (it.kind === 'video') cells = cell('mins', 'Minutes');
    else {
      cells = it.kind === 'time' ? cell('secs', 'Seconds', 'numeric') : cell('reps', 'Reps', /^\d+$/.test(it.reps || '') ? 'numeric' : 'text');
      if (it.unit !== 'bw') cells += cell('load', it.unit === 'each' ? 'Lb each' : it.unit === 'stack' ? 'Stack' : 'Lb');
    }
    return '<div class="rrow' + (it.added ? ' added' : '') + '">' + name + '<div class="rcells">' + cells + '</div></div>';
  }
  // ---------------------------------------------------------------- write in your own exercise mid-station
  function addExerciseForm(i) {
    var F = S.ui.add;
    if (!F || F.station !== i) return '<button class="btn2" data-a="openAdd">' + ic('plus') + 'Add an exercise to this station</button>';
    var names = allEx().filter(function (x) { return x.kind === 'reps' || x.kind === 'time'; }).map(function (x) { return '<option value="' + esc(x.name) + '"></option>'; }).join('');
    var h = '<div class="card col" style="gap:12px;border-color:var(--gold)"><b style="font-size:18px">Add an exercise</b>';
    h += '<label class="small muted" for="add-name">Exercise (pick from the list or type your own)</label><input id="add-name" type="text" list="add-names" autocomplete="off" value="' + esc(F.name) + '" placeholder="e.g., Farmer carry"><datalist id="add-names">' + names + '</datalist>';
    h += '<div class="grid2"><button class="seg' + (F.mode === 'reps' ? ' on' : '') + '" data-a="addMode" data-v="reps">Reps + weight</button><button class="seg' + (F.mode === 'time' ? ' on' : '') + '" data-a="addMode" data-v="time">Time</button></div>';
    h += '<div class="setgrid tiny muted" style="font-weight:700;letter-spacing:1px;grid-template-columns:repeat(3,minmax(0,1fr))"><span>SETS</span><span>' + (F.mode === 'time' ? 'SECONDS' : 'REPS') + '</span><span>' + (F.mode === 'time' ? '' : 'LB (blank = BW)') + '</span></div>';
    h += '<div class="setgrid" style="grid-template-columns:repeat(3,minmax(0,1fr))"><input id="add-sets" type="text" inputmode="numeric" aria-label="Sets" value="' + esc(F.sets) + '">' +
      (F.mode === 'time' ? '<input id="add-secs" type="text" inputmode="numeric" aria-label="Seconds" value="' + esc(F.secs) + '"><span></span>' :
        '<input id="add-reps" type="text" inputmode="text" aria-label="Reps" value="' + esc(F.reps) + '"><input id="add-load" type="text" inputmode="decimal" aria-label="Pounds" value="' + esc(F.load) + '">') + '</div>';
    h += '<div class="row"><button class="btn2" style="flex:2;background:var(--gold);color:#111;border-color:var(--gold)" data-a="saveAdd">Add to Station ' + 'ABC'[i] + '</button><button class="btn2" style="flex:1" data-a="cancelAdd">Cancel</button></div></div>';
    return h;
  }
  function readAdd() {
    var F = S.ui.add; if (!F) return F;
    ['name', 'sets', 'reps', 'load', 'secs'].forEach(function (k) { var el = document.getElementById('add-' + k); if (el) F[k] = el.value.trim(); });
    return F;
  }
  function saveAdd() {
    var F = readAdd(), A = S.active, i = A.idx, st = A.plan.stations[i];
    if (!F.name) { toast('Type the exercise name'); return; }
    var match = allEx().filter(function (x) { return x.name.toLowerCase() === F.name.toLowerCase(); })[0];
    var sets = Math.max(1, Math.min(10, parseInt(F.sets, 10) || 1));
    var load = F.mode === 'reps' && F.load !== '' && !isNaN(parseFloat(F.load)) ? String(parseFloat(F.load)) : '';
    var it = { id: match ? match.id : 'own_' + F.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30), name: match ? match.name : F.name,
      kind: F.mode === 'time' ? 'time' : 'reps', unit: F.mode === 'time' || load === '' ? 'bw' : (match && match.unit !== 'bw' ? match.unit : 'single'), eq: match ? match.eq : 'other', added: true, sets: sets };
    if (it.kind === 'time') it.seconds = Math.max(5, parseInt(F.secs, 10) || 30); else { it.reps = F.reps || '10'; it.load = load === '' ? null : +load; }
    st.items.push(it);
    var rows = [];
    for (var r = 0; r < sets; r++) rows.push({ reps: it.reps || '', load: load, secs: it.seconds ? String(it.seconds) : '', mins: '', dist: '', setting: '' });
    A.logs[i].push(rows);
    S.ui.add = null; saveActive(); var y = window.scrollY; render(); window.scrollTo(0, y); toast('Added ' + it.name);
  }
  function countChanges(A) {
    var n = 0;
    A.plan.stations.forEach(function (st, i) { if (i < (A.endedEarly ? A.completed : A.plan.stations.length)) st.items.forEach(function (it) { if (it.added) n++; }); });
    A.logs.forEach(function (st, i) { if (i >= (A.endedEarly ? A.completed : A.plan.stations.length)) return; st.forEach(function (it, j) { it.forEach(function (row, r) { ['reps', 'load', 'secs', 'mins'].forEach(function (f) { if (isEdited(i, j, r, f)) n++; }); }); }); });
    return n;
  }

  // ---------------------------------------------------------------- workout flow
  function startWorkout() {
    unlockAudio();
    S.form.date = today(); saveForm();
    S.screen = 'building'; S.active = null; render();
    var form = JSON.parse(JSON.stringify(S.form));
    var ctx = E.buildContext(form, S.data, new Date());
    var prompt = E.buildPrompt(ctx);
    var done = false;
    var t0 = Date.now(), job = 'j' + t0 + Math.floor(Math.random() * 1000);
    function useResult(j) {
      if (!j.ok) { var er = new Error(j.error || 'Gemini unavailable'); throw er; }
      var raw = parseJSON(j.text);
      var plan = E.validate(raw, ctx);
      if (!plan) throw new Error('Gemini\'s plan did not fit your rules');
      plan.model = j.model;
      finishBuild(plan, form);
    }
    function offline(e) {
      var plan = E.fallback(ctx);
      plan.reason = failReason(e, Date.now() - t0);
      plan.detail = String(e && e.message || '').slice(0, 160);
      finishBuild(plan, form);
    }
    // The phone drops a request after about 60 s; if that happens, ask the script for the parked result.
    function poll(tries, missing) {
      if (done) return;
      if (Date.now() - t0 > 150000) return offline(new Error('Gemini took longer than 2.5 minutes'));
      var msg = document.getElementById('build-msg'); if (msg) msg.textContent = 'Gemini is taking longer than usual. Still waiting…';
      setTimeout(function () {
        api('job', { id: job }, 15000).then(function (j) {
          if (j.missing) { if (missing >= 2) return offline(new Error('The request never reached your Apps Script (Load failed)')); return poll(tries + 1, missing + 1); }
          if (j.pending) return poll(tries + 1, 0);
          try { useResult(j); } catch (e) { offline(e); }
        }).catch(function (e) { if (tries > 6) offline(e); else poll(tries + 1, missing); });
      }, 4000);
    }
    api('generate', { prompt: prompt, job: job }, window.__genTimeout || 50000).then(function (j) {
      try { useResult(j); } catch (e) { offline(e); }
    }).catch(function (e) {
      var m = String(e && e.message || '');
      if (e && e.code === 'auth') return offline(e);
      if (e && e.name === 'AbortError' || /abort|Load failed|Failed to fetch|NetworkError|network/i.test(m)) return poll(0, 0);
      offline(e);
    });
    function finishBuild(plan, form) {
      if (done) return; done = true;
      S.active = { plan: plan, form: form, date: today(), phase: 'overview', logs: initLogs(plan), idx: 0, quote: Math.floor(Math.random() * B.QUOTES.length) };
      saveActive(); S.screen = 'overview'; S.ui.tips = {}; render(); window.scrollTo(0, 0);
    }
  }
  function failReason(e, ms) {
    var m = String(e && e.message || '');
    if (e && e.name === 'AbortError' || /abort/i.test(m)) return 'Gemini took longer than 2 minutes';
    if (/Failed to fetch|Load failed|NetworkError|network/i.test(m)) return navigator.onLine === false ? 'no internet connection' : 'could not reach your Apps Script';
    if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return 'Gemini daily limit reached';
    if (e && e.code === 'auth') return 'passcode problem';
    if (/did not fit/.test(m)) return 'Gemini\'s plan broke your rules';
    if (/API key|401|403|PERMISSION|UNAUTH/i.test(m)) return 'Gemini key problem';
    return 'Gemini unavailable';
  }
  function parseJSON(t) {
    t = String(t || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(t.slice(a, b + 1));
  }
  function go() {
    var A = S.active; A.phase = 'station'; A.idx = 0; A.startedAt = Date.now(); A.stationStart = Date.now(); A.stationTimes = [];
    saveActive(); S.screen = 'station'; S.ui.confirmEnd = false; wake(true); render(); window.scrollTo(0, 0);
  }
  function doneStation() {
    var A = S.active; A.stationTimes[A.idx] = Math.round((Date.now() - A.stationStart) / 1000);
    if (A.idx >= A.plan.stations.length - 1) { A.completed = A.plan.stations.length; return toFinish(); }
    var st = A.plan.stations[A.idx];
    A.phase = 'brk'; A.breakTotal = st.breakAfter || 60; A.breakEnd = Date.now() + A.breakTotal * 1000; A.chimed = false; scheduleChime(A.breakTotal);
    saveActive(); S.screen = 'brk'; render(); window.scrollTo(0, 0);
  }
  function nextStation() {
    cancelChime(); var A = S.active; A.idx++; A.phase = 'station'; A.stationStart = Date.now();
    saveActive(); S.screen = 'station'; S.ui.confirmEnd = false; S.ui.add = null; render(); window.scrollTo(0, 0);
  }
  function toFinish() {
    var A = S.active; A.finishedAt = Date.now(); A.phase = 'finish';
    saveActive(); S.screen = 'finish'; wake(false); render(); window.scrollTo(0, 0);
  }
  function endEarly() {
    var A = S.active; A.endedEarly = true; A.completed = A.idx + (A.phase === 'station' ? 1 : 0);
    if (A.phase === 'station') A.stationTimes[A.idx] = Math.round((Date.now() - A.stationStart) / 1000);
    S.ui.confirmEnd = false; toFinish();
  }
  function saveWorkout() {
    var A = S.active, p = A.plan, f = A.form;
    var fb = (document.getElementById('post-note') || {}).value; if (fb != null) A.feedback = fb;
    var changes = countChanges(A);
    var start = new Date(A.startedAt || Date.now());
    var session = {
      id: 's-' + (A.startedAt || Date.now()), date: A.date, time: String(start.getHours()).padStart(2, '0') + ':' + String(start.getMinutes()).padStart(2, '0'),
      location: f.loc, students: String(f.loc === 'school' && !!f.students), type: p.type, timeAvail: String(f.time), energy: String(f.energy || ''), soreness: String(f.soreness || ''), sleep: String(f.sleep || ''),
      ate: String(!!f.ate), comment: f.comment || '', title: p.title, why: p.why || '', durationSec: String(Math.round((A.finishedAt - A.startedAt) / 1000)),
      status: A.endedEarly ? 'ended_early' : 'completed', feel: A.feel || '', feedback: (A.feedback || '').trim(),
      asPrescribed: String(!A.endedEarly && changes === 0 && !(A.feedback || '').trim()), changes: String(changes),
      minutes: String(Math.round((A.finishedAt - A.startedAt) / 60000)), planJson: JSON.stringify(p)
    };
    var sets = [], upto = A.endedEarly ? A.completed : p.stations.length;
    p.stations.forEach(function (st, i) {
      if (i >= upto) return;
      st.items.forEach(function (it, j) {
        A.logs[i][j].forEach(function (row, r) {
          var cardio = it.kind === 'cardio' || it.kind === 'video';
          sets.push({ station: String(i + 1), exId: it.id, exName: it.name, kind: it.kind, round: String(r + 1),
            pReps: it.reps || '', aReps: it.kind === 'reps' ? row.reps : '', pLoad: it.load == null ? '' : String(it.load), aLoad: it.unit === 'bw' ? '' : row.load,
            pTime: cardio ? String(it.minutes || '') : (it.seconds ? String(it.seconds) : ''), aTime: cardio ? row.mins : (it.kind === 'time' ? row.secs : ''),
            dist: row.dist || '', setting: row.setting || '', edited: String(['reps', 'load', 'secs', 'mins'].some(function (fld) { return isEdited(i, j, r, fld); })) });
        });
      });
    });
    commit('saveSession', { session: session, sets: sets });
    // New exercises Gemini brought in join your library so they stay consistent and keep their form guide.
    var usedIds = {}; sets.forEach(function (r) { usedIds[r.exId] = 1; });
    (p.newEx || []).forEach(function (ex) { if (usedIds[ex.id] && !(S.data.custom || []).some(function (c) { return c.id === ex.id; })) commit('addExercise', { ex: ex }); });
    S.active = null; saveActive();
    S.form.comment = ''; S.form.ate = false; saveForm();
    S.screen = 'home'; render(); window.scrollTo(0, 0); toast('Workout saved');
  }

  // ---------------------------------------------------------------- timers, chime, wake lock
  // Chime over music: the audio session stays 'ambient' (mixes with Spotify/Apple Music instead of fighting it),
  // the audio engine is re-woken on every tap (iOS suspends it when music starts), and the break-end chime is
  // scheduled ahead on the audio clock the moment the break starts, so it fires even if timers are throttled.
  // A WAV <audio> clip is a backup, and the screen flashes gold at 0:00 either way.
  var audioCtx = null, chimeBus = null, chimeEl = null, chimeUrl = null;
  function setAmbient() { try { if (navigator.audioSession && navigator.audioSession.type !== 'ambient') navigator.audioSession.type = 'ambient'; } catch (e) { } }
  function chimeWav() {
    if (chimeUrl) return chimeUrl;
    try {
      var rate = 22050, dur = 1.0, n = Math.floor(rate * dur), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
      var notes = [[0, 880], [0.22, 1175], [0.44, 1568]];
      for (var i = 0; i < n; i++) {
        var t = i / rate, s = 0;
        notes.forEach(function (q) { var dt = t - q[0]; if (dt >= 0 && dt < 0.4) s += Math.sin(2 * Math.PI * q[1] * dt) * Math.min(1, dt / 0.02) * Math.exp(-dt * 9); });
        v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s * 0.8)) * 32767, true);
      }
      chimeUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    } catch (e) { }
    return chimeUrl;
  }
  function unlockAudio() {
    try {
      setAmbient();
      if (!audioCtx) { var AC = window.AudioContext || window.webkitAudioContext; if (AC) audioCtx = new AC(); }
      if (audioCtx && audioCtx.state !== 'running') audioCtx.resume();
      if (audioCtx) { var b = audioCtx.createBuffer(1, 1, 22050), s = audioCtx.createBufferSource(); s.buffer = b; s.connect(audioCtx.destination); s.start(0); }
      // Prime the backup clip inside the tap (only where the page can ask iOS to mix with music).
      if (navigator.audioSession && !chimeEl && chimeWav()) {
        chimeEl = new Audio(chimeUrl); chimeEl.preload = 'auto'; chimeEl.volume = 0; chimeEl.setAttribute('playsinline', '');
        var pr = chimeEl.play(); if (pr && pr.then) pr.then(function () { chimeEl.pause(); chimeEl.currentTime = 0; chimeEl.volume = 1; }).catch(function () { chimeEl.volume = 1; });
      }
    } catch (e) { }
  }
  // Every tap keeps the audio engine awake.
  ['pointerdown', 'touchend'].forEach(function (ev) { document.addEventListener(ev, function () { unlockAudio(); }, { capture: true, passive: true }); });
  function toneAt(when, gainNode) {
    [880, 1175, 1568].forEach(function (fq, k) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = fq; o.connect(g); g.connect(gainNode || audioCtx.destination);
      var t = when + k * 0.22; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t); o.stop(t + 0.4);
    });
  }
  // Called when a break starts (inside the tap) or is extended: pre-schedules the chime on the audio clock.
  function scheduleChime(secs) {
    cancelChime();
    try {
      unlockAudio(); if (!audioCtx || audioCtx.state !== 'running' || secs <= 0) return;
      chimeBus = audioCtx.createGain(); chimeBus.connect(audioCtx.destination);
      chimeBus.when = audioCtx.currentTime + secs; chimeBus.wall = Date.now() + secs * 1000;
      toneAt(chimeBus.when, chimeBus);
    } catch (e) { chimeBus = null; }
  }
  function cancelChime() { try { if (chimeBus) { chimeBus.gain.value = 0; chimeBus.disconnect(); } } catch (e) { } chimeBus = null; }
  function flashScreen() {
    try {
      var f = document.createElement('div'); f.className = 'flash'; document.body.appendChild(f);
      setTimeout(function () { f.remove(); }, 1300);
    } catch (e) { }
  }
  // Called at 0:00. If the pre-scheduled chime is playing now, only flash; otherwise play it directly.
  function chime() {
    flashScreen();
    try {
      if (chimeBus && audioCtx && audioCtx.state === 'running' && Math.abs(audioCtx.currentTime - chimeBus.when) < 1.5) { chimeBus = null; return; }
      cancelChime();
      if (!audioCtx) unlockAudio();
      var played = false;
      function web() { if (audioCtx && audioCtx.state === 'running') { toneAt(audioCtx.currentTime + 0.05); played = true; } }
      if (audioCtx && audioCtx.state !== 'running') { var r = audioCtx.resume(); if (r && r.then) r.then(web).catch(function () { }); }
      else web();
      setTimeout(function () {
        if (!played && chimeEl) { try { setAmbient(); chimeEl.currentTime = 0; chimeEl.volume = 1; chimeEl.play().catch(function () { }); } catch (e) { } }
      }, 250);
    } catch (e) { }
  }
  function testChime() { cancelChime(); chimeBus = null; if (audioCtx && audioCtx.state === 'running') { toneAt(audioCtx.currentTime + 0.05); flashScreen(); } else chime(); }
  var wakeLock = null;
  function wake(on) {
    try {
      if (on && 'wakeLock' in navigator) navigator.wakeLock.request('screen').then(function (l) { wakeLock = l; }).catch(function () { });
      if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) { }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { if (S.active && (S.active.phase === 'station' || S.active.phase === 'brk')) wake(true); tick(); flush(); }
  });
  function tick() {
    var A = S.active; if (!A) return;
    var tot = document.getElementById('clk-total'); if (tot && A.startedAt) tot.textContent = fmt((Date.now() - A.startedAt) / 1000);
    var sc = document.getElementById('clk-station'); if (sc) sc.textContent = fmt((Date.now() - A.stationStart) / 1000);
    if (S.screen === 'brk') {
      var left = Math.max(0, (A.breakEnd - Date.now()) / 1000);
      var el = document.getElementById('brk-left'); if (el) el.textContent = fmtShort(left);
      var ring = document.getElementById('brk-ring'); if (ring) ring.setAttribute('stroke-dashoffset', (691.15 * (1 - left / A.breakTotal)).toFixed(1));
      var msg = document.getElementById('brk-msg'); if (msg) msg.textContent = left > 0 ? 'Drink some water' : 'Time\'s up. Let\'s go';
      if (left <= 0 && !A.chimed) { A.chimed = true; saveActive(); chime(); }
    }
  }
  setInterval(tick, 500);

  // ---------------------------------------------------------------- sheets
  var SHEETS = {
    menu: function () {
      return '<span class="handle"></span><h2>Menu</h2>' +
        menuBtn('progress', 'chart', 'Progress & history') + menuBtn('library', 'book', 'Exercise library') + menuBtn('logAct', 'plus', 'Log an activity (hockey, run, other)') + menuBtn('weigh', 'scale', 'Log body weight') + menuBtn('settings', 'gear', 'Settings') +
        '<button class="link" data-a="closeSheet">Close</button>';
    },
    guide: function () { return guideSheet(S.sheet.id); },
    hockey: function () { return hockeySheet(); },
    weigh: function () {
      var last = (S.data.weights || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
      return '<span class="handle"></span><div class="between"><h2>Body weight</h2>' + closeBtn() + '</div>' + (last ? '<span class="muted small">Last: ' + esc(last.lb) + ' lb on ' + nice(last.date) + '</span>' : '') +
        '<label class="lab" for="w-lb">Pounds</label><input id="w-lb" type="text" inputmode="decimal" placeholder="e.g., 206.4">' +
        '<label class="lab" for="w-date">Date</label><input id="w-date" type="date" value="' + today() + '">' +
        '<button class="btn" data-a="saveWeight">Save weight</button>';
    },
    day: function () { return daySheet(S.sheet.d); },
    logAct: function () { return logActSheet(); },
    addEx: function () { return addExSheet(); },
    session: function () { return sessionSheet(S.sheet.id); }
  };
  function menuBtn(t, icon, label) { return '<button class="btn2" style="justify-content:flex-start;gap:14px" data-a="' + (t === 'progress' || t === 'library' || t === 'settings' ? 'nav' : 'sheet') + '" data-t="' + t + '">' + ic(icon) + label + '</button>'; }
  function closeBtn() { return '<button class="iconbtn" aria-label="Close" data-a="closeSheet">' + ic('x', 20, 2.5) + '</button>'; }

  function guideSheet(id) {
    var ex = exById(id); if (!ex) return '<span class="handle"></span><p>Exercise not found.</p>' + closeBtn();
    var fig = ex.fig || ((exById(B.PATTERN_FIG[ex.pat] || 'dead_bug') || {}).fig);
    var lastRows = (S.data.sets || []).filter(function (r) { return r.exId === id && r.aLoad; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var last = lastRows[0];
    var h = '<span class="handle"></span><div class="between" style="align-items:flex-start"><div class="col" style="gap:4px;min-width:0"><span class="tiny" style="color:var(--gold);font-weight:700;letter-spacing:1.2px">FORM GUIDE</span><h2 style="font-size:30px;text-transform:none;letter-spacing:0;line-height:1.05">' + esc(ex.name) + '</h2></div>' + closeBtn() + '</div>';
    if (ex.mus) h += '<span class="small muted">Works: <span style="color:var(--text2)">' + esc(ex.mus) + '</span></span>';
    if (last) h += '<span class="small muted">Last time: <span style="color:var(--text2)">' + esc(last.aLoad) + ' lb on ' + nice(last.date) + '</span></span>';
    if (fig) h += '<div class="figs"><figure>' + FIG.figure(fig[0][0], fig[0][1], 'Start position') + '<figcaption>START</figcaption></figure><figure>' + FIG.figure(fig[1][0], fig[1][1], 'Finish position') + '<figcaption>FINISH</figcaption></figure></div>';
    if (!ex.fig) h += '<span class="tiny muted">Drawing shows the general ' + esc(patName(ex.pat)) + ' pattern.</span>';
    if ((ex.setup || []).length) h += '<div class="col" style="gap:8px"><h3>Setup</h3>' + ex.setup.map(function (s, i) { return '<div class="step"><b>' + (i + 1) + '</b><span>' + esc(s) + '</span></div>'; }).join('') + '</div>';
    if ((ex.move || []).length) h += '<div class="col" style="gap:8px"><h3>The move</h3>' + ex.move.map(function (s, i) { return '<div class="step"><b>' + (i + 1) + '</b><span>' + esc(s) + '</span></div>'; }).join('') + '</div>';
    if ((ex.watch || []).length) h += '<div class="col" style="gap:8px"><h3>Watch for</h3>' + ex.watch.map(function (s) { return '<div class="step"><span style="color:var(--orange);flex:none">' + ic('x', 18, 3) + '</span><span>' + esc(s) + '</span></div>'; }).join('') + '</div>';
    if (ex.cue) h += '<div class="tips"><span class="tiny" style="color:var(--gold);font-weight:700;letter-spacing:1.2px">KEY CUE</span><span style="font-size:17px">' + esc(ex.cue) + '</span></div>';
    h += '<a class="btn2" href="https://www.youtube.com/results?search_query=' + encodeURIComponent(ex.name + ' proper form') + '" target="_blank" rel="noopener">' + ic('play', 20) + 'Watch a demo video</a>';
    if (ex.custom) h += '<button class="link" data-a="delEx" data-id="' + ex.id + '">Remove from my library</button>';
    return h;
  }
  function patName(p) { var x = B.PATTERNS.filter(function (q) { return q[0] === p; })[0]; return x ? x[1].toLowerCase() : 'movement'; }

  function hockeySheet() {
    var st = settings(), t = today(), ws = E.weekStart(t);
    if (!S.sheet.sel) { S.sheet.sel = {}; (S.data.hockey || []).forEach(function (h) { S.sheet.sel[h.date] = h.time || st.hockeyTime; }); }
    var sel = S.sheet.sel;
    var h = '<span class="handle"></span><div class="between" style="align-items:flex-start"><div class="col" style="gap:6px"><h2 style="font-size:30px;text-transform:none;letter-spacing:0">Hockey days</h2><span class="small muted">Tap the days you play. No hard legs or jumping the day before or after.</span></div>' + closeBtn() + '</div>';
    h += '<button class="btn2" data-a="hkRepeat">Add every ' + DOWS[st.hockeyDay] + ' for 6 weeks</button>';
    h += '<div class="cal tiny muted" aria-hidden="true" style="text-align:center;font-weight:700"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div><div class="cal">';
    for (var i = 0; i < 42; i++) {
      var d = E.addDays(ws, i), dt = E.parse(d), on = !!sel[d], past = d < t;
      h += '<button data-a="hkDay" data-d="' + d + '" class="' + (on ? 'on' : '') + (d === t ? ' today' : '') + '"' + (past ? ' disabled' : '') + ' aria-pressed="' + on + '" aria-label="' + DOWS[dt.getDay()] + ', ' + nice(d) + (on ? ', hockey' : '') + '">' +
        '<small>' + (i === 0 || dt.getDate() === 1 ? MONS[dt.getMonth()].toUpperCase() : '') + '</small><span style="font-size:17px;font-weight:700;line-height:1">' + dt.getDate() + '</span></button>';
    }
    h += '</div><span class="small muted">Usual start: ' + esc(fmt12(st.hockeyTime)) + ' (change in Settings)</span><button class="btn" data-a="hkSave">Save hockey days</button>';
    return h;
  }
  function fmt12(hm) { var p = String(hm || '22:30').split(':'), H = +p[0]; return ((H + 11) % 12 + 1) + ':' + p[1] + (H >= 12 ? ' PM' : ' AM'); }

  function daySheet(d) {
    var sess = (S.data.sessions || []).filter(function (s) { return s.date === d && s.status !== 'sample'; });
    var ds = ((S.data.dayStatus || []).filter(function (x) { return x.date === d; })[0] || {}).status || '';
    var h = '<span class="handle"></span><div class="between"><h2 style="font-size:28px;text-transform:none;letter-spacing:0">' + nice(d, true) + '</h2>' + closeBtn() + '</div>';
    if (sess.length) h += '<div class="list">' + sess.map(function (s) { return '<button class="item" data-a="sheet" data-t="session" data-id="' + s.id + '"><span style="flex:1" class="col"><b>' + esc(s.title || s.activity || 'Workout') + '</b><span class="small muted" style="margin-top:-10px">' + sessLine(s) + '</span></span>' + ic('chev') + '</button>'; }).join('') + '</div>';
    else h += '<span class="muted">Nothing logged.</span>';
    if (!sess.length && d <= today()) h += '<div class="grid2"><button class="btn2' + (ds === 'rest' ? ' tile on' : '') + '" data-a="dayStatus" data-d="' + d + '" data-v="rest">Mark rest day</button><button class="btn2" data-a="dayStatus" data-d="' + d + '" data-v="skip">Mark skipped</button></div>' + (ds ? '<button class="link" data-a="dayStatus" data-d="' + d + '" data-v="">Clear (' + ds + ')</button>' : '');
    if (d <= today()) h += '<button class="btn2" data-a="sheet" data-t="logAct" data-d="' + d + '">' + ic('plus') + 'Log an activity for this day</button>';
    return h;
  }
  function sessLine(s) {
    var mins = s.durationSec ? Math.round(+s.durationSec / 60) : (s.minutes || '');
    return [mins ? mins + ' min' : '', s.distance ? s.distance + ' mi' : '', s.status === 'ended_early' ? 'ended early' : (s.asPrescribed === 'true' ? 'as prescribed' : (s.changes && +s.changes ? s.changes + (+s.changes === 1 ? ' change' : ' changes') : '')), s.feel].filter(Boolean).join(' · ');
  }
  function sessionSheet(id) {
    var s = (S.data.sessions || []).filter(function (x) { return x.id === id; })[0]; if (!s) return '<span class="handle"></span>' + closeBtn();
    var rows = (S.data.sets || []).filter(function (r) { return r.sid === id; }), by = {};
    rows.forEach(function (r) { (by[r.exName || r.exId] = by[r.exName || r.exId] || []).push(r); });
    var h = '<span class="handle"></span><div class="between" style="align-items:flex-start"><div class="col" style="gap:4px"><span class="tiny muted">' + nice(s.date, true) + (s.time ? ' · ' + esc(s.time) : '') + '</span><h2 style="font-size:28px;text-transform:none;letter-spacing:0">' + esc(s.title || s.activity || 'Workout') + '</h2></div>' + closeBtn() + '</div>';
    h += '<span class="small muted">' + sessLine(s) + '</span>';
    if (s.comment) h += '<div class="card small"><b>Before:</b> ' + esc(s.comment) + '</div>';
    Object.keys(by).forEach(function (k) {
      h += '<div class="col" style="gap:4px"><b>' + esc(k) + '</b><span class="small muted">' + by[k].map(function (r) {
        if (r.kind === 'cardio' || r.kind === 'video') return (r.aTime || r.pTime) + ' min' + (r.dist ? ', ' + r.dist + ' mi' : '') + (r.setting ? ', ' + esc(r.setting) : '');
        if (r.kind === 'time') return (r.aTime || r.pTime) + ' s';
        return (r.aReps || r.pReps) + (r.aLoad ? ' @ ' + r.aLoad : '') + (r.edited === 'true' ? '*' : '');
      }).join(' · ') + '</span></div>';
    });
    if (s.feedback) h += '<div class="card small"><b>Feedback:</b> ' + esc(s.feedback) + '</div>';
    h += '<button class="link" data-a="delSession" data-id="' + id + '">Delete this workout</button>';
    return h;
  }

  function logActSheet() {
    var L = S.sheet.f || (S.sheet.f = { type: 'hockey', date: S.sheet.d || today(), minutes: '', distance: '', effort: '', notes: '' });
    var types = [['hockey', 'Hockey'], ['run', 'Run'], ['cardio', 'Bike / cardio'], ['strength', 'Strength'], ['other', 'Other']];
    var h = '<span class="handle"></span><div class="between"><h2 style="font-size:28px;text-transform:none;letter-spacing:0">Log an activity</h2>' + closeBtn() + '</div>';
    h += '<div class="row" style="flex-wrap:wrap;gap:8px">' + types.map(function (t) { return '<button class="chip' + (L.type === t[0] ? ' on' : '') + '" data-a="actType" data-v="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    h += '<label class="lab" for="la-date">Date</label><input id="la-date" type="date" value="' + esc(L.date) + '" max="' + today() + '">';
    h += '<div class="grid2"><div class="col" style="gap:8px"><label class="lab" for="la-min">Minutes</label><input id="la-min" type="text" inputmode="numeric" value="' + esc(L.minutes) + '"></div>' +
      (L.type === 'run' || L.type === 'cardio' ? '<div class="col" style="gap:8px"><label class="lab" for="la-dist">Miles</label><input id="la-dist" type="text" inputmode="decimal" value="' + esc(L.distance) + '"></div>' : '<div class="col" style="gap:8px"><label class="lab" for="la-eff">Effort 1-10</label><input id="la-eff" type="text" inputmode="numeric" value="' + esc(L.effort) + '"></div>') + '</div>';
    if (L.type === 'run' || L.type === 'cardio') h += '<label class="lab" for="la-eff">Effort 1-10</label><input id="la-eff" type="text" inputmode="numeric" value="' + esc(L.effort) + '">';
    h += '<label class="lab" for="la-notes">Notes</label><textarea id="la-notes" rows="3" placeholder="Anything worth remembering">' + esc(L.notes) + '</textarea>';
    h += '<button class="btn" data-a="saveAct">Save</button>';
    return h;
  }
  function readAct() {
    var L = S.sheet.f; function v(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
    L.date = v('la-date') || L.date; L.minutes = v('la-min'); L.notes = v('la-notes'); L.effort = v('la-eff'); var dd = document.getElementById('la-dist'); if (dd) L.distance = dd.value.trim();
    return L;
  }
  function saveAct() {
    var L = readAct(), labels = { hockey: 'Hockey', run: 'Run', cardio: 'Cardio', strength: 'Strength', other: 'Activity' };
    var id = 'm-' + Date.now();
    var session = { id: id, date: L.date, time: '', type: L.type, activity: L.type, title: labels[L.type], status: 'completed', minutes: L.minutes, distance: L.distance, effort: L.effort, comment: L.notes, asPrescribed: 'true', changes: '0' };
    var sets = [];
    if (L.type === 'run' || L.type === 'cardio') sets.push({ station: '1', exId: L.type === 'run' ? 'run_outdoor' : 'bike', exName: L.type === 'run' ? 'Run' : 'Cardio', kind: 'cardio', round: '1', pTime: '', aTime: L.minutes, dist: L.distance, edited: 'false' });
    commit('saveSession', { session: session, sets: sets });
    S.sheet = null; render(); toast('Logged');
  }

  function addExSheet() {
    var A = S.sheet.f || (S.sheet.f = { name: '', pat: 'single_leg', eq: 'db', where: { S: 1, T: 0, H: 0, O: 0 }, setup: '', move: '', cue: '', unit: 'each' });
    var h = '<span class="handle"></span><div class="between"><h2 style="font-size:28px;text-transform:none;letter-spacing:0">Add an exercise</h2>' + closeBtn() + '</div>';
    h += '<label class="lab" for="ax-name">Name</label><input id="ax-name" type="text" value="' + esc(A.name) + '" placeholder="e.g., Cossack squat">';
    h += '<label class="lab" for="ax-pat">Movement</label><select id="ax-pat">' + B.PATTERNS.map(function (p) { return '<option value="' + p[0] + '"' + (A.pat === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select>';
    h += '<label class="lab" for="ax-eq">Equipment</label><select id="ax-eq">' + [['db', 'Dumbbells (pair)'], ['db1', 'One dumbbell'], ['kb', 'Kettlebell'], ['cable', 'Cable machine'], ['barbell', 'Barbell'], ['bw', 'Bodyweight'], ['band', 'Band'], ['mb', 'Medicine / slam ball'], ['machine', 'Cardio machine'], ['other', 'Other']].map(function (p) { return '<option value="' + p[0] + '"' + ((A.eq === p[0]) ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') + '</select>';
    h += '<span class="lab">Where it works</span><div class="row" style="flex-wrap:wrap;gap:8px">' + [['S', 'School'], ['T', 'OK with students'], ['H', 'Home'], ['O', 'Outside']].map(function (w) { return '<button class="chip' + (A.where[w[0]] ? ' on' : '') + '" data-a="axWhere" data-v="' + w[0] + '">' + w[1] + '</button>'; }).join('') + '</div>';
    h += '<label class="lab" for="ax-move">How to do it</label><textarea id="ax-move" rows="4" placeholder="One step per line">' + esc(A.move) + '</textarea>';
    h += '<label class="lab" for="ax-cue">Key cue (optional)</label><input id="ax-cue" type="text" value="' + esc(A.cue) + '">';
    h += '<button class="btn" data-a="saveEx">Add to library</button>';
    return h;
  }
  function readAx() { var A = S.sheet.f; ['name', 'pat', 'eq', 'move', 'cue'].forEach(function (k) { var el = document.getElementById('ax-' + k); if (el) A[k] = el.value; }); return A; }
  function saveEx() {
    var A = readAx(); if (!A.name.trim()) { toast('Give it a name'); return; }
    var where = Object.keys(A.where).filter(function (k) { return A.where[k]; }).join('') || 'S';
    var eq = A.eq === 'db1' ? 'db' : A.eq;
    var unit = A.eq === 'db' ? 'each' : (A.eq === 'db1' || A.eq === 'kb' || A.eq === 'mb') ? 'single' : A.eq === 'barbell' ? 'total' : A.eq === 'cable' ? 'stack' : 'bw';
    var ex = { id: 'c_' + A.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) + '_' + Date.now().toString(36).slice(-3), name: A.name.trim(), pat: A.pat, eq: eq, loc: where,
      tags: (['squat', 'hinge', 'single_leg'].indexOf(A.pat) >= 0 ? ['legs'] : []).concat(A.pat === 'power' ? ['power'] : []).concat(A.pat === 'lateral' ? ['lateral'] : []),
      kind: A.pat === 'cardio' ? 'cardio' : 'reps', unit: unit, start: null, custom: true, mus: '', setup: [], move: A.move.split('\n').map(function (s) { return s.trim(); }).filter(Boolean), watch: [], cue: A.cue.trim() };
    if (ex.tags.indexOf('power') >= 0 || ex.tags.indexOf('lateral') >= 0) ex.stage = 1;
    commit('addExercise', { ex: ex });
    S.sheet = null; render(); toast('Added ' + ex.name);
  }
  function addSuggested() {
    var n = S.active && S.active.plan.newExercise; if (!n) return;
    var unitMap = { db: 'each', kb: 'single', cable: 'stack', barbell: 'total', mb: 'single' };
    var ex = { id: 'c_' + String(n.name).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30) + '_' + Date.now().toString(36).slice(-3), name: n.name, pat: n.pattern || 'core', eq: n.equipment || 'bw',
      loc: (n.where || 'S').replace(/[^STHO]/g, '') || 'S', tags: (['squat', 'hinge', 'single_leg'].indexOf(n.pattern) >= 0 ? ['legs'] : []).concat(n.pattern === 'power' ? ['power'] : []).concat(n.pattern === 'lateral' ? ['lateral'] : []),
      kind: n.pattern === 'cardio' ? 'cardio' : 'reps', unit: unitMap[n.equipment] || 'bw', start: null, custom: true, mus: '', setup: n.setup || [], move: n.move || [], watch: n.watch || [], cue: n.cue || '' };
    if (ex.tags.indexOf('power') >= 0 || ex.tags.indexOf('lateral') >= 0) ex.stage = 1;
    commit('addExercise', { ex: ex }); S.active.addedSuggestion = true; S.active.plan.newExercise = null; saveActive(); render(); toast('Added ' + ex.name);
  }

  // ---------------------------------------------------------------- library
  function libList() {
    var q = S.ui.lib.q.toLowerCase(), f = S.ui.lib.f;
    var list = allEx().filter(function (ex) {
      if (q && (ex.name + ' ' + (ex.mus || '')).toLowerCase().indexOf(q) < 0) return false;
      if (f === 'all') return true;
      if (f === 'legs') return E.isLegEx(ex) || ex.pat === 'calf';
      if (f === 'push') return /^push/.test(ex.pat);
      if (f === 'pull') return /^pull/.test(ex.pat);
      if (f === 'core') return ex.pat === 'core' || ex.pat === 'rot_core';
      if (f === 'power') return ex.pat === 'power' || ex.pat === 'lateral' || E.has(ex, 'power');
      if (f === 'groin') return ex.pat === 'groin';
      if (f === 'cardio') return ex.pat === 'cardio';
      if (f === 'mobility') return ex.pat === 'mobility';
      if (f === 'mine') return !!ex.custom;
      return true;
    });
    if (!list.length) return '<p class="muted">No matches.</p>';
    return list.map(function (ex) {
      var where = (ex.loc || '').split('').map(function (c) { return { S: 'School', T: 'Students OK', H: 'Home', O: 'Outside' }[c]; }).filter(Boolean).join(' · ');
      return '<button class="item" data-a="guide" data-id="' + ex.id + '"><span style="flex:1;min-width:0" class="col"><b style="font-size:17px">' + esc(ex.name) + (ex.custom ? ' <span class="tiny" style="color:var(--gold)">MINE</span>' : '') + '</b><span class="small muted" style="margin-top:-10px">' + esc(patName(ex.pat)) + ' · ' + esc(where) + (ex.stage ? ' · from Jan 1' : '') + '</span></span>' + ic('chev') + '</button>';
    }).join('');
  }

  // ---------------------------------------------------------------- progress
  function progressScreen() {
    var d = S.data, t = today();
    var real = (d.sessions || []).filter(function (s) { return s.status !== 'sample'; });
    var h = '<div class="row"><button class="iconbtn" aria-label="Back to home" data-a="home">' + ic('back', 22, 2.5) + '</button><span class="eyebrow">Progress</span></div><h1>Progress & history</h1>';
    // weeks
    var weeks = [], ws0 = E.weekStart(t);
    for (var w = 7; w >= 0; w--) {
      var ws = E.addDays(ws0, -7 * w), we = E.addDays(ws, 6);
      var inWk = real.filter(function (s) { return s.date >= ws && s.date <= we; });
      var hk = (d.hockey || []).filter(function (x) { return x.date >= ws && x.date <= we && x.date <= t; }).length + inWk.filter(function (s) { return s.activity === 'hockey'; }).length;
      var miles = 0;
      (d.sets || []).forEach(function (r) { if (r.date >= ws && r.date <= we && (r.exId === 'run_outdoor' || r.exId === 'treadmill') && r.dist) miles += parseFloat(r.dist) || 0; });
      var legsDays = 0;
      inWk.forEach(function (s) { var ids = {}; (d.sets || []).forEach(function (r) { if (r.sid === s.id) { var ex = exById(r.exId); if (ex && E.isLegEx(ex) && ex.kind !== 'cardio') ids[r.exId] = 1; } }); if (Object.keys(ids).length >= 2) legsDays++; });
      weeks.push({ label: nice(ws), strength: inWk.filter(function (s) { return s.type === 'strength' || s.activity === 'strength'; }).length, cardio: inWk.filter(function (s) { return ['cardio', 'run', 'hiit'].indexOf(s.type) >= 0 || s.activity === 'run' || s.activity === 'cardio'; }).length, hockey: hk, miles: Math.round(miles * 10) / 10, total: inWk.length, legs: legsDays });
    }
    var thisWk = weeks[weeks.length - 1];
    h += '<div class="grid3"><div class="stat"><b>' + thisWk.total + '</b><span class="tiny muted">Workouts this week</span></div><div class="stat"><b>' + thisWk.legs + '</b><span class="tiny muted">Leg days this week</span></div><div class="stat"><b>' + thisWk.miles + '</b><span class="tiny muted">Run miles this week</span></div></div>';
    h += '<section class="card col"><h3>Workouts per week</h3>' + barChart(weeks.map(function (x) { return x.total; }), weeks.map(function (x) { return x.label; })) + '</section>';
    h += '<section class="card col"><h3>Running miles per week</h3>' + barChart(weeks.map(function (x) { return x.miles; }), weeks.map(function (x) { return x.label; })) + '</section>';
    // key lifts
    var liftIds = {}; (d.sets || []).forEach(function (r) { if (r.aLoad && parseFloat(r.aLoad) > 0) liftIds[r.exId] = (liftIds[r.exId] || 0) + 1; });
    var ids = Object.keys(liftIds).sort(function (a, b) { return liftIds[b] - liftIds[a]; });
    if (ids.length) {
      var sel = S.ui.prog.lift && liftIds[S.ui.prog.lift] ? S.ui.prog.lift : ids[0];
      var pts = {}; (d.sets || []).forEach(function (r) { if (r.exId === sel && r.aLoad) { var v = parseFloat(r.aLoad); if (!pts[r.date] || v > pts[r.date]) pts[r.date] = v; } });
      var dates = Object.keys(pts).sort();
      h += '<section class="card col"><h3>Lift progress</h3><select aria-label="Choose exercise" data-in="lift">' + ids.map(function (id) { var ex = exById(id); return '<option value="' + id + '"' + (id === sel ? ' selected' : '') + '>' + esc(ex ? ex.name : id) + '</option>'; }).join('') + '</select>' +
        lineChart(dates.map(function (x) { return pts[x]; }), dates.map(function (x) { return nice(x); }), 'lb') + '</section>';
    }
    // body weight
    var wts = (d.weights || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    h += '<section class="card col"><div class="between"><h3>Body weight</h3><button class="chip" data-a="sheet" data-t="weigh">Log</button></div>' + (wts.length ? lineChart(wts.map(function (x) { return parseFloat(x.lb); }), wts.map(function (x) { return nice(x.date); }), 'lb') : '<span class="small muted">No weigh-ins yet.</span>') + '</section>';
    // readiness
    var rd = real.filter(function (s) { return +s.energy > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(-20);
    if (rd.length >= 2) h += '<section class="card col"><h3>Energy before workouts</h3>' + lineChart(rd.map(function (s) { return +s.energy; }), rd.map(function (s) { return nice(s.date); }), '/4', 1, 4) + '</section>';
    // history
    var recent = real.slice().sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? 1 : -1; }).slice(0, 30);
    h += '<section class="col"><h2>Recent workouts</h2><div class="list">' + (recent.length ? recent.map(function (s) {
      return '<button class="item" data-a="sheet" data-t="session" data-id="' + s.id + '"><span style="flex:1;min-width:0" class="col"><b>' + esc(s.title || s.activity || 'Workout') + '</b><span class="small muted" style="margin-top:-10px">' + nice(s.date, true) + ' · ' + sessLine(s) + '</span></span>' + ic('chev') + '</button>';
    }).join('') : '<p class="muted">Nothing logged yet.</p>') + '</div></section>';
    return h;
  }
  function barChart(vals, labels) {
    var W = 320, H = 140, max = Math.max.apply(null, vals.concat([1])), bw = W / vals.length;
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + (H + 22) + '" role="img" aria-label="' + esc(labels.map(function (l, i) { return l + ': ' + vals[i]; }).join(', ')) + '">';
    vals.forEach(function (v, i) {
      var h = v ? Math.max(4, (v / max) * (H - 20)) : 0, x = i * bw + 6;
      s += '<rect x="' + x + '" y="' + (H - h) + '" width="' + (bw - 12) + '" height="' + h + '" rx="4" fill="' + (i === vals.length - 1 ? '#F2B632' : '#5A5E67') + '"/>';
      if (v) s += '<text x="' + (x + (bw - 12) / 2) + '" y="' + (H - h - 5) + '" fill="#E8E8E6" font-size="11" text-anchor="middle" font-family="Inter">' + v + '</text>';
      if (i % 2 === 1 || vals.length <= 4) s += '<text x="' + (x + (bw - 12) / 2) + '" y="' + (H + 16) + '" fill="#A3A6AD" font-size="10" text-anchor="middle" font-family="Inter">' + labels[i] + '</text>';
    });
    return s + '<path d="M0 ' + H + 'H' + W + '" stroke="#2A2D33"/></svg>';
  }
  function lineChart(vals, labels, unit, lo, hi) {
    if (!vals.length) return '<span class="small muted">No data yet.</span>';
    var W = 320, H = 140, P = 24;
    var mn = lo != null ? lo : Math.min.apply(null, vals), mx = hi != null ? hi : Math.max.apply(null, vals);
    if (mx === mn) { mx += 5; mn -= 5; }
    var X = function (i) { return vals.length === 1 ? W / 2 : P + i * (W - 2 * P) / (vals.length - 1); }, Y = function (v) { return 10 + (H - 20) * (1 - (v - mn) / (mx - mn)); };
    var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + (H + 22) + '" role="img" aria-label="' + esc(labels.map(function (l, i) { return l + ': ' + vals[i] + ' ' + unit; }).join(', ')) + '">';
    s += '<text x="2" y="' + (Y(mx) + 4) + '" fill="#A3A6AD" font-size="10" font-family="Inter">' + Math.round(mx * 10) / 10 + '</text><text x="2" y="' + (Y(mn) + 4) + '" fill="#A3A6AD" font-size="10" font-family="Inter">' + Math.round(mn * 10) / 10 + '</text>';
    s += '<path d="' + vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join('') + '" stroke="#F2B632" stroke-width="2.5" fill="none"/>';
    vals.forEach(function (v, i) { s += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="3.5" fill="#F2B632"/>'; });
    s += '<text x="' + X(0) + '" y="' + (H + 16) + '" fill="#A3A6AD" font-size="10" text-anchor="middle" font-family="Inter">' + labels[0] + '</text>';
    if (vals.length > 1) s += '<text x="' + X(vals.length - 1) + '" y="' + (H + 16) + '" fill="#A3A6AD" font-size="10" text-anchor="middle" font-family="Inter">' + labels[labels.length - 1] + '</text>';
    return s + '</svg><span class="small muted">Latest: ' + vals[vals.length - 1] + ' ' + unit + '</span>';
  }

  // ---------------------------------------------------------------- settings
  function settingsScreen() {
    var st = settings();
    var h = '<div class="row"><button class="iconbtn" aria-label="Back to home" data-a="home">' + ic('back', 22, 2.5) + '</button><span class="eyebrow">Settings</span></div><h1>Settings</h1>';
    h += '<section class="col"><h2>Planned workout days</h2><span class="small muted">A past planned day with nothing logged shows as Skipped; other days show as Rest.</span><div class="row" style="flex-wrap:wrap;gap:6px">' +
      DOWS.map(function (d, i) { var on = st.plannedDays.indexOf(i) >= 0; return '<button class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-a="planDay" data-v="' + i + '">' + d.slice(0, 3) + '</button>'; }).join('') + '</div></section>';
    h += '<section class="col"><h2>Hockey</h2><label class="small muted" for="set-hkday">Usual day</label><select id="set-hkday" data-in="hkday">' + DOWS.map(function (d, i) { return '<option value="' + i + '"' + (i === st.hockeyDay ? ' selected' : '') + '>' + d + '</option>'; }).join('') + '</select>' +
      '<label class="small muted" for="set-hktime">Usual start time</label><input id="set-hktime" type="text" data-in="hktime" value="' + esc(st.hockeyTime) + '" placeholder="22:30"></section>';
    h += '<section class="col"><h2>Explosive & lateral work</h2><span class="small muted">Starts on this date, low level first. Bounds, hops and jumps unlock after 3 weeks without groin complaints.</span><input type="date" data-in="powerStart" value="' + esc(st.powerStart) + '" aria-label="Explosive work start date"></section>';
    h += '<section class="col"><h2>Sound</h2><button class="btn2" data-a="testChime">' + ic('bell') + 'Test the chime</button><span class="small muted">Play some music first to check the chime plays over it. Keep the ringer switch on.</span></section>';
    h += '<section class="col"><h2>Connection</h2><span class="small muted" style="word-break:break-all">' + esc(S.cfg ? S.cfg.api : '') + '</span>' +
      '<button class="btn2" data-a="checkConn">Check connection and Gemini</button><div id="connres" class="small"></div>' +
      '<button class="btn2" data-a="sync">Refresh data from Google Sheet</button><button class="btn2" data-a="disconnect">Change address or passcode</button><div id="syncnote">' + syncNote() + '</div></section>';
    h += '<section class="col"><h2>App updates</h2><button class="btn2" data-a="checkUpdate">' + ic('arrow') + 'Check for updates</button><span class="small muted">After you upload new files to GitHub, wait about 2 minutes for the green check, then tap this.</span></section>';
    h += '<span class="tiny muted" style="text-align:center">Workouts app ' + VERSION + '</span>';
    return h;
  }
  function saveSet(k, v) { var o = {}; o[k] = v; commit('saveSettings', { settings: o }); }

  // ---------------------------------------------------------------- events
  var ACT = {
    connect: connect,
    form: function (ds) {
      var k = ds.k, v = ds.v;
      if (k === 'students' || k === 'ate') S.form[k] = v === '1';
      else if (k === 'time') S.form.time = +v;
      else if (k === 'energy' || k === 'soreness' || k === 'sleep') S.form[k] = S.form[k] === +v ? 0 : +v;
      else S.form[k] = v;
      saveForm(); var y = window.scrollY; render(); window.scrollTo(0, y);
    },
    start: startWorkout,
    resume: function () { S.screen = S.active.phase === 'brk' ? 'brk' : S.active.phase; if (S.screen === 'station' || S.screen === 'brk') wake(true); render(); },
    cancelPlan: function () { S.active = null; saveActive(); S.screen = 'home'; render(); },
    rebuild: function () { startWorkout(); },
    go: go, doneStation: doneStation, nextStation: nextStation,
    addBreak: function () { var A = S.active; A.breakEnd = Math.max(A.breakEnd, Date.now()) + 15000; A.breakTotal = Math.max(A.breakTotal, (A.breakEnd - Date.now()) / 1000); A.chimed = false; scheduleChime((A.breakEnd - Date.now()) / 1000); saveActive(); tick(); },
    skipBreak: function () { nextStation(); },
    askEnd: function () { S.ui.confirmEnd = true; render(); },
    keepGoing: function () { S.ui.confirmEnd = false; render(); },
    endEarly: endEarly,
    feel: function (ds) { S.active.feel = S.active.feel === ds.v ? '' : ds.v; var fb = document.getElementById('post-note'); if (fb) S.active.feedback = fb.value; saveActive(); var y = window.scrollY; render(); window.scrollTo(0, y); },
    saveWorkout: saveWorkout,
    tips: function (ds) { S.ui.tips[ds.k] = !S.ui.tips[ds.k]; var y = window.scrollY; render(); window.scrollTo(0, y); },
    guide: function (ds) { openSheet('guide', { id: ds.id }); },
    sheet: function (ds) { var extra = { d: ds.d, id: ds.id }; openSheet(ds.t, extra); },
    closeSheet: closeSheet,
    nav: function (ds) { S.sheet = null; S.screen = ds.t; render(); window.scrollTo(0, 0); },
    home: function () { S.screen = 'home'; render(); window.scrollTo(0, 0); },
    snooze: function () { save('wo_snooze', today()); render(); },
    saveWeight: function () {
      var lb = parseFloat(document.getElementById('w-lb').value), dt = document.getElementById('w-date').value || today();
      if (!lb || lb < 80 || lb > 400) { toast('Enter your weight in pounds'); return; }
      commit('saveWeight', { date: dt, lb: Math.round(lb * 10) / 10 }); S.sheet = null; render(); toast('Weight saved');
    },
    hkDay: function (ds) { var sel = S.sheet.sel; if (sel[ds.d]) delete sel[ds.d]; else sel[ds.d] = settings().hockeyTime; render(); },
    hkRepeat: function () { var st = settings(), t = today(), sel = S.sheet.sel; for (var i = 0; i < 42; i++) { var d = E.addDays(t, i); if (E.parse(d).getDay() === st.hockeyDay) sel[d] = st.hockeyTime; } render(); },
    hkSave: function () { var sel = S.sheet.sel; var dates = Object.keys(sel).sort().map(function (d) { return { date: d, time: sel[d] }; }); commit('setHockey', { dates: dates }); S.sheet = null; render(); toast('Hockey days saved'); },
    dayStatus: function (ds) { commit('setDayStatus', { date: ds.d, status: ds.v }); S.sheet = null; render(); },
    actType: function (ds) { readAct(); S.sheet.f.type = ds.v; render(); },
    saveAct: saveAct,
    axWhere: function (ds) { readAx(); S.sheet.f.where[ds.v] = S.sheet.f.where[ds.v] ? 0 : 1; render(); },
    saveEx: saveEx, addSuggested: addSuggested,
    delEx: function (ds) { commit('deleteExercise', { id: ds.id }); S.sheet = null; render(); toast('Removed'); },
    delSession: function (ds) { if (!S.sheet.confirm) { S.sheet.confirm = true; toast('Tap Delete again to confirm'); return; } commit('deleteSession', { id: ds.id }); S.sheet = null; render(); toast('Deleted'); },
    libf: function (ds) { S.ui.lib.f = ds.v; render(); },
    planDay: function (ds) { var st = settings(), v = +ds.v, list = st.plannedDays.slice(); var k = list.indexOf(v); if (k >= 0) list.splice(k, 1); else list.push(v); list.sort(); saveSet('plannedDays', list); render(); },
    openAdd: function () { S.ui.add = { station: S.active.idx, name: '', mode: 'reps', sets: String(S.active.plan.stations[S.active.idx].rounds || 3), reps: '10', load: '', secs: '30' }; var y = window.scrollY; render(); window.scrollTo(0, y); var n = document.getElementById('add-name'); if (n) n.focus(); },
    addMode: function (ds) { readAdd(); S.ui.add.mode = ds.v; var y = window.scrollY; render(); window.scrollTo(0, y); },
    cancelAdd: function () { S.ui.add = null; var y = window.scrollY; render(); window.scrollTo(0, y); },
    saveAdd: saveAdd,
    removeAdded: function (ds) { var A = S.active, j = +ds.j; A.plan.stations[A.idx].items.splice(j, 1); A.logs[A.idx].splice(j, 1); S.ui.tips = {}; saveActive(); var y = window.scrollY; render(); window.scrollTo(0, y); },
    checkConn: function () {
      var out = document.getElementById('connres'); if (!out) return;
      out.innerHTML = '<span class="muted">Checking your Apps Script…</span>';
      var t0 = Date.now();
      api('ping', {}, 30000).then(function (j) {
        var a = ((Date.now() - t0) / 1000).toFixed(1);
        var lg = j.lastGen ? '<div class="tiny muted">Last workout build: ' + (j.lastGen.ok ? 'worked' : 'failed') + ' in ' + j.lastGen.seconds + ' s' + (j.lastGen.model ? ' (' + esc(j.lastGen.model) + ')' : '') + (j.lastGen.error ? ': ' + esc(j.lastGen.error) : '') + '</div>' : '';
        out.innerHTML = '<div>Apps Script: <b style="color:var(--green)">connected</b> (' + a + ' s, version ' + esc(j.version) + ')</div>' + lg + '<div class="muted">Asking Gemini…</div>';
        if (!j.gemini) { out.innerHTML += '<div class="warn">No GEMINI_API_KEY found in Script properties.</div>'; return; }
        var t1 = Date.now();
        return api('generate', { prompt: 'Reply with JSON only: {"ok": true}' }, 120000).then(function (g) {
          out.innerHTML = out.innerHTML.replace('<div class="muted">Asking Gemini…</div>', '') + '<div>Gemini: <b style="color:var(--green)">working</b> (' + ((Date.now() - t1) / 1000).toFixed(1) + ' s, ' + esc(g.model) + ')</div>';
        }).catch(function (e) {
          out.innerHTML = out.innerHTML.replace('<div class="muted">Asking Gemini…</div>', '') + '<div class="warn">Gemini: ' + esc(failReason(e, Date.now() - t1)) + '<br><span class="tiny">' + esc(String(e.message).slice(0, 200)) + '</span></div>';
        });
      }).catch(function (e) {
        out.innerHTML = '<div class="warn">Apps Script: ' + esc(failReason(e, Date.now() - t0)) + '<br><span class="tiny">' + esc(String(e.message).slice(0, 200)) + '</span></div>';
      });
    },
    checkUpdate: function () {
      var path = location.pathname, cur = ((document.querySelector('script[src*="app.js"]') || {}).src || '').replace(/.*[?&]v=(\d+).*/, '$1');
      toast('Checking…');
      fetch(path + '?check=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (html) {
        var m = /app\.js\?v=(\d+)/.exec(html), latest = m ? m[1] : '';
        if (latest && latest === cur) { toast('You have the latest version (' + VERSION + ')'); return; }
        toast('Updating…');
        fetch(path, { cache: 'reload' }).catch(function () { }).then(function () { location.replace(path + '?u=' + Date.now()); });
      }).catch(function () { toast('No connection. Try again in a moment.'); });
    },
    testChime: function () { unlockAudio(); testChime(); toast('Chime playing. It should play over your music too. No sound? Turn the volume up.'); },
    sync: function () { flush(); pull().then(function () { toast('Up to date'); }); },
    disconnect: function () { S.cfgDraft = S.cfg; drop('wo_cfg'); S.cfg = null; render(); }
  };
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-a]'); if (!t) return;
    var fn = ACT[t.getAttribute('data-a')]; if (!fn) return;
    e.preventDefault(); fn(t.dataset, t);
  });
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.log) {
      var p = t.dataset.log.split('|'), A = S.active; A.logs[+p[0]][+p[1]][+p[2]][p[3]] = t.value;
      t.classList.toggle('ed', isEdited(+p[0], +p[1], +p[2], p[3])); saveActive(); return;
    }
    var k = t.dataset.in; if (!k) return;
    if (k === 'comment') { S.form.comment = t.value; saveForm(); }
    else if (k === 'feedback') { S.active.feedback = t.value; saveActive(); }
    else if (k === 'libq') { S.ui.lib.q = t.value; var l = document.getElementById('lib-list'); if (l) l.innerHTML = libList(); }
    else if (k === 'lift') { S.ui.prog.lift = t.value; render(); }
    else if (k === 'hkday') { saveSet('hockeyDay', +t.value); }
    else if (k === 'hktime') { if (/^\d{1,2}:\d{2}$/.test(t.value)) saveSet('hockeyTime', t.value); }
    else if (k === 'powerStart') { if (t.value) saveSet('powerStart', t.value); }
  });
  window.addEventListener('online', flush);

  // ---------------------------------------------------------------- boot
  if (S.active) {
    if (S.active.date !== today() && S.active.phase === 'overview') { S.active = null; saveActive(); }
    else S.screen = S.active.phase === 'brk' ? 'brk' : (S.active.phase === 'overview' ? 'overview' : S.active.phase);
    if (S.screen === 'station' || S.screen === 'brk') wake(true);
  }
  render();
  if (S.cfg) { pull(); flush(); }
  window.__app = S; // handy for debugging
})();
