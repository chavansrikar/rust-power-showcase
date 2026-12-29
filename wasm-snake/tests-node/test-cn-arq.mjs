// CN module 6 engine: Stop-and-Wait, Go-Back-N and Selective Repeat ARQ
// discrete-event simulation. Signature:
//   cn_arq_sim(protocol, n_frames, window, timeout, prop_ticks, text_len)
// where CN_TEXT holds drop tokens like "f:2:1" / "a:2:1".
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, putText, readJson } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_arq_sim$/.test(n)));

function sim(proto, nFrames, win, timeout, prop, drops) {
  const len = putText(drops || '');
  e.cn_arq_sim(proto, nFrames, win, timeout, prop, len);
  return readJson();
}

// No loss: all three protocols deliver every frame exactly once and in order.
for (const [proto, name, win] of [[0, 'Stop-and-Wait', 1], [1, 'Go-Back-N ARQ', 2], [2, 'Selective Repeat ARQ', 2]]) {
  const r = sim(proto, 5, win, 4, 1, '');
  assert.equal(r.ok, true, name); assert.equal(r.protocolName, name); assert.equal(r.delivered, undefined);
  assert.equal(r.metrics.delivered, 5); assert.equal(r.metrics.retransmissions, 0);
  assert.equal(r.metrics.droppedFrames, 0); assert.equal(r.metrics.droppedAcks, 0);
  assert.equal(r.metrics.timeouts, 0); assert.equal(r.frames.length, 5);
  assert.ok(r.frames.every(f => f.transmissions === 1 && f.acked && f.delivered));
  assert.equal(r.window, Math.min(win, 5)); // stop-and-wait is forced to window 1
  assert.ok(r.events.length > 0 && r.model.length > 20);
}
// Stop-and-Wait window request is forced to 1.
assert.equal(sim(0, 4, 4, 6, 1, '').windowRequested, 4);
assert.equal(sim(0, 4, 4, 6, 1, '').window, 1);
// Pipelining beats Stop-and-Wait on total ticks (no loss).
const sw = sim(0, 5, 1, 4, 1, '');
const gbn = sim(1, 5, 2, 4, 1, '');
const sr = sim(2, 5, 2, 4, 1, '');
assert.equal(sw.metrics.totalTicks, 20);
assert.equal(gbn.metrics.totalTicks, 12);
assert.equal(sr.metrics.totalTicks, 12);
assert.ok(gbn.metrics.totalTicks < sw.metrics.totalTicks);
assert.ok(sr.metrics.efficiency > sw.metrics.efficiency);

// Go-Back-N: frame 2 dropped → 1 timeout and frames 2..window retransmitted.
let r = sim(1, 5, 2, 4, 1, 'f:2:1');
assert.equal(r.ok, true); assert.equal(r.metrics.droppedFrames, 1); assert.equal(r.metrics.timeouts, 1);
assert.equal(r.metrics.retransmissions, 2); assert.equal(r.metrics.delivered, 5);
assert.equal(r.frames[1].transmissions, 2); assert.equal(r.frames[2].transmissions, 2);
assert.equal(r.frames[0].transmissions, 1); assert.equal(r.frames[3].transmissions, 1);
assert.ok(r.events.some(ev => ev.kind === 'drop' && ev.frame === 2));
assert.ok(r.events.some(ev => ev.kind === 'timeout'));
// Every frame is delivered exactly once even though frame 3 was sent twice.
assert.equal(r.frames.filter(f => f.delivered).length, 5);
assert.equal(r.metrics.totalTicks, 17);

// Selective Repeat: only the dropped frame is retransmitted.
r = sim(2, 5, 2, 4, 1, 'f:2:1');
assert.equal(r.ok, true); assert.equal(r.metrics.retransmissions, 1); assert.equal(r.metrics.timeouts, 1);
assert.equal(r.metrics.delivered, 5); assert.equal(r.frames[1].transmissions, 2);
assert.equal(r.frames[2].transmissions, 1); assert.equal(r.frames[3].transmissions, 1);
assert.equal(r.metrics.totalTicks, 14);
// SR keeps out-of-order frames in the receiver buffer and delivers in order.
const deliveries = r.events.filter(ev => ev.kind === 'deliver');
assert.deepEqual(deliveries.map(ev => ev.frame), [1, 2, 3, 4, 5]);

// Drop a frame twice: the second occurrence matters.
r = sim(2, 5, 2, 4, 1, 'f:2:2');
assert.equal(r.ok, true); assert.equal(r.metrics.droppedFrames, 0); assert.equal(r.metrics.delivered, 5);

// ACK loss: Stop-and-Wait retransmits and receiver delivers once.
r = sim(0, 4, 1, 6, 1, 'a:2:1');
assert.equal(r.ok, true); assert.equal(r.metrics.droppedAcks, 1); assert.equal(r.metrics.timeouts, 1);
assert.equal(r.metrics.retransmissions, 1); assert.equal(r.metrics.delivered, 4);
assert.equal(r.frames[1].transmissions, 2);
assert.equal(r.events.filter(ev => ev.kind === 'deliver').length, 4);
// GBN with window 3: losing ACK 2 is masked by cumulative ACK 3 (no timeout).
r = sim(1, 5, 3, 4, 1, 'a:2:1');
assert.equal(r.ok, true); assert.equal(r.metrics.droppedAcks, 1); assert.equal(r.metrics.delivered, 5);
assert.equal(r.metrics.timeouts, 0); assert.equal(r.metrics.retransmissions, 0);
// SR with window 3: lost ACK 2 causes a single retransmission of frame 2.
r = sim(2, 5, 3, 4, 1, 'a:2:1');
assert.equal(r.ok, true); assert.equal(r.metrics.droppedAcks, 1); assert.equal(r.metrics.delivered, 5);
assert.equal(r.metrics.timeouts, 1); assert.equal(r.metrics.retransmissions, 1);
assert.equal(r.frames[1].transmissions, 2);

// Metrics sanity: efficiency = delivered frames per tick window, overhead %.
r = sim(1, 5, 2, 4, 1, 'f:2:1');
const m = r.metrics;
assert.ok(Math.abs(m.efficiency - m.delivered / m.totalTicks) < 1e-5);
assert.ok(m.overheadPct > 0);
assert.ok(Math.abs(m.overheadPct - (m.transmissions - m.delivered) / m.transmissions * 100) < 1e-5);

// Validation.
assert.equal(sim(3, 4, 1, 6, 1, '').ok, false);
assert.equal(sim(0, 0, 1, 6, 1, '').ok, false);
assert.equal(sim(0, 4, 0, 6, 1, '').ok, false);
assert.equal(sim(0, 4, 1, 0, 1, '').ok, false);
assert.equal(sim(0, 4, 1, 6, 1, 'x:2').ok, false);
assert.equal(sim(0, 4, 1, 6, 1, 'f:9:1').ok, false);
assert.equal(sim(0, 4, 1, 6, 1, 'f:2:0').ok, false);
assert.equal(sim(0, 4, 1, 6, 1, 'f:0:1').ok, false);
// Window bounds.
assert.equal(sim(1, 4, 33, 6, 1, '').ok, false, 'window <= 32');
assert.equal(sim(0, 4, 2, 6, 1, '').window, 1);

console.log('CN ARQ ABI tests passed ✓');
