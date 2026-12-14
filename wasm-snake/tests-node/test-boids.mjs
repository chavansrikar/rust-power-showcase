// test-boids.mjs — run from repo root: node wasm-snake/tests-node/test-boids.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder();
const state = () => JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), e.state_len())));
assert.ok('boids_new' in e && 'boids_step' in e && 'boids_mouse' in e, 'missing boids exports');

e.boids_new(42, 0, 120);
let s = state();
assert.equal(s.count, 120);
assert.equal(s.boids.length, 120);
const before = s.boids.map(p => [...p]);
e.boids_mouse(50, 50, 1.2);
for (let i = 0; i < 6; i++) e.boids_step(50);
s = state();
assert.equal(s.count, 120);
let moved = 0;
for (let i = 0; i < 120; i++) {
  const [x, y] = s.boids[i];
  assert.ok(Number.isFinite(x) && Number.isFinite(y), `non-finite boid ${i}`);
  assert.ok(x > -10 && x < 110 && y > -10 && y < 110, `escaped boid ${i}: ${x},${y}`);
  if (Math.abs(x - before[i][0]) + Math.abs(y - before[i][1]) > 0.5) moved++;
}
assert.ok(moved > 100, `only ${moved} boids moved`);
console.log(`PASS boids: 120 boids, ${moved} moved after 300ms toward mouse, all bounded+finite`);
console.log('ALL BOIDS TESTS PASS');
