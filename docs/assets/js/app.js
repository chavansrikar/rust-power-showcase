const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- toast + copy (Assets) ---------- */
let toastTimer = null;
function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1700);
}
async function copyText(txt, label) {
  try {
    await navigator.clipboard.writeText(txt);
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }
  showToast('Copied ✓ ' + label);
}
document.querySelectorAll('.copyBtn').forEach(b => b.onclick = () => {
  const el = $(b.dataset.target);
  if (el) copyText(el.textContent.trim(), b.dataset.target.replace('asset', '') + ' snippet');
});
document.querySelectorAll('.copyCmd').forEach(b => b.onclick = () => copyText(b.dataset.text, b.dataset.text));
document.querySelectorAll('.swCopy').forEach(b => b.onclick = () => copyText(b.dataset.hex, b.dataset.hex));

/* ---------- taglines ---------- */
/* tagline is static by design — calm, no rotating text */

/* ---------- Systems explorer: Cloud ---------- */
const CLOUD = [
  { icon:'📱', title:'Your app / browser', desc:'You tap or type. Your device sends a request. It asks for a page, an action, or some data. This is the only part you see.', rust:'🦀 Rust fits here as WebAssembly in the browser — like the snake on this page — or in fast native apps.' },
  { icon:'🌍', title:'Internet / CDN edge', desc:'A nearby edge server sends cached copies. Images, video and pages load faster from close by.', rust:'🦀 Honest note: CDNs themselves are usually not Rust — but Rust-powered edge functions and WebAssembly run there, close to users.' },
  { icon:'⚖️', title:'Load balancer', desc:'This traffic controller picks a healthy server for you. No single server gets overloaded.', rust:'🦀 Honest note: load balancers are mature non-Rust systems today; Rust proxies exist, but this is not yet Rust\'s home turf.' },
  { icon:'🖥️', title:'App servers', desc:'These servers run your app\'s actual logic — checking passwords, working out prices, and building your pages. This layer thinks for every tap. Small delays here multiply into millions of unhappy users.', rust:'🦀 Prime Rust territory: frameworks like Axum handle huge numbers of requests on few cores, with no GC pauses and tiny memory — so pages stay consistently fast and cloud bills stay low.' },
  { icon:'🗄️', title:'Database', desc:'The database stores your account, orders and messages. Everything here must still exist tomorrow.', rust:'🦀 A natural fit for custom databases and storage engines (sled, Tantivy), where speed, memory and reliability matter most.' }
];
function renderCloud(i) {
  document.querySelectorAll('.layerBtn').forEach((b, j) => b.classList.toggle('active', j === i));
  $('cloudTitle').textContent = CLOUD[i].icon + ' ' + CLOUD[i].title;
  $('cloudDesc').textContent = CLOUD[i].desc;
  $('cloudRust').textContent = CLOUD[i].rust;
}
document.querySelectorAll('.layerBtn').forEach(b => b.onclick = () => {
  renderCloud(parseInt(b.dataset.cloud, 10));
  complete('systems');
  awardXP(10, 'Systems explorer', 'systems-first');
  if (window.matchMedia('(max-width: 780px)').matches) {
    const d = $('cloudDetail');
    if (d) d.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  }
});
renderCloud(0);

/* ---------- Systems explorer: LLM ---------- */
const LLM_STAGES = [
  { t:'1 · You type text', x:'You type a question or an instruction. To the model, this is just text. First, it must become numbers.' },
  { t:'2 · Tokenizer splits it into tokens', x:'A tokenizer chops text into tokens. Tokens are common subwords, not whole words. Spaces stick to the next word. Watch: “Rust is fast and safe” becomes five tokens.' },
  { t:'3 · Tokens become numbers', x:'Each token becomes a list of numbers. Similar meanings get similar numbers. Position numbers are added, so word order is kept.' },
  { t:'4 · The transformer reads the context', x:'A neural network compares all the tokens. This step is called attention. Each token looks at the others and weighs what matters.' },
  { t:'5 · It predicts the most likely next token', x:'The network scores every possible next token. It picks the most likely one. It is guessing — not looking up a fact.' },
  { t:'6 · Repeat, token by token ↺', x:'That token is added. Then the network predicts again. This loop is why answers appear one piece at a time. Long answers take long: every word is a fresh prediction.' }
];
const LLM_TOKENS = ['Rust', '␣is', '␣fast', '␣and', '␣safe'];
let llmStep = 0;
function renderLlm(popTokens) {
  $('llmSteps').innerHTML = LLM_STAGES.map((s, i) =>
    `<span class="stepchip ${i === llmStep ? 'now' : i < llmStep ? 'done' : ''}">${s.t.split('·')[0].trim()}</span>`).join('');
  $('llmTitle').textContent = LLM_STAGES[llmStep].t;
  $('llmText').textContent = LLM_STAGES[llmStep].x;
  $('llmCounter').textContent = `Step ${llmStep + 1} of ${LLM_STAGES.length}`;
  $('llmPrev').disabled = llmStep === 0;
  $('llmNext').disabled = llmStep === LLM_STAGES.length - 1;
  $('llmTokens').innerHTML = llmStep >= 1
    ? '<span class="muted">“Rust is fast and safe” → </span>' + LLM_TOKENS.map(t => `<span class="tokchip">${t}</span>`).join('')
    : '';
  if (popTokens && window.anime && !reduced && llmStep >= 1) {
    anime({ targets: '.tokchip', scale: [0.4, 1], opacity: [0, 1], rotate: [-6, 0], duration: 420, delay: anime.stagger(110), easing: 'easeOutBack' });
  }
}
$('llmPrev').onclick = () => { if (llmStep > 0) { llmStep--; renderLlm(false); } };
$('llmNext').onclick = () => { if (llmStep < LLM_STAGES.length - 1) { llmStep++; renderLlm(true); complete('systems'); awardXP(10, 'LLM stepper', 'llm-first'); } };
renderLlm(false);

document.querySelectorAll('.sysBtn').forEach(b => b.onclick = () => {
  document.querySelectorAll('.sysBtn').forEach(x => {
    const on = x === b;
    x.classList.toggle('active', on);
    x.classList.toggle('secondary', !on);
  });
  const cloud = b.dataset.sysmode === 'cloud';
  $('sys-cloud').style.display = cloud ? '' : 'none';
  $('sys-llm').style.display = cloud ? 'none' : '';
});

/* ---------- WebAssembly loader ---------- */
let wasm = null, wasmPromise = null;
const dec = new TextDecoder(), enc = new TextEncoder();
function readState() {
  return JSON.parse(dec.decode(new Uint8Array(wasm.memory.buffer, wasm.state_ptr(), wasm.state_len())));
}
async function loadWasm() {
  if (wasm) return wasm;
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const res = await fetch('rust-snake.wasm');
      if (!res.ok) throw new Error('rust-snake.wasm HTTP ' + res.status);
      const bytes = await res.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      wasm = instance.exports;
      return wasm;
    })();
  }
  return wasmPromise;
}

/* ---------- Snake (Rust logic, light canvas) ---------- */
const sctx = $('snakeCv').getContext('2d');
let snakeTimer = null, autopilot = false, snakeUserDriven = false;
const DIR_NAME = {1:'up', 2:'down', 3:'left', 4:'right'};
const OPPOSITE = {up:'down', down:'up', left:'right', right:'left'};
function drawSnakeOn(x, st, size) {
  const cell = size / 20;
  x.fillStyle = document.body.classList.contains('night') ? '#0B1322' : '#FFEDD5'; x.fillRect(0, 0, size, size);
  x.strokeStyle = document.body.classList.contains('night') ? '#273D5F' : '#F3D9BE'; x.lineWidth = 1;
  for (let i = 0; i <= 20; i++) {
    x.beginPath(); x.moveTo(i * cell, 0); x.lineTo(i * cell, size); x.stroke();
    x.beginPath(); x.moveTo(0, i * cell); x.lineTo(size, i * cell); x.stroke();
  }
  if (!st || !st.snake || !st.snake.length) return;
  const pts = st.snake.map(p => [p[0] * cell, p[1] * cell]);
  const pulse = 1 + 0.18 * Math.sin(performance.now() / 180);
  const fx = st.food[0] * cell, fy = st.food[1] * cell;
  const grad = x.createRadialGradient(fx, fy, 0, fx, fy, cell * 1.1);
  grad.addColorStop(0, 'rgba(220,38,38,.35)'); grad.addColorStop(1, 'rgba(220,38,38,0)');
  x.fillStyle = grad;
  x.beginPath(); x.arc(fx, fy, cell * 1.1, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#DC2626';
  x.beginPath(); x.arc(fx, fy, cell * 0.3 * pulse, 0, Math.PI * 2); x.fill();
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (let i = pts.length - 1; i > 0; i--) {
    const t = 1 - i / pts.length;
    x.strokeStyle = i === pts.length - 1 ? '#16A34A' : '#15803D';
    x.lineWidth = cell * (0.3 + 0.45 * t);
    x.beginPath(); x.moveTo(pts[i][0], pts[i][1]); x.lineTo(pts[i - 1][0], pts[i - 1][1]); x.stroke();
  }
  const head = pts[0], neck = pts[1] || [head[0] - cell, head[1]];
  let vx = head[0] - neck[0], vy = head[1] - neck[1];
  const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
  const px = -vy, py = vx;
  x.fillStyle = '#22C55E';
  x.beginPath(); x.arc(head[0], head[1], cell * 0.42, 0, Math.PI * 2); x.fill();
  const blink = (performance.now() % 4000) < 120;
  for (const s of [-1, 1]) {
    const ex = head[0] + vx * cell * 0.16 + px * s * cell * 0.17;
    const ey = head[1] + vy * cell * 0.16 + py * s * cell * 0.17;
    if (blink) {
      x.strokeStyle = '#14532D'; x.lineWidth = Math.max(1, cell * 0.07);
      x.beginPath(); x.moveTo(ex - px * cell * 0.08, ey - py * cell * 0.08); x.lineTo(ex + px * cell * 0.08, ey + py * cell * 0.08); x.stroke();
    } else {
      x.fillStyle = '#FFFFFF';
      x.beginPath(); x.arc(ex, ey, cell * 0.13, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#14532D';
      x.beginPath(); x.arc(ex + vx * cell * 0.05, ey + vy * cell * 0.05, cell * 0.065, 0, Math.PI * 2); x.fill();
    }
  }
}
let lastDrawScore = 0;
function drawSnake(st) {
  drawSnakeOn(sctx, st, 400);
  miniDraw(st);
  if (!st) return;
  if (st.score > lastDrawScore) {
    lastDrawScore = st.score;
    if (window.anime && !reduced) anime({ targets: '#snakeCv', scale: [1.025, 1], duration: 260, easing: 'easeOutQuad' });
  }
  checkMilestones(st.score);
  $('snakeScore').textContent = st.score;
  $('snakeStatus').textContent = st.won ? '🏆 Board filled — YOU WIN!' : st.alive ? (autopilot ? '🤖 Autopilot is playing — press any arrow to take control' : 'Playing…') : '💥 Game over — press New game';
}

function snakeTick(dirCode) {
  if (wasm) wasm.snake_move(dirCode);
}
function autopilotAngle(st) {
  const h = st.snake[0], f = st.food, nk = st.snake[1] || h;
  let sx = f[0] - h[0], sy = f[1] - h[1];
  const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l;
  const D = 3, q = d => d < D ? 3 * ((D - d) / D) ** 2 : 0;
  sx += q(h[0]) - q(20 - h[0]);
  sy += q(h[1]) - q(20 - h[1]);
  let nx = nk[0] - h[0], ny = nk[1] - h[1];
  const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
  const back = sx * nx + sy * ny;
  if (back > 0) {
    sx -= back * nx; sy -= back * ny;
    const k = (sx * ny - sy * nx) >= 0 ? 1 : -1;
    sx += ny * k * 0.6; sy -= nx * k * 0.6;
  }
  return Math.atan2(sy, sx);
}
let snakeStarted = false, snakeLoopStarted = false, snakeVisible = true, snakeLastTs = 0;
function snakeLoop(ts) {
  requestAnimationFrame(snakeLoop);
  if (!wasm || !snakeStarted || document.hidden || !snakeVisible) { snakeLastTs = ts; return; }
  const dt = snakeLastTs ? Math.min(50, ts - snakeLastTs) : 16.7;
  snakeLastTs = ts;
  if (autopilot) {
    const st0 = readState();
    if (st0 && st0.snake && st0.snake.length) {
      if (!st0.alive && !st0.won) {
        if (!window.__snakeRestartAt) window.__snakeRestartAt = performance.now() + 1200;
        if (performance.now() >= window.__snakeRestartAt) { window.__snakeRestartAt = 0; snakeNew(); }
      } else {
        window.__snakeRestartAt = 0;
        if (wasm.snake_set_angle) wasm.snake_set_angle(autopilotAngle(st0));
      }
    }
  }
  wasm.snake_step(dt);
  drawSnake(readState());
}
if (window.IntersectionObserver) {
  const visIO = new IntersectionObserver(es => { snakeVisible = es.some(e => e.isIntersecting); });
  const c1 = $('snakeCv'), c2 = $('snakeMini');
  if (c1) visIO.observe(c1);
  if (c2) visIO.observe(c2);
}

async function snakeNew() {
  try {
    await loadWasm();
    stopAutopilot();
    const now = Date.now();
    wasm.snake_new(now >>> 0, Math.floor(now / 4294967296) >>> 0);
    snakeMilestones = {};
    drawSnake(readState());
    snakeStarted = true;
    if (!snakeLoopStarted) { snakeLoopStarted = true; snakeLastTs = performance.now(); requestAnimationFrame(snakeLoop); }
    $('wasmProof').textContent = '🦀 Rust (WebAssembly) ready — make your move!';
  } catch (e) {
    $('snakeStatus').textContent = 'Could not load Rust WASM (' + e.message + ') — needs a modern browser with JavaScript.';
  }
}
function stopAutopilot() {
  if (snakeTimer) { clearInterval(snakeTimer); snakeTimer = null; }
  autopilot = false; $('snakeAuto').textContent = '🤖 Watch Rust autopilot';
}
function autopilotStep() {
  const st = readState();
  if (!st.alive || st.won) { stopAutopilot(); return; }
  const head = st.snake[0], food = st.food;
  const dx = food[0] - head[0], dy = food[1] - head[1];
  const horiz = dx > 0 ? 4 : dx < 0 ? 3 : 0;
  const vert = dy > 0 ? 2 : dy < 0 ? 1 : 0;
  const primary = Math.abs(dx) >= Math.abs(dy) ? horiz : vert;
  const secondary = primary === horiz ? vert : horiz;
  const code = primary && DIR_NAME[primary] !== OPPOSITE[st.dir] ? primary : (secondary && DIR_NAME[secondary] !== OPPOSITE[st.dir] ? secondary : 0);
  snakeTick(code);
}
$('snakeNew').onclick = () => { snakeUserDriven = true; snakeNew(); };
$('snakeAuto').onclick = async () => {
  await loadWasm();
  if (autopilot) { stopAutopilot(); return; }
  autopilot = true; $('snakeAuto').textContent = '⏹️ Stop autopilot';
  const cur0 = readState();
  if (!cur0 || !cur0.alive) await snakeNew();
  snakeTimer = null; // snakeLoop (rAF) steers + steps every frame
};
document.querySelectorAll('#lab-snake .dpad button').forEach(b => b.onclick = async () => { snakeUserDriven = true; complete('play'); awardXP(10, 'First snake move', 'play-first'); await loadWasm(); stopAutopilot(); snakeTick(parseInt(b.dataset.dir, 10)); });
['snakeCv', 'snakeMini'].forEach(id => {
  const cv = $(id);
  if (!cv) return;
  let sx = 0, sy = 0;
  cv.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
  cv.addEventListener('pointermove', e => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    const code = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 4 : 3) : (dy > 0 ? 2 : 1);
    snakeUserDriven = true; complete('play'); awardXP(10, 'First snake move', 'play-first');
    stopAutopilot(); snakeTick(code);
    sx = e.clientX; sy = e.clientY;
  });
});
document.addEventListener('keydown', async e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  const map = {ArrowUp:1, ArrowDown:2, ArrowLeft:3, ArrowRight:4, w:1, s:2, a:3, d:4, W:1, S:2, A:3, D:4};
  if (map[e.key] !== undefined) { e.preventDefault(); snakeUserDriven = true; complete('play'); awardXP(10, 'First snake move', 'play-first'); await loadWasm(); stopAutopilot(); snakeTick(map[e.key]); }
});

/* ---------- ASCII Motion Studio (responsive, rAF clock) ---------- */
const BANNER = String.raw` ____   _   _ ____ _____
|  _ \ | | | / ___|_   _|
| |_) || | | \___ \ | |
|  _ < | |_| |___) || |
|_| \_\ \___/|____/ |_|`;
const CRAB_A = String.raw`       o
       ||
    .--||--.
   /   __   \ _ _
  |  .'  '.  |/   \
  | / (o)    \/___/
   \\ '__.-'
    \_______/
   /\/\ /\ /\
  /  \/  \/  /`;
const CRAB_B = String.raw`        o
       //
    .--//--.  _ _
   /   __   \|/   \
  |  .'  '.  |___/
  | / (o)    \
   \\ '__.-'
    \_______/
    \/\ /\/\
     \/  \/  /`;
const heroBannerEl = $('heroBanner'); if (heroBannerEl) heroBannerEl.textContent = BANNER;

let studioScene = 'walk', studioPlaying = !reduced, studioTick = 0, waveClicks = 0;
let demoSnake = null, demoFood = [28, 4], demoDir = 0;
let jumpUntil = 0;
const DEMO_DIRS = [[1,0],[0,1],[-1,0],[0,-1]];
function stageCols() {
  const fs = parseInt($('sizeRange').value, 10) || 16;
  const w = $('asciiStage').clientWidth || 900;
  return Math.max(24, Math.min(120, Math.floor((w - 24) / (fs * 0.6))));
}
const CRAB_WALK_A = String.raw`            (o)  (o)
             |    |
            /######\
          /##########\
        /##############\
  /\__ |################| __/\
 <   >=|#####\____/#####|=<###>
  \__/  \##############/  \__/
         \____________/
      / / ' /     ' \ \ ' \
    _/    _/           \_
        .--------------.`;
const CRAB_WALK_B = String.raw`            (o)  (o)
             |    |
            /######\
          /##########\
        /##############\
  /\__ |################| __/\
 <###>=|#####\____/#####|=<   >
  \__/  \##############/  \__/
         \____________/
     / ' / / '     \ ' \ \
       _/           \_    \_
        .--------------.`;
function renderWalk() {
  const cols = stageCols();
  const phaseTick = Math.floor(studioTick / 2);
  let frame = (phaseTick % 2 === 0 ? CRAB_WALK_A : CRAB_WALK_B);
  if (studioTick % 48 >= 45) frame = frame.split('(o)').join('(-)');
  const expand = l => [...l].map(ch => {
    if (ch === ' ') return '  ';
    if (ch === 'o') return 'o ';
    if (ch === '(' || ch === ')') return ch + ' ';
    return ch + ch;
  }).join('');
  const rawLines = frame.split('\n');
  const lines = cols >= 64 ? rawLines.map(expand) : rawLines;
  const frameW = Math.max(...lines.map(l => l.length));
  const maxOff = Math.max(0, cols - frameW);
  const span = Math.max(1, maxOff * 2);
  const pos = phaseTick % span;
  const off = pos <= maxOff ? pos : span - pos;
  const bob = (phaseTick % 2 === 0) ? 0 : 1;
  const hopP = (jumpUntil && Date.now() < jumpUntil) ? 1 - (jumpUntil - Date.now()) / 700 : 0;
  const hop = hopP > 0 ? Math.round(3 * Math.sin(Math.PI * Math.min(1, Math.max(0, hopP)))) : 0;
  const body = hop > 0 ? lines.slice(0, -1) : lines;
  const out = [];
  for (let i = 0; i < hop; i++) out.push('');
  for (let i = 0; i < bob; i++) out.push('');
  body.forEach(l => out.push((' '.repeat(off) + l).slice(0, cols)));
  if (hop > 0) {
    const shW = Math.max(12, 32 - hop * 6);
    out.push((' '.repeat(off + 16) + '.'.repeat(shW)).slice(0, cols));
  }
  out.push('.'.repeat(cols));
  return out.join('\n');
}

function renderBanner() {
  const under = Array.from({length: stageCols()}, (_, i) => ((i + studioTick) % 6 < 3 ? '~' : '·')).join('');
  const crab = (Math.floor(studioTick / 6) % 2 === 0 ? CRAB_A : CRAB_B).split('\n').slice(0, 5).join('\n');
  const off = ' '.repeat(4 + Math.round(3 * Math.sin(studioTick * 0.15)));
  return off + BANNER.split('\n').join('\n' + off) + '\n' + off + under + '\n\n' + crab;
}
function renderWave() {
  const fs = parseInt($('sizeRange').value, 10) || 16;
  const cols = stageCols();
  const rows = Math.max(8, Math.min(16, Math.floor(230 / (fs * 1.1))));
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      const ySurf = rows * 0.42
        + Math.sin(c * 0.11 + studioTick * 0.16) * rows * 0.16
        + Math.sin(c * 0.031 - studioTick * 0.07) * rows * 0.10;
      const d = r - ySurf;
      line += d < -0.5 ? ' ' : d < 0.5 ? '~' : d < 2 ? '█' : d < 5 ? '▓' : d < 9 ? '▒' : '░';
    }
    lines.push(line);
  }
  return lines.join('\n');
}
function renderDemoSnake() {
  const W = Math.max(24, Math.min(56, stageCols())), H = 12;
  if (!demoSnake) demoSnake = [[8,6],[7,6],[6,6],[5,6]];
  let head = demoSnake[0].slice();
  let dir = DEMO_DIRS[demoDir];
  let nh = [head[0] + dir[0], head[1] + dir[1]];
  if (nh[0] < 0 || nh[0] >= W || nh[1] < 0 || nh[1] >= H || demoSnake.some(s => s[0] === nh[0] && s[1] === nh[1])) {
    demoDir = (demoDir + 1) % 4; dir = DEMO_DIRS[demoDir];
    nh = [head[0] + dir[0], head[1] + dir[1]];
    if (nh[0] < 0 || nh[0] >= W || nh[1] < 0 || nh[1] >= H) { demoSnake = [[8,6],[7,6],[6,6]]; nh = [9,6]; }
  }
  demoSnake.unshift(nh);
  if (nh[0] === demoFood[0] && nh[1] === demoFood[1]) {
    demoFood = [4 + (studioTick * 7) % 30, 2 + (studioTick * 5) % 8];
  } else demoSnake.pop();
  demoSnake = demoSnake.filter(s => s[0] >= 0 && s[0] < W && s[1] >= 0 && s[1] < H);
  if (!demoSnake.length) demoSnake = [[8,6],[7,6],[6,6]];
  demoFood = [Math.min(demoFood[0], W - 1), Math.min(demoFood[1], H - 1)];
  const grid = Array.from({length: H}, () => Array(W).fill(' '));
  grid[demoFood[1]][demoFood[0]] = '*';
  demoSnake.forEach((s, i) => { grid[s[1]][s[0]] = i === 0 ? '@' : 'o'; });
  return grid.map(r => r.join('')).join('\n');
}
let studioColor = '#C2410C';
function renderStudio() {
  const cv = $('asciiStage');
  if (!cv) return;
  const frame = studioScene === 'walk' ? renderWalk() :
    studioScene === 'banner' ? renderBanner() :
    studioScene === 'wave' ? renderWave() : renderDemoSnake();
  const lines = frame.split('\n');
  const fs = parseInt($('sizeRange').value, 10) || 16;
  const lh = fs * 1.15;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = cv.clientWidth || 900;
  const cssH = Math.max(180, lines.length * lh + 16);
  if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) {
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssH * dpr);
    cv.style.height = cssH + 'px';
  }
  const x = cv.getContext('2d');
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const night = document.body.classList.contains('night');
  const grad = x.createLinearGradient(0, 0, 0, cssH);
  grad.addColorStop(0, night ? '#101E33' : '#FFF6E9');
  grad.addColorStop(1, night ? '#0B1322' : '#FFEDD6');
  x.fillStyle = grad;
  x.fillRect(0, 0, cssW, cssH);
  x.font = `${fs}px "JetBrains Mono", ui-monospace, monospace`;
  x.fillStyle = studioColor;
  x.textBaseline = 'top';
  lines.forEach((line, row) => {
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch !== ' ') x.fillText(ch, 12 + c * fs * 0.6, 8 + row * lh);
    }
  });
}
let studioRaf = null, studioLast = 0, studioAcc = 0;
function studioInterval() {
  if (studioPlaying && !studioRaf) {
    studioLast = performance.now(); studioAcc = 0;
    const loop = (ts) => {
      if (!studioPlaying) { studioRaf = null; return; }
      const dt = Math.min(100, ts - studioLast); studioLast = ts; studioAcc += dt;
      const speed = parseInt($('speedRange').value, 10);
      if (studioAcc >= 120 - speed * 9) { studioAcc = 0; studioTick++; renderStudio(); }
      studioRaf = requestAnimationFrame(loop);
    };
    studioRaf = requestAnimationFrame(loop);
  } else if (!studioPlaying && studioRaf) {
    cancelAnimationFrame(studioRaf); studioRaf = null;
  }
}
document.querySelectorAll('.sceneBtn').forEach(b => b.onclick = () => {
  document.querySelectorAll('.sceneBtn').forEach(x => x.classList.toggle('active', x === b));
  studioScene = b.dataset.scene; studioTick = 0; renderStudio();
});
$('speedRange').oninput = e => { $('speedVal').textContent = e.target.value; };
$('sizeRange').oninput = e => { $('sizeVal').textContent = e.target.value; renderStudio(); };
document.querySelectorAll('.swatch').forEach(b => b.onclick = () => {
  document.querySelectorAll('.swatch').forEach(x => x.classList.toggle('active', x === b));
  studioColor = b.dataset.color;
  renderStudio();
});
$('studioPlay').onclick = () => {
  studioPlaying = !studioPlaying;
  $('studioPlay').textContent = studioPlaying ? '⏸️ Pause' : '▶️ Play';
  studioInterval();
};
$('asciiStage').onclick = () => {
  waveClicks++;
  $('waveCount').textContent = `Ferris waves 👋 ×${waveClicks} — click again!`;
  if (studioScene === 'walk') {
    jumpUntil = Date.now() + 700;
  } else if (window.anime) {
    anime({
      targets: '#asciiStage',
      keyframes: [
        { translateY: -16, duration: 120, easing: 'easeOutQuad' },
        { translateY: 0, duration: 420, easing: 'easeOutBounce' }
      ]
    });
  } else {
    const st = $('asciiStage');
    st.classList.add('hop');
    setTimeout(() => st.classList.remove('hop'), 320);
  }
};
if (reduced) $('studioPlay').textContent = '▶️ Play';
renderStudio(); studioInterval();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderStudio());

/* ---------- Lab tabs ---------- */
document.querySelectorAll('.labTab').forEach(b => b.onclick = () => {
  document.querySelectorAll('.labTab').forEach(x => {
    const on = x === b;
    x.classList.toggle('active', on);
    x.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('.labpanel').forEach(p => {
    const on = p.id === 'lab-' + b.dataset.labtab;
    p.classList.toggle('active', on);
    p.hidden = !on;
    p.setAttribute('aria-hidden', String(!on));
  });
});

/* ---------- Sort race (median of 3) ---------- */
function median3(a) { return [...a].sort((x, y) => x - y)[1]; }
$('raceBtn').onclick = async () => {
  try {
    await loadWasm();
    complete('lab');
    awardXP(15, 'Race run', 'race-first');
    const N = parseInt($('raceSize').value, 10);
    const btn = $('raceBtn'); btn.disabled = true; btn.textContent = 'Racing…';
    const rustTimes = [], jsTimes = [];
    let rustSum = 0, jsSum = 0, allMatch = true;
    for (let round = 0; round < 3; round++) {
      const ptr = wasm.bench_ptr();
      const view = new Uint32Array(wasm.memory.buffer, ptr, N);
      let x = 22222;
      for (let i = 0; i < N; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; view[i] = x % 100000000; }
      const jsArr = Uint32Array.from(view);
      let t0 = performance.now();
      rustSum = wasm.sort_u32(ptr, N) >>> 0;
      rustTimes.push(performance.now() - t0);
      t0 = performance.now();
      jsArr.sort();
      jsTimes.push(performance.now() - t0);
      jsSum = 0;
      for (let i = 0; i < N; i++) jsSum = (jsSum + Math.imul(jsArr[i], i + 1)) >>> 0;
      if (rustSum !== jsSum) allMatch = false;
    }
    const rustMs = median3(rustTimes), jsMs = median3(jsTimes);
    const fast = rustMs <= jsMs ? 'rust' : 'js';
    const min = Math.min(rustMs, jsMs), max = Math.max(rustMs, jsMs);
    $('rustTime').textContent = rustMs.toFixed(2) + ' ms (median)';
    $('jsTime').textContent = jsMs.toFixed(2) + ' ms (median)';
    $('rustBar').style.width = (fast === 'rust' ? 100 : Math.max(4, min / max * 100)) + '%';
    $('jsBar').style.width = (fast === 'js' ? 100 : Math.max(4, min / max * 100)) + '%';
    $('raceVerdict').innerHTML = allMatch
      ? `🏆 <span class="winner">${fast === 'rust' ? '🦀 Rust' : '🌐 JavaScript'} wins</span> ${(max / min).toFixed(2)}× · checksum identical ✓`
      : '⚠️ Checksum mismatch!';
    $('raceChecksum').innerHTML = `Weighted checksum: Rust <code>${rustSum}</code> = JS <code>${jsSum}</code> every round ${allMatch ? '✓' : '✗'} · Rust runs [${rustTimes.map(t => t.toFixed(1)).join(', ')}] ms · JS runs [${jsTimes.map(t => t.toFixed(1)).join(', ')}] ms · ${N.toLocaleString()} numbers`;
    btn.disabled = false; btn.textContent = '🏎️ Race!';
  } catch (e) {
    $('raceVerdict').innerHTML = '<span class="err">' + esc(e.message) + '</span>';
    $('raceBtn').disabled = false; $('raceBtn').textContent = '🏎️ Race!';
  }
};

/* ---------- Image filter race ---------- */
let imgMode = 1;
document.querySelectorAll('.filterChip[data-mode]').forEach(b => b.onclick = () => {
  document.querySelectorAll('.filterChip[data-mode]').forEach(x => x.classList.toggle('active', x === b));
  imgMode = parseInt(b.dataset.mode, 10);
});
function makePattern() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 360;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 640, 360);
  g.addColorStop(0, '#f74c00'); g.addColorStop(0.5, '#1e3a8a'); g.addColorStop(1, '#0f766e');
  x.fillStyle = g; x.fillRect(0, 0, 640, 360);
  let s = 1234567;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const cols = ['#ffd9a8', '#ffffff', '#f74c00', '#7dd3fc', '#86efac'];
  for (let i = 0; i < 90; i++) {
    x.fillStyle = cols[i % cols.length];
    x.globalAlpha = 0.25 + rnd() * 0.6;
    x.beginPath(); x.arc(rnd() * 640, rnd() * 360, 4 + rnd() * 30, 0, Math.PI * 2); x.fill();
  }
  x.globalAlpha = 0.9; x.fillStyle = '#ffffff';
  x.font = 'bold 110px sans-serif'; x.fillText('RUST', 36, 190);
  x.font = 'bold 34px sans-serif'; x.fillText('heavy jobs, handled', 40, 240);
  x.globalAlpha = 1;
  return c;
}
const patternCanvas = makePattern();
const srcCtx0 = $('imgSrc').getContext('2d');
srcCtx0.drawImage(patternCanvas, 0, 0);
const outCtx = $('imgOut').getContext('2d');
outCtx.drawImage(patternCanvas, 0, 0);

function jsApplyFilter(data, w, h, mode, radius) {
  let sum = 0;
  if (mode === 1) {
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.floor((data[i] * 2126 + data[i+1] * 7152 + data[i+2] * 722 + 5000) / 10000);
      data[i] = data[i+1] = data[i+2] = lum;
    }
  } else if (mode === 2) {
    for (let i = 0; i < data.length; i += 4) { data[i] = 255 - data[i]; data[i+1] = 255 - data[i+1]; data[i+2] = 255 - data[i+2]; }
  } else if (mode === 3) {
    const src = Uint8ClampedArray.from(data);
    const r = radius, count = (2 * r + 1) * (2 * r + 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let sr = 0, sg = 0, sb = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const j = (yy * w + xx) * 4;
          sr += src[j]; sg += src[j+1]; sb += src[j+2];
        }
      }
      const o = (y * w + x) * 4;
      data[o] = sr / count; data[o+1] = sg / count; data[o+2] = sb / count;
    }
  }
  for (let i = 0; i < data.length; i++) sum = (sum + data[i]) >>> 0;
  return sum;
}
$('imgRaceBtn').onclick = async () => {
  try {
    await loadWasm();
    const btn = $('imgRaceBtn'); btn.disabled = true; btn.textContent = 'Filtering…';
    const W = 640, H = 360, radius = parseInt($('blurRadius').value, 10);
    const orig = srcCtx0.getImageData(0, 0, W, H).data;
    const ptr = wasm.img_buf_ptr();
    new Uint8Array(wasm.memory.buffer, ptr, orig.length).set(orig);
    let t0 = performance.now();
    const rustSum = wasm.image_filter(ptr, orig.length, W, H, imgMode, radius) >>> 0;
    const rustMs = performance.now() - t0;
    const rustBytes = Uint8ClampedArray.from(new Uint8Array(wasm.memory.buffer, ptr, orig.length));
    outCtx.putImageData(new ImageData(rustBytes, W, H), 0, 0);
    const jsBytes = Uint8ClampedArray.from(orig);
    t0 = performance.now();
    const jsSum = jsApplyFilter(jsBytes, W, H, imgMode, radius);
    const jsMs = performance.now() - t0;
    let diffs = 0;
    for (let i = 0; i < rustBytes.length; i++) if (rustBytes[i] !== jsBytes[i]) diffs++;
    const fast = rustMs <= jsMs ? 'rust' : 'js';
    const min = Math.min(rustMs, jsMs), max = Math.max(rustMs, jsMs);
    $('imgRustTime').textContent = rustMs.toFixed(1) + ' ms';
    $('imgJsTime').textContent = jsMs.toFixed(1) + ' ms';
    $('imgRustBar').style.width = (fast === 'rust' ? 100 : Math.max(4, min / max * 100)) + '%';
    $('imgJsBar').style.width = (fast === 'js' ? 100 : Math.max(4, min / max * 100)) + '%';
    $('imgVerdict').innerHTML = diffs === 0 && rustSum === jsSum
      ? `🏆 <span class="winner">${fast === 'rust' ? '🦀 Rust' : '🌐 JavaScript'} wins</span> ${(max / min).toFixed(2)}× · checksum <code>${rustSum}</code> identical · <b>0 differing bytes</b> out of ${orig.length.toLocaleString()} — the picture on the right is Rust's output.`
      : `⚠️ mismatch: checksum Rust ${rustSum} vs JS ${jsSum}, ${diffs} differing bytes.`;
    btn.disabled = false; btn.textContent = '🏎️ Race filters!';
  } catch (e) {
    $('imgVerdict').innerHTML = '<span class="err">' + esc(e.message) + '</span>';
    $('imgRaceBtn').disabled = false; $('imgRaceBtn').textContent = '🏎️ Race filters!';
  }
};

/* ---------- Text Lab (Rust analyze_text) ---------- */
const SAMPLES = {
  log: [
    '2026-01-01 INFO server started on port 8080',
    '2026-01-01 INFO rust service warming up',
    '2026-01-01 WARN cache is cold, retrying',
    '2026-01-01 ERROR upstream timeout after 30s',
    '2026-01-01 INFO rust cache warmed in 12ms',
    '2026-01-01 DEBUG ferris the crab watches logs',
    '2026-01-01 INFO request completed status=200',
    '2026-01-01 ERROR rust panic avoided by type system'
  ].join('\n'),
  code: [
    'fn parallel_map<T, F, R>(items: &[T], threads: usize, f: F) -> Vec<R>',
    'where T: Sync, F: Fn(&T) -> R + Sync + Send, R: Send {',
    '    // Scoped threads borrow the slice — the compiler proves',
    '    // there are no data races, and work is stolen dynamically.',
    '    let next = AtomicUsize::new(0);',
    '    std::thread::scope(|scope| { /* workers here */ })',
    '}'
  ].join('\n'),
  plain: [
    'Rust is a programming language that makes it',
    'possible to write fast and reliable software.',
    'High performance, reliability, and productivity:',
    'that is the Rust promise. Developers love Rust',
    'because it prevents whole classes of bugs before',
    'the program even runs. No garbage collector,',
    'no fear of concurrency bugs — just safe, fast code',
    'that teams can maintain with confidence.'
  ].join('\n')
};
function loadSample() { $('textInput').value = SAMPLES[$('sampleSel').value]; }
$('sampleSel').onchange = loadSample;
loadSample();

$('analyzeBtn').onclick = async () => {
  try {
    await loadWasm();
    $('textOut').innerHTML = '<p class="muted">Rust is analyzing…</p>';
    const textBytes = enc.encode($('textInput').value).slice(0, 250000);
    const patBytes = enc.encode($('patInput').value || ' ');
    new Uint8Array(wasm.memory.buffer, wasm.text_buf_ptr(), textBytes.length).set(textBytes);
    new Uint8Array(wasm.memory.buffer, wasm.pat_buf_ptr(), patBytes.length).set(patBytes);
    wasm.analyze_text(textBytes.length, patBytes.length, $('icase').checked ? 1 : 0);
    const a = readState();
    const lines = $('textInput').value.split('\n');
    const matched = a.match_lines.map(n => `<div>${n}. ${esc(lines[n - 1] || '')}</div>`).join('');
    const top = a.top_words.map(w => `<span class="chip">${esc(w[0])} ×${w[1]}</span>`).join('');
    const cards = [['Bytes', a.bytes], ['Lines', a.lines], ['Words', a.words], ['Matches', a.matches]]
      .map(([k,v]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`).join('');
    $('textOut').innerHTML = `<div class="stats">${cards}</div>
      <h4 style="margin:8px 0 4px">Top words</h4><p>${top || '<span class="muted">none</span>'}</p>
      <h4 style="margin:8px 0 4px">Matching lines${a.truncated_more ? ' (first 50 shown)' : ''}</h4>
      <pre class="code">${matched || '<span class="muted">No lines match.</span>'}</pre>
      <p class="muted">Computed by Rust (WebAssembly) from the text above — nothing was uploaded.</p>`;
  } catch (e) {
    $('textOut').innerHTML = '<p class="err">' + esc(e.message) + '</p>';
  }
};

/* ---------- Cloud Harness: files, editor, terminal ---------- */
function miniDraw(st) {
  const c = $('snakeMini');
  if (!c || !st) return;
  drawSnakeOn(c.getContext('2d'), st, 260);
  const sc = $('snakeScore2');
  if (sc && st.score !== undefined) sc.textContent = st.score;
}

const POLYGLOT = {
  rust: String.raw`fn fnv1a32(data: &[u8]) -> u32 {
    let mut hash: u32 = 2166136261;
    for &byte in data {
        hash ^= u32::from(byte);
        hash = hash.wrapping_mul(16777619);
    }
    hash
}`,
  python: String.raw`def fnv1a32(data: bytes) -> int:
    hash_value = 2166136261
    for byte in data:
        hash_value ^= byte
        hash_value = (hash_value * 16777619) & 0xFFFFFFFF
    return hash_value`,
  javascript: String.raw`function fnv1a32(data) {
  let hash = 2166136261;
  for (const byte of data) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash;
}`,
  go: String.raw`func fnv1a32(data []byte) uint32 {
    var hash uint32 = 2166136261
    for _, b := range data {
        hash ^= uint32(b)
        hash *= 16777619
    }
    return hash
}`,
  cpp: String.raw`#include <cstdint>
#include <string]

uint32_t fnv1a32(const std::string& data) {
    uint32_t hash = 2166136261u;
    for (unsigned char byte : data) {
        hash ^= byte;
        hash *= 16777619u;
    }
    return hash;
}`
};
const FILES = {
  main: { tab:'🦀 main.rs', crumb:'src › main.rs', status:'src/main.rs', lang:'rust', code: String.raw`mod bench; mod cli; mod dupes; mod error;
mod games; mod search; mod serve; mod stats;
mod util; mod walker;

fn main() {
    std::process::exit(match real_main() {
        Ok(code) => code,
        Err(e) => {
            eprintln!("rustrush: error: {e}");
            e.exit_code()
        }
    });
}

fn real_main() -> Result<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match cli::parse(&args)? {
        Command::Search(a) => search::run(a),
        Command::Serve(a)  => serve::run(a),
        Command::Bench(a)  => bench::run(a),
    }
}` },
  serve: { tab:'🌐 serve.rs', crumb:'src › serve.rs', status:'src/serve.rs', lang:'rust', code: String.raw`// src/serve.rs — excerpt (full file in the repo)
pub struct AppState {
    pub root: PathBuf,
    snake: Mutex<HashMap<String, SnakeGame>>,
    guess: Mutex<HashMap<String, GuessGame>>,
    reaction: Mutex<HashMap<String, ReactionGame>>,
}

// Zero-dependency HTTP/1.1 on std::net::TcpListener.
// Routes (GET, JSON):
//   /api/health   /api/stats   /api/search   /api/dupes
//   /api/game/snake/new|state|move?sid=..&dir=..
//   /api/game/guess/new        /api/game/reaction/new
fn route(method: &str, target: &str, state: &AppState)
    -> (u16, &'static str, String)
{
    match (method, path) {
        ("GET", "/") => dashboard(state.root),
        ("GET", "/api/health") => json_ok(),
        ("GET", "/api/stats") => stats_json(params, root),
        ("GET", "/api/game/snake/new") => game_route(...),
    }
}` },
  games: { tab:'🐍 games.rs', crumb:'src › games.rs', status:'src/games.rs', lang:'rust', code: String.raw`// src/games.rs — excerpt: the authoritative Snake step
pub fn step(&mut self) {
    if !self.alive || self.won { return; }
    self.dir = self.pending;
    let (hx, hy) = *self.body.front().unwrap();
    let head = (hx + self.dir.0, hy + self.dir.1);
    let eats = head == self.food;

    if head.0 < 0 || head.0 >= W || head.1 < 0 || head.1 >= H {
        self.alive = false; return;
    }
    // tail tip vacates this tick unless eating
    let collides = self.body.iter().enumerate()
        .any(|(i, c)| *c == head && (eats || i + 1 != self.body.len()));
    if collides { self.alive = false; return; }

    self.body.push_front(head);
    if eats { self.score += 10; self.spawn_food(); }
    else { self.body.pop_back(); }
}` },
  util: { tab:'🧵 util.rs', crumb:'src › util.rs', status:'src/util.rs', lang:'rust', code: String.raw`// src/util.rs — the parallel executor (generic, scoped threads)
pub fn parallel_map<T, F, R>(items: &[T], threads: usize, f: F) -> Vec<R>
where
    T: Sync,
    F: Fn(&T) -> R + Sync + Send,
    R: Send,
{
    let next = AtomicUsize::new(0); // dynamic work-stealing
    std::thread::scope(|scope| {
        for _ in 0..worker_count {
            scope.spawn(|| {
                // borrow items + f; fetch next index; collect
            });
        }
    })
}` },
  wasm: { tab:'🌊 lib.rs · WASM', crumb:'wasm-snake › src › lib.rs', status:'wasm-snake/src/lib.rs', lang:'rust', code: String.raw`// wasm-snake/src/lib.rs — the SAME logic, compiled for browsers
#[no_mangle]
pub extern "C" fn snake_new(seed_lo: u32, seed_hi: u32) -> u32 { ... }

#[no_mangle]
pub extern "C" fn snake_move(dir_code: u32) -> u32 { ... }

#[no_mangle]
pub extern "C" fn sort_u32(ptr: u32, len: u32) -> u32 {
    let slice = unsafe {
        std::slice::from_raw_parts_mut(ptr as *mut u32, len as usize)
    };
    slice.sort_unstable();
    let mut h: u32 = 0;
    for (i, v) in slice.iter().enumerate() {
        h = h.wrapping_add(v.wrapping_mul(i as u32 + 1));
    }
    h
}` },
  cargo: { tab:'📦 Cargo.toml', crumb:'Cargo.toml', status:'Cargo.toml', lang:'toml', code: String.raw`[package]
name = "rustrush"
version = "1.0.0"
edition = "2021"
description = "Parallel code search & codebase analyzer — pure Rust stdlib"

[dependencies]
# none. zero crates. builds offline, anywhere.

[profile.release]
opt-level = 3
lto = true
codegen-units = 1` },
  readme: { tab:'📖 README.md', crumb:'README.md', status:'README.md', lang:'md', code: String.raw`# RustRush 🦀

One zero-dependency Rust binary:
CLI tool + web server + game server.

    cargo build --release
    ./target/release/rustrush serve --port 8080

- search   parallel text search (all cores)
- stats    codebase statistics
- dupes    duplicate finder by hash
- bench    1 thread vs all cores
- serve    this showcase UI + games

Live: https://rust-power-showcase.vercel.app` },
  index: { tab:'🎨 index.html', crumb:'docs › index.html', status:'docs/index.html', lang:'html', code: String.raw`<canvas id="snakeCv" width="400" height="400"></canvas>
<script>
  // The browser only draws — Rust (WebAssembly) decides.
  wasm.snake_move(dirCode);
  drawSnake(readState());
<\/script>` },
  fnvpy: { tab:'🐍 fnv.py', crumb:'polyglot › fnv.py', status:'fnv.py', lang:'py', code: POLYGLOT.python },
  fnvjs: { tab:'🌐 fnv.js', crumb:'polyglot › fnv.js', status:'fnv.js', lang:'js', code: POLYGLOT.javascript },
  fnvgo: { tab:'🐹 fnv.go', crumb:'polyglot › fnv.go', status:'fnv.go', lang:'go', code: POLYGLOT.go },
  fnvcpp: { tab:'💻 fnv.cpp', crumb:'polyglot › fnv.cpp', status:'fnv.cpp', lang:'cpp', code: POLYGLOT.cpp }
};
const RX_RUST = /(\/\/[^\n]*|<!--[\s\S]*?-->)|("(?:\\.|[^"\\])*")|\b(fn|let|mut|pub|struct|enum|impl|trait|match|use|mod|for|in|return|where|const|static|type|move|ref|dyn|break)\b|\b(\d[\d_]*)\b|\b([A-Z]\w*)\b|([a-z_]\w*)(?=\()/g;
const RX_HASH = /(#[^\n]*)|("(?:\\.|[^"\\])*")|\b(fn|let|mut|pub|struct|enum|impl|trait|match|use|mod|for|in|return|where|const|static|type|move|ref|dyn|break)\b|\b(\d[\d_]*)\b|\b([A-Z]\w*)\b|([a-z_]\w*)(?=\()/g;
function highlight(code, lang) {
  const rx = new RegExp((lang === 'toml' || lang === 'md' ? RX_HASH : RX_RUST).source, 'g');
  const escH = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let out = '', last = 0;
  for (const m of code.matchAll(rx)) {
    out += escH(code.slice(last, m.index));
    const cls = m[1] ? 'tk-c' : m[2] ? 'tk-s' : m[3] ? 'tk-k' : m[4] ? 'tk-n' : m[5] ? 'tk-t' : 'tk-f';
    out += '<span class="' + cls + '">' + escH(m[0]) + '</span>';
    last = m.index + m[0].length;
  }
  return out + escH(code.slice(last));
}
let currentFile = 'main';
function openFile(key, animate = true) {
  const f = FILES[key];
  if (!f) return;
  currentFile = key;
  document.querySelectorAll('.fileBtn').forEach(b => b.classList.toggle('active', b.dataset.file === key));
  $('activeTab').textContent = f.tab;
  $('crumb').textContent = f.crumb;
  const langLabel = {rust:'Rust', toml:'TOML', md:'Markdown', html:'HTML', py:'Python', js:'JavaScript', go:'Go', cpp:'C++'}[f.lang] || f.lang;
  $('statusFile').textContent = f.status + ' · ' + langLabel;
  const ed0 = $('editorEdit');
  if (ed0) { ed0.value = f.code; ed0.style.height = (f.code.split('\n').length * 21 + 24) + 'px'; }
  $('statusPos').textContent = 'Ln 1, Col 1';
  $('editorCodeRaw').textContent = f.code;
  const lines = f.code.split('\n');
  $('gutter').innerHTML = lines.map((_, i) => i + 1).join('<br>');
  $('editorCode').innerHTML = highlight(f.code, f.lang) + '\n<span class="cursorBlink"></span>';
  if (animate && window.anime && !reduced) {
    anime({ targets: '#editorCode', opacity: [0.25, 1], translateY: [6, 0], duration: 300, easing: 'easeOutQuad' });
  }
}
document.querySelectorAll('.fileBtn').forEach(b => b.onclick = () => {
  openFile(b.dataset.file);
  const f = FILES[b.dataset.file];
  const ll = {rust:'Rust', toml:'TOML', md:'Markdown', html:'HTML', py:'Python', js:'JavaScript', go:'Go', cpp:'C++'}[f.lang] || f.lang;
  termLine('switched → ' + f.status + ' [' + ll + ']', 'term-dim');
  complete('switch');
  awardXP(10, 'Explorer: opened another file', 'switch-first');
});
openFile('main', false);
$('editorCode').addEventListener('click', e => {
  const el = $('editorCode'), r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || 20, fs = parseFloat(cs.fontSize) || 13;
  const line = Math.max(1, Math.floor((e.clientY - r.top) / lh) + 1);
  const col = Math.max(1, Math.floor((e.clientX - r.left) / (fs * 0.6)) + 1);
  $('statusPos').textContent = `Ln ${line}, Col ${col}`;
});
function updateCaret() {
  const ta = $('editorEdit');
  const upto = ta.value.slice(0, ta.selectionStart);
  const parts = upto.split('\n');
  $('statusPos').textContent = `Ln ${parts.length}, Col ${parts[parts.length - 1].length + 1}`;
}
$('editToggle').onclick = () => {
  const h = $('harness');
  const editing = h.classList.toggle('editing');
  $('editToggle').textContent = editing ? '👁 View' : '✏️ Edit';
  if (editing) { $('editorEdit').focus(); updateCaret(); }
  else { FILES[currentFile].code = $('editorEdit').value; openFile(currentFile, false); }
};
$('editorEdit').addEventListener('input', () => {
  awardXP(5, 'First edit — now press ▶ Run', 'edit-first');
  const ta = $('editorEdit');
  const lines = ta.value.split('\n').length;
  ta.style.height = (lines * 21 + 24) + 'px';
  $('gutter').innerHTML = Array.from({length: lines}, (_, i) => i + 1).join('<br>');
  updateCaret();
});
['keyup', 'click', 'select'].forEach(ev => $('editorEdit').addEventListener(ev, updateCaret));
/* ---------- flocking simulation preview (Rust/WASM, replaces mini snake) ---------- */
const simCanvas = $('simCanvas');
const simCtx = simCanvas ? simCanvas.getContext('2d') : null;
let simRunning = true, simStarted = false, simLast = 0, simPrev = [], simVisible = true, lastPointerAt = 0;
async function simNew() {
  try {
    await loadWasm();
    if (!wasm.boids_new) return;
    const now = Date.now();
    wasm.boids_new(now >>> 0, Math.floor(now / 4294967296) >>> 0, 260);
    simStarted = true;
    simPrev = [];
    const sc = $('simCount');
    if (sc) sc.textContent = '260';
  } catch (_) {}
}
function drawBoidsOn(x, boids, W, H) {
  x.fillStyle = 'rgba(255,251,245,0.30)';
  x.fillRect(0, 0, W, H);
  const cols3 = ['#E4571D', '#0F766E', '#6D28D9'];
  const r = Math.max(2, W / 130);
  for (let i = 0; i < boids.length; i++) {
    const px = boids[i][0] / 100 * W, py = boids[i][1] / 100 * H;
    const prev = simPrev[i];
    if (prev) {
      x.strokeStyle = 'rgba(194,65,12,.20)';
      x.lineWidth = 1.4;
      x.beginPath();
      x.moveTo(prev[0] / 100 * W, prev[1] / 100 * H);
      x.lineTo(px, py);
      x.stroke();
    }
    x.fillStyle = cols3[i % 3];
    x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }
}
function drawBoids(boids) {
  if (simCtx) drawBoidsOn(simCtx, boids, 260, 260);
  const hc = $('simHeroCanvas');
  if (hc) drawBoidsOn(hc.getContext('2d'), boids, hc.width, hc.height);
  const hcount = $('simHeroCount');
  if (hcount) hcount.textContent = String(boids.length);
  simPrev = boids.map(p => [p[0], p[1]]);
}
function simLoop(ts) {
  requestAnimationFrame(simLoop);
  if (!wasm || !simStarted || document.hidden || !simVisible) { simLast = ts; return; }
  const dt = simLast ? Math.min(50, ts - simLast) : 16.7;
  simLast = ts;
  if (simRunning) {
    if (performance.now() - lastPointerAt > 3000) {
      wasm.boids_mouse(50 + 30 * Math.sin(ts / 2400), 50 + 22 * Math.sin(ts / 1700), 0.7);
    }
    wasm.boids_step(dt);
    const st = readState();
    if (st && st.boids) drawBoids(st.boids);
  }
}
if (simCanvas) {
  const toWorld = e => {
    const r = simCanvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100];
  };
  simCanvas.addEventListener('pointermove', e => {
    if (!wasm || !simStarted) return;
    lastPointerAt = performance.now();
    const [x, y] = toWorld(e);
    wasm.boids_mouse(x, y, 1);
    awardXP(5, 'Touched the flock', 'sim-first');
  }, { passive: true });
  simCanvas.addEventListener('pointerdown', e => {
    if (!wasm || !simStarted) return;
    const [x, y] = toWorld(e);
    wasm.boids_mouse(x, y, 1.6);
  });
  simCanvas.addEventListener('pointerleave', () => { if (wasm && simStarted) wasm.boids_mouse(50, 50, 0); });
  const heroCv = $('simHeroCanvas');
  if (heroCv) {
    const toWorldOn = (cv, e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100]; };
    heroCv.addEventListener('pointermove', e => { if (!wasm || !simStarted) return; lastPointerAt = performance.now(); const [x, y] = toWorldOn(heroCv, e); wasm.boids_mouse(x, y, 1); awardXP(5, 'Touched the flock', 'sim-first'); }, { passive: true });
    heroCv.addEventListener('pointerdown', e => { if (!wasm || !simStarted) return; lastPointerAt = performance.now(); const [x, y] = toWorldOn(heroCv, e); wasm.boids_mouse(x, y, 1.6); });
    heroCv.addEventListener('pointerleave', () => { if (wasm && simStarted) wasm.boids_mouse(50, 50, 0); });
    $('simNewHero').onclick = () => simNew();
    $('simPauseHero').onclick = () => $('simPause').click();
  }
  if (window.IntersectionObserver) {
    const simIO = new IntersectionObserver(es => { simVisible = es.some(en => en.isIntersecting); });
    simIO.observe(simCanvas);
    if (heroCv) simIO.observe(heroCv);
  }
  $('simNew').onclick = () => simNew();
  $('simPause').onclick = () => {
    simRunning = !simRunning;
    $('simPause').textContent = simRunning ? '⏸️ Pause' : '▶️ Resume';
    const hp = $('simPauseHero');
    if (hp) hp.textContent = simRunning ? '⏸️ Pause' : '▶️ Resume';
  };
  simNew();
  requestAnimationFrame(simLoop);
}

/* ---------- mini Rust interpreter (simulated, honestly labelled) ---------- */
function evalExpr(expr, env) {
  let pos = 0;
  const skip = () => { while (pos < expr.length && /\s/.test(expr[pos])) pos++; };
  function parseExpr() {
    let v = parseTerm();
    for (;;) { skip(); const op = expr[pos]; if (op !== '+' && op !== '-') break; pos++; const r = parseTerm(); v = op === '+' ? v + r : v - r; }
    return v;
  }
  function parseTerm() {
    let v = parseFactor();
    for (;;) {
      skip(); const op = expr[pos];
      if (op !== '*' && op !== '/' && op !== '%') break;
      pos++; const r = parseFactor();
      if ((op === '/' || op === '%') && r === 0) throw { code: 'simulated-panic', msg: 'attempt to divide by zero' };
      v = op === '*' ? v * r : op === '/' ? Math.trunc(v / r) : v % r;
    }
    return v;
  }
  function parseFactor() {
    skip();
    const ch = expr[pos];
    if (ch === '(') { pos++; const v = parseExpr(); skip(); if (expr[pos] !== ')') throw { code: 'E0425', msg: 'expected closing parenthesis' }; pos++; return v; }
    if (ch === '-') { pos++; return -parseFactor(); }
    if (ch === '"') {
      const m = /^"((?:\\.|[^"\\])*)"/.exec(expr.slice(pos));
      if (!m) throw { code: 'E0425', msg: 'unterminated string' };
      pos += m[0].length;
      return m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    const num = /^\d+/.exec(expr.slice(pos));
    if (num) { pos += num[0].length; return parseInt(num[0], 10); }
    const id = /^[A-Za-z_]\w*/.exec(expr.slice(pos));
    if (id) {
      pos += id[0].length;
      if (!(id[0] in env)) throw { code: 'E0425', msg: 'cannot find value `' + id[0] + '` in this scope — add a let binding first' };
      return env[id[0]];
    }
    throw { code: 'E0425', msg: 'unexpected token near “' + expr.slice(pos, pos + 12) + '”' };
  }
  const v = parseExpr(); skip();
  if (pos < expr.length) throw { code: 'E0308', msg: 'unexpected trailing characters in expression' };
  return v;
}
function splitArgs(s) {
  const parts = []; let depth = 0, cur = '', inStr = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { cur += c; if (c === '\\' && i + 1 < s.length) cur += s[++i]; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; cur += c; continue; }
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ',' && depth === 0) { parts.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}
function runEditorCode(code) {
  const env = {}, outs = [];
  const lines = code.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t || t.startsWith('//')) continue;
    try {
      const letM = /^let\s+(?:mut\s+)?([A-Za-z_]\w*)\s*(?::[^=]+)?=\s*(.+?);?\s*$/.exec(t);
      if (letM) {
        const ex = letM[2];
        const simple = !ex.includes('::') && !/\w\.\w/.test(ex) && !/[A-Za-z_]\w*\s*\(/.test(ex);
        if (simple) env[letM[1]] = evalExpr(ex, env);
        continue;
      }
      if (t.startsWith('println!')) {
        const inner = t.slice(t.indexOf('(') + 1, t.lastIndexOf(')'));
        const strM = /"((?:\\.|[^"\\])*)"/.exec(inner);
        if (!strM) throw { code: 'E0425', msg: 'println! needs a string format, e.g. println!("Hello!");' };
        const tpl = strM[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        const rest = inner.slice(strM.index + strM[0].length).replace(/^\s*,\s*/, '').replace(/,\s*$/, '');
        const args = rest ? splitArgs(rest).map(a => evalExpr(a, env)) : [];
        let ai = 0;
        outs.push(tpl.replace(/\{\}/g, () => ai < args.length ? String(args[ai++]) : '{}'));
        continue;
      }
      // declarations, calls, braces etc. are skipped by this mini interpreter
    } catch (e) { e.line = i + 1; throw e; }
  }
  return outs;
}
async function runEditorCmd() {
  const f = FILES[currentFile];
  const langLabel = {rust:'Rust', toml:'TOML', md:'Markdown', html:'HTML', py:'Python', js:'JavaScript', go:'Go', cpp:'C++'}[f.lang] || f.lang;
  const editing = $('harness').classList.contains('editing');
  complete('lab');
  const code = editing ? $('editorEdit').value : f.code;
  termLine(`   Compiling (simulated) ${f.status} [${langLabel}]…`, 'term-dim');
  await sleep(280);
  try {
    const outs = runEditorCode(code);
    if (outs.length) { await printLines(outs, 'term-ok'); awardXP(20, 'Your code ran', 'run-first'); }
    else await printLines([
      f.lang === 'rust' ? '(no println! output) — this file reads arguments but never prints. Try ✏️ Edit: add println!("Hello, Rust!"); then ▶ Run again.'
        : f.lang === 'toml' ? 'Not runnable — project configuration, not code. Open a .rs file and press ▶ Run.'
        : f.lang === 'md' ? 'Not runnable — documentation. Open a .rs file and press ▶ Run.'
        : 'HTML preview only — open a .rs file and press ▶ Run.',
      'Real rustc: https://play.rust-lang.org/'
    ], 'term-dim');
    await printLines(['— simulation finished (no binary produced)'], 'term-dim');
  } catch (e) {
    await printLines([
      'warning: simulated compiler — not rustc output',
      `error[${e.code || 'E0425'}]: ${e.msg}`,
      ` --> ${f.status}:${e.line || 1}`,
      '  = help: check that line in the editor, fix it, then ▶ Run again'
    ], 'term-err');
  }
}

/* ---------- simulated terminal ---------- */
const termOut = $('termOut'), termInput = $('termInput');
const sleep = ms => new Promise(r => setTimeout(r, reduced ? 0 : ms));
function termLine(text, cls = '') {
  const d = document.createElement('div');
  d.className = 'term-line ' + cls;
  d.textContent = text;
  termOut.appendChild(d);
  termOut.scrollTop = termOut.scrollHeight;
  return d;
}
async function printLines(lines, cls = '') {
  for (const l of lines) { termLine(l, cls); await sleep(110); }
}
async function execCmd(raw) {
  const cmdline = raw.trim();
  if (!cmdline) return;
  termLine('visitor@rustrush:~$ ' + cmdline, 'term-prompt');
  const parts = cmdline.split(/\s+/), cmd = parts[0].toLowerCase(), arg = parts.slice(1).join(' ');
  switch (cmd) {
    case 'help':
      await printLines([
        'Available commands:',
        '  bench            run the 1-thread vs 12-thread benchmark',
        '  stats            codebase statistics',
        '  search <term>    search the harness files shown on the left',
        '  ls               list files        cat <file>   open a file',
        '  run              run the code in the editor (mini interpreter)',
        '  learn            your next 3 steps, in 30 seconds',
        '  snake / play     start the Rust snake game',
        '  theme            toggle a warm sunset shift',
        '  whoami · date · version · clear'
      ]); break;
    case 'ls':
      await printLines([Object.values(FILES).map(f => f.status).join('   ')]); break;
    case 'cat': {
      const key = Object.keys(FILES).find(k => k.includes(arg.toLowerCase()) || FILES[k].status.toLowerCase().includes(arg.toLowerCase()));
      if (key) { openFile(key); await printLines(['opened ' + FILES[key].status + ' in the editor ↑'], 'term-ok'); }
      else await printLines(['cat: ' + (arg || '(no file)') + ' — try: cat main · cat games · cat wasm'], 'term-err');
      break;
    }
    case 'bench': {
      const bar = termLine('bench [░░░░░░░░░░] 0%');
      for (let p = 0; p <= 100; p += 20) { bar.textContent = `bench ${'█'.repeat(p / 10)}${'░'.repeat(10 - p / 10)} ${p}%`; await sleep(130); }
      await printLines([
        '600 matches · identical results on 1 and 12 threads',
        '(full native numbers live in the Why Rust bench below ↓)'
      ], 'term-ok');
      break;
    }
    case 'stats':
      await printLines([
        'src/: 12 files (11 Rust + showcase UI) · 2,882 lines incl. UI',
        'zero dependencies · one ~809 KB release binary',
        '0 servers contacted — this page runs in your browser'
      ]); break;
    case 'search': {
      if (!arg) { await printLines(['Usage: search <term>   e.g. search parallel_map'], 'term-err'); break; }
      const q = arg.toLowerCase(), hits = [];
      for (const f of Object.values(FILES)) {
        f.code.split('\n').forEach((ln, i) => { if (ln.toLowerCase().includes(q)) hits.push(`${f.status}:${i + 1}: ${ln.trim().slice(0, 64)}`); });
      }
      await printLines(hits.length ? [`${hits.length} match(es) for "${arg}" in the harness files:`, ...hits.slice(0, 6)] : [`no matches for "${arg}" in the shown files (full search: rustrush search)`], hits.length ? 'term-ok' : 'term-err');
      break;
    }
    case 'run': await runEditorCmd(); break;
    case 'learn':
      await printLines([
        'Rust in one line: fast, safe code that cannot crash from bad memory use.',
        'You just did the real loop: edit → Run. That is how Rust is learned.',
        'Next 1: change a word in the editor (✏️ Edit) and press ▶ Run again.',
        'Next 2: race Rust vs JS in the Lab, and upload a frame to encode.',
        'Next 3: open Docs below — The Book, chapter 1, takes 5 minutes.'
      ], 'term-ok'); break;
    case 'snake': case 'play': case 'game':
      await printLines(['🦀 Rust engine ready — steer with arrow keys / WASD or the D-pad.', 'The preview pane (→) and the big board below are the same live game.'], 'term-ok');
      await snakeNew();
      if (window.anime && !reduced) anime({ targets: '#snakeMini', scale: [0.94, 1], duration: 450, easing: 'easeOutBack(1.6)' });
      break;
    case 'theme': {
      document.body.classList.toggle('alt-theme');
      await printLines(['theme: ' + (document.body.classList.contains('alt-theme') ? 'sunset shift ON ✓' : 'classic paper ✓')]);
      break;
    }
    case 'whoami': await printLines(['visitor — a guest in the browser, not an SSH user'], 'term-ok'); break;
    case 'date': await printLines([new Date().toString()]); break;
    case 'version': await printLines(['rustrush 1.0.0 · rustc 1.100.1 · wasm32-unknown-unknown']); break;
    case 'clear': termOut.innerHTML = ''; break;
    default: await printLines([`rustrush: command not found: ${cmd} — try 'help'`], 'term-err');
  }
}
let hist = [], histIdx = -1, draft = '';
termInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const v = termInput.value;
    if (v.trim()) { hist.push(v.trim()); histIdx = hist.length; }
    termInput.value = '';
    execCmd(v);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (histIdx < 0) draft = termInput.value;
    histIdx = Math.max(0, histIdx - 1);
    if (hist[histIdx]) termInput.value = hist[histIdx];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    histIdx++;
    if (histIdx >= hist.length) { histIdx = hist.length; termInput.value = draft; }
    else termInput.value = hist[histIdx];
  }
});
termOut.addEventListener('click', () => termInput.focus());
$('harnessRun').onclick = async () => {
  $('harness').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
  termInput.focus();
  await execCmd('run');
};
(async () => {
  await sleep(600);
  await printLines([
    '🦀 RustRush Cloud Harness — simulated shell v1.0',
    'Workspace: rust-power-showcase · 11 Rust files · engine: WebAssembly in your browser',
    "Type 'help' and press Enter — try: bench · stats · search parallel_map · cat games · run"
  ], 'term-dim');
})();

/* ---------- Media Lab: upload -> frame -> Rust RLE roundtrip ---------- */
const mediaCanvas = $('mediaCanvas'), mediaCtx = mediaCanvas.getContext('2d');
const mediaOutCtx = $('mediaOut').getContext('2d');
let mediaReady = false;
mediaCtx.drawImage(patternCanvas, 0, 0);
mediaOutCtx.drawImage(patternCanvas, 0, 0);
function drawCover(src, vw, vh) {
  const cw = 640, ch = 360;
  const scale = Math.max(cw / vw, ch / vh);
  const dw = vw * scale, dh = vh * scale;
  mediaCtx.fillStyle = '#2B201A'; mediaCtx.fillRect(0, 0, cw, ch);
  mediaCtx.drawImage(src, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
  mediaReady = true;
  $('useMediaBtn').disabled = false;
  $('codecBtn').disabled = false;
}
function showMediaErr(msg) {
  const e = $('mediaErr');
  e.textContent = '⚠️ ' + msg;
  e.style.display = '';
}
$('mediaFile').addEventListener('change', () => {
  const file = $('mediaFile').files && $('mediaFile').files[0];
  if (!file) return;
  complete('lab');
  awardXP(10, 'Upload received — on-device', 'upload-first');
  const url = URL.createObjectURL(file);
  $('mediaInfo').textContent = `${file.name} · ${(file.size / 1024).toFixed(0)} KB — 🔒 stays on your device, processed at 640px in your browser`;
  $('mediaErr').style.display = 'none';
  if (file.type.startsWith('video/')) {
    const v = $('mediaVideo');
    v.src = url; v.style.display = '';
    $('grabFrameBtn').disabled = false;
    v.onloadeddata = () => drawCover(v, v.videoWidth || 640, v.videoHeight || 360);
    v.onerror = () => showMediaErr('This video codec is not supported in your browser. Try a short MP4 (H.264) or WebM clip — or upload an image instead.');
  } else if (file.type.startsWith('image/')) {
    $('mediaVideo').style.display = 'none';
    $('grabFrameBtn').disabled = true;
    const img = new Image();
    img.onload = () => drawCover(img, img.naturalWidth || 640, img.naturalHeight || 360);
    img.onerror = () => showMediaErr('That image could not be decoded by your browser. Try a PNG, JPEG or WebP instead.');
    img.src = url;
  } else {
    showMediaErr('Please choose an image or a video file.');
  }
});
const dzEl = document.querySelector('.dropzone');
if (dzEl) {
  ['dragenter', 'dragover'].forEach(ev => dzEl.addEventListener(ev, e => { e.preventDefault(); dzEl.style.borderColor = 'var(--brand)'; }));
  ['dragleave', 'drop'].forEach(ev => dzEl.addEventListener(ev, e => { e.preventDefault(); dzEl.style.borderColor = ''; }));
  dzEl.addEventListener('drop', e => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    const dt = new DataTransfer();
    dt.items.add(f);
    $('mediaFile').files = dt.files;
    $('mediaFile').dispatchEvent(new Event('change'));
  });
}
$('grabFrameBtn').onclick = () => {
  const v = $('mediaVideo');
  if (v.readyState >= 2) drawCover(v, v.videoWidth || 640, v.videoHeight || 360);
};
$('useMediaBtn').onclick = () => {
  if (!mediaReady) return;
  srcCtx0.drawImage(mediaCanvas, 0, 0);
  document.querySelector('[data-labtab="image"]').click();
  showToast('Race source updated ✓ — open the Image Filters tab');
};
$('codecBtn').onclick = async () => {
  try {
    await loadWasm();
    if (!wasm.rle_encode) throw new Error('RLE exports missing — reload the page');
    const btn = $('codecBtn'); btn.disabled = true; btn.textContent = 'Encoding…';
    const orig = mediaCtx.getImageData(0, 0, 640, 360).data;
    const ptr = wasm.img_buf_ptr();
    new Uint8Array(wasm.memory.buffer, ptr, orig.length).set(orig);
    const encLen = wasm.rle_encode(ptr, orig.length) >>> 0;
    const encBytes = Uint8ClampedArray.from(new Uint8Array(wasm.memory.buffer, wasm.rle_buf_ptr(), encLen));
    const decLen = wasm.rle_decode(encLen) >>> 0;
    const decBytes = Uint8ClampedArray.from(new Uint8Array(wasm.memory.buffer, ptr, decLen));
    let diffs = Math.abs(decLen - orig.length);
    for (let i = 0; i < Math.min(decLen, orig.length); i++) if (decBytes[i] !== orig[i]) diffs++;
    if (diffs === 0) awardXP(20, 'Encode→decode roundtrip', 'codec-first');
    if (decLen === orig.length) mediaOutCtx.putImageData(new ImageData(decBytes, 640, 360), 0, 0);
    const ratio = orig.length ? (encLen / orig.length * 100) : 0;
    $('codecOrigSize').textContent = orig.length.toLocaleString() + ' bytes';
    $('codecEncSize').textContent = encLen.toLocaleString() + ' bytes (' + ratio.toFixed(1) + '%)';
    $('codecOrigBar').style.width = '100%';
    $('codecEncBar').style.width = Math.max(2, Math.min(100, ratio)) + '%';
    $('codecVerdict').innerHTML = diffs === 0
      ? `🏆 <span class="winner">Lossless roundtrip ✓</span> — Rust encoded ${orig.length.toLocaleString()} → ${encLen.toLocaleString()} bytes (${ratio.toFixed(1)}%), decoded back with <b>0 differing bytes</b>. Toy RLE ≠ AV1: real rav1e uses prediction, transforms &amp; entropy coding for lossy delivery.`
      : `<span class="err">⚠️ Decode mismatch: ${diffs.toLocaleString()} differing bytes. Real codecs verify exactly like this before anyone sees a glitch.</span>`;
    btn.disabled = false; btn.textContent = '📦 Encode → Decode (Rust RLE)';
  } catch (e) {
    $('codecVerdict').innerHTML = '<span class="err">⚠️ ' + esc(e.message) + '</span>';
    $('codecBtn').disabled = false; $('codecBtn').textContent = '📦 Encode → Decode (Rust RLE)';
  }
};

/* ---------- Polyglot Lab: FNV-1a in 5 languages, Rust+JS live ---------- */
let polyCurrent = 'rust';
function showPoly(lang) {
  polyCurrent = lang;
  document.querySelectorAll('.polyChip').forEach(b => b.classList.toggle('active', b.dataset.poly === lang));
  const hlLang = {rust:'rust', python:'py', javascript:'js', go:'go', cpp:'cpp'}[lang] || 'rust';
  $('polyCode').innerHTML = highlight(POLYGLOT[lang], hlLang);
}
document.querySelectorAll('.polyChip').forEach(b => b.onclick = () => showPoly(b.dataset.poly));
$('polyCopy').onclick = () => copyText(POLYGLOT[polyCurrent], polyCurrent + ' fnv1a32');
showPoly('rust');
$('fnvRun').onclick = async () => {
  try {
    await loadWasm();
    const bytes = enc.encode($('fnvInput').value);
    const ptr = wasm.img_buf_ptr();
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const rustH = wasm.fnv1a32_buf(ptr, bytes.length) >>> 0;
    let jsH = 2166136261;
    for (const b of bytes) { jsH ^= b; jsH = Math.imul(jsH, 16777619) >>> 0; }
    const hx = h => '0x' + h.toString(16).toUpperCase().padStart(8, '0');
    $('fnvRustOut').textContent = hx(rustH);
    $('fnvJsOut').textContent = hx(jsH);
    $('fnvVerdict').innerHTML = rustH === jsH ? '<span class="winner">identical ✓</span>' : '<span class="err">mismatch!</span>';
    if (rustH === jsH) awardXP(15, 'Polyglot hash verified', 'fnv-first');
  } catch (e) {
    $('fnvVerdict').innerHTML = '<span class="err">' + esc(e.message) + '</span>';
  }
};

/* ---------- Rust Tools: JSON / Base64 / CSV (Rust-WASM) ---------- */
async function writeTextBuf(str) {
  const bytes = enc.encode(str);
  const ptr = wasm.text_buf_ptr();
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  return bytes.length;
}
async function runJsonTool(mode) {
  try {
    await loadWasm();
    const input = $('jsonInput').value.slice(0, 6000);
    const len = await writeTextBuf(input);
    wasm.json_tool(wasm.text_buf_ptr(), len, mode);
    const r = readState();
    if (r.ok) {
      $('jsonOut').textContent = r.output;
      $('jsonStatus').textContent = '✓ valid JSON (' + input.length + ' chars in)';
      $('jsonStatus').style.color = 'var(--green)';
      awardXP(15, 'JSON validated by Rust', 'json-first');
    } else {
      $('jsonOut').textContent = '';
      $('jsonStatus').textContent = '✗ ' + r.error + ' at char ' + r.pos;
      $('jsonStatus').style.color = '#B91C1C';
    }
  } catch (e) {
    $('jsonStatus').textContent = '⚠️ ' + e.message;
  }
}
$('jsonPretty').onclick = () => runJsonTool(0);
$('jsonMinify').onclick = () => runJsonTool(1);
$('b64Enc').onclick = async () => {
  try {
    await loadWasm();
    const bytes = enc.encode($('b64Input').value);
    const tp = wasm.text_buf_ptr();
    new Uint8Array(wasm.memory.buffer, tp, bytes.length).set(bytes);
    const outLen = wasm.b64_encode(bytes.length) >>> 0;
    $('b64Out').textContent = dec.decode(new Uint8Array(wasm.memory.buffer, wasm.rle_buf_ptr(), outLen));
    $('b64Status').textContent = `✓ ${bytes.length} bytes → ${outLen} chars`;
    awardXP(15, 'Base64 encoded by Rust', 'b64-first');
  } catch (e) { $('b64Status').textContent = '⚠️ ' + e.message; }
};
$('b64Dec').onclick = async () => {
  try {
    await loadWasm();
    const bytes = enc.encode($('b64Input').value.trim());
    const tp = wasm.text_buf_ptr();
    new Uint8Array(wasm.memory.buffer, tp, bytes.length).set(bytes);
    const outLen = wasm.b64_decode(bytes.length);
    if (outLen < 0) {
      $('b64Status').textContent = '✗ invalid Base64 at char ' + wasm.b64_error_pos();
      $('b64Status').style.color = '#B91C1C';
      return;
    }
    $('b64Status').style.color = '';
    $('b64Out').textContent = dec.decode(new Uint8Array(wasm.memory.buffer, wasm.img_buf_ptr(), outLen));
    $('b64Status').textContent = `✓ decoded ${bytes.length} chars → ${outLen} bytes`;
    awardXP(15, 'Base64 decoded by Rust', 'b64dec-first');
  } catch (e) { $('b64Status').textContent = '⚠️ ' + e.message; }
};
$('csvRun').onclick = async () => {
  try {
    await loadWasm();
    const input = $('csvInput').value.slice(0, 12000);
    const len = await writeTextBuf(input);
    wasm.csv_tool(wasm.text_buf_ptr(), len);
    const r = readState();
    if (r.ok) {
      $('csvOut').textContent = r.output;
      $('csvStatus').textContent = '✓ converted by Rust';
      $('csvStatus').style.color = 'var(--green)';
      awardXP(15, 'CSV converted by Rust', 'csv-first');
    } else {
      $('csvOut').textContent = '';
      $('csvStatus').textContent = '✗ ' + r.error;
      $('csvStatus').style.color = '#B91C1C';
    }
  } catch (e) { $('csvStatus').textContent = '⚠️ ' + e.message; }
};

/* ---------- 3D Maze (Rust raycaster) ---------- */
let mazeRunning = true, mazeStarted = false, mazeLast = 0, mazeKeys = 0, mazeDragDx = 0, mazeMap = null;
const mazeCv = $('mazeCv');
async function mazeNew() {
  try {
    await loadWasm();
    if (!wasm.maze_new) return;
    wasm.maze_new();
    mazeStarted = true;
    const st = readState();
    if (st && st.map) mazeMap = st.map.split('/');
    $('mazeStatus').textContent = 'Engine ready — WASD / arrows to walk, drag to look';
  } catch (e) { $('mazeStatus').textContent = '⚠️ ' + e.message; }
}
function drawMinimap(st) {
  if (!mazeMap || !st || st.px === undefined) return;
  const x = mazeCv.getContext('2d');
  const cell = 8, ox = 480 - 16 * cell - 8, oy = 8;
  x.fillStyle = 'rgba(255,251,245,.82)';
  x.fillRect(ox - 2, oy - 2, 16 * cell + 4, 16 * cell + 4);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 16; c++) {
      if ((mazeMap[r] || '')[c] === '#') {
        x.fillStyle = '#C2410C';
        x.fillRect(ox + c * cell, oy + r * cell, cell - 1, cell - 1);
      }
    }
  }
  const px = ox + st.px * cell, py = oy + st.py * cell;
  x.fillStyle = '#0F766E';
  x.beginPath(); x.arc(px, py, 3, 0, Math.PI * 2); x.fill();
  x.strokeStyle = '#0F766E'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(px, py);
  x.lineTo(px + Math.cos(st.a) * 12, py + Math.sin(st.a) * 12); x.stroke();
}
function mazeLoop(ts) {
  requestAnimationFrame(mazeLoop);
  if (!wasm || !mazeStarted || document.hidden) { mazeLast = ts; return; }
  const panel = $('lab-maze');
  if (!panel || !panel.classList.contains('active')) { mazeLast = ts; return; }
  const dt = mazeLast ? Math.min(50, ts - mazeLast) : 16.7;
  mazeLast = ts;
  if (mazeRunning) {
    wasm.maze_step(dt, mazeKeys, mazeDragDx);
    mazeDragDx = 0;
    const st = readState();
    const len = 480 * 320 * 4;
    const bytes = new Uint8ClampedArray(wasm.memory.buffer, wasm.img_buf_ptr(), len);
    mazeCv.getContext('2d').putImageData(new ImageData(bytes, 480, 320), 0, 0);
    drawMinimap(st);
    awardXP(10, 'Entered the 3D maze', 'maze-first');
  }
}
const MAZE_KEY_BITS = {KeyW:1, ArrowUp:1, KeyS:2, ArrowDown:2, KeyA:4, ArrowLeft:4, KeyD:8, ArrowRight:8};
addEventListener('keydown', e => {
  const bit = MAZE_KEY_BITS[e.code];
  if (!bit) return;
  const panel = $('lab-maze');
  if (!panel || !panel.classList.contains('active')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  e.preventDefault();
  mazeKeys |= bit;
});
addEventListener('keyup', e => {
  const bit = MAZE_KEY_BITS[e.code];
  if (bit) mazeKeys &= ~bit;
});
document.querySelectorAll('[data-mkey]').forEach(b => {
  const bit = parseInt(b.dataset.mkey, 10);
  b.addEventListener('pointerdown', e => { e.preventDefault(); mazeKeys |= bit; });
  const off = e => { e.preventDefault(); mazeKeys &= ~bit; };
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('pointercancel', off);
});
if (mazeCv) {
  let lastX = null;
  mazeCv.addEventListener('pointerdown', e => {
    lastX = e.clientX;
    try { mazeCv.setPointerCapture(e.pointerId); } catch (_) {}
  });
  mazeCv.addEventListener('pointermove', e => {
    if (lastX === null) return;
    mazeDragDx += e.clientX - lastX;
    lastX = e.clientX;
  });
  const endDrag = () => { lastX = null; };
  mazeCv.addEventListener('pointerup', endDrag);
  mazeCv.addEventListener('pointercancel', endDrag);
  $('mazeNew').onclick = () => mazeNew();
  $('mazePause').onclick = () => {
    mazeRunning = !mazeRunning;
    $('mazePause').textContent = mazeRunning ? '⏸️ Pause' : '▶️ Resume';
  };
  mazeNew();
  requestAnimationFrame(mazeLoop);
}

/* ---------- Mandelbrot explorer (Rust, on-demand render) ---------- */
async function renderMandel() {
  try {
    await loadWasm();
    if (!wasm.mandel_render) return;
    const iters = parseInt($('mandelIter').value, 10);
    const t0 = performance.now();
    wasm.mandel_render(512, 384, iters);
    const ms = performance.now() - t0;
    const bytes = new Uint8ClampedArray(wasm.memory.buffer, wasm.img_buf_ptr(), 512 * 384 * 4);
    $('mandelCv').getContext('2d').putImageData(new ImageData(bytes, 512, 384), 0, 0);
    $('mandelInfo').textContent = `span ×${wasm.mandel_span().toExponential(2)} · rendered in ${ms.toFixed(0)} ms (${iters} iterations)`;
  } catch (e) {
    $('mandelInfo').textContent = '⚠️ ' + e.message;
  }
}
$('mandelCv').addEventListener('click', async e => {
  await loadWasm();
  if (!wasm.mandel_zoom_at) return;
  const r = $('mandelCv').getBoundingClientRect();
  const px = (e.clientX - r.left) / r.width * 512;
  const py = (e.clientY - r.top) / r.height * 384;
  wasm.mandel_zoom_at(px, py, 512, 384, e.shiftKey ? 2.0 : 0.55);
  renderMandel();
  awardXP(10, 'Zoomed into infinity', 'mandel-first');
});
$('mandelReset').onclick = async () => { await loadWasm(); wasm.mandel_reset(); renderMandel(); };
$('mandelIter').onchange = renderMandel;
renderMandel();

/* ---------- N-body gravity sandbox (Rust/WASM) ---------- */
let nbodyRunning = true, nbodyStarted = false, nbodyLast = 0, nbodyPrev = [];
const nbodyCv = $('nbodyCv');
async function nbodyNew() {
  try {
    await loadWasm();
    if (!wasm.nbody_new) return;
    const now = Date.now();
    wasm.nbody_new(now >>> 0, Math.floor(now / 4294967296) >>> 0, 220);
    nbodyStarted = true;
    nbodyPrev = [];
    const c = $('nbodyCount');
    if (c) c.textContent = '221';
  } catch (_) {}
}
function drawNbody(bodies) {
  if (!nbodyCv) return;
  const x = nbodyCv.getContext('2d');
  const W = 520, H = 360;
  x.fillStyle = 'rgba(255,251,245,0.30)';
  x.fillRect(0, 0, W, H);
  const cols3 = ['#0F766E', '#6D28D9', '#E4571D'];
  for (let i = 0; i < bodies.length; i++) {
    const px = bodies[i][0] / 100 * W, py = bodies[i][1] / 69.23 * H;
    const prev = nbodyPrev[i];
    if (prev) {
      x.strokeStyle = 'rgba(194,65,12,.18)';
      x.lineWidth = 1.2;
      x.beginPath();
      x.moveTo(prev[0] / 100 * W, prev[1] / 69.23 * H);
      x.lineTo(px, py);
      x.stroke();
    }
    const m = bodies[i][2];
    if (m > 100) {
      const g = x.createRadialGradient(px, py, 0, px, py, 24);
      g.addColorStop(0, 'rgba(247,115,22,.55)');
      g.addColorStop(1, 'rgba(247,115,22,0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(px, py, 24, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#F97316';
      x.beginPath(); x.arc(px, py, 7, 0, Math.PI * 2); x.fill();
    } else {
      x.fillStyle = cols3[i % 3];
      x.beginPath(); x.arc(px, py, 1.6 + Math.sqrt(m), 0, Math.PI * 2); x.fill();
    }
  }
  nbodyPrev = bodies.map(p => [p[0], p[1]]);
  const c = $('nbodyCount');
  if (c) c.textContent = String(bodies.length);
}
function nbodyLoop(ts) {
  requestAnimationFrame(nbodyLoop);
  if (!wasm || !nbodyStarted || document.hidden) { nbodyLast = ts; return; }
  const panel = $('lab-nbody');
  if (!panel || !panel.classList.contains('active')) { nbodyLast = ts; return; }
  const dt = nbodyLast ? Math.min(50, ts - nbodyLast) : 16.7;
  nbodyLast = ts;
  if (nbodyRunning) {
    wasm.nbody_step(dt);
    const st = readState();
    if (st && st.bodies) drawNbody(st.bodies);
  }
}
if (nbodyCv) {
  let dragStart = null;
  const toWorld = e => {
    const r = nbodyCv.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 69.23];
  };
  nbodyCv.addEventListener('pointerdown', e => {
    dragStart = toWorld(e);
    try { nbodyCv.setPointerCapture(e.pointerId); } catch (_) {}
  });
  nbodyCv.addEventListener('pointerup', e => {
    if (!dragStart || !wasm || !nbodyStarted) return;
    const [x1, y1] = dragStart;
    const [x2, y2] = toWorld(e);
    dragStart = null;
    let vx = (x2 - x1) / 0.35, vy = (y2 - y1) / 0.35;
    const sp = Math.hypot(vx, vy);
    if (sp > 30) { vx *= 30 / sp; vy *= 30 / sp; }
    wasm.nbody_spawn(x1, y1, vx, vy);
    const st = readState();
    if (st && st.bodies) drawNbody(st.bodies);
    awardXP(10, 'Launched a planet', 'nbody-first');
  });
  $('nbodyNew').onclick = () => nbodyNew();
  $('nbodyPause').onclick = () => {
    nbodyRunning = !nbodyRunning;
    $('nbodyPause').textContent = nbodyRunning ? '⏸️ Pause' : '▶️ Resume';
  };
  nbodyNew();
  requestAnimationFrame(nbodyLoop);
}

/* Entrances are handled by motion-layer.js (Motion One) so content stays visible if a CDN fails. */

/* ---------- guided tour progression + scroll progress ---------- */
let tourDone = {};
try { tourDone = JSON.parse(localStorage.getItem('tour-v1') || '{}'); } catch (_) { tourDone = {}; }
const TOUR_IDS = ['switch', 'play', 'systems', 'lab', 'learn'];
function renderTour() {
  let n = 0;
  document.querySelectorAll('.tourstep').forEach(a => {
    const done = !!tourDone[a.dataset.tour];
    a.classList.toggle('done', done);
    if (done) n++;
  });
  const tc = $('tourCount');
  if (tc) tc.textContent = n === TOUR_IDS.length ? '🏆 Tour 100%' : `Tour ${n}/5`;
  return n;
}
function complete(id) {
  if (!TOUR_IDS.includes(id) || tourDone[id]) return;
  tourDone[id] = 1;
  try { localStorage.setItem('tour-v1', JSON.stringify(tourDone)); } catch (_) {}
  const n = renderTour();
  const msgs = {
    switch: 'Explorer — there was more than one file.',
    play: 'Snake started — chase 5 points.',
    systems: 'Systems understood — the journey is the product.',
    lab: 'Lab counted — race, upload or run something.',
    learn: 'Trust model unlocked — ownership, borrowing, drop.'
  };
  showToast(n === TOUR_IDS.length ? '🏆 100% tour complete — you explored Rust like a builder!' : `${msgs[id]} ${n}/5`);
  if (window.anime && !reduced) anime({ targets: '#tourCount', scale: [1.25, 1], duration: 500, easing: 'easeOutBack(2)' });
}
renderTour();
const learnIO = new IntersectionObserver(es => {
  if (es[0].isIntersecting) { complete('learn'); awardXP(10, 'Started the trust course', 'learn-first'); learnIO.disconnect(); }
}, { threshold: 0.2 });
if ($('learn')) learnIO.observe($('learn'));
const progEl = $('topProgress');
if (progEl) {
  let progTicking = false;
  addEventListener('scroll', () => {
    if (progTicking) return; progTicking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      const pct = max > 0 ? (h.scrollTop / max * 100) : 0;
      progEl.style.width = pct + '%';
      progEl.setAttribute('aria-valuenow', String(Math.round(pct)));
      progTicking = false;
    });
  }, { passive: true });
}

/* ---------- XP gamification (first-time awards, anti-farm) ---------- */
const XP_LEVELS = [
  { min: 0, name: 'Lv.1 Sprout 🌱' },
  { min: 50, name: 'Lv.2 Explorer 🧭' },
  { min: 140, name: 'Lv.3 Builder 🛠️' },
  { min: 230, name: 'Lv.4 Systems Thinker ⚙️' },
  { min: 320, name: 'Lv.5 Rustacean 🦀' }
];
function levelForXp(xp) {
  let cur = XP_LEVELS[0], next = null;
  for (let i = 0; i < XP_LEVELS.length; i++) {
    if (xp >= XP_LEVELS[i].min) { cur = XP_LEVELS[i]; next = XP_LEVELS[i + 1] || null; }
  }
  const pct = next ? Math.min(100, Math.max(0, (xp - cur.min) / (next.min - cur.min) * 100)) : 100;
  return { name: cur.name, pct, next };
}
let xpTotal = 0, xpAwarded = {};
try { xpTotal = parseInt(localStorage.getItem('rustxp-v1') || '0', 10) || 0; } catch (_) {}
function renderXp(pop) {
  const lv = levelForXp(xpTotal);
  if ($('xpLevel')) $('xpLevel').textContent = lv.name;
  if ($('xpText')) $('xpText').textContent = xpTotal + ' XP';
  if ($('xpFill')) $('xpFill').style.width = lv.pct + '%';
  if (pop && window.anime && !reduced) anime({ targets: '#xpHud', scale: [1.12, 1], duration: 450, easing: 'easeOutBack(2)' });
}
function awardXP(n, label, onceKey) {
  if (onceKey) { if (xpAwarded[onceKey]) return; xpAwarded[onceKey] = 1; }
  const before = levelForXp(xpTotal).name;
  xpTotal += n;
  try { localStorage.setItem('rustxp-v1', String(xpTotal)); } catch (_) {}
  renderXp(true);
  const after = levelForXp(xpTotal).name;
  showToast(after !== before ? `🎉 Level up! ${after} · +${n} XP` : `⭐ +${n} XP — ${label}`);
  try { window.dispatchEvent(new CustomEvent('rustrush:xp', { detail: { amount: n, label, total: xpTotal, levelUp: after !== before, level: after } })); } catch (_) {}
}
renderXp(false);
let snakeMilestones = {};
function checkMilestones(score) {
  const table = [[20, 15, 'Warming Up'], [50, 25, 'Grid Runner'], [100, 40, 'Snake Charmer']];
  for (const [m, xp, badge] of table) {
    if (score >= m && !snakeMilestones[m]) {
      snakeMilestones[m] = 1;
      awardXP(xp, `${m} points — ${badge} badge 🐍`, 'snake-' + m);
    }
  }
}

/* ---------- proximity interactions (fine pointers only) ---------- */
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches && !reduced) {
  document.querySelectorAll('button, .tourstep, nav.topnav a').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${Math.max(-12, Math.min(12, dx * 0.12))}px, ${Math.max(-12, Math.min(12, dy * 0.18))}px)`;
    }, { passive: true });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('pointermove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    }, { passive: true });
  });
  const ring = $('cursorRing');
  if (ring) {
    let tx = -100, ty = -100, x = -100, y = -100, s = 1, ts = 1;
    addEventListener('pointermove', e => {
      tx = e.clientX; ty = e.clientY;
      ring.classList.add('on');
      ts = e.target.closest('button, a, input, textarea, select, canvas, .card') ? 1.65 : 1;
    }, { passive: true });
    (function cursorLoop() {
      x += (tx - x) * 0.18; y += (ty - y) * 0.18; s += (ts - s) * 0.18;
      ring.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${s})`;
      requestAnimationFrame(cursorLoop);
    })();
  }
}

/* ---------- pipeline dot widths (transform-only travel) ---------- */
function setTrackWidths() {
  document.querySelectorAll('.ptrack').forEach(t => t.style.setProperty('--tw', Math.max(0, t.clientWidth - 11) + 'px'));
}
setTrackWidths();
addEventListener('resize', setTrackWidths);

/* ---------- tabbed views: header nav switches pages, hash deep-links ---------- */
const VIEW_MAP = {play:'home', home:'home', learn:'learn', lab:'lab', systems:'systems', studio:'studio', code:'code', harnessSec:'code', harness:'code', why:'why', heavy:'why', docs:'docs', build:'docs'};
const VIEW_ORDER = ['home', 'learn', 'lab', 'systems', 'studio', 'code', 'why', 'docs'];
function showView(name, anchorId, push = true) {
  if (VIEW_MAP[name]) name = VIEW_MAP[name];
  if (!document.getElementById('view-' + name)) name = 'home';
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  document.querySelectorAll('nav.topnav a[href^="#"]').forEach(a => {
    const href = a.getAttribute('href') || '';
    const on = VIEW_MAP[href.slice(1)] === name;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.body.dataset.view = name;
  document.documentElement.classList.remove('rr-route-pending');
  if (push) { try { history.pushState(null, '', '#/' + name); } catch (_) {} }
  if (anchorId) {
    requestAnimationFrame(() => {
      const t = document.getElementById(anchorId);
      if (t) t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    });
  } else {
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'instant' });
  }
  try { window.dispatchEvent(new CustomEvent('rustrush:view', { detail: { name, anchorId } })); } catch (_) {}
}
function viewFromHash() {
  const h = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  let view = VIEW_MAP[h] || (document.getElementById('view-' + h) ? h : null);
  if (!view) {
    const target = document.getElementById(h);
    const owner = target && target.closest('.view');
    if (owner) view = owner.id.replace(/^view-/, '');
  }
  return { id: h, view };
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href').slice(1);
  if (id === 'main') return;
  const view = VIEW_MAP[id];
  if (!view) return;
  e.preventDefault();
  showView(view, id, true);
});
document.querySelectorAll('[onclick*="scrollIntoView"]').forEach(el => {
  const m = /getElementById\('(\w+)'\)/.exec(el.getAttribute('onclick') || '');
  if (!m) return;
  el.removeAttribute('onclick');
  el.addEventListener('click', () => showView(VIEW_MAP[m[1]] || 'home', m[1], true));
});
addEventListener('hashchange', () => {
  const { id, view } = viewFromHash();
  if (view) showView(view, (VIEW_MAP[id] || document.getElementById(id)) ? id : null, false);
});
try { history.scrollRestoration = 'manual'; } catch (_) {}
(function initView() {
  const { id, view } = viewFromHash();
  showView(view || 'home', view && (VIEW_MAP[id] || document.getElementById(id)) ? id : null, false);
})();

/* ---------- deep-link a lab tab: ?tab=maze / ?tab=mandel ---------- */
try {
  let tabParam = new URLSearchParams(location.search).get('tab');
  if (!tabParam && location.hash.includes('?')) tabParam = new URLSearchParams(location.hash.split('?')[1]).get('tab');
  const tabBtn = tabParam && document.querySelector('[data-labtab="' + tabParam + '"]');
  if (tabBtn) { showView('lab', 'lab', false); tabBtn.click(); }
} catch (_) {}

/* ---------- guided tour collapse (mobile-first, content still in DOM) ---------- */
(function initTourToggle() {
  const btn = $('tourToggle'), steps = $('tourSteps');
  if (!btn || !steps) return;
  const compact = window.matchMedia('(max-width: 760px)');
  function setOpen(open) {
    steps.classList.toggle('collapsed', !open);
    btn.setAttribute('aria-expanded', String(open));
    btn.textContent = open ? 'Hide path' : 'Show path';
  }
  setOpen(!compact.matches);
  btn.addEventListener('click', () => setOpen(btn.getAttribute('aria-expanded') !== 'true'));
  compact.addEventListener('change', e => setOpen(!e.matches));
})();

/* ---------- logo spin + theme toggle (persisted) ---------- */
let logoRot = 0;
$('logoBtn').onclick = () => {
  logoRot += 180;
  if (window.anime && !reduced) anime({ targets: '#logoMark', rotate: logoRot, duration: 700, easing: 'easeOutBack(1.4)' });
  showToast('🦀 Ferris says hi! Click the flock, run code, earn XP ✦');
  awardXP(5, 'Ferris high-five', 'logo-first');
};
function applyTheme(night) {
  document.body.classList.toggle('night', night);
  const t = $('themeToggle');
  if (t) { t.textContent = night ? '☀️' : '🌙'; t.setAttribute('aria-pressed', String(night)); }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', night ? '#08111F' : '#FFF7EE');
  if (window.renderStudio) renderStudio();
  try { window.dispatchEvent(new CustomEvent('rustrush:theme', { detail: { night } })); } catch (_) {}
}
let startNight = window.matchMedia('(prefers-color-scheme: dark)').matches;
try { const savedTheme = localStorage.getItem('rust-theme'); if (savedTheme) startNight = savedTheme === 'night'; } catch (_) {}
applyTheme(startNight);
$('themeToggle').onclick = () => {
  const night = !document.body.classList.contains('night');
  applyTheme(night);
  try { localStorage.setItem('rust-theme', night ? 'night' : 'light'); } catch (_) {}
  showToast(night ? '🌙 Night blueprint on' : '☀️ Paper light on');
};

/* ---------- footer share ---------- */
(function initFooterShare() {
  const liveUrl = 'https://rust-power-showcase.vercel.app/';
  const repoUrl = 'https://github.com/chavansrikar/rust-power-showcase';
  const sponsorUrl = 'https://github.com/sponsors/chavansrikar';
  const blurb = 'RustRush 2.0 — learn Rust interactively, see ownership in 3D, and play real Rust/WASM demos.';
  const wa = document.querySelector('[data-share="whatsapp"]');
  if (wa) {
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(blurb + '\n' + liveUrl + '\nStar: ' + repoUrl + '\nSponsor: ' + sponsorUrl);
  }
  const x = document.querySelector('[data-share="x"]');
  if (x) {
    x.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(blurb) + '&url=' + encodeURIComponent(liveUrl);
  }
  const copy = document.querySelector('[data-share="copy"]');
  if (copy) {
    copy.addEventListener('click', async () => {
      const shareUrl = liveUrl;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('🔗 Link copied — share RustRush!');
      } catch (_) {
        try {
          const ta = document.createElement('textarea');
          ta.value = shareUrl;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          showToast('🔗 Link copied — share RustRush!');
        } catch (__) { showToast(shareUrl); }
      }
    });
  }
})();

/* ---------- keyboard: 1-8 switch views (when not typing) ---------- */
addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  const views = ['home', 'learn', 'lab', 'systems', 'studio', 'code', 'why', 'docs'];
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= views.length) showView(views[n - 1], null, true);
});

/* ---------- boot ---------- */
snakeNew().then(() => {
  if (!reduced && !snakeUserDriven && !autopilot && wasm) $('snakeAuto').click();
});

