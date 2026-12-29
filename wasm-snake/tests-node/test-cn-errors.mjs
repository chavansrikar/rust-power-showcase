// CN module 5 engines: parity, Internet checksum, CRC long division,
// Hamming(7,4) correction and detection comparison.
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, callText } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_(parity_encode|parity_check|checksum|crc|hamming_encode|hamming_decode|error_compare)$/.test(n)));

// Parity (even = mode 0, odd = mode 1).
let r = callText('cn_parity_encode', '1011', 0);
assert.equal(r.ok, true); assert.equal(r.mode, 'even'); assert.equal(r.ones, 3); assert.equal(r.parityBit, 1);
assert.equal(r.codeword, '10111'); assert.equal(r.codeword.length, 5);
r = callText('cn_parity_encode', '1011', 1);
assert.equal(r.mode, 'odd'); assert.equal(r.parityBit, 0); assert.equal(r.codeword, '10110');
assert.equal(callText('cn_parity_encode', 'abc', 0).ok, false);
assert.equal(callText('cn_parity_encode', '1', 2).ok, false);
r = callText('cn_parity_check', '10111', 0); assert.equal(r.valid, true); assert.equal(r.detected, false);
r = callText('cn_parity_check', '10110', 0); assert.equal(r.valid, false); assert.equal(r.detected, true); assert.equal(r.correctable, false);
r = callText('cn_parity_check', '10101', 0); assert.equal(r.valid, false); assert.equal(r.ones, 3);
r = callText('cn_parity_check', '10010', 0); assert.equal(r.valid, true, 'two flipped bits are invisible to parity');

// Internet checksum over 16-bit hex words.
const hdr = '4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005';
r = callText('cn_checksum', hdr, -1, 0);
assert.equal(r.ok, true); assert.equal(r.wordCount, 10); assert.equal(r.valid, true); assert.equal(r.transmitted.length, 11);
assert.equal(r.verifyWrappedSum, 0xffff);
r = callText('cn_checksum', hdr, 3, 1); // flip bit 1 of word 3
assert.equal(r.ok, true); assert.equal(r.valid, false); assert.equal(r.detectionNote.includes('word 3'), true);
r = callText('cn_checksum', '0000 0000', -1, 0);
assert.equal(r.ok, true); assert.equal(r.checksum, 65535); assert.equal(r.valid, true);
r = callText('cn_checksum', '4500 003C', 2, 0); assert.equal(r.ok, true); assert.equal(r.valid, false);
assert.equal(callText('cn_checksum', 'zzzz', -1, 0).ok, false);
assert.equal(callText('cn_checksum', '1234', 5, 0).ok, false);

// CRC-4 classic example: data 1101011011, divisor 10011.
r = callText('cn_crc', '1101011011\n10011', 0);
assert.equal(r.ok, true); assert.equal(r.degree, 4); assert.equal(r.padded, '11010110110000');
assert.equal(r.stepCount, 4); assert.deepEqual(r.steps.map(s => s.pos), [0, 1, 6, 8]);
assert.equal(r.remainder, '1110'); assert.equal(r.codeword, '11010110111110');
assert.equal(r.valid, true); assert.equal(r.verifyRemainder, '0000');
r = callText('cn_crc', '1101011011\n10011', 3); // flip 3rd bit of codeword
assert.equal(r.ok, true); assert.equal(r.valid, false); assert.notEqual(r.verifyRemainder, '0000');
assert.equal(callText('cn_crc', '1101011011\n10011', 15).ok, false);
assert.equal(callText('cn_crc', '1101011011', 0).ok, false);
assert.equal(callText('cn_crc', '1101011011\n00011', 0).ok, false);

// Hamming(7,4) even parity: "1011" → "0110011".
r = callText('cn_hamming_encode', '1011');
assert.equal(r.ok, true); assert.equal(r.codeword, '0110011'); assert.equal(r.totalBits, 7); assert.equal(r.parityCount, 3);
assert.deepEqual(r.parityPositions, [1, 2, 4]); assert.deepEqual(r.dataPositions, [3, 5, 6, 7]);
assert.equal(r.parityBits[1].value, 1);
for (const bits of ['1011', '0000', '1111', '0110']) {
  const c = callText('cn_hamming_encode', bits).codeword;
  const d = callText('cn_hamming_decode', c);
  assert.equal(d.ok, true); assert.equal(d.errorFound, false); assert.equal(d.syndrome, 0); assert.equal(d.data, bits);
  for (let i = 0; i < c.length; i++) {
    const a = c.split(''); a[i] = a[i] === '0' ? '1' : '0';
    const e1 = callText('cn_hamming_decode', a.join(''));
    assert.equal(e1.ok, true); assert.equal(e1.errorFound, true); assert.equal(e1.uncorrectable, false);
    assert.equal(e1.errorPos, i + 1); assert.equal(e1.syndrome, i + 1);
    assert.equal(e1.corrected, c); assert.equal(e1.data, bits);
  }
}
// Two-bit errors are NOT correctable with simple Hamming: syndrome points at
// one bit and the decoder miscorrects — which is why SECDED adds a parity bit.
const dbl = '0110011'.split(''); dbl[1] = '0'; dbl[3] = '1'; // flip bits 2 and 4 (1-based)
r = callText('cn_hamming_decode', dbl.join(''));
assert.equal(r.errorFound, true); assert.equal(r.syndrome, 6); assert.notEqual(r.data, '1011');
assert.equal(callText('cn_hamming_decode', '012').ok, false);

// Detection comparison: single-bit error at position 2 is detected by all and
// corrected only by Hamming; burst of 2 breaks parity; burst of 3 breaks parity
// (odd # flipped), all detect; burst of 4 can escape parity and Hamming.
r = callText('cn_error_compare', '1011010011', 2, 1);
assert.equal(r.ok, true); assert.equal(r.corrupted, '1111010011');
assert.equal(r.results.parity.detected, true); assert.equal(r.results.parity.corrected, false);
assert.equal(r.results.checksum.detected, true); assert.equal(r.results.crc.detected, true);
assert.equal(r.results.hamming.detected, true); assert.equal(r.results.hamming.corrected, true);
assert.equal(r.results.hamming.errorPos, 2);
r = callText('cn_error_compare', '1011010011', 2, 2);
assert.equal(r.results.parity.detected, false); assert.equal(r.results.checksum.detected, true);
assert.equal(r.results.crc.detected, true); assert.equal(r.results.hamming.detected, true); assert.equal(r.results.hamming.corrected, false);
r = callText('cn_error_compare', '1011010011', 2, 3);
assert.equal(r.results.parity.detected, true); assert.equal(r.results.hamming.corrected, false);
r = callText('cn_error_compare', '1011010011', 2, 4);
assert.equal(r.results.parity.detected, false); assert.equal(r.results.hamming.detected, false);
assert.equal(r.results.crc.detected, true); assert.equal(r.results.checksum.detected, true);
assert.equal(callText('cn_error_compare', '1011010011', 99, 1).ok, false);
r = callText('cn_error_compare', '1011010011', 0, 1);
assert.equal(r.ok, true); assert.equal(r.corrupted, '1011010011');
assert.equal(r.results.parity.detected, false); assert.equal(r.results.crc.detected, false);

console.log('CN error-control ABI tests passed ✓');
