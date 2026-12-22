/* RustRush — Live packet journey (Systems view).
   Browser-only teaching simulation of one message crossing a network:
   TCP handshake + data segments + ACKs + loss/retransmit + response, or UDP
   datagrams. No real packets leave the page; timings are a slowed-down model. */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const MSS_TCP = 1460;
  const MTU_UDP = 1200;
  const MAX_UNITS = 4;
  const SIM_MS_PER_SEC = 60; // simulated ms per real second at 1x
  const LANE = 9;
  const NAT_NODE = 2;

  /* ---------- topology model ---------- */
  const NODES = [
    { id: 'client', icon: '💻', name: 'Your laptop', short: 'Laptop', role: 'Client app', ip: '192.168.1.42', mac: 'a4:5e:60:c1:2e:07', proc: 1 },
    { id: 'ap', icon: '📶', name: 'Wi-Fi AP', short: 'Wi-Fi AP', role: 'Wireless access point', ip: '192.168.1.2', mac: 'f0:9f:c2:11:aa:20', proc: 1 },
    { id: 'router', icon: '🏠', name: 'Home router', short: 'Router', role: 'NAT gateway', ip: '192.168.1.1', mac: 'b8:27:eb:44:10:9c', proc: 2 },
    { id: 'isp', icon: '🏢', name: 'ISP metro', short: 'ISP metro', role: 'Access + aggregation', ip: '10.24.0.1', mac: '00:1c:73:2a:44:01', proc: 1 },
    { id: 'backbone', icon: '🌐', name: 'Internet backbone', short: 'Backbone', role: 'Long-haul carrier', ip: '198.18.0.1', mac: '00:1c:73:2a:44:02', proc: 1 },
    { id: 'edge', icon: '⚡', name: 'Edge / LB', short: 'Edge / LB', role: 'Load balancer + TLS', ip: '198.51.100.20', mac: '00:1c:73:2a:44:03', proc: 1 },
    { id: 'server', icon: '🖥️', name: 'App server', short: 'Server', role: 'Rust API server', ip: '203.0.113.80', mac: '00:1c:73:2a:44:04', proc: 1 }
  ];
  const LINKS = [
    { name: 'Wi-Fi 6', tech: '802.11ax radio', frame: '802.11 Wi-Fi frame', latency: 5, mbps: 300 },
    { name: 'Ethernet', tech: 'Cat 6 copper', frame: 'Ethernet II frame', latency: 4, mbps: 1000 },
    { name: 'Fibre access', tech: 'GPON fibre', frame: 'Ethernet II frame', latency: 8, mbps: 10000 },
    { name: 'Metro fibre', tech: 'DWDM fibre', frame: 'Ethernet II frame', latency: 18, mbps: 100000 },
    { name: 'Edge peering', tech: '10G fibre', frame: 'Ethernet II frame', latency: 2, mbps: 10000 },
    { name: 'Rack link', tech: '10G DAC', frame: 'Ethernet II frame', latency: 2, mbps: 10000 }
  ];
  const CLIENT_PRIV = NODES[0].ip;
  const CLIENT_PUB = '203.0.113.7';
  const SERVER_IP = NODES[6].ip;

  function pathCost(from, to) {
    let t = 0, n = from;
    const dir = to > from ? 1 : -1;
    while (n !== to) {
      const link = dir === 1 ? n : n - 1;
      t += LINKS[link].latency;
      n += dir;
      t += NODES[n].proc;
    }
    return t;
  }
  const MODEL_RTT = pathCost(0, 6) + 0.4 + pathCost(6, 0);

  const SCENARIO_LABEL = { clean: 'clean network', loss: 'packet loss', congested: 'congested link' };

  /* ---------- discrete-event simulation builder ---------- */
  function buildSimulation(opts) {
    const proto = opts.proto;
    const scenario = opts.scenario;
    let orderSeq = 0;
    const pending = [];
    const sim = {
      proto, scenario, packets: [], events: [], now: 0, endTime: 0, finishTime: 0, duration: 0,
      retransmits: 0, lost: 0, rtt: MODEL_RTT, capped: false, originalBytes: 0, bytes: 0, units: 0,
      unitLabel: proto === 'tcp' ? 'segment' : 'datagram', doneTitle: 'Complete', rto: 0
    };
    const at = (time, fn) => { pending.push({ time, order: orderSeq++, fn }); };
    const log = (time, kind, title, detail, packetId) => {
      sim.events.push({ time, kind, title, detail, packetId: packetId == null ? null : packetId, order: orderSeq++ });
    };

    /* payload → MSS-sized units */
    const enc = new TextEncoder();
    let allBytes = enc.encode(opts.payload);
    if (!allBytes.length) allBytes = enc.encode('(empty message)');
    const unitSize = proto === 'tcp' ? MSS_TCP : MTU_UDP;
    const limit = unitSize * MAX_UNITS;
    let bytes = allBytes;
    if (bytes.length > limit) {
      bytes = bytes.slice(0, limit);
      sim.capped = true;
      sim.originalBytes = allBytes.length;
    }
    sim.bytes = bytes.length;
    const units = [];
    for (let off = 0; off < bytes.length; off += unitSize) {
      const chunk = bytes.slice(off, Math.min(bytes.length, off + unitSize));
      units.push({ index: units.length, offset: off, len: chunk.length, preview: previewChunk(chunk) });
    }
    sim.units = units.length;

    function previewChunk(chunk) {
      let s = '';
      try { s = new TextDecoder().decode(chunk.slice(0, 64)); } catch (_) { s = ''; }
      if (!s) return chunk.length + ' bytes';
      return s + (chunk.length > 64 ? '…' : '');
    }

    let pktCounter = 0;
    function sendPacket(meta) {
      const from = meta.from, to = meta.to;
      const dir = to > from ? 1 : -1;
      const pkt = Object.assign({
        id: ++pktCounter, from, to, direction: dir === 1 ? 'fwd' : 'rev', legs: [],
        dropped: false, dropTime: null, dropLink: null, retransmit: false, queue: null, dup: false, arrived: false
      }, meta);
      pkt.proto = meta.proto || sim.proto;
      pkt.t0 = sim.now;
      let t = sim.now, n = from, dropped = false;
      for (let guard = 0; n !== to && guard < 20; guard++) {
        const linkIdx = dir === 1 ? n : n - 1;
        const link = LINKS[linkIdx];
        const q = pkt.queue && pkt.queue[linkIdx] ? pkt.queue[linkIdx] : 0;
        if (q > 0) {
          pkt.legs.push({ type: 'queue', link: linkIdx, node: n, start: t, end: t + q, ms: q });
          log(t, 'queue', 'Queued before ' + link.name, '+' + q + ' ms waiting behind other packets at ' + NODES[n].short, pkt.id);
          t += q;
        }
        if (!dropped && meta.dropLink === linkIdx) {
          const dropAt = t + link.latency * 0.55;
          pkt.legs.push({ type: 'link', link: linkIdx, from: n, to: n + dir, start: t, end: dropAt, dropped: true });
          pkt.dropped = true; pkt.dropTime = dropAt; pkt.dropLink = linkIdx;
          log(dropAt, 'drop', pkt.label + ' dropped', 'Lost mid-way across ' + link.name + ' (' + NODES[from].short + ' → ' + NODES[to].short + ')', pkt.id);
          sim.lost += 1;
          dropped = true;
          break;
        }
        pkt.legs.push({ type: 'link', link: linkIdx, from: n, to: n + dir, start: t, end: t + link.latency });
        t += link.latency;
        n += dir;
        const proc = NODES[n].proc;
        pkt.legs.push({ type: 'node', node: n, start: t, end: t + proc, arrivedVia: linkIdx, final: n === to });
        t += proc;
      }
      pkt.t1 = dropped ? pkt.dropTime : t;
      pkt.arrived = !dropped;
      sim.packets.push(pkt);
      return pkt;
    }

    /* ---------- TCP ---------- */
    function tcpFlow() {
      const dropSegIndex = Math.min(1, units.length - 1);
      const state = units.map(u => Object.assign({}, u, { acked: false, droppedOnce: false, retxScheduled: false, lastPktId: null }));
      const received = new Map();
      let contiguous = 0;
      let responded = false;
      const RTO = Math.round(MODEL_RTT + 4);
      sim.rto = RTO;

      at(1, () => {
        const syn = sendPacket({ from: 0, to: 6, label: 'SYN', kind: 'hs', flags: 'SYN', seq: 0, ack: 0, bytes: 0, wireLen: 60, appText: '', payloadDesc: '—' });
        log(syn.t0, 'hs', 'SYN sent', 'Client asks to open a connection · seq=0 · 60 B header', syn.id);
        at(syn.t1, () => {
          log(syn.t1, 'hs', 'SYN reached server', 'Server received the connection request', syn.id);
          at(sim.now + 0.4, () => {
            const synack = sendPacket({ from: 6, to: 0, label: 'SYN-ACK', kind: 'hs', flags: 'SYN ACK', seq: 0, ack: 1, bytes: 0, wireLen: 60, appText: '', payloadDesc: '—' });
            log(synack.t0, 'hs', 'SYN-ACK sent', 'Server agrees and acknowledges · seq=0 · ack=1', synack.id);
            sim.rtt = synack.t1 - syn.t0;
            at(synack.t1, () => {
              log(synack.t1, 'hs', 'SYN-ACK reached client', 'Connection accepted — measured model RTT ' + Math.round(sim.rtt) + ' ms', synack.id);
              at(sim.now + 0.4, () => {
                const ack = sendPacket({ from: 0, to: 6, label: 'ACK', kind: 'ack', flags: 'ACK', seq: 1, ack: 1, bytes: 0, wireLen: 52, appText: '', payloadDesc: '—' });
                log(ack.t0, 'ack', 'ACK sent — handshake complete', 'Connection open · client starts sending data', ack.id);
                at(ack.t1, () => {
                  log(ack.t1, 'ack', 'Handshake complete', 'Server received ACK — waiting for data', ack.id);
                  at(sim.now + 0.6, startData);
                });
              });
            });
          });
        });
      });

      function startData() {
        const dataStart = sim.now;
        state.forEach((seg, i) => at(dataStart + i * 10, () => sendSegment(seg, false)));
      }

      function sendSegment(seg, isRetx) {
        const dropLink = (!isRetx && scenario === 'loss' && seg.index === dropSegIndex && !seg.droppedOnce) ? 3 : null;
        if (dropLink === 3) seg.droppedOnce = true;
        const q = scenario === 'congested' ? { 3: 12 + (seg.index % 4) * 8 } : null;
        const numLabel = units.length > 1 ? ' ' + (seg.index + 1) + '/' + units.length : '';
        const label = (isRetx ? 'RETX' : 'DATA') + numLabel;
        const pkt = sendPacket({
          from: 0, to: 6, label, kind: isRetx ? 'retx' : 'data', flags: 'PSH ACK', seq: 1 + seg.offset, ack: 1,
          bytes: seg.len, wireLen: 40 + seg.len + 14, appText: '', payloadDesc: seg.preview,
          segIndex: seg.index, dropLink, queue: q, retransmit: isRetx, retxOf: isRetx ? seg.lastPktId : null
        });
        seg.lastPktId = pkt.id;
        if (isRetx) {
          sim.retransmits += 1;
          log(pkt.t0, 'retx', 'RTO timeout — retransmitting segment ' + (seg.index + 1), 'No ACK after ' + RTO + ' ms; client sends seq ' + pkt.seq + ' again', pkt.id);
        } else {
          log(pkt.t0, 'data', label + ' sent', 'seq=' + pkt.seq + ' · ' + seg.len + ' B payload · MSS ' + MSS_TCP + ' B', pkt.id);
        }
        if (!pkt.dropped) at(pkt.t1, () => serverReceive(seg, pkt));
        at(pkt.t0 + RTO, () => {
          if (isRetx || seg.retxScheduled) return;
          const oldest = state.find(s => !s.acked);
          if (oldest !== seg) return;
          seg.retxScheduled = true;
          sendSegment(seg, true);
        });
      }

      function serverReceive(seg, pkt) {
        if (pkt.retransmit) log(pkt.t1, 'retx', pkt.label + ' arrived at server', 'seq=' + pkt.seq + ' retransmitted segment fills the gap (' + seg.len + ' B)', pkt.id);
        else log(pkt.t1, 'data', pkt.label + ' arrived at server', 'seq=' + pkt.seq + ' · ' + seg.len + ' B received and buffered', pkt.id);
        const prevContiguous = contiguous;
        received.set(seg.offset, seg.len);
        while (received.has(contiguous)) contiguous += received.get(contiguous);
        const dup = contiguous === prevContiguous;
        const ackNum = 1 + contiguous;
        at(sim.now + 0.5, () => {
          const ackPkt = sendPacket({ from: 6, to: 0, label: 'ACK', kind: 'ack', flags: 'ACK', seq: 1, ack: ackNum, dup, bytes: 0, wireLen: 52, appText: '', payloadDesc: '—' });
          if (dup) log(ackPkt.t0, 'ack', 'Duplicate ACK ' + ackNum, 'Still missing the next segment — ACK repeats bytes up to ' + contiguous + ' B', ackPkt.id);
          else log(ackPkt.t0, 'ack', 'ACK ' + ackNum + ' sent', 'Server acknowledges ' + contiguous + ' of ' + bytes.length + ' B', ackPkt.id);
          at(ackPkt.t1, () => {
            log(ackPkt.t1, 'ack', 'ACK ' + ackNum + ' reached client', dup ? 'Duplicate acknowledgement for ' + (ackNum - 1) + ' B — client waits for its retransmit timer' : 'Cumulative ACK: ' + (ackNum - 1) + ' of ' + bytes.length + ' B acknowledged', ackPkt.id);
            for (const s of state) if (!s.acked && (ackNum - 1) >= s.offset + s.len) s.acked = true;
          });
        });
        if (contiguous === bytes.length && !responded) {
          responded = true;
          at(sim.now + 1.2, sendResponse);
        }
      }

      function sendResponse() {
        const body = 'HTTP/1.1 200 OK · ' + bytes.length + ' B received' + (sim.retransmits ? ' (' + sim.retransmits + ' retransmit' + (sim.retransmits > 1 ? 's' : '') + ')' : '');
        const respBytes = enc.encode(body).length;
        const q = scenario === 'congested' ? { 3: 10 } : null;
        const pkt = sendPacket({
          from: 6, to: 0, label: '200 OK', kind: 'resp', flags: 'PSH ACK', seq: 1, ack: 1 + bytes.length,
          bytes: respBytes, wireLen: 40 + respBytes + 14, appText: body, payloadDesc: body, queue: q
        });
        log(pkt.t0, 'resp', '200 OK sent', 'Server reply: ' + body, pkt.id);
        at(pkt.t1, () => {
          log(pkt.t1, 'resp', '200 OK reached client', 'Response received — ' + respBytes + ' B', pkt.id);
          at(sim.now + 0.4, () => {
            const fin = sendPacket({ from: 0, to: 6, label: 'ACK', kind: 'finack', flags: 'ACK', seq: 1 + bytes.length, ack: 1 + respBytes, bytes: 0, wireLen: 52, appText: '', payloadDesc: '—' });
            log(fin.t0, 'ack', 'Final ACK sent', 'Client confirms the response; exchange complete', fin.id);
            at(fin.t1, () => {
              log(fin.t1, 'ack', 'Final ACK reached server', 'Both sides are done — the connection can stay open or close', fin.id);
              const endT = fin.t1 + 2;
              sim.finishTime = endT;
              log(endT, 'done', 'Transfer complete ✓', 'TCP · ' + bytes.length + ' B in ' + units.length + ' segment' + (units.length > 1 ? 's' : '') + ' · ' + sim.retransmits + ' retransmit' + (sim.retransmits === 1 ? '' : 's'), null);
            });
          });
        });
      }
    }

    /* ---------- UDP ---------- */
    function udpFlow() {
      const dropDgIndex = Math.min(1, units.length - 1);
      const receivedSet = new Set();
      const startAt = 1, gap = 8;
      const deadline = startAt + (units.length - 1) * gap + pathCost(0, 6) + 6;
      units.forEach((u, i) => {
        at(startAt + i * gap, () => {
          const dropLink = scenario === 'loss' && i === dropDgIndex ? 3 : null;
          const q = scenario === 'congested' ? { 3: 12 + (i % 4) * 8 } : null;
          const numLabel = units.length > 1 ? ' ' + (i + 1) + '/' + units.length : '';
          const label = 'UDP' + numLabel;
          const pkt = sendPacket({
            from: 0, to: 6, label, kind: 'data', flags: '—', seq: null, ack: null, bytes: u.len,
            wireLen: 8 + u.len + 20 + 14, appText: '', payloadDesc: u.preview, segIndex: i, dropLink, queue: q
          });
          log(pkt.t0, 'data', label + ' sent', u.len + ' B datagram · no handshake, no ACK, no retransmit', pkt.id);
          if (!pkt.dropped) {
            at(pkt.t1, () => {
              receivedSet.add(i);
              log(pkt.t1, 'data', label + ' arrived at server', u.len + ' B datagram received (' + receivedSet.size + '/' + units.length + ')', pkt.id);
            });
          }
        });
      });
      at(deadline, () => {
        if (receivedSet.size === units.length) {
          const body = 'HTTP/1.1 200 OK · ' + units.length + ' datagram' + (units.length > 1 ? 's' : '') + ' received';
          const respBytes = enc.encode(body).length;
          const q = scenario === 'congested' ? { 3: 10 } : null;
          const pkt = sendPacket({ from: 6, to: 0, label: '200 OK', kind: 'resp', flags: '—', seq: null, ack: null, bytes: respBytes, wireLen: 8 + respBytes + 20 + 14, appText: body, payloadDesc: body, queue: q });
          log(pkt.t0, 'resp', '200 OK sent', 'Server reply: ' + body, pkt.id);
          at(pkt.t1, () => {
            log(pkt.t1, 'resp', '200 OK reached client', 'Response received — ' + respBytes + ' B', pkt.id);
            const endT = pkt.t1 + 1;
            sim.finishTime = endT;
            log(endT, 'done', 'Transfer complete ✓', 'UDP · ' + bytes.length + ' B in ' + units.length + ' datagram' + (units.length > 1 ? 's' : '') + ' · no ACKs needed', null);
          });
        } else if (receivedSet.size === 0) {
          const endT = deadline + 34;
          sim.finishTime = endT;
          log(endT, 'done', 'Message lost — UDP does not retransmit', 'All ' + units.length + ' datagram' + (units.length > 1 ? 's were' : ' was') + ' lost on the wire; UDP has no ACK, timeout or retransmission', null);
        } else {
          const missing = [];
          units.forEach((u, i) => { if (!receivedSet.has(i)) missing.push(u.index + 1); });
          const body = 'HTTP/1.1 400 Incomplete · missing datagram' + (missing.length > 1 ? 's ' : ' ') + missing.join(', ');
          const respBytes = enc.encode(body).length;
          const q = scenario === 'congested' ? { 3: 10 } : null;
          log(deadline, 'info', 'Server app sees a gap', receivedSet.size + '/' + units.length + ' datagrams arrived — missing ' + missing.join(', '), null);
          const pkt = sendPacket({ from: 6, to: 0, label: '400 ERR', kind: 'resp', flags: '—', seq: null, ack: null, bytes: respBytes, wireLen: 8 + respBytes + 20 + 14, appText: body, payloadDesc: body, queue: q });
          log(pkt.t0, 'resp', '400 Incomplete sent', 'Server reply: ' + body, pkt.id);
          at(pkt.t1, () => {
            log(pkt.t1, 'resp', '400 Incomplete reached client', 'Client sees the reply — ' + respBytes + ' B; UDP will not resend the missing datagram', pkt.id);
            const endT = pkt.t1 + 1;
            sim.finishTime = endT;
            log(endT, 'done', 'Finished with loss', 'UDP · ' + receivedSet.size + '/' + units.length + ' datagrams delivered · 1 lost, no retransmit', null);
          });
        }
      });
    }

    if (proto === 'tcp') tcpFlow(); else udpFlow();

    /* run the discrete-event queue */
    let guard = 0;
    while (pending.length && guard++ < 4000) {
      let best = 0;
      for (let i = 1; i < pending.length; i++) {
        const a = pending[i], b = pending[best];
        if (a.time < b.time - 1e-6 || (Math.abs(a.time - b.time) <= 1e-6 && a.order < b.order)) best = i;
      }
      const item = pending.splice(best, 1)[0];
      sim.now = item.time;
      item.fn();
    }

    sim.events.sort((a, b) => (a.time - b.time) || (a.order - b.order));
    sim.packets.sort((a, b) => (a.t0 - b.t0) || (a.id - b.id));
    const doneEv = sim.events.slice().reverse().find(e => e.kind === 'done');
    if (doneEv) sim.doneTitle = doneEv.title;
    let maxT = sim.finishTime || 0;
    for (const p of sim.packets) if (p.t1 > maxT) maxT = p.t1;
    for (const e of sim.events) if (e.time > maxT) maxT = e.time;
    if (!sim.finishTime) sim.finishTime = maxT;
    sim.duration = maxT + 35;
    return sim;
  }

  /* ---------- state + DOM refs ---------- */
  let booted = false;
  let els = null;
  let ctx = null;
  let layout = null;
  let palette = null;
  let netRaf = 0;
  let ro = null;

  const state = {
    sim: null, t: 0, state: 'idle', speed: 1, proto: 'tcp', scenario: 'clean',
    selectedId: null, followLive: true, revealed: 0, lastTs: 0, inspectorSig: ''
  };

  const LAYER_DEFS = [
    { key: 'l7', tag: 'L7', name: 'Application', hint: 'HTTP message' },
    { key: 'l4', tag: 'L4', name: 'Transport', hint: 'TCP / UDP segment' },
    { key: 'l3', tag: 'L3', name: 'Network', hint: 'IPv4 packet' },
    { key: 'l2', tag: 'L2', name: 'Link', hint: 'frame + MAC' },
    { key: 'l1', tag: 'L1', name: 'Physical', hint: 'radio / fibre' }
  ];
  const METRIC_DEFS = [
    { key: 'payload', label: 'Payload' },
    { key: 'proto', label: 'Protocol' },
    { key: 'rtt', label: 'Model RTT' },
    { key: 'retx', label: 'Retransmits' },
    { key: 'lost', label: 'Lost on wire' }
  ];
  const EVENT_KIND_CLASS = {
    hs: 'k-hs', data: 'k-data', ack: 'k-ack', resp: 'k-resp', retx: 'k-retx', drop: 'k-drop',
    queue: 'k-queue', info: 'k-info', done: 'k-done'
  };
  const metricEls = {};

  function isReduced() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('rr-reduced');
  }
  function isShown() {
    const el = $('sys-network');
    return !!el && el.offsetParent !== null;
  }
  function isSystemsShown() {
    const v = $('view-systems');
    return !!v && v.classList.contains('active');
  }

  /* ---------- palette ---------- */
  function readPalette() {
    const cs = getComputedStyle(document.body);
    const v = n => cs.getPropertyValue(n).trim();
    return {
      ink: v('--rr-ink') || '#1C120C',
      muted: v('--rr-muted') || '#6D5A4D',
      faint: v('--rr-faint') || '#A08A79',
      line: v('--rr-line') || 'rgba(44,27,16,.12)',
      lineStrong: v('--rr-line-strong') || 'rgba(44,27,16,.22)',
      panel: v('--rr-panel-solid') || '#FFFCF7',
      panel2: v('--rr-panel-2') || '#FFF3E8',
      night: document.body.classList.contains('night')
    };
  }

  function pktColor(pkt, p) {
    switch (pkt.kind) {
      case 'hs': return p.night ? '#38BDF8' : '#0284C7';
      case 'data': return p.night ? '#FF8A4C' : '#EA580C';
      case 'ack': case 'finack': return p.night ? '#2DD4BF' : '#0D9488';
      case 'resp': return p.night ? '#B794F4' : '#7C3AED';
      case 'retx': return p.night ? '#FB7185' : '#DC2626';
      default: return p.night ? '#FF8A4C' : '#EA580C';
    }
  }
  function hexA(hex, a) {
    if (!hex || hex[0] !== '#') return hex || 'rgba(0,0,0,' + a + ')';
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }

  /* ---------- responsive topology layout + canvas sizing ---------- */
  function computeLayout(w, h, narrow) {
    const nodes = [];
    if (!narrow) {
      const padX = Math.max(52, Math.min(68, w * 0.055));
      const cy = h * 0.52;
      for (let i = 0; i < NODES.length; i++) nodes.push({ x: padX + (w - padX * 2) * (i / (NODES.length - 1)), y: cy });
    } else {
      const padX = Math.max(26, w * 0.1);
      const colW = (w - padX * 2) / 3;
      const topY = h * 0.27;
      const botY = h * 0.76;
      for (let i = 0; i < NODES.length; i++) {
        if (i <= 3) nodes.push({ x: padX + colW * i, y: topY });
        else nodes.push({ x: padX + colW * (6 - i), y: botY });
      }
    }
    return { w, h, narrow, tiny: w < 300, nodes };
  }

  function resizeCanvas() {
    if (!booted || !els.canvasBox) return;
    const w = els.canvasBox.clientWidth;
    if (!w) return;
    const narrow = w < 700;
    const cssW = Math.round(w);
    const cssH = narrow ? 380 : 340;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.round(cssW * dpr), bh = Math.round(cssH * dpr);
    if (els.canvas.width !== bw || els.canvas.height !== bh) {
      els.canvas.width = bw; els.canvas.height = bh;
      els.canvas.style.width = cssW + 'px';
      els.canvas.style.height = cssH + 'px';
    }
    layout = computeLayout(cssW, cssH, narrow);
    ctx = els.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    refreshPalette();
    draw();
  }
  function refreshPalette() { palette = readPalette(); }

  /* ---------- packet position at a given sim time ---------- */
  function linkPoint(linkIdx, direction, frac) {
    const A = layout.nodes[linkIdx], B = layout.nodes[linkIdx + 1];
    const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const side = direction === 'fwd' ? -1 : 1;
    const prog = direction === 'fwd' ? frac : 1 - frac;
    return { x: A.x + dx * prog + nx * LANE * side, y: A.y + dy * prog + ny * LANE * side };
  }

  function packetPos(pkt, t) {
    if (!layout || !pkt.legs.length) return null;
    let leg = null;
    for (const L of pkt.legs) {
      if (t >= L.start - 1e-6 && t <= L.end + 1e-6) { leg = L; break; }
    }
    if (!leg) return null;
    if (leg.type === 'link') {
      const dur = leg.end - leg.start;
      const f = dur > 0 ? Math.max(0, Math.min(1, (t - leg.start) / dur)) : 1;
      const pt = linkPoint(leg.link, pkt.direction, f * (leg.dropped ? 0.55 : 1));
      return { x: pt.x, y: pt.y, leg };
    }
    if (leg.type === 'queue') {
      const pt = linkPoint(leg.link, pkt.direction, pkt.direction === 'fwd' ? 0.16 : 0.84);
      return { x: pt.x, y: pt.y, leg };
    }
    if (leg.type === 'node') {
      const via = leg.arrivedVia == null ? 0 : leg.arrivedVia;
      const pt = linkPoint(via, pkt.direction, pkt.direction === 'fwd' ? 0.95 : 0.05);
      return { x: pt.x, y: pt.y, leg };
    }
    return null;
  }

  /* ---------- canvas drawing ---------- */
  function draw() {
    if (!ctx || !layout || !palette) return;
    const p = palette, w = layout.w, h = layout.h, narrow = layout.narrow;
    const sim = state.sim, t = state.t;
    ctx.clearRect(0, 0, w, h);

    /* dotted backdrop */
    ctx.fillStyle = p.night ? 'rgba(148,190,255,.07)' : 'rgba(44,27,16,.07)';
    for (let y = 14; y < h; y += 26) for (let x = 14; x < w; x += 26) ctx.fillRect(x, y, 1.4, 1.4);

    /* packets active right now */
    const active = [];
    if (sim) {
      for (const pkt of sim.packets) {
        const pos = packetPos(pkt, t);
        if (pos) active.push({ pkt, pos });
      }
    }
    const linkActive = new Map();
    const nodeActive = new Map();
    for (const { pkt, pos } of active) {
      const col = pktColor(pkt, p);
      const leg = pos.leg;
      if (leg.type === 'link') linkActive.set(leg.link, col);
      else if (leg.type === 'queue') { linkActive.set(leg.link, '#F59E0B'); nodeActive.set(leg.node, '#F59E0B'); }
      else if (leg.type === 'node') nodeActive.set(leg.node, col);
    }
    if (sim) {
      for (const pkt of sim.packets) {
        if (!pkt.dropped && pkt.arrived) {
          const age = t - pkt.t1;
          if (age >= 0 && age < 16) nodeActive.set(pkt.to, pktColor(pkt, p));
        }
      }
    }

    /* links */
    for (let i = 0; i < LINKS.length; i++) {
      const A = layout.nodes[i], B = layout.nodes[i + 1];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = p.night ? 'rgba(148,190,255,.10)' : 'rgba(44,27,16,.075)';
      ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      const colActive = linkActive.get(i);
      if (colActive) {
        ctx.strokeStyle = hexA(colActive, p.night ? 0.24 : 0.16);
        ctx.lineWidth = 20;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
      const dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      ctx.strokeStyle = p.night ? 'rgba(148,190,255,.18)' : 'rgba(44,27,16,.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(A.x + nx * LANE * side, A.y + ny * LANE * side);
        ctx.lineTo(B.x + nx * LANE * side, B.y + ny * LANE * side);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    /* link label chips */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < LINKS.length; i++) {
      const L = LINKS[i];
      const A = layout.nodes[i], B = layout.nodes[i + 1];
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      const horizontal = Math.abs(B.x - A.x) >= Math.abs(B.y - A.y);
      const yOff = narrow ? [32, 54] : [40, 62];
      let lx = mx, ly = my;
      if (horizontal) ly = my - yOff[i % 2];
      else lx = mx - (narrow ? 46 : 66);
      const congested = i === 3 && sim && sim.scenario === 'congested';
      const rate = narrow
        ? (L.mbps >= 1000 ? (L.mbps / 1000) + 'G' : L.mbps + 'M')
        : (L.mbps >= 1000 ? (L.mbps / 1000) + ' Gbps' : L.mbps + ' Mbps');
      const txt = narrow
        ? (L.latency + ' ms · ' + rate)
        : (L.latency + ' ms · ' + rate + (congested ? ' · queue' : ''));
      ctx.font = '600 ' + (narrow ? 8.5 : 9.5) + 'px "JetBrains Mono", ui-monospace, monospace';
      const chipW = ctx.measureText(txt).width + (narrow ? 12 : 14), chipH = narrow ? 17 : 19;
      lx = Math.max(chipW / 2 + 3, Math.min(w - chipW / 2 - 3, lx));
      ly = Math.max(chipH / 2 + 3, Math.min(h - chipH / 2 - 3, ly));
      roundRectPath(lx - chipW / 2, ly - chipH / 2, chipW, chipH, 9);
      ctx.fillStyle = p.night ? 'rgba(15,29,49,.94)' : 'rgba(255,252,247,.94)';
      ctx.fill();
      ctx.strokeStyle = congested ? 'rgba(245,158,11,.6)' : p.line;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = congested ? (p.night ? '#FCD34D' : '#B45309') : p.muted;
      ctx.fillText(txt, lx, ly + 0.5);
    }

    /* nodes */
    for (let i = 0; i < NODES.length; i++) drawNode(i, nodeActive.get(i), p, narrow);

    /* packets (selected drawn last) */
    const sorted = active.slice().sort((a, b) => {
      const sa = (!state.followLive && a.pkt.id === state.selectedId) ? 1 : 0;
      const sb = (!state.followLive && b.pkt.id === state.selectedId) ? 1 : 0;
      return sa - sb;
    });
    for (const item of sorted) drawPacket(item.pkt, item.pos, p, narrow);

    /* drop bursts */
    if (sim) {
      for (const pkt of sim.packets) {
        if (!pkt.dropped) continue;
        const age = t - pkt.dropTime;
        if (age < 0 || age > 52) continue;
        const dropLeg = pkt.legs.find(L => L.dropped);
        if (!dropLeg) continue;
        const pt = linkPoint(dropLeg.link, pkt.direction, 0.55);
        const pos = { x: Math.max(26, Math.min(w - 26, pt.x)), y: pt.y };
        const a = 1 - age / 52;
        ctx.save();
        ctx.strokeStyle = 'rgba(225,29,72,' + (0.65 * a) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pos.x, pos.y, 10 + age * 0.55, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(225,29,72,' + a + ')';
        ctx.lineWidth = 3; ctx.lineCap = 'round';
        const r = 6;
        ctx.beginPath();
        ctx.moveTo(pos.x - r, pos.y - r); ctx.lineTo(pos.x + r, pos.y + r);
        ctx.moveTo(pos.x + r, pos.y - r); ctx.lineTo(pos.x - r, pos.y + r);
        ctx.stroke();
        ctx.globalAlpha = a;
        ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const txt = 'DROPPED';
        const tw = ctx.measureText(txt).width + 12;
        const ly = Math.max(12, pos.y - 24);
        roundRectPath(pos.x - tw / 2, ly - 8, tw, 16, 8);
        ctx.fillStyle = p.night ? '#4C0519' : '#FFE4E6'; ctx.fill();
        ctx.strokeStyle = 'rgba(225,29,72,.6)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = p.night ? '#FDA4AF' : '#9F1239';
        ctx.fillText(txt, pos.x, ly + 0.5);
        ctx.restore();
      }
    }
  }

  function drawNode(i, activeCol, p, narrow) {
    const n = layout.nodes[i], N = NODES[i];
    const tiny = !!layout.tiny;
    const R = tiny ? 17 : (narrow ? 19 : 23);
    ctx.save();
    if (activeCol) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, R + 6 + 1.5 * Math.sin(state.t * 0.35), 0, Math.PI * 2);
      ctx.fillStyle = hexA(activeCol, 0.18); ctx.fill();
      ctx.strokeStyle = hexA(activeCol, 0.75); ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(n.x, n.y, R, 0, Math.PI * 2);
    ctx.fillStyle = p.panel; ctx.fill();
    ctx.strokeStyle = activeCol || p.lineStrong; ctx.lineWidth = activeCol ? 2 : 1.2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = (tiny ? 15 : (narrow ? 17 : 19)) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
    ctx.fillText(N.icon, n.x, n.y + 1);
    ctx.font = '700 ' + (tiny ? 9.5 : (narrow ? 10.5 : 11.5)) + 'px Inter, "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = activeCol || p.ink;
    ctx.fillText(narrow ? N.short : N.name, n.x, n.y + R + (tiny ? 13 : (narrow ? 15 : 17)));
    if (!narrow) {
      ctx.font = '500 9.5px Inter, "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = p.muted;
      ctx.fillText(N.role, n.x, n.y + R + 31);
    }
    ctx.restore();
  }

  function drawPacket(pkt, pos, p, narrow) {
    const col = pktColor(pkt, p);
    const tiny = !!layout.tiny;
    const fs = tiny ? 8.5 : (narrow ? 9.5 : 10.5);
    ctx.save();
    ctx.font = '700 ' + fs + 'px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = pkt.label;
    const tw = ctx.measureText(label).width;
    const capW = Math.max(30, tw + (tiny ? 11 : 16)), capH = tiny ? 18 : (narrow ? 20 : 22);
    const x = Math.max(capW / 2 + 4, Math.min(layout.w - capW / 2 - 4, pos.x));
    const y = pos.y;
    ctx.shadowColor = hexA(col, 0.55);
    ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
    roundRectPath(x - capW / 2, y - capH / 2, capW, capH, capH / 2);
    ctx.fillStyle = col; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (!state.followLive && pkt.id === state.selectedId) {
      roundRectPath(x - capW / 2 - 2.5, y - capH / 2 - 2.5, capW + 5, capH + 5, capH / 2 + 2.5);
      ctx.strokeStyle = p.night ? '#FFFFFF' : '#1C120C'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.fillStyle = p.night ? '#08111F' : '#FFFFFF';
    ctx.fillText(label, x, y + 0.5);
    if (pos.leg && pos.leg.type === 'queue') {
      const qt = '+' + pos.leg.ms + ' ms queue';
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      const qw = ctx.measureText(qt).width + 12;
      const qy = Math.max(13, y - capH / 2 - 14);
      roundRectPath(x - qw / 2, qy - 8, qw, 16, 8);
      ctx.fillStyle = p.night ? '#3B2A08' : '#FEF3C7'; ctx.fill();
      ctx.strokeStyle = 'rgba(245,158,11,.6)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = p.night ? '#FCD34D' : '#92400E';
      ctx.fillText(qt, x, qy + 0.5);
    }
    ctx.restore();
  }

  /* ---------- inspector descriptions ---------- */
  function hopContext(pkt, t) {
    const legs = pkt.legs;
    if (!legs.length) return null;
    let leg = null;
    for (const L of legs) if (t >= L.start - 1e-6 && t <= L.end + 1e-6) { leg = L; break; }
    if (!leg) leg = t < pkt.t0 ? legs[0] : legs[legs.length - 1];
    let linkIdx;
    if (leg.type === 'link' || leg.type === 'queue') linkIdx = leg.link;
    else linkIdx = leg.arrivedVia == null ? (pkt.direction === 'fwd' ? 0 : 5) : leg.arrivedVia;
    return { leg, linkIdx };
  }

  function natState(pkt, leg) {
    if (pkt.direction === 'fwd') {
      if (leg.type === 'node' && leg.node === NAT_NODE) return 'rewriting';
      if ((leg.type === 'link' || leg.type === 'queue') && leg.link < 2) return 'private';
      if (leg.type === 'node' && leg.node < NAT_NODE) return 'private';
      return 'public';
    }
    if (leg.type === 'node' && leg.node === NAT_NODE) return 'rewriting';
    if ((leg.type === 'link' || leg.type === 'queue') && leg.link > 1) return 'public';
    if (leg.type === 'node' && leg.node > NAT_NODE) return 'public';
    return 'private';
  }

  function l4Text(pkt, sim) {
    if (pkt.proto === 'udp') {
      const sport = pkt.direction === 'fwd' ? 51824 : 443;
      const dport = pkt.direction === 'fwd' ? 443 : 51824;
      return 'UDP · src port ' + sport + ' → dst port ' + dport + ' · ' + pkt.bytes + ' B payload · 8 B header · no handshake, no ACK, no retransmit';
    }
    if (pkt.kind === 'hs') {
      if (pkt.label === 'SYN') return 'TCP · flags SYN · seq=0 · ack=0 · options MSS ' + MSS_TCP + ' B · 60 B header · 0 B payload';
      return 'TCP · flags SYN+ACK · seq=0 · ack=1 · options MSS ' + MSS_TCP + ' B · 60 B header · 0 B payload';
    }
    if (pkt.kind === 'ack' || pkt.kind === 'finack') {
      let s = 'TCP · flags ACK · seq=' + pkt.seq + ' · ack=' + pkt.ack;
      if (pkt.kind === 'finack') s += ' · acknowledges the ' + (pkt.ack - 1) + ' B response';
      else if (pkt.ack === 1) s += ' · handshake acknowledgement';
      else if (pkt.dup) s += ' · duplicate ACK (still expecting byte ' + pkt.ack + ')';
      else s += ' · acknowledges ' + Math.min(pkt.ack - 1, sim.bytes) + ' of ' + sim.bytes + ' B';
      return s + ' · 52 B header · 0 B payload';
    }
    if (pkt.kind === 'data') return 'TCP · flags PSH+ACK · seq=' + pkt.seq + ' · ack=1 · payload ' + pkt.bytes + ' B · 20 B header · MSS ' + MSS_TCP + ' B';
    if (pkt.kind === 'retx') return 'TCP · flags PSH+ACK · seq=' + pkt.seq + ' · payload ' + pkt.bytes + ' B · retransmission (same sequence number as the lost segment)';
    if (pkt.kind === 'resp') return 'TCP · flags PSH+ACK · seq=' + pkt.seq + ' · ack=' + pkt.ack + ' · payload ' + pkt.bytes + ' B · 20 B header';
    return 'TCP · —';
  }

  function describePacket(pkt, t, sim) {
    const hc = hopContext(pkt, t);
    const linkIdx = hc ? hc.linkIdx : 0;
    const leg = hc ? hc.leg : null;
    const L = LINKS[linkIdx];
    const nat = leg ? natState(pkt, leg) : 'private';
    const protoName = pkt.proto === 'tcp' ? 'TCP' : 'UDP';
    const dirTxt = pkt.direction === 'fwd' ? 'client → server' : 'server → client';
    let statusTxt;
    if (t < pkt.t0 - 1e-6) statusTxt = 'scheduled';
    else if (pkt.dropped) statusTxt = t >= pkt.dropTime ? 'dropped at +' + Math.round(pkt.dropTime) + ' ms' : 'in flight';
    else if (t >= pkt.t1) statusTxt = 'arrived at +' + Math.round(pkt.t1) + ' ms';
    else statusTxt = 'in flight';
    const meta = 'Packet #' + pkt.id + ' · ' + pkt.label + ' · ' + dirTxt + ' · ' + (pkt.bytes ? pkt.bytes + ' B payload' : 'no payload') + ' · hop ' + (linkIdx + 1) + '/6 (' + NODES[linkIdx].short + ' ↔ ' + NODES[linkIdx + 1].short + ') · ' + statusTxt;

    let l7;
    if (pkt.kind === 'hs') l7 = pkt.label === 'SYN' ? 'Connection request — no message bytes yet. TCP is synchronising sequence numbers.' : 'Connection accepted — server agrees to talk; still no application bytes.';
    else if (pkt.kind === 'ack' || pkt.kind === 'finack') l7 = 'Transport control only — no application payload rides in this packet.';
    else if (pkt.kind === 'data') l7 = 'Your message' + (sim.units > 1 ? ' · ' + (pkt.proto === 'tcp' ? 'segment' : 'datagram') + ' ' + (pkt.segIndex + 1) + ' of ' + sim.units : '') + ': “' + pkt.payloadDesc + '”';
    else if (pkt.kind === 'retx') l7 = 'Same application bytes as segment ' + (pkt.segIndex + 1) + ', sent again because no ACK arrived before the timeout.';
    else if (pkt.kind === 'resp') l7 = 'Server application reply: “' + pkt.appText + '”';
    else l7 = '—';

    const l4 = l4Text(pkt, sim);

    let l3;
    if (pkt.direction === 'fwd') {
      const src = nat === 'public' ? CLIENT_PUB : CLIENT_PRIV;
      l3 = 'IPv4 · src ' + src + ':51824 → dst ' + SERVER_IP + ':443 · TTL 64 · proto ' + protoName + ' (' + (pkt.proto === 'tcp' ? 6 : 17) + ')';
      if (nat === 'rewriting') l3 += ' · at home router: NAT rewrites ' + CLIENT_PRIV + ' → ' + CLIENT_PUB;
      else if (nat === 'public') l3 += ' · source already rewritten by NAT';
    } else {
      const dst = nat === 'private' ? CLIENT_PRIV : CLIENT_PUB;
      l3 = 'IPv4 · src ' + SERVER_IP + ':443 → dst ' + dst + ':51824 · TTL 57 · proto ' + protoName + ' (' + (pkt.proto === 'tcp' ? 6 : 17) + ')';
      if (nat === 'rewriting') l3 += ' · at home router: NAT maps ' + CLIENT_PUB + ' → ' + CLIENT_PRIV;
      else if (nat === 'private') l3 += ' · destination already un-NATed to ' + CLIENT_PRIV;
    }

    const localFrom = pkt.direction === 'fwd' ? NODES[linkIdx] : NODES[linkIdx + 1];
    const localTo = pkt.direction === 'fwd' ? NODES[linkIdx + 1] : NODES[linkIdx];
    const l2 = L.frame + ' · ' + localFrom.short + ' (' + localFrom.mac + ') → ' + localTo.short + ' (' + localTo.mac + ') · carries IPv4 (0x0800) · re-encapsulated at every hop';

    const qms = pkt.queue && pkt.queue[linkIdx] ? pkt.queue[linkIdx] : 0;
    const rate = L.mbps >= 1000 ? (L.mbps / 1000) + ' Gbps' : L.mbps + ' Mbps';
    let l1 = L.tech + ' · ' + L.name + ' · ' + rate + ' · ' + L.latency + ' ms link delay';
    if (qms) l1 += ' + ' + qms + ' ms congestion queue';
    if (leg && leg.type === 'queue') l1 += ' · packet waiting in queue · ' + NODES[leg.node].short;

    return { meta, rows: { l7, l4, l3, l2, l1 } };
  }

  /* ---------- DOM builders ---------- */
  function buildLayerRows() {
    els.layers.innerHTML = '';
    els.layerTexts = {};
    for (const def of LAYER_DEFS) {
      const row = document.createElement('div');
      row.className = 'netLayer';
      row.dataset.layer = def.key;
      row.innerHTML = '<span class="netLayerTag" aria-hidden="true">' + def.tag + '</span>' +
        '<div class="netLayerBody"><div class="netLayerHead"><b>' + def.name + '</b><span>' + def.hint + '</span></div>' +
        '<p class="netLayerText">—</p></div>';
      els.layers.appendChild(row);
      els.layerTexts[def.key] = row.querySelector('.netLayerText');
    }
  }

  function buildMetrics() {
    els.metrics.innerHTML = '';
    for (const def of METRIC_DEFS) {
      const tile = document.createElement('div');
      tile.className = 'netMetric';
      tile.dataset.metric = def.key;
      tile.innerHTML = '<span class="netMetricLabel">' + def.label + '</span><strong class="netMetricValue">—</strong><span class="netMetricSub">—</span>';
      els.metrics.appendChild(tile);
      metricEls[def.key] = { v: tile.querySelector('.netMetricValue'), s: tile.querySelector('.netMetricSub') };
    }
  }
  function setMetric(key, val, sub) {
    const m = metricEls[key];
    if (!m) return;
    if (m.v.textContent !== val) m.v.textContent = val;
    if (m.s.textContent !== sub) m.s.textContent = sub;
  }

  function setPlaceholderInspector() {
    state.inspectorSig = '';
    if (!els) return;
    els.packetMeta.textContent = 'Press Send — then pick any packet or event to unpack it.';
    for (const def of LAYER_DEFS) if (els.layerTexts[def.key]) els.layerTexts[def.key].textContent = '—';
  }

  function updateInspector() {
    const sim = state.sim;
    if (!sim) { setPlaceholderInspector(); return; }
    let pkt = null;
    if (!state.followLive && state.selectedId != null) pkt = sim.packets.find(p => p.id === state.selectedId) || null;
    if (!pkt) {
      for (let i = state.revealed - 1; i >= 0; i--) {
        const ev = sim.events[i];
        if (ev.packetId != null) { pkt = sim.packets.find(p => p.id === ev.packetId) || null; if (pkt) break; }
      }
      if (!pkt) {
        for (const p of sim.packets) if (p.t0 <= state.t + 1e-6) pkt = p;
      }
    }
    els.follow.hidden = state.followLive || state.selectedId == null;
    if (!pkt) { setPlaceholderInspector(); return; }
    const d = describePacket(pkt, state.t, sim);
    const sig = pkt.id + '|' + d.meta + '|' + d.rows.l7 + '|' + d.rows.l4 + '|' + d.rows.l3 + '|' + d.rows.l2 + '|' + d.rows.l1;
    if (sig === state.inspectorSig) return;
    state.inspectorSig = sig;
    els.packetMeta.textContent = d.meta;
    for (const def of LAYER_DEFS) els.layerTexts[def.key].textContent = d.rows[def.key];
  }

  function updateMetrics() {
    const sim = state.sim;
    if (!sim) {
      const proto = state.proto, scenario = state.scenario;
      setMetric('payload', '—', 'press Send to begin');
      setMetric('proto', proto.toUpperCase(), (proto === 'tcp' ? 'handshake · ACKs · retransmit' : 'no handshake · no ACK') + ' · ' + SCENARIO_LABEL[scenario]);
      setMetric('rtt', '≈ ' + Math.round(MODEL_RTT) + ' ms', 'clean-path model');
      setMetric('retx', '0', proto === 'tcp' ? 'TCP can retransmit' : 'UDP never retransmits');
      setMetric('lost', '0', 'on the wire');
      return;
    }
    let retx = 0, lost = 0;
    for (const p of sim.packets) {
      if (p.retransmit && p.t0 <= state.t + 1e-6) retx += 1;
      if (p.dropped && p.dropTime <= state.t + 1e-6) lost += 1;
    }
    const unit = sim.unitLabel;
    setMetric('payload', sim.bytes + ' B', sim.units + ' ' + unit + (sim.units > 1 ? 's' : '') + (sim.capped ? ' · capped from ' + sim.originalBytes + ' B' : ''));
    setMetric('proto', sim.proto.toUpperCase(), (sim.proto === 'tcp' ? '3-way handshake · ACKs' : 'fire-and-forget datagrams') + ' · ' + SCENARIO_LABEL[sim.scenario]);
    setMetric('rtt', '≈ ' + Math.round(sim.rtt) + ' ms', sim.proto === 'tcp' ? 'measured on clean handshake' : 'reference RTT — UDP has no handshake');
    setMetric('retx', String(retx), sim.proto === 'udp' ? 'UDP never retransmits' : (sim.retransmits ? 'RTO retransmit' : 'none needed'));
    setMetric('lost', String(lost), lost === 0 ? 'none so far' : (sim.proto === 'tcp' ? 'recovered by retransmit' : 'UDP leaves it lost'));
  }

  function updateHud() {
    const sim = state.sim;
    if (!sim) {
      els.clock.textContent = 't = 0 ms';
      els.status.textContent = 'Ready — press Send';
      els.progressBar.style.transform = 'scaleX(0)';
      return;
    }
    const shownT = Math.min(state.t, sim.finishTime);
    els.clock.textContent = 't = +' + Math.round(shownT) + ' / ' + Math.round(sim.finishTime) + ' sim ms';
    els.progressBar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, state.t / sim.duration)).toFixed(4) + ')';
    let lastEv = null;
    for (let i = state.revealed - 1; i >= 0; i--) { lastEv = sim.events[i]; if (lastEv) break; }
    if (state.state === 'done') {
      els.status.textContent = sim.doneTitle + ' · ' + Math.round(sim.finishTime) + ' simulated ms total' + (isReduced() ? ' (reduced motion)' : '');
    } else if (state.state === 'paused') {
      els.status.textContent = 'Paused · ' + (lastEv ? lastEv.title : 'not started');
    } else {
      let inFlight = 0;
      for (const p of sim.packets) {
        if (state.t >= p.t0 - 1e-6 && state.t <= p.t1 + 1e-6 && !(p.dropped && state.t >= p.dropTime)) inFlight += 1;
      }
      const base = lastEv ? lastEv.title : 'Sending…';
      els.status.textContent = base + (inFlight ? ' · ' + inFlight + ' packet' + (inFlight > 1 ? 's' : '') + ' in flight' : '');
    }
  }

  /* ---------- event log ---------- */
  function clearActiveEvent() {
    if (!els) return;
    const cur = els.log.querySelector('.netEvent.is-current');
    if (cur) cur.classList.remove('is-current');
  }
  function appendEvent(ev) {
    const log = els.log;
    clearActiveEvent();
    const dot = '<span class="netEventDot ' + (EVENT_KIND_CLASS[ev.kind] || 'k-info') + '" aria-hidden="true"></span>';
    const time = '<span class="netEventTime">+' + Math.round(ev.time) + ' ms</span>';
    const body = '<span class="netEventBody"><b>' + escHtml(ev.title) + '</b><small>' + escHtml(ev.detail || '') + '</small></span>';
    if (ev.packetId == null) {
      const div = document.createElement('div');
      div.className = 'netEvent netEventInfo is-current kind-' + ev.kind;
      div.innerHTML = dot + time + body;
      log.appendChild(div);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    const selected = !state.followLive && state.selectedId === ev.packetId;
    btn.className = 'netEvent is-clickable is-current kind-' + ev.kind + (selected ? ' is-selected' : '');
    btn.dataset.pkt = String(ev.packetId);
    btn.innerHTML = dot + time + body;
    btn.addEventListener('click', () => selectPacket(ev.packetId));
    log.appendChild(btn);
  }
  function revealEvents() {
    const sim = state.sim;
    if (!sim) return;
    let appended = false;
    while (state.revealed < sim.events.length && sim.events[state.revealed].time <= state.t + 1e-6) {
      appendEvent(sim.events[state.revealed]);
      state.revealed += 1;
      appended = true;
    }
    if (appended) {
      els.eventCount.textContent = state.revealed + ' / ' + sim.events.length + ' events';
      els.empty.style.display = 'none';
      els.log.scrollTop = els.log.scrollHeight;
    }
  }

  function selectPacket(pktId) {
    if (!state.sim) return;
    state.followLive = false;
    state.selectedId = pktId;
    els.follow.hidden = false;
    state.inspectorSig = '';
    els.log.querySelectorAll('.netEvent.is-selected').forEach(b => b.classList.remove('is-selected'));
    els.log.querySelectorAll('.netEvent[data-pkt="' + pktId + '"]').forEach(b => b.classList.add('is-selected'));
    updateInspector();
    if (state.state !== 'playing') draw();
    const pkt = state.sim.packets.find(p => p.id === pktId);
    if (pkt && state.state !== 'playing') {
      // paused/done: highlight packet in place on the canvas if it is visible now
      draw();
    }
  }

  /* ---------- playback loop ---------- */
  function shouldRun() {
    return state.state === 'playing' && !document.hidden && isShown() && isSystemsShown();
  }
  function stopLoop() {
    if (netRaf) { cancelAnimationFrame(netRaf); netRaf = 0; }
    state.lastTs = 0;
  }
  function syncLoop() {
    if (shouldRun()) {
      if (!netRaf) { state.lastTs = 0; netRaf = requestAnimationFrame(loop); }
    } else if (netRaf) {
      stopLoop();
    }
  }
  function loop(ts) {
    netRaf = 0;
    if (state.state !== 'playing') return;
    if (!shouldRun()) { state.lastTs = 0; return; }
    if (!state.lastTs) state.lastTs = ts;
    const dtReal = Math.max(0, Math.min(120, ts - state.lastTs));
    state.lastTs = ts;
    state.t += (dtReal / 1000) * SIM_MS_PER_SEC * state.speed;
    const sim = state.sim;
    if (sim && state.t >= sim.duration) {
      state.t = sim.duration;
      state.state = 'done';
      els.pause.disabled = true;
      els.pause.textContent = '⏸️ Pause';
      updateAll();
      return;
    }
    updateAll();
    if (state.state === 'playing') netRaf = requestAnimationFrame(loop);
  }

  function updateAll() {
    if (!booted) return;
    revealEvents();
    updateHud();
    updateMetrics();
    updateInspector();
    draw();
  }

  /* ---------- actions ---------- */
  function startSend() {
    if (!booted) boot();
    stopLoop();
    let text = els.payload.value;
    if (!text.trim()) {
      text = 'Hello, server! 👋';
      els.payload.value = text;
    }
    state.scenario = els.scenario.value;
    const sim = buildSimulation({ payload: text, proto: state.proto, scenario: state.scenario });
    state.sim = sim;
    state.t = 0; state.revealed = 0; state.selectedId = null; state.followLive = true;
    state.inspectorSig = ''; state.lastTs = 0;
    els.log.innerHTML = '';
    els.empty.style.display = 'none';
    els.eventCount.textContent = '0 / ' + sim.events.length + ' events';
    els.pause.disabled = false;
    els.pause.textContent = '⏸️ Pause';
    els.follow.hidden = true;
    try {
      if (typeof window.complete === 'function') window.complete('systems');
      if (typeof window.awardXP === 'function') window.awardXP(10, 'Sent a packet journey', 'net-first');
    } catch (_) {}
    if (isReduced()) {
      state.t = sim.duration;
      state.state = 'done';
      els.pause.disabled = true;
      els.pause.textContent = '⏸️ Pause';
      updateAll();
      return;
    }
    state.state = 'playing';
    updateAll();
    syncLoop();
  }

  function togglePause() {
    if (state.state === 'playing') {
      state.state = 'paused';
      stopLoop();
      els.pause.textContent = '▶️ Resume';
      updateAll();
    } else if (state.state === 'paused') {
      state.state = 'playing';
      els.pause.textContent = '⏸️ Pause';
      syncLoop();
    }
  }

  function resetSim() {
    stopLoop();
    state.sim = null;
    state.t = 0;
    state.state = 'idle';
    state.revealed = 0;
    state.selectedId = null;
    state.followLive = true;
    state.lastTs = 0;
    state.inspectorSig = '';
    if (!booted) return;
    els.log.innerHTML = '';
    els.eventCount.textContent = '0 events';
    els.empty.style.display = '';
    els.pause.disabled = true;
    els.pause.textContent = '⏸️ Pause';
    els.follow.hidden = true;
    setPlaceholderInspector();
    updateAll();
  }

  function setProto(proto) {
    state.proto = proto;
    document.querySelectorAll('[data-netproto]').forEach(b => {
      const on = b.dataset.netproto === proto;
      b.classList.toggle('active', on);
      b.classList.toggle('secondary', !on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (booted && els.longPreset) els.longPreset.textContent = proto === 'udp' ? '📦 Long payload · 4 datagrams' : '📦 Long payload · 4 segments';
    if (state.sim) resetSim(); else if (booted) updateMetrics();
  }

  function setSpeed(speed) {
    state.speed = speed;
    document.querySelectorAll('[data-netspeed]').forEach(b => {
      const on = Math.abs(parseFloat(b.dataset.netspeed) - speed) < 0.01;
      b.classList.toggle('active', on);
      b.classList.toggle('secondary', !on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (booted && state.sim && state.state !== 'playing' && state.state !== 'idle') updateHud();
  }

  function makeLongPayload() {
    const sentence = 'RustRush packet journey — the quick brown fox jumps over the lazy dog while this long message is split into MSS-sized segments and carried across the simulated network. ';
    let out = '';
    while (out.length < 4950) out += sentence;
    return out.slice(0, 4950);
  }

  /* ---------- boot / show / hide ---------- */
  function boot() {
    if (booted) return;
    if (!$('sys-network')) return;
    booted = true;
    els = {
      payload: $('netPayload'), scenario: $('netScenario'), send: $('netSend'), pause: $('netPause'), reset: $('netReset'),
      longPreset: $('netLongPreset'), canvasBox: $('netCanvasBox'), canvas: $('netCanvas'), clock: $('netClock'),
      status: $('netStatus'), progressBar: $('netProgressBar'), metrics: $('netMetrics'), layers: $('netLayers'),
      packetMeta: $('netPacketMeta'), follow: $('netFollowLive'), log: $('netEventLog'), empty: $('netEventEmpty'),
      eventCount: $('netEventCount'), layerTexts: {}
    };
    buildLayerRows();
    buildMetrics();
    refreshPalette();
    resizeCanvas();
    updateAll();

    els.send.addEventListener('click', startSend);
    els.pause.addEventListener('click', togglePause);
    els.reset.addEventListener('click', resetSim);
    els.longPreset.addEventListener('click', () => {
      els.payload.value = makeLongPayload();
      if (typeof window.showToast === 'function') window.showToast('Loaded a 4-segment payload 📦');
      if (state.sim) resetSim();
    });
    document.querySelectorAll('[data-netproto]').forEach(b => b.addEventListener('click', () => setProto(b.dataset.netproto)));
    document.querySelectorAll('[data-netspeed]').forEach(b => b.addEventListener('click', () => setSpeed(parseFloat(b.dataset.netspeed))));
    els.scenario.addEventListener('change', () => {
      state.scenario = els.scenario.value;
      if (state.sim) resetSim(); else updateMetrics();
    });
    els.follow.addEventListener('click', () => {
      state.followLive = true;
      state.selectedId = null;
      state.inspectorSig = '';
      els.follow.hidden = true;
      els.log.querySelectorAll('.netEvent.is-selected').forEach(b => b.classList.remove('is-selected'));
      updateInspector();
      draw();
    });

    window.addEventListener('resize', resizeCanvas);
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(els.canvasBox);
    }
    document.addEventListener('visibilitychange', syncLoop);
    window.addEventListener('rustrush:view', () => {
      if (isSystemsShown() && els && $('sys-network').style.display !== 'none') showNet(); else hideNet();
    });
    if (window.MutationObserver) {
      new MutationObserver(() => { refreshPalette(); draw(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.addEventListener) mq.addEventListener('change', () => { if (mq.matches && state.state === 'playing') { state.state = 'done'; state.t = state.sim.duration; stopLoop(); els.pause.disabled = true; updateAll(); } });
    // keep proto state aligned with default active control
    const activeProto = document.querySelector('[data-netproto].active');
    if (activeProto) state.proto = activeProto.dataset.netproto || 'tcp';
  }

  function showNet() {
    boot();
    if (!booted) return;
    refreshPalette();
    resizeCanvas();
    updateAll();
    syncLoop();
  }
  function hideNet() {
    stopLoop();
  }

  window.RustNetwork = {
    show: showNet,
    hide: hideNet,
    send: startSend,
    reset: resetSim,
    getState() {
      const sim = state.sim;
      return {
        state: state.state, t: state.t, speed: state.speed, proto: state.proto, scenario: state.scenario,
        selectedId: state.selectedId, followLive: state.followLive, revealed: state.revealed,
        sim: sim ? {
          bytes: sim.bytes, units: sim.units, duration: sim.duration, finishTime: sim.finishTime, rtt: sim.rtt,
          retransmits: sim.retransmits, lost: sim.lost, doneTitle: sim.doneTitle, rto: sim.rto, capped: sim.capped, originalBytes: sim.originalBytes,
          packets: sim.packets.map(p => ({ id: p.id, label: p.label, kind: p.kind, direction: p.direction, t0: p.t0, t1: p.t1, dropped: p.dropped, dropTime: p.dropTime, retransmit: p.retransmit, bytes: p.bytes })),
          events: sim.events.map(e => ({ time: e.time, kind: e.kind, title: e.title, detail: e.detail, packetId: e.packetId }))
        } : null
      };
    }
  };
})();
