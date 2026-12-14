// test-maze.mjs — run from repo root: node wasm-snake/tests-node/test-maze.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder();
const readState = () => JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), e.state_len())));

// Maze
assert.ok('maze_new' in e && 'maze_step' in e, 'missing maze exports');
e.maze_new();
let st = readState();
assert.ok(st.map && st.map.split('/').length === 16, 'map rows');
assert.ok(Math.abs(st.px - 2.5) < 0.01 && Math.abs(st.py - 7.5) < 0.01, JSON.stringify(st));
const sum1 = e.maze_step(50, 1, 0) >>> 0; // forward
st = readState();
assert.ok(st.px > 2.5, `forward should move +x, px=${st.px}`);
const sum2 = e.maze_step(0, 0, 0) >>> 0;
const sum3 = e.maze_step(0, 0, 0) >>> 0;
assert.equal(sum2, sum3, 'static render checksum must be deterministic');
assert.notEqual(sum1, 0);
// framebuffer: ceiling pixel at top-center must be opaque bright sky
const frame = new Uint8Array(e.memory.buffer, e.img_buf_ptr(), 480 * 320 * 4);
const ci = (2 * 480 + 240) * 4;
assert.equal(frame[ci + 3], 255, 'alpha');
assert.ok(frame[ci] > 200 && frame[ci + 1] > 180, `ceiling pixel ${frame[ci]},${frame[ci + 1]},${frame[ci + 2]}`);
console.log('PASS maze: map/state, forward move, deterministic render, framebuffer ceiling');

// Mandelbrot
assert.ok('mandel_render' in e && 'mandel_zoom_at' in e, 'missing mandel exports');
e.mandel_new();
assert.ok(Math.abs(e.mandel_span() - 3.2) < 1e-9);
const msum = e.mandel_render(64, 48, 120) >>> 0;
assert.notEqual(msum, 0);
e.mandel_zoom_at(32, 24, 64, 48, 0.5);
assert.ok(Math.abs(e.mandel_span() - 1.6) < 1e-9, 'span after zoom ' + e.mandel_span());
const msum2 = e.mandel_render(64, 48, 120) >>> 0;
assert.notEqual(msum2, msum);
assert.equal(e.img_buf_ptr() % 4, 0);
console.log('PASS mandel: render checksum changes after zoom, span math');
console.log('ALL MAZE/MANDEL TESTS PASS');
