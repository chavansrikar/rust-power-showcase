/* ==========================================================================
   Computer Networks Lab — shell, dashboard, progress, tasks/quizzes and
   shared helpers. Every simulation runs in Rust compiled to WASM (cn_* in
   docs/rust-snake.wasm); this file only organises the UI and progress.
   Exposes window.CNLab for QA. Module files register themselves via
   window.CNLab.register(id, { title, level, summary, tasks, quiz, build }).
   ========================================================================== */
(function () {
  'use strict';

  const KEY = 'rust-cn-progress-v1';
  const ORDER = ['basics', 'transmission', 'osi', 'framing', 'errors', 'control', 'network', 'transport'];
  const META = {
    basics: { num: 1, title: 'Network Fundamentals', short: 'Networks, devices, topologies, LAN vs WAN, client–server paths.', level: 'Beginner' },
    transmission: { num: 2, title: 'Data Transmission', short: 'Binary, signals, bandwidth, latency, serial vs parallel, duplex.', level: 'Beginner' },
    osi: { num: 3, title: 'OSI & TCP/IP Models', short: 'Seven layers, TCP/IP mapping, encapsulation and the data journey.', level: 'Beginner' },
    framing: { num: 4, title: 'Framing & Data Link', short: 'Framing, character count, bit/byte stuffing, HDLC, PPP, MAC.', level: 'Intermediate' },
    errors: { num: 5, title: 'Error Detection & Correction', short: 'Parity, checksum, CRC polynomial division and Hamming codes.', level: 'Intermediate' },
    control: { num: 6, title: 'Flow & Error Control', short: 'Stop-and-Wait, Go-Back-N, Selective Repeat, windows and timeouts.', level: 'Intermediate' },
    network: { num: 7, title: 'Network Layer', short: 'IPv4, subnetting, routing tables, DV/LS routing, link failures, NAT.', level: 'Advanced' },
    transport: { num: 8, title: 'Transport & Application', short: 'TCP/UDP, handshake, close, congestion control, DNS, HTTP, HTTPS basics.', level: 'Advanced' },
  };
  const REQUIRED_EXPORTS = [
    'cn_in_ptr', 'cn_text_ptr', 'cn_bytes_ptr', 'cn_out_ptr', 'cn_out_len',
    'cn_base_convert', 'cn_ascii_bits', 'cn_tx_calc', 'cn_duplex_sim', 'cn_topo_path',
    'cn_encap', 'cn_bitstuff', 'cn_bitdestuff', 'cn_charcount', 'cn_byte_stuff', 'cn_byte_destuff',
    'cn_hdlc_frame', 'cn_hdlc_parse', 'cn_ppp_frame', 'cn_mac_parse',
    'cn_parity_encode', 'cn_parity_check', 'cn_checksum', 'cn_crc', 'cn_hamming_encode',
    'cn_hamming_decode', 'cn_error_compare', 'cn_arq_sim', 'cn_ipv4', 'cn_subnet',
    'cn_subnet_split', 'cn_route', 'cn_lpm', 'cn_nat_reset', 'cn_nat_out', 'cn_nat_in',
    'cn_tcp_handshake', 'cn_tcp_close', 'cn_tcp_congestion', 'cn_dns_resolve', 'cn_http', 'cn_socket_sim',
  ];

  const registry = {};
  const tabs = {};        // built module UI handles
  const redraws = {};     // per-module redraw callbacks
  let wasm = null;
  let booted = false;
  let activeTab = ORDER[0];
  let cnActive = false;
  let toastTimer = 0;
  let state = loadState();
  let readyResolve;
  const ready = new Promise(res => { readyResolve = res; });
  const tickers = new Set();
  let rafId = 0;
  let lastFrame = 0;

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ------------------------------------------------------------------ state */
  function defaultState() { return { tasks: {}, quiz: {}, experiments: [], visited: {}, lastTab: null }; }
  function loadState() {
    try {
      const o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!o || typeof o !== 'object') return defaultState();
      return {
        tasks: (o.tasks && typeof o.tasks === 'object') ? o.tasks : {},
        quiz: (o.quiz && typeof o.quiz === 'object') ? o.quiz : {},
        experiments: Array.isArray(o.experiments) ? o.experiments.slice(0, 12) : [],
        visited: (o.visited && typeof o.visited === 'object') ? o.visited : {},
        lastTab: typeof o.lastTab === 'string' ? o.lastTab : null,
      };
    } catch (_) { return defaultState(); }
  }
  function saveState() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} }

  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function isCNActive() { return document.body.dataset.view === 'cn' || !!document.querySelector('#view-cn.active'); }
  function moduleTasks(id) { const m = registry[id]; return (m && Array.isArray(m.tasks)) ? m.tasks : []; }
  function moduleDone(id) {
    const ts = moduleTasks(id);
    return ts.length > 0 && ts.every(t => !!state.tasks[t.id]);
  }
  function allTasks() { const out = []; for (const id of ORDER) for (const t of moduleTasks(id)) out.push(Object.assign({ mod: id }, t)); return out; }
  function allQuizQuestions() { let n = 0; for (const id of ORDER) if (registry[id] && registry[id].quiz) n += registry[id].quiz.length; return n; }
  function quizSolvedTotal() {
    let n = 0;
    for (const id of ORDER) {
      const q = registry[id] && registry[id].quiz; const s = state.quiz[id] && state.quiz[id].solved;
      if (!q || !s) continue;
      for (let i = 0; i < q.length; i++) if (s[i]) n++;
    }
    return n;
  }
  function pct(done, total) { return total > 0 ? Math.round(done / total * 100) : 0; }

  /* ------------------------------------------------------------ toast + notes */
  function toast(msg) {
    const el = document.getElementById('cn-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ---------------------------------------------------------------- WASM I/O */
  function putText(text) {
    const b = new TextEncoder().encode(String(text == null ? '' : text));
    const n = Math.min(b.length, 127 * 1024);
    new Uint8Array(wasm.memory.buffer, wasm.cn_text_ptr(), n).set(b.subarray(0, n));
    return n;
  }
  function putTextZ(text) {
    const n = putText(text);
    new Uint8Array(wasm.memory.buffer, wasm.cn_text_ptr() + n, 1)[0] = 0;
    return n;
  }
  function putBytes(arr) {
    const a = Array.from(arr || []).map(x => Number(x) & 255).slice(0, 4096);
    new Uint8Array(wasm.memory.buffer, wasm.cn_bytes_ptr(), a.length).set(a);
    return a.length;
  }
  function putFloats(vals) {
    const f = new Float32Array(wasm.memory.buffer, wasm.cn_in_ptr(), vals.length);
    f.set(vals);
    return vals.length;
  }
  function out() {
    const n = wasm.cn_out_len() >>> 0;
    if (!n || n > 512 * 1024) return { ok: false, error: 'Engine returned an invalid response length.' };
    try {
      return JSON.parse(new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, wasm.cn_out_ptr(), n)));
    } catch (_) { return { ok: false, error: 'Engine response was not valid JSON.' }; }
  }
  function callText(fn, text, ...args) { const n = putText(text); wasm[fn](n, ...args); return out(); }
  function callBytes(fn, arr, ...args) { const n = putBytes(arr); wasm[fn](n, ...args); return out(); }
  function hexToBytes(hex) {
    const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
    const a = [];
    for (let i = 0; i + 1 < clean.length; i += 2) a.push(parseInt(clean.slice(i, i + 2), 16));
    return a;
  }
  function bytesToHex(arr) { return Array.from(arr || []).map(b => (b & 255).toString(16).toUpperCase().padStart(2, '0')).join(''); }

  /* --------------------------------------------------------------- palettes */
  let palCache = null, palNight = null;
  function palette(force) {
    const night = document.body.classList.contains('night');
    if (palCache && !force && palNight === night) return palCache;
    const cs = getComputedStyle(document.body);
    const v = n => (cs.getPropertyValue(n) || '').trim() || '#888888';
    palCache = {
      ink: v('--rr-ink'), muted: v('--rr-muted'), faint: v('--rr-faint'), line: v('--rr-line'), line2: v('--rr-line-strong'),
      panel: v('--rr-panel-solid'), panel2: v('--rr-panel-2'), orange: v('--rr-orange'), red: v('--rr-red'), rose: v('--rr-rose'),
      amber: v('--rr-amber'), teal: v('--rr-teal'), violet: v('--rr-violet'), sky: v('--rr-sky'), green: v('--rr-green'), bg: v('--rr-bg'),
    };
    palNight = night;
    return palCache;
  }
  function rgba(hex, a) {
    const h = String(hex).trim();
    if (h[0] !== '#' || (h.length !== 7 && h.length !== 4)) return h;
    const n = h.length === 4 ? h.slice(1).split('').map(c => c + c).join('') : h.slice(1);
    const r = parseInt(n.slice(0, 2), 16), g = parseInt(n.slice(2, 4), 16), b = parseInt(n.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  /* ---------------------------------------------------------- canvas helpers */
  function fitCanvas(c) {
    if (!c) return null;
    const r = c.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(r.width * dpr)), ph = Math.max(1, Math.round(r.height * dpr));
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    return { g, W: r.width, H: r.height };
  }
  function roundRect(g, x, y, w, h, r) {
    const rr = Math.min(r == null ? 8 : r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + rr, y); g.lineTo(x + w - rr, y); g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr); g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h); g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr); g.quadraticCurveTo(x, y, x + rr, y); g.closePath();
  }
  function arrow(g, x1, y1, x2, y2, color, opt) {
    const o = opt || {}; const lw = o.width || 2; const head = o.head || 7;
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = lw; g.lineCap = 'round';
    if (o.dash) g.setLineDash(o.dash);
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const bx = x2 - Math.cos(ang) * head, by = y2 - Math.sin(ang) * head;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(bx, by); g.stroke();
    g.setLineDash([]);
    g.beginPath(); g.moveTo(x2, y2);
    g.lineTo(x2 - Math.cos(ang - 0.45) * head * 1.4, y2 - Math.sin(ang - 0.45) * head * 1.4);
    g.lineTo(x2 - Math.cos(ang + 0.45) * head * 1.4, y2 - Math.sin(ang + 0.45) * head * 1.4);
    g.closePath(); g.fill();
    g.restore();
  }
  function text(g, str, x, y, opt) {
    const o = opt || {};
    g.save(); g.fillStyle = o.color || '#888'; g.font = o.font || '600 11px ui-monospace, Menlo, monospace';
    g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'middle';
    if (o.maxWidth) g.fillText(String(str), x, y, o.maxWidth); else g.fillText(String(str), x, y);
    g.restore();
  }

  /* ----------------------------------------------------------- HTML helpers */
  function bitRow(bits, opt) {
    const o = opt || {}; const s = String(bits == null ? '' : bits);
    const has = (set, i) => set && (set instanceof Set ? set.has(i) : (Array.isArray(set) ? set.includes(i) : false));
    let html = '<span class="cn-bits">';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      let cls = 'cn-bit' + (ch === '0' ? ' zero' : '');
      if (has(o.ins, i)) cls += ' ins';
      if (has(o.err, i)) cls += ' err';
      if (has(o.flag, i)) cls += ' flag';
      if (has(o.fcs, i)) cls += ' fcs';
      if (o.cur === i) cls += ' cur';
      if (o.muted && i >= o.muted) cls += ' muted';
      html += `<span class="${cls}">${esc(ch)}</span>`;
    }
    return html + '</span>';
  }
  function bitGroup(label, bits, opt) {
    return `<span class="cn-bit-group">${label ? `<span class="cn-bit-label">${esc(label)}</span>` : ''}${bitRow(bits, opt)}</span>`;
  }
  function hexdump(bytes, opt) {
    const o = opt || {}; const arr = Array.from(bytes || []);
    if (!arr.length) return '<div class="cn-note">(no bytes)</div>';
    const hl = o.hl || null; // {start, len}
    let rows = [];
    for (let off = 0; off < arr.length; off += 16) {
      let hs = '', as = '';
      for (let i = off; i < Math.min(arr.length, off + 16); i++) {
        const b = arr[i] & 255;
        let cls = '';
        if (hl && i >= hl.start && i < hl.start + hl.len) cls = 'hl';
        if (o.err && o.err.has && o.err.has(i)) cls = 'err';
        hs += `<span${cls ? ` class="${cls}"` : ''}>${b.toString(16).toUpperCase().padStart(2, '0')}</span> `;
        as += (b >= 32 && b < 127) ? esc(String.fromCharCode(b)) : '.';
      }
      rows.push(`<div class="cn-hex-row"><span class="cn-hex-off">${off.toString(16).toUpperCase().padStart(4, '0')}</span><span class="cn-hex-bytes">${hs}</span><span class="cn-hex-ascii">${as}</span></div>`);
    }
    return `<div class="cn-hexdump">${rows.join('')}</div>`;
  }
  function table(headers, rows, rowClasses) {
    return `<div class="cn-table-wrap"><table class="cn-table"><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
      rows.map((r, ri) => `<tr${rowClasses && rowClasses[ri] ? ` class="${rowClasses[ri]}"` : ''}>${r.map(c => {
        if (c && typeof c === 'object') return `<td class="${c.cls || ''}">${c.html != null ? c.html : esc(c.t)}</td>`;
        return `<td>${c == null ? '' : c}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function explain(items) {
    return '<ul class="cn-explain">' + items.map(it => `<li><b>${esc(it[0])}</b>${it[1]}</li>`).join('') + '</ul>';
  }
  function note(html, cls) { return `<div class="cn-note${cls ? ' ' + cls : ''}">${html}</div>`; }
  function stat(label, value, cls) { return `<div class="cn-stat${cls ? ' ' + cls : ''}"><small>${esc(label)}</small><b>${value == null ? '—' : value}</b></div>`; }
  function stats(items, cls) { return `<div class="cn-stats${cls ? ' ' + cls : ''}">${items.map(it => stat(it[0], it[1], it[2])).join('')}</div>`; }
  function fmt(v, d) { return (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(d == null ? 2 : d); }
  function lcg(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* --------------------------------------------------- shared module UI kit */
  const STAGE_NAMES = ['Problem', 'Fundamentals', 'Demo', 'Experiment', 'Step execution', 'Break & debug'];
  function uiMap(id) {
    return `<nav class="cn-stage-map" aria-label="Module stages">` +
      STAGE_NAMES.map((name, i) => `<a href="#cn-${id}-s${i + 1}"><b>${i + 1}</b> ${esc(name)}</a>`).join('') +
      `<a href="#cn-${id}-s7"><b>7</b> Tasks</a><a href="#cn-${id}-s8"><b>8</b> Quiz</a></nav>`;
  }
  function uiStage(id, n, title, sub, body) {
    const kind = n <= 6 ? ['', 'problem', 'fundamentals', 'demo', 'exp', 'step', 'dbg'][n] : '';
    const tag = n <= 6 ? `<div class="cn-lab-sub"><span class="cn-tag ${kind}">${esc(STAGE_NAMES[n - 1])}</span><span>${esc(sub || '')}</span></div>` : '';
    return `<section class="cn-stage" id="cn-${id}-s${n}">
      <div class="cn-stage-head"><span class="cn-stage-n">${n}</span><h4>${title}</h4><small>${esc(sub || STAGE_NAMES[n - 1] || '')}</small></div>
      ${tag}${body || ''}
    </section>`;
  }
  function uiAnchors(host, id) {
    const panel = host.closest ? host.closest('.cn-panel') : null;
    if (!panel) return;
    const t = panel.querySelector('[data-tasks]'); const tc = t && t.closest('.cn-card');
    if (tc) tc.id = 'cn-' + id + '-s7';
    const q = panel.querySelector('[data-quizhost]'); const qc = q && q.closest('.cn-card');
    if (qc) qc.id = 'cn-' + id + '-s8';
  }
  function uiChips(items) {
    return `<div class="cn-chips">${items.map(it => `<span class="cn-chip${it[1] ? ' ' + it[1] : ''}">${it[0]}</span>`).join('')}</div>`;
  }
  function uiSaveBtn(attr) {
    return `<button type="button" class="cn-btn cn-sm" ${attr || 'data-save-exp'}>💾 Save experiment</button>`;
  }
  function uiSeg(attr, items, active) {
    return `<div class="cn-seg" ${attr} role="tablist">${items.map((it, i) =>
      `<button type="button" class="${i === active ? 'active' : ''}" data-idx="${i}" data-val="${esc(it[1] == null ? it[0] : it[1])}">${esc(it[0])}</button>`).join('')}</div>`;
  }
  function uiBindSeg(host, attr, onPick) {
    const seg = host.querySelector('[' + attr + ']'); if (!seg) return;
    seg.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-val]'); if (!b) return;
      seg.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
      onPick(b.dataset.val, b);
    });
  }
  const UI = { names: STAGE_NAMES, map: uiMap, stage: uiStage, anchors: uiAnchors, chips: uiChips, saveBtn: uiSaveBtn, seg: uiSeg, bindSeg: uiBindSeg };

  /* --------------------------------------------------------------- tickers */
  function addTicker(intervalFn, fn) {
    const t = { intervalFn, fn, acc: 0, last: performance.now() };
    tickers.add(t);
    return () => tickers.delete(t);
  }
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = lastFrame ? Math.min(120, now - lastFrame) : 0;
    lastFrame = now;
    if (!cnActive || document.hidden || reducedMotion()) return;
    for (const t of Array.from(tickers)) {
      t.acc += dt;
      const iv = Math.max(40, typeof t.intervalFn === 'function' ? t.intervalFn() : (t.intervalFn || 400));
      if (t.acc >= iv) { t.acc = 0; try { t.fn(); } catch (err) { console.warn('[CN Lab] ticker', err); } }
    }
  }
  function syncLoop() {
    if (!rafId) { lastFrame = performance.now(); rafId = requestAnimationFrame(frame); }
  }

  /* ------------------------------------------------------- lab tabs helper */
  function buildLabs(host, labs) {
    host.innerHTML =
      `<div class="cn-labs" role="tablist" aria-label="Simulations">` +
      labs.map((l, i) => `<button type="button" role="tab" class="cn-lab-tab${i === 0 ? ' active' : ''}" aria-selected="${i === 0}" data-lab="${esc(l.id)}">${esc(l.label)}</button>`).join('') +
      `</div>` +
      labs.map((l, i) => `<section class="cn-lab-panel${i === 0 ? ' active' : ''}" role="tabpanel" data-lab="${esc(l.id)}">${l.body || ''}</section>`).join('');
    const btns = $$('.cn-lab-tab', host), panels = $$('.cn-lab-panel', host);
    const show = (id, focus) => {
      const idx = labs.findIndex(l => l.id === id);
      if (idx < 0) return;
      btns.forEach((b, k) => { b.classList.toggle('active', k === idx); b.setAttribute('aria-selected', k === idx ? 'true' : 'false'); if (focus && k === idx) b.focus(); });
      panels.forEach((p, k) => p.classList.toggle('active', k === idx));
      const onShow = labs[idx].onShow;
      if (onShow) { try { onShow(); } catch (err) { console.warn('[CN Lab] lab show', err); } }
      const modId = host.dataset.mod || (host.closest && host.closest('[data-modbody]') ? host.closest('[data-modbody]').dataset.modbody : '');
      if (modId && redraws[modId]) { try { redraws[modId](); } catch (_) {} }
    };
    btns.forEach((b, k) => {
      b.addEventListener('click', () => show(b.dataset.lab));
      b.addEventListener('keydown', ev => {
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
          ev.preventDefault(); const n = (k + (ev.key === 'ArrowRight' ? 1 : -1) + labs.length) % labs.length; show(labs[n].id, true);
        }
      });
    });
    return { show, panel: id => host.querySelector(`.cn-lab-panel[data-lab="${CSS.escape(id)}"]`) };
  }

  /* ------------------------------------------------------------ step player */
  function playerUI(opts) {
    const o = opts || {};
    return `<div class="cn-row cn-tight" data-player-row>
      <button type="button" class="cn-btn cn-sm" data-pact="prev">◀ Prev</button>
      <button type="button" class="cn-btn cn-sm cn-primary" data-pact="play">▶ Play</button>
      <button type="button" class="cn-btn cn-sm" data-pact="next">Next ▶</button>
      <button type="button" class="cn-btn cn-sm" data-pact="end">⏭ End</button>
      <button type="button" class="cn-btn cn-sm" data-pact="reset">↺ Reset</button>
      ${o.speed === false ? '' : `<select data-pspeed aria-label="Playback speed" style="width:auto;min-height:34px;padding:4px 8px;font-size:12px"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select>`}
    </div>`;
  }
  function createPlayer(root, opts) {
    let idx = opts.initial || 0, playing = false, remove = null;
    const count = () => Math.max(1, opts.count());
    const speed = () => parseFloat((root.querySelector('[data-pspeed]') || {}).value || '1') || 1;
    const interval = () => { const base = typeof opts.interval === 'function' ? opts.interval() : (opts.interval || 400); return base / speed(); };
    function emit() {
      idx = clamp(idx, 0, count() - 1);
      try { opts.render(idx); } catch (err) { console.warn('[CN Lab] player render', err); }
      const pb = root.querySelector('[data-pact="play"]');
      if (pb) pb.textContent = playing ? '❚❚ Pause' : '▶ Play';
    }
    function stop() { if (playing) { playing = false; if (remove) { remove(); remove = null; } emit(); } }
    function tick() {
      if (idx >= count() - 1) { stop(); return; }
      idx++; emit();
    }
    function play() {
      if (count() <= 1) { emit(); return; }
      if (reducedMotion()) { idx = count() - 1; emit(); return; }
      if (playing) return;
      playing = true; remove = addTicker(interval, tick); emit();
    }
    root.addEventListener('click', ev => {
      const b = ev.target.closest('[data-pact]'); if (!b || !root.contains(b) || b.closest('[data-other-player]')) return;
      const a = b.dataset.pact;
      if (a === 'prev') { stop(); idx--; emit(); }
      else if (a === 'next') { stop(); idx++; emit(); }
      else if (a === 'play') { if (playing) stop(); else play(); }
      else if (a === 'end') { stop(); idx = count() - 1; emit(); }
      else if (a === 'reset') { stop(); idx = opts.initial || 0; emit(); }
    });
    return {
      refresh: emit, render: emit, play, pause: stop,
      reset() { stop(); idx = opts.initial || 0; emit(); },
      setIndex(n, pause) { if (pause) stop(); idx = n; emit(); },
      get index() { return idx; }, get length() { return count(); }, get playing() { return playing; },
    };
  }

  /* ---------------------------------------------------------------- progress */
  function complete(modId, taskId) {
    if (!registry[modId]) return false;
    const t = moduleTasks(modId).find(x => x.id === taskId);
    if (!t) return false;
    if (state.tasks[taskId]) return false;
    state.tasks[taskId] = Date.now();
    saveState();
    syncTaskUI(modId);
    updateProgress();
    renderDash();
    toast('✓ Task complete: ' + t.label);
    return true;
  }
  function taskListHTML(modId) {
    return moduleTasks(modId).map(t =>
      `<li class="cn-task${state.tasks[t.id] ? ' done' : ''}" data-task="${esc(t.id)}"><span class="cn-check" aria-hidden="true">✓</span><span>${esc(t.label)}</span></li>`
    ).join('');
  }
  function syncTaskUI(modId) {
    const list = document.querySelector(`[data-tasks="${modId}"]`);
    if (list && registry[modId]) list.innerHTML = taskListHTML(modId);
  }
  function moduleStats(id) {
    const ts = moduleTasks(id); const done = ts.filter(t => state.tasks[t.id]).length;
    return { done, total: ts.length, pct: pct(done, ts.length), complete: ts.length > 0 && done === ts.length };
  }
  function updateProgress() {
    const all = allTasks(); const done = all.filter(t => state.tasks[t.id]).length;
    const p = pct(done, all.length);
    const fill = document.getElementById('cn-progress-fill');
    if (fill) fill.style.width = p + '%';
    const lab = document.getElementById('cn-progress-label');
    if (lab) lab.textContent = `${done} / ${all.length} tasks · ${p}% complete`;
    const bar = document.getElementById('cn-progress');
    if (bar) bar.setAttribute('aria-valuenow', String(p));
    for (const id of ORDER) {
      const st = moduleStats(id);
      const tab = document.getElementById('cntab-' + id);
      if (tab) {
        tab.dataset.done = st.complete ? 'true' : 'false';
        tab.dataset.partial = (!st.complete && st.done > 0) ? 'true' : 'false';
        tab.title = `${META[id].title} — ${st.done}/${st.total} tasks`;
      }
      const card = document.querySelector(`.cn-modcard[data-mod="${id}"]`);
      if (card) {
        const barEl = card.querySelector('.cn-bar i'); if (barEl) barEl.style.width = st.pct + '%';
        const s = card.querySelector('[data-modstat]'); if (s) s.textContent = `${st.done}/${st.total} tasks · ${st.pct}%`;
      }
    }
  }

  /* --------------------------------------------------------------- dashboard */
  function nextTarget() {
    for (const id of ORDER) { const st = moduleStats(id); if (!st.complete) {
      const task = moduleTasks(id).find(t => !state.tasks[t.id]);
      return { id, title: META[id].title, task: task ? task.label : 'Complete the module', review: false };
    } }
    return { id: activeTab, title: META[activeTab].title, task: 'All modules complete — revisit any simulation or retake a quiz.', review: true };
  }
  function renderDash() {
    const host = document.getElementById('cn-dash');
    if (!host || !booted) return;
    const all = allTasks(); const done = all.filter(t => state.tasks[t.id]).length;
    const modsDone = ORDER.filter(id => moduleStats(id).complete).length;
    const quizN = quizSolvedTotal(), quizT = allQuizQuestions();
    const nt = nextTarget();
    const exps = state.experiments.slice(0, 8);
    host.innerHTML =
      `<div class="cn-dcard">
        <h3>Your progress <small>saved in this browser</small></h3>
        <div class="cn-dgrid">
          <div class="cn-dstat"><small>Modules done</small><b>${modsDone} / 8</b></div>
          <div class="cn-dstat"><small>Tasks done</small><b>${done} / ${all.length}</b></div>
          <div class="cn-dstat"><small>Overall</small><b>${pct(done, all.length)}%</b></div>
          <div class="cn-dstat"><small>Quiz solved</small><b>${quizN} / ${quizT}</b></div>
        </div>
        <div class="cn-next">
          <div><b>${nt.review ? 'Review: ' : 'Next up: '}${esc(nt.title)}</b><small>${esc(nt.task)}</small></div>
          <button type="button" class="cn-btn cn-sm cn-primary" data-open="${nt.id}">${nt.review ? 'Review' : 'Open module'} →</button>
        </div>
        <h3 style="margin-top:12px">Recent experiments <small>latest first</small></h3>
        ${exps.length ? `<ul class="cn-dash-list">${exps.map(e => `<li><span>${esc(e.label)}<small>${esc(META[e.mod] ? 'M' + META[e.mod].num + ' · ' + META[e.mod].title : 'Experiment')} · ${new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></span></li>`).join('')}</ul>`
          : '<p style="margin:0;color:var(--rr-muted);font-size:12.5px">Run a simulation and use its “Save experiment” button to keep a result here.</p>'}
      </div>
      <div class="cn-dcard">
        <h3>Curriculum <small>8 modules · progressive</small></h3>
        <div class="cn-curric">
          ${ORDER.map(id => {
            const m = registry[id]; const st = moduleStats(id); const meta = META[id];
            if (!m) return '';
            return `<div class="cn-modcard${activeTab === id ? ' active' : ''}" data-mod="${id}">
              <div class="cn-modcard-top"><b>M${meta.num} · ${esc(meta.title)}</b><span class="cn-chip${st.complete ? ' good' : ''}" style="padding:1px 7px;font-size:10px">${st.complete ? '✓ done' : meta.level}</span></div>
              <small>${esc(meta.short)}</small>
              <div class="cn-bar"><i style="width:${st.pct}%"></i></div>
              <div class="cn-modcard-foot"><small data-modstat>${st.done}/${st.total} tasks · ${st.pct}%</small><button type="button" class="cn-btn cn-sm" data-open="${id}">Open →</button></div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------ quiz */
  function renderQuiz(host, modId) {
    const m = registry[modId]; if (!host || !m || !Array.isArray(m.quiz) || !m.quiz.length) { if (host) host.innerHTML = ''; return; }
    const questions = m.quiz; const taskId = modId + '-quiz';
    const hasTask = moduleTasks(modId).some(t => t.id === taskId);
    if (!state.quiz[modId]) state.quiz[modId] = { solved: {} };
    const solved = state.quiz[modId].solved || (state.quiz[modId].solved = {});
    host.innerHTML = '<div class="cn-quiz">' + questions.map((q, qi) => {
      const ok = !!solved[qi];
      return `<div class="cn-q${ok ? ' answered' : ''}" data-qi="${qi}">
        <div class="cn-qhead"><span>Question ${qi + 1} / ${questions.length}</span><span>${ok ? '✓ correct' : 'not yet'}</span></div>
        <p>${q.q}</p>
        <div class="cn-opts">${q.options.map((o, oi) => `<button type="button" class="cn-btn cn-sm cn-opt${ok && oi === q.answer ? ' correct' : ''}" data-oi="${oi}"${ok ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>
        <div class="cn-note cn-why${ok ? ' good' : ''}">${q.why || ''}</div>
      </div>`;
    }).join('') + '</div>';
    host.querySelectorAll('.cn-q').forEach(qEl => {
      const qi = +qEl.dataset.qi; const q = questions[qi];
      qEl.querySelectorAll('.cn-opt').forEach(btn => btn.addEventListener('click', () => {
        if (state.quiz[modId].solved[qi]) return;
        const oi = +btn.dataset.oi; const why = qEl.querySelector('.cn-why');
        if (oi === q.answer) {
          state.quiz[modId].solved[qi] = true; saveState();
          qEl.classList.add('answered'); btn.classList.add('correct');
          qEl.querySelectorAll('.cn-opt').forEach(b => { b.disabled = true; });
          const head = qEl.querySelector('.cn-qhead span:last-child'); if (head) head.textContent = '✓ correct';
          why.className = 'cn-note cn-why good';
          if (questions.every((_, i) => state.quiz[modId].solved[i])) {
            state.quiz[modId].done = true;
            if (hasTask && !state.tasks[taskId]) { state.tasks[taskId] = Date.now(); toast('✓ Knowledge check passed: ' + (m.title || modId)); }
            saveState(); if (hasTask) syncTaskUI(modId);
          }
          updateProgress(); renderDash();
        } else {
          btn.classList.add('wrong'); btn.disabled = true;
          qEl.classList.add('answered');
          why.className = 'cn-note cn-why bad';
          why.innerHTML = '<b>Not quite.</b> ' + (q.why || '') + ' <em>Try another option.</em>';
        }
      }));
    });
    if (questions.every((_, i) => state.quiz[modId].solved[i])) {
      state.quiz[modId].done = true;
      if (hasTask && !state.tasks[taskId]) { state.tasks[taskId] = Date.now(); saveState(); syncTaskUI(modId); }
    }
  }
  function renderAllQuizzes() {
    for (const id of ORDER) {
      const host = document.querySelector(`[data-quizhost="${id}"]`);
      if (host && registry[id]) renderQuiz(host, id);
    }
  }

  /* ------------------------------------------------------------------ tabs */
  function setTab(id, opts) {
    if (!registry[id] || ORDER.indexOf(id) < 0) return false;
    activeTab = id;
    state.lastTab = id; state.visited[id] = (state.visited[id] || 0) + 1; saveState();
    for (const tid of ORDER) {
      const tab = document.getElementById('cntab-' + tid);
      const panel = document.getElementById('cnpanel-' + tid);
      const on = tid === id;
      if (tab) { tab.setAttribute('aria-selected', on ? 'true' : 'false'); tab.tabIndex = on ? 0 : -1; }
      if (panel) panel.classList.toggle('active', on);
    }
    $$('.cn-modcard[data-mod]').forEach(c => c.classList.toggle('active', c.dataset.mod === id));
    if (redraws[id]) { try { redraws[id](); } catch (err) { console.warn('[CN Lab] redraw', err); } }
    if (opts && opts.focus) { const tab = document.getElementById('cntab-' + id); if (tab) tab.focus(); }
    if (opts && opts.scroll) {
      const panel = document.getElementById('cnpanel-' + id);
      try { panel.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }); } catch (_) {}
    }
    return true;
  }

  /* ------------------------------------------------------------- module ctx */
  const baseCtx = {
    h: esc, esc, clamp, fmt, lcg, rgba, bytesToHex, hexToBytes,
    get wasm() { return wasm; }, get e() { return wasm; },
    callText, callBytes, putText, putTextZ, putBytes, putFloats, out,
    readJson: out,
    palette, fitCanvas, roundRect, arrow, text, drawText: text,
    bitRow, bitGroup, hexdump, table, explain, note, stat, stats,
    labs: buildLabs, playerUI, player: createPlayer, reducedMotion,
    ui: UI,
    toast,
    saveExperiment(label) {
      state.experiments.unshift({ mod: this.moduleId, label: String(label).slice(0, 140), at: Date.now() });
      state.experiments = state.experiments.slice(0, 12); saveState(); renderDash(); toast('Saved experiment');
    },
  };
  function moduleCtx(id) {
    return Object.assign({}, baseCtx, {
      moduleId: id,
      complete: taskId => complete(id, taskId),
      onRedraw: fn => { redraws[id] = fn; },
    });
  }

  /* ------------------------------------------------------------- shell / boot */
  function buildShell() {
    const root = document.getElementById('cnApp');
    if (!root) return false;
    root.innerHTML = `
      <section class="cn-hero">
        <p class="eyebrow">Computer Networks Lab · Rust → WebAssembly</p>
        <h2>See how data actually travels — at every layer.</h2>
        <p>Eight progressive modules turn networking theory into working simulations. Every calculation, frame, checksum, retransmission, route lookup and TCP segment is produced by real Rust code compiled to WebAssembly and running locally in your browser — no servers, no network calls, no mocked results.</p>
        <div class="cn-hero-chips">
          <span class="cn-chip">8 modules</span>
          <span class="cn-chip">42 cn_* WASM exports</span>
          <span class="cn-chip">Step-by-step simulations</span>
          <span class="cn-chip">Tasks + quizzes saved locally</span>
        </div>
        <div class="cn-progress">
          <div class="cn-progress-bar" id="cn-progress" role="progressbar" aria-label="Course progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="cn-progress-fill" id="cn-progress-fill"></div></div>
          <span class="cn-progress-label" id="cn-progress-label">0 / 0 tasks · 0% complete</span>
        </div>
      </section>
      <div id="cn-boot" class="cn-loading"><span class="cn-spinner" aria-hidden="true"></span><span>Loading the Rust/WASM networking engines…</span></div>
      <div id="cn-boot-error" class="cn-note bad" hidden></div>
      <div class="cn-dash" id="cn-dash"></div>
      <div class="cn-tabbar" role="tablist" aria-label="CN Lab modules" id="cn-tabbar">
        ${ORDER.map(id => `<button type="button" role="tab" class="cn-tab" id="cntab-${id}" aria-controls="cnpanel-${id}" aria-selected="false" tabindex="-1" data-done="false" data-partial="false"><span class="cn-tab-dot" aria-hidden="true"></span><span>M${META[id].num} · ${esc(META[id].title)}</span></button>`).join('')}
      </div>
      ${ORDER.map(id => `<section class="cn-panel" id="cnpanel-${id}" role="tabpanel" aria-labelledby="cntab-${id}" tabindex="-1"></section>`).join('')}
      <div class="cn-toast" id="cn-toast" role="status" aria-live="polite"></div>`;
    return true;
  }

  function bindShell() {
    const bar = document.getElementById('cn-tabbar');
    if (bar) {
      bar.addEventListener('click', ev => {
        const b = ev.target.closest('.cn-tab'); if (!b) return;
        const id = b.id.replace('cntab-', ''); setTab(id);
      });
      bar.addEventListener('keydown', ev => {
        const cur = ORDER.indexOf(activeTab);
        let n = -1;
        if (ev.key === 'ArrowRight') n = (cur + 1) % ORDER.length;
        else if (ev.key === 'ArrowLeft') n = (cur - 1 + ORDER.length) % ORDER.length;
        else if (ev.key === 'Home') n = 0;
        else if (ev.key === 'End') n = ORDER.length - 1;
        if (n >= 0) { ev.preventDefault(); setTab(ORDER[n], { focus: true }); }
      });
    }
    const dash = document.getElementById('cn-dash');
    if (dash) dash.addEventListener('click', ev => {
      const b = ev.target.closest('[data-open]'); if (!b) return;
      setTab(b.dataset.open, { scroll: true });
    });
  }

  function bootError(err) {
    const box = document.getElementById('cn-boot-error');
    const msg = (err && err.message) || String(err);
    if (box) {
      box.hidden = false;
      box.innerHTML = `<b>Could not start the Rust/WASM networking engines.</b> <p style="margin:6px 0 0">${esc(msg)}</p><p style="margin:6px 0 0">The simulations need <code>assets/rust-snake.wasm</code> served over http(s). Open the site from a web server (for example <code>python3 -m http.server</code>) or check the browser console for the network error.</p>`;
    }
  }

  function buildModules() {
    for (const id of ORDER) {
      const m = registry[id]; const panel = document.getElementById('cnpanel-' + id);
      if (!m || !panel) { if (panel) panel.innerHTML = notice('This module script did not load.', 'bad'); continue; }
      const meta = META[id];
      panel.innerHTML = `
        <div class="cn-modhead">
          <div>
            <h3><span class="cn-level">${esc(m.level || meta.level)}</span>Module ${meta.num} · ${esc(m.title || meta.title)}</h3>
            <p>${m.summary || meta.short}</p>
          </div>
        </div>
        <div class="cn-modbody" data-modbody="${id}"></div>
        <div class="cn-grid2" style="margin-top:12px;align-items:start">
          <div class="cn-card cn-flat"><h4>Learning tasks <small style="font-weight:500;color:var(--rr-muted)">— complete the simulations to tick these off</small></h4><ul class="cn-tasks" data-tasks="${id}">${taskListHTML(id)}</ul></div>
          <div class="cn-card cn-flat"><h4>Knowledge check</h4><div data-quizhost="${id}"></div></div>
        </div>`;
      const body = panel.querySelector('[data-modbody]');
      try {
        m.build(body, moduleCtx(id));
        tabs[id] = { built: true };
      } catch (err) {
        console.warn('[CN Lab] build ' + id, err);
        body.innerHTML = notice('This module failed to initialise: ' + esc((err && err.message) || String(err)), 'bad');
      }
      renderQuiz(panel.querySelector('[data-quizhost]'), id);
    }
  }
  function notice(html, cls) { return `<div class="cn-note${cls ? ' ' + cls : ''}">${html}</div>`; }

  async function boot() {
    if (!buildShell()) return;
    bindShell();
    const loading = document.getElementById('cn-boot');
    const loader = window.RustWasm && window.RustWasm.load;
    try {
      if (typeof loader !== 'function') throw new Error('Shared WASM loader (window.RustWasm.load) not found — check that app.js loaded first.');
      wasm = await loader();
      if (wasm && wasm.wasm) wasm = wasm.wasm; // tolerate { wasm } wrappers
      const missing = REQUIRED_EXPORTS.filter(k => typeof wasm[k] !== 'function');
      if (missing.length) throw new Error('rust-snake.wasm is missing CN engine export(s): ' + missing.slice(0, 6).join(', ') + (missing.length > 6 ? '…' : '') + '. Rebuild the WASM with the cn module.');
      buildModules();
      if (loading) loading.style.display = 'none';
      booted = true;
      updateProgress();
      renderDash();
      let initTab = ORDER[0];
      try {
        const m = /[?&]tab=([a-z]+)/.exec(location.hash || '');
        if (m && registry[m[1]]) initTab = m[1];
      } catch (_) {}
      if (!registry[initTab] && registry[state.lastTab]) initTab = state.lastTab;
      setTab(initTab);
      cnActive = isCNActive();
      syncLoop();
      readyResolve(true);
    } catch (err) {
      if (loading) loading.style.display = 'none';
      bootError(err);
      try { console.warn('[CN Lab] boot failed', err); } catch (_) {}
      readyResolve(false);
    }
  }

  /* ------------------------------------------------------------------ events */
  window.addEventListener('resize', () => {
    if (!booted || !cnActive) return;
    if (redraws[activeTab]) { try { redraws[activeTab](); } catch (_) {} }
  });
  window.addEventListener('rustrush:view', ev => {
    const name = ev && ev.detail && ev.detail.name;
    const on = name === 'cn' || isCNActive();
    if (on) {
      cnActive = true;
      if (booted) { if (redraws[activeTab]) { try { redraws[activeTab](); } catch (_) {} } syncLoop(); }
    } else {
      cnActive = false;
    }
  });
  window.addEventListener('rustrush:theme', () => {
    palette(true);
    if (cnActive && booted && redraws[activeTab]) { try { redraws[activeTab](); } catch (_) {} }
  });
  document.addEventListener('visibilitychange', () => { lastFrame = performance.now(); });

  /* --------------------------------------------------------------- public API */
  window.CNLab = {
    ready,
    tabs: ORDER.slice(),
    meta: META,
    register(id, mod) {
      if (ORDER.indexOf(id) < 0) { console.warn('[CN Lab] unknown module id', id); return; }
      registry[id] = Object.assign({ level: META[id].level, title: META[id].title }, mod);
    },
    get activeTab() { return activeTab; },
    isReady() { return booted; },
    setTab(id, opts) { return setTab(id, opts); },
    getState() {
      const all = allTasks(); const mods = {};
      for (const id of ORDER) {
        const st = moduleStats(id);
        mods[id] = { done: st.done, total: st.total, pct: st.pct, complete: st.complete, visited: state.visited[id] || 0 };
      }
      return {
        activeTab, ready: booted,
        tasksDone: Object.assign({}, state.tasks),
        done: all.filter(t => state.tasks[t.id]).length, total: all.length,
        modules: mods,
        quiz: JSON.parse(JSON.stringify(state.quiz)),
        experiments: state.experiments.slice(),
        lastTab: state.lastTab,
      };
    },
    taskResults() { return Object.assign({}, state.tasks); },
    resetTasks() {
      state.tasks = {}; state.quiz = {}; state.experiments = [];
      saveState();
      for (const id of ORDER) syncTaskUI(id);
      renderAllQuizzes();
      updateProgress(); renderDash();
      if (booted) toast('Progress reset');
      return true;
    },
    getWasm() { return wasm; },
  };

  function start() { boot(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else setTimeout(start, 0);
})();
