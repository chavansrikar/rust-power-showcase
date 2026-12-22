// test-stuffing.mjs — run from repo root: node wasm-snake/tests-node/test-stuffing.mjs
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;

for (const f of ['stuff_in_ptr', 'stuff_out_ptr', 'stuff_dec_ptr', 'stuff_encode', 'stuff_decode', 'stuff_bench', 'fnv1a32_buf']) {
  assert.ok(f in e, `missing export ${f}`);
}

const tex = new TextEncoder();
const BAD = 0xFFFFFFFF;
const toBytes = x => typeof x === 'string' ? tex.encode(x) : Uint8Array.from(x);
const arr = u8 => Array.from(u8);

function encode(mode, input) {
  const src = toBytes(input);
  new Uint8Array(e.memory.buffer, e.stuff_in_ptr(), src.length).set(src);
  const n = e.stuff_encode(mode, src.length) >>> 0;
  if (n === BAD) return null;
  return new Uint8Array(e.memory.buffer, e.stuff_out_ptr(), n).slice();
}

function decode(mode, input) {
  const src = toBytes(input);
  new Uint8Array(e.memory.buffer, e.stuff_out_ptr(), src.length).set(src);
  const n = e.stuff_decode(mode, src.length) >>> 0;
  if (n === BAD) return null;
  return new Uint8Array(e.memory.buffer, e.stuff_dec_ptr(), n).slice();
}

function expectEnc(mode, input, expected, label) {
  const got = encode(mode, input);
  assert.ok(got, `encode rejected: ${label}`);
  assert.deepEqual(arr(got), arr(toBytes(expected)), `encode mismatch: ${label}`);
  return got;
}

function expectDec(mode, input, expected, label) {
  const got = decode(mode, input);
  assert.ok(got, `decode rejected: ${label}`);
  assert.deepEqual(arr(got), arr(toBytes(expected)), `decode mismatch: ${label}`);
}

function roundtrip(mode, input, label) {
  const enc = encode(mode, input);
  assert.ok(enc, `encode rejected round-trip: ${label}`);
  const dec = decode(mode, enc);
  assert.ok(dec, `decode rejected round-trip: ${label}`);
  assert.deepEqual(arr(dec), arr(toBytes(input)), `round-trip mismatch: ${label}`);
  return enc;
}

const DLE = 0x10, STX = 0x02, ETX = 0x03;
const FLAG = 0x7E, ESC = 0x7D;
const END = 0xC0, SLIP_ESC = 0xDB, ESC_END = 0xDC, ESC_ESC = 0xDD;

// --- Bit stuffing (HDLC): insert 0 after five 1s ---
expectEnc(1, '11111', '111110', 'bit five 1s');
expectEnc(1, '111111', '1111101', 'bit six 1s');
expectEnc(1, '111110111111', '11111001111101', 'bit flag-like data');
expectDec(1, '111110111110', '1111111111', 'bit destuff');
for (const s of ['0', '1', '11111', '1111111111', '011111101111111111011111', '0000000000']) {
  roundtrip(1, s, `bit ${s}`);
}
assert.equal(encode(1, '1012'), null, 'bit encode must reject non-bits');
assert.equal(decode(1, '111111'), null, 'bit decode must reject run after stuffed bit');

// --- CAN bit stuffing: opposite bit after five identical wire bits ---
expectEnc(2, '00000', '000001', 'can five 0s');
expectEnc(2, '111111', '1111101', 'can six 1s');
expectDec(2, '1111101', '111111', 'can destuff');
for (const s of ['0', '00000', '0000011111', '1111100000', '1010101010101010', '11111111111111111111']) {
  const enc = roundtrip(2, s, `can ${s}`);
  const wire = new TextDecoder().decode(enc);
  let run = 0, last = '', best = 0;
  for (const ch of wire) {
    run = ch === last ? run + 1 : 1;
    last = ch;
    best = Math.max(best, run);
  }
  assert.ok(best <= 5, `CAN wire run exceeded 5 for ${s}: ${wire}`);
}
assert.equal(decode(2, '111111'), null, 'CAN decode must reject invalid stuff bit');
assert.equal(encode(2, '0102'), null, 'CAN encode must reject non-bits');

// --- Character stuffing (DLE STX ... DLE ETX) ---
expectEnc(3, 'A\x10B', [DLE, STX, 65, DLE, DLE, 66, DLE, ETX], 'char DLE doubled');
expectDec(3, [DLE, STX, 65, DLE, DLE, 66, DLE, ETX], 'A\x10B', 'char destuff');
expectEnc(3, '\x02start\x03\x10!', [DLE, STX, 0x02, ...tex.encode('start'), 0x03, DLE, DLE, 0x21, DLE, ETX], 'char STX/ETX as data');
for (const s of ['', 'plain text', '\x10', '\x10\x10\x10end', '\x02\x03']) {
  roundtrip(3, s, `char ${JSON.stringify(s)}`);
}
assert.equal(decode(3, [DLE, STX, 65]), null, 'char decode rejects missing DLE ETX');
assert.equal(decode(3, [DLE, STX, DLE, 0x58, DLE, ETX]), null, 'char decode rejects bad DLE escape');

// --- Byte stuffing (PPP: FLAG 0x7E, ESC 0x7D, escape 0x7E/0x7D/<0x20) ---
expectEnc(4, 'A~B', [FLAG, 65, ESC, 0x5E, 66, FLAG], 'byte flag escape');
expectEnc(4, '\n', [FLAG, ESC, 0x2A, FLAG], 'byte newline escape');
expectDec(4, [FLAG, ESC, 0x5E, FLAG], '~', 'byte destuff flag');
expectDec(4, [FLAG, ESC, 0x2A, FLAG], '\n', 'byte destuff newline');
for (const s of ['', 'Ferris ~ loves\nRust\x7d', [0, 1, 0x1F, 0x20, FLAG, ESC, 0xFF]]) {
  roundtrip(4, s, `byte ${JSON.stringify(s)}`);
}
assert.equal(decode(4, [FLAG, 0x0A, FLAG]), null, 'byte decode rejects unescaped control byte');

// --- SLIP: END 0xC0, ESC 0xDB, ESC_END 0xDC, ESC_ESC 0xDD ---
expectEnc(5, [END, SLIP_ESC, 65], [END, SLIP_ESC, ESC_END, SLIP_ESC, ESC_ESC, 65, END], 'slip both specials');
expectDec(5, [END, SLIP_ESC, ESC_END, SLIP_ESC, ESC_ESC, 65, END], [END, SLIP_ESC, 65], 'slip destuff');
for (const s of ['', 'plain', [END, SLIP_ESC, END]]) {
  roundtrip(5, s, `slip ${JSON.stringify(s)}`);
}
assert.equal(decode(5, [END, SLIP_ESC, 0x00, END]), null, 'slip decode rejects invalid escape');

// --- COBS ---
expectEnc(6, '', [1], 'cobs empty');
expectEnc(6, '\x00', [1, 1], 'cobs single zero');
expectEnc(6, [0x11, 0x22, 0x00, 0x33], [3, 0x11, 0x22, 2, 0x33], 'cobs classic vector');
expectEnc(6, [0x11, 0x00], [2, 0x11, 1], 'cobs trailing zero');
expectDec(6, [3, 0x11, 0x22, 2, 0x33], [0x11, 0x22, 0x00, 0x33], 'cobs decode classic');
expectDec(6, [1, 1], [0x00], 'cobs decode single zero');
// Standard COBS: 254 non-zero bytes fill a 0xFF block and append an empty 0x01 block.
const n254 = new Uint8Array(254).fill(0xAA);
const e254 = roundtrip(6, n254, 'cobs 254 nonzero');
assert.equal(e254.length, 256, 'cobs 254 nonzero length');
assert.equal(e254[0], 0xFF, 'cobs 254 first code');
assert.equal(e254[255], 1, 'cobs 254 trailing empty block');
const n255 = new Uint8Array(255).fill(0xAA);
const e255 = roundtrip(6, n255, 'cobs 255 nonzero');
assert.equal(e255.length, 257, 'cobs 255 nonzero length');
assert.deepEqual(arr(e255.slice(255)), [2, 0xAA], 'cobs 255 second block');
const n254z = new Uint8Array(255).fill(0xAA);
n254z[254] = 0;
const ez = roundtrip(6, n254z, 'cobs 254 nonzero + zero');
assert.equal(ez.length, 257, 'cobs 254+zero length');
assert.deepEqual(arr(ez.slice(255)), [1, 1], 'cobs 254+zero tail');
const mixed = new Uint8Array(80);
for (let i = 0; i < mixed.length; i++) mixed[i] = i % 7 === 0 ? 0 : (i % 251);
roundtrip(6, mixed, 'cobs mixed');
assert.equal(decode(6, [0, 1]), null, 'cobs decode rejects 0x00 code');
assert.equal(decode(6, [5, 1]), null, 'cobs decode rejects truncated block');

// --- Error paths & bounds ---
assert.equal(encode(9, 'x'), null, 'unknown encode mode');
assert.equal(decode(9, 'x'), null, 'unknown decode mode');
assert.equal(e.stuff_encode(1, 128 * 1024 + 1) >>> 0, BAD, 'encode length cap');
assert.equal(e.stuff_bench(1, 128 * 1024 + 1, 1) >>> 0, 0, 'bench length cap');

// --- Benchmark checksum equals FNV-1a over encoded output repeated rounds ---
function fnv1a(u8s) {
  let h = 2166136261;
  for (const b of u8s) h = Math.imul(h ^ b, 16777619) >>> 0;
  return h >>> 0;
}
const samples = {
  1: '11111011111100011111',
  2: '00000111110000011111',
  3: 'A\x10B\x02C\x03\x10',
  4: 'Ferris ~ loves\nRust\x7d',
  5: [END, SLIP_ESC, ...tex.encode('SLIP')],
  6: [0x11, 0x22, 0x00, 0x33],
};
for (const [modeStr, sample] of Object.entries(samples)) {
  const mode = Number(modeStr);
  const src = toBytes(sample);
  new Uint8Array(e.memory.buffer, e.stuff_in_ptr(), src.length).set(src);
  const encLen = e.stuff_encode(mode, src.length) >>> 0;
  assert.notEqual(encLen, BAD, `bench encode rejected mode ${mode}`);
  const enc = new Uint8Array(e.memory.buffer, e.stuff_out_ptr(), encLen).slice();
  const rounds = 3;
  const expected = fnv1a([...enc, ...enc, ...enc]);
  const got = e.stuff_bench(mode, src.length, rounds) >>> 0;
  assert.equal(got, expected, `bench checksum mismatch mode ${mode}`);
}
const badBits = tex.encode('1012');
new Uint8Array(e.memory.buffer, e.stuff_in_ptr(), badBits.length).set(badBits);
assert.equal(e.stuff_bench(1, badBits.length, 2) >>> 0, 0, 'bench rejects invalid bit input');

// --- Python reference is embedded inside the Stuffing Lab and passes its tests ---
const pyFile = readFileSync('docs/stuffing.py', 'utf8');
const appJs = readFileSync('docs/assets/js/app.js', 'utf8');
const m = appJs.match(/const STUFF_PY = String\.raw`([\s\S]*?)`;/);
assert.ok(m, 'STUFF_PY constant not found in docs/assets/js/app.js');
assert.equal(m[1], pyFile, 'embedded STUFF_PY differs from docs/stuffing.py');
for (const fn of ['bit_stuff', 'can_destuff', 'char_stuff', 'byte_destuff', 'slip_stuff', 'cobs_encode', 'cobs_decode']) {
  assert.ok(pyFile.includes(`def ${fn}(`), `docs/stuffing.py missing ${fn}`);
}

const pyTest = spawnSync('python3', ['docs/stuffing.py', '--test'], { encoding: 'utf8' });
if (pyTest.error && pyTest.error.code === 'ENOENT') {
  console.log('python3 not found — skipping Python reference test (embedded source equality still checked)');
} else {
  assert.equal(pyTest.status, 0, `docs/stuffing.py --test failed:\n${pyTest.stdout}\n${pyTest.stderr}`);
  assert.match(pyTest.stdout, /ALL TESTS PASS/);
}

console.log('Stuffing WASM ABI + embedded Python reference: ALL PASS');
