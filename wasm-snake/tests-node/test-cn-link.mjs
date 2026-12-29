// CN module 3–4 engines: encapsulation, framing, bit/byte stuffing,
// HDLC, PPP and MAC parsing. Run from repo root.
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, callText, callBytes, putText, readJson, hexToBytes } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_(encap|bitstuff|bitdestuff|charcount|byte_stuff|byte_destuff|hdlc_frame|hdlc_parse|ppp_frame|mac_parse)$/.test(n)));

// Encapsulation layers for "Hello Rust".
let r = callText('cn_encap', 'Hello Rust');
assert.equal(r.ok, true); assert.equal(r.messageBytes, 10);
assert.equal(r.layers.length, 5); assert.equal(r.frameBytes, 68); assert.equal(r.totalBits, 608);
assert.deepEqual(r.layers.map(l => l.num), [7, 4, 3, 2, 1]);
assert.ok(r.layers[1].headerHex.startsWith('C0000050000003E8000000005018FAF0')); // TCP
assert.ok(r.layers[2].headerHex.startsWith('450000321C4640004006')); // IPv4
assert.equal(r.layers[3].headerHex.length, 28); // 14-byte Ethernet header
assert.equal(r.layers[3].trailerHex, 'F73A9663'); // 4-byte FCS
assert.equal(r.layers[3].totalBytes, 68);
assert.equal(r.layers[4].totalBytes, 76); // preamble + SFD + 68 frame bytes
assert.deepEqual(r.encapOrder, ['app', 'transport', 'network', 'link', 'physical']);
assert.deepEqual(r.decapOrder, ['physical', 'link', 'network', 'transport', 'app']);
assert.equal(callText('cn_encap', '').ok, true); // empty message is valid, 0 payload bytes

// Bit stuffing: 5 consecutive 1s get a 0 inserted, then counter resets.
r = callText('cn_bitstuff', '111111');
assert.equal(r.ok, true); assert.equal(r.output, '1111101'); assert.equal(r.stuffedCount, 1); assert.deepEqual(r.inserted, [5]);
assert.equal(r.events.length, 7); // 6 reads + 1 insert
r = callText('cn_bitstuff', '111110111111');
assert.equal(r.output, '11111001111101'); assert.equal(r.stuffedCount, 2);
assert.equal(callText('cn_bitstuff', '0101').output, '0101');
assert.equal(callText('cn_bitstuff', '').ok, true);
assert.equal(callText('cn_bitstuff', '10201').ok, false);
// Destuff round-trips.
for (const bits of ['111111', '111110111111', '0111110111111010', '10101']) {
  const s = callText('cn_bitstuff', bits).output;
  const d = callText('cn_bitdestuff', s);
  assert.equal(d.ok, true, bits); assert.equal(d.output, bits, bits);
  assert.equal(d.droppedCount, callText('cn_bitstuff', bits).stuffedCount);
}
r = callText('cn_bitdestuff', '1111101');
assert.equal(r.output, '111111'); assert.deepEqual(r.dropped, [5]); assert.equal(r.droppedCount, 1);
assert.equal(callText('cn_bitdestuff', '01111111').ok, false, 'six 1s without a stuffed 0 is an error');

// Character count framing (max payload 4).
r = callText('cn_charcount', 'HelloWorld', 4);
assert.equal(r.ok, true); assert.equal(r.frameCount, 3); assert.equal(r.payloadBytes, 10);
assert.deepEqual(r.frames.map(f => f.count), [4, 4, 2]);
assert.deepEqual(r.frames.map(f => f.frameHex), ['0448656C6C', '046F576F72', '026C64']);
assert.equal(r.frames[2].totalBytes, 3); assert.equal(r.overheadBytes, 3);
assert.equal(callText('cn_charcount', 'abc', 0).ok, false);

// Byte stuffing: escape 0x7E → 0x7D 0x5E, 0x7D → 0x7D 0x5D; framed with flags.
let b = callBytes('cn_byte_stuff', [0x41, 0x7e, 0x45, 0x7e, 0x42]);
assert.equal(b.ok, true); assert.equal(b.inputHex, '417E457E42');
assert.equal(b.stuffedHex, '417D5E457D5E42'); assert.equal(b.stuffedCount, 2);
assert.equal(b.framedHex, '7E417D5E457D5E427E');
assert.deepEqual(b.escapedPositions.map(x => x.srcIndex), [1, 3]);
b = callBytes('cn_byte_stuff', [0x7d]); assert.equal(b.stuffedHex, '7D5D');
b = callBytes('cn_byte_stuff', [0x7e, 0x7d, 0x7e]); assert.equal(b.stuffedHex, '7D5E7D5D7D5E');
b = callBytes('cn_byte_destuff', hexToBytes('7E417D5E457D5E427E'));
assert.equal(b.ok, true); assert.equal(b.outputHex, '417E457E42'); assert.equal(b.outputAscii, 'A~E~B');
b = callBytes('cn_byte_destuff', hexToBytes('417D5D42')); assert.equal(b.outputHex, '417D42');
assert.equal(callBytes('cn_byte_destuff', hexToBytes('417E42')).ok, false, 'unescaped flag inside frame');
assert.equal(callBytes('cn_byte_destuff', hexToBytes('417D7E42')).ok, false, 'escaped flag behind escape');

// HDLC frame: signature is (address, control, text_len) — NOT text-first.
let n = putText('Hello'); e.cn_hdlc_frame(1, 3, n); r = readJson();
assert.equal(r.ok, true); assert.equal(r.address, 1); assert.equal(r.control, 3);
assert.equal(r.payloadHex, '48656C6C6F'); assert.equal(r.wireBytes, 11);
assert.equal(r.wireHex, '7E010348656C6C6F994C7E'); assert.equal(r.fcsHex, '0x4C99');
assert.equal(r.fields.length, 6); // flag, address, control, payload, FCS, flag
n = putText('A~B~C'); e.cn_hdlc_frame(0xff, 0x03, n); r = readJson();
assert.equal(r.ok, true); assert.ok(r.stuffingCount > 0, 'HDLC payload with 0x7E is byte-stuffed');
assert.equal(r.wire[0], 0x7e); assert.equal(r.wire[r.wire.length - 1], 0x7e);
// Parse the first wire frame back.
const wire = hexToBytes('7E010348656C6C6F994C7E');
r = callBytes('cn_hdlc_parse', wire);
assert.equal(r.ok, true); assert.equal(r.validFcs, true); assert.equal(r.address, 1);
assert.equal(r.control, 3); assert.equal(r.payloadHex, '48656C6C6F'); assert.equal(r.payloadAscii, 'Hello');
// Corrupt one payload bit → FCS mismatch.
const bad = wire.slice(); bad[4] ^= 0x01;
r = callBytes('cn_hdlc_parse', bad);
assert.equal(r.validFcs, false); assert.ok(r.error);
assert.equal(callBytes('cn_hdlc_parse', [0x7e, 0x01, 0x7e]).ok, false);

// PPP frame: signature is (protocol, text_len).
n = putText('Hello'); e.cn_ppp_frame(0x0021, n); r = readJson();
assert.equal(r.ok, true); assert.equal(r.protocol, 33); assert.equal(r.protocolHex, '0x0021');
assert.equal(r.protocolName, 'Internet Protocol v4'); assert.equal(r.address, 255); assert.equal(r.control, 3);
assert.equal(r.wireHex, '7EFF03002148656C6C6F44E77E'); assert.equal(r.wireBytes, 13); assert.equal(r.fcsHex, '0xE744');
n = putText('x'); e.cn_ppp_frame(0xc021, n); r = readJson();
assert.equal(r.protocolName, 'Link Control Protocol (LCP)');

// MAC address parsing.
r = callText('cn_mac_parse', 'aa-bb-cc-dd-ee-ff');
assert.equal(r.ok, true); assert.equal(r.normalized, 'AA:BB:CC:DD:EE:FF'); assert.equal(r.octets.length, 6);
assert.equal(r.octets[0], 0xaa); assert.equal(r.oui, 'AA-BB-CC');
assert.equal(r.isMulticast, false); // 0xAA has LSB 0 (unicast) and U/L bit 1 (locally administered)
assert.equal(r.isBroadcast, false); assert.equal(r.isLocallyAdministered, true); assert.equal(r.type, 'Unicast');
assert.equal(callText('cn_mac_parse', '01:00:5E:00:00:01').isMulticast, true);
r = callText('cn_mac_parse', 'FF:FF:FF:FF:FF:FF'); assert.equal(r.isBroadcast, true); assert.equal(r.isUnicast, false);
r = callText('cn_mac_parse', '00:1A:2B:3C:4D:5E'); assert.equal(r.isUnicast, true); assert.equal(r.isMulticast, false);
assert.equal(callText('cn_mac_parse', 'zz:bb:cc:dd:ee:ff').ok, false);
assert.equal(callText('cn_mac_parse', 'aa:bb:cc').ok, false);

console.log('CN link/framing ABI tests passed ✓');
