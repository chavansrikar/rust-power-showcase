// test-wasm-image.mjs — run from repo root: node wasm-snake/tests-node/test-wasm-image.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
assert.ok('img_buf_ptr' in e && 'image_filter' in e, 'missing image exports');

function runRust(data, w, h, mode, radius) {
  const view = new Uint8Array(e.memory.buffer, e.img_buf_ptr(), data.length);
  view.set(data);
  const sum = e.image_filter(e.img_buf_ptr(), data.length, w, h, mode, radius) >>> 0;
  return { out: Uint8Array.from(new Uint8Array(e.memory.buffer, e.img_buf_ptr(), data.length)), sum };
}
function checksum(arr) { let s = 0; for (const b of arr) s = (s + b) >>> 0; return s; }

// grayscale
let r = runRust(Uint8ClampedArray.from([255,0,0,255, 0,255,0,128]), 2, 1, 1, 0);
assert.deepEqual([...r.out], [54,54,54,255, 182,182,182,128]);
assert.equal(r.sum, checksum(r.out));
// invert
r = runRust(Uint8ClampedArray.from([10,20,30,40]), 1, 1, 2, 0);
assert.deepEqual([...r.out], [245,235,225,40]);
// blur 3x3 impulse radius1
const img = new Uint8ClampedArray(3*3*4);
for (let i = 0; i < 9; i++) img[i*4+3] = 255;
img[(1*3+1)*4] = 90; img[(1*3+1)*4+1] = 90; img[(1*3+1)*4+2] = 90;
r = runRust(img, 3, 3, 3, 1);
for (let i = 0; i < 9; i++) {
  assert.deepEqual([...r.out.slice(i*4, i*4+3)], [10,10,10], `pixel ${i}`);
  assert.equal(r.out[i*4+3], 255);
}
assert.equal(r.sum, checksum(r.out));
console.log('PASS image grayscale/invert/blur checksums match JS recomputation');
console.log('exports now:', Object.keys(e).sort().join(', '));
