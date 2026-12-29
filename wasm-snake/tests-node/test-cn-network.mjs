// CN module 7 engines: IPv4 analysis, subnetting, VLSM split, longest-prefix
// match, distance-vector / link-state routing with link failures, NAT.
import assert from 'node:assert/strict';
import { e, CN_EXPORTS, assertExports, callText, putFloats, putTextZ, putText, readJson } from './cn-helpers.mjs';

assertExports(CN_EXPORTS.filter(n => /^cn_(ipv4|subnet|subnet_split|route|lpm|nat_reset|nat_out|nat_in)$/.test(n)));

// IPv4 explorer.
let r = callText('cn_ipv4', '192.168.1.130');
assert.equal(r.ok, true); assert.deepEqual(r.octets, [192, 168, 1, 130]);
assert.equal(r.binary, '11000000.10101000.00000001.10000010'); assert.equal(r.hex, 'C0A80182');
assert.equal(r.integer, 3232235906); assert.equal(r.class, 'C'); assert.equal(r.isPrivate, true);
assert.equal(callText('cn_ipv4', '127.0.0.1').isLoopback, true);
assert.equal(callText('cn_ipv4', '169.254.1.1').isLinkLocal, true);
assert.equal(callText('cn_ipv4', '224.0.0.1').isMulticast, true);
assert.equal(callText('cn_ipv4', '255.255.255.255').isBroadcast, true);
assert.equal(callText('cn_ipv4', '10.0.0.1').isPrivate, true);
assert.equal(callText('cn_ipv4', '172.16.0.1').isPrivate, true);
assert.equal(callText('cn_ipv4', '192.0.2.1').isDocumentation, true);
assert.equal(callText('cn_ipv4', '203.0.113.7').isDocumentation, true);
assert.equal(callText('cn_ipv4', '8.8.8.8').isPrivate, false);
assert.equal(callText('cn_ipv4', '256.1.1.1').ok, false);
assert.equal(callText('cn_ipv4', '1.2.3').ok, false);

// Subnetting playground.
r = callText('cn_subnet', '192.168.1.130', 26);
assert.equal(r.ok, true); assert.equal(r.mask, '255.255.255.192'); assert.equal(r.wildcard, '0.0.0.63');
assert.equal(r.network, '192.168.1.128'); assert.equal(r.broadcast, '192.168.1.191');
assert.equal(r.firstHost, '192.168.1.129'); assert.equal(r.lastHost, '192.168.1.190');
assert.equal(r.totalAddresses, 64); assert.equal(r.usableHosts, 62); assert.equal(r.class, 'C');
r = callText('cn_subnet', '192.168.1.130', 30);
assert.equal(r.usableHosts, 2); assert.equal(r.totalAddresses, 4); assert.equal(r.network, '192.168.1.128'); assert.equal(r.broadcast, '192.168.1.131');
r = callText('cn_subnet', '192.168.1.130', 31); // RFC 3021 point-to-point
assert.equal(r.usableHosts, 2); assert.equal(r.totalAddresses, 2); assert.equal(r.network, '192.168.1.130'); assert.equal(r.broadcast, '192.168.1.131');
r = callText('cn_subnet', '192.168.1.130', 32); assert.equal(r.usableHosts, 1); assert.equal(r.totalAddresses, 1);
assert.equal(callText('cn_subnet', '192.168.1.130', 33).ok, false);
r = callText('cn_subnet', '192.168.1.130', 1); assert.equal(r.ok, true); assert.equal(r.usableHosts, 2147483646); // /1 is valid
assert.equal(callText('cn_subnet', '192.168.1.130', 0).ok, true); // default route prefix is valid

// Subnet split /24 -> four /26s.
r = callText('cn_subnet_split', '192.168.1.0', 24, 26);
assert.equal(r.ok, true); assert.equal(r.count, 4); assert.equal(r.subnets.length, 4);
assert.deepEqual(r.subnets.map(s => s.cidr), ['192.168.1.0/26', '192.168.1.64/26', '192.168.1.128/26', '192.168.1.192/26']);
assert.equal(callText('cn_subnet_split', '192.168.1.0', 26, 24).ok, false);

// Longest-prefix match.
r = callText('cn_lpm', '10.1.2.3\n0.0.0.0/0 via a\n10.0.0.0/8 via b\n10.1.0.0/16 via c\n10.1.2.0/24 via d');
assert.equal(r.ok, true); assert.equal(r.matchedCount, 4); assert.equal(r.best.index, 3);
assert.equal(r.best.cidr, '10.1.2.0/24'); assert.equal(r.best.prefix, 24); assert.equal(r.best.matchBits, 24);
r = callText('cn_lpm', '10.1.2.3\n192.168.0.0/16 via x\n10.0.0.0/8 via y');
assert.equal(r.ok, true); assert.equal(r.matchedCount, 1); assert.equal(r.best.cidr, '10.0.0.0/8');
r = callText('cn_lpm', '10.1.2.3\n192.168.0.0/16 via x');
assert.equal(r.ok, true); assert.equal(r.matchedCount, 0); assert.equal(r.best, null);
assert.equal(callText('cn_lpm', 'not-an-ip\n10.0.0.0/8 via y').ok, false);

// Routing: 5 nodes, 6 edges; edge 0:0-1 w2, 1:1-2 w2, 2:2-4 w3, 3:0-3 w1, 4:3-4 w10, 5:1-3 w4.
const FLOATS = [0, 1, 2, 1, 2, 2, 2, 4, 3, 0, 3, 1, 3, 4, 10, 1, 3, 4];
function route(algo, src, dst, down, floats) {
  putFloats(floats || FLOATS);
  putTextZ(down || ''); // cn_route reads CN_TEXT up to the first NUL
  e.cn_route(5, 6, algo, src, dst);
  return readJson();
}
for (const algo of [0, 1]) {
  r = route(algo, 0, 4, '');
  assert.equal(r.ok, true); assert.equal(r.algorithmName, algo === 0 ? 'Distance Vector (Bellman-Ford)' : 'Link-State (Dijkstra)');
  assert.deepEqual(r.path, [0, 1, 2, 4]); assert.equal(r.pathCost, 7); assert.equal(r.hops, 3);
  assert.equal(r.reachable, true); assert.equal(r.edges.length, 6); assert.ok(r.edges.every(x => x.up === true));
  if (algo === 0) assert.equal(r.forwarding.length, 20); // every node's full table (n*(n-1))
  else { assert.equal(r.forwarding.length, 4); assert.deepEqual(r.forwarding.map(x => x.dest), [1, 2, 3, 4]); } // source node only assert.equal(r.forwarding[0].nextHop, 1); assert.equal(r.forwarding[0].cost, 2);
  assert.ok(r.notes.length >= 2);
  // Down-link text "2" takes edge 2 (2-4) down → 0→3→4 cost 11.
  r = route(algo, 0, 4, '2');
  assert.equal(r.ok, true); assert.deepEqual(r.path, [0, 3, 4]); assert.equal(r.pathCost, 11); assert.equal(r.hops, 2);
  assert.equal(r.edges[2].up, false); assert.equal(r.edges[3].up, true);
  // Down links "2,3" removes both 2-4 and 0-3 → 0→1→3→4 cost 16.
  r = route(algo, 0, 4, '2,3');
  assert.equal(r.ok, true); assert.deepEqual(r.path, [0, 1, 3, 4]); assert.equal(r.pathCost, 16); assert.equal(r.hops, 3);
  // Down "2,3,5" isolates node 4 completely.
  r = route(algo, 0, 4, '2,3,5');
  assert.equal(r.ok, true); assert.equal(r.reachable, false); assert.deepEqual(r.path, []); assert.equal(r.pathCost, -1); assert.equal(r.hops, 0);
  // Validation.
  assert.equal(route(algo, 0, 9, '').ok, false);
  assert.equal(route(algo, 0, 4, '99').ok, false);
}
// DV converges in rounds, LS settles nodes in non-decreasing distance order.
r = route(0, 0, 4, '');
assert.equal(r.converged, true); assert.ok(r.rounds >= 2); assert.equal(r.steps.length, r.rounds);
assert.ok(r.steps.every(s => Array.isArray(s.tables) && Array.isArray(s.updates)));
assert.equal(r.steps[0].round, 1); assert.ok(r.steps[0].updates.length > 0);
r = route(1, 0, 4, '');
assert.deepEqual(r.settledOrder, [0, 3, 1, 2, 4]); assert.equal(r.steps.length, 5);
assert.deepEqual(r.dist, [0, 2, 4, 1, 7]); assert.deepEqual(r.prev, [-1, 0, 1, 0, 2]);
assert.deepEqual(r.treeEdges, [[0, 3], [0, 1], [1, 2], [2, 4]]);
assert.equal(route(2, 0, 4, '').ok, false);
// Invalid input text (stale bytes after NUL are ignored).
assert.equal(route(0, 0, 4, 'notanumber').ok, false);

// NAT: reset, outbound NAPT (port allocation + reuse), inbound DNAT, drop.
let j = e.cn_nat_reset() ? readJson() : null;
assert.equal(j.ok, true); assert.deepEqual(j.entries, []); assert.equal(j.nextPort, 40001);
// NOTE: signatures are (privHost, privPort, textLen) and (publicPort, textLen) — NOT text-first.
function natOut(host, port, dst) { const n = putText(dst); e.cn_nat_out(host, port, n); return readJson(); }
function natIn(port, src) { const n = putText(src); e.cn_nat_in(port, n); return readJson(); }
r = natOut(0x0a000002, 40000, '8.8.8.8:53');
assert.equal(r.ok, true); assert.equal(r.action, 'out'); assert.equal(r.created, true);
assert.deepEqual(r.private, { host: '10.0.0.2', port: 40000 });
assert.deepEqual(r.public, { ip: '203.0.113.5', port: 40001 });
assert.deepEqual(r.dst, { ip: '8.8.8.8', port: 53 }); assert.equal(r.entries.length, 1);
r = natOut(0x0a000003, 40000, '1.1.1.1:443');
assert.equal(r.created, true); assert.equal(r.public.port, 40002); assert.equal(r.entries.length, 2);
// Same internal socket again reuses the mapping; destination is refreshed.
r = natOut(0x0a000002, 40000, '9.9.9.9:53');
assert.equal(r.created, false); assert.equal(r.public.port, 40001); assert.deepEqual(r.dst, { ip: '9.9.9.9', port: 53 });
assert.equal(r.entries[0].dstIp, '9.9.9.9');
// Inbound reply to the public mapping is DNAT'd back to the private host.
r = natIn(40001, '8.8.8.8:53');
assert.equal(r.ok, true); assert.equal(r.action, 'in'); assert.equal(r.dropped, false); assert.equal(r.internal, true);
assert.deepEqual(r.public, { ip: '203.0.113.5', port: 40001 });
assert.deepEqual(r.private, { host: '10.0.0.2', port: 40000 });
assert.deepEqual(r.src, { ip: '8.8.8.8', port: 53 });
// Unsolicited inbound packet with no mapping is dropped.
r = natIn(40099, '8.8.8.8:53');
assert.equal(r.ok, true); assert.equal(r.action, 'drop'); assert.equal(r.dropped, true); assert.equal(r.internal, false); assert.equal(r.private, null);
// Non-private source/reply host is rejected and invalid targets error.
assert.equal(natOut(0x08080808, 40000, '1.1.1.1:53').ok, false);
assert.equal(natOut(0x0a000002, 40000, 'not-an-ip:53').ok, false);
assert.equal(natIn(40001, 'garbage').ok, false);

console.log('CN network-layer ABI tests passed ✓');
