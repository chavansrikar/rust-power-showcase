// test-smooth.mjs — run from repo root: node wasm-snake/tests-node/test-smooth.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder();
const state = () => JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), e.state_len())));

// smooth start
e.snake_new(12345, 0);
let s = state();
assert.ok(Math.abs(s.snake[0][0] - 9.5) < 0.01 && Math.abs(s.snake[0][1] - 10) < 0.01, JSON.stringify(s.snake[0]));
assert.ok(s.snake.length >= 4, `body points ${s.snake.length}`);
assert.ok(s.snake.every(p => p.every(Number.isFinite)));
assert.equal(s.alive, true);
console.log('PASS smooth start head/body floats:', s.snake[0], 'points:', s.snake.length);

// steer down, step 150ms: head curves downward
const y0 = s.snake[0][1];
e.snake_move(2);
e.snake_step(50); e.snake_step(50); e.snake_step(50); // 150ms total, capped 50ms/call like the rAF loop
s = state();
assert.ok(s.snake[0][1] > y0 + 0.3, `expected downward curve, y=${s.snake[0][1]} from ${y0}`);
console.log('PASS steering curve:', s.snake[0]);

// reversal (up while heading down) rejected: y keeps increasing
const y1 = s.snake[0][1];
e.snake_move(1);
e.snake_step(120);
s = state();
assert.ok(s.snake[0][1] > y1, `reversal leaked: y ${y1} -> ${s.snake[0][1]}`);
console.log('PASS reversal guard while turning down');

// continuous angle steering export
assert.ok('snake_set_angle' in e, 'missing snake_set_angle export');
e.snake_new(555, 0);
const ay0 = state().snake[0][1];
e.snake_set_angle(Math.PI / 2);
e.snake_step(50); e.snake_step(50); e.snake_step(50);
assert.ok(state().snake[0][1] > ay0 + 0.3, `angle steering failed y=${state().snake[0][1]} from ${ay0}`);
console.log('PASS snake_set_angle continuous steering');

// wall death heading right (fresh game)
e.snake_new(777, 0);
for (let i = 0; i < 80 && state().alive; i++) e.snake_step(50);
s = state();
assert.equal(s.alive, false, `should die at wall, head=${s.snake[0]}`);
console.log('PASS wall death at head', s.snake[0]);

// FNV vector via Rust WASM
const enc = new TextEncoder().encode('Ferris loves Rust');
const ptr = e.img_buf_ptr();
new Uint8Array(e.memory.buffer, ptr, enc.length).set(enc);
const h = e.fnv1a32_buf(ptr, enc.length) >>> 0;
assert.equal(h, 0x5DDBA715, 'fnv mismatch: ' + h.toString(16));
console.log('PASS fnv1a32_buf Rust WASM = 0x5DDBA715');

console.log('ALL SMOOTH-SNAKE TESTS PASS');
