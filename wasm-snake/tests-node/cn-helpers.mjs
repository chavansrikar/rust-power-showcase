// Shared helpers for the Computer Networks Lab WASM ABI tests.
// Run the test files from the repo root, e.g. `node wasm-snake/tests-node/test-cn-basics.mjs`.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bytes = readFileSync('docs/rust-snake.wasm');
const { instance } = await WebAssembly.instantiate(bytes, {});
export const e = instance.exports;
const dec = new TextDecoder();

export const CN_EXPORTS = [
  'cn_in_ptr', 'cn_text_ptr', 'cn_bytes_ptr', 'cn_out_ptr', 'cn_out_len',
  'cn_base_convert', 'cn_ascii_bits', 'cn_tx_calc', 'cn_duplex_sim', 'cn_topo_path',
  'cn_encap', 'cn_bitstuff', 'cn_bitdestuff', 'cn_charcount', 'cn_byte_stuff', 'cn_byte_destuff',
  'cn_hdlc_frame', 'cn_hdlc_parse', 'cn_ppp_frame', 'cn_mac_parse',
  'cn_parity_encode', 'cn_parity_check', 'cn_checksum', 'cn_crc', 'cn_hamming_encode',
  'cn_hamming_decode', 'cn_error_compare',
  'cn_arq_sim',
  'cn_ipv4', 'cn_subnet', 'cn_subnet_split', 'cn_route', 'cn_lpm', 'cn_nat_reset',
  'cn_nat_out', 'cn_nat_in',
  'cn_tcp_handshake', 'cn_tcp_close', 'cn_tcp_congestion', 'cn_dns_resolve', 'cn_http',
  'cn_socket_sim',
];

export function assertExports(names) {
  for (const f of names) assert.ok(f in e, `missing export ${f}`);
}

const enc = new TextEncoder();
export function putText(s) {
  const b = enc.encode(s);
  assert.ok(b.length <= 128 * 1024, 'text fits CN_TEXT');
  new Uint8Array(e.memory.buffer, e.cn_text_ptr(), b.length).set(b);
  return b.length;
}
export function putTextZ(s) {
  const n = putText(s);
  new Uint8Array(e.memory.buffer, e.cn_text_ptr() + n, 1)[0] = 0;
  return n;
}
export function putBytes(arr) {
  assert.ok(arr.length <= 4096, 'bytes fit CN_BYTES');
  new Uint8Array(e.memory.buffer, e.cn_bytes_ptr(), arr.length).set(arr);
  return arr.length;
}
export function putFloats(vals) {
  new Float32Array(e.memory.buffer, e.cn_in_ptr(), vals.length).set(vals);
  return vals.length;
}
export function readJson() {
  const n = e.cn_out_len() >>> 0;
  assert.ok(n > 0 && n < 512 * 1024, 'JSON length sane: ' + n);
  return JSON.parse(dec.decode(new Uint8Array(e.memory.buffer, e.cn_out_ptr(), n)));
}
// Text-first exports: text_len is always the first parameter.
export function callText(fn, text, ...rest) {
  const n = putText(text);
  e[fn](n, ...rest);
  return readJson();
}
// Bytes-first exports (cn_byte_stuff, cn_byte_destuff, cn_hdlc_parse).
export function callBytes(fn, arr, ...rest) {
  const n = putBytes(arr);
  e[fn](n, ...rest);
  return readJson();
}
export function hexToBytes(hex) {
  const clean = hex.replace(/\s+/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}
