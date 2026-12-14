// test-nbody.mjs — run from repo root: node wasm-snake/tests-node/test-nbody.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder();
const readState = () => JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), e.state_len())));

assert.ok('nbody_new' in e && 'nbody_step' in e && 'nbody_spawn' in e, 'missing nbody exports');
e.nbody_new(42, 0, 120);
let st = readState();
assert.equal(st.count, 121);
assert.equal(st.bodies.length, 121);
assert.deepEqual(st.bodies[0].map(v => Math.round(v)), [50, 35, 800]); // sun at center (69.23/2=34.6)
const before = st.bodies.slice(0, 5).map(p => [...p]);
for (let i = 0; i < 10; i++) e.nbody_step(50);
st = readState();
let moved = 0;
for (let i = 0; i < 5; i++) {
  if (Math.abs(st.bodies[i][0] - before[i][0]) + Math.abs(st.bodies[i][1] - before[i][1]) > 0.05) moved++;
}
assert.ok(moved >= 3, `only ${moved}/5 sampled bodies moved`);
for (const b of st.bodies) assert.ok(b.every(Number.isFinite), 'non-finite body');
e.nbody_spawn(50, 30, 2, 0);
st = readState();
assert.equal(st.count, 122);
console.log('PASS nbody: sun+120 planets, orbits move, spawn adds body');
console.log('ALL NBODY TESTS PASS');
