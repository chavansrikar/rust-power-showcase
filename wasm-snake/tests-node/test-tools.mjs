// test-tools.mjs — run from repo root: node wasm-snake/tests-node/test-tools.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
const e = instance.exports;
const dec = new TextDecoder(), enc = new TextEncoder();
const readState = () => JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.state_ptr(), e.state_len())));
function writeText(str) {
  const b = enc.encode(str);
  new Uint8Array(e.memory.buffer, e.text_buf_ptr(), b.length).set(b);
  return b.length;
}

// JSON pretty + minify + error
let len = writeText('{"name":"Ferris","fast":true,"tags":["wasm","safe"]}');
e.json_tool(e.text_buf_ptr(), len, 0);
let r = readState();
assert.equal(r.ok, true);
assert.ok(r.output.includes('\n  "name": "Ferris"'), r.output);
e.json_tool(e.text_buf_ptr(), len, 1);
r = readState();
assert.equal(r.output, '{"name":"Ferris","fast":true,"tags":["wasm","safe"]}');
len = writeText('{"a":}');
e.json_tool(e.text_buf_ptr(), len, 0);
r = readState();
assert.equal(r.ok, false);
assert.ok(r.pos >= 4, JSON.stringify(r));
console.log('PASS json pretty/minify/error pos', r.pos);

// Base64 encode/decode roundtrip + error
len = writeText('Ferris loves Rust');
let outLen = e.b64_encode(len) >>> 0;
let encoded = dec.decode(new Uint8Array(e.memory.buffer, e.rle_buf_ptr(), outLen));
assert.equal(encoded, 'RmVycmlzIGxvdmVzIFJ1c3Q=');
len = writeText('RmVycmlzIGxvdmVzIFJ1c3Q=');
let decLen = e.b64_decode(len);
assert.ok(decLen >= 0);
assert.equal(dec.decode(new Uint8Array(e.memory.buffer, e.img_buf_ptr(), decLen)), 'Ferris loves Rust');
len = writeText('a!b@');
assert.equal(e.b64_decode(len), -1);
assert.equal(e.b64_error_pos(), 1);
console.log('PASS base64 encode/decode/error_pos');

// CSV -> JSON with quoted commas/quotes
len = writeText('name,note\nAda,"said ""hi"", ok"\nBob,plain\n');
e.csv_tool(e.text_buf_ptr(), len);
r = readState();
assert.equal(r.ok, true, JSON.stringify(r));
assert.ok(r.output.includes('"name": "Ada"'), r.output);
assert.ok(r.output.includes('said ' + String.fromCharCode(92) + '"hi' + String.fromCharCode(92) + '", ok'), r.output);
console.log('PASS csv roundtrip:', JSON.stringify(r.output).slice(0, 120));
console.log('ALL TOOL TESTS PASS');
