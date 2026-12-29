// CN module 1–2 engines: number bases, ASCII bits, transmission delay,
// duplex timeline and topology reachability. Run from repo root:
//   node wasm-snake/tests-node/test-cn-basics.mjs
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, callText, putFloats, readJson } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_(base_convert|ascii_bits|tx_calc|duplex_sim|topo_path)$/.test(n)));

// Base conversion.
let r = callText('cn_base_convert', '255', 10);
assert.equal(r.ok, true); assert.equal(r.value, '255'); assert.equal(r.hex, '0xFF'); assert.equal(r.hexRaw, 'FF');
assert.equal(r.bin, '0b11111111'); assert.equal(r.oct, '0o377'); assert.equal(r.oneBits, 8);
r = callText('cn_base_convert', '0x2a', 16); assert.equal(r.dec, '42');
r = callText('cn_base_convert', '1010_1010', 2); assert.equal(r.hexRaw, 'AA');
assert.equal(callText('cn_base_convert', '102', 2).ok, false);
assert.equal(callText('cn_base_convert', '', 10).ok, false);
assert.equal(callText('cn_base_convert', '10', 1).ok, false);

// ASCII / UTF-8 bits + even parity bit.
r = callText('cn_ascii_bits', 'Hi');
assert.equal(r.ok, true); assert.deepEqual(r.bytes, [72, 105]);
assert.equal(r.bitString, '0100100001101001'); assert.equal(r.chars[0].parityBit, 0);
assert.equal(callText('cn_ascii_bits', 'C').chars[0].parityBit, 1);

// Transmission delay: 1000 B, 1 Mbps, 100 km, 200,000 km/s, 40 overhead bits, 1 hop.
e.cn_tx_calc(1000, 1e6, 100, 200000, 40, 1);
r = readJson();
assert.equal(r.ok, true); assert.equal(r.totalBits, 8040); assert.equal(r.serialTxMs, 8.04);
assert.equal(r.parallelTxMs, 1.005); assert.equal(r.propMs, 0.5); assert.equal(r.serialTotalMs, 8.54);
assert.equal(r.rttMs, 9.04); assert.equal(r.speedup, 8);
e.cn_tx_calc(0, 1e6, 10, 200000, 0, 1); assert.equal(readJson().ok, false);
e.cn_tx_calc(100, 0, 10, 200000, 0, 1); assert.equal(readJson().ok, false);

// Duplex timelines: 3 frames, 10 bits, ack 2 bits, prop 2 ticks.
e.cn_duplex_sim(0, 3, 10, 0, 2); r = readJson();
assert.equal(r.ok, true); assert.equal(r.modeName, 'Simplex'); assert.equal(r.totalTicks, 32); assert.equal(r.events.length, 3);
e.cn_duplex_sim(1, 3, 10, 2, 2); r = readJson();
assert.equal(r.modeName, 'Half-duplex'); assert.equal(r.totalTicks, 48);
e.cn_duplex_sim(2, 3, 10, 2, 2); r = readJson();
assert.equal(r.modeName, 'Full-duplex'); assert.equal(r.totalTicks, 36);
e.cn_duplex_sim(3, 1, 1, 0, 0); assert.equal(readJson().ok, false);
e.cn_duplex_sim(0, 0, 1, 0, 0); assert.equal(readJson().ok, false);

// Topology BFS: square 0-1-2-3-0 plus diagonal 0-2; 0→3 takes 0→2→3 (2 hops).
putFloats([0,1,1, 1,2,1, 0,2,1, 2,3,1]);
e.cn_topo_path(4, 4, 0, 3); r = readJson();
assert.equal(r.ok, true); assert.equal(r.reachable, true); assert.deepEqual(r.path, [0, 2, 3]);
assert.equal(r.hops, 2); assert.equal(r.connected, true); assert.equal(r.components, 1);
// Link 2-3 down → unreachable, 2 components.
putFloats([0,1,1, 1,2,1, 0,2,1, 2,3,0]);
e.cn_topo_path(4, 4, 0, 3); r = readJson();
assert.equal(r.reachable, false); assert.equal(r.components, 2); assert.deepEqual(r.path, []);
e.cn_topo_path(4, 4, 0, 9); assert.equal(readJson().ok, false);
e.cn_topo_path(3, 0, 0, 2); r = readJson(); assert.equal(r.ok, true); assert.equal(r.reachable, false); assert.equal(r.components, 3);
e.cn_topo_path(3, 0, 0, 5); assert.equal(readJson().ok, false);

console.log('CN basics ABI tests passed ✓');
