/* ==========================================================================
   ML Lab — interactive Machine Learning simulations.
   Every algorithm runs in Rust compiled to WASM (docs/rust-snake.wasm, ml_*).
   This file only handles UI, canvas rendering, playback and progress.
   Exposes window.MLLab for QA.
   ========================================================================== */
(function () {
  'use strict';

  const KEY = 'rust-ml-tasks-v1';
  /* Ordered from simplest to most advanced: Start Here guide, then the 8 topics. */
  const ORDER = ['start', 'fit', 'classify', 'cluster', 'spam', 'overfit', 'neural', 'anomaly', 'choose'];
  const TAB_META = {
    start: ['Start Here', 'start'],
    fit: ['Fit a Line', 'beginner'],
    classify: ['Classify', 'beginner'],
    cluster: ['Cluster', 'intermediate'],
    spam: ['Spam Filter', 'intermediate'],
    overfit: ['Overfit Lab', 'intermediate'],
    neural: ['Neural Net', 'advanced'],
    anomaly: ['Fraud / Anomaly', 'advanced'],
    choose: ['Choose an Algorithm', 'all'],
  };
  const LEVEL_LABEL = {
    start: 'Start Here',
    beginner: 'Level 1 · Beginner',
    intermediate: 'Level 2 · Intermediate',
    advanced: 'Level 3 · Advanced',
    all: 'Capstone · All levels',
  };
  let wasm = null;
  let booted = false;
  let mlActive = false;
  let activeTab = 'start';
  let rafId = 0;
  let lastT = 0;
  let palCache = null;
  let palNight = null;
  let taskDone = loadTasks();
  let readyResolve;
  const ready = new Promise(res => { readyResolve = res; });
  const tabs = {};

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d) => (v == null || !isFinite(v)) ? '—' : Number(v).toFixed(d == null ? 3 : d);
  const pct = (v, d) => (v == null || !isFinite(v)) ? '—' : (Number(v) * 100).toFixed(d == null ? 1 : d) + '%';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function loadTasks() {
    try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
    catch (_) { return {}; }
  }
  function saveTasks() { try { localStorage.setItem(KEY, JSON.stringify(taskDone)); } catch (_) {} }

  function lcg(seed) {
    let s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function reducedMotion() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function isMLActive() { return document.body.dataset.view === 'ml' || !!document.querySelector('#view-ml.active'); }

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

  /* ---------- WASM helpers ---------- */
  function putF(e, arr) {
    const f = new Float32Array(e.memory.buffer, e.ml_in_ptr(), arr.length);
    f.set(arr);
  }
  function putT(e, s) {
    const b = new TextEncoder().encode(String(s));
    const n = Math.min(b.length, 60000);
    new Uint8Array(e.memory.buffer, e.ml_text_ptr(), n).set(b.subarray(0, n));
    return n;
  }
  function out(e) {
    const n = e.ml_out_len() >>> 0;
    return JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.ml_out_ptr(), n)));
  }
  function gridSnap(e) {
    const w = e.ml_grid_w(), h = e.ml_grid_h();
    return { w, h, data: new Float32Array(new Float32Array(e.memory.buffer, e.ml_grid_ptr(), w * h)) };
  }

  /* ---------- canvas helpers ---------- */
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
  function canvasPos(c, ev) {
    const r = c.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
  }
  function dot(g, x, y, r, fill, stroke, lw) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1.5; g.stroke(); }
  }
  function legend(g, x, y, items, pal) {
    g.save();
    g.font = '600 11px ui-monospace, Menlo, monospace';
    g.textBaseline = 'middle';
    let cx = x;
    for (const [label, color, shape] of items) {
      g.fillStyle = color;
      if (shape === 'line') { g.fillRect(cx, y - 1.5, 14, 3); cx += 18; }
      else if (shape === 'dash') { g.fillRect(cx, y - 1.5, 5, 3); g.fillRect(cx + 9, y - 1.5, 5, 3); cx += 18; }
      else if (shape === 'ring') { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(cx + 6, y, 4.5, 0, 7); g.stroke(); cx += 16; }
      else { g.beginPath(); g.arc(cx + 6, y, 4, 0, 7); g.fill(); cx += 16; }
      g.fillStyle = pal.muted; g.fillText(label, cx, y + 0.5);
      cx += g.measureText(label).width + 14;
    }
    g.restore();
  }
  function gridBackdrop(g, x, y, w, h, pal) {
    g.save(); g.fillStyle = rgba(pal.panel2, 0.55); g.fillRect(x, y, w, h);
    g.strokeStyle = pal.line; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      g.beginPath(); g.moveTo(x + w * i / 4, y); g.lineTo(x + w * i / 4, y + h); g.stroke();
      g.beginPath(); g.moveTo(x, y + h * i / 4); g.lineTo(x + w, y + h * i / 4); g.stroke();
    }
    g.restore();
  }

  /* ---------- task plumbing ---------- */
  let toastTimer = null;
  function toast(msg) {
    const t = document.getElementById('ml-toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function allTasks() { return ORDER.flatMap(id => (tabs[id] ? tabs[id].tasks : [])); }
  function checkTasks(tab) {
    if (!booted || !tab || !tab.tasks || !tab.snap) return;
    let st;
    try { st = tab.snap(); } catch (_) { return; }
    let changed = false;
    for (const t of tab.tasks) {
      if (taskDone[t.id]) continue;
      let ok = false;
      try { ok = !!t.test(st); } catch (_) { ok = false; }
      if (ok) {
        taskDone[t.id] = true; changed = true;
        toast('✓ Task complete: ' + t.label);
        try { if (typeof awardXP === 'function') awardXP(10, 'ML Lab — ' + t.label, 'ml-' + t.id); } catch (_) {}
      }
    }
    if (changed) { saveTasks(); renderTaskList(tab); updateProgress(); }
  }
  function renderTaskList(tab) {
    const ul = tab.ui && tab.ui.tasks;
    if (!ul) return;
    $$('li[data-task]', ul).forEach(li => {
      const on = !!taskDone[li.getAttribute('data-task')];
      li.classList.toggle('done', on);
      const c = $('.ml-check', li); if (c) c.textContent = on ? '✓' : '';
    });
  }
  function updateProgress() {
    const all = allTasks();
    const done = all.filter(t => taskDone[t.id]).length;
    const fill = $('#ml-progress-fill'), label = $('#ml-progress-label');
    if (fill) fill.style.width = (all.length ? done / all.length * 100 : 0) + '%';
    if (label) label.textContent = done + ' / ' + all.length + ' tasks complete';
    for (const id of ORDER) {
      const b = document.querySelector('#ml-tab-' + id);
      if (!b) continue;
      const ts = tabs[id].tasks || [];
      b.setAttribute('data-done', ts.length > 0 && ts.every(t => taskDone[t.id]) ? 'true' : 'false');
    }
  }
  function taskListHTML(tabId) {
    return '<ul class="ml-tasks" id="ml-' + tabId + '-tasks" aria-label="Practical tasks">' +
      tabs[tabId].tasks.map(t => {
        const done = !!taskDone[t.id];
        return '<li class="ml-task' + (done ? ' done' : '') + '" data-task="' + t.id + '"><span class="ml-check" aria-hidden="true">' + (done ? '✓' : '') + '</span><span>' + t.label + '</span></li>';
      }).join('') +
      '</ul>';
  }
  /* ---------- plain-English layout helpers ---------- */
  function levelBadge(id) {
    const lvl = TAB_META[id] ? TAB_META[id][1] : 'beginner';
    return `<span class="ml-level" data-level="${lvl}">${LEVEL_LABEL[lvl] || lvl}</span>`;
  }
  function simpleBox(rows) {
    return '<div class="ml-simple">' + rows.map(([label, text]) =>
      `<div class="ml-simple-row"><b>${label}</b><p>${text}</p></div>`).join('') + '</div>';
  }
  function topicNavHTML(id) {
    const i = ORDER.indexOf(id);
    const prev = i > 0 ? ORDER[i - 1] : null;
    const next = i >= 0 && i < ORDER.length - 1 ? ORDER[i + 1] : null;
    const btn = (tid, dir) => {
      const label = tid === 'start' ? 'Start Here' : (TAB_ICONS[tid] + ' ' + TAB_META[tid][0]);
      return `<button type="button" class="ml-btn ml-topic-btn" data-goto="${tid}">${dir === 'prev' ? '← Previous: ' + label : 'Next: ' + label + ' →'}</button>`;
    };
    return `<nav class="ml-topic-nav" aria-label="Topic navigation">${prev ? btn(prev, 'prev') : '<span class="ml-topic-spacer" aria-hidden="true"></span>'}${next ? btn(next, 'next') : ''}</nav>`;
  }
  function pathCard(id, desc, taskCount) {
    return `<button type="button" class="ml-path-card" data-goto="${id}">
      <span class="ml-path-top"><span class="ml-path-ico" aria-hidden="true">${TAB_ICONS[id]}</span><span class="ml-level" data-level="${TAB_META[id][1]}">${LEVEL_LABEL[TAB_META[id][1]]}</span></span>
      <b>${ORDER.indexOf(id) + 1} · ${TAB_META[id][0]}</b>
      <span class="ml-path-desc">${desc}</span>
      <span class="ml-path-meta">${taskCount} practical task${taskCount === 1 ? '' : 's'} →</span>
    </button>`;
  }

  /* ---------- simulated real-world use cases (one per topic) ---------- */
  const RW_EXAMPLES = {
    start: {
      icon: '🥐', title: 'A neighbourhood bakery plans tomorrow’s bake',
      scenario: 'Every evening the baker checks tomorrow’s forecast temperature and decides how many cupcakes to bake. Bake too few and the shelf is empty by noon; bake too many and unsold cakes go stale. The baker has a year of past days and wants a rule of thumb from them.',
      chips: ['22 °C → 40 sold', '26 °C → 55 sold', '30 °C → 70 sold', '34 °C → 85 sold', 'forecast tomorrow: 28 °C'],
      steps: [
        ['Collect past days', 'Each past day becomes one dot: temperature on the bottom axis, cupcakes sold on the side. The four summer days above already show the pattern — warmer days sell more.'],
        ['Let the model find the trend', 'The learner starts with a rough line and nudges it until its misses are small. On this pattern it settles near sold = 3.75 × °C − 42.5.'],
        ['Ask for tomorrow', 'Tomorrow’s forecast is 28 °C, so the line predicts 3.75 × 28 − 42.5 ≈ 62.5 — the baker prepares about 62 cupcakes.'],
        ['Check against what really sold', 'Actual sales were 58, so the prediction missed by about 4–5 cupcakes. That gap is a residual, and next week’s sales feed back into the line.']
      ],
      result: 'The baker bakes about 62 cupcakes instead of guessing 40 or 90 — and only a handful go unsold. That is a fitted line doing real work: turning a temperature forecast into a sensible stock decision.'
    },
    fit: {
      icon: '🏠', title: 'An estate agent prices a flat from its size',
      scenario: 'A seller asks what a 1,000 sq ft flat is worth. Rather than guess, the agent looks up six recent sales in the same area: floor area against final price. The job is to fit a line through those sales and read off a price for a flat the agent has never sold.',
      chips: ['520 sq ft → ₹24 L', '700 sq ft → ₹37 L', '860 sq ft → ₹42 L', '1,040 sq ft → ₹56 L', '1,220 sq ft → ₹58 L', '1,380 sq ft → ₹70 L'],
      steps: [
        ['Gather past sales', 'Plot each sale as a dot: floor area across, price up. The cloud climbs from bottom-left to top-right — bigger flats sell for more.'],
        ['Fit the line', 'Gradient descent adjusts slope and starting height to shrink the vertical misses. Here the line lands near price ≈ 0.052 lakh × size − ₹3 lakh.'],
        ['Predict an unseen flat', 'For 1,000 sq ft the line gives 0.052 × 1,000 − 3 ≈ ₹49 lakh. The model never saw that flat, yet the estimate is grounded in six real sales.'],
        ['Add one strange sale', 'A tiny 400 sq ft flat sold for ₹95 lakh. Because misses are squared, that one outlier drags the line upward and inflates the 1,000 sq ft estimate — switch the lab above to “Noisy + outliers” to see it happen.']
      ],
      result: 'The agent lists the flat at about ₹49 lakh backed by comparable sales, not a gut feeling. When an unusual sale shows up, the agent checks whether it belongs in the data before trusting the line.'
    },
    classify: {
      icon: '⚖️', title: 'A loan officer approves or declines a micro-loan',
      scenario: 'A small lender receives hundreds of applications a day. Each has two numbers: monthly income and the EMI already being paid (both in ₹ lakh). Past applications are already marked approved or declined. The officer needs a fast first opinion with a reason a customer can understand.',
      chips: ['income 3.0 L, EMI 1.0 L → approved', 'income 1.5 L, EMI 1.0 L → declined', 'new applicant A: 2.8 L, 1.0 L', 'new applicant B: 2.2 L, 1.6 L'],
      steps: [
        ['Show labelled decisions', 'Each past application is a dot on a two-number chart — income across, EMI up — coloured by what the officer decided. The two groups overlap slightly, so no rule is perfect.'],
        ['Learn a dividing line', 'Logistic regression combines the two numbers: z = 1.6 × income − 2.0 × EMI − 1.8, then turns z into a probability with the sigmoid curve. More income pushes z up; heavier EMI pushes it down.'],
        ['Score the two new applicants', 'Applicant A (2.8, 1.0): z = +0.68 → p ≈ 0.66, so approve. Applicant B (2.2, 1.6): z = −1.48 → p ≈ 0.19, so decline — the existing EMI eats too much income.'],
        ['Compare other methods', 'k-Nearest Neighbours asks what the 5 most similar past applicants got; a decision tree asks a few sharp questions such as “income under ₹2 lakh?”. The lab above runs all three so you can see where each draws the line.']
      ],
      result: 'The officer gets an explainable decision in milliseconds and can tell applicant B exactly why: income minus existing EMI is too tight. For tangled cases like circles or moons, the lab shows why a straight line stops being enough.'
    },
    cluster: {
      icon: '🎯', title: 'A supermarket sorts loyalty-card shoppers',
      scenario: 'A supermarket has till data for 5,000 loyalty-card holders but no labels saying what “type” of shopper anyone is. Marketing wants to send fewer, more relevant offers. Six cardholders — A to F — stand in for the whole base, described by monthly shopping trips and average basket value.',
      chips: ['A: 2 trips, ₹60', 'B: 3 trips, ₹70', 'C: 8 trips, ₹280', 'D: 9 trips, ₹320', 'E: 2 trips, ₹480', 'F: 3 trips, ₹520'],
      steps: [
        ['Plot the habits', 'Each shopper is a dot: trips across, average basket value up. No labels exist, yet the dots are not scattered evenly — some sit low and steady, some visit often, some spend big on rare trips.'],
        ['Let k-means find groups', 'Pick k starting centres, assign every shopper to its nearest centre, move each centre to the average of its members, and repeat. With k = 3 the groups become tight; the elbow chart shows the bend at 3 before extra groups stop helping much.'],
        ['Read the three groups', 'A and B are occasional budget shoppers (centred near 2.5 trips, ₹65). C and D are frequent family shoppers (8.5 trips, ₹300). E and F are occasional premium shoppers (2.5 trips, ₹500).'],
        ['Use the groups', 'Send A/B a small-basket coupon, C/D weekly family offers, and E/F an invitation to a gourmet tasting. Three targeted campaigns replace one blanket email — with no labels needed.']
      ],
      result: 'Marketing reaches each habit with a message that fits it, because k-means found the three groups hiding in the tills. Re-run with a new random seed in the lab above and the same clusters settle in the same places.'
    },
    spam: {
      icon: '✉️', title: 'An email provider blocks a bank-phishing wave',
      scenario: 'A phishing gang floods an email provider with fake bank alerts. Hand-written rules cannot keep up because the wording changes daily. The provider already has thousands of emails labelled spam or normal and trains a small word-weight model to decide which folder each new message belongs in.',
      chips: ['“Team meeting moved to 10 am” → normal', '“Claim your prize now — urgent cash winner!” → spam', '“Invoice attached” (new sender) → borderline'],
      steps: [
        ['Learn from labelled mailboxes', 'The filter counts which words show up in spam versus normal mail. “Winner”, “prize”, “claim” and “urgent” lean spam; “meeting”, “slides” and “deadline” lean normal. Each word gets a weight.'],
        ['Turn a new message into votes', 'Naive Bayes adds up the weights of all words in the message to a running logit, then converts it into a probability. “Claim your prize now — urgent cash winner!” piles up positive votes → p(spam) ≈ 0.99.'],
        ['Handle a brand-new word', 'Tomorrow the gang writes “crypto”. The filter has never seen it, so smoothing stops it from breaking the calculation and the known words still carry the verdict. Add “crypto” to the spam corpus in the lab above and retrain to teach it.'],
        ['Tune the cut-off', 'A borderline “Invoice attached” from a new sender might be quarantined for review instead of silently deleted. Moving the threshold trades missed spam against wrongly blocked receipts.']
      ],
      result: 'The phishing mail is filed as spam before the inbox is opened, while team mail stays put. Retraining when new words appear is what keeps the filter ahead of the next wave.'
    },
    overfit: {
      icon: '🚚', title: 'A courier estimates delivery times from past trips',
      scenario: 'A courier wants to tell customers how long a delivery will take. It has 14 past trips — distance from the depot against minutes taken — and must predict new trips it has never run. A model that only looks good on those 14 trips will let customers down.',
      chips: ['14 training trips (distance → time)', 'degree 1 line: too rigid, misses bends', 'degree 9, λ = 0: train 0.0083, test 0.0207', 'degree 9 + λ = 0.01: test 0.0177'],
      steps: [
        ['Try a simple line', 'A degree-1 line on the 14 trips cannot follow the curve’s bends: training error is about 0.039 and it misses the dips and peaks real routes have — a model too rigid is underfitting.'],
        ['Let it memorise instead', 'A degree-9 polynomial with no penalty (λ = 0) bends through nearly every training dot: training error drops to about 0.0083. But on trips held back for testing, error jumps to about 0.0207 — it learned the noise.'],
        ['Add a penalty', 'Ridge regularisation with λ = 0.01 shrinks the wild coefficients and smooths the curve: held-out error falls to about 0.0177 while training error stays near 0.009. Push λ too far (0.2 or 1) and both errors climb again — over-smoothing underfits.'],
        ['Test on trips it has never seen', 'Keep the test trips locked away until the end and judge the model only there. Then pick the degree and λ at the bottom of the U, not the lowest training error.']
      ],
      result: 'The courier quotes a dependable window for a new route instead of a wiggly curve that promises near-perfect times only on routes it saw during training. The held-out test is what stops a model from fooling itself.'
    },
    neural: {
      icon: '🧠', title: 'A sorting office reads handwritten postcodes',
      scenario: 'A postal sorting office receives thousands of envelopes an hour, each with a handwritten postcode. A tiny network cannot read whole digits, so the lab builds the same idea in miniature: two input features, a few hidden neurons and one yes/no output. Randomly shaped digits that no single straight line can separate still need sorting.',
      chips: ['input: 2 features (x, y)', 'hidden layer: 4 neurons (up to 8)', 'output: 1 probability', 'trains in 200–400 epochs'],
      steps: [
        ['Turn the decision into numbers', 'A scanned digit patch becomes pixel values. In the lab above each point is just (x, y) plus a hidden true class — the simplest version of the same input-to-number setup.'],
        ['Hidden neurons bend the boundary', 'Each hidden neuron multiplies the inputs by weights, adds a bias and applies tanh or ReLU. Combined, a handful of them can wrap around XOR corners, circles and moons — patterns a single straight line can never split.'],
        ['Learn by guessing and correcting', 'Forward pass makes a guess → cross-entropy loss measures how wrong it was → backpropagation works out each weight’s share of the blame → Adam nudges every weight. Accuracy rises from about 50% (coin flip) to 95%+ after a couple of hundred epochs.'],
        ['Scale it to real postcodes', 'A production sorter feeds 28×28 pixel images (784 inputs) into many layers of these same neurons, trained on millions of labelled digits. The lab’s network diagram and loss curve are the same loop in miniature.']
      ],
      result: 'A handwritten digit that used to go to a human reviewer gets sorted automatically, and the network diagram shows exactly how: hidden neurons bend the boundary, then each training cycle nudges the weights toward fewer mistakes.'
    },
    anomaly: {
      icon: '🚨', title: 'A bank fraud desk watches live card payments',
      scenario: 'A bank sees 160 card payments in a demo batch, 26 of which are really fraud. Checking every payment by hand would annoy thousands of honest customers. Instead a detector scores each transaction for oddness — unusual hour, unusual amount, round-number clues — and only sends the most suspicious to investigators.',
      chips: ['160 payments · 26 real frauds', 'threshold τ = 1.70', '32 flagged → 26 true, 6 false', 'recall 1.00 · precision 0.81'],
      steps: [
        ['Learn what normal looks like', 'Most payments happen in daytime at ordinary amounts. Each new payment gets an anomaly score; the further it sits from normal spending, the higher the score.'],
        ['Pick a threshold', 'At τ = 1.70 the bank flags 32 of the 160 payments. That catches all 26 real frauds (recall 1.00), while 6 flagged payments turn out to be innocent customers (precision = 26/32 = 0.8125).'],
        ['See the trade-off', 'Lower τ and alerts swell with false alarms; raise τ and the queue shrinks but some fraud slips through unseen. The precision and recall meters in the lab move in opposite directions as you drag the slider.'],
        ['Work the queue', 'The 32 flagged payments are streamed to analysts to confirm or clear, while the other 128 pass through quietly. Real teams tune τ to fit their investigator capacity and how much friction customers will accept.']
      ],
      result: 'All 26 frauds in the demo batch are stopped, and only 6 honest customers are asked to confirm a payment — instead of holding up all 160. Choosing τ is the whole job: the same detector can be cautious or aggressive, and the lab lets you find the balance.'
    },
    choose: {
      icon: '🧭', title: 'A clinic picks a model to triage X-ray requests',
      scenario: 'A clinic wants to sort incoming chest X-rays into “looks urgent” and “routine” before a radiologist reads them. Nobody on the team knows which algorithm to use. They answer seven plain questions in the chooser instead of following fashion.',
      chips: ['clinic X-ray triage → CNN', 'house-price site → Linear Regression', '5,000 unlabelled shoppers → k-Means', '7 questions · 21 algorithms'],
      steps: [
        ['Answer the seven questions', 'Do you have labelled answers? (yes — thousands of past X-rays marked urgent or routine.) What kind of data? (images.) How much data? (plenty.) Must a human understand it? (partly.) How fast must predictions be? (seconds.) Is the pattern simple or complex? (complex visual patterns.)'],
        ['Let the chooser rank the field', 'The lab scores all 21 algorithms in its atlas against those answers and draws a match bar for each. For complex image patterns a convolutional neural network (CNN) comes out on top.'],
        ['Read the starting plan', 'The winner card gives the first week’s plan: split train/validation/test, start simple, measure both accuracy and missed urgent cases, and only scale up if it genuinely helps.'],
        ['Compare two other jobs', 'A housing website with a numeric price target ranks Linear Regression first; a marketing team with 5,000 unlabelled customers and no target ranks k-Means first. Same seven questions, different answers — different winner.']
      ],
      result: 'The clinic leaves with a ranked shortlist and a concrete plan instead of a buzzword. Changing one answer — say, having no labelled X-rays — reshuffles the ranking, which is exactly why the questions come before the algorithm.'
    }
  };
  function rwCard(id) {
    const rw = RW_EXAMPLES[id];
    if (!rw) return '';
    return `<div class="ml-card ml-rw" data-rw="${id}">
      <div class="ml-rw-head">
        <span class="ml-rw-ico" aria-hidden="true">${rw.icon}</span>
        <div class="ml-rw-title">
          <span class="ml-rw-kicker">Real-world example (simulated)</span>
          <h4>${esc(rw.title)}</h4>
        </div>
      </div>
      <p class="ml-rw-scenario">${esc(rw.scenario)}</p>
      <div class="ml-rw-chips" aria-label="Simulated data">${rw.chips.map(c => `<span class="ml-rw-chip">${esc(c)}</span>`).join('')}</div>
      <ol class="ml-rw-steps">
        ${rw.steps.map((s, i) => `<li class="ml-rw-step"><span class="ml-rw-n" aria-hidden="true">${i + 1}</span><div><b>${esc(s[0])}</b><p>${esc(s[1])}</p></div></li>`).join('')}
      </ol>
      <div class="ml-rw-result"><b>What happens in the end</b><p>${esc(rw.result)}</p></div>
      <div class="ml-rw-actions">
        <button type="button" class="ml-btn ml-primary ml-rw-run" data-rw-run>▶ Simulate this example</button>
        <span class="ml-rw-hint">Watch the four steps light up in order. All the data above is a made-up example, not a live feed.</span>
      </div>
    </div>`;
  }

  function setStats(tabId, values) {
    const root = document.getElementById('mlpanel-' + tabId);
    if (!root) return;
    for (const k of Object.keys(values)) {
      const el = root.querySelector('[data-stat="' + k + '"]');
      if (!el) continue;
      let v = values[k], cls = '';
      if (v && typeof v === 'object') { cls = v.c || ''; v = v.v; }
      el.textContent = v;
      const box = el.closest('.ml-stat');
      if (box) box.className = 'ml-stat' + (cls ? ' ml-' + cls : '');
    }
  }
  function bootError(err) {
    const box = $('#ml-boot-error');
    if (box) {
      box.style.display = '';
      box.innerHTML = '<b>Could not start the Rust/WASM engine.</b><p>' +
        esc((err && err.message) || String(err)) +
        '</p><p>The simulations need <code>assets/rust-snake.wasm</code> loaded over http(s). Open the site from a web server or check the console for the network error.</p>';
    }
    const st = $('#ml-boot-status'); if (st) st.textContent = 'Engine failed to load';
  }
  function withWasm(fn) { if (!wasm) return; try { return fn(wasm); } catch (err) { console.warn('[ML Lab]', err); } }

  /* ======================================================================
     START HERE — plain-English guide, roadmap, glossary
     ====================================================================== */
  function makeStart() {
    const tab = { id: 'start', tasks: [], ui: { tasks: null } };
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>Start Here — how machines learn, in plain English</h3>
          <p>New to machine learning? You do not need maths to begin. This page explains the big idea in everyday words and gives you a suggested route from the simplest topic to the advanced ones. Every simulation runs for real in your browser — nothing is pre-recorded.</p></div>
        ${simpleBox([
          ['In simple words', 'Machine learning means teaching a computer with <b>examples</b> instead of writing every rule by hand. Show it hundreds of house sales and it learns what makes prices go up. Show it spam and normal emails and it learns to spot spam. The computer finds the pattern — you check whether the pattern is any good.'],
          ['How this lab works', 'Each of the 8 topics below has an interactive picture (drawn live by a real Rust program compiled to WebAssembly), friendly explanations, and a short list of practical tasks. When you do the right thing with the sliders or buttons, the task ticks itself and the progress bar at the top fills up.'],
          ['Try this first', 'Read the four-step loop, look at the roadmap, then press <b>Start with Fit a Line</b>. You cannot break anything: every simulation can be reset, nothing is graded, and your progress is saved only in this browser.'],
        ])}
        <div class="ml-start-grid">
          <div class="ml-card">
            <h4>The learning loop — how to use every topic</h4>
            <ol class="ml-steps">
              <li><span class="ml-step-n" aria-hidden="true">1</span><div><b>Look</b><p>Start with the picture and the “In simple words” box. Make a guess about what will happen.</p></div></li>
              <li><span class="ml-step-n" aria-hidden="true">2</span><div><b>Play</b><p>Move a slider, change a setting, click the picture. Watch the numbers and colours respond.</p></div></li>
              <li><span class="ml-step-n" aria-hidden="true">3</span><div><b>Explain</b><p>Read the short explanation card to put a name to what you just saw.</p></div></li>
              <li><span class="ml-step-n" aria-hidden="true">4</span><div><b>Check</b><p>Complete the tasks at the bottom of the topic. Each one asks you to make a specific thing happen.</p></div></li>
            </ol>
          </div>
          <div class="ml-card">
            <h4>How to read the level badges</h4>
            <ul class="ml-explain ml-level-key">
              <li><b>Level 1 · Beginner</b>No prior knowledge needed. Everyday examples and a single idea per page.</li>
              <li><b>Level 2 · Intermediate</b>Builds on Level 1. A little comfort with percentages, charts and averages helps.</li>
              <li><b>Level 3 · Advanced</b>Bigger ideas such as neural networks and fraud detection. Plain-English explanations stay, with the real technical words included.</li>
              <li><b>Capstone · All levels</b>Put everything together: choose the right tool for a real problem.</li>
            </ul>
          </div>
        </div>
        <div class="ml-roadmap" aria-label="Suggested learning path from basics to advanced">
          <div class="ml-stage">
            <div class="ml-stage-head"><span class="ml-stage-tag">Stage 1</span><h4>The basics</h4><span class="ml-stage-sub">Start here — no maths required</span></div>
            <div class="ml-path-grid">
              ${pathCard('fit', 'Predict a number, like a house price from its size. Drag the line and watch a learning algorithm find the best fit.', 4)}
              ${pathCard('classify', 'Sort things into two groups, like spam or not spam. Compare three ways a computer can draw the dividing line.', 4)}
            </div>
          </div>
          <div class="ml-stage">
            <div class="ml-stage-head"><span class="ml-stage-tag">Stage 2</span><h4>Getting comfortable</h4><span class="ml-stage-sub">Build on the basics with real-world jobs</span></div>
            <div class="ml-path-grid">
              ${pathCard('cluster', 'Find hidden groups when nobody has labelled the data — like grouping shoppers by habits.', 3)}
              ${pathCard('spam', 'Look inside a real spam detector. Teach it a brand-new spam word and watch the verdict change.', 4)}
              ${pathCard('overfit', 'See a model memorise noise, then fix it with a simple penalty. The most useful idea in machine learning.', 4)}
            </div>
          </div>
          <div class="ml-stage">
            <div class="ml-stage-head"><span class="ml-stage-tag">Stage 3</span><h4>Advanced topics</h4><span class="ml-stage-sub">The ideas behind modern AI, explained without the hype</span></div>
            <div class="ml-path-grid">
              ${pathCard('neural', 'Train a tiny neural network that learns shapes no straight line can — the building block behind modern AI.', 3)}
              ${pathCard('anomaly', 'Catch suspicious transactions while protecting innocent customers from false alarms.', 3)}
            </div>
          </div>
          <div class="ml-stage">
            <div class="ml-stage-head"><span class="ml-stage-tag">Stage 4</span><h4>Capstone</h4><span class="ml-stage-sub">Put it all together</span></div>
            <div class="ml-path-grid">
              ${pathCard('choose', 'Answer 7 plain questions and get a ranked shortlist of 21 algorithms, plus a starting plan for the winner.', 5)}
            </div>
          </div>
        </div>
        ${rwCard('start')}
        <div class="ml-start-grid">
          <div class="ml-card">
            <h4>Mini glossary — 8 words you will keep seeing</h4>
            <dl class="ml-glossary">
              <div class="ml-term"><dt>Model</dt><dd>The recipe the computer learns from examples. A fitted line is a very simple model; a neural network is a big one.</dd></div>
              <div class="ml-term"><dt>Feature</dt><dd>One piece of information about an example, such as a house’s size or a transaction’s amount.</dd></div>
              <div class="ml-term"><dt>Label</dt><dd>The answer we already know for a training example, such as “spam” or “not spam”, or a house’s sale price.</dd></div>
              <div class="ml-term"><dt>Training</dt><dd>Showing examples to the model and letting it adjust itself to make fewer mistakes.</dd></div>
              <div class="ml-term"><dt>Prediction</dt><dd>What the model says for a new example it has never seen before.</dd></div>
              <div class="ml-term"><dt>Error / loss</dt><dd>A number that measures how wrong the model is. Smaller is better; learning means pushing it down.</dd></div>
              <div class="ml-term"><dt>Overfitting</dt><dd>Memorising the practice questions instead of learning the subject, so the model fails on new data.</dd></div>
              <div class="ml-term"><dt>Algorithm</dt><dd>A step-by-step method for learning from data. Different algorithms suit different problems.</dd></div>
            </dl>
          </div>
          <div class="ml-card">
            <h4>Good to know before you start</h4>
            <ul class="ml-explain">
              <li><b>Suggested order</b>Follow the roadmap from Stage 1 to Stage 4 — each topic assumes only the ones before it. You can jump freely: the tab bar at the top lists every topic in order.</li>
              <li><b>Tasks &amp; progress</b>There are 30 practical tasks across the 8 topics. They tick automatically when you make the described thing happen. Progress is stored in this browser only, so no account or network is needed.</li>
              <li><b>Nothing is hidden</b>Every prediction, split, gradient and score on these pages is calculated live by the bundled Rust engine (WebAssembly) — the same maths a real library would run, just small enough to see.</li>
              <li><b>Keyboard &amp; motion</b>When focused on the topic bar, the left and right arrow keys switch topics. Animations respect your reduced-motion setting and every topic still works without them.</li>
            </ul>
            <div class="ml-row" style="margin-top:12px">
              <button type="button" class="ml-btn ml-primary" data-goto="fit">Start with Fit a Line →</button>
              <button type="button" class="ml-btn" data-goto="choose">I know the basics — jump to the chooser →</button>
            </div>
          </div>
        </div>
        ${topicNavHTML('start')}`;
    };
    tab.activate = function () {};
    return tab;
  }

  /* ======================================================================
     TAB 2 — FIT A LINE
     ====================================================================== */
  function makeFit() {
    const S = { ds: 'noisy', pts: [], res: null, lr: 0.1, running: false, manual: false, outlierRun: false };
    let c = null;
    const tab = { id: 'fit', tasks: [] };

    function gen(name) {
      const r = lcg(11), pts = [];
      if (name === 'linear') {
        for (let i = 0; i < 30; i++) { const x = i / 29; pts.push([x, 0.8 * x + 0.1]); }
      } else if (name === 'noisy') {
        for (let i = 0; i < 34; i++) { const x = i / 33; pts.push([x, clamp(0.8 * x + 0.1 + (r() - 0.5) * 0.22, 0.03, 0.97)]); }
      } else if (name === 'outlier') {
        for (let i = 0; i < 30; i++) { const x = i / 29; pts.push([x, clamp(0.8 * x + 0.1 + (r() - 0.5) * 0.14, 0.05, 0.95)]); }
        for (let i = 0; i < 6; i++) pts.push([0.88 + 0.02 * i, 0.04 + 0.008 * i]);
        for (let i = 0; i < 3; i++) pts.push([0.02 + 0.01 * i, 0.94 - 0.01 * i]);
      } else {
        for (let i = 0; i < 26; i++) pts.push([0.06 + 0.88 * r(), 0.06 + 0.88 * r()]);
      }
      return pts;
    }
    const T = col => `#ml-${col}`;
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('fit')} Fit a Line — predicting a number from another number</h3>
          <p>A straight line is the simplest way to predict a number from another number — say, estimating a house price from its size. Drag the points, move the sliders and watch a learning algorithm nudge the line toward the best fit. Everything is computed live by Rust compiled to WebAssembly.</p></div>
        ${simpleBox([
          ['In simple words', 'Imagine plotting 30 students’ hours studied against their marks. A straight line through the cloud captures the trend: more hours, higher marks. “Fitting” the line means finding the slope and starting point that miss the points by as little as possible overall. The vertical red bars are those misses, and the learner’s job is to shrink them.'],
          ['How to read the picture', 'Purple dots are the data. The <b>solid orange line</b> is what the learner has found so far; the <b>dashed teal line</b> is the mathematically perfect answer computed directly in Rust. When orange sits on teal, learning has converged. The red vertical bars show how far off each point is.'],
          ['Try this first', 'Press <b>Run gradient descent</b> and watch the orange line slide onto the dashed one. Then pick learning rate <b>10.0</b> and run again to see what happens when the learner takes steps that are far too big.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap"><canvas id="ml-fit-canvas" role="img" aria-label="Scatter plot with data points, the fitted regression line and residuals"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Click anywhere on the plot to add your own point and refit. The vertical bars are the errors (residuals) — the line tries to make them small.</p>
            </div>
            <div class="ml-card">
              <h4>Play with the controls</h4>
              <div class="ml-row" style="margin-bottom:10px">
                <label class="ml-field" style="flex:1 1 160px"><span>Dataset</span>
                  <select id="ml-fit-dataset">
                    <option value="linear">Exact line</option>
                    <option value="noisy" selected>Noisy line</option>
                    <option value="outlier">Noisy + outliers</option>
                    <option value="scatter">Random scatter</option>
                  </select></label>
                <label class="ml-field" style="flex:1 1 130px"><span>Step size (learning rate) <b id="ml-fit-lrv">0.10</b></span>
                  <select id="ml-fit-lr">
                    <option value="0.01">0.01 — tiny</option>
                    <option value="0.05">0.05 — safe</option>
                    <option value="0.1" selected>0.10 — steady</option>
                    <option value="0.5">0.50 — fast</option>
                    <option value="1">1.00 — aggressive</option>
                    <option value="10">10.0 — explode!</option>
                  </select></label>
              </div>
              <div class="ml-grid2" style="margin-bottom:10px">
                <label class="ml-field"><span>Slope w by hand <b id="ml-fit-wv">0.00</b></span><input type="range" id="ml-fit-w" min="-1" max="2" step="0.01" value="0" aria-label="Manual slope w"></label>
                <label class="ml-field"><span>Starting height b by hand <b id="ml-fit-bv">0.00</b></span><input type="range" id="ml-fit-b" min="-1" max="1" step="0.01" value="0" aria-label="Manual intercept b"></label>
              </div>
              <div class="ml-row">
                <button class="ml-btn ml-primary" id="ml-fit-run">▶ Run gradient descent</button>
                <button class="ml-btn" id="ml-fit-step10">Step 10</button>
                <button class="ml-btn" id="ml-fit-step100">Step 100</button>
                <button class="ml-btn" id="ml-fit-reset">⟲ Reset learner</button>
              </div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>What the model is doing</h4>
              <div class="ml-stats" id="ml-fit-stats">
                <div class="ml-stat"><small>slope (w)</small><b data-stat="w">0</b></div>
                <div class="ml-stat"><small>start height (b)</small><b data-stat="b">0</b></div>
                <div class="ml-stat"><small>error (MSE)</small><b data-stat="mse">0</b></div>
                <div class="ml-stat"><small>fit quality (R²)</small><b data-stat="r2">0</b></div>
                <div class="ml-stat"><small>training steps</small><b data-stat="steps">0</b></div>
                <div class="ml-stat"><small>best possible error</small><b data-stat="optmse">0</b></div>
              </div>
              <div class="ml-note" id="ml-fit-status" style="margin-top:10px">Loading…</div>
            </div>
            ${rwCard('fit')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it matters</b>Predicting a number from another number — house price from floor area, temperature from altitude, sales from ad spend — is one of the most common jobs in machine learning. A fitted line is also the final step inside much bigger models.</li>
                <li><b>The maths, in plain words</b>The model is ŷ = w·x + b: w is the slope, b the starting height, ŷ the prediction. The error (loss) is the average squared gap between prediction and truth. Gradient descent lowers the loss by nudging w and b a small step in the direction that reduces it; the step size is the learning rate η.</li>
                <li><b>Why it goes wrong</b>Outliers drag the line because squaring a big miss makes it count enormously. If the real pattern curves, a straight line underfits. If η is too large, each step overshoots and the weights explode — the error grows instead of shrinking.</li>
                <li><b>Where it is used</b>Sales forecasts, exam-score prediction, sensor calibration, trend lines on dashboards, and as the output layer of larger neural networks.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-fit-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('fit')}`;
      $('#ml-fit-tasks-host', panel).innerHTML = taskListHTML('fit');
      tab.ui = {
        tasks: $('#ml-fit-tasks', panel), stats: $('#ml-fit-stats', panel),
        ds: $('#ml-fit-dataset', panel), lr: $('#ml-fit-lr', panel), w: $('#ml-fit-w', panel), b: $('#ml-fit-b', panel),
        run: $('#ml-fit-run', panel), status: $('#ml-fit-status', panel),
      };
      c = $('#ml-fit-canvas', panel);
    };
    tab.init = function () { loadDataset(); bind(); };
    function flat() { return S.pts.flat(); }
    function loadDataset() {
      S.pts = gen(S.ds); S.manual = false; S.outlierRun = false; stop();
      withWasm(e => { putF(e, flat()); e.ml_lin_init(S.pts.length); S.res = out(e); });
      syncUI(); draw(); checkTasks(tab);
    }
    function stop() { S.running = false; if (tab.ui) tab.ui.run.textContent = '▶ Run gradient descent'; syncLoop(); }
    function syncUI() {
      if (!tab.ui || !S.res) return;
      const r = S.res, u = tab.ui;
      u.w.value = clamp(r.w, -1, 2); u.b.value = clamp(r.b, -1, 1);
      $('#ml-fit-wv').textContent = fmt(r.w, 2); $('#ml-fit-bv').textContent = fmt(r.b, 2);
      $('#ml-fit-lrv').textContent = fmt(S.lr, 2);
      setStats('fit', {
        w: fmt(r.w, 3), b: fmt(r.b, 3), mse: fmt(r.mse, 4), r2: fmt(r.r2, 3), steps: String(r.steps),
        optmse: fmt(r.optMse, 4),
        mseCls: null,
      });
      const mseEl = tab.ui.stats.querySelector('[data-stat="mse"]');
      const mseBox = mseEl && mseEl.closest('.ml-stat');
      if (mseBox) mseBox.className = 'ml-stat' + (r.diverged ? ' ml-bad' : r.mse < 0.05 ? ' ml-good' : r.mse < 0.03 ? ' ml-good' : '');
      const st = tab.ui.status;
      if (r.diverged) {
        st.className = 'ml-note warn';
        st.textContent = '💥 Diverged! The learning rate ' + S.lr + ' is too large — each step overshoots the minimum and the parameters explode. Reset and try a smaller rate.';
      } else if (r.steps === 0) {
        st.className = 'ml-note';
        st.textContent = 'Learner starts at w = 0, b = 0 (MSE ' + fmt(r.mse, 3) + '). Optimum from the normal equations: w* = ' + fmt(r.optW, 3) + ', b* = ' + fmt(r.optB, 3) + ', MSE* = ' + fmt(r.optMse, 4) + '.';
      } else if (r.mse < 0.05) {
        st.className = 'ml-note';
        st.textContent = '✓ MSE ' + fmt(r.mse, 4) + ' after ' + r.steps + ' steps. Close to the closed-form optimum (MSE* ' + fmt(r.optMse, 4) + ').';
      } else {
        st.className = 'ml-note';
        st.textContent = 'Training… weights are still moving toward the optimum (MSE* ' + fmt(r.optMse, 4) + ').';
      }
    }
    function step(k) {
      if (!wasm || !S.res) return;
      withWasm(e => { e.ml_lin_step(k, S.lr); S.res = out(e); });
      S.manual = false; syncUI(); draw(); checkTasks(tab);
      if (S.res.diverged || S.res.steps >= 6000) stop();
    }
    function draw() {
      if (!c || !S.res) return;
      const f = fitCanvas(c); if (!f) return;
      const { g, W, H } = f, p = palette(), r = S.res;
      const pad = 26, pw = W - pad * 2, ph = H - pad * 2;
      const X = x => pad + x * pw, Y = y => pad + (1 - y) * ph;
      gridBackdrop(g, pad, pad, pw, ph, p);
      g.save(); g.beginPath(); g.rect(pad, pad, pw, ph); g.clip();
      const line = (w, b, color, width, dash) => {
        g.beginPath(); g.moveTo(X(0), Y(b)); g.lineTo(X(1), Y(w + b));
        g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
      };
      // residuals
      if (!r.diverged) {
        for (const [x, y] of S.pts) {
          const yh = r.w * x + r.b;
          if (!isFinite(yh)) continue;
          g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(yh));
          g.strokeStyle = rgba(p.red, 0.55); g.lineWidth = 1.5; g.stroke();
        }
      }
      line(r.optW, r.optB, p.teal, 2, [7, 5]);
      if (!r.diverged) {
        const y0 = r.b, y1 = r.w + r.b;
        if (Math.abs(y0) < 30 && Math.abs(y1) < 30) line(r.w, r.b, p.orange, 3.2, []);
      }
      for (const [x, y] of S.pts) dot(g, X(x), Y(y), 4.2, rgba(p.violet, 0.9), rgba(p.panel, 0.9), 1.4);
      g.restore();
      g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(pad, pad, pw, ph);
      g.fillStyle = p.muted; g.font = '600 11px ui-monospace, Menlo, monospace';
      g.fillText('x →', pad + pw - 26, pad + ph + 16); g.fillText('y ↑', pad - 18, pad + 12);
      g.fillText('0', pad - 11, pad + ph + 14); g.fillText('1', pad + pw - 4, pad + ph + 14);
      legend(g, pad + 6, pad + 32, [['fitted line', p.orange, 'line'], ['optimum (closed form)', p.teal, 'dash'], ['data', p.violet, 'dot']], p);
      if (r.diverged) {
        g.fillStyle = rgba(p.red, 0.9); g.font = '700 15px ui-sans-serif, system-ui, sans-serif';
        g.fillText('DIVERGED — learning rate too high', pad + 14, pad + ph - 18);
      }
    }
    function addPoint(x, y) {
      if (S.pts.length >= 160) return;
      S.pts.push([clamp(x, 0, 1), clamp(y, 0, 1)]);
      withWasm(e => { putF(e, flat()); e.ml_lin_init(S.pts.length); S.res = out(e); });
      stop(); syncUI(); draw(); checkTasks(tab);
    }
    function bind() {
      const u = tab.ui;
      u.ds.addEventListener('change', () => { S.ds = u.ds.value; loadDataset(); });
      u.lr.addEventListener('change', () => { S.lr = +u.lr.value; syncUI(); });
      const manual = () => {
        S.manual = true; stop();
        withWasm(e => { e.ml_lin_manual(+u.w.value, +u.b.value); S.res = out(e); });
        $('#ml-fit-wv').textContent = fmt(+u.w.value, 2); $('#ml-fit-bv').textContent = fmt(+u.b.value, 2);
        syncUI(); draw(); checkTasks(tab);
      };
      u.w.addEventListener('input', manual); u.b.addEventListener('input', manual);
      u.run.addEventListener('click', () => {
        if (S.running) { stop(); return; }
        if (!wasm || !S.res || S.res.diverged) return;
        if (reducedMotion()) { step(60); return; }
        S.running = true; u.run.textContent = '⏸ Pause'; syncLoop();
      });
      $('#ml-fit-step10').addEventListener('click', () => { if (S.res && !S.res.diverged) step(10); });
      $('#ml-fit-step100').addEventListener('click', () => { if (S.res && !S.res.diverged) step(100); });
      $('#ml-fit-reset').addEventListener('click', () => { stop(); withWasm(e => { putF(e, flat()); e.ml_lin_init(S.pts.length); S.res = out(e); }); S.manual = false; syncUI(); draw(); checkTasks(tab); });
      c.addEventListener('click', ev => {
        const q = canvasPos(c, ev), cr = c.getBoundingClientRect();
        const x = (q.x * cr.width - 26) / Math.max(1, cr.width - 52);
        const y = 1 - (q.y * cr.height - 26) / Math.max(1, cr.height - 52);
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) addPoint(x, y);
      });
    }
    tab.activate = function () { draw(); };
    tab.looping = function () { return S.running; };
    tab.tick = function () { if (!S.running) return; if (S.res && (S.res.diverged || S.res.steps >= 6000)) { stop(); return; } step(8); };
    tab.stop = stop;
    tab.snap = function () {
      const r = S.res || {};
      return { w: r.w, b: r.b, mse: r.mse, r2: r.r2, steps: r.steps, diverged: !!r.diverged, manual: S.manual, outlierRun: S.outlierRun };
    };
    tab.tasks = [
      { id: 'fit-gd', label: '<b>Train the learner:</b> press “Run gradient descent” on the Noisy line until the error (MSE) drops below 0.05.', test: s => s.steps > 0 && !s.diverged && s.mse < 0.05 },
      { id: 'fit-diverge', label: '<b>Make it explode:</b> choose a learning rate that is too large (try 10.0) and run — watch training diverge.', test: s => s.diverged === true },
      { id: 'fit-manual', label: '<b>Beat the learner by hand:</b> drag the sliders to place a line with R² above 0.85 before training.', test: s => s.manual && !s.diverged && s.r2 > 0.85 },
      { id: 'fit-outlier', label: '<b>See outliers:</b> switch to “Noisy + outliers” and run at least 50 training steps. Watch the line get dragged toward the stray points.', test: s => s.outlierRun && s.steps >= 50 && !s.diverged },
    ];
    // track outlier dataset runs for the task
    const _step = step;
    step = function (k) {
      if (S.ds === 'outlier') S.outlierRun = true;
      _step(k);
      if (S.ds === 'outlier' && S.res && S.res.steps >= 50) S.outlierRun = true;
    };
    return tab;
  }

  /* ======================================================================
     TAB 2 — CLASSIFY
     ====================================================================== */
  function makeClassify() {
    const S = { ds: 'separable', algo: 'logistic', pts: [], lr: 4, l2: 0.0001, k: 5, depth: 3, minLeaf: 2, addClass: 1, version: 0, algosRun: new Set(), grid: null, res: null, ran: false };
    let c = null;
    const tab = { id: 'classify', tasks: [] };
    const C0 = p => p.teal, C1 = p => p.orange;

    function gen(name) {
      const r = lcg(99), pts = [];
      const clampPt = (x, y, l) => [clamp(x, 0.04, 0.96), clamp(y, 0.04, 0.96), l];
      if (name === 'separable') {
        for (let i = 0; i < 24; i++) {
          pts.push(clampPt(0.30 + (r() + r() - 1) * 0.1, 0.32 + (r() + r() - 1) * 0.1, 0));
          pts.push(clampPt(0.70 + (r() + r() - 1) * 0.1, 0.68 + (r() + r() - 1) * 0.1, 1));
        }
      } else if (name === 'strip') {
        for (let i = 0; i < 22; i++) {
          pts.push(clampPt(0.42 + r() * 0.16, 0.08 + r() * 0.84, 1));
          const side = i % 2 ? 0.08 + r() * 0.2 : 0.72 + r() * 0.2;
          pts.push(clampPt(side, 0.08 + r() * 0.84, 0));
        }
      } else if (name === 'moons') {
        for (let i = 0; i < 24; i++) {
          const t = Math.PI * i / 23;
          pts.push(clampPt(0.5 + 0.34 * Math.cos(t) + (r() - 0.5) * 0.05, 0.58 - 0.28 * Math.sin(t) + (r() - 0.5) * 0.05, 0));
          pts.push(clampPt(0.5 - 0.34 * Math.cos(t) + (r() - 0.5) * 0.05, 0.42 + 0.28 * Math.sin(t) + (r() - 0.5) * 0.05, 1));
        }
      } else {
        for (let i = 0; i < 20; i++) {
          const a = r() * Math.PI * 2, rad = 0.05 + r() * 0.09;
          pts.push(clampPt(0.5 + Math.cos(a) * rad, 0.5 + Math.sin(a) * rad, 1));
          const b = r() * Math.PI * 2, ro = 0.27 + r() * 0.09;
          pts.push(clampPt(0.5 + Math.cos(b) * ro, 0.5 + Math.sin(b) * ro, 0));
        }
      }
      return pts;
    }
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('classify')} Classify — sorting things into two groups</h3>
          <p>Classification is about sorting: spam or not spam, pass or fail, sick or healthy. Here the same labelled points are tackled by three different teaching methods, and the shaded background shows what each one would predict for every spot on the page.</p></div>
        ${simpleBox([
          ['In simple words', 'You are teaching a computer to separate blue dots from orange dots. Each blue dot is an example of class 0 and each orange dot is class 1. The model draws a boundary between them: anything on the blue side is guessed class 0, the orange side class 1. The pale shading shows how confident it is — stronger colour means more certain.'],
          ['How to read the picture', 'Dots are examples. The shaded colour at any spot is the model’s guess for a new point landing there. A red ring around a dot means the current model gets that example wrong. <b>Accuracy</b> is the share of examples it gets right; the 2×2 table separates the two kinds of mistake — false alarms (predicted 1, actually 0) and missed cases (predicted 0, actually 1).'],
          ['Try this first', 'Keep “Linearly separable” selected and press <b>Train logistic</b> to watch the boundary settle. Then switch the dataset to <b>Circles</b> and compare: the straight-line model cannot wrap around the ring, while k-Nearest Neighbours and the decision tree can.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap"><canvas id="ml-cls-canvas" role="img" aria-label="Classification scatter plot with shaded decision regions"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Click the picture to add an example of whichever class is selected above. Red rings mark examples the current model gets wrong.</p>
            </div>
            <div class="ml-card">
              <h4>Dataset &amp; algorithm</h4>
              <div class="ml-row" style="margin-bottom:10px">
                <label class="ml-field" style="flex:1 1 150px"><span>Dataset</span>
                  <select id="ml-cls-dataset">
                    <option value="separable" selected>Linearly separable</option>
                    <option value="strip">Vertical strip (non-linear)</option>
                    <option value="moons">Two moons</option>
                    <option value="circles">Circles</option>
                  </select></label>
                <label class="ml-field" style="flex:0 1 auto"><span>Add points as</span>
                  <div class="ml-seg" id="ml-cls-class" role="group" aria-label="Class to add on click">
                    <button type="button" data-cls="0">● Class 0</button><button type="button" data-cls="1" class="active">● Class 1</button>
                  </div></label>
              </div>
              <div class="ml-seg" id="ml-cls-algo" role="group" aria-label="Classifier" style="margin-bottom:10px">
                <button type="button" data-algo="logistic" class="active">Logistic regression</button>
                <button type="button" data-algo="knn">k-Nearest Neighbours</button>
                <button type="button" data-algo="tree">Decision tree</button>
              </div>
              <div id="ml-cls-ctl-logistic" class="ml-row" style="margin-bottom:8px">
                <label class="ml-field"><span>Learning rate</span>
                  <select id="ml-cls-lr"><option value="0.5">0.5</option><option value="1">1</option><option value="2">2</option><option value="4" selected>4</option><option value="8">8</option></select></label>
                <label class="ml-field"><span>L2 regularisation</span>
                  <select id="ml-cls-l2"><option value="0">0</option><option value="0.0001" selected>0.0001</option><option value="0.001">0.001</option><option value="0.01">0.01</option><option value="0.1">0.1</option></select></label>
                <div class="ml-field" style="flex:0 0 auto; justify-content:flex-end"><button class="ml-btn ml-primary" id="ml-cls-train">Train logistic</button></div>
              </div>
              <div id="ml-cls-ctl-knn" class="ml-row" style="margin-bottom:8px; display:none">
                <label class="ml-field"><span>k (neighbours) <b id="ml-cls-kv">5</b></span><input type="range" id="ml-cls-k" min="1" max="15" step="1" value="5"></label>
              </div>
              <div id="ml-cls-ctl-tree" class="ml-row" style="margin-bottom:8px; display:none">
                <label class="ml-field"><span>Max depth <b id="ml-cls-dv">3</b></span><input type="range" id="ml-cls-depth" min="1" max="6" step="1" value="3"></label>
                <label class="ml-field"><span>Min samples per leaf <b id="ml-cls-mlv">2</b></span><input type="range" id="ml-cls-minleaf" min="1" max="8" step="1" value="2"></label>
              </div>
              <div class="ml-row">
                <button class="ml-btn" id="ml-cls-rerun">⟳ Re-run on current data</button>
                <button class="ml-btn" id="ml-cls-regenerate">↺ Reset dataset</button>
              </div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>How well it is doing</h4>
              <div class="ml-stats" id="ml-cls-stats">
                <div class="ml-stat"><small>accuracy (correct)</small><b data-stat="acc">—</b></div>
                <div class="ml-stat"><small>error (loss)</small><b data-stat="loss">—</b></div>
                <div class="ml-stat"><small>examples</small><b data-stat="n">0</b></div>
                <div class="ml-stat"><small>method</small><b data-stat="algo">—</b></div>
              </div>
              <table class="ml-conf" style="margin-top:10px" aria-label="Confusion matrix">
                <thead><tr><th></th><th>predicted 0</th><th>predicted 1</th></tr></thead>
                <tbody>
                  <tr><th>actual 0</th><td class="ok" data-stat="tn">—</td><td class="bad" data-stat="fp">—</td></tr>
                  <tr><th>actual 1</th><td class="bad" data-stat="fn">—</td><td class="ok" data-stat="tp">—</td></tr>
                </tbody>
              </table>
              <div class="ml-note" id="ml-cls-note" style="margin-top:10px">Loading…</div>
            </div>
            ${rwCard('classify')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>Many questions have a yes/no answer: is this email spam, is this customer about to leave, does this X-ray show a problem? Instead of writing rules by hand, we show labelled examples and let the model work out where the boundary sits.</li>
                <li><b>Logistic regression</b>Draws the best straight dividing line and turns distance from it into a probability with the S-shaped sigmoid curve: p = 1 / (1 + e⁻ᶻ). It is fast, honest about confidence and easy to explain. On data that is not linearly separable (circles, moons) a straight line can only do so much.</li>
                <li><b>k-Nearest Neighbours</b>Keeps every example and, for a new point, looks at the k closest ones and lets them vote. No training phase at all. The accuracy shown is <b>leave-one-out</b> — each example is tested against the others. Small k is wiggly; large k is too smooth.</li>
                <li><b>Decision tree</b>Plays twenty questions: repeatedly cuts the page with a horizontal or vertical line, choosing the cut that makes the groups purest. Easy to read as rules and able to make boxy non-linear boundaries, but a very deep tree memorises noise.</li>
                <li><b>Where it is used</b>Credit scoring, medical triage, churn prediction, content moderation — and almost always as the baseline before trying anything fancier.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-cls-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('classify')}`;
      $('#ml-cls-tasks-host', panel).innerHTML = taskListHTML('classify');
      tab.ui = {
        tasks: $('#ml-classify-tasks', panel), ds: $('#ml-cls-dataset', panel), classSeg: $('#ml-cls-class', panel), algoSeg: $('#ml-cls-algo', panel),
        lr: $('#ml-cls-lr', panel), l2: $('#ml-cls-l2', panel), k: $('#ml-cls-k', panel), depth: $('#ml-cls-depth', panel), minLeaf: $('#ml-cls-minleaf', panel),
        ctlLog: $('#ml-cls-ctl-logistic', panel), ctlKnn: $('#ml-cls-ctl-knn', panel), ctlTree: $('#ml-cls-ctl-tree', panel), note: $('#ml-cls-note', panel),
      };
      c = $('#ml-cls-canvas', panel);
    };
    tab.init = function () { loadDataset(); bind(); };
    function putData() { return S.pts.flatMap(p => [p[0], p[1], p[2]]); }
    function loadDataset() {
      S.pts = gen(S.ds); S.version++; S.algosRun = new Set(); S.ran = false;
      withWasm(e => { putF(e, putData()); e.ml_cls_init(S.pts.length); out(e); });
      runAlgo();
    }
    function runAlgo() {
      if (!S.pts.length) return;
      withWasm(e => {
        putF(e, putData()); e.ml_cls_init(S.pts.length); out(e);
        if (S.algo === 'logistic') e.ml_cls_log_step(600, S.lr, S.l2);
        else if (S.algo === 'knn') e.ml_cls_knn(S.k);
        else e.ml_cls_tree(S.depth, S.minLeaf);
        S.res = out(e); S.grid = gridSnap(e);
      });
      S.algosRun.add(S.algo); S.ran = true;
      updateUI(); draw(); checkTasks(tab);
    }
    function switchAlgo() {
      tab.ui.ctlLog.style.display = S.algo === 'logistic' ? '' : 'none';
      tab.ui.ctlKnn.style.display = S.algo === 'knn' ? '' : 'none';
      tab.ui.ctlTree.style.display = S.algo === 'tree' ? '' : 'none';
      $$('button', tab.ui.algoSeg).forEach(b => b.classList.toggle('active', b.getAttribute('data-algo') === S.algo));
    }
    function updateUI() {
      const r = S.res; if (!r || !tab.ui) return;
      const names = { logistic: 'logistic', knn: 'kNN', tree: 'tree' };
      setStats('classify', {
        acc: { v: pct(r.acc, 1), c: r.acc >= 0.9 ? 'good' : r.acc >= 0.7 ? 'warn' : 'bad' },
        loss: r.algo === 'logistic' ? fmt(r.loss, 3) : '—',
        n: String(r.n), algo: names[r.algo] || r.algo, tp: String(r.tp), fp: String(r.fp), tn: String(r.tn), fn: String(r.fn),
      });
      let note = '';
      if (r.algo === 'logistic') note = 'Decision boundary: ' + fmt(r.w1, 2) + '·x + ' + fmt(r.w2, 2) + '·y + ' + fmt(r.b, 2) + ' = 0 (600 gradient steps). Loss is binary cross-entropy; lower is better.';
      else if (r.algo === 'knn') note = 'k = ' + r.k + '. Accuracy is leave-one-out: every point is predicted from its neighbours excluding itself. ' + (r.k === 1 ? 'k = 1 memorises the training set — try a larger k.' : 'Grid shading is the fraction of the k neighbours voting class 1.');
      else note = 'Tree: depth ' + r.depth + ', ' + r.leaves + ' leaves, ' + r.nodes + ' nodes. Root split: ' + (r.rootLeaf ? 'no split possible (single leaf)' : (r.rootFeature === 0 ? 'x' : 'y') + ' ≤ ' + fmt(r.rootThr, 3)) + '. Axis-aligned splits make stair-step boundaries.';
      tab.ui.note.textContent = note;
    }
    function draw() {
      if (!c || !S.grid || !S.res) return;
      const f = fitCanvas(c); if (!f) return;
      const { g, W, H } = f, p = palette();
      const pad = 14, x0 = pad, y0 = pad, pw = W - pad * 2, ph = H - pad * 2;
      gridBackdrop(g, x0, y0, pw, ph, p);
      // decision surface
      const gr = S.grid;
      const off = document.createElement('canvas'); off.width = gr.w; off.height = gr.h;
      const og = off.getContext('2d'); const img = og.createImageData(gr.w, gr.h);
      const c0 = hexRGB(C0(p)), c1 = hexRGB(C1(p));
      for (let i = 0; i < gr.w * gr.h; i++) {
        const v = clamp(gr.data[i], 0, 1);
        img.data[i * 4] = c0[0] + (c1[0] - c0[0]) * v;
        img.data[i * 4 + 1] = c0[1] + (c1[1] - c0[1]) * v;
        img.data[i * 4 + 2] = c0[2] + (c1[2] - c0[2]) * v;
        img.data[i * 4 + 3] = 92;
      }
      og.putImageData(img, 0, 0);
      g.save(); g.imageSmoothingEnabled = true; g.drawImage(off, x0, y0, pw, ph); g.restore();
      // points
      const predAt = (x, y) => {
        if (S.res.algo === 'logistic') return (1 / (1 + Math.exp(-(S.res.w1 * x + S.res.w2 * y + S.res.b)))) >= 0.5 ? 1 : 0;
        const gx = clamp(Math.floor(x * gr.w), 0, gr.w - 1), gy = clamp(Math.floor(y * gr.h), 0, gr.h - 1);
        return gr.data[gy * gr.w + gx] >= 0.5 ? 1 : 0;
      };
      for (const [x, y, l] of S.pts) {
        const px = x0 + x * pw, py = y0 + y * ph;
        const wrong = S.ran && predAt(x, y) !== l;
        if (wrong) dot(g, px, py, 7, null, p.red, 2.2);
        dot(g, px, py, 4.2, l === 1 ? C1(p) : C0(p), rgba(p.panel, 0.95), 1.4);
      }
      g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(x0, y0, pw, ph);
      legend(g, x0 + 8, y0 + 14, [['class 0', C0(p), 'dot'], ['class 1', C1(p), 'dot'], ['misclassified', p.red, 'ring']], p);
      g.fillStyle = rgba(p.ink, 0.06); g.fillRect(x0, y0, pw, ph);
    }
    function bind() {
      const u = tab.ui;
      u.ds.addEventListener('change', () => { S.ds = u.ds.value; loadDataset(); });
      u.classSeg.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-cls]'); if (!b) return;
        S.addClass = +b.getAttribute('data-cls');
        $$('button', u.classSeg).forEach(x => x.classList.toggle('active', x === b));
      });
      u.algoSeg.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-algo]'); if (!b) return;
        S.algo = b.getAttribute('data-algo'); switchAlgo(); runAlgo();
      });
      u.lr.addEventListener('change', () => { S.lr = +u.lr.value; runAlgo(); });
      u.l2.addEventListener('change', () => { S.l2 = +u.l2.value; runAlgo(); });
      $('#ml-cls-train').addEventListener('click', runAlgo);
      u.k.addEventListener('input', () => { S.k = +u.k.value; $('#ml-cls-kv').textContent = S.k; if (S.algo === 'knn') runAlgo(); });
      u.k.addEventListener('change', () => { if (S.algo === 'knn') runAlgo(); });
      u.depth.addEventListener('input', () => { S.depth = +u.depth.value; $('#ml-cls-dv').textContent = S.depth; });
      u.depth.addEventListener('change', () => { if (S.algo === 'tree') runAlgo(); });
      u.minLeaf.addEventListener('input', () => { S.minLeaf = +u.minLeaf.value; $('#ml-cls-mlv').textContent = S.minLeaf; });
      u.minLeaf.addEventListener('change', () => { if (S.algo === 'tree') runAlgo(); });
      $('#ml-cls-rerun').addEventListener('click', () => {
        if (S.algo === 'logistic' && wasm) { withWasm(e => { putF(e, putData()); e.ml_cls_init(S.pts.length); out(e); e.ml_cls_log_step(600, S.lr, S.l2); S.res = out(e); S.grid = gridSnap(e); }); S.algosRun.add('logistic'); updateUI(); draw(); checkTasks(tab); }
        else runAlgo();
      });
      $('#ml-cls-regenerate').addEventListener('click', loadDataset);
      c.addEventListener('click', ev => {
        if (S.pts.length >= 300) { toast('Point limit reached (300) — reset the dataset to continue.'); return; }
        const q = canvasPos(c, ev);
        const x = (q.x * c.getBoundingClientRect().width - 14) / (c.getBoundingClientRect().width - 28);
        const y = (q.y * c.getBoundingClientRect().height - 14) / (c.getBoundingClientRect().height - 28);
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        S.pts.push([x, y, S.addClass]); S.version++;
        runAlgo();
      });
    }
    function hexRGB(h) {
      const s = String(h).trim();
      if (s[0] !== '#' || (s.length !== 7 && s.length !== 4)) return [128, 128, 128];
      const n = s.length === 4 ? s.slice(1).split('').map(ch => ch + ch).join('') : s.slice(1);
      return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
    }
    tab.activate = function () { switchAlgo(); draw(); };
    tab.snap = function () {
      const r = S.res || {};
      return { ds: S.ds, algo: S.algo, acc: r.acc, k: S.k, depth: S.depth, minLeaf: S.minLeaf, algosRun: Array.from(S.algosRun), ran: S.ran, n: (r.n || 0) };
    };
    tab.tasks = [
      { id: 'cls-logistic', label: '<b>Logistic regression:</b> get accuracy to 90% or more (the Linearly separable data works straight away).', test: s => s.algo === 'logistic' && s.ran && s.acc >= 0.90 },
      { id: 'cls-knn', label: '<b>kNN:</b> get leave-one-out accuracy to 90% or more with k at least 3.', test: s => s.algo === 'knn' && s.ran && s.acc >= 0.90 && s.k >= 3 },
      { id: 'cls-tree', label: '<b>Decision tree:</b> get accuracy to 90% or more with max depth 3 (try the Vertical strip data).', test: s => s.algo === 'tree' && s.ran && s.acc >= 0.90 && s.depth <= 3 },
      { id: 'cls-all', label: '<b>Compare:</b> run all three methods on the same data, then notice how the straight-line model fails on Circles while kNN and the tree succeed.', test: s => s.algosRun.length >= 3 },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 3 — CLUSTER
     ====================================================================== */
  function makeCluster() {
    const S = { preset: 'blobs3', k: 3, seed: 42, pts: [], res: null, elbow: null, history: [], added: 0, running: false, everConverged: false };
    let c = null;
    const tab = { id: 'cluster', tasks: [] };
    const CPAL = p => [p.sky, p.orange, p.violet, p.green, p.amber, p.red, p.teal, p.rose];

    function gen(name) {
      const r = lcg(77), pts = [];
      const gauss = () => (r() + r() + r() + r() - 2) * 0.6; // approx normal, sd ~0.35
      const blob = (cx, cy, n, sx, sy, rot) => {
        for (let i = 0; i < n; i++) {
          const u = gauss() * sx, v = gauss() * sy;
          const x = rot ? u * Math.cos(rot) - v * Math.sin(rot) : u;
          const y = rot ? u * Math.sin(rot) + v * Math.cos(rot) : v;
          pts.push([clamp(cx + x, 0.02, 0.98), clamp(cy + y, 0.02, 0.98)]);
        }
      };
      if (name === 'blobs3') { blob(0.25, 0.28, 30, 0.05, 0.05, 0); blob(0.72, 0.68, 30, 0.05, 0.05, 0); blob(0.42, 0.78, 30, 0.05, 0.05, 0); }
      else if (name === 'blobs4') { blob(0.22, 0.25, 25, 0.045, 0.045, 0); blob(0.76, 0.26, 25, 0.045, 0.045, 0); blob(0.25, 0.75, 25, 0.045, 0.045, 0); blob(0.78, 0.72, 25, 0.045, 0.045, 0); }
      else { blob(0.28, 0.42, 34, 0.11, 0.035, 0.35); blob(0.68, 0.62, 34, 0.11, 0.035, -0.4); blob(0.52, 0.2, 16, 0.035, 0.035, 0); }
      return pts;
    }
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('cluster')} Cluster — finding natural groups without labels</h3>
          <p>Clustering is what you do when nobody has labelled the data: sort these customers, photos or readings into natural groups. k-means does it by placing k group centres, repeatedly moving each point to its nearest centre and each centre to the middle of its points.</p></div>
        ${simpleBox([
          ['In simple words', 'Imagine a table covered in stickers with no names on them, and you want to gather stickers that sit close together into piles. You decide how many piles (k), drop k markers on the table, then repeat: every sticker joins its nearest marker, and each marker moves to the middle of its new pile. When nothing moves any more, the piles are done.'],
          ['How to read the picture', 'Each colour is a group (“cluster”) and the ✕ marks its centre. The shaded background shows which centre is nearest at every spot. The two small charts track the <b>inertia</b> — how spread out the groups are; lower is tighter. The elbow chart shows that spread for k = 1 to 8, and the bend is a hint for choosing k.'],
          ['Try this first', 'Keep <b>3 blobs</b> and <b>k = 3</b>, press <b>Run</b> and watch the colours settle. Then switch to <b>4 blobs</b>, read the elbow chart to decide what k should be, and run again.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap"><canvas id="ml-clu-canvas" role="img" aria-label="Cluster scatter plot with coloured assignments and centroids"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Click the picture to add your own point and re-cluster. ✕ marks a group centre (centroid).</p>
            </div>
            <div class="ml-card">
              <h4>Play with the controls</h4>
              <div class="ml-row" style="margin-bottom:10px">
                <label class="ml-field" style="flex:1 1 150px"><span>Dataset</span>
                  <select id="ml-clu-preset"><option value="blobs3" selected>3 blobs</option><option value="blobs4">4 blobs</option><option value="uneven">Elongated + small</option></select></label>
                <label class="ml-field" style="flex:0 0 auto"><span>Number of groups (k) <b id="ml-clu-kv">3</b></span><input type="range" id="ml-clu-k" min="1" max="8" step="1" value="3"></label>
                <label class="ml-field" style="flex:0 0 auto"><span>Random seed <b id="ml-clu-seedv">42</b></span><input type="number" id="ml-clu-seed" min="1" max="99999" value="42" style="width:96px"></label>
              </div>
              <div class="ml-row">
                <button class="ml-btn ml-primary" id="ml-clu-run">▶ Run</button>
                <button class="ml-btn" id="ml-clu-step">Step</button>
                <button class="ml-btn" id="ml-clu-reset">⟲ Re-init</button>
                <button class="ml-btn" id="ml-clu-newseed">🎲 New seed</button>
              </div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>What is happening</h4>
              <div class="ml-stats">
                <div class="ml-stat"><small>round</small><b data-stat="iter">0</b></div>
                <div class="ml-stat"><small>spread (inertia)</small><b data-stat="inertia">0</b></div>
                <div class="ml-stat"><small>groups (k)</small><b data-stat="k">3</b></div>
                <div class="ml-stat"><small>state</small><b data-stat="status" style="font-size:13px">—</b></div>
              </div>
              <div class="ml-note" id="ml-clu-note" style="margin-top:10px">Loading…</div>
              <div class="ml-grid2" style="margin-top:10px">
                <div><h4 style="font-size:12px;color:var(--rr-muted)">Spread after each round</h4><canvas id="ml-clu-hist" class="ml-mini" role="img" aria-label="Inertia history chart" style="width:100%;height:88px;display:block;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line)"></canvas></div>
                <div><h4 style="font-size:12px;color:var(--rr-muted)">Elbow chart (k = 1…8)</h4><canvas id="ml-clu-elbow" class="ml-mini" role="img" aria-label="Elbow chart of inertia against k" style="width:100%;height:88px;display:block;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line)"></canvas></div>
              </div>
            </div>
            ${rwCard('cluster')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>Sometimes you have data but no answers to learn from — customer behaviour, sensor logs, photo libraries. Clustering looks for structure anyway: which items are alike?</li>
                <li><b>How k-means works</b>1) Pick k starting centres with k-means++ (each new centre is chosen far from the existing ones, so the start is sensible). 2) Give every point to its nearest centre. 3) Move each centre to the average of its points. Repeat until no point changes group.</li>
                <li><b>Inertia and the elbow</b>Inertia adds up the squared distances from points to their centre, so lower means tighter groups. But adding more groups always lowers it — 8 groups will always beat 3 on inertia. The elbow method plots inertia against k and looks for the bend where extra groups stop buying much; that bend suggests the natural number of groups.</li>
                <li><b>Weak spots</b>A different random seed can end in a different answer. Elongated or differently sized groups get split the wrong way, because k-means assumes round, similar-sized blobs. Always scale your numbers first so one large unit does not dominate.</li>
                <li><b>Where it is used</b>Customer segmentation, image compression, grouping similar documents or products, and spotting unusual patterns in sensor data.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-clu-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('cluster')}`;
      $('#ml-clu-tasks-host', panel).innerHTML = taskListHTML('cluster');
      tab.ui = { tasks: $('#ml-cluster-tasks', panel), preset: $('#ml-clu-preset', panel), k: $('#ml-clu-k', panel), seed: $('#ml-clu-seed', panel), run: $('#ml-clu-run', panel), note: $('#ml-clu-note', panel) };
      c = $('#ml-clu-canvas', panel);
      tab.histC = $('#ml-clu-hist', panel); tab.elbowC = $('#ml-clu-elbow', panel);
    };
    tab.init = function () { loadDataset(); bind(); };
    function flat() { return S.pts.flat(); }
    function stop() { S.running = false; if (tab.ui) tab.ui.run.textContent = '▶ Run'; syncLoop(); }
    function elbowBest(ins) {
      const n = ins.length; if (n < 3) return 1;
      const x1 = 1, y1 = ins[0], x2 = n, y2 = ins[n - 1];
      const dx = x2 - x1, dy = y2 - y1, den = Math.hypot(dx, dy) || 1;
      let best = 1, bd = -1;
      for (let i = 1; i < n - 1; i++) {
        const d = Math.abs(dy * (i + 1) - dx * ins[i] + x2 * y1 - y2 * x1) / den;
        if (d > bd) { bd = d; best = i + 1; }
      }
      return best;
    }
    function reinit() {
      stop();
      withWasm(e => {
        putF(e, flat()); e.ml_km_init(S.pts.length, S.k, S.seed); const r = out(e);
        e.ml_km_elbow(8, S.seed); const el = out(e);
        S.res = r; S.elbow = el; S.history = [r.inertia];
      });
      if (S.res && S.res.changed === false && S.res.iter === 0) S.history = [S.res.inertia];
      updateUI(); draw(); checkTasks(tab);
    }
    function loadDataset() {
      S.pts = gen(S.preset); S.added = 0; S.everConverged = false; reinit();
    }
    function stepOnce() {
      if (!wasm || !S.res) return;
      if (S.res.changed === false) { stop(); return; }
      withWasm(e => { e.ml_km_step(); S.res = out(e); });
      S.history.push(S.res.inertia);
      if (S.res.changed === false || S.res.iter >= 60) { stop(); if (S.res.changed === false) S.everConverged = true; }
      updateUI(); draw(); checkTasks(tab);
    }
    function updateUI() {
      const r = S.res; if (!r || !tab.ui) return;
      S.everConverged = S.everConverged || (r.changed === false && r.iter > 0);
      setStats('cluster', {
        iter: String(r.iter), inertia: fmt(r.inertia, 4), k: String(r.k),
        status: r.changed === false ? (r.iter > 0 ? 'converged' : 'ready') : (S.running ? 'running' : 'iterating'),
      });
      const inc = (r.assign || []).reduce((a, b) => { a[b] = (a[b] || 0) + 1; return a; }, {});
      const counts = r.counts && r.counts.length ? r.counts : Object.values(inc);
      const best = S.elbow ? elbowBest(S.elbow.inertias) : 1;
      tab.ui.note.textContent = 'k = ' + r.k + ' · iteration ' + r.iter + ' · inertia ' + fmt(r.inertia, 4) + ' · cluster sizes [' + counts.join(', ') + ']. Elbow suggests k = ' + best + '. ' +
        (r.changed === false ? (r.iter > 0 ? 'Converged — no point changed cluster on the last step.' : 'Ready — press Step or Run.') : 'Assignments are still changing.');
    }
    function drawMini(canvas, kind) {
      if (!canvas) return;
      const f = fitCanvas(canvas); if (!f) return;
      const { g, W, H } = f, p = palette(), padL = 10, padR = 10, padT = 10, padB = 16;
      const pw = W - padL - padR, ph = H - padT - padB;
      g.fillStyle = p.panel2; g.fillRect(0, 0, W, H);
      if (kind === 'hist') {
        const hs = S.history.length > 1 ? S.history : [S.history[0] || 0, S.history[0] || 0];
        const mx = Math.max(...hs, 1e-9), mn = Math.min(...hs, 0);
        g.beginPath();
        hs.forEach((v, i) => { const x = padL + (hs.length === 1 ? 0 : i / (hs.length - 1) * pw), y = padT + (1 - (v - mn) / (mx - mn || 1)) * ph; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.strokeStyle = p.sky; g.lineWidth = 2.2; g.stroke();
        hs.forEach((v, i) => { const x = padL + (hs.length === 1 ? 0 : i / (hs.length - 1) * pw), y = padT + (1 - (v - mn) / (mx - mn || 1)) * ph; dot(g, x, y, 2.6, p.sky); });
        g.fillStyle = p.muted; g.font = '600 9.5px ui-monospace, monospace';
        g.fillText('start ' + fmt(hs[0], 3), padL, H - 4);
        g.fillText('now ' + fmt(hs[hs.length - 1], 3), W - padR - 86, H - 4);
      } else {
        const ins = S.elbow ? S.elbow.inertias : [];
        if (!ins.length) return;
        const mx = Math.max(...ins, 1e-9), mn = Math.min(...ins, 0);
        const best = elbowBest(ins);
        const X = i => padL + (ins.length === 1 ? 0 : i / (ins.length - 1) * pw);
        const Y = v => padT + (1 - (v - mn) / (mx - mn || 1)) * ph;
        g.beginPath(); ins.forEach((v, i) => { if (i) g.lineTo(X(i), Y(v)); else g.moveTo(X(i), Y(v)); });
        g.strokeStyle = p.violet; g.lineWidth = 2; g.stroke();
        ins.forEach((v, i) => {
          const isCur = (i + 1) === (S.res ? S.res.k : -1), isBest = (i + 1) === best;
          dot(g, X(i), Y(v), isCur ? 4.6 : 2.8, isCur ? p.orange : isBest ? p.green : p.violet, isBest ? p.green : null, 2);
        });
        g.fillStyle = p.muted; g.font = '600 9.5px ui-monospace, monospace';
        ins.forEach((v, i) => { if (i === 0 || i === ins.length - 1 || (i + 1) === (S.res ? S.res.k : -1)) g.fillText(String(i + 1), X(i) - 3, H - 4); });
        g.fillStyle = p.green; g.fillText('elbow k=' + best, padL + 2, padT + 8);
      }
    }
    function draw() {
      if (tab.histC) drawMini(tab.histC, 'hist');
      if (tab.elbowC) drawMini(tab.elbowC, 'elbow');
      if (!c || !S.res) return;
      const f = fitCanvas(c); if (!f) return;
      const { g, W, H } = f, p = palette(), r = S.res, cols = CPAL(p);
      const pad = 14, pw = W - pad * 2, ph = H - pad * 2;
      const X = x => pad + x * pw, Y = y => pad + y * ph;
      gridBackdrop(g, pad, pad, pw, ph, p);
      const cs = r.centroids || [];
      // Voronoi-ish fill: colour every 6px cell by nearest centroid for clean regions
      if (cs.length) {
        g.save(); g.globalAlpha = 0.16;
        const stepPx = 8;
        for (let px = 0; px < pw; px += stepPx) {
          for (let py = 0; py < ph; py += stepPx) {
            const x = px / pw, y = py / ph; let bi = 0, bd = Infinity;
            for (let j = 0; j < cs.length; j++) { const d = (cs[j][0] - x) ** 2 + (cs[j][1] - y) ** 2; if (d < bd) { bd = d; bi = j; } }
            g.fillStyle = cols[bi % cols.length]; g.fillRect(pad + px, pad + py, stepPx, stepPx);
          }
        }
        g.restore();
      }
      // points
      (r.assign || []).forEach((a, i) => {
        const pt = S.pts[i]; if (!pt) return;
        dot(g, X(pt[0]), Y(pt[1]), 3.6, cols[a % cols.length], rgba(p.panel, 0.85), 1);
      });
      // centroids
      cs.forEach((cen, j) => {
        const x = X(cen[0]), y = Y(cen[1]), col = cols[j % cols.length];
        g.save(); g.lineWidth = 3.4; g.strokeStyle = rgba(p.panel, 0.95); g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke();
        g.strokeStyle = col; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); g.restore();
      });
      g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(pad, pad, pw, ph);
      g.fillStyle = p.muted; g.font = '600 11px ui-monospace, monospace';
      g.fillText('k = ' + r.k + ' · iter ' + r.iter + ' · inertia ' + fmt(r.inertia, 4), pad + 6, pad + 15);
    }
    function bind() {
      const u = tab.ui;
      u.preset.addEventListener('change', () => { S.preset = u.preset.value; loadDataset(); });
      u.k.addEventListener('input', () => { S.k = clamp(+u.k.value, 1, 8); $('#ml-clu-kv').textContent = S.k; });
      u.k.addEventListener('change', () => { reinit(); });
      u.seed.addEventListener('change', () => { S.seed = clamp(parseInt(u.seed.value, 10) || 42, 1, 99999); $('#ml-clu-seedv').textContent = S.seed; reinit(); });
      u.run.addEventListener('click', () => {
        if (S.running) { stop(); return; }
        if (!S.res || S.res.changed === false) return;
        if (reducedMotion()) { for (let i = 0; i < 12 && S.res && S.res.changed !== false; i++) stepOnce(); return; }
        S.running = true; u.run.textContent = '⏸ Pause'; syncLoop();
      });
      $('#ml-clu-step').addEventListener('click', () => { stop(); stepOnce(); });
      $('#ml-clu-reset').addEventListener('click', reinit);
      $('#ml-clu-newseed').addEventListener('click', () => { S.seed = (S.seed * 7919 + 13) % 99999 + 1; u.seed.value = S.seed; $('#ml-clu-seedv').textContent = S.seed; reinit(); });
      c.addEventListener('click', ev => {
        if (S.pts.length >= 300) return;
        const q = canvasPos(c, ev), cr = c.getBoundingClientRect();
        const x = (q.x * cr.width - 14) / (cr.width - 28), y = (q.y * cr.height - 14) / (cr.height - 28);
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        S.pts.push([x, y]); S.added++;
        reinit();
      });
    }
    tab.activate = function () { draw(); };
    tab.looping = function () { return S.running; };
    let acc = 0;
    tab.tick = function (dt) { acc += dt; if (acc < 170) return; acc = 0; if (S.running) stepOnce(); };
    tab.stop = stop;
    tab.snap = function () {
      const r = S.res || {};
      return { preset: S.preset, k: S.k, iter: r.iter || 0, inertia: r.inertia, changed: r.changed, converged: S.everConverged, added: S.added, elbowLen: S.elbow ? S.elbow.inertias.length : 0 };
    };
    tab.tasks = [
      { id: 'clu-3blobs', label: '<b>Get a clean result:</b> with 3 blobs and k = 3, press Run until the groups stop changing and spread (inertia) is below 0.25.', test: s => s.preset === 'blobs3' && s.k === 3 && s.changed === false && s.iter > 0 && s.inertia < 0.25 },
      { id: 'clu-elbow', label: '<b>Use the elbow chart:</b> switch to 4 blobs, read the elbow chart, choose k = 4 and run until the groups stop changing.', test: s => s.preset === 'blobs4' && s.k === 4 && s.changed === false && s.iter > 0 && s.elbowLen === 8 },
      { id: 'clu-add', label: '<b>Experiment:</b> click the picture to add at least 5 points of your own, then run clustering again.', test: s => s.added >= 5 && s.iter >= 1 },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 4 — OVERFIT LAB (polynomial ridge regression)
     ====================================================================== */
  function makeOverfit() {
    const DS = {
      noisy14: { label: 'Noisy sine — 14 train points', n: 14, noise: 0.28, freq: 1.6, seed: 12345 },
      noisy40: { label: 'Noisy sine — 40 train points', n: 40, noise: 0.25, freq: 1.6, seed: 999 },
      sparse: { label: 'Sparse — 10 train points', n: 10, noise: 0.12, freq: 2.4, seed: 77 },
    };
    const LAMBDAS = [0, 0.001, 0.01, 0.05, 0.2, 1];
    const S = { ds: 'noisy14', degree: 3, lambda: 0.01, res: null, sweep: [], train: [], test: [], tried: new Set(), baselineTest: null, ranSweep: false };
    let c = null, sweepC = null;
    const tab = { id: 'overfit', tasks: [] };

    function genData(name) {
      const d = DS[name], r = lcg(d.seed), train = [], test = [];
      for (let i = 0; i < d.n; i++) { const x = -1 + 2 * i / (d.n - 1); train.push([x, Math.sin(d.freq * x) + (r() * 2 - 1) * d.noise]); }
      for (let i = 0; i < 80; i++) { const x = -1 + 2 * i / 79; test.push([x, Math.sin(d.freq * x)]); }
      return { train, test };
    }
    function flatData(name) {
      const d = genData(name);
      return d.train.flat().concat(d.test.flat());
    }
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('overfit')} Overfit Lab — why memorising is not learning</h3>
          <p>A flexible model can memorise the noise in its training examples and then fail on new ones. Change the model’s complexity (curve degree) and a simple penalty (ridge λ) to watch training error and test error pull apart — then bring them back together.</p></div>
        ${simpleBox([
          ['In simple words', 'Imagine revising for a test by memorising the exact answers to the practice sheet. You would score 100% on practice and freeze on the real exam. A model that wiggles through every noisy training point does exactly that — that is <b>overfitting</b>. The fix is to keep it simpler or add a penalty for being too wiggly.'],
          ['How to read the picture', 'The dash-dot teal curve is the true pattern. Dots are noisy examples the model learns from; faint dots are the clean test set it is judged on. The thick orange curve is what the model learned. The chart on the right plots error against complexity: blue is training error, orange is test error. The bottom of the orange curve is the sweet spot.'],
          ['Try this first', 'On “Noisy sine — 14 examples”, drag the curve degree to 9: training error drops to nearly zero while test error climbs. Now choose λ = 0.2 or 1 — the frantic wiggle smooths out and test error falls.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap ml-wide"><canvas id="ml-ov-canvas" role="img" aria-label="Polynomial fit drawn over training points, the true function and test points"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Dash-dot teal = true pattern; dots = noisy examples the model learns from; faint dots = clean test examples it is judged on; thick orange = the fitted model.</p>
            </div>
            <div class="ml-card">
              <h4>How wiggly should the model be?</h4>
              <div class="ml-grid2" style="margin-bottom:10px">
                <label class="ml-field"><span>Dataset</span>
                  <select id="ml-ov-ds"><option value="noisy14" selected>Noisy sine — 14 examples</option><option value="noisy40">Noisy sine — 40 examples</option><option value="sparse">Sparse — 10 examples</option></select></label>
                <label class="ml-field"><span>Curve complexity (degree): <b id="ml-ov-degv">3</b></span>
                  <input type="range" id="ml-ov-degree" min="1" max="9" step="1" value="3"></label>
              </div>
              <div class="ml-field" style="margin-bottom:6px"><span>Penalty for wiggles, λ (0 = no penalty) — <b id="ml-ov-lamv">0.01</b></span>
                <div class="ml-seg" id="ml-ov-lambda" role="group" aria-label="Ridge lambda">
                  <button type="button" data-lam="0">0</button><button type="button" data-lam="0.001">0.001</button><button type="button" data-lam="0.01" class="active">0.01</button><button type="button" data-lam="0.05">0.05</button><button type="button" data-lam="0.2">0.2</button><button type="button" data-lam="1">1</button>
                </div></div>
              <div class="ml-row" style="margin-top:10px">
                <button class="ml-btn ml-primary" id="ml-ov-fit">Fit model</button>
                <span class="ml-chip" id="ml-ov-hint">λ shrinks big coefficients; test error is measured on 80 clean examples.</span>
              </div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>Practice vs real exam (train vs test)</h4>
              <div class="ml-stats">
                <div class="ml-stat"><small>training error</small><b data-stat="trainMse">—</b></div>
                <div class="ml-stat"><small>new-data error</small><b data-stat="testMse">—</b></div>
                <div class="ml-stat"><small>training R²</small><b data-stat="trainR2">—</b></div>
                <div class="ml-stat"><small>new-data R²</small><b data-stat="testR2">—</b></div>
              </div>
              <div class="ml-note" id="ml-ov-note" style="margin-top:10px">Loading…</div>
              <h4 style="margin-top:12px;font-size:12px;color:var(--rr-muted)">Error vs complexity at current λ — the U-curve</h4>
              <canvas id="ml-ov-sweep" role="img" aria-label="Train and test mean squared error across polynomial degrees 1 to 9" style="width:100%;height:150px;display:block;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line)"></canvas>
              <div class="ml-row" style="margin-top:8px;font:600 11px var(--rr-font-mono);color:var(--rr-muted)">
                <span class="ml-chip" style="color:var(--rr-sky)">— train MSE</span><span class="ml-chip" style="color:var(--rr-orange)">— test MSE</span>
              </div>
            </div>
            ${rwCard('overfit')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>The goal is not to do well on the examples you already have — it is to do well on examples you have never seen. The tug-of-war between a model that is too simple and one that memorises is the most useful idea in practical machine learning.</li>
                <li><b>How the model works</b>Rust fits ŷ = Σ cₖ·Tₖ(x) using Chebyshev polynomials Tₖ (T₀ = 1, T₁ = x, Tₖ = 2x·Tₖ₋₁ − Tₖ₋₂) — a well-behaved way to build curvy polynomials. Plain least squares picks the coefficients to minimise training error. Ridge adds a penalty λ·Σ cₖ² that discourages large coefficients and smooths the curve.</li>
                <li><b>Underfit vs overfit</b>Left of the U (low degree or huge λ): both errors are high because the model is too simple — <b>underfitting</b> (bias). Right side (degree 9, λ = 0): training error is tiny but test error is high because the model memorised the noise — <b>overfitting</b> (variance). The sweet spot is the bottom of the U.</li>
                <li><b>Where it is used</b>Every model choice you make: polynomial regression, deep networks, decision trees, feature engineering. Regularisation is why huge modern models can still generalise.</li>
                <li><b>Limitation</b>This one-dimensional demo uses a fixed clean test set. Real projects use cross-validation and keep a held-out test set that is never tuned against.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-ov-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('overfit')}`;
      $('#ml-ov-tasks-host', panel).innerHTML = taskListHTML('overfit');
      tab.ui = { tasks: $('#ml-overfit-tasks', panel), ds: $('#ml-ov-ds', panel), degree: $('#ml-ov-degree', panel), lamSeg: $('#ml-ov-lambda', panel), note: $('#ml-ov-note', panel) };
      c = $('#ml-ov-canvas', panel); sweepC = $('#ml-ov-sweep', panel);
    };
    tab.init = function () { loadData(); bind(); };
    function loadData() {
      const d = genData(S.ds); S.train = d.train; S.test = d.test; S.baselineTest = null; S.sweep = [];
      fitAll();
    }
    function fitAll() {
      if (!wasm) return;
      const d = DS[S.ds], flat = S.train.flat().concat(S.test.flat());
      withWasm(e => {
        putF(e, flat);
        const sw = [];
        for (let deg = 1; deg <= 9; deg++) {
          e.ml_poly_fit(d.n, 80, deg, S.lambda);
          const r = out(e);
          sw.push({ degree: deg, trainMse: r.trainMse, testMse: r.testMse });
        }
        e.ml_poly_fit(d.n, 80, S.degree, S.lambda);
        S.res = out(e); S.sweep = sw; S.ranSweep = true;
      });
      S.tried.add(S.degree);
      if (S.ds === 'noisy14' && S.degree === 9 && S.lambda === 0 && S.res) S.baselineTest = S.res.testMse;
      updateUI(); draw(); checkTasks(tab);
    }
    function updateUI() {
      const r = S.res; if (!r || !tab.ui) return;
      setStats('overfit', {
        trainMse: { v: fmt(r.trainMse, 4), c: r.trainMse < 0.02 ? 'good' : r.trainMse > 0.08 ? 'bad' : '' },
        testMse: { v: fmt(r.testMse, 4), c: r.testMse < 0.03 ? 'good' : r.testMse > 0.08 ? 'bad' : '' },
        trainR2: fmt(r.trainR2, 3), testR2: fmt(r.testR2, 3),
      });
      const gap = r.testMse - r.trainMse;
      let msg;
      if (r.trainMse > 0.05 && r.testMse > 0.05) msg = '📉 Underfitting: both train and test error are high. The model is too simple (low degree) or λ is too large — it misses the real pattern.';
      else if (gap > 0.006 && r.testMse > 0.015) msg = '⚠️ Overfitting: training MSE is ' + fmt(r.trainMse, 4) + ' but test MSE is ' + fmt(r.testMse, 4) + ' — the model is fitting noise. Try a lower degree or add ridge (λ > 0).';
      else msg = '✓ Good generalisation: the gap between train MSE (' + fmt(r.trainMse, 4) + ') and test MSE (' + fmt(r.testMse, 4) + ') is small. Try degree 9 with λ = 0 on Noisy sine 14 to see overfitting.';
      if (S.baselineTest != null && S.ds === 'noisy14' && S.degree === 9 && S.lambda > 0) msg += ' Test MSE at λ = 0 was ' + fmt(S.baselineTest, 4) + ' → now ' + fmt(r.testMse, 4) + '.';
      tab.ui.note.textContent = msg;
    }
    function evalPoly(coef, x) {
      const T = [1]; if (coef.length > 1) T.push(x);
      for (let k = 2; k < coef.length; k++) T.push(2 * x * T[k - 1] - T[k - 2]);
      let y = 0; for (let k = 0; k < coef.length; k++) y += coef[k] * T[k];
      return y;
    }
    function draw() {
      const r = S.res; if (!r) return;
      const d = DS[S.ds], freq = d.freq;
      // main plot
      if (c) {
        const f = fitCanvas(c); if (f) {
          const { g, W, H } = f, p = palette(), pad = 26, pw = W - pad * 2, ph = H - pad * 2;
          const YR = 1.9;
          const X = x => pad + (x + 1) / 2 * pw, Y = y => pad + (1 - (clamp(y, -YR, YR) + YR) / (2 * YR)) * ph;
          gridBackdrop(g, pad, pad, pw, ph, p);
          g.save(); g.beginPath(); g.rect(pad, pad, pw, ph); g.clip();
          // zero line
          g.beginPath(); g.moveTo(pad, Y(0)); g.lineTo(pad + pw, Y(0)); g.strokeStyle = rgba(p.muted, 0.35); g.lineWidth = 1; g.stroke();
          // true function
          g.beginPath();
          for (let i = 0; i <= 200; i++) { const x = -1 + 2 * i / 200, y = Math.sin(freq * x); if (i) g.lineTo(X(x), Y(y)); else g.moveTo(X(x), Y(y)); }
          g.setLineDash([7, 4, 2, 4]); g.strokeStyle = p.teal; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
          // test points
          for (const [x, y] of S.test) dot(g, X(x), Y(y), 2, rgba(p.muted, 0.45));
          // fitted curve
          g.beginPath();
          for (let i = 0; i <= 240; i++) { const x = -1 + 2 * i / 240, y = evalPoly(r.coef, x); if (i) g.lineTo(X(x), Y(y)); else g.moveTo(X(x), Y(y)); }
          g.strokeStyle = p.orange; g.lineWidth = 3; g.stroke();
          // train points
          for (const [x, y] of S.train) dot(g, X(x), Y(y), 4.5, p.violet, rgba(p.panel, 0.95), 1.4);
          g.restore();
          g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(pad, pad, pw, ph);
          g.fillStyle = p.muted; g.font = '600 11px ui-monospace, Menlo, monospace';
          g.fillText('-1', pad - 3, H - 8); g.fillText('+1', pad + pw - 12, H - 8); g.fillText('x', pad + pw / 2 - 3, H - 8);
          legend(g, pad + 6, pad + 14, [['true function', p.teal, 'dash'], ['train data', p.violet, 'dot'], ['fitted', p.orange, 'line']], p);
          g.fillStyle = rgba(p.ink, 0.9); g.font = '700 12px ui-monospace, Menlo, monospace';
          g.fillText('degree ' + r.degree + ' · λ ' + r.lambda, pad + pw - 134, pad + 16);
        }
      }
      // sweep chart
      if (sweepC) {
        const f = fitCanvas(sweepC); if (f) {
          const { g, W, H } = f, p = palette(), padL = 34, padR = 10, padT = 12, padB = 20, pw = W - padL - padR, ph = H - padT - padB;
          g.fillStyle = p.panel2; g.fillRect(0, 0, W, H);
          const all = S.sweep.flatMap(s => [s.trainMse, s.testMse]);
          const mx = Math.max(0.02, Math.min(Math.max(...all) * 1.1, 1.2));
          const X = deg => padL + (deg - 1) / 8 * pw, Y = v => padT + (1 - clamp(v / mx, 0, 1)) * ph;
          g.strokeStyle = p.line; g.lineWidth = 1;
          for (let k = 1; k <= 4; k++) { const y = padT + k / 4 * ph; g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + pw, y); g.stroke(); g.fillStyle = p.faint; g.font = '600 9px ui-monospace, monospace'; g.fillText(fmt(mx * (1 - k / 4), 2), 2, y + 3); }
          for (let d = 1; d <= 9; d++) { g.fillStyle = d === S.degree ? p.ink : p.faint; g.fillText(String(d), X(d) - 3, H - 5); }
          g.fillStyle = rgba(p.orange, 0.10); g.fillRect(X(S.degree) - (pw / 16), padT, pw / 8, ph);
          const line = (key, col) => {
            g.beginPath(); S.sweep.forEach((s, i) => { const x = X(s.degree), y = Y(s[key]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
            g.strokeStyle = col; g.lineWidth = 2.2; g.stroke();
            S.sweep.forEach(s => dot(g, X(s.degree), Y(s[key]), s.degree === S.degree ? 4.4 : 2.8, col));
          };
          line('trainMse', p.sky); line('testMse', p.orange);
          g.fillStyle = p.muted; g.font = '600 9.5px ui-monospace, monospace'; g.fillText('deg', W - 26, H - 5);
        }
      }
    }
    function bind() {
      const u = tab.ui;
      u.ds.addEventListener('change', () => { S.ds = u.ds.value; S.tried = new Set(); loadData(); });
      u.degree.addEventListener('input', () => { S.degree = clamp(+u.degree.value, 1, 9); $('#ml-ov-degv').textContent = S.degree; fitAll(); });
      u.lamSeg.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-lam]'); if (!b) return;
        S.lambda = +b.getAttribute('data-lam');
        $$('button', u.lamSeg).forEach(x => x.classList.toggle('active', x === b));
        $('#ml-ov-lamv').textContent = String(S.lambda);
        fitAll();
      });
      $('#ml-ov-fit').addEventListener('click', fitAll);
    }
    tab.activate = function () { draw(); };
    tab.snap = function () {
      const r = S.res || {};
      return { ds: S.ds, degree: S.degree, lambda: S.lambda, trainMse: r.trainMse, testMse: r.testMse, baselineTest: S.baselineTest, tried: Array.from(S.tried), sweepLen: S.sweep.length };
    };
    tab.tasks = [
      { id: 'ov-overfit', label: '<b>See memorising in action:</b> on “Noisy sine — 14 examples”, set degree 9 and λ = 0. Training error goes below 0.02 while test error rises above 0.02.', test: s => s.ds === 'noisy14' && s.degree === 9 && s.lambda === 0 && s.trainMse < 0.02 && s.testMse > 0.02 },
      { id: 'ov-ridge', label: '<b>Fix it with a penalty:</b> stay at degree 9, then choose λ of 0.001 or more so test error drops clearly below the λ = 0 result.', test: s => s.ds === 'noisy14' && s.degree === 9 && s.lambda > 0 && s.baselineTest != null && s.testMse < s.baselineTest - 0.0015 },
      { id: 'ov-underfit', label: '<b>See a model that is too simple:</b> find a setting where both training and test error are above 0.05 (degree 1 or λ = 1 does it).', test: s => s.trainMse > 0.05 && s.testMse > 0.05 },
      { id: 'ov-sweep', label: '<b>Sweep the complexity:</b> visit both degree 1 and degree 9 and look at the error chart to find where test error bottoms out.', test: s => s.tried.includes(1) && s.tried.includes(9) && s.sweepLen === 9 },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 5 — NEURAL NET (2 → H → 1 MLP, Adam)
     ====================================================================== */
  function makeNeural() {
    const S = { ds: 'xor', hidden: 4, lr: 0.08, act: 0, seed: 7, addClass: 0, running: false, res: null, grid: null, lossHist: [], acc: 0 };
    let c = null, netC = null, lossC = null;
    const tab = { id: 'neural', tasks: [] };

    function gen(name) {
      const r = lcg(99), p = [];
      if (name === 'xor') {
        for (const [cx, cy, l] of [[0.2, 0.2, 0], [0.8, 0.8, 0], [0.2, 0.8, 1], [0.8, 0.2, 1]]) {
          for (let i = 0; i < 6; i++) p.push(cx + (i % 3 - 1) * 0.05, cy + (Math.floor(i / 3) - 0.5) * 0.06, l);
        }
      } else if (name === 'circles') {
        for (let i = 0; i < 20; i++) {
          const a = r() * Math.PI * 2, rad = 0.05 + r() * 0.09;
          p.push(0.5 + Math.cos(a) * rad, 0.5 + Math.sin(a) * rad, 1);
          const b = r() * Math.PI * 2, ro = 0.27 + r() * 0.09;
          p.push(0.5 + Math.cos(b) * ro, 0.5 + Math.sin(b) * ro, 0);
        }
      } else {
        for (let i = 0; i < 24; i++) {
          const t = Math.PI * i / 23;
          p.push(0.5 + 0.34 * Math.cos(t) + (r() - 0.5) * 0.04, 0.60 - 0.28 * Math.sin(t) + (r() - 0.5) * 0.04, 0);
          p.push(0.5 - 0.34 * Math.cos(t) + (r() - 0.5) * 0.04, 0.40 + 0.28 * Math.sin(t) + (r() - 0.5) * 0.04, 1);
        }
      }
      return p;
    }
    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('neural')} Neural Net — a tiny brain that learns shapes</h3>
          <p>A neural network stacks simple units that each take a weighted vote and pass the result on. This one has two inputs, a few hidden neurons and one output, trained in Rust with Adam. Watch its boundary bend from a straight line into a shape that can solve XOR, two circles or two moons.</p></div>
        ${simpleBox([
          ['In simple words', 'Imagine a committee of a few people looking at the same two facts (x and y). Each member draws their own straight line and votes; a final member combines the votes into one decision. Because the members’ lines are combined, the group can agree on shapes no single straight line could separate — like the diagonal corners of XOR or a ring around a dot.'],
          ['How to read the picture', 'Each dot is an example of class 0 or class 1. The shaded background is the network’s current guess at every spot: one colour means class 0 is likely, the other class 1. At the start the boundary is a straight blur; as training runs it bends to wrap around the data. The small diagram shows the connections (thicker lines = stronger weights) and the loss curve shows the error falling. One full pass through the examples is called an <b>epoch</b>.'],
          ['Try this first', 'Keep <b>tanh</b>, <b>4 hidden neurons</b> and learning rate <b>0.08</b>. Press <b>+100 epochs</b> twice on XOR quadrants and watch the shaded regions rearrange. Then switch to <b>Circles</b> and train longer — the network has to close a ring.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap"><canvas id="ml-nn-canvas" role="img" aria-label="Neural network decision regions with data points"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Click the picture to add an example of the selected class. Recommended starting point: tanh, 4 hidden neurons, learning rate 0.08 — 200–400 epochs solves all three datasets.</p>
            </div>
            <div class="ml-card">
              <h4>Network settings</h4>
              <div class="ml-grid2" style="margin-bottom:10px">
                <label class="ml-field"><span>Dataset</span>
                  <select id="ml-nn-ds"><option value="xor" selected>XOR quadrants</option><option value="circles">Circles</option><option value="moons">Two moons</option></select></label>
                <label class="ml-field"><span>Activation</span>
                  <div class="ml-seg" id="ml-nn-act" role="group" aria-label="Hidden activation">
                    <button type="button" data-act="0" class="active">tanh</button><button type="button" data-act="1">ReLU</button>
                  </div></label>
              </div>
              <div class="ml-grid2" style="margin-bottom:10px">
                <label class="ml-field"><span>Hidden neurons: <b id="ml-nn-hv">4</b></span><input type="range" id="ml-nn-hidden" min="1" max="8" step="1" value="4"></label>
                <label class="ml-field"><span>Learning rate (step size)</span>
                  <select id="ml-nn-lr"><option value="0.005">0.005</option><option value="0.01">0.01</option><option value="0.03">0.03</option><option value="0.08" selected>0.08</option><option value="0.15">0.15</option><option value="0.3">0.30</option></select></label>
              </div>
              <div class="ml-row" style="margin-bottom:10px">
                <span style="font:600 11px var(--rr-font-mono);text-transform:uppercase;letter-spacing:.05em;color:var(--rr-muted)">Add points as</span>
                <div class="ml-seg" id="ml-nn-class" role="group" aria-label="Class to add on click"><button type="button" data-cls="0" class="active">● Class 0</button><button type="button" data-cls="1">● Class 1</button></div>
              </div>
              <div class="ml-row">
                <button class="ml-btn ml-primary" id="ml-nn-run">▶ Train</button>
                <button class="ml-btn" id="ml-nn-step20">+20 epochs</button>
                <button class="ml-btn" id="ml-nn-step100">+100 epochs</button>
                <button class="ml-btn" id="ml-nn-reset">⟲ Reset weights</button>
                <button class="ml-btn" id="ml-nn-seed">🎲 New seed</button>
              </div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>What the network is doing</h4>
              <div class="ml-stats">
                <div class="ml-stat"><small>learning rounds (epochs)</small><b data-stat="epoch">0</b></div>
                <div class="ml-stat"><small>error (BCE)</small><b data-stat="loss">0</b></div>
                <div class="ml-stat"><small>accuracy (correct)</small><b data-stat="acc">0%</b></div>
                <div class="ml-stat"><small>learnable weights</small><b data-stat="params">—</b></div>
              </div>
              <div class="ml-note" id="ml-nn-note" style="margin-top:10px">Loading…</div>
              <div class="ml-grid2" style="margin-top:10px">
                <div><h4 style="font-size:12px;color:var(--rr-muted)">Network diagram</h4><canvas id="ml-nn-net" role="img" aria-label="Diagram of the 2 to H to 1 network with weighted edges" style="width:100%;height:132px;display:block;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line)"></canvas></div>
                <div><h4 style="font-size:12px;color:var(--rr-muted)">Loss curve</h4><canvas id="ml-nn-loss" role="img" aria-label="Training loss over epochs" style="width:100%;height:132px;display:block;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line)"></canvas></div>
              </div>
            </div>
            ${rwCard('neural')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>Some patterns simply cannot be separated by a straight line — XOR (diagonal corners belong together) is the classic example. A hidden layer learns new features that make the problem separable for the output layer.</li>
                <li><b>How it works</b>Inputs (x, y) feed H hidden neurons: hⱼ = activation(bⱼ + w₁ⱼ·x + w₂ⱼ·y). One output neuron combines those hidden signals and squashes the result into a probability with the sigmoid. Backpropagation works out how each weight contributed to the error, and the <b>Adam</b> optimiser takes an adaptive step for every weight. The loss is binary cross-entropy — small when the predicted probability matches the true class.</li>
                <li><b>Tanh or ReLU</b>tanh bends smoothly and suits small problems like XOR. ReLU is cheap and standard in deep networks, but a neuron can get stuck outputting zero (“dead”), especially with a high learning rate.</li>
                <li><b>Where it is used</b>The same building block, repeated and scaled up, powers image recognition, speech models and large language models. Only the size and the amount of data change.</li>
                <li><b>Limitations</b>Small networks can get stuck — for example every point predicted 0.5 while the boundary never moves. Try a new seed, more hidden neurons or a lower learning rate. Deep learning also needs far more data and compute than the models on earlier pages.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-nn-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('neural')}`;
      $('#ml-nn-tasks-host', panel).innerHTML = taskListHTML('neural');
      tab.ui = { tasks: $('#ml-neural-tasks', panel), ds: $('#ml-nn-ds', panel), act: $('#ml-nn-act', panel), hidden: $('#ml-nn-hidden', panel), lr: $('#ml-nn-lr', panel), cls: $('#ml-nn-class', panel), run: $('#ml-nn-run', panel), note: $('#ml-nn-note', panel) };
      c = $('#ml-nn-canvas', panel); netC = $('#ml-nn-net', panel); lossC = $('#ml-nn-loss', panel);
    };
    tab.init = function () { reset(); bind(); };
    function stop() { S.running = false; if (tab.ui) tab.ui.run.textContent = '▶ Train'; syncLoop(); }
    function reset() {
      stop();
      S.pts = gen(S.ds); S.lossHist = [];
      withWasm(e => {
        putF(e, S.pts); e.ml_nn_init(S.pts.length / 3, S.hidden, S.lr, S.act, S.seed);
        S.res = out(e); S.grid = gridSnap(e);
      });
      if (S.res) { S.lossHist.push({ e: 0, loss: S.res.loss }); S.acc = 0; }
      updateUI(); draw(); checkTasks(tab);
    }
    function train(k) {
      if (!wasm || !S.res) return;
      if (S.res.epoch >= 4000) { stop(); return; }
      withWasm(e => { e.ml_nn_train(k); S.res = out(e); S.grid = gridSnap(e); });
      S.lossHist.push({ e: S.res.epoch, loss: S.res.loss });
      if (S.lossHist.length > 500) S.lossHist.splice(0, S.lossHist.length - 500);
      if (S.res.acc >= 0.995 && S.res.loss < 0.03) stop();
      updateUI(); draw(); checkTasks(tab);
    }
    function updateUI() {
      const r = S.res; if (!r || !tab.ui) return;
      setStats('neural', {
        epoch: String(r.epoch), loss: fmt(r.loss, 4), acc: { v: pct(r.acc, 1), c: r.acc >= 0.95 ? 'good' : r.acc >= 0.75 ? 'warn' : '' },
        params: String(r.w1.length + r.b1.length + r.w2.length + 1),
      });
      const note = r.acc >= 0.99 ? '✓ Dataset solved — ' + pct(r.acc, 0) + ' accuracy. Add a few points or switch datasets to see the boundary adapt.' :
        r.acc <= 0.55 && r.epoch > 120 ? '⚠️ Plateau: the network is predicting nearly one class (loss ≈ 0.69). Try a new seed, more hidden units, or tanh.' :
        'Training — ' + r.hidden + ' hidden units (' + (r.act ? 'ReLU' : 'tanh') + '), Adam lr ' + r.lr + ', seed ' + S.seed + '.';
      tab.ui.note.textContent = note;
    }
    function draw() {
      const r = S.res, gr = S.grid; if (!r) return;
      // decision surface + points
      if (c && gr) {
        const f = fitCanvas(c); if (f) {
          const { g, W, H } = f, p = palette(), pad = 14, pw = W - pad * 2, ph = H - pad * 2;
          gridBackdrop(g, pad, pad, pw, ph, p);
          const off = document.createElement('canvas'); off.width = gr.w; off.height = gr.h;
          const og = off.getContext('2d'), img = og.createImageData(gr.w, gr.h);
          const A = hexRGB(p.violet), B = hexRGB(p.orange);
          for (let i = 0; i < gr.w * gr.h; i++) {
            const v = clamp(gr.data[i], 0, 1);
            img.data[i * 4] = A[0] + (B[0] - A[0]) * v; img.data[i * 4 + 1] = A[1] + (B[1] - A[1]) * v; img.data[i * 4 + 2] = A[2] + (B[2] - A[2]) * v; img.data[i * 4 + 3] = 128;
          }
          og.putImageData(img, 0, 0);
          g.drawImage(off, pad, pad, pw, ph);
          for (let i = 0; i < S.pts.length; i += 3) {
            const x = S.pts[i], y = S.pts[i + 1], l = S.pts[i + 2];
            const gx = clamp(Math.floor(x * gr.w), 0, gr.w - 1), gy = clamp(Math.floor(y * gr.h), 0, gr.h - 1);
            const wrong = (gr.data[gy * gr.w + gx] >= 0.5 ? 1 : 0) !== l;
            const px = pad + x * pw, py = pad + y * ph;
            if (wrong) dot(g, px, py, 6.5, null, p.red, 2);
            dot(g, px, py, 4.2, l === 1 ? p.orange : p.violet, rgba(p.panel, 0.95), 1.5);
          }
          g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(pad, pad, pw, ph);
          legend(g, pad + 6, pad + 14, [['class 0', p.violet, 'dot'], ['class 1', p.orange, 'dot'], ['misclassified', p.red, 'ring']], p);
        }
      }
      // network diagram
      if (netC) {
        const f = fitCanvas(netC); if (f) {
          const { g, W, H } = f, p = palette();
          g.fillStyle = p.panel2; g.fillRect(0, 0, W, H);
          const h = r.hidden, colX = [W * 0.16, W * 0.5, W * 0.84];
          const ys = n => { const out = []; for (let i = 0; i < n; i++) out.push(H * (i + 1) / (n + 1)); if (n === 1) out[0] = H / 2; return out; };
          const inY = [H * 0.3, H * 0.7], hidY = ys(h), outY = H / 2;
          const edge = (x1, y1, x2, y2, w) => {
            const a = clamp(Math.abs(w) / 2, 0.12, 1);
            g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
            g.strokeStyle = w >= 0 ? rgba(p.orange, a) : rgba(p.sky, a); g.lineWidth = clamp(Math.abs(w) * 2.2, 0.8, 5); g.stroke();
          };
          for (let j = 0; j < h; j++) for (let i = 0; i < 2; i++) edge(colX[0], inY[i], colX[1], hidY[j], r.w1[j * 2 + i]);
          for (let j = 0; j < h; j++) edge(colX[1], hidY[j], colX[2], outY, r.w2[j]);
          const node = (x, y, col, label) => { dot(g, x, y, 8, col, rgba(p.panel, 0.95), 2); if (label) { g.fillStyle = p.ink; g.font = '700 9px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x + 13, y); } };
          node(colX[0], inY[0], p.violet, 'x'); node(colX[0], inY[1], p.violet, 'y');
          for (let j = 0; j < h; j++) node(colX[1], hidY[j], r.b1[j] >= 0 ? p.orange : p.sky);
          node(colX[2], outY, r.b2 >= 0 ? p.orange : p.sky, 'ŷ');
          g.textAlign = 'left'; g.textBaseline = 'alphabetic';
          g.fillStyle = p.muted; g.font = '600 9.5px ui-monospace, monospace';
          g.fillText('2 → ' + h + ' → 1 · ' + (r.act ? 'ReLU' : 'tanh'), 6, 12);
        }
      }
      // loss curve
      if (lossC) {
        const f = fitCanvas(lossC); if (f) {
          const { g, W, H } = f, p = palette(), padL = 10, padR = 10, padT = 10, padB = 14;
          const pw = W - padL - padR, ph = H - padT - padB;
          g.fillStyle = p.panel2; g.fillRect(0, 0, W, H);
          const hs = S.lossHist;
          if (hs.length > 1) {
            const eMax = Math.max(hs[hs.length - 1].e, 1), lMax = Math.max(...hs.map(q => q.loss), 0.05);
            g.beginPath();
            hs.forEach((q, i) => { const x = padL + q.e / eMax * pw, y = padT + (1 - clamp(q.loss / lMax, 0, 1)) * ph; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
            g.strokeStyle = p.orange; g.lineWidth = 2; g.stroke();
            g.fillStyle = p.muted; g.font = '600 9px ui-monospace, monospace';
            g.fillText('epoch ' + hs[hs.length - 1].e + ' · loss ' + fmt(hs[hs.length - 1].loss, 3), padL + 2, H - 3);
          } else { g.fillStyle = p.muted; g.font = '600 10px ui-monospace, monospace'; g.fillText('train to see the loss curve', padL + 4, H / 2); }
        }
      }
    }
    function hexRGB(hx) {
      const s = String(hx).trim();
      if (s[0] !== '#' || (s.length !== 7 && s.length !== 4)) return [128, 128, 128];
      const n = s.length === 4 ? s.slice(1).split('').map(ch => ch + ch).join('') : s.slice(1);
      return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
    }
    function restartKeepPts() { S.lossHist = []; stop(); withWasm(e => { putF(e, S.pts); e.ml_nn_init(S.pts.length / 3, S.hidden, S.lr, S.act, S.seed); S.res = out(e); S.grid = gridSnap(e); }); if (S.res) S.lossHist.push({ e: 0, loss: S.res.loss }); updateUI(); draw(); checkTasks(tab); }
    function bind() {
      const u = tab.ui;
      u.ds.addEventListener('change', () => { S.ds = u.ds.value; reset(); });
      u.act.addEventListener('click', ev => { const b = ev.target.closest('button[data-act]'); if (!b) return; S.act = +b.getAttribute('data-act'); $$('button', u.act).forEach(x => x.classList.toggle('active', x === b)); restartKeepPts(); });
      u.hidden.addEventListener('input', () => { S.hidden = clamp(+u.hidden.value, 1, 8); $('#ml-nn-hv').textContent = S.hidden; });
      u.hidden.addEventListener('change', restartKeepPts);
      u.lr.addEventListener('change', () => { S.lr = +u.lr.value; restartKeepPts(); });
      u.cls.addEventListener('click', ev => { const b = ev.target.closest('button[data-cls]'); if (!b) return; S.addClass = +b.getAttribute('data-cls'); $$('button', u.cls).forEach(x => x.classList.toggle('active', x === b)); });
      u.run.addEventListener('click', () => {
        if (S.running) { stop(); return; }
        if (!S.res) return;
        if (reducedMotion()) { train(100); return; }
        S.running = true; u.run.textContent = '⏸ Pause'; syncLoop();
      });
      $('#ml-nn-step20').addEventListener('click', () => { stop(); train(20); });
      $('#ml-nn-step100').addEventListener('click', () => { stop(); train(100); });
      $('#ml-nn-reset').addEventListener('click', restartKeepPts);
      $('#ml-nn-seed').addEventListener('click', () => { S.seed = S.seed >= 97 ? 3 : S.seed + 17; restartKeepPts(); });
      c.addEventListener('click', ev => {
        const count = S.pts.length / 3; if (count >= 300) { toast('Point limit reached (300).'); return; }
        const q = canvasPos(c, ev), cr = c.getBoundingClientRect();
        const x = (q.x * cr.width - 14) / (cr.width - 28), y = (q.y * cr.height - 14) / (cr.height - 28);
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        S.pts.push(x, y, S.addClass); restartKeepPts();
      });
    }
    tab.activate = function () { draw(); };
    tab.looping = function () { return S.running; };
    let acc = 0;
    tab.tick = function (dt) { acc += dt; if (acc < 45) return; acc = 0; if (S.running) train(10); };
    tab.stop = stop;
    tab.snap = function () { const r = S.res || {}; return { ds: S.ds, epoch: r.epoch || 0, loss: r.loss, acc: r.acc || 0, hidden: S.hidden, act: S.act, seed: S.seed }; };
    tab.tasks = [
      { id: 'nn-xor', label: '<b>XOR:</b> reach 95% accuracy or better on the XOR quadrants data (tanh, 4 hidden neurons and learning rate 0.08 gets there in about 200 epochs).', test: s => s.ds === 'xor' && s.acc >= 0.95 },
      { id: 'nn-circles', label: '<b>Circles:</b> reach 90% accuracy or better on the Circles data.', test: s => s.ds === 'circles' && s.acc >= 0.90 },
      { id: 'nn-moons', label: '<b>Moons:</b> reach 90% accuracy or better on the Two moons data.', test: s => s.ds === 'moons' && s.acc >= 0.90 },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 6 — SPAM FILTER (multinomial Naive Bayes)
     ====================================================================== */
  function makeSpam() {
    const DEFAULT_CORPUS = [
      '0\tproject meeting tomorrow at ten in the lab',
      '0\tplease review the design document before class',
      '0\tlunch with the team after the seminar',
      '0\tare you free for a quick call this evening',
      '0\tthe lecture notes are uploaded to the portal',
      '0\tcan you send the slides from today session',
      '0\treminder the assignment deadline is friday',
      '0\tgreat job on the demo everyone enjoyed it',
      '1\twin a free lottery prize claim cash now',
      '1\turgent winner claim your free bonus cash today',
      '1\tcongratulations you won a free lottery ticket',
      '1\tclaim cash prize now limited offer',
      '1\tfree entry win big cash rewards',
      '1\turgent limited offer claim your prize today',
      '1\tcash bonus winner selected claim now',
      '1\twin big cash prizes free entry today',
    ].join('\n');
    const DEFAULT_MSG = 'Win a free lottery prize now!';
    const tok = s => String(s).toLowerCase().split(/[^a-z0-9']+/).filter(Boolean);
    const DEFAULT_VOCAB = new Set(DEFAULT_CORPUS.split('\n').flatMap(l => tok(l.split('\t').slice(1).join(' '))));
    const S = { model: null, pred: null, trainedOnce: false, learnedWord: null, flaggedCustom: false, everSpam: false, everHam: false, msg: DEFAULT_MSG };
    const tab = { id: 'spam', tasks: [] };

    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('spam')} Spam Filter — how a computer reads your email</h3>
          <p>Train a real spam detector on a small set of labelled messages, then look inside its head: every word gets a score for or against spam. Add your own message — or even invent a brand-new spam word — and watch the verdict change.</p></div>
        ${simpleBox([
          ['In simple words', 'The computer reads examples marked “spam” and “not spam” and keeps a score for every word. Words seen mostly in spam (“prize”, “cash”) get a spam score; words seen mostly in normal messages (“meeting”, “slides”) get the opposite. To judge a new message it adds up the scores of its words: positive total means spam, negative means normal.'],
          ['How to read the picture', 'Each bar in the middle is one word’s vote. Bars pointing right push the message toward spam; bars pointing left pull it toward normal. The meter and p(spam) show the final confidence. The clearest lesson: the model only knows words you taught it — add a new word and it has no opinion until you retrain.'],
          ['Try this first', 'Press <b>Retrain model</b>, then click <b>Spam: lottery</b> and <b>Ham: meeting</b> to watch the verdict flip. When you feel brave, add the line <code>1&lt;TAB&gt;crypto giveaway claim now</code> to the training box, retrain, and try <b>New word: crypto</b>.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card">
              <h4>1 · Show it examples <span class="ml-badge info" id="ml-spam-model-info" style="margin-left:6px">not trained</span></h4>
              <p>One message per line: <code>0&lt;TAB&gt;message</code> = normal mail (ham), <code>1&lt;TAB&gt;message</code> = spam. Edit the examples, add your own lines (try a brand-new spam word like <b>crypto</b> or <b>giveaway</b>) and press Retrain.</p>
              <label class="ml-field" style="margin-bottom:8px"><span>Labelled training data</span>
                <textarea id="ml-spam-corpus" rows="9" spellcheck="false" aria-label="Training corpus, label tab text per line"></textarea></label>
              <div class="ml-row">
                <button class="ml-btn ml-primary" id="ml-spam-train">⚙ Retrain model</button>
                <button class="ml-btn" id="ml-spam-reset">↺ Reset default corpus</button>
              </div>
              <h4 style="margin-top:12px;font-size:12px;color:var(--rr-muted)">What the model learned (each word’s vote)</h4>
              <div class="ml-chips" id="ml-spam-weights"><span class="ml-chip">Train to see weights</span></div>
            </div>
            <div class="ml-card">
              <h4>2 · Try a message</h4>
              <div class="ml-row" id="ml-spam-presets" style="margin-bottom:8px">
                <button class="ml-btn" data-msg="Win a free lottery prize now!">Spam: lottery</button>
                <button class="ml-btn" data-msg="Project meeting tomorrow at ten in the lab">Ham: meeting</button>
                <button class="ml-btn" data-msg="Claim your urgent cash bonus">Spam: urgent bonus</button>
                <button class="ml-btn" data-msg="Crypto giveaway win free bitcoin now">New word: crypto</button>
              </div>
              <label class="ml-field"><span>Message to classify</span>
                <textarea id="ml-spam-msg" rows="2" spellcheck="false" aria-label="Message to classify" style="min-height:64px">${esc(DEFAULT_MSG)}</textarea></label>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>The verdict</h4>
              <div class="ml-row" style="margin-bottom:8px"><span class="ml-badge info" id="ml-spam-badge">—</span><b id="ml-spam-pspam" style="font:700 15px var(--rr-font-mono)">p(spam) = —</b></div>
              <div class="ml-meter" aria-hidden="true"><i id="ml-spam-meter"></i></div>
              <div class="ml-stats" style="margin-top:10px">
                <div class="ml-stat"><small>total score (logit)</small><b data-stat="logit">—</b></div>
                <div class="ml-stat"><small>words</small><b data-stat="tok">—</b></div>
                <div class="ml-stat"><small>recognised</small><b data-stat="known">—</b></div>
                <div class="ml-stat"><small>never seen</small><b data-stat="unknown">—</b></div>
              </div>
              <h4 style="margin-top:12px;font-size:12px;color:var(--rr-muted)">How each word voted (spam ← → normal)</h4>
              <div class="ml-contr" id="ml-spam-tokens"><span class="ml-chip">No tokens yet</span></div>
              <div class="ml-note" id="ml-spam-note" style="margin-top:10px">Loading…</div>
            </div>
            ${rwCard('spam')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>Spam changes every day, so hand-written rules (“block anyone saying lottery”) quickly break. A model that learns word weights from labelled examples adapts with you — and the same trick sorts sentiment, language and topics.</li>
                <li><b>Bayes’ rule in plain words</b>P(spam | words) ∝ P(spam) × P(word 1 | spam) × P(word 2 | spam) × … . Each word contributes the log of how much more likely it is in spam than in normal mail. The logit is the running total of those contributions: positive leans spam, negative leans normal. “Naive” means it simply pretends words appear independently of each other.</li>
                <li><b>Why logs and smoothing</b>Multiplying hundreds of small probabilities underflows to zero, so we add log-probabilities instead — exact and fast. A small smoothing count (add-α) stops a word that never appeared in training from wiping out a whole class.</li>
                <li><b>Where it is used</b>Email and SMS spam filters, sentiment analysis, language detection, routing support tickets — and as a quick, hard-to-beat baseline for any text problem.</li>
                <li><b>Limits</b>It ignores word order and negation (“not bad” counts like “bad”), and its probabilities are over-confident. The raw score shown is not a perfectly calibrated chance; real systems tune a cut-off.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-spam-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('spam')}`;
      $('#ml-spam-tasks-host', panel).innerHTML = taskListHTML('spam');
      tab.ui = {
        tasks: $('#ml-spam-tasks', panel), corpus: $('#ml-spam-corpus', panel), msg: $('#ml-spam-msg', panel),
        weights: $('#ml-spam-weights', panel), tokens: $('#ml-spam-tokens', panel), badge: $('#ml-spam-badge', panel),
        pspam: $('#ml-spam-pspam', panel), meter: $('#ml-spam-meter', panel), info: $('#ml-spam-model-info', panel), note: $('#ml-spam-note', panel),
      };
      tab.ui.corpus.value = DEFAULT_CORPUS;
    };
    tab.init = function () { retrain(false); predict(); bind(); };
    function retrain(byUser) {
      const text = tab.ui.corpus.value.slice(0, 59000);
      if (!text.trim()) { toast('Corpus is empty — add at least one "0<TAB>text" or "1<TAB>text" line.'); return; }
      const len = putT(wasm, text);
      withWasm(e => { e.ml_nb_train(len); S.model = out(e); });
      if (!S.model || S.model.vocab === 0) { toast('No valid training lines. Use "0<TAB>message" for ham and "1<TAB>message" for spam.'); return; }
      if (byUser) S.trainedOnce = true;
      // did the student teach a brand-new spam word? (scan the raw corpus, not just top weights)
      const fresh = [];
      for (const line of text.split(/\r?\n/)) {
        const ti = line.indexOf('\t'); if (ti < 0) continue;
        if (line.slice(0, ti).trim() !== '1') continue;
        for (const w of tok(line.slice(ti + 1))) if (!DEFAULT_VOCAB.has(w)) fresh.push(w);
      }
      S.learnedWord = fresh[0] || null;
      tab.ui.info.textContent = S.model.hamDocs + ' ham · ' + S.model.spamDocs + ' spam · ' + S.model.vocab + ' words';
      renderWeights(); predict();
    }
    function renderWeights() {
      const host = tab.ui.weights; host.textContent = '';
      const m = S.model; if (!m) return;
      const add = (list, cls) => (list || []).slice(0, 10).forEach(x => {
        const c = document.createElement('span'); c.className = 'ml-chip ' + cls;
        const b = document.createElement('b'); b.textContent = x.w; c.appendChild(b);
        const sm = document.createElement('small'); sm.textContent = (x.s > 0 ? '+' : '') + fmt(x.s, 2); c.appendChild(sm);
        host.appendChild(c);
      });
      add(m.topSpam, 'pos'); add(m.topHam, 'neg');
      if (!host.children.length) { const c = document.createElement('span'); c.className = 'ml-chip'; c.textContent = 'No words yet'; host.appendChild(c); }
    }
    function predict() {
      const msg = tab.ui.msg.value.slice(0, 4000);
      S.msg = msg;
      const len = putT(wasm, msg);
      withWasm(e => { e.ml_nb_predict(len); S.pred = out(e); });
      const r = S.pred; if (!r) return;
      const spam = r.label === 1;
      if (spam) S.everSpam = true; else S.everHam = true;
      if (S.learnedWord && spam && r.pSpam >= 0.8 && tok(msg).includes(S.learnedWord)) S.flaggedCustom = true;
      tab.ui.badge.className = 'ml-badge ' + (spam ? 'spam' : 'ham');
      tab.ui.badge.textContent = spam ? 'SPAM' : 'HAM';
      tab.ui.pspam.textContent = 'p(spam) = ' + fmt(r.pSpam, 3);
      tab.ui.meter.style.width = clamp(r.pSpam * 100, 0, 100) + '%';
      setStats('spam', { logit: fmt(r.logit, 2), tok: String(r.tokenCount), known: String(r.known), unknown: String(r.unknown) });
      // contributions
      const host = tab.ui.tokens; host.textContent = '';
      const toks = r.tokens || [];
      if (!toks.length) {
        const s = document.createElement('span'); s.className = 'ml-chip';
        s.textContent = r.unknown ? 'No known words — prediction falls back to the prior (p = 0.5).' : 'Type a message with known words.';
        host.appendChild(s);
      } else {
        const mx = Math.max(...toks.map(t => Math.abs(t.weight)), 1e-9);
        toks.slice(0, 12).forEach(t => {
          const row = document.createElement('div'); row.className = 'ml-contr-row';
          const w = document.createElement('span'); w.className = 'ml-word'; w.textContent = t.w + (t.count > 1 ? ' ×' + t.count : '');
          const track = document.createElement('div'); track.className = 'ml-contr-track';
          const bar = document.createElement('div'); bar.className = 'ml-contr-bar ' + (t.weight >= 0 ? 'pos' : 'neg');
          bar.style.width = clamp(Math.abs(t.weight) / mx * 50, 1.5, 50) + '%';
          track.appendChild(bar);
          const n = document.createElement('span'); n.className = 'ml-num'; n.textContent = (t.weight > 0 ? '+' : '') + fmt(t.weight, 2);
          row.append(w, track, n); host.appendChild(row);
        });
      }
      const unknownNote = r.known === 0 && r.tokenCount > 0 ? 'All words were unseen during training (“unknown”), so the model falls back to the class prior.' :
        'Tokenization: lowercase, split on non-alphanumeric. Weights are log P(w|spam) − log P(w|ham) with Laplace smoothing.';
      tab.ui.note.textContent = unknownNote;
      checkTasks(tab);
    }
    function bind() {
      const u = tab.ui;
      $('#ml-spam-train').addEventListener('click', () => retrain(true));
      $('#ml-spam-reset').addEventListener('click', () => { u.corpus.value = DEFAULT_CORPUS; retrain(false); });
      let timer = null;
      u.msg.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(predict, 90); });
      $('#ml-spam-presets').addEventListener('click', ev => {
        const b = ev.target.closest('button[data-msg]'); if (!b) return;
        u.msg.value = b.getAttribute('data-msg'); predict();
      });
    }
    tab.activate = function () { };
    tab.snap = function () {
      const r = S.pred || {};
      return { trainedOnce: S.trainedOnce, label: r.label, pSpam: r.pSpam, everSpam: S.everSpam, everHam: S.everHam, learnedWord: S.learnedWord, flaggedCustom: S.flaggedCustom };
    };
    tab.tasks = [
      { id: 'spam-retrain', label: '<b>Train it:</b> press “Retrain model” to rebuild the detector from the labelled messages.', test: s => s.trainedOnce === true },
      { id: 'spam-spam', label: '<b>Catch spam:</b> get a message classified as spam with p(spam) above 0.90.', test: s => s.label === 1 && s.pSpam > 0.90 },
      { id: 'spam-ham', label: '<b>Let a normal message through:</b> get a message classified as not spam with p(spam) below 0.10.', test: s => s.label === 0 && s.pSpam < 0.10 },
      { id: 'spam-word', label: '<b>Teach a new word:</b> add a spam training line containing a brand-new word (for example <code>1&lt;TAB&gt;crypto giveaway claim now</code>), retrain, then classify a message containing that word as spam.', test: s => !!s.learnedWord && s.flaggedCustom === true },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 7 — FRAUD / ANOMALY DETECTION
     ====================================================================== */
  function makeAnomaly() {
    const N = 160;
    const S = { seed: 2026, thresh: 0.8, data: null, ev: null, reveal: true, streaming: false, streamed: [], streamCursor: 0, streamAcc: 0, everAlerts: false };
    let c = null;
    const tab = { id: 'anomaly', tasks: [] };

    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('anomaly')} Fraud / Anomaly — catching unusual transactions</h3>
          <p>Fraud is rare and always changing, so instead of learning what fraud looks like, a detector learns what normal looks like and flags whatever stands out. You choose how suspicious a transaction must be to trigger an alert — and live with the trade-off.</p></div>
        ${simpleBox([
          ['In simple words', 'A bank cannot check every purchase, so it builds a shortlist of odd-looking ones for a human to inspect. Lower the bar for “odd” and you catch nearly every fraud — but you also stop a lot of innocent customers. Raise the bar and investigations are more efficient, but some fraud slips through. There is no perfect setting; you pick the balance.'],
          ['How to read the picture', 'Every dot is a transaction: further right means a later hour of the day, higher up means a larger amount. Yellow diamonds are real fraud (when labels are shown); red rings are whatever your current threshold would flag. The meters show <b>precision</b> (alerts that were real fraud), <b>recall</b> (share of all fraud caught) and <b>F1</b> (their balance).'],
          ['Try this first', 'Start at threshold 0.80, then drag it left and right and watch precision and recall move in opposite directions. Try to find a threshold where recall is at least 0.80 and precision at least 0.60 at the same time — then press <b>Stream alerts</b> to see the queue arrive.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card ml-flush">
              <div class="ml-canvas-wrap ml-wide"><canvas id="ml-an-canvas" role="img" aria-label="Scatter plot of transactions by hour and log amount, with flagged anomalies ringed"></canvas></div>
              <p class="ml-canvas-hint" style="padding:0 4px">Left to right = hour of day (0–24); bottom to top = transaction amount on a log scale. ◆ = real fraud (when labels are shown), red ring = flagged by the current threshold.</p>
            </div>
            <div class="ml-card">
              <h4>How suspicious must a transaction be?</h4>
              <div class="ml-row" style="margin-bottom:6px">
                <label class="ml-field" style="flex:1 1 200px"><span>Flag transactions scoring at least <b id="ml-an-tv">0.80</b></span>
                  <input type="range" id="ml-an-thresh" min="0" max="4" step="0.05" value="0.8"></label>
              </div>
              <div class="ml-row">
                <button class="ml-btn" id="ml-an-new">🎲 New transaction batch</button>
                <button class="ml-btn" id="ml-an-reveal">👁 Hide true labels</button>
                <button class="ml-btn ml-primary" id="ml-an-stream">▶ Stream alerts</button>
              </div>
            </div>
            <div class="ml-card">
              <h4>Alert stream <span class="ml-chip" id="ml-an-streamcount">0 shown</span></h4>
              <ul class="ml-list" id="ml-an-feed"><li><span>Press “Stream alerts” to watch flagged transactions arrive in time order.</span></li></ul>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card"><h4>How the alerts score against the truth</h4>
              <div class="ml-stats">
                <div class="ml-stat"><small>precision (alerts right)</small><b data-stat="precision">—</b></div>
                <div class="ml-stat"><small>recall (fraud caught)</small><b data-stat="recall">—</b></div>
                <div class="ml-stat"><small>F1 (balance)</small><b data-stat="f1">—</b></div>
                <div class="ml-stat"><small>flagged alerts</small><b data-stat="flagged">—</b></div>
              </div>
              <div style="margin-top:10px;display:grid;gap:6px;font:600 11px var(--rr-font-mono);color:var(--rr-muted)">
                <div>precision <div class="ml-meter"><i id="ml-an-pbar"></i></div></div>
                <div>recall <div class="ml-meter"><i id="ml-an-rbar"></i></div></div>
                <div>F1 <div class="ml-meter"><i id="ml-an-fbar"></i></div></div>
              </div>
              <table class="ml-conf" style="margin-top:10px" aria-label="Anomaly confusion matrix">
                <thead><tr><th></th><th>flagged</th><th>not flagged</th></tr></thead>
                <tbody><tr><th>fraud</th><td class="ok" data-stat="tp">—</td><td class="bad" data-stat="fn">—</td></tr>
                <tr><th>legit</th><td class="bad" data-stat="fp">—</td><td class="ok" data-stat="tn">—</td></tr></tbody>
              </table>
              <div class="ml-note" id="ml-an-note" style="margin-top:10px">Loading…</div>
            </div>
            ${rwCard('anomaly')}
            <div class="ml-card"><h4>The idea in plain words</h4>
              <ul class="ml-explain">
                <li><b>Why it exists</b>There are very few confirmed frauds to learn from, and criminals adapt as soon as a rule is published. Flagging unusual behaviour for human review works even when examples of fraud are scarce.</li>
                <li><b>How the score is made</b>Rust gives each transaction an anomaly score by comparing it with a model of normal spending: how far its log-amount sits from typical values, whether the hour is unusual, and round-amount clues. You choose a threshold τ; any transaction scoring at or above τ raises an alert.</li>
                <li><b>Precision vs recall</b>Recall = fraud caught ÷ all fraud — did we miss anything? Precision = alerts that were real fraud ÷ all alerts — how much of the queue is worth investigating? Lowering the threshold raises recall and lowers precision; raising it does the reverse. F1 combines the two into one number.</li>
                <li><b>Where it is used</b>Credit-card fraud, account takeover, faulty manufacturing sensors, network intrusion detection, and quality checks in hospitals and factories.</li>
                <li><b>Limitations</b>Labels arrive late or not at all, and fraudsters adapt to whatever the detector looks for. Real teams combine rules, models and human reviewers — and watch the alert queue so investigators do not burn out on false alarms.</li>
              </ul>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-an-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('anomaly')}`;
      $('#ml-an-tasks-host', panel).innerHTML = taskListHTML('anomaly');
      tab.ui = {
        tasks: $('#ml-anomaly-tasks', panel), thresh: $('#ml-an-thresh', panel), reveal: $('#ml-an-reveal', panel), stream: $('#ml-an-stream', panel),
        feed: $('#ml-an-feed', panel), streamcount: $('#ml-an-streamcount', panel), note: $('#ml-an-note', panel),
      };
      c = $('#ml-an-canvas', panel);
    };
    tab.init = function () { newBatch(true); bind(); };
    function newBatch(first) {
      stopStream();
      withWasm(e => { e.ml_anom_new(S.seed, N); S.data = out(e); e.ml_anom_eval(S.thresh); S.ev = out(e); });
      S.streamed = []; S.streamCursor = 0;
      renderFeed(); updateUI(); draw(); checkTasks(tab);
    }
    function evaluate() {
      if (!wasm || !S.data) return;
      withWasm(e => { e.ml_anom_eval(S.thresh); S.ev = out(e); });
      resetStream(); updateUI(); draw(); checkTasks(tab);
    }
    function resetStream() { stopStream(); S.streamed = []; S.streamCursor = 0; renderFeed(); }
    function stopStream() { S.streaming = false; if (tab.ui) tab.ui.stream.textContent = '▶ Stream alerts'; syncLoop(); }
    function flaggedList() {
      if (!S.data) return [];
      return S.data.tx.filter(t => t[3] >= S.thresh).sort((a, b) => a[1] - b[1] || b[3] - a[3]);
    }
    function pushAlert(t) {
      S.streamed.push(t);
      const li = document.createElement('li');
      if (t[2] === 1) li.className = 'alert';
      const s1 = document.createElement('span'); s1.textContent = 'Day ' + (1 + Math.floor(S.streamed.length / 9)) + ' · ' + String(Math.floor(t[1])).padStart(2, '0') + ':' + String(Math.floor((t[1] % 1) * 60)).padStart(2, '0') + ' · $' + Math.round(t[0]).toLocaleString();
      const b = document.createElement('b'); b.textContent = 'score ' + fmt(t[3], 2) + (t[2] === 1 ? ' · FRAUD' : ' · legit');
      li.append(s1, b);
      if (S.streamed.length === 1) tab.ui.feed.textContent = '';
      tab.ui.feed.appendChild(li);
      tab.ui.feed.scrollTop = tab.ui.feed.scrollHeight;
      tab.ui.streamcount.textContent = S.streamed.length + ' shown';
      S.everAlerts = S.streamed.length > 0;
    }
    function startStream() {
      if (S.streaming) { stopStream(); return; }
      const list = flaggedList();
      if (!list.length) { toast('No transactions pass this threshold — lower it to get alerts.'); return; }
      if (reducedMotion()) {
        // Reduced motion: show the alerts at once instead of animating.
        resetStream();
        list.slice(0, 12).forEach(pushAlert);
        checkTasks(tab); return;
      }
      if (S.streamCursor >= list.length) { S.streamed = []; S.streamCursor = 0; renderFeed(); tab.ui.feed.textContent = ''; }
      S.streaming = true; tab.ui.stream.textContent = '⏸ Stop stream'; syncLoop();
    }
    function renderFeed() {
      if (!tab.ui) return;
      tab.ui.streamcount.textContent = S.streamed.length + ' shown';
      if (!S.streamed.length) tab.ui.feed.innerHTML = '<li><span>Press “Stream alerts” to watch flagged transactions arrive in time order.</span></li>';
    }
    function updateUI() {
      const e = S.ev, d = S.data; if (!e || !tab.ui) return;
      setStats('anomaly', {
        precision: { v: fmt(e.precision, 3), c: e.precision >= 0.6 ? 'good' : e.precision < 0.35 ? 'bad' : 'warn' },
        recall: { v: fmt(e.recall, 3), c: e.recall >= 0.8 ? 'good' : e.recall < 0.5 ? 'bad' : 'warn' },
        f1: fmt(e.f1, 3), flagged: String(e.flagged), tp: String(e.tp), fp: String(e.fp), tn: String(e.tn), fn: String(e.fn),
      });
      $('#ml-an-tv').textContent = fmt(S.thresh, 2);
      $('#ml-an-pbar').style.width = clamp(e.precision * 100, 0, 100) + '%';
      $('#ml-an-rbar').style.width = clamp(e.recall * 100, 0, 100) + '%';
      $('#ml-an-fbar').style.width = clamp(e.f1 * 100, 0, 100) + '%';
      tab.ui.note.textContent = 'Threshold ' + fmt(S.thresh, 2) + ' flags ' + e.flagged + ' of ' + d.n + ' transactions (' + d.fraudTotal + ' real fraud, ' + d.legitTotal + ' legit). ' +
        (e.recall >= 0.8 && e.precision >= 0.6 ? 'Nice balance: most fraud caught with few false alarms.' :
          e.precision < 0.5 ? 'Lots of false alarms — investigators waste time on legit customers. Raise the threshold.' :
          e.recall < 0.6 ? 'Missing too much fraud. Lower the threshold.' : 'Watch how precision and recall move in opposite directions.');
    }
    function draw() {
      if (!c || !S.data) return;
      const f = fitCanvas(c); if (!f) return;
      const { g, W, H } = f, p = palette(), tx = S.data.tx;
      const pad = 30, pw = W - pad * 2, ph = H - pad * 2;
      gridBackdrop(g, pad, pad, pw, ph, p);
      let ymax = 0; for (const t of tx) ymax = Math.max(ymax, Math.log10(t[0] + 1));
      ymax = Math.ceil(ymax * 2) / 2 + 0.25;
      const X = h => pad + clamp(h, 0, 24) / 24 * pw, Y = amt => pad + (1 - clamp(Math.log10(amt + 1) / ymax, 0, 1)) * ph;
      g.save(); g.beginPath(); g.rect(pad, pad, pw, ph); g.clip();
      for (const t of tx) {
        const x = X(t[1]), y = Y(t[0]), flagged = t[3] >= S.thresh;
        if (flagged) { g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.strokeStyle = p.red; g.lineWidth = 2; g.stroke(); }
        if (t[2] === 1 && S.reveal) {
          g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = p.amber; g.fillRect(-4, -4, 8, 8); g.strokeStyle = rgba(p.panel, 0.9); g.lineWidth = 1.2; g.strokeRect(-4, -4, 8, 8); g.restore();
        } else {
          dot(g, x, y, flagged ? 3.4 : 3, t[2] === 1 ? p.amber : rgba(p.sky, 0.7));
        }
      }
      g.restore();
      g.strokeStyle = p.line2; g.lineWidth = 1; g.strokeRect(pad, pad, pw, ph);
      g.fillStyle = p.muted; g.font = '600 11px ui-monospace, Menlo, monospace';
      for (let h = 0; h <= 24; h += 6) g.fillText(h + 'h', X(h) - 6, H - 8);
      g.save(); g.translate(12, pad + 52); g.rotate(-Math.PI / 2); g.fillText('log₁₀(amount + 1)', 0, 0); g.restore();
      legend(g, pad + 6, pad + 14, [['legit', p.sky, 'dot'], ['true fraud', p.amber, 'dot'], ['flagged ≥ τ', p.red, 'ring']], p);
    }
    function bind() {
      const u = tab.ui;
      u.thresh.addEventListener('input', () => { S.thresh = clamp(+u.thresh.value, 0, 4); evaluate(); });
      $('#ml-an-new').addEventListener('click', () => { S.seed = S.seed >= 99991 ? 2026 : S.seed + 37; newBatch(); });
      u.reveal.addEventListener('click', () => { S.reveal = !S.reveal; u.reveal.textContent = S.reveal ? '👁 Hide true labels' : '👁 Show true labels'; draw(); });
      u.stream.addEventListener('click', startStream);
    }
    tab.activate = function () { draw(); };
    tab.looping = function () { return S.streaming; };
    tab.tick = function (dt) {
      if (!S.streaming) return;
      S.streamAcc += dt; if (S.streamAcc < 420) return; S.streamAcc = 0;
      const list = flaggedList();
      if (S.streamCursor >= list.length || S.streamed.length >= 30) { stopStream(); checkTasks(tab); return; }
      pushAlert(list[S.streamCursor++]);
      checkTasks(tab);
    };
    tab.stop = stopStream;
    tab.snap = function () {
      const e = S.ev || {};
      return { threshold: S.thresh, precision: e.precision, recall: e.recall, f1: e.f1, fp: e.fp, flagged: e.flagged, everAlerts: S.everAlerts, streamed: S.streamed.length };
    };
    tab.tasks = [
      { id: 'anom-pr', label: '<b>Find a balance:</b> choose a threshold where recall is at least 0.80 and precision is at least 0.60 at the same time.', test: s => s.recall >= 0.80 && s.precision >= 0.60 },
      { id: 'anom-fp', label: '<b>Protect innocent customers:</b> get false alarms down to 8 or fewer while still catching at least half the fraud (recall ≥ 0.50).', test: s => s.fp <= 8 && s.recall >= 0.50 },
      { id: 'anom-alerts', label: '<b>Work the queue:</b> press “Stream alerts” and watch at least one flagged transaction arrive in the feed.', test: s => s.everAlerts === true },
    ];
    return tab;
  }

  /* ======================================================================
     TAB 8 — CHOOSE AN ALGORITHM (wizard + atlas + specification)
     ====================================================================== */
  const ALGOS = [
    { id: 0, name: 'Linear Regression', cat: 'Regression', what: 'Fits a straight line (or hyperplane) by least squares.', good: 'Predicting a number when inputs relate roughly linearly. Fast and explainable.', watch: 'Outliers drag the line; cannot bend around curves.', start: 'Plot y against x, check residuals for a pattern.' },
    { id: 1, name: 'Ridge / Lasso', cat: 'Regression', what: 'Linear regression with a penalty on coefficient size (L2 Ridge / L1 Lasso).', good: 'Many correlated features, or when you want to prevent overfitting with limited data.', watch: 'Features must be scaled, and λ must be tuned with cross-validation.', start: 'Standardise features, try λ from 0.001 to 10 on a validation split.' },
    { id: 2, name: 'Logistic Regression', cat: 'Classification', what: 'Linear decision boundary; outputs a probability with the sigmoid.', good: 'Binary or multiclass problems that are roughly linearly separable; interpretable baseline.', watch: 'Needs nonlinear features or boundaries for complex data.', start: 'Check class balance, fit, then read feature weights as log-odds.' },
    { id: 3, name: 'Decision Tree', cat: 'Classification', what: 'Repeatedly splits the data on one feature at a time to make pure leaves.', good: 'Small, explainable rules; mixed feature types; non-linear boundaries.', watch: 'Deep trees memorise noise; prune or cap depth and min leaf size.', start: 'Limit depth to 3–5 and inspect the top splits.' },
    { id: 4, name: 'Random Forest', cat: 'Ensemble', what: 'Many trees trained on bootstrap samples with random feature subsets; majority vote.', good: 'Strong tabular default, robust to noise and outliers, little tuning.', watch: 'Large models are heavy to serialise; less transparent than one tree.', start: 'Start with 100–300 trees, tune max depth.' },
    { id: 5, name: 'Gradient Boosting', cat: 'Ensemble', what: 'Adds trees sequentially, each fitting the previous ensemble’s errors.', good: 'Top accuracy on tabular data; handles mixed features well.', watch: 'Easy to overfit and slower to train; needs a learning-rate/shallow-tree budget.', start: 'Shallow trees (depth 3–6), low learning rate, early stopping on validation.' },
    { id: 6, name: 'SVM (RBF)', cat: 'Classification', what: 'Finds the widest-margin boundary; the RBF kernel bends it around complex data.', good: 'Small-to-medium datasets with clear margins, text or numeric features.', watch: 'Kernel methods scale poorly (O(n²)); sensitive to feature scaling.', start: 'Standardise features, grid-search C and γ.' },
    { id: 7, name: 'k-Nearest Neighbours', cat: 'Classification', what: 'Predicts by majority vote of the k closest training points.', good: 'Simple baseline, tiny datasets or streaming data with no training step.', watch: 'Slow at prediction, sensitive to scaling and irrelevant features.', start: 'Scale features and test k = 3, 5, 7 with leave-one-out.' },
    { id: 8, name: 'Naive Bayes', cat: 'Classification', what: 'Applies Bayes’ rule assuming features are independent (multinomial / Gaussian variants).', good: 'Text classification, spam, sentiment; tiny data and very fast inference.', watch: 'Independence assumption makes probabilities over-confident; ignores word order.', start: 'Train on token counts and inspect top log-odds words.' },
    { id: 9, name: 'k-Means', cat: 'Clustering', what: 'Alternates assigning points to the nearest centroid and moving centroids to cluster means.', good: 'Fast, crisp clusters when groups are roughly round and similarly sized.', watch: 'You must pick k; assumes isotropic blobs; sensitive to scaling and outliers.', start: 'Plot inertia against k and inspect cluster profiles.' },
    { id: 10, name: 'Hierarchical Clustering', cat: 'Clustering', what: 'Repeatedly merges the closest clusters, producing a dendrogram.', good: 'Small datasets where you want to see nested structure without fixing k up front.', watch: 'Quadratic memory/time; early merges cannot be undone.', start: 'Try average/complete linkage and cut the dendrogram where it jumps.' },
    { id: 11, name: 'DBSCAN', cat: 'Clustering', what: 'Groups dense regions (core points within ε) and labels isolated points as noise.', good: 'Arbitrary shapes, clusters of different sizes, and built-in outlier detection.', watch: 'Struggles when density varies widely; ε is hard to pick in high dimensions.', start: 'Use a k-distance plot to choose ε, keep minPts around 2·dimensions.' },
    { id: 12, name: 'PCA', cat: 'Dimensionality', what: 'Rotates the data onto orthogonal directions that capture the most variance.', good: 'Compressing many correlated numeric features, visualising high-dimensional data, denoising.', watch: 'Linear, unsupervised — the dropped directions may still matter for prediction.', start: 'Standardise features, keep components explaining 90–95% of variance.' },
    { id: 13, name: 'Autoencoder', cat: 'Deep Learning', what: 'A neural network trained to compress its input through a narrow bottleneck and reconstruct it.', good: 'Non-linear compression, anomaly detection, denoising images or audio.', watch: 'Needs plenty of data and tuning; bottleneck size controls what is kept.', start: 'Symmetric encoder/decoder, MSE reconstruction loss, watch validation loss.' },
    { id: 14, name: 'MLP', cat: 'Deep Learning', what: 'Fully connected layers with non-linear activations trained by backpropagation.', good: 'Tabular classification/regression with complex interactions, small images, merged features.', watch: 'No spatial or sequential structure built in; can overfit small data.', start: 'One or two hidden layers, ReLU/tanh, dropout, early stopping.' },
    { id: 15, name: 'CNN', cat: 'Deep Learning', what: 'Convolutional filters share weights across an image/spectrogram to detect local patterns.', good: 'Images, X-rays, audio spectrograms — the standard for visual tasks.', watch: 'Data-hungry; large compute; weak on tabular data.', start: 'Start from a pretrained backbone, then fine-tune a small head.' },
    { id: 16, name: 'RNN / LSTM', cat: 'Deep Learning', what: 'Recurrent cells carry a hidden state across time steps; LSTMs gate what to remember.', good: 'Sensor streams, speech, classic sequence prediction with moderate length.', watch: 'Slow to train and forgets long contexts; Transformers dominate text now.', start: 'Window the series, normalise, use a single LSTM layer with early stopping.' },
    { id: 17, name: 'Transformer / LLM', cat: 'Deep Learning', what: 'Self-attention layers relate every token to every other token, scaled with data and compute.', good: 'Text, code, speech and multimodal generation or understanding at scale.', watch: 'Very expensive; needs enormous data and careful evaluation; can hallucinate.', start: 'Prefer fine-tuning a pretrained model over training from scratch.' },
    { id: 18, name: 'Q-Learning / DQN', cat: 'Reinforcement Learning', what: 'Learns the value of each action in each state and acts greedily; DQN adds a neural value function.', good: 'Control tasks with discrete actions and a simulator (games, scheduling, grid worlds).', watch: 'Sample-hungry and unstable; reward shaping is tricky; not for offline label problems.', start: 'Build a fast simulator, start tabular, then move to DQN with replay memory.' },
    { id: 19, name: 'Policy Gradient / PPO', cat: 'Reinforcement Learning', what: 'Directly optimises a stochastic policy; PPO clips updates to keep training stable.', good: 'Continuous control (robotics, drones) and environments with large action spaces.', watch: 'High variance, many environment interactions, sensitive hyper-parameters.', start: 'Use a proven PPO implementation, normalise observations and rewards.' },
    { id: 20, name: 'Collaborative Filtering', cat: 'Recommender', what: 'Predicts what a user will like from patterns across all users’ ratings or clicks.', good: 'Recommendations when you have user–item interaction history (books, videos, shops).', watch: 'Cold start for new users/items; popularity feedback loops.', start: 'Matrix-factorisation baseline (SVD) on implicit/explicit interactions.' },
  ];

  function makeChoose() {
    const S = { answers: [1, 2, 0, 1, 1, 0, 0], ran: false, res: null, opened: new Set(), cat: 'All', scenarioSolved: null, lastScenario: null };
    const tab = { id: 'choose', tasks: [] };
    const QS = [
      { key: 'task', label: '1 · What do you want to do?', opts: ['Predict a number (regression)', 'Classify into categories', 'Group similar items (clustering)', 'Reduce dimensions / compress', 'Generate or understand text', 'Recommend items', 'Control / act in an environment'] },
      { key: 'labels', label: '2 · Do you have labelled answers?', opts: ['No labels at all', 'A small labelled set', 'Plenty of labelled data'] },
      { key: 'data', label: '3 · What kind of data?', opts: ['Rows & columns (tabular)', 'Text', 'Images or audio', 'Time series'] },
      { key: 'size', label: '4 · How much data?', opts: ['Small (hundreds of rows)', 'Medium (thousands)', 'Large (millions)'] },
      { key: 'explain', label: '5 · Must humans understand the decisions?', opts: ['Doesn’t really matter', 'Nice to have', 'Must be explainable'] },
      { key: 'latency', label: '6 · Where will it run?', opts: ['No hard limit (server / batch)', 'Strict: real-time or on-device'] },
      { key: 'nonlinear', label: '7 · Is the pattern simple or complex?', opts: ['Mostly linear / simple', 'Complex or unknown'] },
    ];
    const SCENARIOS = [
      { id: 'house', name: 'House prices', desc: 'Predict sale price from 60 tabular features. 8,000 labelled sales, must explain to buyers, mostly linear.', answers: [0, 2, 0, 1, 2, 0, 0], top: 0, topName: 'Linear Regression' },
      { id: 'xray', name: 'X-ray triage', desc: 'Classify 200,000 labelled X-ray images into 5 findings. Black box is fine, complex visual patterns.', answers: [1, 2, 2, 2, 0, 0, 1], top: 15, topName: 'CNN' },
      { id: 'segments', name: 'Customer segments', desc: 'Group 5,000 customers by behaviour with no labels, tabular data, round blobs expected.', answers: [2, 0, 0, 2, 0, 0, 0], top: 9, topName: 'k-Means' },
    ];
    const labelOf = (qi, val) => QS[qi].opts[val];
    const CATS = ['All', 'Regression', 'Classification', 'Ensemble', 'Clustering', 'Dimensionality', 'Deep Learning', 'Reinforcement Learning', 'Recommender'];
    const catOf = a => a.cat === 'Ensemble' || a.cat === 'Classification' ? 'Classification' : a.cat === 'Regression' ? 'Regression' : a.cat === 'Recommender' ? 'Recommender' : a.cat;

    tab.build = function (panel) {
      panel.innerHTML = `
        <div class="ml-panel-head"><h3>${levelBadge('choose')} Choose an Algorithm — putting it all together</h3>
          <p>There is no single best algorithm — only the best fit for your problem, data and constraints. Answer seven plain questions and the Rust scoring engine ranks 21 candidates the way an experienced ML engineer would, then drafts a starting plan.</p></div>
        ${simpleBox([
          ['In simple words', 'Choosing a model is like choosing a vehicle: a bicycle for a short city commute, a van for moving furniture, a train for a long journey. The right choice depends on what you are carrying (the data), how much there is, how fast you need it and whether you must explain your decisions. Start simple; add complexity only when the data demands it.'],
          ['How to read the picture', 'The ranked list on the right is the “picture” here: it scores each algorithm against your answers — the top card is the recommended starting point, not a guarantee. The “Starting specification” underneath turns the top pick into a first plan: data preparation, baseline, training loop and how to tell whether it works. The atlas below lists all 21 algorithms with when to pick each one.'],
          ['Try this first', 'Click the <b>House prices</b>, <b>X-ray triage</b> and <b>Customer segments</b> scenario buttons to see how three very different problems look. Then open at least three cards in the Algorithm atlas to learn what each one is for.'],
        ])}
        <div class="ml-layout">
          <div class="ml-stack">
            <div class="ml-card">
              <h4>Tell me about your problem</h4>
              <div id="ml-ch-form" class="ml-grid2"></div>
              <div class="ml-row" style="margin-top:10px">
                <button class="ml-btn ml-primary" id="ml-ch-run">⚙ Rank algorithms</button>
                <button class="ml-btn" id="ml-ch-reset">↺ Reset</button>
              </div>
              <div class="ml-row" style="margin-top:10px">
                <span style="font:600 11px var(--rr-font-mono);text-transform:uppercase;letter-spacing:.05em;color:var(--rr-muted)">Try a scenario:</span>
                ${SCENARIOS.map(s => `<button class="ml-btn" data-scn="${s.id}">${s.name}</button>`).join('')}
              </div>
              <div id="ml-ch-scn-list" class="ml-stack" style="gap:8px;margin-top:10px"></div>
            </div>
            ${rwCard('choose')}
            <div class="ml-card">
              <div class="ml-row" style="justify-content:space-between;margin-bottom:8px">
                <h4 style="margin:0">Why these questions matter</h4>
              </div>
              <ul class="ml-explain">
                <li><b>Do you have answers to learn from?</b>Without labels you cannot teach “spam vs not spam”, but you can still look for natural groups (clustering) or compress features. A handful of labels favours simple, regularised models such as Naive Bayes, linear models or kNN. Lots of labels unlocks ensembles and deep networks.</li>
                <li><b>What kind of data is it?</b>Tables of numbers suit trees, linear models and boosting. Images and audio suit CNNs. Text and sequences suit transformers — or Naive Bayes when data is small.</li>
                <li><b>How much data is there?</b>Small datasets reward simple models that do not overfit. Very large datasets are what make deep networks worth their cost.</li>
                <li><b>Must a human understand the decisions?</b>Linear models, single trees and kNN are easy to explain to a customer or a regulator. Deep networks usually are not — a regulated decision may demand an interpretable model.</li>
                <li><b>How fast must predictions be?</b>If predictions must happen live or on a phone, heavy models are out. Linear models, small trees and Naive Bayes stay tiny and fast.</li>
                <li><b>Is the pattern simple or complex?</b>If a straight line fits, use it — simple models generalise well. If the pattern bends or winds, reach for trees, kernels or neural networks.</li>
              </ul>
            </div>
            <div class="ml-card">
              <h4>Algorithm atlas <span class="ml-chip" id="ml-ch-atlas-count">21 algorithms</span></h4>
              <p>Expand any card for what it does, when to pick it, and how to start. Open at least three to complete the atlas task.</p>
              <div class="ml-seg" id="ml-ch-cats" role="group" aria-label="Filter algorithms by category" style="margin-bottom:10px"></div>
              <div class="ml-atlas-grid" id="ml-ch-atlas"></div>
            </div>
          </div>
          <div class="ml-stack">
            <div class="ml-card">
              <h4>Best matches for your problem</h4>
              <div id="ml-ch-rank" class="ml-rank"><div class="ml-note">Answer the questions and press <b>Rank algorithms</b>. The scores come from the Rust heuristic model (weighted feature rules, not a trained network).</div></div>
              <div class="ml-note" id="ml-ch-note" style="margin-top:10px">Click a scenario button to load its answers and see the ranking.</div>
            </div>
            <div class="ml-card">
              <h4>Your starting plan</h4>
              <div id="ml-ch-spec" class="ml-spec"><div class="ml-note">Run the chooser to generate a starting specification for the top-ranked algorithm — data prep, baseline, training loop and how to know it works.</div></div>
            </div>
            <div class="ml-card"><h4>Your tasks</h4><div id="ml-ch-tasks-host"></div></div>
          </div>
        </div>
        ${topicNavHTML('choose')}`;
      $('#ml-ch-tasks-host', panel).innerHTML = taskListHTML('choose');
      tab.ui = {
        tasks: $('#ml-choose-tasks', panel), form: $('#ml-ch-form', panel), rank: $('#ml-ch-rank', panel), note: $('#ml-ch-note', panel),
        spec: $('#ml-ch-spec', panel), atlas: $('#ml-ch-atlas', panel), cats: $('#ml-ch-cats', panel), scn: $('#ml-ch-scn-list', panel), count: $('#ml-ch-atlas-count', panel),
      };
      buildForm(); buildCats(); renderAtlas(); renderScenarios();
    };
    tab.init = function () { bind(); };
    function buildForm() {
      const host = tab.ui.form; host.innerHTML = '';
      QS.forEach((q, qi) => {
        const lab = document.createElement('label'); lab.className = 'ml-field';
        const sp = document.createElement('span'); sp.textContent = q.label.replace(/^\d+ · /, '');
        const sel = document.createElement('select'); sel.setAttribute('data-q', String(qi)); sel.setAttribute('aria-label', q.label);
        q.opts.forEach((o, oi) => { const op = document.createElement('option'); op.value = String(oi); op.textContent = q.label.slice(0, 1) + ' ' + o; sel.appendChild(op); });
        sel.value = String(S.answers[qi]);
        sel.addEventListener('change', () => { S.answers[qi] = +sel.value; });
        lab.append(sp, sel); host.appendChild(lab);
      });
    }
    function syncForm() {
      $$('select[data-q]', tab.ui.form).forEach(sel => { sel.value = String(S.answers[+sel.getAttribute('data-q')]); });
    }
    function buildCats() {
      tab.ui.cats.innerHTML = CATS.map(c => `<button type="button" data-cat="${esc(c)}"${c === S.cat ? ' class="active"' : ''}>${esc(c)}</button>`).join('');
    }
    function renderAtlas() {
      const host = tab.ui.atlas; host.innerHTML = '';
      const list = ALGOS.filter(a => S.cat === 'All' || catOf(a) === S.cat);
      tab.ui.count.textContent = list.length + ' shown · ' + ALGOS.length + ' total';
      for (const a of list) {
        const d = document.createElement('details'); d.className = 'ml-atlas'; d.setAttribute('data-algo-id', String(a.id));
        const sm = document.createElement('summary');
        const t = document.createElement('span'); t.textContent = (a.id + 1) + '. ' + a.name;
        const c = document.createElement('span'); c.className = 'ml-cat'; c.textContent = a.cat;
        sm.append(t, c);
        const body = document.createElement('div'); body.className = 'ml-atlas-body';
        body.innerHTML = `<div><b>What:</b> ${esc(a.what)}</div><div><b>Pick it when:</b> ${esc(a.good)}</div><div><b>Watch out:</b> ${esc(a.watch)}</div><div><b>First step:</b> ${esc(a.start)}</div>`;
        d.append(sm, body);
        d.addEventListener('toggle', () => {
          if (d.open) { S.opened.add(a.id); checkTasks(tab); }
        });
        host.appendChild(d);
      }
    }
    function renderScenarios() {
      const host = tab.ui.scn;
      host.innerHTML = SCENARIOS.map(s => {
        const solved = S.scenarioSolved === s.id || (S.ran && profileMatches(s.answers) && topId() === s.top);
        return `<div class="ml-note" style="${solved ? 'border-style:solid;border-color:rgba(22,163,74,.45);background:rgba(22,163,74,.08)' : ''}" data-scn-card="${s.id}">
          <b>${solved ? '✓ ' : ''}${esc(s.name)}:</b> ${esc(s.desc)}
          <span class="ml-chip" style="margin-left:4px">expected: ${esc(s.topName)}</span></div>`;
      }).join('');
    }
    function profileMatches(arr) { return arr.every((v, i) => S.answers[i] === v); }
    function topId() { return S.res && S.res.rank && S.res.rank.length ? S.res.rank[0].id : -1; }
    function runChooser(scnId) {
      if (!wasm) return;
      const a = S.answers;
      withWasm(e => {
        e.ml_choose(a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
        S.res = out(e);
      });
      if (!S.res || !S.res.rank) { toast('Chooser failed — is the WASM engine loaded?'); return; }
      S.ran = true; S.lastScenario = scnId || null;
      if (scnId) {
        const sc = SCENARIOS.find(x => x.id === scnId);
        if (sc && topId() === sc.top) S.scenarioSolved = scnId;
      }
      renderResults(); renderScenarios(); checkTasks(tab);
    }
    function renderResults() {
      const r = S.res; if (!r) return;
      const top3 = r.rank.slice(0, 3), maxS = r.rank[0].s || 1;
      const rankHost = tab.ui.rank; rankHost.innerHTML = '';
      top3.forEach((item, i) => {
        const a = ALGOS[item.id]; if (!a) return;
        const card = document.createElement('div'); card.className = 'ml-rank-card' + (i === 0 ? ' top' : '');
        card.innerHTML = `<span class="ml-rank-n">${i + 1}</span>
          <div><b>${esc(a.name)}</b><small>${esc(a.cat)} — ${esc(a.good)}</small>
            <div class="ml-rank-bar"><i style="width:${clamp(item.s / maxS * 100, 2, 100)}%"></i></div></div>
          <span class="ml-rank-score">${fmt(item.s, 1)}</span>`;
        rankHost.appendChild(card);
      });
      const prof = r.profile || S.answers;
      const topA = ALGOS[r.rank[0].id], altA = ALGOS[r.rank[1].id];
      tab.ui.note.innerHTML = '<b>Your profile:</b> ' + [labelOf(0, prof[0]), labelOf(1, prof[1]), labelOf(2, prof[2]), labelOf(3, prof[3]), labelOf(4, prof[4]), labelOf(5, prof[5]), labelOf(6, prof[6])].map(x => `<span class="ml-chip" style="margin:2px 2px 0 0">${esc(x)}</span>`).join(' ') +
        '<br>Rule-based scores: the top algorithm gets +55 for matching your task, then bonuses/penalties for labels, data type, size, explainability, latency and non-linearity.';

      // Starting specification
      const spec = tab.ui.spec;
      const rows = [
        ['Model', topA.name + ' (' + topA.cat + ')'],
        ['Why it fits', topA.what],
        ['Inputs', labelOf(2, prof[2]) + ' · ' + labelOf(1, prof[1])],
        ['Training budget', prof[3] === 0 ? 'Small — train in seconds, iterate quickly.' : prof[3] === 1 ? 'Moderate — minutes on a laptop or notebook.' : 'Large — plan for GPUs / distributed training and careful validation.'],
        ['Explainability', topA.good.includes('explain') || [0, 1, 2, 3, 7, 8, 9, 12].includes(topA.id) ? 'Relatively high — you can inspect coefficients, splits or neighbours.' : 'Limited — treat as a black box and validate carefully.'],
        ['Baseline to beat', altA ? altA.name + ' (score ' + fmt(r.rank[1].s, 1) + ')' : '—'],
        ['Watch out', topA.watch],
        ['First step', topA.start],
        ['Evaluation', prof[0] === 0 ? 'RMSE / MAE on a held-out validation split, plus residual plots.' : prof[0] === 2 ? 'Inertia / silhouette on validation, plus inspect cluster profiles with domain experts.' : prof[0] === 3 ? 'Reconstruction error and how much downstream accuracy is kept after compression.' : prof[0] === 4 ? 'Perplexity or task-specific BLEU/ROUGE plus human review — never accuracy alone.' : prof[0] === 5 ? 'Precision@k / recall@k on held-out interactions, plus diversity checks.' : prof[0] === 6 ? 'Cumulative reward on unseen episodes, compared against a random and a scripted baseline.' : 'Accuracy, precision/recall or F1 on a held-out test split, plus a confusion matrix.'],
      ];
      if (prof[0] === 1 && prof[1] === 0) rows[1] = '⚠️ Classification without labels is not possible directly — consider clustering, or label a small subset first. Nearest fit below is still shown for guidance.';
      spec.innerHTML = rows.map(([k, v]) => `<div class="ml-spec-row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    }
    function bind() {
      $('#ml-ch-run').addEventListener('click', () => runChooser(null));
      $('#ml-ch-reset').addEventListener('click', () => {
        S.answers = [1, 2, 0, 1, 1, 0, 0]; S.ran = false; S.res = null; S.lastScenario = null;
        syncForm();
        tab.ui.rank.innerHTML = '<div class="ml-note">Answers reset. Press <b>Rank algorithms</b> to run the chooser.</div>';
        tab.ui.spec.innerHTML = '<div class="ml-note">Run the chooser to generate a starting specification.</div>';
        tab.ui.note.textContent = 'Click a scenario button to load its answers and see the ranking.';
        renderScenarios(); checkTasks(tab);
      });
      $('#ml-ch-form').closest('.ml-card').addEventListener('click', ev => {
        const b = ev.target.closest('button[data-scn]'); if (!b) return;
        const sc = SCENARIOS.find(x => x.id === b.getAttribute('data-scn')); if (!sc) return;
        S.answers = sc.answers.slice(); syncForm(); runChooser(sc.id);
      });
      tab.ui.cats.addEventListener('click', ev => {
        const b = ev.target.closest('button[data-cat]'); if (!b) return;
        S.cat = b.getAttribute('data-cat');
        $$('button', tab.ui.cats).forEach(x => x.classList.toggle('active', x === b));
        renderAtlas();
      });
    }
    tab.activate = function () { };
    tab.snap = function () {
      return {
        ran: S.ran, profile: S.answers.slice(), topId: topId(),
        opened: Array.from(S.opened), scenarioSolved: S.scenarioSolved,
      };
    };
    tab.tasks = [
      { id: 'choose-wizard', label: '<b>Use the wizard:</b> answer all seven questions and press “Rank algorithms”.', test: s => s.ran === true },
      { id: 'choose-s1', label: '<b>Scenario — House prices:</b> load the scenario and confirm Linear Regression comes out on top.', test: s => s.ran && s.profile.join() === '0,2,0,1,2,0,0' && s.topId === 0 },
      { id: 'choose-s2', label: '<b>Scenario — X-ray triage:</b> load the scenario and confirm CNN comes out on top.', test: s => s.ran && s.profile.join() === '1,2,2,2,0,0,1' && s.topId === 15 },
      { id: 'choose-s3', label: '<b>Scenario — Customer segments:</b> load the scenario and confirm k-Means comes out on top.', test: s => s.ran && s.profile.join() === '2,0,0,2,0,0,0' && s.topId === 9 },
      { id: 'choose-atlas', label: '<b>Explore the atlas:</b> open at least three algorithm cards and read when to pick each one.', test: s => s.opened.length >= 3 },
    ];
    return tab;
  }

  /* ======================================================================
     SHELL — hero, tab bar, panels, rAF loop, boot, public API
     ====================================================================== */
  const TAB_BUILDERS = { start: makeStart, fit: makeFit, classify: makeClassify, cluster: makeCluster, spam: makeSpam, overfit: makeOverfit, neural: makeNeural, anomaly: makeAnomaly, choose: makeChoose };
  const TAB_ICONS = { start: '🏁', fit: '📈', classify: '⚖️', cluster: '🎯', spam: '✉️', overfit: '📉', neural: '🧠', anomaly: '🚨', choose: '🧭' };

  function buildShell() {
    const root = document.getElementById('mlApp');
    if (!root) return false;
    const tabsHTML = ORDER.map((id, i) => `<button type="button" class="ml-tab" id="ml-tab-${id}" role="tab" aria-selected="false" aria-controls="mlpanel-${id}" tabindex="-1" data-tab="${id}"><span class="ml-tab-dot" aria-hidden="true"></span><span class="ml-tab-n" aria-hidden="true">${i + 1}</span><span>${TAB_ICONS[id]} ${TAB_META[id][0]}</span></button>`).join('');
    const panelsHTML = ORDER.map(id => `<section class="ml-panel" id="mlpanel-${id}" role="tabpanel" aria-labelledby="ml-tab-${id}" hidden></section>`).join('');
    root.innerHTML = `
      <div class="ml-hero">
        <p class="eyebrow">Machine Learning Lab · Rust → WebAssembly</p>
        <h2>Machine Learning Lab</h2>
        <p>A friendly path from the very basics to advanced topics. Begin with the plain-English <b>Start Here</b> guide, then work through eight hands-on simulations — from drawing a line by hand and sorting spam to training a tiny neural network, triaging fraud alerts and choosing the right algorithm for a real problem. No maths background needed, and every number, gradient, split, vote and prediction is computed live by the bundled <b>Rust/WASM engine</b>.</p>
        <div class="ml-hero-chips">
          <span class="ml-chip">🧭 Start Here guide</span>
          <span class="ml-chip">🧮 8 interactive simulations</span>
          <span class="ml-chip">🦀 Rust engine in WASM</span>
          <span class="ml-chip">✅ 30 practical tasks</span>
          <span class="ml-chip">📱 mobile-first</span>
        </div>
        <div class="ml-progress">
          <div class="ml-progress-bar" role="progressbar" aria-label="ML tasks complete" aria-valuemin="0" aria-valuemax="30" aria-valuenow="0" id="ml-progress-bar"><div class="ml-progress-fill" id="ml-progress-fill"></div></div>
          <span class="ml-progress-label" id="ml-progress-label">0 / 30 tasks complete</span>
        </div>
      </div>
      <div class="ml-tabbar" role="tablist" aria-label="Machine Learning topics, basics to advanced">${tabsHTML}</div>
      <div id="ml-boot-error" class="ml-note warn" style="display:none" role="alert"></div>
      <div id="ml-boot" class="ml-loading"><span class="ml-spinner" aria-hidden="true"></span><span>Booting the Rust/WASM ML engine…</span> <span id="ml-boot-status"></span></div>
      <div id="ml-panels">${panelsHTML}</div>
      <div class="ml-toast" id="ml-toast" role="status" aria-live="polite"></div>`;
    return true;
  }

  function tabsUI() {
    return {
      bar: document.querySelector('#mlApp .ml-tabbar'),
      tabs: $$('#mlApp .ml-tab'),
    };
  }

  function setTab(id) {
    if (!tabs[id]) return false;
    if (id !== activeTab) {
      const prev = tabs[activeTab];
      if (prev && prev.stop) { try { prev.stop(); } catch (_) {} }
      activeTab = id;
    }
    $$('#mlApp .ml-tab').forEach(b => {
      const on = b.getAttribute('data-tab') === id;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
      if (on) { try { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {} }
    });
    for (const tid of ORDER) {
      const p = document.getElementById('mlpanel-' + tid);
      if (!p) continue;
      const on = tid === id;
      p.classList.toggle('active', on);
      p.hidden = !on;
    }
    if (mlActive) {
      try { if (tabs[id].activate) tabs[id].activate(); } catch (err) { console.warn('[ML Lab]', err); }
    }
    lastT = performance.now();
    syncLoop();
    return true;
  }

  function redraw() {
    const tab = tabs[activeTab];
    if (!tab || !tab.activate) return;
    try { tab.activate(); } catch (err) { console.warn('[ML Lab]', err); }
  }

  function syncLoop() {
    if (rafId) return;
    if (!mlActive || document.hidden) return;
    const tab = tabs[activeTab];
    if (!tab || !tab.looping || !tab.looping()) return;
    lastT = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function frame(t) {
    rafId = 0;
    if (!mlActive || document.hidden) return;
    const tab = tabs[activeTab];
    if (!tab || !tab.looping || !tab.looping()) return;
    const dt = clamp(t - lastT, 0, 100);
    lastT = t;
    try { if (tab.tick) tab.tick(dt); } catch (err) { console.warn('[ML Lab]', err); }
    if (mlActive && !document.hidden && tab.looping && tab.looping()) {
      rafId = requestAnimationFrame(frame);
    }
  }

  function stopActive() {
    const tab = tabs[activeTab];
    if (tab && tab.stop) { try { tab.stop(); } catch (_) {} }
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function bindShell() {
    const root = document.getElementById('mlApp');
    if (root) {
      // Simulated real-world example cards: step through the four stages in order.
      const rwTimers = new WeakMap();
      const runRw = box => {
        if (!box) return;
        const old = rwTimers.get(box);
        if (old) { old.forEach(clearTimeout); rwTimers.delete(box); }
        const steps = $$('.ml-rw-step', box);
        const btn = $('[data-rw-run]', box);
        const finish = () => {
          box.classList.remove('running');
          box.classList.add('done');
          steps.forEach(st => st.classList.add('on'));
          if (btn) btn.textContent = '↻ Replay simulation';
          rwTimers.delete(box);
        };
        steps.forEach(st => st.classList.remove('on'));
        if (reducedMotion()) { finish(); return; }
        box.classList.remove('done');
        box.classList.add('running');
        if (btn) btn.textContent = 'Simulating…';
        const timers = [];
        steps.forEach((st, i) => {
          timers.push(setTimeout(() => st.classList.add('on'), 140 + i * 450));
        });
        timers.push(setTimeout(finish, 140 + steps.length * 450 + 420));
        rwTimers.set(box, timers);
      };
      // Roadmap cards, prev/next buttons and Start Here links all carry data-goto.
      root.addEventListener('click', ev => {
        const rwBtn = ev.target.closest('[data-rw-run]');
        if (rwBtn && root.contains(rwBtn)) { runRw(rwBtn.closest('.ml-rw')); return; }
        const b = ev.target.closest('[data-goto]');
        if (!b || !root.contains(b)) return;
        const id = b.getAttribute('data-goto');
        if (!tabs[id]) return;
        setTab(id);
        const p = document.getElementById('mlpanel-' + id);
        if (p && p.scrollIntoView) {
          try { p.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (_) {}
        }
      });
    }
    const bar = document.querySelector('#mlApp .ml-tabbar');
    if (bar) {
      bar.addEventListener('click', ev => {
        const b = ev.target.closest('.ml-tab');
        if (!b) return;
        setTab(b.getAttribute('data-tab'));
      });
      bar.addEventListener('keydown', ev => {
        const cur = ev.target.closest('.ml-tab');
        if (!cur) return;
        const i = ORDER.indexOf(cur.getAttribute('data-tab'));
        let next = -1;
        if (ev.key === 'ArrowRight') next = (i + 1) % ORDER.length;
        else if (ev.key === 'ArrowLeft') next = (i - 1 + ORDER.length) % ORDER.length;
        else if (ev.key === 'Home') next = 0;
        else if (ev.key === 'End') next = ORDER.length - 1;
        if (next < 0) return;
        ev.preventDefault();
        const nb = document.getElementById('ml-tab-' + ORDER[next]);
        if (nb) { nb.focus(); setTab(ORDER[next]); }
      });
    }
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => { resizeRaf = 0; if (mlActive) redraw(); });
    });
    window.addEventListener('rustrush:view', ev => {
      const name = ev && ev.detail && ev.detail.name;
      const on = name === 'ml' || isMLActive();
      if (on) {
        if (!mlActive) { mlActive = true; redraw(); }
        syncLoop();
      } else if (mlActive) {
        mlActive = false;
        stopActive();
      }
    });
    window.addEventListener('rustrush:theme', () => { palette(true); if (mlActive) redraw(); });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { lastT = performance.now(); syncLoop(); }
    });
    if (window.matchMedia) {
      try {
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        if (mq.addEventListener) mq.addEventListener('change', () => { /* behaviour is read live in reducedMotion() */ });
      } catch (_) {}
    }
  }

  async function boot() {
    if (!buildShell()) return;
    const loading = document.getElementById('ml-boot');
    const loader = window.RustWasm && window.RustWasm.load;
    try {
      if (typeof loader !== 'function') throw new Error('Shared WASM loader (window.RustWasm.load) not found — check that app.js loaded first.');
      wasm = await loader();
      if (!wasm || typeof wasm.ml_lin_init !== 'function' || typeof wasm.ml_choose !== 'function' || typeof wasm.ml_nn_init !== 'function') {
        throw new Error('rust-snake.wasm does not export the ML engine functions (ml_*). Rebuild with ./scripts/build-wasm.sh.');
      }
      for (const id of ORDER) {
        const t = TAB_BUILDERS[id]();
        tabs[id] = t;
        t.build(document.getElementById('mlpanel-' + id));
      }
      for (const id of ORDER) {
        try { if (tabs[id].init) tabs[id].init(); } catch (err) { console.warn('[ML Lab] init ' + id, err); }
      }
      if (loading) loading.style.display = 'none';
      const bar = document.getElementById('ml-progress-bar');
      if (bar) bar.setAttribute('aria-valuemax', String(allTasks().length));
      // initial tab from hash query (#/ml?tab=...) or the Start Here guide
      let initTab = 'start';
      try {
        const m = /[?&]tab=([a-z]+)/.exec(location.hash || '');
        if (m && tabs[m[1]]) initTab = m[1];
      } catch (_) {}
      booted = true;
      setTab(initTab);
      updateProgress();
      mlActive = isMLActive();
      if (mlActive) { redraw(); syncLoop(); }
      readyResolve(true);
    } catch (err) {
      if (loading) loading.style.display = 'none';
      bootError(err);
      try { console.warn('[ML Lab] boot failed', err); } catch (_) {}
      readyResolve(false);
    }
  }

  window.MLLab = {
    ready,
    tabs: ORDER.slice(),
    get activeTab() { return activeTab; },
    isReady() { return booted; },
    setTab,
    getState() {
      const st = {};
      for (const id of ORDER) {
        try { st[id] = tabs[id] && tabs[id].snap ? tabs[id].snap() : null; } catch (_) { st[id] = null; }
      }
      const all = allTasks();
      return {
        activeTab,
        tasksDone: Object.assign({}, taskDone),
        done: all.filter(t => taskDone[t.id]).length,
        total: all.length,
        tabStates: st,
      };
    },
    taskResults() { return Object.assign({}, taskDone); },
    resetTasks() {
      taskDone = {}; saveTasks();
      for (const id of ORDER) {
        if (tabs[id] && tabs[id].ui && tabs[id].ui.tasks) renderTaskList(tabs[id]);
      }
      updateProgress();
      if (booted) toast('Tasks reset');
      return true;
    },
    getWasm() { return wasm; },
  };

  bindShell();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
