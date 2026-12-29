// CN module 8 engines: TCP handshake/teardown, congestion control (Reno vs
// Tahoe), offline DNS zone, toy HTTP/1.1 server and TCP-vs-UDP timeline.
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, callText, readJson } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_(tcp_handshake|tcp_close|tcp_congestion|dns_resolve|http|socket_sim)$/.test(n)));

// --- TCP three-way handshake (fixed teaching ISNs 1000 / 5000).
let r = e.cn_tcp_handshake() ? readJson() : null;
assert.equal(r.ok, true); assert.equal(r.events.length, 3);
assert.deepEqual(r.events.map(x => x.flags), ['SYN', 'SYN, ACK', 'ACK']);
assert.deepEqual(r.events.map(x => x.seq), [1000, 5000, 1001]);
assert.deepEqual(r.events.map(x => x.ack), [0, 1001, 5001]);
assert.deepEqual(r.events.map(x => x.flagBits), ['0x02', '0x12', '0x10']);
assert.equal(r.events[0].clientState, 'SYN_SENT'); assert.equal(r.events[0].serverState, 'LISTEN');
assert.equal(r.events[1].clientState, 'SYN_SENT'); assert.equal(r.events[1].serverState, 'SYN_RCVD');
assert.equal(r.events[2].clientState, 'ESTABLISHED'); assert.equal(r.events[2].serverState, 'ESTABLISHED');
assert.deepEqual(r.nextSeq, { client: 1001, server: 5001 }); assert.deepEqual(r.nextAck, { client: 5001, server: 1001 });
assert.deepEqual(r.sockets.client, { ip: '10.0.0.2', port: 49152, state: 'ESTABLISHED' });
assert.deepEqual(r.sockets.server, { ip: '10.0.0.5', port: 80, state: 'ESTABLISHED' });
assert.deepEqual(r.events.map(x => x.seqLen), [1, 1, 0]);

// --- TCP four-way close.
r = e.cn_tcp_close() ? readJson() : null;
assert.equal(r.ok, true); assert.equal(r.events.length, 4);
assert.deepEqual(r.events.map(x => x.flags), ['FIN, ACK', 'ACK', 'FIN, ACK', 'ACK']);
assert.deepEqual(r.events.map(x => x.seq), [1001, 5001, 5001, 1002]);
assert.deepEqual(r.events.map(x => x.ack), [5001, 1002, 1002, 5002]);
assert.deepEqual(r.events.map(x => x.clientState), ['FIN_WAIT_1', 'FIN_WAIT_2', 'TIME_WAIT', 'TIME_WAIT']);
assert.deepEqual(r.events.map(x => x.serverState), ['ESTABLISHED', 'CLOSE_WAIT', 'LAST_ACK', 'CLOSED']);
assert.equal(r.activeCloser, 'client'); assert.equal(r.finalStates.server, 'CLOSED');
assert.ok(r.finalStates.client.includes('TIME_WAIT')); assert.deepEqual(r.nextSeq, { client: 1002, server: 5002 });
for (const s of ['FIN_WAIT_1', 'FIN_WAIT_2', 'TIME_WAIT', 'CLOSE_WAIT', 'LAST_ACK', 'CLOSED']) assert.ok(r.clientStates.includes(s) || r.serverStates.includes(s), s);

// --- TCP congestion control: slow start 1→2→4→8→16 then +1/round.
r = e.cn_tcp_congestion(0, 8, 0, 0) ? readJson() : null;
assert.equal(r.ok, true); assert.equal(r.algo, 0); assert.equal(r.algoName, 'TCP Reno');
assert.deepEqual(r.initial, { cwnd: 1, ssthresh: 16, unit: 'MSS (segments)' });
assert.deepEqual(r.cwndSeries, [2, 4, 8, 16, 17, 18, 19, 20]);
assert.deepEqual(r.final, { cwnd: 20, ssthresh: 16, phase: 'congestion-avoidance' }); assert.equal(r.peakCwnd, 20);
assert.equal(r.trace.length, 8); assert.equal(r.trace[0].round, 1); assert.ok(r.trace[0].note.length > 10);
// Loss in round 5 (bit 4) at cwnd 16:
r = e.cn_tcp_congestion(0, 8, 1 << 4, 0) ? readJson() : null; // Reno
assert.deepEqual(r.cwndSeries, [2, 4, 8, 16, 11, 8, 9, 10]);
assert.equal(r.trace[4].event, 'loss'); assert.equal(r.trace[4].phaseStart, 'congestion-avoidance'); assert.equal(r.trace[4].phaseEnd, 'fast-recovery');
assert.equal(r.trace[4].ssthreshEnd, 8); assert.equal(r.trace[4].cwndEnd, 11);
assert.equal(r.trace[5].phaseStart, 'fast-recovery'); assert.equal(r.trace[5].cwndEnd, 8);
assert.deepEqual(r.lossRounds, [5]); assert.deepEqual(r.timeoutRounds, []);
assert.deepEqual(r.final, { cwnd: 10, ssthresh: 8, phase: 'congestion-avoidance' });
r = e.cn_tcp_congestion(1, 8, 1 << 4, 0) ? readJson() : null; // Tahoe
assert.equal(r.algoName, 'TCP Tahoe'); assert.deepEqual(r.cwndSeries, [2, 4, 8, 16, 1, 2, 4, 8]);
assert.equal(r.trace[4].phaseEnd, 'slow-start'); assert.equal(r.trace[4].cwndEnd, 1);
assert.deepEqual(r.final, { cwnd: 8, ssthresh: 8, phase: 'congestion-avoidance' });
// Timeout in round 4 (bit 3) from cwnd 8 → ssthresh 4, cwnd 1, then slow start.
r = e.cn_tcp_congestion(0, 6, 0, 1 << 3) ? readJson() : null;
assert.deepEqual(r.cwndSeries, [2, 4, 8, 1, 2, 4]); assert.deepEqual(r.timeoutRounds, [4]);
assert.equal(r.trace[3].event, 'timeout'); assert.equal(r.trace[3].ssthreshEnd, 4); assert.equal(r.trace[3].cwndEnd, 1);
assert.deepEqual(r.final, { cwnd: 4, ssthresh: 4, phase: 'congestion-avoidance' });
// Same round marked as both loss and timeout is rejected, plus range checks.
assert.equal(e.cn_tcp_congestion(0, 8, 1 << 2, 1 << 2) ? readJson().ok : false, false);
assert.equal(e.cn_tcp_congestion(2, 8, 0, 0) ? readJson().ok : false, false);
assert.equal(e.cn_tcp_congestion(0, 0, 0, 0) ? readJson().ok : false, false);
assert.equal(e.cn_tcp_congestion(0, 41, 0, 0) ? readJson().ok : false, false);
assert.equal(e.cn_tcp_congestion(0, 4, 1 << 4, 0) ? readJson().ok : false, false);

// --- Offline DNS zone (ace.edu, example.com, example.org; docs IP ranges).
let j = callText('cn_dns_resolve', 'www.example.com');
assert.equal(j.ok, true); assert.equal(j.query.name, 'www.example.com'); assert.equal(j.query.type, 'A');
assert.equal(j.zone, 'example.com'); assert.equal(j.status, 'NOERROR'); assert.equal(j.statusCode, 0);
assert.equal(j.nxdomain, false); assert.equal(j.nodata, false); assert.equal(j.canonical, 'example.com');
assert.deepEqual(j.cnameChain, ['www.example.com', 'example.com']); assert.equal(j.answerCount, 2);
assert.deepEqual(j.answers.map(a => [a.name, a.type, a.data]), [['www.example.com', 'CNAME', 'example.com'], ['example.com', 'A', '192.0.2.10']]);
assert.ok(j.explanation.includes('www.example.com')); assert.ok(j.steps.length >= 3);
assert.deepEqual(j.knownZones, ['ace.edu', 'example.com', 'example.org']);
// Two-hop CNAME chain.
j = callText('cn_dns_resolve', 'blog.example.org A');
assert.deepEqual(j.cnameChain, ['blog.example.org', 'www.example.org', 'example.org']);
assert.deepEqual(j.answers.map(a => a.data), ['www.example.org', 'example.org', '192.0.2.20']);
// A CNAME query returns only the alias record and does not follow it.
j = callText('cn_dns_resolve', 'www.ace.edu CNAME');
assert.equal(j.answerCount, 1); assert.deepEqual(j.answers.map(a => a.type), ['CNAME']); assert.equal(j.answers[0].data, 'ace.edu');
// Case-insensitive, trailing dot stripped, explicit IPv6 record.
j = callText('cn_dns_resolve', 'ACE.EDU. aaaa');
assert.deepEqual(j.query, { name: 'ace.edu', type: 'AAAA' }); assert.equal(j.answers[0].data, '2001:db8:ace::10');
// MX query at an alias follows CNAME then returns the canonical MX.
j = callText('cn_dns_resolve', 'www.example.com MX'); assert.ok(j.answers.some(a => a.type === 'MX' && a.data === '10 mail.example.com'));
// NXDOMAIN inside and outside the zone.
j = callText('cn_dns_resolve', 'doesnotexist.example.com A');
assert.equal(j.status, 'NXDOMAIN'); assert.equal(j.statusCode, 3); assert.equal(j.nxdomain, true); assert.equal(j.nodata, false); assert.deepEqual(j.answers, []);
j = callText('cn_dns_resolve', 'google.com'); assert.equal(j.status, 'NXDOMAIN'); assert.equal(j.zone, null); assert.equal(j.nxdomain, true);
// NODATA: existing name, type not present.
j = callText('cn_dns_resolve', 'mail.example.com CNAME');
assert.equal(j.status, 'NOERROR'); assert.equal(j.nodata, true); assert.equal(j.nxdomain, false); assert.equal(j.answerCount, 0); assert.deepEqual(j.answers, []);
j = callText('cn_dns_resolve', 'ns1.example.com AAAA'); assert.equal(j.nodata, true); assert.equal(j.status, 'NOERROR');
// Validation.
assert.equal(callText('cn_dns_resolve', '').ok, false);
assert.equal(callText('cn_dns_resolve', 'bad..example.com').ok, false);
assert.equal(callText('cn_dns_resolve', '-bad.example.com').ok, false);
assert.equal(callText('cn_dns_resolve', 'example.com SRV').ok, false);
assert.equal(callText('cn_dns_resolve', 'a b c').ok, false);

// --- Toy HTTP/1.1 router.
function http(raw) { return callText('cn_http', raw); }
let h = http('GET / HTTP/1.1\r\nHost: lab.test\r\nUser-Agent: qa\r\n\r\n');
assert.equal(h.ok, true); assert.equal(h.parseError, null); assert.equal(h.route, '/');
assert.equal(h.request.method, 'GET'); assert.equal(h.request.path, '/'); assert.equal(h.request.version, 'HTTP/1.1'); assert.equal(h.request.headerCount, 2);
assert.equal(h.response.status, 200); assert.equal(h.response.statusText, 'OK');
assert.ok(h.response.raw.startsWith('HTTP/1.1 200 OK\r\nServer: RustRush-CNLab/1.0\r\nContent-Type: text/html; charset=utf-8\r\n'));
assert.equal(h.response.rawBytes, new TextEncoder().encode(h.response.raw).length);
assert.equal(h.response.bodyBytes, new TextEncoder().encode(h.response.body).length);
assert.ok(h.response.headers.some(x => x.name === 'Connection' && x.value === 'close'));
h = http('GET /about HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.response.status, 200); assert.equal(h.route, '/about'); assert.ok(h.response.body.includes('About — RustRush CN Lab'));
h = http('GET /api/status HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.response.status, 200);
assert.equal(h.response.headers.find(x => x.name === 'Content-Type').value, 'application/json');
assert.deepEqual(JSON.parse(h.response.body), { status: 'ok', service: 'rustrush-cn-lab', method: 'GET', path: '/api/status', uptime: 'teaching-only' });
// 405 with Allow header on a known path with the wrong method.
h = http('POST /about HTTP/1.1\r\nHost: lab.test\r\nContent-Length: 0\r\n\r\n');
assert.equal(h.response.status, 405); assert.equal(h.response.statusText, 'Method Not Allowed'); assert.equal(h.route, '/about');
assert.equal(h.response.headers.find(x => x.name === 'Allow').value, 'GET'); assert.ok(h.response.raw.includes('Allow: GET'));
// 404 unknown path.
h = http('GET /nope HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.response.status, 404); assert.equal(h.response.statusText, 'Not Found'); assert.equal(h.route, null); assert.ok(h.response.body.includes('No route matches'));
// /echo GET query and POST body.
h = http('GET /echo?name=srikar&x=1 HTTP/1.1\r\nHost: lab.test\r\n\r\n');
assert.equal(h.request.path, '/echo'); assert.equal(h.request.query, 'name=srikar&x=1'); assert.equal(h.response.body, 'Echo query: name=srikar&x=1');
h = http('GET /echo HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.response.body, 'Echo query: (none)');
h = http('POST /echo HTTP/1.1\r\nHost: lab.test\r\nContent-Type: text/plain\r\nContent-Length: 5\r\n\r\nhelloEXTRA');
assert.equal(h.response.status, 200); assert.equal(h.request.body, 'hello'); assert.equal(h.request.bodyBytes, 5); assert.equal(h.response.body, 'hello');
assert.equal(h.response.headers.find(x => x.name === 'Content-Type').value, 'text/plain; charset=utf-8');
// 301 redirect.
h = http('GET /old HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.response.status, 301); assert.equal(h.response.headers.find(x => x.name === 'Location').value, '/'); assert.equal(h.route, '/old');
// Percent-decoded path; query preserved separately.
h = http('GET /%61bout HTTP/1.1\r\nHost: lab.test\r\n\r\n'); assert.equal(h.request.path, '/about'); assert.equal(h.response.status, 200);
// Headers are case-insensitive.
h = http('GET /echo HTTP/1.1\r\nhost: lab.test\r\n\r\n'); assert.equal(h.response.status, 200);
// HTTP/1.0 accepted.
h = http('GET / HTTP/1.0\r\n\r\n'); assert.equal(h.ok, true); assert.equal(h.response.status, 200); assert.equal(h.request.version, 'HTTP/1.0');
// Malformed requests → 400 with ok:true, request:null and a parseError explanation.
const bad = [
  ['', 'empty request'], ['HELLO\r\n\r\n', 'Malformed request line'], ['get / HTTP/1.1\r\nHost: x\r\n\r\n', 'case-sensitive and uppercase'],
  ['GET / HTTP/2.0\r\nHost: x\r\n\r\n', 'Unsupported HTTP version'], ['GET nope HTTP/1.1\r\nHost: x\r\n\r\n', 'Invalid request target'],
  ['GET / HTTP/1.1\r\nHost x\r\n\r\n', 'Malformed header'], ['GET / HTTP/1.1\r\nBad Name: x\r\n\r\n', 'Invalid header name'],
  ['POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: 10\r\n\r\nshort', 'Incomplete body'],
  ['POST /echo HTTP/1.1\r\nHost: x\r\nContent-Length: abc\r\n\r\n', 'Invalid Content-Length'],
  ['GET /%zz HTTP/1.1\r\nHost: x\r\n\r\n', 'invalid percent-encoding'],
];
for (const [raw, needle] of bad) {
  h = http(raw);
  assert.equal(h.ok, true, raw); assert.equal(h.request, null, raw); assert.equal(h.response.status, 400, raw);
  assert.equal(h.response.statusText, 'Bad Request'); assert.equal(h.route, null);
  assert.ok(String(h.parseError).includes(needle), `${JSON.stringify(raw)} → ${h.parseError}`);
  assert.ok(h.response.raw.includes('400 Bad Request'));
}

// --- TCP vs UDP socket timeline.
function sock(proto, n) { return e.cn_socket_sim(proto, n) ? readJson() : null; }
r = sock(0, 8);
assert.equal(r.ok, true); assert.equal(r.protocol, 'UDP'); assert.equal(r.proto, 0); assert.equal(r.nMsgs, 8); assert.equal(r.payloadBytesPerMsg, 10);
assert.equal(r.events.length, 16); assert.equal(r.metrics.eventCount, 16); assert.equal(r.metrics.handshakeEvents, 0);
assert.equal(r.metrics.dataEvents, 16); assert.equal(r.metrics.teardownEvents, 0);
assert.equal(r.metrics.payloadBytes, 80); assert.equal(r.metrics.headerBytes, 64); assert.equal(r.metrics.totalWireBytes, 144);
assert.ok(Math.abs(r.metrics.overheadPct - 44.444444) < 1e-4); assert.ok(Math.abs(r.metrics.efficiencyPct - 55.555556) < 1e-4);
assert.equal(r.properties.connectionOriented, false); assert.equal(r.properties.reliable, false); assert.equal(r.properties.ordered, false);
assert.equal(r.properties.headerBytesPerSegment, 8);
assert.equal(r.events.filter(x => x.kind === 'datagram').length, 8); assert.equal(r.events.filter(x => x.kind === 'deliver').length, 8);
assert.ok(r.summary.includes('UDP'));
r = sock(1, 8);
assert.equal(r.ok, true); assert.equal(r.protocol, 'TCP'); assert.equal(r.events.length, 31); assert.equal(r.metrics.eventCount, 31);
assert.equal(r.metrics.handshakeEvents, 3); assert.equal(r.metrics.dataEvents, 24); assert.equal(r.metrics.teardownEvents, 4);
assert.equal(r.metrics.payloadBytes, 80); assert.equal(r.metrics.headerBytes, 460); assert.equal(r.metrics.totalWireBytes, 540);
assert.ok(Math.abs(r.metrics.overheadPct - 85.185185) < 1e-4); assert.ok(Math.abs(r.metrics.efficiencyPct - 14.814815) < 1e-4);
assert.equal(r.properties.connectionOriented, true); assert.equal(r.properties.reliable, true); assert.equal(r.properties.ordered, true);
assert.equal(r.properties.flowControl, true); assert.equal(r.properties.congestionControl, true); assert.equal(r.properties.headerBytesPerSegment, 20);
assert.equal(r.events.filter(x => x.kind === 'control').length, 7);
assert.equal(r.events.filter(x => x.kind === 'data').length, 8);
assert.equal(r.events.filter(x => x.kind === 'ack').length, 8);
assert.equal(r.events.filter(x => x.kind === 'deliver').length, 8);
assert.deepEqual(r.events.slice(0, 3).map(x => x.flags), ['SYN', 'SYN, ACK', 'ACK']);
assert.deepEqual(r.events.slice(0, 3).map(x => [x.seq, x.ack]), [[1000, 0], [5000, 1001], [1001, 5001]]);
// First data segment and its ACK.
const firstData = r.events.find(x => x.kind === 'data');
assert.equal(firstData.flags, 'PSH, ACK'); assert.equal(firstData.seq, 1001); assert.equal(firstData.msg, 1);
const firstAck = r.events.find(x => x.kind === 'ack'); assert.equal(firstAck.ack, 1011); assert.equal(firstAck.msg, 1);
// Teardown tail.
assert.deepEqual(r.events.slice(-4).map(x => x.flags), ['FIN, ACK', 'ACK', 'FIN, ACK', 'ACK']);
assert.equal(r.events[r.events.length - 1].ack, 5002);
assert.ok(r.events.length < 40);
// One message minimum; max 8; validation.
r = sock(1, 1); assert.equal(r.events.length, 10); assert.equal(r.metrics.totalWireBytes, 190); // (3+2+4)=9 segments * 20 + 10 payload
r = sock(0, 1); assert.equal(r.events.length, 2); assert.equal(r.metrics.totalWireBytes, 18);
assert.equal(e.cn_socket_sim(2, 1) ? readJson().ok : false, false);
assert.equal(e.cn_socket_sim(0, 0) ? readJson().ok : false, false);
assert.equal(e.cn_socket_sim(0, 9) ? readJson().ok : false, false);

console.log('CN transport/application ABI tests passed ✓');
