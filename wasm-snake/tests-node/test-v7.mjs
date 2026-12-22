// test-v7.mjs — run from repo root: node wasm-snake/tests-node/test-v7.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// ---------- mini interpreter extracted from the page ----------
// The mini interpreter moved from inline index.html into app.js during the 2.0 redesign.
const mainScript = readFileSync('docs/assets/js/app.js', 'utf8');
const start = mainScript.indexOf('function evalExpr');
const end = mainScript.indexOf('async function runEditorCmd');
assert.ok(start >= 0 && end > start, 'interpreter block not found');
const factory = new Function(mainScript.slice(start, end) + '\nreturn { runEditorCode, evalExpr };');
const { runEditorCode, evalExpr } = factory();

let out = runEditorCode('let name = "Grace";\nprintln!("Hello, {}!", name);');
assert.deepEqual(out, ['Hello, Grace!']);
out = runEditorCode('let x = 40 + 2;\nprintln!("answer={} ({}*{})", x, 6, 7);');
assert.equal(out[0], 'answer=42 (6*7)');
out = runEditorCode('println!("hi");');
assert.deepEqual(out, ['hi']);
assert.deepEqual(runEditorCode('fn main() { let a: Vec<String> = vec![]; }'), []);
try {
  runEditorCode('println!("{}", missing);');
  assert.fail('should throw');
} catch (e) {
  assert.equal(e.code, 'E0425');
  assert.equal(e.line, 1);
}
assert.equal(evalExpr('(2 + 3) * 4', {}), 20);
assert.equal(evalExpr('17 % 5', {}), 2);
assert.deepEqual(runEditorCode('let args: Vec<String> = std::env::args().skip(1).collect();\nfn main() {}'), [], 'real main.rs lines must skip silently, not error');
console.log('PASS mini-interpreter: let/println/arith/errors + real-file lines skip safely');

// ---------- Rust RLE roundtrip via WebAssembly ----------
const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
assert.ok('rle_encode' in e && 'rle_decode' in e && 'rle_buf_ptr' in e, 'missing RLE exports');

// pattern: flat runs + gradient-ish + noise-ish
const orig = new Uint8ClampedArray(640 * 360 * 4);
let s = 99;
const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
for (let i = 0; i < orig.length; i++) {
  orig[i] = i < 200000 ? 128 : rnd() % 256;
}
const ptr = e.img_buf_ptr();
new Uint8Array(e.memory.buffer, ptr, orig.length).set(orig);
const encLen = e.rle_encode(ptr, orig.length) >>> 0;
const enc = Uint8ClampedArray.from(new Uint8Array(e.memory.buffer, e.rle_buf_ptr(), encLen));
const decLen = e.rle_decode(encLen) >>> 0;
const dec = Uint8ClampedArray.from(new Uint8Array(e.memory.buffer, ptr, decLen));
assert.equal(decLen, orig.length);
assert.deepEqual([...dec.slice(0, 1000)], [...orig.slice(0, 1000)]);
let diffs = 0;
for (let i = 0; i < orig.length; i++) if (dec[i] !== orig[i]) diffs++;
assert.equal(diffs, 0);
console.log(`PASS RLE roundtrip: ${orig.length} -> ${encLen} bytes (${(encLen / orig.length * 100).toFixed(1)}%), 0 diffs`);
console.log('ALL V7 TESTS PASS');
