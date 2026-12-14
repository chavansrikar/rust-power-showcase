// test-wasm.mjs — run from repo root: node wasm-snake/tests-node/test-wasm.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
console.log('exports:', Object.keys(e).sort().join(', '));
for (const f of ['memory', 'snake_new', 'snake_move', 'snake_state', 'state_ptr', 'state_len', 'bench_ptr', 'sort_u32', 'text_buf_ptr', 'pat_buf_ptr', 'analyze_text']) {
  assert.ok(f in e, `missing export ${f}`);
}
const dec = new TextDecoder();
function readState() {
  const len = e.state_len();
  return JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), len)));
}

// --- Snake (smooth continuous simulation) ---
e.snake_new(12345, 0);
let s = readState();
assert.ok(Math.abs(s.snake[0][0] - 9.5) < 0.01 && Math.abs(s.snake[0][1] - 10) < 0.01, JSON.stringify(s.snake[0]));
assert.equal(s.alive, true);
assert.ok(s.snake.length >= 4, `body points ${s.snake.length}`);
e.snake_move(2); // target down
e.snake_step(50); e.snake_step(50); e.snake_step(50);
s = readState();
assert.ok(s.snake[0][1] > 10.3, `expected downward curve, got ${s.snake[0]}`);
const yBefore = s.snake[0][1];
e.snake_move(1); // up = reversal while heading down -> rejected
e.snake_step(50); e.snake_step(50);
s = readState();
assert.ok(s.snake[0][1] > yBefore, 'reversal leaked');
e.snake_state();
assert.ok(readState().snake[0][1] > yBefore);
console.log('PASS snake smooth steering/reversal/state');

// --- Sort bench: Rust vs JS on identical data, checksum must match ---
const N = 10000;
const ptr = e.bench_ptr();
const view = new Uint32Array(e.memory.buffer, ptr, N);
let x = 42;
for (let i = 0; i < N; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; view[i] = x % 100000; }
const jsArr = Uint32Array.from(view);
let t0 = performance.now();
const rustSum = e.sort_u32(ptr, N) >>> 0;
let t1 = performance.now();
const rustMs = t1 - t0;
t0 = performance.now();
jsArr.sort();
t1 = performance.now();
const jsMs = t1 - t0;
let jsSum = 0;
for (let i = 0; i < N; i++) jsSum = (jsSum + Math.imul(jsArr[i], i + 1)) >>> 0;
assert.equal(rustSum, jsSum, 'checksums differ');
assert.equal(view[0], jsArr[0]);
assert.equal(view[N - 1], jsArr[N - 1]);
console.log(`PASS sort checksum match (rust ${rustMs.toFixed(2)}ms vs js ${jsMs.toFixed(2)}ms, n=${N})`);

// --- Text lab ---
const enc = new TextEncoder();
const text = 'Rust is fast\nrust is safe\nFerris loves Rust\nno match here\nRUST everywhere';
const tb = enc.encode(text);
new Uint8Array(e.memory.buffer, e.text_buf_ptr(), tb.length).set(tb);
const pb = enc.encode('rust');
new Uint8Array(e.memory.buffer, e.pat_buf_ptr(), pb.length).set(pb);
e.analyze_text(tb.length, pb.length, 1);
let a = readState();
assert.equal(a.lines, 5);
assert.equal(a.matches, 4);
assert.deepEqual(a.match_lines, [1, 2, 3, 5]);
assert.equal(a.top_words[0][0], 'rust');
console.log('PASS text analyze (case-insensitive):', JSON.stringify(a));
e.analyze_text(tb.length, pb.length, 0);
a = readState();
assert.equal(a.matches, 1, 'case-sensitive rust matches only line 2');
console.log('case-sensitive matches:', a.matches, a.match_lines);
console.log('ALL WASM TESTS PASS');
