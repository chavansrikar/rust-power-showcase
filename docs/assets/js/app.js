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
  const mode = b.dataset.sysmode;
  $('sys-cloud').style.display = mode === 'cloud' ? '' : 'none';
  $('sys-llm').style.display = mode === 'llm' ? '' : 'none';
  $('sys-network').style.display = mode === 'net' ? '' : 'none';
  if (window.RustNetwork) {
    if (mode === 'net') window.RustNetwork.show();
    else window.RustNetwork.hide();
  }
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
/* Shared singleton for the ML Lab and Computer Networks Lab modules. */
window.RustWasm = { load: loadWasm };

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
let snakeStarted = false, snakeRaf = 0, snakeVisible = !window.IntersectionObserver, snakeLastTs = 0;
function snakeShouldRun() { return !!wasm && snakeStarted && !document.hidden && snakeVisible; }
function snakeLoop(ts) {
  snakeRaf = 0;
  if (!snakeShouldRun()) { snakeLastTs = ts; return; }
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
  if (snakeShouldRun()) snakeRaf = requestAnimationFrame(snakeLoop);
}
function syncSnakeLoop() {
  const should = snakeShouldRun();
  if (should && !snakeRaf) {
    snakeLastTs = performance.now();
    snakeRaf = requestAnimationFrame(snakeLoop);
  } else if (!should && snakeRaf) {
    cancelAnimationFrame(snakeRaf);
    snakeRaf = 0;
  }
}
if (window.IntersectionObserver) {
  const visIO = new IntersectionObserver(es => {
    snakeVisible = es.some(e => e.isIntersecting);
    syncSnakeLoop();
  });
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
    syncSnakeLoop();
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
function studioShouldRun() {
  return studioPlaying && !document.hidden && document.body.dataset.view === 'studio';
}
function studioInterval() {
  const should = studioShouldRun();
  if (should && !studioRaf) {
    studioLast = performance.now(); studioAcc = 0;
    const loop = (ts) => {
      studioRaf = null;
      if (!studioShouldRun()) return;
      const dt = Math.min(100, ts - studioLast); studioLast = ts; studioAcc += dt;
      const speed = parseInt($('speedRange').value, 10);
      if (studioAcc >= 120 - speed * 9) { studioAcc = 0; studioTick++; renderStudio(); }
      if (studioShouldRun()) studioRaf = requestAnimationFrame(loop);
    };
    studioRaf = requestAnimationFrame(loop);
  } else if (!should && studioRaf) {
    cancelAnimationFrame(studioRaf); studioRaf = null;
  }
}
document.addEventListener('visibilitychange', studioInterval);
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
if (document.body.dataset.view === 'studio') renderStudio();
studioInterval();
window.addEventListener('rustrush:view', e => {
  const name = e.detail && e.detail.name;
  if (name === 'studio') { renderStudio(); studioInterval(); }
  else studioInterval();
});
document.fonts && document.fonts.ready && document.fonts.ready.then(() => {
  if (document.body.dataset.view === 'studio') renderStudio();
});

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
  syncFrameLoops();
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
let simRunning = true, simStarted = false, simLast = 0, simPrev = [], simVisible = !window.IntersectionObserver, lastPointerAt = 0, simRaf = 0;
function simShouldRun() { return !!wasm && simStarted && simRunning && !document.hidden && simVisible; }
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
    syncSimLoop();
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
  simRaf = 0;
  if (!simShouldRun()) { simLast = ts; return; }
  const dt = simLast ? Math.min(50, ts - simLast) : 16.7;
  simLast = ts;
  if (performance.now() - lastPointerAt > 3000) {
    wasm.boids_mouse(50 + 30 * Math.sin(ts / 2400), 50 + 22 * Math.sin(ts / 1700), 0.7);
  }
  wasm.boids_step(dt);
  const st = readState();
  if (st && st.boids) drawBoids(st.boids);
  if (simShouldRun()) simRaf = requestAnimationFrame(simLoop);
}
function syncSimLoop() {
  const should = simShouldRun();
  if (should && !simRaf) {
    simLast = performance.now();
    simRaf = requestAnimationFrame(simLoop);
  } else if (!should && simRaf) {
    cancelAnimationFrame(simRaf);
    simRaf = 0;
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
    const simIO = new IntersectionObserver(es => {
      simVisible = es.some(en => en.isIntersecting);
      syncSimLoop();
    });
    simIO.observe(simCanvas);
    if (heroCv) simIO.observe(heroCv);
  }
  $('simNew').onclick = () => simNew();
  $('simPause').onclick = () => {
    simRunning = !simRunning;
    $('simPause').textContent = simRunning ? '⏸️ Pause' : '▶️ Resume';
    const hp = $('simPauseHero');
    if (hp) hp.textContent = simRunning ? '⏸️ Pause' : '▶️ Resume';
    syncSimLoop();
  };
  simNew();
  syncSimLoop();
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

/* ---------- Stuffing Lab: bit / CAN / character / byte / SLIP / COBS ---------- */
const STUFF_PY = String.raw`#!/usr/bin/env python3
"""Stuffing Lab reference implementation — every scheme, encode + decode.

Modes:
  bit   HDLC bit stuffing: insert 0 after five consecutive 1s
  can   CAN bus bit stuffing: insert the opposite bit after five identical bits
  char  character stuffing: DLE STX ... DLE ETX with DLE doubled in data
  byte  PPP/HDLC byte stuffing: FLAG 0x7E, ESC 0x7D, escape 0x7E/0x7D/<0x20
  slip  SLIP byte stuffing: END 0xC0, ESC 0xDB, ESC_END 0xDC, ESC_ESC 0xDD
  cobs  Consistent Overhead Byte Stuffing (standard code byte 0x01..0xFF)

Run locally:
  python3 stuffing.py --test      # known vectors + round-trips
  python3 stuffing.py --bench     # local Python timing + checksums

This is the same algorithm the Rust/WASM and JavaScript versions run live in
the RustRush Stuffing Lab. Python is not executed inside the browser page.
"""

from __future__ import annotations

import sys
import time

DLE, STX, ETX = 0x10, 0x02, 0x03
PPP_FLAG, PPP_ESC = 0x7E, 0x7D
SLIP_END, SLIP_ESC, SLIP_ESC_END, SLIP_ESC_ESC = 0xC0, 0xDB, 0xDC, 0xDD
MODE_IDS = {"bit": 1, "can": 2, "char": 3, "byte": 4, "slip": 5, "cobs": 6}


def _check_bits(bits: str) -> str:
    if not isinstance(bits, str) or any(c not in "01" for c in bits):
        raise ValueError("bit modes expect a string made only of 0 and 1")
    return bits


def bit_stuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    run = 0
    for bit in bits:
        out.append(bit)
        if bit == "1":
            run += 1
            if run == 5:
                out.append("0")
                run = 0
        else:
            run = 0
    return "".join(out)


def bit_destuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    run = 0
    for bit in bits:
        if run == 5:
            if bit != "0":
                raise ValueError("expected stuffed 0 after five 1s")
            run = 0
            continue
        out.append(bit)
        if bit == "1":
            run += 1
        else:
            run = 0
    return "".join(out)


def can_stuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    last = None
    run = 0
    for bit in bits:
        out.append(bit)
        if bit == last:
            run += 1
        else:
            last = bit
            run = 1
        if run == 5:
            stuff = "1" if bit == "0" else "0"
            out.append(stuff)
            last = stuff
            run = 1
    return "".join(out)


def can_destuff(bits: str) -> str:
    _check_bits(bits)
    out = []
    last = None
    run = 0
    for bit in bits:
        if run == 5:
            if bit == last:
                raise ValueError("invalid CAN stuff bit")
            last = bit
            run = 1
            continue
        out.append(bit)
        if bit == last:
            run += 1
        else:
            last = bit
            run = 1
    return "".join(out)


def char_stuff(data: bytes) -> bytes:
    out = bytearray([DLE, STX])
    for b in bytes(data):
        if b == DLE:
            out.append(DLE)
        out.append(b)
    out.extend((DLE, ETX))
    return bytes(out)


def char_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 4 or src[0] != DLE or src[1] != STX:
        raise ValueError("missing DLE STX start delimiter")
    out = bytearray()
    i = 2
    while True:
        if i >= len(src):
            raise ValueError("missing DLE ETX end delimiter")
        b = src[i]
        i += 1
        if b == DLE:
            if i >= len(src):
                raise ValueError("truncated DLE escape")
            n = src[i]
            i += 1
            if n == ETX:
                if i != len(src):
                    raise ValueError("trailing bytes after DLE ETX")
                return bytes(out)
            if n == DLE:
                out.append(DLE)
            else:
                raise ValueError("invalid DLE escape sequence")
        else:
            out.append(b)


def byte_stuff(data: bytes) -> bytes:
    out = bytearray([PPP_FLAG])
    for b in bytes(data):
        if b in (PPP_FLAG, PPP_ESC) or b < 0x20:
            out.append(PPP_ESC)
            out.append(b ^ 0x20)
        else:
            out.append(b)
    out.append(PPP_FLAG)
    return bytes(out)


def byte_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 2 or src[0] != PPP_FLAG:
        raise ValueError("missing opening FLAG 0x7E")
    out = bytearray()
    i = 1
    while True:
        if i >= len(src):
            raise ValueError("missing closing FLAG 0x7E")
        b = src[i]
        i += 1
        if b == PPP_FLAG:
            if i != len(src):
                raise ValueError("trailing bytes after closing FLAG")
            return bytes(out)
        if b == PPP_ESC:
            if i >= len(src):
                raise ValueError("truncated escape byte")
            n = src[i]
            i += 1
            orig = n ^ 0x20
            if not (orig in (PPP_FLAG, PPP_ESC) or orig < 0x20):
                raise ValueError("invalid escaped byte")
            out.append(orig)
        else:
            if b < 0x20:
                raise ValueError("unescaped control byte")
            out.append(b)


def slip_stuff(data: bytes) -> bytes:
    out = bytearray([SLIP_END])
    for b in bytes(data):
        if b == SLIP_END:
            out.extend((SLIP_ESC, SLIP_ESC_END))
        elif b == SLIP_ESC:
            out.extend((SLIP_ESC, SLIP_ESC_ESC))
        else:
            out.append(b)
    out.append(SLIP_END)
    return bytes(out)


def slip_destuff(data: bytes) -> bytes:
    src = bytes(data)
    if len(src) < 2 or src[0] != SLIP_END:
        raise ValueError("missing opening END 0xC0")
    out = bytearray()
    i = 1
    while True:
        if i >= len(src):
            raise ValueError("missing closing END 0xC0")
        b = src[i]
        i += 1
        if b == SLIP_END:
            if i != len(src):
                raise ValueError("trailing bytes after closing END")
            return bytes(out)
        if b == SLIP_ESC:
            if i >= len(src):
                raise ValueError("truncated SLIP escape")
            n = src[i]
            i += 1
            if n == SLIP_ESC_END:
                out.append(SLIP_END)
            elif n == SLIP_ESC_ESC:
                out.append(SLIP_ESC)
            else:
                raise ValueError("invalid SLIP escape")
        else:
            out.append(b)


def cobs_encode(data: bytes) -> bytes:
    src = bytes(data)
    out = bytearray([0])  # placeholder for first code byte
    code_idx = 0
    code = 1
    for b in src:
        if b == 0:
            out[code_idx] = code
            code_idx = len(out)
            out.append(0)
            code = 1
        else:
            out.append(b)
            code += 1
            if code == 0xFF:
                out[code_idx] = code
                code_idx = len(out)
                out.append(0)
                code = 1
    out[code_idx] = code
    return bytes(out)


def cobs_decode(data: bytes) -> bytes:
    src = bytes(data)
    out = bytearray()
    i = 0
    while i < len(src):
        c = src[i]
        i += 1
        if c == 0:
            raise ValueError("COBS encoded data must not contain 0x00")
        n = c - 1
        if i + n > len(src):
            raise ValueError("truncated COBS block")
        for _ in range(n):
            b = src[i]
            i += 1
            if b == 0:
                raise ValueError("COBS encoded data must not contain 0x00")
            out.append(b)
        # 0xFF is a full 254-byte block split, not an implicit zero boundary.
        if i < len(src) and c != 0xFF:
            out.append(0)
    return bytes(out)


ENCODERS = {
    "bit": bit_stuff,
    "can": can_stuff,
    "char": char_stuff,
    "byte": byte_stuff,
    "slip": slip_stuff,
    "cobs": cobs_encode,
}
DECODERS = {
    "bit": bit_destuff,
    "can": can_destuff,
    "char": char_destuff,
    "byte": byte_destuff,
    "slip": slip_destuff,
    "cobs": cobs_decode,
}


def stuff_encode(mode: str, data):
    return ENCODERS[mode](data)


def stuff_decode(mode: str, data):
    return DECODERS[mode](data)


def fnv1a32(data: bytes) -> int:
    h = 2166136261
    for b in bytes(data):
        h ^= b
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def _max_run(bits: str) -> int:
    best = run = 0
    prev = ""
    for bit in bits:
        run = run + 1 if bit == prev else 1
        prev = bit
        best = max(best, run)
    return best


def _test() -> None:
    assert bit_stuff("11111") == "111110"
    assert bit_stuff("111111") == "1111101"
    assert bit_stuff("111110111111") == "11111001111101"
    assert bit_destuff("111110111110") == "1111111111"
    for s in ("0", "1", "11111", "111110111111", "011111101111111111011111"):
        assert bit_destuff(bit_stuff(s)) == s

    assert can_stuff("00000") == "000001"
    assert can_stuff("111111") == "1111101"
    assert can_destuff("1111101") == "111111"
    for s in ("00000", "0000011111", "1111100000", "11111111111111111111"):
        enc = can_stuff(s)
        assert _max_run(enc) <= 5
        assert can_destuff(enc) == s

    assert char_stuff(b"A\x10B") == bytes([DLE, STX, 65, DLE, DLE, 66, DLE, ETX])
    assert char_destuff(bytes([DLE, STX, 65, DLE, DLE, 66, DLE, ETX])) == b"A\x10B"
    for s in (b"", b"plain", b"\x10", b"\x02\x03", b"\x10\x10end"):
        assert char_destuff(char_stuff(s)) == s

    assert byte_stuff(b"A~B") == bytes([0x7E, 65, 0x7D, 0x5E, 66, 0x7E])
    assert byte_stuff(b"\x0a") == bytes([0x7E, 0x7D, 0x2A, 0x7E])
    assert byte_destuff(bytes([0x7E, 0x7D, 0x5E, 0x7E])) == b"~"
    for s in (
        b"",
        b"Ferris ~ loves\nRust",
        bytes([0, 1, 0x1F, 0x20, 0x7E, 0x7D, 0xFF]),
    ):
        assert byte_destuff(byte_stuff(s)) == s

    assert slip_stuff(b"\xc0\xdbA") == bytes([0xC0, 0xDB, 0xDC, 0xDB, 0xDD, 65, 0xC0])
    assert slip_destuff(bytes([0xC0, 0xDB, 0xDC, 0xDB, 0xDD, 65, 0xC0])) == b"\xc0\xdbA"
    for s in (b"", b"plain", b"\xc0\xdb\xc0"):
        assert slip_destuff(slip_stuff(s)) == s

    assert cobs_encode(b"") == bytes([1])
    assert cobs_encode(b"\x00") == bytes([1, 1])
    assert cobs_encode(b"\x11\x22\x00\x33") == bytes([3, 0x11, 0x22, 2, 0x33])
    assert cobs_encode(b"\x11\x00") == bytes([2, 0x11, 1])
    assert cobs_decode(bytes([3, 0x11, 0x22, 2, 0x33])) == b"\x11\x22\x00\x33"
    n254 = bytes([0xAA]) * 254
    e254 = cobs_encode(n254)
    assert len(e254) == 256 and e254[0] == 0xFF and e254[255] == 1
    assert cobs_decode(e254) == n254
    n255 = bytes([0xAA]) * 255
    e255 = cobs_encode(n255)
    assert len(e255) == 257 and e255[255:] == bytes([2, 0xAA])
    assert cobs_decode(e255) == n255
    assert cobs_decode(cobs_encode(n254 + b"\x00")) == n254 + b"\x00"

    assert fnv1a32(b"Ferris loves Rust") == 1574676245

    samples = {
        "bit": ("11111011111100011111" * 200, False),
        "can": ("00000111110000011111" * 200, False),
        "char": (b"A\x10B\x02C\x03\x10" * 200, True),
        "byte": (b"Ferris ~ loves\nRust\x7d" * 200, True),
        "slip": (b"\xc0\xdbSLIP" * 200, True),
        "cobs": (b"\x11\x22\x00\x33" * 200, True),
    }
    for mode, (sample, _is_bytes) in samples.items():
        enc = stuff_encode(mode, sample)
        dec = stuff_decode(mode, enc)
        assert dec == sample, f"round-trip failed for {mode}"
    print("Stuffing Lab Python reference: ALL TESTS PASS")


def _bench(rounds: int = 24, length: int = 65536) -> None:
    bit_sample = "11111011111100011111"
    byte_sample = b"Ferris ~ loves \x10stuffing\n\x7e COBS\x00!"
    print(
        f"Python {sys.version.split()[0]} — encode+decode+FNV, {length} bytes x {rounds} rounds"
    )
    for mode in ("bit", "can", "char", "byte", "slip", "cobs"):
        if mode in ("bit", "can"):
            sample = (bit_sample * (length // len(bit_sample) + 1))[:length]
        else:
            sample = (byte_sample * (length // len(byte_sample) + 1))[:length]
        enc = stuff_encode(mode, sample)
        dec = stuff_decode(mode, enc)
        assert dec == sample
        t0 = time.perf_counter()
        h = 2166136261
        for _ in range(rounds):
            enc = stuff_encode(mode, sample)
            raw = enc.encode() if isinstance(enc, str) else enc
            for b in raw:
                h ^= b
                h = (h * 16777619) & 0xFFFFFFFF
            dec = stuff_decode(mode, enc)
            assert dec == sample
        ms = (time.perf_counter() - t0) * 1000.0
        raw_len = len(enc) if isinstance(enc, str) else len(enc)
        print(f"  {mode:4s}  {ms:8.2f} ms  checksum 0x{h:08X}  output {raw_len} bytes")


if __name__ == "__main__":
    if "--bench" in sys.argv:
        _bench()
    elif "--test" in sys.argv:
        _test()
    else:
        _test()
        print("Tip: python3 stuffing.py --bench")
`;
const STUFF_SPEEDS = [1200, 900, 680, 520, 400, 300, 220, 160, 110, 75];
const STUFF_BYTE_NAMES = {
  0x00: 'NUL', 0x02: 'STX', 0x03: 'ETX', 0x10: 'DLE', 0x0A: 'LF', 0x0D: 'CR', 0x09: 'TAB',
  0x7D: 'ESC', 0x7E: 'FLAG', 0xC0: 'END', 0xDB: 'ESC', 0xDC: 'ESC_END', 0xDD: 'ESC_ESC'
};
const STUFF_MODES = {
  bit: {
    id: 1, name: 'HDLC bit stuffing', unit: 'bits', isBit: true, max: 1024,
    blurb: 'HDLC rule: after five consecutive 1s, insert a 0 so payload bits can never imitate the flag 01111110. Destuffing removes the 0 after five 1s.',
    hint: 'Payload bits — only 0 and 1 (spaces ignored, max 1024 bits).',
    defaultInput: '11111011111100011111',
    presets: [
      { label: 'Five 1s', value: '11111' },
      { label: 'Six 1s', value: '111111' },
      { label: 'Flag-like data', value: '0111111011111110' },
      { label: 'Mixed bits', value: '1011111011111110001111101' }
    ]
  },
  can: {
    id: 2, name: 'CAN bus bit stuffing', unit: 'bits', isBit: true, max: 1024,
    blurb: 'CAN rule: whenever five identical bits appear in a row on the wire, insert the opposite bit. The stuffed bit starts the next run, so no wire run exceeds five bits.',
    hint: 'Payload bits — only 0 and 1 (spaces ignored, max 1024 bits).',
    defaultInput: '00000111110000011111',
    presets: [
      { label: 'Five 0s', value: '00000' },
      { label: 'Five 1s', value: '11111' },
      { label: 'Runs of five', value: '00000111110000011111' },
      { label: 'Long ones', value: '1111111111111111' }
    ]
  },
  char: {
    id: 3, name: 'Character stuffing (DLE)', unit: 'bytes', isBit: false, max: 512,
    blurb: 'Frame: DLE STX … DLE ETX. Only the escape byte DLE (0x10) is special inside the frame, so every DLE in the data is doubled (DLE DLE). STX/ETX need no escape without a leading DLE.',
    hint: 'Text or \\xNN escapes — try \\x10 for DLE. Max 512 bytes.',
    defaultInput: 'Hello \\x10 world \\x02! \\x03',
    presets: [
      { label: 'Plain text', value: 'Ferris loves Rust' },
      { label: 'DLE byte in data', value: 'A \\x10 B' },
      { label: 'STX / ETX as data', value: '\\x02 start \\x03 done \\x10!' },
      { label: 'Trailing DLE', value: 'ends with \\x10' }
    ]
  },
  byte: {
    id: 4, name: 'Byte stuffing (PPP)', unit: 'bytes', isBit: false, max: 512,
    blurb: 'Frame: FLAG (0x7E) … FLAG. Escape FLAG (0x7E), ESC (0x7D) and control bytes < 0x20 as ESC followed by byte XOR 0x20.',
    hint: 'Text or \\xNN escapes (\\n, \\x7e, \\x7d, \\x00 …). Max 512 bytes.',
    defaultInput: 'Ferris\\n~ loves \\x7e and \\x7d Rust',
    presets: [
      { label: 'Text + newline', value: 'Ferris\\n~ loves Rust' },
      { label: 'Flag & escape bytes', value: 'A\\x7eB\\x7dC' },
      { label: 'Control bytes', value: '\\x00\\x01\\x1f OK' },
      { label: 'Plain ASCII', value: 'Hello Rust' }
    ]
  },
  slip: {
    id: 5, name: 'SLIP byte stuffing', unit: 'bytes', isBit: false, max: 512,
    blurb: 'Frame boundary: END (0xC0). Inside data, END → ESC END (0xDB 0xDC) and ESC → ESC ESC (0xDB 0xDD). A leading END also flushes line noise.',
    hint: 'Text or \\xNN escapes (\\x00, \\xc0, \\xdb …). Max 512 bytes.',
    defaultInput: 'A\\xc0B\\xdbC',
    presets: [
      { label: 'END byte in data', value: 'A\\xc0B' },
      { label: 'Both specials', value: '\\xc0\\xdbA\\xc0' },
      { label: 'Plain text', value: 'Hello SLIP' },
      { label: 'Many ENDs', value: '\\xc0\\xc0\\xc0' }
    ]
  },
  cobs: {
    id: 6, name: 'COBS — Consistent Overhead Byte Stuffing', unit: 'bytes', isBit: false, max: 512,
    blurb: 'COBS removes every 0x00 from the payload by putting a code byte before each block. Code N means N−1 literal bytes follow; a block boundary implies a 0x00 (code 0xFF is a full 254-byte block with no implied zero).',
    hint: 'Text or \\xNN escapes (\\x00 shows COBS at work). Max 512 bytes.',
    defaultInput: '\\x11\\x22\\x00\\x33',
    presets: [
      { label: 'Classic vector', value: '\\x11\\x22\\x00\\x33' },
      { label: 'Leading zeros', value: '\\x00\\x00A' },
      { label: 'A single zero', value: '\\x00' },
      { label: 'No zeros (text)', value: 'Ferris loves Rust' }
    ]
  }
};

const STUFF_UI = {
  bit: { meterLabel: 'Trailing ones on the wire' },
  can: { meterLabel: 'Identical wire bits in a row' },
  char: {
    chips: [
      { label: 'DLE', sub: '0x10', test: t => t.v === 0x10 },
      { label: 'STX', sub: '0x02', test: t => t.v === 0x02 },
      { label: 'ETX', sub: '0x03', test: t => t.v === 0x03 }
    ]
  },
  byte: {
    chips: [
      { label: 'FLAG', sub: '0x7E', test: t => t.v === 0x7E },
      { label: 'ESC', sub: '0x7D', test: t => t.v === 0x7D },
      { label: 'CTRL', sub: '< 0x20', test: t => t.type === 'byte' && t.v < 0x20 }
    ]
  },
  slip: {
    chips: [
      { label: 'END', sub: '0xC0', test: t => t.v === 0xC0 },
      { label: 'ESC', sub: '0xDB', test: t => t.v === 0xDB },
      { label: 'ESC_END', sub: '0xDC', test: t => t.v === 0xDC },
      { label: 'ESC_ESC', sub: '0xDD', test: t => t.v === 0xDD }
    ]
  },
  cobs: {
    chips: [
      { label: 'CODE', sub: '0x01–FF', test: t => t.kind === 'code' },
      { label: 'ZERO', sub: '0x00 omitted', test: t => t.type === 'byte' && t.v === 0 }
    ]
  }
};

let stuffMode = 'bit';
let stuffDir = 'encode';
let stuffParsed = null;
let stuffEncodeTrace = null;
let stuffDecodeTrace = null;
let stuffStep = 0;
let stuffPlaying = false;
let stuffTimer = null;
let stuffInputTimer = null;
let stuffProofSeq = 0;
let stuffRaceBusy = false;
let stuffInSpans = [];
let stuffOutSpans = [];
let stuffWireSegs = [];
let stuffChipEls = [];

function hex2(b) { return b.toString(16).toUpperCase().padStart(2, '0'); }
function hex32(n) { return (n >>> 0).toString(16).toUpperCase().padStart(8, '0'); }
function printableChar(b) { return b >= 0x20 && b <= 0x7E ? String.fromCharCode(b) : ''; }
function cloneTok(t) { return Object.assign({}, t); }
function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
function medianNum(a) { return [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]; }
function fmtMs(ms) {
  if (ms < 1) return ms.toFixed(3) + ' ms';
  if (ms < 10) return ms.toFixed(2) + ' ms';
  if (ms < 100) return ms.toFixed(1) + ' ms';
  return ms.toFixed(0) + ' ms';
}
function bitTok(ch, kind = 'data') {
  return {
    type: 'bit', v: ch.charCodeAt(0), text: ch, bit: ch, kind,
    title: kind === 'stuffed' ? 'Inserted (stuffed) bit' : kind === 'restored' ? 'Restored by destuffing' : 'Bit ' + ch
  };
}
function byteTok(b, kind = 'data', subOverride) {
  const name = STUFF_BYTE_NAMES[b];
  const ch = printableChar(b);
  const sub = subOverride !== undefined ? subOverride : (name || ch || '');
  let title = '0x' + hex2(b) + (name ? ' ' + name : ch ? " '" + ch + "'" : '');
  if (kind === 'frame') title += ' — frame delimiter';
  else if (kind === 'esc') title += ' — escape prefix added';
  else if (kind === 'stuffed') title += ' — escaped/stuffed payload byte';
  else if (kind === 'code') title = 'COBS code byte 0x' + hex2(b);
  else if (kind === 'restored') title += ' — restored by destuffing';
  return { type: 'byte', v: b, text: hex2(b), sub, kind, title };
}
function tokensToBytes(tokens) { return Uint8Array.from(tokens.map(t => t.v)); }

function parseStuffPayload(mode, raw) {
  const spec = STUFF_MODES[mode];
  if (spec.isBit) {
    const bits = String(raw || '').replace(/\s+/g, '');
    if (!bits) return { error: 'Enter at least one bit (0 or 1).' };
    if (!/^[01]+$/.test(bits)) return { error: 'Bit modes accept only 0 and 1 characters (spaces are ignored).' };
    if (bits.length > spec.max) return { error: 'Keep the visual simulation to ' + spec.max + ' bits or fewer — the race repeats your input to 64 KB automatically.' };
    return {
      units: bits.split('').map(ch => bitTok(ch, 'data')),
      bytes: Uint8Array.from(bits, ch => ch.charCodeAt(0))
    };
  }
  const bytes = [];
  const s = String(raw || '');
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      const nx = s[i + 1];
      if (nx === '\\') { bytes.push(0x5C); i += 2; }
      else if (nx === 'n') { bytes.push(0x0A); i += 2; }
      else if (nx === 'r') { bytes.push(0x0D); i += 2; }
      else if (nx === 't') { bytes.push(0x09); i += 2; }
      else if (nx === '0') { bytes.push(0x00); i += 2; }
      else if (nx === 'x' || nx === 'X') {
        const hx = s.slice(i + 2, i + 4);
        if (!/^[0-9a-fA-F]{2}$/.test(hx)) return { error: 'Use \\xNN with exactly two hex digits (for example \\x10 for DLE or \\x00 for NUL).' };
        bytes.push(parseInt(hx, 16));
        i += 4;
      } else {
        return { error: 'Unknown escape \\' + (nx || '') + '. Supported: \\\\, \\n, \\r, \\t, \\0 and \\xNN.' };
      }
    } else {
      const cp = s.codePointAt(i);
      const cs = String.fromCodePoint(cp);
      for (const b of enc.encode(cs)) bytes.push(b);
      i += cs.length;
    }
  }
  if (!bytes.length) return { error: 'Enter at least one byte of payload (use \\xNN for control bytes).' };
  if (bytes.length > spec.max) return { error: 'Keep the visual simulation to ' + spec.max + ' bytes or fewer — the race repeats your input to 64 KB automatically.' };
  return {
    units: bytes.map(b => byteTok(b, 'data')),
    bytes: Uint8Array.from(bytes)
  };
}

function finishStuffTrace(dir, mode, inputTokens, steps, extra) {
  const inTokens = inputTokens.map(t => {
    t.inStep = Infinity;
    t.dropped = false;
    return t;
  });
  const outTokens = [];
  steps.forEach((st, si) => {
    st.src = st.src || [];
    st.dropped = st.dropped || [];
    st.emit = st.emit || [];
    for (const idx of st.src) {
      if (idx >= 0 && idx < inTokens.length && si < inTokens[idx].inStep) inTokens[idx].inStep = si;
    }
    for (const idx of st.dropped) {
      if (idx >= 0 && idx < inTokens.length) inTokens[idx].dropped = true;
    }
    for (const tok of st.emit) {
      tok.step = si;
      outTokens.push(tok);
    }
  });
  const inCount = inTokens.length;
  const outCount = outTokens.length;
  let droppedCount = 0;
  for (const t of inTokens) if (t.dropped) droppedCount++;
  return {
    dir, mode, inTokens, outTokens, steps,
    stats: {
      inCount, outCount,
      delta: outCount - inCount,
      pct: inCount ? ((outCount - inCount) / inCount) * 100 : 0,
      stuffed: (extra && extra.stuffed) || 0,
      dropped: droppedCount
    }
  };
}

function buildCobsEncodeTrace(units) {
  const n = units.length;
  const bytes = units.map(u => u.v);
  if (n === 0) {
    const steps = [{ src: [], emit: [byteTok(1, 'code', 'code')], note: 'Empty input still encodes as one code byte 0x01.' }];
    return finishStuffTrace('encode', 'cobs', units, steps, { stuffed: 1 });
  }
  const steps = Array.from({ length: n }, (_, i) => ({ src: [i], emit: [], note: '' }));
  const groups = [];
  let cur = [];
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    if (b === 0) {
      groups.push({ data: cur.slice(), zeroIdx: i });
      cur = [];
    } else {
      cur.push(i);
      if (cur.length === 254) {
        groups.push({ data: cur.slice(), zeroIdx: null, split: true });
        cur = [];
      }
    }
  }
  groups.push({ data: cur.slice(), zeroIdx: null, final: true });
  let stuffed = 0;
  groups.forEach(g => {
    const codeVal = g.data.length + 1;
    const target = g.data.length ? g.data[0] : (g.zeroIdx !== null ? g.zeroIdx : n - 1);
    const codeTok = byteTok(codeVal, 'code', 'code');
    codeTok.title = 'COBS code byte 0x' + hex2(codeVal) + ' — ' + g.data.length + ' data byte' + (g.data.length === 1 ? '' : 's') + ' before the next 0x00 (0xFF = full block, no implied zero)';
    steps[target].emit.push(codeTok);
    stuffed++;
    for (const idx of g.data) steps[idx].emit.push(byteTok(bytes[idx], 'data'));
  });
  const dataGroup = new Map();
  groups.forEach(g => g.data.forEach(idx => dataGroup.set(idx, g)));
  for (let i = 0; i < n; i++) {
    const b = bytes[i];
    const emitted = steps[i].emit;
    if (b === 0) {
      const codeToks = emitted.filter(t => t.kind === 'code');
      let note = '0x00 is not transmitted — it ends the current block (the decoder restores one 0x00 at the boundary).';
      if (codeToks.length) note += ' Code byte' + (codeToks.length > 1 ? 's ' : ' ') + codeToks.map(t => '0x' + t.text).join(', ') + ' start' + (codeToks.length === 1 ? 's' : '') + ' the next block' + (codeToks.length > 1 ? 's' : '') + ' (0x01 = empty block).';
      steps[i].note = note;
    } else {
      const g = dataGroup.get(i);
      const first = g.data[0] === i;
      const codeTok = emitted.find(t => t.kind === 'code');
      const dataTok = emitted.find(t => t.kind === 'data');
      const ch = printableChar(b);
      let note;
      if (first) {
        note = 'Code byte 0x' + hex2(g.data.length + 1) + ' announces ' + g.data.length + ' literal data byte' + (g.data.length === 1 ? '' : 's') + ' until the next 0x00' + (g.data.length === 254 ? ' (code 0xFF = full block, no implied zero)' : '') + '. ';
        note += dataTok ? 'Emit data 0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + '.' : 'Start block.';
      } else if (codeTok) {
        note = 'Previous block was full (254 data bytes) → new code byte 0x' + hex2(codeTok.v) + ' starts here. Emit data 0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + '.';
      } else {
        note = 'Emit data 0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' unchanged — it is non-zero, so no code change is needed.';
      }
      steps[i].note = note;
    }
  }
  return finishStuffTrace('encode', 'cobs', units, steps, { stuffed });
}

function buildEncodeTrace(mode, units) {
  if (mode === 'bit') {
    const steps = [];
    let run = 0, stuffed = 0;
    units.forEach((u, i) => {
      const bit = String.fromCharCode(u.v);
      const emit = [bitTok(bit, 'data')];
      let note;
      if (bit === '1') {
        run++;
        if (run === 5) {
          emit.push(bitTok('0', 'stuffed'));
          stuffed++;
          run = 0;
          note = 'Five 1s in a row → insert a stuffed 0 so the data can never imitate the 01111110 flag. Run resets.';
        } else {
          note = 'Consume 1 → run of ' + run + ' one' + (run === 1 ? '' : 's') + '.';
        }
      } else {
        run = 0;
        note = 'Consume 0 → run of ones resets to 0.';
      }
      steps.push({ src: [i], emit, note });
    });
    return finishStuffTrace('encode', mode, units, steps, { stuffed });
  }
  if (mode === 'can') {
    const steps = [];
    let last = null, run = 0, stuffed = 0;
    units.forEach((u, i) => {
      const bit = String.fromCharCode(u.v);
      const emit = [bitTok(bit, 'data')];
      if (last === bit) run++; else { last = bit; run = 1; }
      let note = 'Consume ' + bit + ' → wire run of ' + run + ' identical bit' + (run === 1 ? '' : 's') + ' (' + bit + ').';
      if (run === 5) {
        const stuff = bit === '0' ? '1' : '0';
        emit.push(bitTok(stuff, 'stuffed'));
        stuffed++;
        last = stuff;
        run = 1;
        note = 'Five ' + bit + 's on the wire → insert opposite bit ' + stuff + '. The stuffed bit starts the next wire run, keeping runs ≤ 5.';
      }
      steps.push({ src: [i], emit, note });
    });
    return finishStuffTrace('encode', mode, units, steps, { stuffed });
  }
  if (mode === 'char') {
    const steps = [];
    let stuffed = 0;
    steps.push({
      src: [], emit: [byteTok(0x10, 'frame'), byteTok(0x02, 'frame')],
      note: 'Start-of-frame delimiter: DLE STX (0x10 0x02).'
    });
    units.forEach((u, i) => {
      const b = u.v;
      let emit, note;
      const ch = printableChar(b);
      if (b === 0x10) {
        emit = [byteTok(0x10, 'esc'), byteTok(0x10, 'data')];
        stuffed++;
        note = '0x10 is DLE — the escape byte. Double it: DLE DLE. The receiver collapses the pair back to one DLE.';
      } else if (b === 0x02 || b === 0x03) {
        emit = [byteTok(b, 'data')];
        note = '0x' + hex2(b) + ' (' + STUFF_BYTE_NAMES[b] + ') is not preceded by an unescaped DLE, so inside the frame it is plain data — copy it unchanged. Only DLE needs doubling.';
      } else {
        emit = [byteTok(b, 'data')];
        note = '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' is ordinary data → emit unchanged.';
      }
      steps.push({ src: [i], emit, note });
    });
    steps.push({
      src: [], emit: [byteTok(0x10, 'frame'), byteTok(0x03, 'frame')],
      note: 'End-of-frame delimiter: DLE ETX (0x10 0x03).'
    });
    return finishStuffTrace('encode', mode, units, steps, { stuffed });
  }
  if (mode === 'byte') {
    const steps = [];
    let stuffed = 0;
    steps.push({ src: [], emit: [byteTok(0x7E, 'frame')], note: 'Emit FLAG 0x7E to open the frame.' });
    units.forEach((u, i) => {
      const b = u.v;
      const ch = printableChar(b);
      let emit, note;
      if (b === 0x7E || b === 0x7D || b < 0x20) {
        emit = [byteTok(0x7D, 'esc'), byteTok(b ^ 0x20, 'stuffed')];
        stuffed++;
        const why = b === 0x7E ? '0x7E is the FLAG delimiter' : b === 0x7D ? '0x7D is the ESC escape byte' : '0x' + hex2(b) + ' is a control byte (< 0x20)';
        note = why + ' → escape it: 0x7D ' + hex2(b ^ 0x20) + ' (ESC then original XOR 0x20).';
      } else {
        emit = [byteTok(b, 'data')];
        note = '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' is safe (not 0x7E/0x7D and ≥ 0x20) → emit unchanged.';
      }
      steps.push({ src: [i], emit, note });
    });
    steps.push({ src: [], emit: [byteTok(0x7E, 'frame')], note: 'Emit FLAG 0x7E to close the frame.' });
    return finishStuffTrace('encode', mode, units, steps, { stuffed });
  }
  if (mode === 'slip') {
    const steps = [];
    let stuffed = 0;
    steps.push({ src: [], emit: [byteTok(0xC0, 'frame')], note: 'Emit END (0xC0) to flush line noise and open the frame.' });
    units.forEach((u, i) => {
      const b = u.v;
      const ch = printableChar(b);
      let emit, note;
      if (b === 0xC0) {
        emit = [byteTok(0xDB, 'esc'), byteTok(0xDC, 'stuffed')];
        stuffed++;
        note = '0xC0 (END) inside data → escape as 0xDB 0xDC (ESC + ESC_END).';
      } else if (b === 0xDB) {
        emit = [byteTok(0xDB, 'esc'), byteTok(0xDD, 'stuffed')];
        stuffed++;
        note = '0xDB (ESC) inside data → escape as 0xDB 0xDD (ESC + ESC_ESC).';
      } else {
        emit = [byteTok(b, 'data')];
        note = '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' is neither END nor ESC → emit unchanged.';
      }
      steps.push({ src: [i], emit, note });
    });
    steps.push({ src: [], emit: [byteTok(0xC0, 'frame')], note: 'Emit END (0xC0) to mark the end of the packet.' });
    return finishStuffTrace('encode', mode, units, steps, { stuffed });
  }
  if (mode === 'cobs') return buildCobsEncodeTrace(units);
  throw new Error('Unknown stuffing mode: ' + mode);
}

function buildDecodeTrace(mode, encodedTokens) {
  const inTokens = encodedTokens.map(cloneTok);
  const n = inTokens.length;
  const steps = [];
  if (mode === 'bit') {
    let run = 0;
    for (let i = 0; i < n; i++) {
      const bit = String.fromCharCode(inTokens[i].v);
      if (run === 5) {
        if (bit !== '0') throw new Error('Invalid bit stream: expected stuffed 0 after five 1s');
        steps.push({ src: [i], emit: [], dropped: [i], note: 'Five 1s already seen → this 0 is a stuffed bit. Discard it and reset the run.' });
        run = 0;
      } else {
        let note;
        if (bit === '1') {
          run++;
          note = 'Keep 1 → run of ' + run + ' one' + (run === 1 ? '' : 's') + ' in the recovered data.';
        } else {
          run = 0;
          note = 'Keep 0 → run of ones resets to 0.';
        }
        steps.push({ src: [i], emit: [bitTok(bit, 'data')], dropped: [], note });
      }
    }
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  if (mode === 'can') {
    let last = null, run = 0;
    for (let i = 0; i < n; i++) {
      const bit = String.fromCharCode(inTokens[i].v);
      if (run === 5) {
        if (bit === last) throw new Error('Invalid CAN stream: stuff bit equals the previous bit');
        steps.push({
          src: [i], emit: [], dropped: [i],
          note: 'Five ' + last + 's appeared on the wire → this ' + bit + ' is the opposite stuff bit. Discard it; it starts the next wire run.'
        });
        last = bit;
        run = 1;
      } else {
        if (last === bit) run++; else { last = bit; run = 1; }
        steps.push({
          src: [i], emit: [bitTok(bit, 'data')], dropped: [],
          note: 'Keep ' + bit + ' → wire run of ' + run + ' identical bit' + (run === 1 ? '' : 's') + '.'
        });
      }
    }
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  if (mode === 'char') {
    if (n < 4 || inTokens[0].v !== 0x10 || inTokens[1].v !== 0x02) throw new Error('Missing DLE STX start delimiter');
    steps.push({ src: [0, 1], emit: [], dropped: [0, 1], note: 'DLE STX (0x10 0x02) marks the start of the frame → strip both bytes.' });
    let i = 2, ended = false;
    while (i < n) {
      const b = inTokens[i].v;
      if (b === 0x10) {
        if (i + 1 >= n) throw new Error('Truncated DLE escape');
        const nx = inTokens[i + 1].v;
        if (nx === 0x03) {
          steps.push({ src: [i, i + 1], emit: [], dropped: [i, i + 1], note: 'DLE ETX (0x10 0x03) marks the end of the frame → strip both bytes.' });
          i += 2;
          if (i !== n) throw new Error('Trailing bytes after DLE ETX');
          ended = true;
          break;
        } else if (nx === 0x10) {
          steps.push({ src: [i, i + 1], emit: [byteTok(0x10, 'restored')], dropped: [i], note: 'DLE DLE → remove the stuffed duplicate DLE and emit one literal 0x10 (DLE).' });
          i += 2;
        } else {
          throw new Error('Invalid DLE escape sequence');
        }
      } else {
        const ch = printableChar(b);
        const note = (b === 0x02 || b === 0x03)
          ? '0x' + hex2(b) + ' (' + STUFF_BYTE_NAMES[b] + ') is not preceded by DLE → plain data, copy it.'
          : '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' is ordinary data → copy it.';
        steps.push({ src: [i], emit: [byteTok(b, 'data')], dropped: [], note });
        i++;
      }
    }
    if (!ended) throw new Error('Missing DLE ETX end delimiter');
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  if (mode === 'byte') {
    if (n < 2 || inTokens[0].v !== 0x7E) throw new Error('Missing opening FLAG 0x7E');
    steps.push({ src: [0], emit: [], dropped: [0], note: 'FLAG 0x7E marks the start of the frame → strip it.' });
    let i = 1, ended = false;
    while (i < n) {
      const b = inTokens[i].v;
      if (b === 0x7E) {
        steps.push({ src: [i], emit: [], dropped: [i], note: 'FLAG 0x7E marks the end of the frame → strip it.' });
        i++;
        if (i !== n) throw new Error('Trailing bytes after closing FLAG');
        ended = true;
        break;
      }
      if (b === 0x7D) {
        if (i + 1 >= n) throw new Error('Truncated ESC byte');
        const nx = inTokens[i + 1].v;
        const orig = nx ^ 0x20;
        if (!(orig === 0x7E || orig === 0x7D || orig < 0x20)) throw new Error('Invalid escaped byte');
        const nm = orig === 0x7E ? 'FLAG' : orig === 0x7D ? 'ESC' : (STUFF_BYTE_NAMES[orig] || '');
        steps.push({
          src: [i, i + 1], emit: [byteTok(orig, 'restored')], dropped: [i],
          note: '0x7D ' + hex2(nx) + ' → XOR 0x20 = 0x' + hex2(orig) + (nm ? ' (' + nm + ')' : '') + ' → restore the escaped byte.'
        });
        i += 2;
      } else {
        if (b < 0x20) throw new Error('Unescaped control byte in frame');
        const ch = printableChar(b);
        steps.push({ src: [i], emit: [byteTok(b, 'data')], dropped: [], note: '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' was not escaped → copy it unchanged.' });
        i++;
      }
    }
    if (!ended) throw new Error('Missing closing FLAG 0x7E');
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  if (mode === 'slip') {
    if (n < 2 || inTokens[0].v !== 0xC0) throw new Error('Missing opening END 0xC0');
    steps.push({ src: [0], emit: [], dropped: [0], note: 'Leading END (0xC0) opens the frame (and flushes line noise) → strip it.' });
    let i = 1, ended = false;
    while (i < n) {
      const b = inTokens[i].v;
      if (b === 0xC0) {
        steps.push({ src: [i], emit: [], dropped: [i], note: 'END (0xC0) marks the end of the frame → strip it.' });
        i++;
        if (i !== n) throw new Error('Trailing bytes after closing END');
        ended = true;
        break;
      }
      if (b === 0xDB) {
        if (i + 1 >= n) throw new Error('Truncated SLIP escape');
        const nx = inTokens[i + 1].v;
        let orig;
        if (nx === 0xDC) orig = 0xC0;
        else if (nx === 0xDD) orig = 0xDB;
        else throw new Error('Invalid SLIP escape');
        steps.push({
          src: [i, i + 1], emit: [byteTok(orig, 'restored')], dropped: [i],
          note: '0xDB ' + hex2(nx) + ' → 0x' + hex2(orig) + ' (' + (orig === 0xC0 ? 'END' : 'ESC') + ') → unescape it.'
        });
        i += 2;
      } else {
        const ch = printableChar(b);
        steps.push({ src: [i], emit: [byteTok(b, 'data')], dropped: [], note: '0x' + hex2(b) + (ch ? " ('" + ch + "')" : '') + ' is ordinary data → copy it unchanged.' });
        i++;
      }
    }
    if (!ended) throw new Error('Missing closing END 0xC0');
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  if (mode === 'cobs') {
    let i = 0;
    while (i < n) {
      const start = i;
      const code = inTokens[start].v;
      if (code === 0) throw new Error('COBS encoded data must not contain 0x00');
      const count = code - 1;
      if (start + 1 + count > n) throw new Error('Truncated COBS block');
      const src = [start];
      const emit = [];
      const dropped = [start];
      for (let j = 0; j < count; j++) {
        const idx = start + 1 + j;
        src.push(idx);
        const b = inTokens[idx].v;
        if (b === 0) throw new Error('COBS encoded data must not contain 0x00');
        emit.push(byteTok(b, 'data'));
      }
      i = start + 1 + count;
      const more = i < n;
      let note = 'Code byte 0x' + hex2(code) + ' → read ' + count + ' literal byte' + (count === 1 ? '' : 's');
      if (code === 0xFF) note += ' (full 254-byte block — no implied 0x00 follows)';
      if (more) {
        if (code !== 0xFF) {
          emit.push(byteTok(0x00, 'restored'));
          note += '; the block boundary restores one 0x00';
        } else {
          note += '; the next code byte follows with no zero';
        }
      }
      note += '.';
      steps.push({ src, emit, dropped, note });
    }
    return finishStuffTrace('decode', mode, inTokens, steps, {});
  }
  throw new Error('Unknown stuffing mode: ' + mode);
}

/* Optimized JS implementations used for the live Rust-vs-JS race and proof. */
function jsStuffEncodeInto(mode, src, srcLen, dst) {
  let out = 0;
  if (mode === 'bit') {
    let run = 0;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b !== 48 && b !== 49) return -1;
      dst[out++] = b;
      if (b === 49) { run++; if (run === 5) { dst[out++] = 48; run = 0; } } else run = 0;
    }
    return out;
  }
  if (mode === 'can') {
    let last = -1, run = 0;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b !== 48 && b !== 49) return -1;
      dst[out++] = b;
      if (b === last) run++; else { last = b; run = 1; }
      if (run === 5) {
        const stuff = b === 48 ? 49 : 48;
        dst[out++] = stuff;
        last = stuff;
        run = 1;
      }
    }
    return out;
  }
  if (mode === 'char') {
    dst[out++] = 0x10; dst[out++] = 0x02;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b === 0x10) dst[out++] = 0x10;
      dst[out++] = b;
    }
    dst[out++] = 0x10; dst[out++] = 0x03;
    return out;
  }
  if (mode === 'byte') {
    dst[out++] = 0x7E;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b === 0x7E || b === 0x7D || b < 0x20) { dst[out++] = 0x7D; dst[out++] = b ^ 0x20; }
      else dst[out++] = b;
    }
    dst[out++] = 0x7E;
    return out;
  }
  if (mode === 'slip') {
    dst[out++] = 0xC0;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b === 0xC0) { dst[out++] = 0xDB; dst[out++] = 0xDC; }
      else if (b === 0xDB) { dst[out++] = 0xDB; dst[out++] = 0xDD; }
      else dst[out++] = b;
    }
    dst[out++] = 0xC0;
    return out;
  }
  if (mode === 'cobs') {
    if (dst.length === 0) return -1;
    dst[0] = 0; out = 1;
    let codeIdx = 0, code = 1;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b === 0) {
        dst[codeIdx] = code;
        codeIdx = out; dst[out++] = 0; code = 1;
      } else {
        dst[out++] = b;
        code++;
        if (code === 0xFF) {
          dst[codeIdx] = code;
          codeIdx = out; dst[out++] = 0; code = 1;
        }
      }
    }
    dst[codeIdx] = code;
    return out;
  }
  return -1;
}

function jsStuffDecodeInto(mode, src, srcLen, dst) {
  let out = 0;
  if (mode === 'bit') {
    let run = 0;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b !== 48 && b !== 49) return -1;
      if (run === 5) { if (b !== 48) return -1; run = 0; continue; }
      dst[out++] = b;
      if (b === 49) run++; else run = 0;
    }
    return out;
  }
  if (mode === 'can') {
    let last = -1, run = 0;
    for (let i = 0; i < srcLen; i++) {
      const b = src[i];
      if (b !== 48 && b !== 49) return -1;
      if (run === 5) {
        if (b === last) return -1;
        last = b; run = 1; continue;
      }
      dst[out++] = b;
      if (b === last) run++; else { last = b; run = 1; }
    }
    return out;
  }
  if (mode === 'char') {
    if (srcLen < 4 || src[0] !== 0x10 || src[1] !== 0x02) return -1;
    let i = 2;
    while (true) {
      if (i >= srcLen) return -1;
      const b = src[i++];
      if (b === 0x10) {
        if (i >= srcLen) return -1;
        const nx = src[i++];
        if (nx === 0x03) { if (i !== srcLen) return -1; return out; }
        if (nx === 0x10) dst[out++] = 0x10;
        else return -1;
      } else dst[out++] = b;
    }
  }
  if (mode === 'byte') {
    if (srcLen < 2 || src[0] !== 0x7E) return -1;
    let i = 1;
    while (true) {
      if (i >= srcLen) return -1;
      const b = src[i++];
      if (b === 0x7E) { if (i !== srcLen) return -1; return out; }
      if (b === 0x7D) {
        if (i >= srcLen) return -1;
        const nx = src[i++];
        const orig = nx ^ 0x20;
        if (!(orig === 0x7E || orig === 0x7D || orig < 0x20)) return -1;
        dst[out++] = orig;
      } else {
        if (b < 0x20) return -1;
        dst[out++] = b;
      }
    }
  }
  if (mode === 'slip') {
    if (srcLen < 2 || src[0] !== 0xC0) return -1;
    let i = 1;
    while (true) {
      if (i >= srcLen) return -1;
      const b = src[i++];
      if (b === 0xC0) { if (i !== srcLen) return -1; return out; }
      if (b === 0xDB) {
        if (i >= srcLen) return -1;
        const nx = src[i++];
        if (nx === 0xDC) dst[out++] = 0xC0;
        else if (nx === 0xDD) dst[out++] = 0xDB;
        else return -1;
      } else dst[out++] = b;
    }
  }
  if (mode === 'cobs') {
    let i = 0;
    while (i < srcLen) {
      const c = src[i++];
      if (c === 0) return -1;
      const count = c - 1;
      if (i + count > srcLen) return -1;
      for (let j = 0; j < count; j++) {
        const b = src[i++];
        if (b === 0) return -1;
        dst[out++] = b;
      }
      if (i < srcLen && c !== 0xFF) dst[out++] = 0;
    }
    return out;
  }
  return -1;
}

function currentStuffTrace() { return stuffDir === 'encode' ? stuffEncodeTrace : stuffDecodeTrace; }
function stuffSpec() { return STUFF_MODES[stuffMode]; }
function stuffUnitWord() { return stuffSpec().isBit ? 'bits' : 'bytes'; }

function stopStuffPlay() {
  if (stuffTimer) { clearTimeout(stuffTimer); stuffTimer = null; }
  stuffPlaying = false;
  const btn = $('stuffPlay');
  if (btn) btn.textContent = '▶️ Play';
}
function scheduleStuffNext() {
  if (!stuffPlaying) return;
  if (document.hidden) { stopStuffPlay(); return; }
  const speed = parseInt($('stuffSpeed').value, 10) || 5;
  const delay = STUFF_SPEEDS[Math.min(10, Math.max(1, speed)) - 1];
  stuffTimer = setTimeout(() => {
    if (!stuffPlaying) return;
    const trace = currentStuffTrace();
    if (!trace || stuffStep >= trace.steps.length - 1) { stopStuffPlay(); return; }
    stuffStep++;
    renderStuffStep();
    scheduleStuffNext();
  }, delay);
}

function renderStuffPresets() {
  const spec = stuffSpec();
  const box = $('stuffPresets');
  box.innerHTML = '';
  spec.presets.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'secondary stuffPreset';
    b.textContent = p.label;
    b.onclick = () => {
      $('stuffInput').value = p.value;
      rebuildStuffing();
    };
    box.appendChild(b);
  });
}

function renderStuffTape(el, tokens, isInput) {
  el.innerHTML = '';
  const frag = document.createDocumentFragment();
  tokens.forEach((tok, idx) => {
    const span = document.createElement('span');
    span.className = 'stok ' + (tok.kind || 'data') + (tok.type === 'bit' ? ' bit' : ' byte');
    let step = isInput ? tok.inStep : tok.step;
    if (!Number.isFinite(step)) step = null;
    const baseTitle = tok.title || (tok.type === 'bit' ? 'Bit ' + tok.bit : 'Byte 0x' + tok.text);
    span.title = baseTitle + (step === null ? ' · not reached' : ' · click to jump to step ' + (step + 1));
    span.dataset.idx = String(idx);
    span.dataset.input = isInput ? '1' : '0';
    if (tok.type === 'bit') span.dataset.bit = tok.bit;
    span.tabIndex = 0;
    span.setAttribute('role', 'button');
    span.setAttribute('aria-label', baseTitle + (step === null ? '' : ', jump to step ' + (step + 1)));
    span.textContent = tok.text;
    if (tok.type === 'byte' && tok.sub) {
      const small = document.createElement('small');
      small.textContent = tok.sub;
      span.appendChild(small);
    }
    frag.appendChild(span);
  });
  el.appendChild(frag);
  return Array.from(el.children);
}

function clearStuffPanels() {
  const spec = stuffSpec();
  const tl = $('stuffTimeline');
  tl.max = '0'; tl.value = '0'; tl.style.setProperty('--p', '0%');
  $('stuffTimelineMarks').innerHTML = '';
  const wire = $('stuffWire');
  wire.innerHTML = '';
  wire.classList.remove('dense');
  $('stuffWireLegend').innerHTML = '';
  $('stuffWireInfo').textContent = '';
  $('stuffWireLabel').textContent = 'Wire anatomy';
  stuffWireSegs = [];
  const row = $('stuffEventRow');
  row.innerHTML = '';
  row.hidden = true;
  const pill = $('stuffEventPill');
  pill.textContent = 'IDLE';
  pill.className = 'stuffEventPill';
  $('stuffMeterCells').innerHTML = '';
  $('stuffMeterChips').innerHTML = '';
  stuffChipEls = [];
  $('stuffMeterCells').hidden = !spec.isBit;
  $('stuffMeterChips').hidden = !!spec.isBit;
  $('stuffMeterText').textContent = '—';
  $('stuffMeterLabel').textContent = spec.isBit ? ((STUFF_UI[stuffMode] && STUFF_UI[stuffMode].meterLabel) || 'Wire run') : 'Special byte detector';
  $('stuffRatioIn').style.width = '0%';
  $('stuffRatioOut').style.width = '0%';
  $('stuffRatioInVal').textContent = '—';
  $('stuffRatioOutVal').textContent = '—';
}

function setupStuffMonitor() {
  const spec = stuffSpec();
  const ui = STUFF_UI[stuffMode] || {};
  const cells = $('stuffMeterCells');
  const chips = $('stuffMeterChips');
  cells.innerHTML = '';
  chips.innerHTML = '';
  stuffChipEls = [];
  if (spec.isBit) {
    cells.hidden = false;
    chips.hidden = true;
    for (let i = 0; i < 5; i++) {
      const c = document.createElement('span');
      c.className = 'smcell';
      c.textContent = '·';
      cells.appendChild(c);
    }
    $('stuffMeterLabel').textContent = ui.meterLabel || 'Wire run';
  } else {
    cells.hidden = true;
    chips.hidden = false;
    (ui.chips || []).forEach(def => {
      const chip = document.createElement('span');
      chip.className = 'stuffChip';
      const b = document.createElement('b');
      b.textContent = def.label;
      const small = document.createElement('small');
      small.textContent = def.sub;
      chip.appendChild(b);
      chip.appendChild(small);
      chips.appendChild(chip);
      stuffChipEls.push(chip);
    });
    $('stuffMeterLabel').textContent = 'Special byte detector';
  }
}

function stuffStepTokens(trace, stepIdx) {
  const st = trace.steps[stepIdx] || {};
  const out = [];
  (st.src || []).forEach(i => { if (trace.inTokens[i]) out.push(trace.inTokens[i]); });
  (st.emit || []).forEach(t => out.push(t));
  (st.dropped || []).forEach(i => { if (trace.inTokens[i]) out.push(trace.inTokens[i]); });
  return out;
}

function stuffBitRun(trace, stepIdx) {
  const isEnc = stuffDir === 'encode';
  const bits = [];
  const addTok = t => {
    if (!t) return;
    bits.push(t.type === 'bit' ? t.bit : String.fromCharCode(t.v));
  };
  if (isEnc) {
    for (const t of trace.outTokens) {
      if (t.step < stepIdx) addTok(t);
      else if (t.step === stepIdx && t.kind !== 'stuffed') addTok(t);
    }
  } else {
    for (const t of trace.inTokens) {
      if (t.inStep < stepIdx) addTok(t);
      else if (t.inStep === stepIdx && !t.dropped) addTok(t);
    }
  }
  if (!bits.length) return { run: 0, bit: '' };
  if (stuffMode === 'bit') {
    let run = 0;
    for (let i = bits.length - 1; i >= 0 && bits[i] === '1'; i--) run++;
    return { run, bit: '1' };
  }
  const last = bits[bits.length - 1];
  let run = 0;
  for (let i = bits.length - 1; i >= 0 && bits[i] === last; i--) run++;
  return { run, bit: last };
}

function renderStuffWire(trace) {
  const el = $('stuffWire');
  const legend = $('stuffWireLegend');
  el.innerHTML = '';
  legend.innerHTML = '';
  stuffWireSegs = [];
  const isEnc = stuffDir === 'encode';
  const tokens = isEnc ? trace.outTokens : trace.inTokens;
  const u = stuffUnitWord();
  $('stuffWireLabel').textContent = isEnc ? 'Stuffed wire anatomy' : 'Incoming wire anatomy';
  $('stuffWireInfo').textContent = tokens.length + ' ' + u + (isEnc ? ' on the wire' : ' in the frame');
  if (!tokens.length) {
    const empty = document.createElement('span');
    empty.className = 'stuffWireEmpty';
    empty.textContent = 'no tokens';
    el.appendChild(empty);
    return;
  }
  el.classList.toggle('dense', tokens.length > 140);
  const frag = document.createDocumentFragment();
  tokens.forEach((tok, idx) => {
    const seg = document.createElement('span');
    seg.className = 'swseg ' + (tok.kind || 'data');
    const st = isEnc ? tok.step : tok.inStep;
    seg.dataset.step = String(Number.isFinite(st) ? st : 0);
    seg.dataset.idx = String(idx);
    const base = tok.title || (tok.type === 'bit' ? 'Bit ' + tok.bit : 'Byte 0x' + tok.text);
    seg.title = base + (Number.isFinite(st) ? ' · step ' + (st + 1) : '');
    frag.appendChild(seg);
  });
  el.appendChild(frag);
  stuffWireSegs = Array.from(el.children);
  const kinds = new Set(tokens.map(t => t.kind || 'data'));
  const labels = { data: 'data', frame: 'frame', esc: 'escape prefix', stuffed: 'escaped / stuffed', code: 'COBS code', restored: 'restored' };
  ['data', 'frame', 'esc', 'stuffed', 'code', 'restored'].forEach(k => {
    if (!kinds.has(k)) return;
    const item = document.createElement('span');
    item.className = 'swleg ' + k;
    const sw = document.createElement('i');
    const txt = document.createElement('span');
    txt.textContent = labels[k];
    item.appendChild(sw);
    item.appendChild(txt);
    legend.appendChild(item);
  });
}

function renderStuffTimelineMarks(trace) {
  const el = $('stuffTimelineMarks');
  el.innerHTML = '';
  const total = trace.steps.length;
  if (!total) return;
  const marks = [];
  trace.steps.forEach((st, idx) => {
    const emit = st.emit || [];
    let kind = '';
    let label = '';
    if ((st.dropped || []).length) { kind = 'drop'; label = 'destuff'; }
    else if (emit.some(t => t.kind === 'stuffed')) { kind = 'stuff'; label = 'stuff'; }
    else if (emit.some(t => t.kind === 'esc')) { kind = 'stuff'; label = 'escape'; }
    else if (emit.some(t => t.kind === 'frame')) { kind = 'frame'; label = 'frame'; }
    else if (emit.some(t => t.kind === 'code')) { kind = 'code'; label = 'COBS code'; }
    else if (emit.some(t => t.kind === 'restored')) { kind = 'restored'; label = 'restored'; }
    else if (!(st.src || []).length && emit.length) { kind = 'frame'; label = 'frame'; }
    if (kind) marks.push({ idx, kind, label });
  });
  const stride = marks.length > 180 ? Math.ceil(marks.length / 180) : 1;
  const frag = document.createDocumentFragment();
  marks.forEach((m, i) => {
    if (i % stride !== 0) return;
    const tick = document.createElement('span');
    tick.className = 'stmark ' + m.kind;
    tick.style.left = total > 1 ? (m.idx / (total - 1) * 100).toFixed(2) + '%' : '0%';
    tick.title = 'Step ' + (m.idx + 1) + ': ' + m.label;
    frag.appendChild(tick);
  });
  el.appendChild(frag);
}

function renderStuffBitPad() {
  const pad = $('stuffBitPad');
  const spec = stuffSpec();
  if (!spec.isBit) { pad.hidden = true; return; }
  pad.hidden = false;
  const wrap = $('stuffBitPadBits');
  const more = $('stuffBitPadMore');
  const add0 = $('stuffBitAdd0'), add1 = $('stuffBitAdd1'), del = $('stuffBitDel');
  wrap.innerHTML = '';
  more.hidden = true;
  more.textContent = '';
  const bits = stuffParsed ? stuffParsed.units.map(u => String.fromCharCode(u.v)).join('') : '';
  if (!bits.length) {
    const empty = document.createElement('span');
    empty.className = 'sbpEmpty';
    empty.textContent = 'Fix the bit payload above to edit it here.';
    wrap.appendChild(empty);
    add0.disabled = true; add1.disabled = true; del.disabled = true;
    return;
  }
  add0.disabled = add1.disabled = bits.length >= spec.max;
  del.disabled = false;
  const frag = document.createDocumentFragment();
  const shown = bits.slice(0, 72);
  for (let i = 0; i < shown.length; i++) {
    const ch = shown[i];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sbpBit b' + ch;
    b.textContent = ch;
    b.title = 'Bit ' + (i + 1) + ': ' + ch + ' — click to flip';
    b.setAttribute('aria-label', 'Bit ' + (i + 1) + ' is ' + ch + '. Click to flip to ' + (ch === '1' ? '0' : '1') + '.');
    b.dataset.bitIdx = String(i);
    frag.appendChild(b);
  }
  wrap.appendChild(frag);
  if (bits.length > shown.length) {
    more.hidden = false;
    more.textContent = '+' + (bits.length - shown.length) + ' more bits — edit above or use − Del.';
  }
}

function deriveStuffEvent(st, spec) {
  const emit = st.emit || [];
  const has = k => emit.some(t => t.kind === k);
  if (has('frame')) return { code: 'frame', label: stuffDir === 'encode' ? 'FRAME DELIMITER' : 'FRAME STRIPPED' };
  if (has('stuffed')) {
    if (stuffMode === 'cobs') return { code: 'code', label: 'COBS CODE BYTE' };
    return { code: 'stuff', label: spec.isBit ? 'STUFFED BIT INSERTED' : 'ESCAPE BYTE ADDED' };
  }
  if (has('esc')) return { code: 'stuff', label: spec.isBit ? 'STUFFED BIT INSERTED' : 'ESCAPE PREFIX' };
  if (has('code')) return { code: 'code', label: 'COBS CODE BYTE' };
  if ((st.dropped || []).length) return { code: 'drop', label: spec.isBit ? 'STUFFED BIT REMOVED' : 'ENCODED BYTE REMOVED' };
  if (has('restored')) return { code: 'restore', label: 'ORIGINAL BYTE RESTORED' };
  if (!(st.src || []).length && emit.length) return { code: 'frame', label: 'FRAME EVENT' };
  return { code: 'data', label: spec.isBit ? 'DATA BIT' : 'DATA BYTE' };
}

function renderStuffEventRow(trace, st, spec) {
  const row = $('stuffEventRow');
  row.innerHTML = '';
  const frag = document.createDocumentFragment();
  const add = (key, tok, role) => {
    const el = document.createElement('span');
    el.className = 'sev sev-' + role;
    const k = document.createElement('span');
    k.className = 'sevK';
    k.textContent = key;
    const val = document.createElement('span');
    val.textContent = tok.type === 'bit' ? tok.text : '0x' + tok.text;
    el.appendChild(k);
    el.appendChild(val);
    frag.appendChild(el);
  };
  (st.src || []).forEach(i => { const t = trace.inTokens[i]; if (t) add('IN', t, 'in'); });
  (st.emit || []).forEach(t => {
    const kind = t.kind || 'data';
    const key = kind === 'stuffed' ? (spec.isBit ? 'STUFF' : "ESC'D") : kind === 'esc' ? 'ESC' : kind === 'frame' ? 'FRAME' : kind === 'code' ? 'CODE' : kind === 'restored' ? 'RESTORE' : 'OUT';
    const role = kind === 'stuffed' ? 'stuffed' : kind;
    add(key, t, role);
  });
  (st.dropped || []).forEach(i => { const t = trace.inTokens[i]; if (t) add('DROP', t, 'drop'); });
  row.appendChild(frag);
  row.hidden = !row.children.length;
}

function jumpStuffStep(step) {
  const tr = currentStuffTrace();
  if (!tr) return;
  stopStuffPlay();
  stuffStep = Math.max(0, Math.min(tr.steps.length - 1, step));
  renderStuffStep();
}

function jumpStuffToken(idx, isInput) {
  const tr = currentStuffTrace();
  if (!tr) return;
  const tok = (isInput ? tr.inTokens : tr.outTokens)[idx];
  if (!tok) return;
  const st = isInput ? tok.inStep : tok.step;
  jumpStuffStep(Number.isFinite(st) ? st : tr.steps.length - 1);
}

function appendStuffBit(ch) {
  const spec = stuffSpec();
  if (!spec.isBit) return;
  const cur = $('stuffInput').value.replace(/\s+/g, '');
  if (cur && !/^[01]+$/.test(cur)) return;
  if (cur.length >= spec.max) return;
  stopStuffPlay();
  $('stuffInput').value = cur + ch;
  rebuildStuffing();
  const tr = currentStuffTrace();
  if (tr) { stuffStep = tr.steps.length - 1; renderStuffStep(); }
}

function flipStuffBit(idx) {
  const base = stuffParsed ? stuffParsed.units.map(u => String.fromCharCode(u.v)).join('') : '';
  if (idx < 0 || idx >= base.length) return;
  stopStuffPlay();
  $('stuffInput').value = base.slice(0, idx) + (base[idx] === '1' ? '0' : '1') + base.slice(idx + 1);
  rebuildStuffing(true);
}

function randomStuffPayload() {
  const spec = stuffSpec();
  const rnd = n => Math.floor(Math.random() * n);
  const pick = arr => arr[rnd(arr.length)];
  if (spec.isBit) {
    let bits = '';
    const len = 14 + rnd(8);
    for (let i = 0; i < len; i++) bits += Math.random() < 0.5 ? '0' : '1';
    const runLen = 5 + rnd(3);
    const bit = stuffMode === 'bit' ? '1' : (Math.random() < 0.5 ? '0' : '1');
    const pos = rnd(Math.max(1, bits.length - runLen + 1));
    bits = bits.slice(0, pos) + bit.repeat(runLen) + bits.slice(pos + runLen);
    return bits.slice(0, 48);
  }
  const letters = 'rustferrisRUST019xyz'.split('');
  const specials = {
    char: ['\\x10', '\\x10', '\\x10', '\\x02', '\\x03'],
    byte: ['\\x7e', '\\x7d', '\\n', '\\x01', '\\x1f', '\\x00'],
    slip: ['\\xc0', '\\xc0', '\\xdb'],
    cobs: ['\\x00', '\\x00', '\\x11', '\\x2a', '\\x7f']
  }[stuffMode] || ['\\x00'];
  let out = '';
  const n = 5 + rnd(5);
  for (let i = 0; i < n; i++) {
    if (Math.random() < 0.42) out += pick(specials);
    else out += pick(letters);
  }
  return out;
}

function scrollStuffNow(el) {
  if (!el || !el.parentElement) return;
  const tape = el.parentElement;
  if (tape.scrollHeight <= tape.clientHeight + 2) return;
  const top = el.offsetTop - tape.clientHeight / 2 + el.offsetHeight / 2;
  tape.scrollTop = Math.max(0, top);
}

function setStuffSpanState(el, key) {
  if (el._sst === key) return;
  el._sst = key;
  const drop = key.length > 5;
  const phase = drop ? key.slice(0, 5) : key;
  el.classList.toggle('pending', phase === 'pendi');
  el.classList.toggle('now', phase === 'now00');
  el.classList.toggle('done', phase === 'done0');
  el.classList.toggle('dropped', drop);
}
function setStuffWireState(seg, key) {
  if (seg._wst === key) return;
  seg._wst = key;
  seg.classList.toggle('pending', key[0] === 'p');
  seg.classList.toggle('now', key[0] === 'n');
  seg.classList.toggle('done', key[0] === 'd');
  seg.classList.toggle('dropped', key[1] === 'D');
}

function renderStuffStep() {
  const trace = currentStuffTrace();
  if (!trace) return;
  const total = trace.steps.length;
  if (stuffStep < 0) stuffStep = 0;
  if (stuffStep > total - 1) stuffStep = total - 1;
  $('stuffStepLabel').textContent = 'Step ' + (stuffStep + 1) + ' / ' + total;
  const spec = stuffSpec();
  const u = stuffUnitWord();
  if (stuffDir === 'encode') {
    $('stuffInLabel').textContent = 'Payload (' + trace.inTokens.length + ' ' + u + ')';
    $('stuffOutLabel').textContent = 'Stuffed output (' + trace.outTokens.length + ' ' + u + ')';
  } else {
    $('stuffInLabel').textContent = 'Stuffed stream in (' + trace.inTokens.length + ' ' + u + ')';
    $('stuffOutLabel').textContent = 'Recovered payload (' + trace.outTokens.length + ' ' + u + ')';
  }
  const extraWord = stuffMode === 'cobs'
    ? 'code byte' + (trace.stats.stuffed === 1 ? '' : 's')
    : spec.isBit
      ? 'stuffed bit' + (trace.stats.stuffed === 1 ? '' : 's')
      : 'escaped byte' + (trace.stats.stuffed === 1 ? '' : 's');
  const outSummary = trace.stats.outCount + ' ' + u + (stuffDir === 'encode'
    ? ' · +' + trace.stats.stuffed + ' ' + extraWord
    : ' · destuffed from ' + trace.stats.inCount + ' ' + u);
  $('stuffOutSummary').textContent = outSummary;
  let inNow = null, outNow = null;
  stuffInSpans.forEach((el, idx) => {
    const tok = trace.inTokens[idx];
    const st = tok && tok.inStep !== undefined ? tok.inStep : Infinity;
    const phase = st > stuffStep ? 'pendi' : st === stuffStep ? 'now00' : 'done0';
    setStuffSpanState(el, phase + (tok && tok.dropped && st <= stuffStep ? 'D' : ''));
    if (phase === 'now00') inNow = el;
  });
  stuffOutSpans.forEach((el, idx) => {
    const tok = trace.outTokens[idx];
    const st = tok && tok.step !== undefined ? tok.step : 0;
    const phase = st > stuffStep ? 'pendi' : st === stuffStep ? 'now00' : 'done0';
    setStuffSpanState(el, phase);
    if (phase === 'now00') outNow = el;
  });
  const noteEl = $('stuffStepNote');
  const step = trace.steps[stuffStep];
  noteEl.textContent = step ? step.note : '';

  // Timeline scrubber
  const tl = $('stuffTimeline');
  tl.max = String(Math.max(0, total - 1));
  tl.value = String(stuffStep);
  tl.style.setProperty('--p', total > 1 ? (stuffStep / (total - 1) * 100).toFixed(1) + '%' : '100%');

  // Wire anatomy segments
  const isEnc = stuffDir === 'encode';
  if (isEnc) {
    stuffWireSegs.forEach((seg, idx) => {
      const tok = trace.outTokens[idx];
      if (!tok) return;
      const st = tok.step;
      const finite = Number.isFinite(st);
      const phase = !finite || st > stuffStep ? 'p' : st === stuffStep ? 'n' : 'd';
      setStuffWireState(seg, phase + (tok.dropped && finite && st <= stuffStep ? 'D' : ''));
    });
  } else {
    stuffWireSegs.forEach((seg, idx) => {
      const tok = trace.inTokens[idx];
      if (!tok) return;
      const st = tok.inStep;
      const finite = Number.isFinite(st);
      const phase = !finite || st > stuffStep ? 'p' : st === stuffStep ? 'n' : 'd';
      setStuffWireState(seg, phase + (tok.dropped && finite && st <= stuffStep ? 'D' : ''));
    });
  }

  // Wire monitor (run meter for bit modes, special-byte detector for byte modes)
  if (step) {
    if (spec.isBit) {
      const r = stuffBitRun(trace, stuffStep);
      const run = Math.min(5, r.run);
      const trigger = (step.emit || []).some(t => t.kind === 'stuffed') || (step.dropped || []).length > 0;
      const cells = $('stuffMeterCells').children;
      for (let i = 0; i < cells.length; i++) {
        const on = i < run;
        cells[i].classList.toggle('on', on);
        cells[i].classList.toggle('full', on && run >= 5);
        cells[i].textContent = on ? (stuffMode === 'bit' ? '1' : (r.bit || '1')) : '·';
      }
      const runLabel = stuffMode === 'bit' ? 'trailing ones' : 'identical run';
      $('stuffMeterText').textContent = run + ' / 5 ' + runLabel + (trigger && run >= 5 ? ' · rule fired' : '');
    } else {
      const ui = STUFF_UI[stuffMode] || {};
      const curToks = stuffStepTokens(trace, stuffStep);
      const hits = [];
      stuffChipEls.forEach((chipEl, idx) => {
        const def = (ui.chips || [])[idx];
        const hit = !!(def && curToks.some(t => def.test(t)));
        chipEl.classList.toggle('hit', hit);
        if (hit) hits.push(def.label);
      });
      $('stuffMeterText').textContent = hits.length ? hits.join(' · ') : 'no special byte this step';
    }
    const ev = deriveStuffEvent(step, spec);
    const pill = $('stuffEventPill');
    pill.textContent = ev.label;
    pill.className = 'stuffEventPill ev-' + ev.code;
    renderStuffEventRow(trace, step, spec);
  }

  scrollStuffNow(inNow); scrollStuffNow(outNow);
  $('stuffStart').disabled = stuffStep === 0;
  $('stuffPrev').disabled = stuffStep === 0;
  $('stuffNext').disabled = stuffStep >= total - 1;
  $('stuffEnd').disabled = stuffStep >= total - 1;
  $('stuffPlay').textContent = stuffPlaying ? '⏸️ Pause' : '▶️ Play';
}

function updateStuffStats() {
  const trace = currentStuffTrace();
  if (!trace) return;
  const s = trace.stats;
  const spec = stuffSpec();
  const u = spec.isBit ? 'bits' : 'bytes';
  if (stuffDir === 'encode') {
    $('stuffStatInLabel').textContent = 'Input ' + u;
    $('stuffStatOutLabel').textContent = 'Output ' + u;
    $('stuffStatOverLabel').textContent = 'Overhead';
    $('stuffStatItemsLabel').textContent = stuffMode === 'cobs' ? 'COBS code bytes' : (spec.isBit ? 'Stuffed bits inserted' : 'Escape bytes added');
    $('stuffStatIn').textContent = s.inCount.toLocaleString();
    $('stuffStatOut').textContent = s.outCount.toLocaleString();
    $('stuffStatOver').textContent = (s.delta > 0 ? '+' : '') + s.delta.toLocaleString() + ' (' + (s.delta > 0 ? '+' : '') + s.pct.toFixed(1) + '%)';
    $('stuffStatItems').textContent = s.stuffed.toLocaleString();
  } else {
    $('stuffStatInLabel').textContent = 'Stuffed ' + u + ' in';
    $('stuffStatOutLabel').textContent = 'Recovered ' + u;
    $('stuffStatOverLabel').textContent = 'Overhead removed';
    $('stuffStatItemsLabel').textContent = 'Discarded input tokens';
    $('stuffStatIn').textContent = s.inCount.toLocaleString();
    $('stuffStatOut').textContent = s.outCount.toLocaleString();
    $('stuffStatOver').textContent = '−' + Math.abs(s.delta).toLocaleString() + ' (−' + Math.abs(s.pct).toFixed(1) + '%)';
    $('stuffStatItems').textContent = s.dropped.toLocaleString();
  }
  const maxCount = Math.max(s.inCount, s.outCount, 1);
  $('stuffRatioIn').style.width = Math.max(4, s.inCount / maxCount * 100).toFixed(1) + '%';
  $('stuffRatioOut').style.width = Math.max(4, s.outCount / maxCount * 100).toFixed(1) + '%';
  $('stuffRatioInVal').textContent = s.inCount.toLocaleString();
  $('stuffRatioOutVal').textContent = s.outCount.toLocaleString();
}

function showStuffError(msg) {
  const el = $('stuffErr');
  if (msg) { el.textContent = '⚠️ ' + msg; el.style.display = ''; }
  else { el.textContent = ''; el.style.display = 'none'; }
}

function resetStuffRace() {
  $('stuffRustTime').textContent = '—';
  $('stuffJsTime').textContent = '—';
  $('stuffRustBar').style.width = '0%';
  $('stuffJsBar').style.width = '0%';
  $('stuffRaceVerdict').textContent = '';
  $('stuffRaceProof').textContent = 'Not run yet — click Race to compare on this scheme and payload.';
  const card = $('stuffRaceCard');
  if (card) card.classList.remove('racing', 'done');
  ['stuffLaneRust', 'stuffLaneJs'].forEach(id => {
    const lane = $(id);
    if (lane) lane.classList.remove('winner');
  });
}

function renderStuffing() {
  const trace = currentStuffTrace();
  const spec = stuffSpec();
  const panel = $('lab-stuffing');
  if (panel) panel.dataset.smode = stuffMode;
  $('stuffModeBlurb').textContent = spec.blurb + (stuffDir === 'decode' ? ' Decode view steps through destuffing the generated stuffed stream.' : '');
  $('stuffInputLabel').textContent = spec.isBit
    ? 'Payload bits (0/1; spaces ignored)' + (stuffDir === 'decode' ? ' — destuffing steps shown below' : '')
    : 'Payload (text or \\xNN escapes)' + (stuffDir === 'decode' ? ' — destuffing steps shown below' : '');
  $('stuffInput').placeholder = spec.hint;
  renderStuffBitPad();
  if (!trace) return;
  setupStuffMonitor();
  stuffInSpans = renderStuffTape($('stuffInTape'), trace.inTokens, true);
  stuffOutSpans = renderStuffTape($('stuffOutTape'), trace.outTokens, false);
  renderStuffWire(trace);
  renderStuffTimelineMarks(trace);
  updateStuffStats();
  renderStuffStep();
}

async function updateStuffProof(parsed, encBytes, decBytes, mode) {
  const seq = ++stuffProofSeq;
  const el = $('stuffProof');
  el.classList.remove('err');
  el.textContent = 'Checking Rust WASM against JavaScript…';
  try {
    const w = await loadWasm();
    if (seq !== stuffProofSeq) return;
    const spec = STUFF_MODES[mode];
    new Uint8Array(w.memory.buffer, w.stuff_in_ptr(), parsed.bytes.length).set(parsed.bytes);
    const encLen = w.stuff_encode(spec.id, parsed.bytes.length) >>> 0;
    if (encLen === 0xFFFFFFFF) throw new Error('Rust encode rejected the input');
    const rustEnc = new Uint8Array(w.memory.buffer, w.stuff_out_ptr(), encLen);
    if (!bytesEqual(rustEnc, encBytes)) throw new Error('Rust encode (' + encLen + ' bytes) differs from JS (' + encBytes.length + ' bytes)');
    const decLen = w.stuff_decode(spec.id, encLen) >>> 0;
    if (decLen === 0xFFFFFFFF) throw new Error('Rust destuff failed');
    const rustDec = new Uint8Array(w.memory.buffer, w.stuff_dec_ptr(), decLen);
    if (!bytesEqual(rustDec, parsed.bytes)) throw new Error('Rust destuff differs from the original payload');
    if (!bytesEqual(rustDec, decBytes)) throw new Error('Rust destuff differs from JS destuff');
    const rustHash = w.fnv1a32_buf(w.stuff_out_ptr(), encLen) >>> 0;
    let jsHash = 2166136261;
    for (let i = 0; i < encBytes.length; i++) jsHash = Math.imul(jsHash ^ encBytes[i], 16777619) >>> 0;
    if (rustHash !== jsHash) throw new Error('FNV-1a checksum mismatch between Rust and JS');
    if (seq !== stuffProofSeq) return;
    el.classList.remove('err');
    el.textContent = '✓ Rust WASM encode = JS encode (' + encLen + ' ' + (spec.isBit ? 'bits' : 'bytes') + ') · ✓ Rust destuff restores the payload · FNV-1a 0x' + hex32(rustHash) + ' matches JS';
  } catch (err) {
    if (seq !== stuffProofSeq) return;
    el.classList.add('err');
    el.textContent = 'Rust WASM proof unavailable: ' + err.message;
  }
}

function rebuildStuffing(keepStep) {
  const prevStep = stuffStep;
  stopStuffPlay();
  if (stuffInputTimer) { clearTimeout(stuffInputTimer); stuffInputTimer = null; }
  const mode = stuffMode;
  const spec = stuffSpec();
  const parsed = parseStuffPayload(mode, $('stuffInput').value);
  stuffProofSeq++;
  resetStuffRace();
  if (parsed.error) {
    stuffParsed = null;
    stuffEncodeTrace = null;
    stuffDecodeTrace = null;
    showStuffError(parsed.error);
    $('stuffInTape').innerHTML = '';
    $('stuffOutTape').innerHTML = '';
    stuffInSpans = [];
    stuffOutSpans = [];
    $('stuffStepNote').textContent = '';
    $('stuffStepLabel').textContent = 'Step 0 / 0';
    $('stuffInLabel').textContent = 'Payload';
    $('stuffOutLabel').textContent = 'Output';
    $('stuffOutSummary').textContent = '';
    clearStuffPanels();
    renderStuffBitPad();
    $('stuffProof').classList.remove('err');
    $('stuffProof').textContent = 'Fix the payload above to run the Rust WASM proof.';
    $('stuffStart').disabled = true; $('stuffPrev').disabled = true; $('stuffNext').disabled = true; $('stuffEnd').disabled = true; $('stuffPlay').disabled = true;
    return;
  }
  showStuffError('');
  $('stuffPlay').disabled = false;
  stuffParsed = parsed;
  try {
    const encTrace = buildEncodeTrace(mode, parsed.units.map(cloneTok));
    const decTrace = buildDecodeTrace(mode, encTrace.outTokens.map(cloneTok));
    const encBytes = tokensToBytes(encTrace.outTokens);
    const decBytes = tokensToBytes(decTrace.outTokens);
    if (!bytesEqual(decBytes, parsed.bytes)) throw new Error('JavaScript destuff did not restore the original payload');
    stuffEncodeTrace = encTrace;
    stuffDecodeTrace = decTrace;
    stuffStep = 0;
    $('stuffPlay').disabled = false;
    renderStuffing();
    if (keepStep === true) {
      const tr = currentStuffTrace();
      if (tr) {
        stuffStep = Math.max(0, Math.min(prevStep, tr.steps.length - 1));
        renderStuffStep();
      }
    }
    updateStuffProof(parsed, encBytes, decBytes, mode);
  } catch (err) {
    stuffEncodeTrace = null;
    stuffDecodeTrace = null;
    showStuffError(err.message);
    $('stuffStepNote').textContent = '';
    clearStuffPanels();
    renderStuffBitPad();
    $('stuffProof').classList.add('err');
    $('stuffProof').textContent = 'Simulation error: ' + err.message;
  }
}

function setStuffMode(mode) {
  if (!STUFF_MODES[mode]) return;
  stopStuffPlay();
  stuffMode = mode;
  const panel = $('lab-stuffing');
  if (panel) panel.dataset.smode = mode;
  document.querySelectorAll('.stuffMode').forEach(b => {
    const on = b.dataset.smode === mode;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const spec = STUFF_MODES[mode];
  $('stuffInput').value = spec.defaultInput;
  renderStuffPresets();
  rebuildStuffing();
}

function setStuffDir(dir) {
  stopStuffPlay();
  stuffDir = dir;
  document.querySelectorAll('.stuffDir').forEach(b => {
    const on = b.dataset.sdir === dir;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  stuffStep = 0;
  if (currentStuffTrace()) renderStuffing();
}

function buildStuffRaceInput(parsed) {
  const base = parsed.bytes;
  const target = 65536;
  const out = new Uint8Array(target);
  for (let i = 0; i < target; i += base.length) {
    out.set(base.subarray(0, Math.min(base.length, target - i)), i);
  }
  return out;
}

async function runStuffRace() {
  if (stuffRaceBusy) return;
  if (!stuffParsed || !stuffEncodeTrace) {
    $('stuffRaceProof').textContent = 'Fix the payload first, then race.';
    return;
  }
  const mode = stuffMode;
  const spec = STUFF_MODES[mode];
  const parsed = stuffParsed;
  stuffRaceBusy = true;
  const btn = $('stuffRaceBtn');
  const card = $('stuffRaceCard');
  if (card) { card.classList.add('racing'); card.classList.remove('done'); }
  ['stuffLaneRust', 'stuffLaneJs'].forEach(id => { const lane = $(id); if (lane) lane.classList.remove('winner'); });
  btn.disabled = true;
  btn.textContent = '🏎️ Racing…';
  $('stuffRaceVerdict').textContent = 'Warming up JIT…';
  $('stuffRaceProof').textContent = 'Running 24 encode → checksum → destuff → verify rounds per trial (median of 3)…';
  try {
    const w = await loadWasm();
    const raceIn = buildStuffRaceInput(parsed);
    const target = raceIn.length;
    const rounds = 24;
    const outBuf = new Uint8Array(target * 2 + 64);
    const decBuf = new Uint8Array(target + 64);
    new Uint8Array(w.memory.buffer, w.stuff_in_ptr(), target).set(raceIn);
    const rustOnce = () => {
      const t0 = performance.now();
      const h = w.stuff_bench(spec.id, target, rounds) >>> 0;
      const t1 = performance.now();
      return { ms: t1 - t0, h };
    };
    const jsOnce = () => {
      const t0 = performance.now();
      let h = 2166136261;
      for (let r = 0; r < rounds; r++) {
        const outN = jsStuffEncodeInto(mode, raceIn, target, outBuf);
        if (outN < 0) throw new Error('JavaScript encode failed');
        for (let i = 0; i < outN; i++) h = Math.imul(h ^ outBuf[i], 16777619) >>> 0;
        const decN = jsStuffDecodeInto(mode, outBuf, outN, decBuf);
        if (decN !== target) throw new Error('JavaScript destuff length mismatch');
        for (let i = 0; i < decN; i++) if (decBuf[i] !== raceIn[i]) throw new Error('JavaScript destuff differs from input');
      }
      const t1 = performance.now();
      return { ms: t1 - t0, h: h >>> 0 };
    };
    jsOnce();
    rustOnce();
    const jTimes = [], rTimes = [];
    let jH = 0, rH = 0;
    for (let trial = 0; trial < 3; trial++) {
      if (trial % 2 === 0) {
        const j = jsOnce(); jTimes.push(j.ms); jH = j.h;
        const rr = rustOnce(); rTimes.push(rr.ms); rH = rr.h;
      } else {
        const rr = rustOnce(); rTimes.push(rr.ms); rH = rr.h;
        const j = jsOnce(); jTimes.push(j.ms); jH = j.h;
      }
    }
    if (rH === 0) throw new Error('Rust benchmark round-trip failed');
    if (jH !== rH) throw new Error('Checksum mismatch: Rust 0x' + hex32(rH) + ' vs JS 0x' + hex32(jH));
    const rustMs = medianNum(rTimes);
    const jsMs = medianNum(jTimes);
    const maxMs = Math.max(rustMs, jsMs, 0.0001);
    $('stuffRustTime').textContent = fmtMs(rustMs);
    $('stuffJsTime').textContent = fmtMs(jsMs);
    $('stuffRustBar').style.width = Math.max(4, (rustMs / maxMs) * 100).toFixed(1) + '%';
    $('stuffJsBar').style.width = Math.max(4, (jsMs / maxMs) * 100).toFixed(1) + '%';
    const ratio = Math.max(rustMs, jsMs) / Math.max(Math.min(rustMs, jsMs), 0.0001);
    let verdict;
    if (ratio < 1.08) verdict = '⚖️ Too close to call';
    else if (rustMs < jsMs) verdict = '🏆 Rust WASM faster by ' + ratio.toFixed(1) + '×';
    else verdict = '🌐 JavaScript faster by ' + ratio.toFixed(1) + '×';
    $('stuffRaceVerdict').textContent = verdict;
    if (card) { card.classList.remove('racing'); card.classList.add('done'); }
    if (ratio >= 1.08) {
      const winner = $(rustMs < jsMs ? 'stuffLaneRust' : 'stuffLaneJs');
      if (winner) winner.classList.add('winner');
    }
    $('stuffRaceProof').innerHTML = '✓ Same output checksum on both sides: <code>0x' + hex32(rH) + '</code> (FNV-1a over every encoded byte, ' + rounds + ' rounds × ' + target.toLocaleString() + ' ' + (spec.isBit ? 'bits' : 'bytes') + ') · both destuffed back to identical input.<br><span class="muted">Timing = median of 3 browser trials; results vary by device/JIT. Python is not executed in this page — copy the Python core below and run it locally to compare.</span>';
    awardXP(15, 'Stuffing race checksum verified', 'stuffing-race-first');
  } catch (err) {
    if (card) card.classList.remove('racing');
    $('stuffRaceVerdict').textContent = '';
    $('stuffRaceProof').innerHTML = '<span class="err">Race error: ' + esc(err.message) + '</span>';
  } finally {
    if (card) card.classList.remove('racing');
    stuffRaceBusy = false;
    btn.disabled = false;
    btn.textContent = '🏎️ Race Rust vs JS';
  }
}

function ensureStuffingLab() {
  if ($('lab-stuffing').dataset.booted) return;
  $('lab-stuffing').dataset.booted = '1';
  $('stuffPy').textContent = STUFF_PY;
  document.querySelectorAll('.stuffMode').forEach(b => b.onclick = () => setStuffMode(b.dataset.smode));
  document.querySelectorAll('.stuffDir').forEach(b => b.onclick = () => setStuffDir(b.dataset.sdir));
  $('stuffStart').onclick = () => { stopStuffPlay(); stuffStep = 0; renderStuffStep(); };
  $('stuffEnd').onclick = () => { stopStuffPlay(); const tr = currentStuffTrace(); if (tr) stuffStep = tr.steps.length - 1; renderStuffStep(); };
  $('stuffPrev').onclick = () => { stopStuffPlay(); stuffStep = Math.max(0, stuffStep - 1); renderStuffStep(); };
  $('stuffNext').onclick = () => { stopStuffPlay(); const tr = currentStuffTrace(); if (tr) stuffStep = Math.min(tr.steps.length - 1, stuffStep + 1); renderStuffStep(); };
  $('stuffPlay').onclick = () => {
    const tr = currentStuffTrace();
    if (!tr) return;
    if (stuffPlaying) { stopStuffPlay(); return; }
    if (stuffStep >= tr.steps.length - 1) { stuffStep = 0; renderStuffStep(); }
    stuffPlaying = true;
    $('stuffPlay').textContent = '⏸️ Pause';
    scheduleStuffNext();
  };
  $('stuffReset').onclick = () => { stopStuffPlay(); stuffStep = 0; renderStuffStep(); };
  const syncSpeedVal = () => { const out = $('stuffSpeedVal'); if (out) out.textContent = $('stuffSpeed').value; };
  $('stuffSpeed').oninput = syncSpeedVal;
  syncSpeedVal();
  $('stuffTimeline').oninput = () => {
    const v = parseInt($('stuffTimeline').value, 10);
    if (Number.isFinite(v)) jumpStuffStep(v);
  };
  $('stuffInput').oninput = () => {
    if (stuffInputTimer) clearTimeout(stuffInputTimer);
    stuffInputTimer = setTimeout(() => { stuffInputTimer = null; rebuildStuffing(); }, 140);
  };
  $('stuffBitPadBits').addEventListener('click', e => {
    const b = e.target.closest('.sbpBit');
    if (!b) return;
    flipStuffBit(parseInt(b.dataset.bitIdx, 10));
  });
  $('stuffBitAdd0').onclick = () => appendStuffBit('0');
  $('stuffBitAdd1').onclick = () => appendStuffBit('1');
  $('stuffBitDel').onclick = () => {
    const base = stuffParsed ? stuffParsed.units.map(u => String.fromCharCode(u.v)).join('') : '';
    if (!base.length) return;
    stopStuffPlay();
    $('stuffInput').value = base.slice(0, -1);
    rebuildStuffing(true);
  };
  $('stuffRandom').onclick = () => {
    stopStuffPlay();
    $('stuffInput').value = randomStuffPayload();
    rebuildStuffing();
  };
  const tapeKey = isInput => e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const tok = e.target.closest('.stok');
    if (!tok) return;
    e.preventDefault();
    e.stopPropagation();
    jumpStuffToken(parseInt(tok.dataset.idx, 10), isInput);
  };
  $('stuffInTape').addEventListener('click', e => {
    const tok = e.target.closest('.stok');
    if (tok) jumpStuffToken(parseInt(tok.dataset.idx, 10), true);
  });
  $('stuffOutTape').addEventListener('click', e => {
    const tok = e.target.closest('.stok');
    if (tok) jumpStuffToken(parseInt(tok.dataset.idx, 10), false);
  });
  $('stuffInTape').addEventListener('keydown', tapeKey(true));
  $('stuffOutTape').addEventListener('keydown', tapeKey(false));
  $('stuffWire').addEventListener('click', e => {
    const seg = e.target.closest('.swseg');
    if (!seg) return;
    const st = parseInt(seg.dataset.step, 10);
    if (Number.isFinite(st)) jumpStuffStep(st);
  });
  $('lab-stuffing').addEventListener('keydown', e => {
    if ($('lab-stuffing').hidden) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t && t.closest && t.closest('textarea, input, select, button, a, .stok, [contenteditable="true"]')) return;
    const tr = currentStuffTrace();
    if (!tr) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); jumpStuffStep(stuffStep - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); jumpStuffStep(stuffStep + 1); }
    else if (e.key === 'Home') { e.preventDefault(); jumpStuffStep(0); }
    else if (e.key === 'End') { e.preventDefault(); jumpStuffStep(tr.steps.length - 1); }
    else if (e.key === ' ') { e.preventDefault(); $('stuffPlay').click(); }
  });
  $('stuffRaceBtn').onclick = runStuffRace;
  $('stuffPyCopy').onclick = () => copyText(STUFF_PY, 'stuffing.py (Python core)');
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopStuffPlay(); });
  document.querySelectorAll('.labTab').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.labtab !== 'stuffing') stopStuffPlay();
  }));
  setStuffDir('encode');
  setStuffMode('bit');
}

/* Boot the Stuffing Lab only when its tab is first opened (keeps initial page load light). */
function initStuffingLab() {
  const panel = $('lab-stuffing');
  if (!panel) return;
  const boot = () => { if (!panel.hidden) ensureStuffingLab(); };
  document.querySelectorAll('.labTab').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.labtab === 'stuffing') boot();
    else stopStuffPlay();
  }));
  window.addEventListener('rustrush:view', boot);
  boot();
}
initStuffingLab();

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

/* ---------- 3D Maze (Rust raycaster + avatar, tactical map, telemetry) ---------- */
const MAZE_AVATARS = {
  ferris: { emoji: '🦀', name: 'Ferris' },
  bot: { emoji: '🤖', name: 'Bot' },
  fox: { emoji: '🦊', name: 'Fox' },
  penguin: { emoji: '🐧', name: 'Penguin' }
};
let mazeAvatar = 'ferris';
try {
  const savedAvatar = localStorage.getItem('rust-maze-avatar');
  if (savedAvatar && MAZE_AVATARS[savedAvatar]) mazeAvatar = savedAvatar;
} catch (_) {}

let mazeRunning = true, mazeStarted = false, mazeLast = 0, mazeKeys = 0, mazeDragDx = 0, mazeMap = null, mazeRaf = 0;
let mazeCells = null, mazeStart = { c: 2, r: 7 }, mazeExit = { c: 15, r: 11 };
let mazePx = 2.5, mazePy = 7.5, mazeAngle = 0, mazeWon = false, mazeImmersive = false, mazeHome = null;
let mazeElapsed = 0, mazeSteps = 0, mazeDist = 0, mazeTrail = [], mazeRoute = [], mazeCellKey = '', mazeTimerOn = false;
let mazeFps = 0, mazeFrameMs = 0, mazeLastHud = 0, mazeLastMap = 0;
const mazeCv = $('mazeCv');
const mazeCharCv = $('mazeCharCv');
const mazeCharCtx = mazeCharCv ? mazeCharCv.getContext('2d') : null;
let mazeCharW = 0, mazeCharH = 0, mazeCharSig = '', mazeCharDrawn = false;
let mazeWalkPhase = 0, mazeMoveBlend = 0, mazeLean = 0, mazePrevAngle = 0;
const mazeReducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

function mazeShouldRun() {
  if (!wasm || !mazeStarted || !mazeRunning || mazeWon || document.hidden) return false;
  const panel = $('lab-maze');
  return !!panel && !panel.hidden && panel.getClientRects().length > 0;
}
function syncMazeLoop() {
  const should = mazeShouldRun();
  if (should && !mazeRaf) {
    mazeLast = 0;
    mazeRaf = requestAnimationFrame(mazeLoop);
  } else if (!should && mazeRaf) {
    cancelAnimationFrame(mazeRaf);
    mazeRaf = 0;
  }
}
function mazePalette() {
  const night = document.body.classList.contains('night');
  const cs = getComputedStyle(document.body);
  const v = (name, fb) => (cs.getPropertyValue(name) || '').trim() || fb;
  return {
    bg: v('--rr-panel-solid', night ? '#0F1D31' : '#FFFCF7'),
    floor: v('--rr-panel-2', night ? '#13253D' : '#FFF3E8'),
    wall: night ? '#3A557E' : '#E8CBA8',
    wallTop: night ? '#7FA3D4' : '#C2410C',
    muted: v('--rr-muted', night ? '#A9BDD6' : '#6D5A4D'),
    trail: night ? '#38BDF8' : '#0284C7',
    route: night ? 'rgba(148,190,255,.45)' : 'rgba(109,90,77,.42)',
    exit: night ? '#2DD4BF' : '#0D9488'
  };
}
function mazeRoundRect(c, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rr);
  c.lineTo(x + w, y + h - rr);
  c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  c.lineTo(x + rr, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rr);
  c.lineTo(x, y + rr);
  c.quadraticCurveTo(x, y, x + rr, y);
  c.closePath();
}
function drawMazeFerris(c, a) {
  const { stride, strideB } = a;
  c.lineCap = 'round';
  /* legs behind shell */
  for (const side of [-1, 1]) {
    const sw = side < 0 ? stride : strideB;
    for (let i = 0; i < 3; i++) {
      const y0 = -52 + i * 9;
      const x0 = side * (34 - i * 2);
      const spread = side * (64 - i * 7);
      const foot = y0 + 26 + (i === 1 ? sw * 5 : -sw * 4);
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(spread * 0.85, y0 + 10, spread, foot);
      c.strokeStyle = '#7C2D12'; c.lineWidth = 9; c.stroke();
      c.strokeStyle = '#F97316'; c.lineWidth = 4.5; c.stroke();
    }
  }
  /* arms + claws */
  const clawL = -8 - stride * 7;
  const clawR = -8 + strideB * 7;
  const drawClaw = (side, dy) => {
    c.save();
    c.translate(side * 44, -66 + dy);
    c.rotate(side * 0.42 - side * stride * 0.12);
    c.beginPath();
    c.moveTo(-side * 16, 10);
    c.quadraticCurveTo(-side * 8, 14, 0, 16);
    c.strokeStyle = '#7C2D12'; c.lineWidth = 10; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = '#EA580C'; c.lineWidth = 5.5; c.stroke();
    const g = c.createLinearGradient(0, -34, 0, 18);
    g.addColorStop(0, '#FF8A5B'); g.addColorStop(0.5, '#F43F5E'); g.addColorStop(1, '#BE123C');
    c.beginPath();
    c.moveTo(0, 16);
    c.bezierCurveTo(-20, 16, -25, -8, -11, -27);
    c.lineTo(-1, -14);
    c.lineTo(9, -27);
    c.bezierCurveTo(23, -8, 18, 16, 0, 16);
    c.closePath();
    c.fillStyle = g; c.fill();
    c.strokeStyle = '#7F1D1D'; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke();
    c.beginPath();
    c.arc(-7, -4, 5.5, Math.PI * 0.9, Math.PI * 1.7);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2.6; c.stroke();
    c.restore();
  };
  drawClaw(-1, clawL);
  drawClaw(1, clawR);
  /* shell */
  const sg = c.createRadialGradient(-12, -78, 4, 0, -58, 48);
  sg.addColorStop(0, '#FF9A6B'); sg.addColorStop(0.55, '#F0432E'); sg.addColorStop(1, '#A4132B');
  c.beginPath();
  c.ellipse(0, -58, 39, 34, 0, 0, Math.PI * 2);
  c.fillStyle = sg; c.fill();
  c.strokeStyle = '#7F1D1D'; c.lineWidth = 3.4; c.stroke();
  c.beginPath();
  c.ellipse(0, -47, 23, 15, 0, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,236,214,.42)'; c.fill();
  c.beginPath();
  c.ellipse(-11, -76, 13, 7, -0.5, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,.34)'; c.fill();
  for (const sx of [-24, 24]) {
    c.beginPath(); c.arc(sx, -49, 6.5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,120,120,.35)'; c.fill();
  }
  c.beginPath();
  c.arc(0, -54, 11, Math.PI * 0.16, Math.PI * 0.84);
  c.strokeStyle = '#7F1D1D'; c.lineWidth = 2.8; c.lineCap = 'round'; c.stroke();
  /* eye stalks */
  for (const side of [-1, 1]) {
    const ex = side * 15 + a.look * 3, ey = -101;
    c.beginPath();
    c.moveTo(side * 10, -85);
    c.lineTo(ex, ey + 6);
    c.strokeStyle = '#7F1D1D'; c.lineWidth = 8; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = '#E11D48'; c.lineWidth = 4.4; c.stroke();
    c.beginPath();
    c.ellipse(ex, ey, 10, 10 * a.blink, 0, 0, Math.PI * 2);
    c.fillStyle = '#FFFDF8'; c.fill();
    c.strokeStyle = '#7F1D1D'; c.lineWidth = 2.6; c.stroke();
    if (a.blink > 0.4) {
      c.beginPath();
      c.arc(ex + a.look * 2.4, ey, 4.2, 0, Math.PI * 2);
      c.fillStyle = '#1F130C'; c.fill();
      c.beginPath();
      c.arc(ex + a.look * 2.4 - 1.4, ey - 1.6, 1.5, 0, Math.PI * 2);
      c.fillStyle = '#FFFFFF'; c.fill();
    }
  }
}
function drawMazeBot(c, a) {
  /* treads */
  for (const side of [-1, 1]) {
    const fy = side < 0 ? -Math.max(0, a.stride) * 3.5 : -Math.max(0, -a.stride) * 3.5;
    c.save(); c.translate(side * 17, fy);
    const bg = c.createLinearGradient(0, -15, 0, 0);
    bg.addColorStop(0, '#475569'); bg.addColorStop(1, '#0F172A');
    mazeRoundRect(c, -13, -15, 26, 15, 6);
    c.fillStyle = bg; c.fill();
    c.strokeStyle = '#0B1220'; c.lineWidth = 3; c.stroke();
    mazeRoundRect(c, -9, -8, 18, 3.5, 1.7);
    c.fillStyle = '#FB923C'; c.fill();
    c.restore();
  }
  /* arms */
  for (const side of [-1, 1]) {
    const swing = side < 0 ? a.stride : a.strideB;
    c.save();
    c.translate(side * 33, -76);
    c.rotate(side * (0.18 + swing * 0.18));
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(side * 10, 26);
    c.strokeStyle = '#1E293B'; c.lineWidth = 12; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = '#94A3B8'; c.lineWidth = 7; c.stroke();
    c.beginPath(); c.arc(side * 11, 31, 9, 0, Math.PI * 2);
    c.fillStyle = '#FB923C'; c.fill();
    c.strokeStyle = '#1E293B'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.arc(side * 8, 28, 2.4, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
    c.restore();
  }
  /* torso */
  const tg = c.createLinearGradient(-28, -95, 28, -32);
  tg.addColorStop(0, '#E2E8F0'); tg.addColorStop(0.55, '#94A3B8'); tg.addColorStop(1, '#64748B');
  mazeRoundRect(c, -32, -94, 64, 62, 16);
  c.fillStyle = tg; c.fill();
  c.strokeStyle = '#1E293B'; c.lineWidth = 3.4; c.stroke();
  mazeRoundRect(c, -17, -76, 34, 26, 7);
  c.fillStyle = '#0F172A'; c.fill(); c.strokeStyle = '#1E293B'; c.lineWidth = 2.4; c.stroke();
  const pulse = a.reduced ? 1 : 0.78 + Math.sin(a.t / 320) * 0.22;
  const cg = c.createRadialGradient(0, -63, 0, 0, -63, 16);
  cg.addColorStop(0, 'rgba(251,146,60,' + (0.55 * pulse).toFixed(3) + ')'); cg.addColorStop(1, 'rgba(251,146,60,0)');
  c.beginPath(); c.arc(0, -63, 16, 0, Math.PI * 2); c.fillStyle = cg; c.fill();
  c.beginPath(); c.arc(0, -63, 5.2, 0, Math.PI * 2); c.fillStyle = '#FDBA74'; c.fill();
  for (const [bx, by] of [[-24, -84], [24, -84], [-24, -40], [24, -40]]) {
    c.beginPath(); c.arc(bx, by, 2.2, 0, Math.PI * 2); c.fillStyle = '#475569'; c.fill();
  }
  c.fillStyle = '#475569'; mazeRoundRect(c, -12, -102, 24, 10, 4); c.fill();
  /* head */
  const hg = c.createLinearGradient(0, -142, 0, -100);
  hg.addColorStop(0, '#F1F5F9'); hg.addColorStop(0.6, '#CBD5E1'); hg.addColorStop(1, '#94A3B8');
  mazeRoundRect(c, -40, -142, 80, 44, 15);
  c.fillStyle = hg; c.fill(); c.strokeStyle = '#1E293B'; c.lineWidth = 3.4; c.stroke();
  for (const side of [-1, 1]) {
    mazeRoundRect(c, side * 44 - 5, -128, 10, 18, 4);
    c.fillStyle = '#FB923C'; c.fill(); c.strokeStyle = '#1E293B'; c.lineWidth = 2.4; c.stroke();
  }
  /* antenna */
  c.save();
  c.translate(0, -142);
  c.rotate(a.reduced ? 0 : Math.sin(a.t / 380) * 0.12 + a.stride * 0.08);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -14);
  c.strokeStyle = '#1E293B'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.arc(0, -18, 8, 0, Math.PI * 2); c.fillStyle = 'rgba(244,63,94,.28)'; c.fill();
  c.beginPath(); c.arc(0, -18, 4.6, 0, Math.PI * 2); c.fillStyle = '#F43F5E'; c.fill();
  c.strokeStyle = '#1E293B'; c.lineWidth = 2; c.stroke();
  c.restore();
  /* visor */
  mazeRoundRect(c, -31, -132, 62, 27, 10);
  const vg = c.createLinearGradient(0, -132, 0, -105);
  vg.addColorStop(0, '#0B1220'); vg.addColorStop(1, '#172554');
  c.fillStyle = vg; c.fill(); c.strokeStyle = '#0B1220'; c.lineWidth = 2.4; c.stroke();
  for (const side of [-1, 1]) {
    const ex = side * 14;
    const eg = c.createRadialGradient(ex, -118, 0, ex, -118, 9);
    eg.addColorStop(0, 'rgba(56,189,248,.55)'); eg.addColorStop(1, 'rgba(56,189,248,0)');
    c.beginPath(); c.arc(ex, -118, 9, 0, Math.PI * 2); c.fillStyle = eg; c.fill();
    c.beginPath();
    c.ellipse(ex, -118, 5.4, 6.6 * a.blink, 0, 0, Math.PI * 2);
    c.fillStyle = '#7DD3FC'; c.fill();
    if (a.blink > .4) {
      c.beginPath(); c.arc(ex - 1.5, -120, 1.8, 0, Math.PI * 2); c.fillStyle = '#F0F9FF'; c.fill();
    }
  }
  c.fillStyle = '#38BDF8';
  for (let i = -1; i <= 1; i++) { mazeRoundRect(c, i * 7 - 3, -110, 6, 2.4, 1.2); c.fill(); }
  c.beginPath(); c.ellipse(-22, -136, 9, 3, -0.2, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,.45)'; c.fill();
}
function drawMazeFox(c, a) {
  /* tail */
  c.save();
  c.translate(22, -48);
  c.rotate((a.reduced ? 0 : Math.sin(a.t / 520) * 0.1) + a.stride * 0.14);
  const tg = c.createLinearGradient(0, 0, 62, -62);
  tg.addColorStop(0, '#EA580C'); tg.addColorStop(0.65, '#F97316'); tg.addColorStop(1, '#FFF7ED');
  c.beginPath();
  c.moveTo(-4, 6);
  c.bezierCurveTo(24, 12, 62, 2, 68, -30);
  c.bezierCurveTo(72, -56, 52, -74, 34, -62);
  c.bezierCurveTo(22, -46, 12, -22, -4, 6);
  c.closePath();
  c.fillStyle = tg; c.fill(); c.strokeStyle = '#7C2D12'; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke();
  c.save(); c.clip();
  c.beginPath(); c.ellipse(56, -58, 26, 22, 0.5, 0, Math.PI * 2); c.fillStyle = '#FFF7ED'; c.fill();
  c.restore();
  c.restore();
  /* feet */
  for (const side of [-1, 1]) {
    const fy = side < 0 ? -Math.max(0, -a.stride) * 3 : -Math.max(0, a.stride) * 3;
    mazeRoundRect(c, side * 16 - 11, -12 + fy, 22, 12, 6);
    c.fillStyle = '#7C2D12'; c.fill();
    c.strokeStyle = '#431407'; c.lineWidth = 2.4; c.stroke();
  }
  /* body */
  const bg = c.createLinearGradient(0, -98, 0, -10);
  bg.addColorStop(0, '#FB923C'); bg.addColorStop(1, '#EA580C');
  c.beginPath(); c.ellipse(0, -50, 30, 42, 0, 0, Math.PI * 2); c.fillStyle = bg; c.fill();
  c.strokeStyle = '#7C2D12'; c.lineWidth = 3.4; c.stroke();
  c.beginPath(); c.ellipse(0, -46, 18, 29, 0, 0, Math.PI * 2); c.fillStyle = '#FFF7ED'; c.fill();
  /* arms */
  for (const side of [-1, 1]) {
    const sw2 = side < 0 ? a.strideB : a.stride;
    c.save(); c.translate(side * 27, -62); c.rotate(side * (0.5 + sw2 * 0.3));
    mazeRoundRect(c, -7, -4, 14, 28, 7);
    c.fillStyle = '#EA580C'; c.fill(); c.strokeStyle = '#7C2D12'; c.lineWidth = 2.8; c.stroke();
    c.beginPath(); c.ellipse(0, 22, 6.5, 5, 0, 0, Math.PI * 2); c.fillStyle = '#431407'; c.fill();
    c.restore();
  }
  /* ears */
  for (const side of [-1, 1]) {
    c.save(); c.translate(side * 25, -118); c.rotate(side * 0.06 + (a.reduced ? 0 : Math.sin(a.t / 640 + side) * 0.025));
    c.beginPath(); c.moveTo(-15, 12); c.lineTo(-4, -38); c.lineTo(17, 6); c.closePath();
    c.fillStyle = '#EA580C'; c.fill(); c.strokeStyle = '#7C2D12'; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke();
    c.beginPath(); c.moveTo(-7, 6); c.lineTo(-3, -22); c.lineTo(8, 3); c.closePath();
    c.fillStyle = '#FDE68A'; c.fill();
    c.restore();
  }
  /* head */
  const hg = c.createLinearGradient(0, -132, 0, -62);
  hg.addColorStop(0, '#FDBA74'); hg.addColorStop(0.5, '#FB923C'); hg.addColorStop(1, '#EA580C');
  c.beginPath();
  c.moveTo(-40, -88);
  c.bezierCurveTo(-42, -114, -26, -132, 0, -132);
  c.bezierCurveTo(26, -132, 42, -114, 40, -88);
  c.bezierCurveTo(38, -68, 20, -62, 0, -62);
  c.bezierCurveTo(-20, -62, -38, -68, -40, -88);
  c.closePath();
  c.fillStyle = hg; c.fill(); c.strokeStyle = '#7C2D12'; c.lineWidth = 3.4; c.stroke();
  c.beginPath(); c.ellipse(-13, -80, 21, 16, 0.25, 0, Math.PI * 2); c.fillStyle = '#FFF7ED'; c.fill();
  c.beginPath(); c.ellipse(13, -80, 21, 16, -0.25, 0, Math.PI * 2); c.fillStyle = '#FFF7ED'; c.fill();
  c.beginPath(); c.ellipse(0, -74, 14, 11, 0, 0, Math.PI * 2); c.fillStyle = '#FFF7ED'; c.fill();
  c.beginPath(); c.ellipse(0, -88, 6.5, 4.8, 0, 0, Math.PI * 2); c.fillStyle = '#1C1917'; c.fill();
  c.beginPath(); c.moveTo(0, -84); c.lineTo(0, -79);
  c.moveTo(0, -79); c.quadraticCurveTo(-5, -73, -10, -77);
  c.moveTo(0, -79); c.quadraticCurveTo(5, -73, 10, -77);
  c.strokeStyle = '#7C2D12'; c.lineWidth = 2.2; c.lineCap = 'round'; c.stroke();
  for (const side of [-1, 1]) {
    const ex = side * 17 + a.look * 3, ey = -102;
    c.beginPath(); c.ellipse(ex, ey, 6.2, 7.6 * a.blink, 0, 0, Math.PI * 2); c.fillStyle = '#1C1917'; c.fill();
    if (a.blink > .4) {
      c.beginPath(); c.arc(ex - 1.8, ey - 2.4, 2.1, 0, Math.PI * 2); c.fillStyle = '#FFFBEB'; c.fill();
    }
    c.beginPath(); c.moveTo(ex - 7, ey - 11); c.lineTo(ex + 7, ey - 9 + side * 1.5);
    c.strokeStyle = '#9A3412'; c.lineWidth = 2.2; c.lineCap = 'round'; c.stroke();
  }
}
function drawMazePenguin(c, a) {
  /* feet */
  for (const side of [-1, 1]) {
    const sw = side < 0 ? a.stride : a.strideB;
    c.save(); c.translate(side * 18, -3 - Math.max(0, sw) * 3.5);
    c.beginPath();
    c.moveTo(-13, 2); c.quadraticCurveTo(-15, -7, -4, -7); c.lineTo(6, -7);
    c.quadraticCurveTo(16, -6, 14, 3); c.quadraticCurveTo(2, 8, -13, 2); c.closePath();
    c.fillStyle = '#FB923C'; c.fill(); c.strokeStyle = '#9A3412'; c.lineWidth = 2.4; c.stroke();
    c.restore();
  }
  /* flippers */
  for (const side of [-1, 1]) {
    const flap = side * (0.3 + (side < 0 ? a.strideB : a.stride) * 0.35);
    c.save(); c.translate(side * 33, -86); c.rotate(side * 0.5 + flap);
    c.beginPath();
    c.moveTo(0, -6); c.bezierCurveTo(16, 2, 18, 34, 6, 48); c.bezierCurveTo(-2, 40, -6, 16, 0, -6);
    c.closePath();
    const fg = c.createLinearGradient(0, -6, 10, 48);
    fg.addColorStop(0, '#1E293B'); fg.addColorStop(1, '#0F172A');
    c.fillStyle = fg; c.fill(); c.strokeStyle = '#020617'; c.lineWidth = 3; c.stroke();
    c.restore();
  }
  /* body */
  const bg = c.createRadialGradient(-14, -112, 6, 0, -62, 66);
  bg.addColorStop(0, '#334155'); bg.addColorStop(0.55, '#1E293B'); bg.addColorStop(1, '#0B1220');
  c.beginPath(); c.ellipse(0, -62, 40, 56, 0, 0, Math.PI * 2); c.fillStyle = bg; c.fill();
  c.strokeStyle = '#020617'; c.lineWidth = 3.4; c.stroke();
  const wg = c.createLinearGradient(0, -100, 0, -8);
  wg.addColorStop(0, '#FFFFFF'); wg.addColorStop(1, '#DBEAFE');
  c.beginPath(); c.ellipse(0, -56, 25, 42, 0, 0, Math.PI * 2); c.fillStyle = wg; c.fill();
  c.beginPath(); c.ellipse(-13, -98, 17, 21, 0.15, 0, Math.PI * 2); c.fillStyle = '#F8FAFC'; c.fill();
  c.beginPath(); c.ellipse(13, -98, 17, 21, -0.15, 0, Math.PI * 2); c.fillStyle = '#F8FAFC'; c.fill();
  for (const side of [-1, 1]) {
    c.beginPath(); c.ellipse(side * 24, -84, 6.5, 4.5, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(251,113,133,.35)'; c.fill();
  }
  for (const side of [-1, 1]) {
    const ex = side * 14 + a.look * 2.4, ey = -103;
    c.beginPath(); c.ellipse(ex, ey, 5.2, 6.8 * a.blink, 0, 0, Math.PI * 2); c.fillStyle = '#0F172A'; c.fill();
    if (a.blink > .4) {
      c.beginPath(); c.arc(ex - 1.6, ey - 2.2, 1.9, 0, Math.PI * 2); c.fillStyle = '#FFFFFF'; c.fill();
    }
  }
  const kg = c.createLinearGradient(0, -99, 0, -79);
  kg.addColorStop(0, '#FDBA74'); kg.addColorStop(1, '#EA580C');
  c.beginPath();
  c.moveTo(-11, -95); c.quadraticCurveTo(0, -101, 11, -95); c.quadraticCurveTo(7, -84, 0, -79); c.quadraticCurveTo(-7, -84, -11, -95); c.closePath();
  c.fillStyle = kg; c.fill(); c.strokeStyle = '#9A3412'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); c.moveTo(-6, -93); c.quadraticCurveTo(0, -90, 6, -93);
  c.strokeStyle = 'rgba(154,52,18,.6)'; c.lineWidth = 1.8; c.stroke();
  c.beginPath(); c.moveTo(-5, -117); c.quadraticCurveTo(-2, -126, 2, -122); c.quadraticCurveTo(6, -127, 8, -116);
  c.strokeStyle = '#1E293B'; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
}
function drawMazeCharacter(ts) {
  if (!mazeCharCv || !mazeCharCtx || !mazeCv) return;
  const rect = mazeCv.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.max(1, Math.round(rect.width * dpr)), bh = Math.max(1, Math.round(rect.height * dpr));
  const reduced = !!mazeReducedMotion.matches;
  const sig = mazeAvatar + '|' + bw + 'x' + bh;
  if (reduced && mazeCharDrawn && sig === mazeCharSig) return;
  if (mazeCharCv.width !== bw || mazeCharCv.height !== bh) { mazeCharCv.width = bw; mazeCharCv.height = bh; }
  mazeCharW = rect.width; mazeCharH = rect.height; mazeCharSig = sig;
  const c = mazeCharCtx;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, rect.width, rect.height);

  const t = ts || performance.now();
  const blend = reduced ? 0 : mazeMoveBlend;
  const stride = reduced ? 0 : Math.sin(mazeWalkPhase) * blend;
  const strideB = reduced ? 0 : Math.sin(mazeWalkPhase + Math.PI) * blend;
  const bob = reduced ? 0 : (Math.abs(Math.sin(mazeWalkPhase)) * 3.4 * blend + Math.sin(t / 760) * 1.1);
  const lean = reduced ? 0 : mazeLean;
  const seeds = { ferris: 0, bot: 1, fox: 2, penguin: 3 };
  const blinkCycle = (t + (seeds[mazeAvatar] || 0) * 900) % 4300;
  const blink = reduced ? 1 : (blinkCycle > 4120 ? 0.12 : 1);
  const look = reduced ? 0 : Math.max(-1, Math.min(1, mazeLean * 5));

  const h = rect.height;
  const scale = Math.max(0.46, Math.min(1.3, h / 390));
  const cx = rect.width * 0.5;
  const ground = rect.height * 0.955;

  /* soft contact shadow */
  c.save();
  c.translate(cx, ground + 3);
  c.scale(1, 0.26);
  const sg = c.createRadialGradient(0, 0, 2, 0, 0, 58 * scale);
  sg.addColorStop(0, 'rgba(20,12,6,.38)');
  sg.addColorStop(0.6, 'rgba(20,12,6,.18)');
  sg.addColorStop(1, 'rgba(20,12,6,0)');
  c.beginPath(); c.arc(0, 0, 58 * scale, 0, Math.PI * 2);
  c.fillStyle = sg; c.fill();
  c.restore();

  c.save();
  c.translate(cx + lean * 12, ground - bob * scale);
  c.rotate(lean * 0.55);
  c.scale(scale, scale);
  const anim = { stride, strideB, blend, blink, t, look, reduced };
  const drawer = { ferris: drawMazeFerris, bot: drawMazeBot, fox: drawMazeFox, penguin: drawMazePenguin }[mazeAvatar];
  if (drawer) drawer(c, anim);
  c.restore();
  mazeCharDrawn = true;
}

function mazePassable(c, r) {
  return r >= 0 && r < 16 && c >= 0 && c < 16 && !!mazeCells && !!mazeCells[r] && mazeCells[r][c] !== '#';
}
function mazeBfs(fromC, fromR, toC, toR) {
  if (!mazeCells) return [];
  const key = (c, r) => r * 16 + c;
  const prev = new Map();
  const q = [[fromC, fromR]];
  const startK = key(fromC, fromR), goalK = key(toC, toR);
  prev.set(startK, -1);
  let head = 0;
  while (head < q.length) {
    const [c, r] = q[head++];
    if (c === toC && r === toR) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, k = key(nc, nr);
      if (!mazePassable(nc, nr) || prev.has(k)) continue;
      prev.set(k, key(c, r));
      q.push([nc, nr]);
    }
  }
  if (!prev.has(goalK)) return [];
  const path = [];
  let k = goalK;
  while (k !== -1) {
    path.push({ c: k % 16, r: Math.floor(k / 16) });
    k = prev.get(k);
  }
  return path.reverse();
}
function mazeUpdateRoute(force) {
  const c = Math.floor(mazePx), r = Math.floor(mazePy);
  const ck = c + ',' + r;
  if (!force && ck === mazeCellKey) return false;
  mazeCellKey = ck;
  mazeRoute = mazeBfs(c, r, mazeExit.c, mazeExit.r);
  return true;
}
function updateMazeHud() {
  if ($('mazeTimer')) $('mazeTimer').textContent = mazeElapsed.toFixed(1) + ' s';
  if ($('mazeSteps')) $('mazeSteps').textContent = mazeSteps + ' steps · ' + mazeDist.toFixed(1) + ' m';
  if ($('mazeObjective')) {
    const left = mazeRoute.length ? Math.max(0, mazeRoute.length - 1) : null;
    $('mazeObjective').textContent = mazeWon ? 'Exit reached ✓' : (left == null ? 'Find the exit E' : 'Exit E · ' + left + ' cells');
  }
  if ($('mazeRust')) {
    $('mazeRust').textContent = mazeStarted
      ? ('480 rays · ' + mazeFrameMs.toFixed(1) + ' ms · ' + Math.round(mazeFps) + ' fps')
      : 'loading…';
  }
}
function drawMazeMap() {
  const cv = $('mazeMapCv');
  if (!cv) return;
  const S = 320;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.round(S * dpr);
  if (cv.width !== bw || cv.height !== bw) { cv.width = bw; cv.height = bw; }
  const ctx = cv.getContext('2d');
  const p = mazePalette();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, S, S);
  if (!mazeCells) {
    ctx.fillStyle = p.muted;
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Loading map…', S / 2, S / 2);
    return;
  }
  const cell = S / 16;
  for (let r = 0; r < 16; r++) {
    const row = mazeCells[r] || '';
    for (let c = 0; c < 16; c++) {
      const ch = row[c] || '#';
      const x = c * cell, y = r * cell;
      if (ch === '#') {
        ctx.fillStyle = p.wall;
        ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        ctx.globalAlpha = 0.32;
        ctx.fillStyle = p.wallTop;
        ctx.fillRect(x + 1, y + 1, cell - 2, 2.5);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = (c + r) % 2 === 0 ? p.floor : p.bg;
        ctx.fillRect(x, y, cell, cell);
      }
    }
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = p.muted;
  ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('S', (mazeStart.c + 0.5) * cell, (mazeStart.r + 0.5) * cell + 0.5);

  /* route hint dots (BFS shortest path from the player cell to the exit) */
  if (!mazeWon && mazeRoute.length > 1) {
    ctx.fillStyle = p.route;
    for (let i = 1; i < mazeRoute.length - 1; i++) {
      const rc = mazeRoute[i];
      ctx.beginPath();
      ctx.arc((rc.c + 0.5) * cell, (rc.r + 0.5) * cell, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* walked trail */
  if (mazeTrail.length) {
    ctx.strokeStyle = p.trail;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    const first = mazeTrail[0];
    ctx.moveTo(first.x * cell, first.y * cell);
    for (let i = 1; i < mazeTrail.length; i++) ctx.lineTo(mazeTrail[i].x * cell, mazeTrail[i].y * cell);
    ctx.lineTo(mazePx * cell, mazePy * cell);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* exit cell */
  const ex = (mazeExit.c + 0.5) * cell, ey = (mazeExit.r + 0.5) * cell;
  ctx.beginPath();
  ctx.arc(ex, ey, cell * 0.45, 0, Math.PI * 2);
  ctx.globalAlpha = mazeWon ? 0.32 : 0.18;
  ctx.fillStyle = p.exit;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(ex, ey, cell * 0.33, 0, Math.PI * 2);
  ctx.fillStyle = p.exit;
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('E', ex, ey + 0.5);

  /* player avatar + facing tick */
  const ux = mazePx * cell, uy = mazePy * cell, ang = mazeAngle;
  const fx = Math.cos(ang), fy = Math.sin(ang);
  ctx.beginPath();
  ctx.moveTo(ux + fx * 8, uy + fy * 8);
  ctx.lineTo(ux + fx * 14, uy + fy * 14);
  ctx.strokeStyle = p.trail;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ux, uy, cell * 0.46, 0, Math.PI * 2);
  ctx.fillStyle = p.bg;
  ctx.globalAlpha = 0.88;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = p.trail;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.font = '15px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
  ctx.fillText(MAZE_AVATARS[mazeAvatar].emoji, ux, uy + 1);
}
function mazeSetAvatar(id) {
  if (!MAZE_AVATARS[id]) return false;
  mazeAvatar = id;
  try { localStorage.setItem('rust-maze-avatar', id); } catch (_) {}
  document.querySelectorAll('[data-maze-avatar]').forEach(b => {
    const on = b.dataset.mazeAvatar === id;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const a = MAZE_AVATARS[id];
  if ($('mazeAvatarChip')) $('mazeAvatarChip').textContent = a.emoji + ' ' + a.name;
  mazeCharSig = '';
  drawMazeMap();
  drawMazeCharacter(performance.now());
  return true;
}
function setMazeImmersive(on) {
  if (mazeImmersive === on) return;
  const panel = $('lab-maze');
  if (!panel) return;
  if (on) {
    mazeHome = { parent: panel.parentNode, next: panel.nextSibling };
    document.body.appendChild(panel);
  } else if (mazeHome && mazeHome.parent) {
    if (mazeHome.next && mazeHome.next.parentNode === mazeHome.parent) mazeHome.parent.insertBefore(panel, mazeHome.next);
    else mazeHome.parent.appendChild(panel);
    mazeHome = null;
  }
  mazeImmersive = on;
  document.body.classList.toggle('maze-immersive', on);
  const btn = $('mazeFull');
  if (btn) {
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? '✕ Close' : '⛶ Expand';
  }
  mazeLast = 0;
  syncMazeLoop();
  drawMazeMap();
  drawMazeCharacter(performance.now());
}
function mazeWin() {
  if (mazeWon) return;
  mazeWon = true;
  mazeKeys = 0;
  mazeDragDx = 0;
  updateMazeHud();
  const a = MAZE_AVATARS[mazeAvatar];
  const summary = mazeElapsed.toFixed(1) + ' s · ' + mazeSteps + ' steps · ' + mazeDist.toFixed(1) + ' m · ' + a.emoji + ' ' + a.name;
  if ($('mazeWinText')) $('mazeWinText').textContent = summary;
  if ($('mazeWin')) $('mazeWin').hidden = false;
  if ($('mazePause')) $('mazePause').disabled = true;
  if ($('mazeStatus')) $('mazeStatus').textContent = 'Exit reached ✓ — ' + summary;
  drawMazeMap();
  syncMazeLoop();
  showToast('🎉 Exit reached in ' + mazeElapsed.toFixed(1) + ' s!');
  awardXP(35, 'Escaped the Rust maze', 'maze-win');
}
async function mazeNew() {
  try {
    await loadWasm();
    if (!wasm || !wasm.maze_new) return;
    wasm.maze_new();
    mazeStarted = true;
    mazeWon = false;
    mazeRunning = true;
    mazeKeys = 0; mazeDragDx = 0;
    mazeLast = 0; mazeLastHud = 0; mazeLastMap = 0;
    mazeElapsed = 0; mazeSteps = 0; mazeDist = 0;
    mazeTrail = []; mazeRoute = []; mazeCellKey = ''; mazeTimerOn = false;
    mazeFps = 0; mazeFrameMs = 0;
    const st = readState() || {};
    if (st.map) {
      mazeCells = st.map.split('/');
      mazeMap = mazeCells;
      mazeStart = { c: 2, r: 7 };
      mazeExit = { c: 15, r: 11 };
      mazeCells.forEach((row, r) => {
        const sc = row.indexOf('S');
        if (sc >= 0) mazeStart = { c: sc, r };
        const ec = row.indexOf('E');
        if (ec >= 0) mazeExit = { c: ec, r };
      });
    }
    mazePx = typeof st.px === 'number' ? st.px : mazeStart.c + 0.5;
    mazePy = typeof st.py === 'number' ? st.py : mazeStart.r + 0.5;
    mazeAngle = typeof st.a === 'number' ? st.a : 0;
    mazePrevAngle = mazeAngle;
    mazeWalkPhase = 0; mazeMoveBlend = 0; mazeLean = 0; mazeCharSig = '';
    if ($('mazeWin')) $('mazeWin').hidden = true;
    if ($('mazePause')) {
      $('mazePause').disabled = false;
      $('mazePause').textContent = '⏸️ Pause';
    }
    if ($('mazeStatus')) $('mazeStatus').textContent = 'Engine ready — WASD / arrows to walk, drag to look, or use the pad';
    mazeUpdateRoute(true);
    updateMazeHud();
    drawMazeMap();
    drawMazeCharacter(performance.now());
    syncMazeLoop();
  } catch (e) {
    if ($('mazeStatus')) $('mazeStatus').textContent = '⚠️ ' + e.message;
  }
}
function mazeLoop(ts) {
  mazeRaf = 0;
  if (!mazeShouldRun()) { mazeLast = 0; return; }
  const rawDt = mazeLast ? Math.max(0, ts - mazeLast) : 16.7;
  const dt = mazeLast ? Math.min(50, rawDt) : 16.7;
  mazeLast = ts;
  const instFps = 1000 / Math.max(1, Math.min(200, rawDt || 16.7));
  mazeFps = mazeFps ? mazeFps * 0.9 + instFps * 0.1 : instFps;
  if (mazeKeys !== 0 || Math.abs(mazeDragDx) > 1e-4) mazeTimerOn = true;
  if (mazeTimerOn) mazeElapsed += dt / 1000;

  const prevPx = mazePx, prevPy = mazePy;
  const t0 = performance.now();
  wasm.maze_step(dt, mazeKeys, mazeDragDx);
  mazeDragDx = 0;
  const st = readState() || {};
  mazePx = typeof st.px === 'number' ? st.px : prevPx;
  mazePy = typeof st.py === 'number' ? st.py : prevPy;
  mazeAngle = typeof st.a === 'number' ? st.a : mazeAngle;

  const len = 480 * 320 * 4;
  const bytes = new Uint8ClampedArray(wasm.memory.buffer, wasm.img_buf_ptr(), len);
  mazeCv.getContext('2d').putImageData(new ImageData(bytes, 480, 320), 0, 0);
  const work = performance.now() - t0;
  mazeFrameMs = mazeFrameMs ? mazeFrameMs * 0.88 + work * 0.12 : work;

  const moved = Math.hypot(mazePx - prevPx, mazePy - prevPy);
  let da = mazeAngle - mazePrevAngle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  mazePrevAngle = mazeAngle;
  const stepBlend = Math.min(1, dt / 90);
  if (moved > 1e-4) {
    mazeWalkPhase += moved * 7.2;
    mazeMoveBlend += (1 - mazeMoveBlend) * stepBlend;
  } else {
    mazeMoveBlend += (0 - mazeMoveBlend) * Math.min(1, dt / 150);
    if (mazeMoveBlend < 0.012) mazeMoveBlend = 0;
  }
  const turnRate = da / Math.max(0.001, dt / 1000);
  const leanTarget = Math.max(-0.18, Math.min(0.18, turnRate * 0.075));
  mazeLean += (leanTarget - mazeLean) * Math.min(1, dt / 70);
  if (Math.abs(mazeLean) < 0.002) mazeLean = 0;
  drawMazeCharacter(ts);

  let cellChanged = false;
  if (moved > 1e-4) {
    mazeDist += moved;
    if (Math.floor(mazePx) !== Math.floor(prevPx) || Math.floor(mazePy) !== Math.floor(prevPy)) mazeSteps += 1;
    const lastPoint = mazeTrail[mazeTrail.length - 1];
    if (!lastPoint || Math.hypot(mazePx - lastPoint.x, mazePy - lastPoint.y) >= 0.12) {
      mazeTrail.push({ x: mazePx, y: mazePy });
      if (mazeTrail.length > 900) mazeTrail.shift();
    }
  }
  if (mazeUpdateRoute(false)) cellChanged = true;

  if (!mazeWon && Math.floor(mazePx) === mazeExit.c && Math.floor(mazePy) === mazeExit.r) {
    mazeWin();
  }

  if (!mazeLastHud || ts - mazeLastHud > 120) {
    updateMazeHud();
    mazeLastHud = ts;
  }
  if (cellChanged || !mazeLastMap || ts - mazeLastMap > 70) {
    drawMazeMap();
    mazeLastMap = ts;
  }
  awardXP(10, 'Entered the 3D maze', 'maze-first');
  if (mazeShouldRun()) mazeRaf = requestAnimationFrame(mazeLoop);
}

const MAZE_KEY_BITS = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8 };
addEventListener('keydown', e => {
  if (e.key === 'Escape' && mazeImmersive) {
    e.preventDefault();
    setMazeImmersive(false);
    const btn = $('mazeFull');
    if (btn) btn.focus();
    return;
  }
  const bit = MAZE_KEY_BITS[e.code];
  if (!bit) return;
  const panel = $('lab-maze');
  if (!panel || panel.hidden || !panel.classList.contains('active')) return;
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
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (_) {}
    mazeKeys |= bit;
  });
  const off = e => { if (e && e.preventDefault) e.preventDefault(); mazeKeys &= ~bit; };
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('pointercancel', off);
  b.addEventListener('lostpointercapture', off);
  b.addEventListener('contextmenu', e => e.preventDefault());
});
document.querySelectorAll('[data-maze-avatar]').forEach(b => {
  b.addEventListener('click', () => {
    if (mazeSetAvatar(b.dataset.mazeAvatar)) showToast(MAZE_AVATARS[mazeAvatar].emoji + ' ' + MAZE_AVATARS[mazeAvatar].name + ' is ready to explore');
  });
});
if (mazeCv) {
  let lastX = null;
  mazeCv.style.cursor = 'grab';
  mazeCv.addEventListener('pointerdown', e => {
    lastX = e.clientX;
    mazeCv.style.cursor = 'grabbing';
    try { mazeCv.setPointerCapture(e.pointerId); } catch (_) {}
  });
  mazeCv.addEventListener('pointermove', e => {
    if (lastX === null) return;
    mazeDragDx += e.clientX - lastX;
    lastX = e.clientX;
  });
  const endDrag = () => { lastX = null; mazeCv.style.cursor = 'grab'; };
  mazeCv.addEventListener('pointerup', endDrag);
  mazeCv.addEventListener('pointercancel', endDrag);
  mazeCv.addEventListener('lostpointercapture', endDrag);

  const newBtn = $('mazeNew');
  if (newBtn) newBtn.onclick = () => mazeNew();
  const againBtn = $('mazeAgain');
  if (againBtn) againBtn.onclick = () => mazeNew();
  const pauseBtn = $('mazePause');
  if (pauseBtn) pauseBtn.onclick = () => {
    if (mazeWon) return;
    mazeRunning = !mazeRunning;
    pauseBtn.textContent = mazeRunning ? '⏸️ Pause' : '▶️ Resume';
    if (!mazeRunning) mazeKeys = 0;
    if (mazeRunning) mazeLast = 0;
    syncMazeLoop();
    drawMazeCharacter(performance.now());
  };
  const fullBtn = $('mazeFull');
  if (fullBtn) fullBtn.onclick = () => setMazeImmersive(!mazeImmersive);

  document.querySelectorAll('.labTab').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.labtab !== 'maze' && mazeImmersive) setMazeImmersive(false);
    syncMazeLoop();
  }));
  window.addEventListener('rustrush:view', () => {
    if (mazeImmersive) setMazeImmersive(false);
    syncMazeLoop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) mazeKeys = 0;
    syncMazeLoop();
  });
  window.addEventListener('rustrush:theme', () => { drawMazeMap(); drawMazeCharacter(performance.now()); });
  window.addEventListener('resize', () => { mazeCharSig = ''; drawMazeCharacter(performance.now()); });
  if (typeof ResizeObserver !== 'undefined' && mazeCv) {
    try {
      new ResizeObserver(() => { mazeCharSig = ''; drawMazeCharacter(performance.now()); }).observe(mazeCv);
    } catch (_) {}
  }

  mazeSetAvatar(mazeAvatar);
  drawMazeMap();
  mazeNew();
  syncMazeLoop();
  drawMazeCharacter(performance.now());
}

window.RustMaze = {
  restart() { return mazeNew(); },
  setAvatar(id) { return mazeSetAvatar(id); },
  getState() {
    const c = Math.floor(mazePx), r = Math.floor(mazePy);
    return {
      ready: !!(wasm && wasm.maze_new) && mazeStarted,
      status: $('mazeStatus') ? $('mazeStatus').textContent : '',
      avatar: mazeAvatar,
      avatarLabel: MAZE_AVATARS[mazeAvatar].emoji + ' ' + MAZE_AVATARS[mazeAvatar].name,
      running: mazeRunning && !mazeWon,
      paused: !mazeRunning,
      won: mazeWon,
      px: mazePx, py: mazePy, angle: mazeAngle,
      cell: { c, r },
      start: { c: mazeStart.c, r: mazeStart.r },
      exit: { c: mazeExit.c, r: mazeExit.r },
      elapsed: mazeElapsed, steps: mazeSteps, distance: mazeDist,
      trail: mazeTrail.length,
      route: mazeRoute.length ? Math.max(0, mazeRoute.length - 1) : 0,
      objective: $('mazeObjective') ? $('mazeObjective').textContent : '',
      telemetry: { raysPerFrame: 480, frameMs: mazeFrameMs, fps: mazeFps, raysPerSec: Math.round(480 * mazeFps) },
      immersive: mazeImmersive,
      rafActive: !!mazeRaf,
      keys: mazeKeys,
      character: {
        avatar: mazeAvatar,
        inView: !!mazeCharCv,
        drawn: mazeCharDrawn,
        canvasWidth: mazeCharCv ? mazeCharCv.width : 0,
        canvasHeight: mazeCharCv ? mazeCharCv.height : 0,
        viewWidth: mazeCharW, viewHeight: mazeCharH,
        moving: mazeMoveBlend > 0.12, lean: mazeLean, walkPhase: mazeWalkPhase,
        reducedMotion: !!mazeReducedMotion.matches
      },
      mapCells: mazeCells ? mazeCells.slice() : null
    };
  }
};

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
/* Render the hidden Fractal tab lazily when it is first opened (avoids ~80 ms of work on page load). */
(function initMandelLazy() {
  let booted = false;
  const boot = () => {
    if (booted) return;
    const panel = $('lab-mandel');
    if (!panel || panel.hidden) return;
    booted = true;
    renderMandel();
  };
  document.querySelectorAll('.labTab').forEach(b => {
    if (b.dataset.labtab === 'mandel') b.addEventListener('click', boot);
  });
  window.addEventListener('rustrush:view', boot);
  boot();
})();

/* ---------- N-body gravity sandbox (Rust/WASM) ---------- */
let nbodyRunning = true, nbodyStarted = false, nbodyLast = 0, nbodyPrev = [], nbodyRaf = 0;
const nbodyCv = $('nbodyCv');
function nbodyShouldRun() {
  if (!wasm || !nbodyStarted || !nbodyRunning || document.hidden) return false;
  const panel = $('lab-nbody');
  return !!panel && !panel.hidden;
}
function syncNbodyLoop() {
  const should = nbodyShouldRun();
  if (should && !nbodyRaf) {
    nbodyLast = performance.now();
    nbodyRaf = requestAnimationFrame(nbodyLoop);
  } else if (!should && nbodyRaf) {
    cancelAnimationFrame(nbodyRaf);
    nbodyRaf = 0;
  }
}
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
    syncNbodyLoop();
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
  nbodyRaf = 0;
  if (!nbodyShouldRun()) { nbodyLast = ts; return; }
  const dt = nbodyLast ? Math.min(50, ts - nbodyLast) : 16.7;
  nbodyLast = ts;
  wasm.nbody_step(dt);
  const st = readState();
  if (st && st.bodies) drawNbody(st.bodies);
  if (nbodyShouldRun()) nbodyRaf = requestAnimationFrame(nbodyLoop);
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
    syncNbodyLoop();
  };
  nbodyNew();
  syncNbodyLoop();
}

function syncFrameLoops() {
  if (typeof syncSnakeLoop === 'function') syncSnakeLoop();
  if (typeof syncSimLoop === 'function') syncSimLoop();
  if (typeof syncMazeLoop === 'function') syncMazeLoop();
  if (typeof syncNbodyLoop === 'function') syncNbodyLoop();
}
window.addEventListener('rustrush:view', syncFrameLoops);
document.addEventListener('visibilitychange', syncFrameLoops);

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
  document.querySelectorAll('button:not(:disabled), .tourstep, nav.topnav a').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${Math.max(-4, Math.min(4, dx * 0.05))}px, ${Math.max(-5, Math.min(5, dy * 0.07))}px)`;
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
}

/* ---------- minimal adaptive cursor halo (fine pointers, motion-safe) ----------
   A soft 16px halo that follows the pointer with a light, natural spring:
   - grows gently (to 28px) over clickable things
   - fades out over text fields so the native caret stays clear
   - gives a small tactile press on click
   - stops its rAF loop when settled, hides on touch / reduced motion */
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const ring = $('cursorRing');
  if (ring) {
    const INTERACTIVE = 'button, a, [role="button"], summary, label, select, [role="tab"], [role="switch"], input[type="range"], input[type="checkbox"], input[type="radio"], .card, .tourstep, .stok, .chip, canvas, .swatch';
    const TEXT_INPUT = 'textarea, [contenteditable="true"], input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"])';
    const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let tx = -100, ty = -100, x = -100, y = -100;
    let scale = 1, vScale = 0, baseScale = 1, raf = 0, lastT = 0, pressed = false, visible = false;
    const goalScale = () => baseScale * (pressed ? 0.8 : 1);
    const draw = () => {
      ring.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${Math.max(0.2, scale).toFixed(3)})`;
    };
    const tick = now => {
      raf = 0;
      if (mqReduce.matches) { ring.classList.remove('on'); return; }
      const dt = Math.min(0.032, Math.max(0.001, (now - lastT) / 1000 || 0.016));
      lastT = now;
      const follow = 1 - Math.exp(-dt * 22);
      x += (tx - x) * follow;
      y += (ty - y) * follow;
      const goal = goalScale();
      const accel = (goal - scale) * 320 - vScale * 27;
      vScale += accel * dt;
      scale += vScale * dt;
      draw();
      const settled = Math.abs(tx - x) < 0.06 && Math.abs(ty - y) < 0.06 &&
        Math.abs(goal - scale) < 0.002 && Math.abs(vScale) < 0.02;
      if (!settled) raf = requestAnimationFrame(tick);
      else { x = tx; y = ty; scale = goal; vScale = 0; draw(); }
    };
    const kick = () => { if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(tick); } };
    const sync = (e, show) => {
      if (e.pointerType === 'touch' || mqReduce.matches) return;
      tx = e.clientX; ty = e.clientY;
      if (show && !visible) { visible = true; x = tx; y = ty; ring.classList.add('on'); }
      const el = e.target && e.target.closest ? e.target : null;
      const inText = !!(el && el.closest(TEXT_INPUT));
      const clickable = !inText && !!(el && el.closest(INTERACTIVE)) && !el.closest(':disabled');
      ring.classList.toggle('is-text', inText);
      ring.classList.toggle('is-interactive', clickable);
      baseScale = inText ? 0.65 : clickable ? 1.75 : 1;
      kick();
    };
    addEventListener('pointermove', e => sync(e, true), { passive: true });
    addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || mqReduce.matches) return;
      pressed = true; ring.classList.add('is-pressed'); sync(e, true);
    }, { passive: true });
    const release = e => {
      if (!pressed) return;
      pressed = false; ring.classList.remove('is-pressed');
      if (e && e.pointerType !== 'touch') sync(e, true); else kick();
    };
    addEventListener('pointerup', release, { passive: true });
    addEventListener('pointercancel', () => { pressed = false; ring.classList.remove('is-pressed'); kick(); }, { passive: true });
    const hideRing = () => { visible = false; ring.classList.remove('on'); };
    document.documentElement.addEventListener('pointerleave', hideRing);
    addEventListener('blur', hideRing);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { hideRing(); if (raf) { cancelAnimationFrame(raf); raf = 0; } } });
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', () => { if (mqReduce.matches) hideRing(); });
  }
}

/* ---------- pipeline dot widths (transform-only travel) ---------- */
function setTrackWidths() {
  document.querySelectorAll('.ptrack').forEach(t => t.style.setProperty('--tw', Math.max(0, t.clientWidth - 11) + 'px'));
}
setTrackWidths();
addEventListener('resize', setTrackWidths);

/* ---------- tabbed views: header nav switches pages, hash deep-links ---------- */
const VIEW_MAP = {play:'home', home:'home', learn:'learn', lab:'lab', systems:'systems', studio:'studio', code:'code', harnessSec:'code', harness:'code', why:'why', heavy:'why', docs:'docs', build:'docs', ml:'ml', cn:'cn', networks:'cn'};
const VIEW_ORDER = ['home', 'learn', 'lab', 'ml', 'cn', 'systems', 'studio', 'code', 'why', 'docs'];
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
  const lenis = window.RustLenis;
  if (anchorId) {
    requestAnimationFrame(() => {
      const t = document.getElementById(anchorId);
      if (!t) return;
      if (lenis && !reduced) lenis.scrollTo(t, { duration: 0.9 });
      else t.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    });
  } else if (lenis && !reduced) {
    lenis.scrollTo(0, { duration: 0.7, immediate: false });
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

/* ---------- keyboard: 1-8 switch views, 9 = ML Lab, 0 = Net Lab (when not typing) ---------- */
addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  const views = ['home', 'learn', 'lab', 'ml', 'cn', 'systems', 'studio', 'code', 'why', 'docs'];
  if (e.key === '9') { showView('ml', null, true); return; }
  if (e.key === '0') { showView('cn', null, true); return; }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 8) showView(views[n - 1], null, true);
});

/* ---------- boot ---------- */
snakeNew().then(() => {
  if (!reduced && !snakeUserDriven && !autopilot && wasm) $('snakeAuto').click();
});

/* ---------- Lenis smooth scroll (progressive enhancement, reduced-motion safe) ----------
   Loaded from assets/js/vendor/lenis.min.js. Wheel scrolling is smoothed;
   touch scrolling stays native. Nested scroll panes (terminal, code, guide
   list) keep native scrolling through allowNestedScroll. Driven by GSAP's
   ticker when GSAP is present so there is only one rAF loop for scroll +
   timeline animations, otherwise by a local rAF loop. */
(function initLenisSmoothScroll() {
  const LenisCtor = window.Lenis;
  if (typeof LenisCtor !== 'function') return;
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let instance = null;
  let tickerFn = null;
  let localRaf = 0;

  function teardown() {
    if (tickerFn && window.gsap && window.gsap.ticker) {
      try { window.gsap.ticker.remove(tickerFn); } catch (_) {}
    }
    tickerFn = null;
    if (localRaf) { cancelAnimationFrame(localRaf); localRaf = 0; }
    if (instance) { try { instance.destroy(); } catch (_) {} }
    instance = null;
    if (window.RustLenis) window.RustLenis = null;
  }

  function setup() {
    if (instance || mq.matches) return;
    try {
      instance = new LenisCtor({
        lerp: 0.1,
        wheelMultiplier: 1,
        smoothWheel: true,
        syncTouch: false,
        allowNestedScroll: true,
        autoRaf: false
      });
    } catch (_) { instance = null; return; }
    window.RustLenis = instance;
    const gsap = window.gsap;
    if (gsap && gsap.ticker) {
      tickerFn = time => { if (instance) instance.raf(time * 1000); };
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    } else {
      const loop = t => {
        if (!instance) return;
        instance.raf(t);
        localRaf = requestAnimationFrame(loop);
      };
      localRaf = requestAnimationFrame(loop);
    }
  }

  setup();
  const onChange = () => { if (mq.matches) teardown(); else setup(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
  window.addEventListener('pagehide', teardown, { once: true });
})();
