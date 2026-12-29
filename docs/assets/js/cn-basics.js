/* ==========================================================================
   CN Lab — Module 1 (Network Fundamentals) + Module 2 (Data Transmission).
   Runs in the browser on the Rust/WASM engines:
   cn_topo_path, cn_base_convert, cn_ascii_bits, cn_tx_calc, cn_duplex_sim.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  /* ====================================================================== */
  /* MODULE 1 — NETWORK FUNDAMENTALS                                        */
  /* ====================================================================== */
  CN.register('basics', {
    title: 'Network Fundamentals',
    level: 'Beginner',
    summary: 'What a network is made of: nodes, links, topologies, LAN vs WAN, devices, and how a packet finds a path across a mesh when links fail.',
    tasks: [
      { id: 'basics-topology', label: 'Break a link in the topology lab and still deliver a packet over the backup path' },
      { id: 'basics-walk', label: 'Step through the BFS path one hop at a time' },
      { id: 'basics-inspect', label: 'Inspect all six network devices' },
      { id: 'basics-lanwan', label: 'Compare the Home LAN, Campus LAN and Internet WAN scenes' },
      { id: 'basics-debug', label: 'Debug an isolated server and restore a path to it' },
    ],
    quiz: [
      {
        q: 'What is the decimal value of the binary number 1011?',
        options: ['9', '11', '13', '15'],
        answer: 1,
        why: '1011₂ = 8 + 0 + 2 + 1 = 11. Each position is a power of two: 8, 4, 2, 1.',
      },
      {
        q: 'A small office uses a star topology with a central switch. One spoke cable to a printer is cut. What happens?',
        options: ['The entire LAN goes down', 'Only the printer loses connection; the other devices keep talking through the switch', 'All devices switch to a mesh automatically', 'The router stops forwarding packets'],
        answer: 1,
        why: 'In a star topology every device has its own link to the central device. A single spoke failure isolates only that device — the rest of the star keeps working.',
      },
      {
        q: 'Which device forwards packets between different IP networks using IP addresses?',
        options: ['Hub', 'Switch', 'Router', 'Repeater'],
        answer: 2,
        why: 'A router is a Layer 3 device: it inspects the destination IP address and forwards the packet to the next hop toward another network.',
      },
      {
        q: 'Which statement best distinguishes a LAN from a WAN?',
        options: ['A LAN spans continents; a WAN covers one room', 'A LAN covers a limited area and is usually owned by one organisation; a WAN connects sites across larger distances, often over carrier links', 'A WAN never uses IP addresses', 'A LAN only works without a router'],
        answer: 1,
        why: 'A Local Area Network is confined to a home, floor or campus and typically owned by one organisation. A Wide Area Network links LANs across cities or countries, usually leasing capacity from carriers — the Internet is the largest WAN.',
      },
      {
        q: 'How many links are needed to connect 5 nodes in a full mesh?',
        options: ['5', '8', '10', '20'],
        answer: 2,
        why: 'Every node connects to every other node: n × (n − 1) / 2 = 5 × 4 / 2 = 10 links. Full mesh gives maximum redundancy but does not scale well.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const H = ctx.esc;
      const U = ctx.ui;
      const draws = [];
      ctx.onRedraw(() => draws.forEach(fn => { try { fn(); } catch (_) {} }));

      host.innerHTML = U.map('basics') + [
        /* ---------------------------------------------------------- 1 PROBLEM */
        U.stage('basics', 1, 'Why a network needs more than cables', 'The problem', `
          <p>It is 9 a.m. and a video call starts on your phone. The call's packets cross a Wi-Fi link, a home router, an ISP backbone and a data centre — yet the call keeps working even if one path fails. How? Because a network is not a single wire: it is a graph of <b>nodes</b> joined by <b>links</b>, and each node forwards packets along whichever path is available.</p>
          <p>In this module you will take links down in a live topology, watch breadth-first search (BFS) find a backup route, compare network scales and devices, and debug a server that has become isolated.</p>
          <div class="cn-chips">${[
            ['5 nodes · 6 links', 'good'], ['packet switching', ''], ['LAN vs WAN', ''], ['BFS routing', ''],
          ].map(c => `<span class="cn-chip${c[1] ? ' ' + c[1] : ''}">${H(c[0])}</span>`).join('')}</div>
          <div class="cn-card cn-flat" style="margin-top:10px">
            <h4>The vocabulary you need</h4>
            ${ctx.explain([
              ['Node (host or device)', 'Any device with a network address: phone, laptop, switch, router, server.'],
              ['Link', 'A physical or wireless connection between two nodes. Links can fail or be taken down.'],
              ['Packet switching', 'Data is split into packets. Each packet is forwarded hop by hop; no dedicated end-to-end wire is reserved.'],
              ['Topology', 'The layout of nodes and links. Common shapes: bus, star, ring and mesh.'],
            ])}
          </div>
          ${ctx.note('<b>Your goal:</b> complete all 5 learning tasks and the knowledge check. Every path you see is computed by <code>cn_topo_path</code> in Rust/WASM — never hard-coded.')}
        `),

        /* ----------------------------------------------------- 2 FUNDAMENTALS */
        U.stage('basics', 2, 'Network scales, topology shapes and devices', 'Fundamentals', `
          <p>A <b>LAN</b> covers one limited area — a room, home, floor or campus — and is normally owned by one organisation. A <b>WAN</b> connects LANs across cities or continents, leasing links from carriers; the Internet is the largest WAN. A <b>MAN</b> sits between them, typically across a city.</p>
          ${ctx.table(['Topology', 'How it is wired', 'Strength', 'Weakness'], [
            ['<b>Bus</b>', 'All nodes share one backbone cable', 'Cheap, simple', 'One break can take down the whole segment'],
            ['<b>Star</b>', 'Every node has its own link to a central hub/switch', 'One spoke failure isolates only that node', 'The centre is a single point of failure'],
            ['<b>Ring</b>', 'Each node links to two neighbours in a loop', 'Predictable path; dual ring can survive one break', 'A single break disrupts a simple ring'],
            ['<b>Mesh</b>', 'Links between many or all pairs of nodes', 'Redundant paths, survives failures', 'More cabling, ports and cost; full mesh needs n(n−1)/2 links'],
          ])}
          ${ctx.note('<b>Star is what you usually meet:</b> home Wi-Fi (all devices to one router) and office Ethernet (all hosts to one switch) are physical stars. The Internet is a mesh of networks.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Device explorer <small style="font-weight:500;color:var(--rr-muted)">— click each of the 6 devices to learn what it forwards</small></h4>
            <div class="cn-chips" data-basics="devChips" role="group" aria-label="Network devices"></div>
            <div data-basics="devDetail" style="margin-top:10px">
              ${ctx.note('Pick a device above. Layer 1 repeats signals, Layer 2 forwards frames by MAC address, Layer 3 forwards packets by IP address.')}
            </div>
          </div>
        `),

        /* ------------------------------------------------------------ 3 DEMO */
        U.stage('basics', 3, 'Topology lab: break a link, keep the packet moving', 'Demo · cn_topo_path', `
          <p>A 5-node mesh has six links. Choose a source and destination, take one or more links down, and send a packet. The Rust engine runs BFS over the links that are still up and returns the shortest path in hops — or reports the destination unreachable.</p>
          <div class="cn-layout">
            <div class="cn-card">
              <h4>Topology <small style="font-weight:500;color:var(--rr-muted)">— click a link chip or a link on the canvas to toggle it</small></h4>
              <div class="cn-canvas-wrap"><canvas data-basics="topoCanvas" aria-label="Five node topology: Phone, Laptop, Switch, Router and Server"></canvas></div>
              <div class="cn-row" style="margin-top:8px">
                <label class="cn-field" style="flex:1 1 110px"><span>Source</span><select data-basics="src"></select></label>
                <label class="cn-field" style="flex:1 1 110px"><span>Destination</span><select data-basics="dst"></select></label>
                <button type="button" class="cn-btn cn-primary cn-sm" data-basics="send" style="align-self:flex-end">▶ Send packet</button>
                <button type="button" class="cn-btn cn-sm" data-basics="resetLinks" style="align-self:flex-end">↺ All links up</button>
              </div>
              <div class="cn-chips" data-basics="edgeChips" style="margin-top:9px"></div>
              <div class="cn-note" data-basics="topoNote" style="margin-top:9px"></div>
            </div>
            <div class="cn-stack">
              <div class="cn-card cn-flat">
                <h4>Result <small style="font-weight:500;color:var(--rr-muted)">— from cn_topo_path</small></h4>
                <div class="cn-stats" data-basics="topoStats"></div>
                <div class="cn-note" data-basics="topoExplain" style="margin-top:8px"></div>
              </div>
              <div class="cn-card cn-flat">
                <h4>How BFS finds the path</h4>
                ${ctx.explain([
                  ['Queue the source', 'Mark the source visited and push it into a FIFO queue.'],
                  ['Expand level by level', 'Pop a node, visit every neighbour reachable by an up link, skip ones already seen.'],
                  ['First arrival wins', 'BFS reaches the destination using the fewest links (minimum hop count).'],
                  ['Failure case', 'Links marked down are skipped. If the queue empties before reaching the destination, the host is unreachable and the graph may have split into components.'],
                ])}
              </div>
            </div>
          </div>
        `),

        /* ------------------------------------------------------ 4 EXPERIMENT */
        U.stage('basics', 4, 'Experiment: LAN, Campus and WAN scenes', 'Experiment · save what you find', `
          <p>Switch between three network scales, look at what each one connects, then save the scene you find most interesting to your dashboard.</p>
          <div class="cn-card">
            <h4>Network scale explorer</h4>
            <div class="cn-seg" data-basics="lanSeg" role="tablist" aria-label="Network scale">
              <button type="button" class="active" data-val="home">Home LAN</button>
              <button type="button" data-val="school">Campus LAN</button>
              <button type="button" data-val="wan">Internet WAN</button>
            </div>
            <div class="cn-canvas-wrap" style="margin-top:9px"><canvas data-basics="lanCanvas" aria-label="Diagram of the selected network scale"></canvas></div>
            <p data-basics="lanDesc" style="margin-top:9px"></p>
            <div data-basics="lanTable"></div>
            <div class="cn-row" style="margin-top:9px">
              <button type="button" class="cn-btn cn-sm" data-basics="saveLan">💾 Save experiment</button>
              <span style="color:var(--rr-muted);font-size:12px">saves the current LAN/WAN scene to Recent experiments</span>
            </div>
          </div>
        `),

        /* -------------------------------------------------- 5 STEP EXECUTION */
        U.stage('basics', 5, 'Step execution: follow one packet hop by hop', 'Step execution · BFS path', `
          <p>With every link up, the packet from Phone (0) to Server (4) takes the shortest path found by <code>cn_topo_path</code>. Press <b>Next</b>, <b>Play</b> or <b>End</b> to move the packet one hop at a time and read what each node does.</p>
          <div class="cn-card" style="margin-top:4px">
            <div class="cn-canvas-wrap"><canvas data-basics="walkCanvas" aria-label="Animation of the BFS path from Phone to Server"></canvas></div>
            <div data-basics="walkPlayer" style="margin-top:8px"></div>
            <div class="cn-note" data-basics="walkNote" style="margin-top:8px"></div>
            <div class="cn-chips" data-basics="walkChips" style="margin-top:8px"></div>
          </div>
        `),

        /* ---------------------------------------------------- 6 BREAK & DEBUG */
        U.stage('basics', 6, 'Break & debug: the isolated server', 'Debug · find the cut links', `
          <div class="cn-note bad" style="margin-bottom:8px"><b>Incident:</b> the Laptop (0) can no longer reach the Server (3). Two links are down and the graph has split into components. Bring links back up until a path exists, then test it.</div>
          <div class="cn-layout cn-even">
            <div class="cn-card">
              <h4>Broken topology <small style="font-weight:500;color:var(--rr-muted)">— toggle the links</small></h4>
              <div class="cn-chips" data-basics="dbgChips"></div>
              <div class="cn-row" style="margin-top:9px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-basics="dbgTest">⚡ Test path 0 → 3</button>
              </div>
              <div class="cn-note" data-basics="dbgNote" style="margin-top:8px"></div>
            </div>
            <div class="cn-card cn-flat">
              <h4>Diagnosis <small style="font-weight:500;color:var(--rr-muted)">— from cn_topo_path</small></h4>
              <div class="cn-stats" data-basics="dbgStats"></div>
              <div class="cn-note" data-basics="dbgExplain" style="margin-top:8px"></div>
            </div>
          </div>
        `),
      ].join('');

      U.anchors(host, 'basics');

      /* ======================================================== DEVICES (s2) */
      const DEVICES = [
        { id: 'hub', name: 'Hub', layer: 'L1 · Physical', forward: 'Repeats every incoming bit out of every other port. No addressing — one collision domain.', learn: 'Nothing. It has no memory or table.', real: 'Legacy 10BASE-T boxes; replaced by switches.', note: 'Half-duplex shared bandwidth: two hosts transmitting at once collide.' },
        { id: 'switch', name: 'Switch', layer: 'L2 · Data link', forward: 'Forwards Ethernet frames by destination MAC address, only out of the port where that MAC was learned.', learn: 'Source MAC → port in a MAC address table (CAM).', real: 'Office LAN, campus wiring closets, home router LAN ports.', note: 'Each port is its own collision domain. Broadcast frames (FF:FF:FF:FF:FF:FF) flood to all ports.' },
        { id: 'router', name: 'Router', layer: 'L3 · Network', forward: 'Forwards packets between IP networks using the destination IP address and a routing table (longest prefix match).', learn: 'Routes from static config or routing protocols (OSPF, BGP…) and ARP neighbours.', real: 'Home gateway, ISP edge routers, data-centre spines.', note: 'Each interface is a separate broadcast domain. Routers block LAN broadcasts.' },
        { id: 'firewall', name: 'Firewall', layer: 'L3–L7 · Filtering', forward: 'Allows or drops traffic according to rules (5-tuple: source/dest IP, ports, protocol) and connection state.', learn: 'Connection state table, sometimes application inspection.', real: 'Network perimeter, cloud security groups, host firewalls.', note: 'A stateful firewall lets replies to outbound connections back in — like a NAT table.' },
        { id: 'ap', name: 'Wireless AP', layer: 'L2 · Data link (802.11)', forward: 'Bridges Wi-Fi frames to Ethernet frames; shares radio airtime among clients.', learn: 'Client MAC associations and signal quality.', real: 'Ceiling access points in homes, schools and offices.', note: 'Wi-Fi is half-duplex: devices contend for the same radio channel and ACK at the link layer.' },
        { id: 'modem', name: 'Modem', layer: 'L1–L2 · Access', forward: 'Modulates digital bits onto the carrier (DOCSIS cable, DSL, fibre ONT) and back.', learn: 'Link training and sync with the ISP access network.', real: 'Cable modem, VDSL box or fibre ONT at the edge of a home.', note: 'Often combined with a router into one home gateway box.' },
      ];
      const devChips = $('[data-basics="devChips"]');
      const devDetail = $('[data-basics="devDetail"]');
      const seenDev = new Set();
      devChips.innerHTML = DEVICES.map(d => `<button type="button" class="cn-btn cn-sm" data-dev="${d.id}">${H(d.name)}</button>`).join('');
      function showDev(d) {
        $$('[data-basics="devChips"] [data-dev]').forEach(b => b.classList.toggle('cn-primary', b.dataset.dev === d.id));
        devDetail.innerHTML = `<h5>${H(d.name)} <small>${H(d.layer)}</small></h5>` +
          ctx.explain([
            ['Forwards', H(d.forward)],
            ['Learns', H(d.learn)],
            ['Where you meet it', H(d.real)],
            ['Exam point', H(d.note)],
          ]);
      }
      devChips.addEventListener('click', ev => {
        const b = ev.target.closest('[data-dev]'); if (!b) return;
        const d = DEVICES.find(x => x.id === b.dataset.dev); if (!d) return;
        showDev(d);
        seenDev.add(d.id);
        if (seenDev.size === DEVICES.length) ctx.complete('basics-inspect');
      });

      /* ==================================================== TOPOLOGY LAB (s3) */
      const NODES = [
        { name: 'Phone', x: 0.10, y: 0.22 }, { name: 'Laptop', x: 0.10, y: 0.80 },
        { name: 'Switch', x: 0.38, y: 0.50 }, { name: 'Router', x: 0.64, y: 0.24 },
        { name: 'Server', x: 0.89, y: 0.66 },
      ];
      const EDGES = [[0, 2], [1, 2], [2, 3], [1, 3], [3, 4], [2, 4]];
      const topo = { src: 0, dst: 4, down: new Set(), result: null, packet: null, anim: 0, raf: 0 };
      const topoCanvas = $('[data-basics="topoCanvas"]');
      const srcSel = $('[data-basics="src"]'), dstSel = $('[data-basics="dst"]');
      const edgeChips = $('[data-basics="edgeChips"]');
      srcSel.innerHTML = NODES.map((n, i) => `<option value="${i}">${i} · ${n.name}</option>`).join('');
      dstSel.innerHTML = NODES.map((n, i) => `<option value="${i}">${i} · ${n.name}</option>`).join('');
      srcSel.value = '0'; dstSel.value = '4';
      edgeChips.innerHTML = EDGES.map((e, i) => `<button type="button" class="cn-btn cn-sm" data-edge="${i}">${e[0]}–${e[1]} · up</button>`).join('');

      function edgeKey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }
      function topoCompute() {
        const vals = [];
        EDGES.forEach((e, i) => vals.push(e[0], e[1], topo.down.has(i) ? 0 : 1));
        ctx.putFloats(vals);
        ctx.wasm.cn_topo_path(NODES.length, EDGES.length, topo.src, topo.dst);
        topo.result = ctx.out();
        renderTopo();
      }
      function renderTopo() {
        const r = topo.result || {};
        const st = $('[data-basics="topoStats"]'), ex = $('[data-basics="topoExplain"]'), note = $('[data-basics="topoNote"]');
        if (!r.ok) { st.innerHTML = ''; ex.innerHTML = ctx.note(H(r.error || 'Engine error'), 'bad'); note.innerHTML = ''; return; }
        st.innerHTML = [
          ctx.stat('Status', r.reachable ? 'Reachable' : 'Unreachable', r.reachable ? 'good' : 'bad'),
          ctx.stat('Hops', r.reachable ? r.hops : '—'),
          ctx.stat('Links up', r.edgesUp + ' / ' + EDGES.length),
          ctx.stat('Components', r.components),
        ].join('');
        ex.innerHTML = '<b>Path:</b> ' + (r.reachable ? r.path.map(i => H(NODES[i].name)).join(' → ') : 'no path between these nodes') +
          '<br><span style="color:var(--rr-muted)">' + H(r.explanation || '') + '</span>';
        note.className = 'cn-note' + (r.reachable ? '' : ' bad');
        note.innerHTML = r.reachable
          ? (topo.down.size ? 'A backup path exists. Press <b>Send packet</b> to deliver along it.' : 'All links are up. Take one link down, then send the packet again.')
          : '<b>Disconnected.</b> Bring a link back up so the destination becomes reachable.';
        $$('[data-basics="edgeChips"] [data-edge]').forEach(btn => {
          const i = +btn.dataset.edge, down = topo.down.has(i);
          btn.className = 'cn-btn cn-sm' + (down ? ' cn-warn' : '');
          btn.textContent = `${EDGES[i][0]}–${EDGES[i][1]} · ${down ? 'DOWN' : 'up'}`;
          btn.setAttribute('aria-pressed', down ? 'true' : 'false');
        });
        drawTopo();
      }
      function topoPos(i, W, H) {
        const padX = Math.max(24, W * 0.075), padY = Math.max(26, H * 0.13);
        return { x: padX + NODES[i].x * (W - 2 * padX), y: padY + NODES[i].y * (H - 2 * padY) };
      }
      function drawTopo() {
        const fit = ctx.fitCanvas(topoCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        const r = topo.result || {};
        const pathSet = new Set();
        if (r.ok && r.reachable && Array.isArray(r.path)) for (let i = 0; i + 1 < r.path.length; i++) pathSet.add(edgeKey(r.path[i], r.path[i + 1]));
        EDGES.forEach((e, i) => {
          const a = topoPos(e[0], W, H), b = topoPos(e[1], W, H), down = topo.down.has(i), onPath = pathSet.has(edgeKey(e[0], e[1]));
          const col = down ? P.red : (onPath ? P.orange : P.line2);
          g.save(); g.strokeStyle = col; g.lineWidth = down ? 2 : (onPath ? 5 : 2.5);
          if (down) g.setLineDash([6, 5]);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore();
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          if (down) {
            g.save(); g.strokeStyle = P.red; g.lineWidth = 2.5;
            g.beginPath(); g.moveTo(mx - 6, my - 6); g.lineTo(mx + 6, my + 6); g.moveTo(mx + 6, my - 6); g.lineTo(mx - 6, my + 6); g.stroke(); g.restore();
          } else if (onPath) ctx.text(g, '#' + (i + 1), mx, my - 11, { color: P.orange, align: 'center', font: '700 9px ui-monospace, monospace' });
        });
        if (topo.packet && topo.packet.path.length > 1) {
          const p = ctx.clamp(topo.anim, 0, 1), pts = topo.packet.path.map(i => topoPos(i, W, H));
          const segs = []; let total = 0;
          for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); segs.push(d); total += d; }
          let target = p * total, idx = 0;
          while (idx < segs.length - 1 && target > segs[idx]) { target -= segs[idx]; idx++; }
          const a = pts[idx], b = pts[idx + 1], f = segs[idx] ? ctx.clamp(target / segs[idx], 0, 1) : 0;
          const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          g.save(); g.fillStyle = P.orange; g.strokeStyle = P.panel; g.lineWidth = 2.5;
          g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
        }
        const R = Math.max(14, Math.min(21, W * 0.026));
        NODES.forEach((n, i) => {
          const p = topoPos(i, W, H), isSrc = i === topo.src, isDst = i === topo.dst;
          g.save(); g.fillStyle = P.panel; g.strokeStyle = isSrc ? P.teal : (isDst ? P.violet : P.line2); g.lineWidth = isSrc || isDst ? 3 : 2;
          g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
          ctx.text(g, String(i), p.x, p.y, { color: isSrc ? P.teal : (isDst ? P.violet : P.ink), align: 'center', font: `700 ${R * 0.72}px ui-monospace, monospace` });
          ctx.text(g, n.name, p.x, p.y + R + 11, { color: P.ink, align: 'center', font: '600 10.5px ui-sans-serif, system-ui, sans-serif' });
        });
        ctx.text(g, 'N0 Phone  ·  N1 Laptop  ·  N2 Switch  ·  N3 Router  ·  N4 Server', W / 2, H - 7, { color: P.muted, align: 'center', font: '600 9px ui-monospace, monospace', maxWidth: W - 10 });
      }
      function finishPacket() {
        if (topo.packetFromUser && topo.down.size > 0 && topo.result && topo.result.reachable) ctx.complete('basics-topology');
        const note = $('[data-basics="topoNote"]');
        if (note && topo.result && topo.result.reachable) {
          note.innerHTML = '✓ Delivered to <b>' + H(NODES[topo.dst].name) + '</b> in <b>' + topo.result.hops + '</b> hop(s) via ' + topo.result.path.map(i => H(NODES[i].name)).join(' → ') + '.';
          note.className = 'cn-note good';
        }
      }
      function sendPacket() {
        const r = topo.result;
        topo.packetFromUser = true;
        if (!r || !r.ok) return;
        if (!r.reachable) {
          topo.packet = null; drawTopo();
          ctx.toast('No path — destination is unreachable');
          const note = $('[data-basics="topoNote"]');
          note.innerHTML = '<b>Packet dropped.</b> There is no active path from ' + H(NODES[topo.src].name) + ' to ' + H(NODES[topo.dst].name) + '. Restore a link and try again.';
          note.className = 'cn-note bad';
          return;
        }
        if (topo.raf) cancelAnimationFrame(topo.raf);
        topo.packet = { path: r.path.slice() };
        if (ctx.reducedMotion()) { topo.anim = 1; drawTopo(); finishPacket(); return; }
        const start = performance.now(), dur = 900 + r.path.length * 160;
        function step(now) {
          topo.anim = Math.min(1, (now - start) / dur); drawTopo();
          if (topo.anim < 1) topo.raf = requestAnimationFrame(step);
          else { topo.raf = 0; finishPacket(); }
        }
        topo.raf = requestAnimationFrame(step);
      }
      function bindEdgeClick() {
        topoCanvas.addEventListener('click', ev => {
          const fit = ctx.fitCanvas(topoCanvas); if (!fit) return;
          const rect = topoCanvas.getBoundingClientRect();
          const x = (ev.clientX - rect.left) * (fit.W / rect.width), y = (ev.clientY - rect.top) * (fit.H / rect.height);
          let best = -1, bd = 1e9;
          EDGES.forEach((e, i) => {
            const a = topoPos(e[0], fit.W, fit.H), b = topoPos(e[1], fit.W, fit.H);
            const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(x - mx, y - my);
            if (d < bd) { bd = d; best = i; }
          });
          if (best >= 0 && bd < Math.max(20, fit.W * 0.06)) {
            if (topo.down.has(best)) topo.down.delete(best); else topo.down.add(best);
            topo.packet = null; topoCompute();
          }
        });
      }
      edgeChips.addEventListener('click', ev => {
        const b = ev.target.closest('[data-edge]'); if (!b) return;
        const i = +b.dataset.edge;
        if (topo.down.has(i)) topo.down.delete(i); else topo.down.add(i);
        topo.packet = null; topoCompute();
      });
      srcSel.addEventListener('change', () => { topo.src = +srcSel.value; topo.packet = null; topoCompute(); });
      dstSel.addEventListener('change', () => { topo.dst = +dstSel.value; topo.packet = null; topoCompute(); });
      $('[data-basics="resetLinks"]').addEventListener('click', () => { topo.down.clear(); topo.packet = null; topoCompute(); });
      $('[data-basics="send"]').addEventListener('click', sendPacket);
      bindEdgeClick();
      draws.push(drawTopo);
      topoCompute();

      /* ==================================================== LAN / WAN (s4) */
      const SCENES = {
        home: {
          title: 'Home LAN', desc: 'A single home is one small LAN. Phones, laptops and TVs connect over Wi-Fi to a home router, which also runs NAT and DHCP. The router\'s WAN port links to the ISP — that uplink is where the home meets a WAN.',
          save: '4 devices + home router, private 192.168.x.x addressing, NAT to one public IP',
          nodes: [{ n: 'Phone', x: 0.14, y: 0.22 }, { n: 'Laptop', x: 0.14, y: 0.80 }, { n: 'TV', x: 0.46, y: 0.86 }, { n: 'Router', x: 0.55, y: 0.32 }, { n: 'ISP', x: 0.89, y: 0.52 }],
          links: [[0, 3], [1, 3], [2, 3], [3, 4]], dashed: [3],
          rows: [['Scope', 'One home or room'], ['Owner', 'You'], ['Addressing', 'Private IPv4 (192.168.x.x) + DHCP'], ['Forwarding', 'Wi-Fi AP + switch ports + router/NAT'], ['Speed / delay', 'High bandwidth, sub-millisecond to few ms'], ['Failure', 'One device drops; the rest keep working']],
        },
        school: {
          title: 'Campus LAN', desc: 'A school or office campus is a collection of LANs: each floor has switches, and a router or Layer 3 core connects them. Wireless access points bridge Wi-Fi clients onto the same switched LANs.',
          save: 'Lab / Admin / Library switched LANs, APs for Wi-Fi, core router connecting subnets, 10–100 Mbps to each desk',
          nodes: [{ n: 'Admin', x: 0.12, y: 0.20 }, { n: 'Lab', x: 0.12, y: 0.82 }, { n: 'Library', x: 0.46, y: 0.88 }, { n: 'Switch', x: 0.48, y: 0.38 }, { n: 'Router', x: 0.86, y: 0.56 }],
          links: [[0, 3], [1, 3], [2, 3], [3, 4]], dashed: [3],
          rows: [['Scope', 'One campus — several buildings/floors'], ['Owner', 'School / organisation'], ['Addressing', 'Multiple private subnets, VLANs, DHCP'], ['Forwarding', 'Access switches (L2) + distribution router (L3) + APs'], ['Speed / delay', '100 Mbps–1 Gbps wired, shared Wi-Fi airtime'], ['Failure', 'A single switch or AP outage affects that floor only']],
        },
        wan: {
          title: 'Internet WAN', desc: 'A WAN joins LANs across cities or countries. Each site hands traffic to an ISP; ISPs exchange routes with BGP and forward packets through a mesh of routers. No single organisation owns the whole path.',
          save: 'Home + Campus LANs joined by ISP-A / ISP-B backbone routers to a data centre; BGP routes, 20–300 ms RTT',
          nodes: [{ n: 'Home', x: 0.12, y: 0.24 }, { n: 'Campus', x: 0.12, y: 0.80 }, { n: 'ISP-A', x: 0.42, y: 0.48 }, { n: 'ISP-B', x: 0.66, y: 0.24 }, { n: 'DC', x: 0.88, y: 0.70 }],
          links: [[0, 2], [1, 2], [2, 3], [3, 4], [2, 4]], dashed: [0, 1],
          rows: [['Scope', 'Cities, countries, continents'], ['Owner', 'Many independent networks & carriers'], ['Addressing', 'Public IPv4/IPv6; private space only inside sites'], ['Forwarding', 'Interconnected routers running BGP; NAT at site edges'], ['Speed / delay', 'High bandwidth backbone; 10–300 ms RTT due to distance'], ['Failure', 'BGP reroutes around failed links/routers; packets may be dropped during convergence']],
        },
      };
      const lanState = { scene: 'home', seen: new Set() };
      const lanCanvas = $('[data-basics="lanCanvas"]');
      function drawLan() {
        const fit = ctx.fitCanvas(lanCanvas); if (!fit) return;
        const { g, W, H } = fit, P = ctx.palette(), s = SCENES[lanState.scene];
        const padX = Math.max(36, W * 0.10), padY = Math.max(28, H * 0.18);
        const pos = i => ({ x: padX + s.nodes[i].x * (W - 2 * padX), y: padY + s.nodes[i].y * (H - 2 * padY) });
        s.links.forEach((l, i) => {
          const a = pos(l[0]), b = pos(l[1]);
          g.save(); g.strokeStyle = s.dashed.includes(i) ? P.line2 : P.teal; g.lineWidth = 2.5; if (s.dashed.includes(i)) g.setLineDash([5, 4]);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore();
        });
        const R = Math.max(15, Math.min(21, W * 0.035));
        s.nodes.forEach((n, i) => {
          const p = pos(i), hub = i === 3;
          g.save(); g.fillStyle = hub ? ctx.rgba(P.orange, 0.16) : P.panel; g.strokeStyle = hub ? P.orange : P.teal; g.lineWidth = 2.2;
          g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
          ctx.text(g, n.n, p.x, p.y + R + 12, { color: P.ink, align: 'center', font: '600 10.5px ui-sans-serif, system-ui, sans-serif' });
        });
        ctx.text(g, s.title, 10, 12, { color: P.muted, font: '700 10px ui-monospace, monospace' });
      }
      function showScene(id, fromUser) {
        if (!SCENES[id]) return;
        lanState.scene = id;
        const s = SCENES[id];
        $$('[data-basics="lanSeg"] button').forEach(b => b.classList.toggle('active', b.dataset.val === id));
        $('[data-basics="lanDesc"]').innerHTML = '<b>' + H(s.title) + '.</b> ' + H(s.desc);
        $('[data-basics="lanTable"]').innerHTML = ctx.table(['Property', 'This scene'], s.rows.map(r => ['<b>' + H(r[0]) + '</b>', H(r[1])]));
        drawLan();
        if (fromUser) {
          lanState.seen.add(id);
          if (lanState.seen.size === 3) ctx.complete('basics-lanwan');
        }
      }
      $('[data-basics="lanSeg"]').addEventListener('click', ev => {
        const b = ev.target.closest('[data-val]'); if (!b) return;
        showScene(b.dataset.val, true);
      });
      $('[data-basics="saveLan"]').addEventListener('click', () => {
        const s = SCENES[lanState.scene];
        ctx.saveExperiment('Network scale — ' + s.title + ': ' + s.save);
      });
      draws.push(drawLan);
      showScene('home', false);

      /* ================================================= WALK PLAYER (s5) */
      const WALK = { path: [], hops: 0, k: 0, acted: false };
      ctx.putFloats(EDGES.flatMap(e => [e[0], e[1], 1]));
      ctx.wasm.cn_topo_path(NODES.length, EDGES.length, 0, 4);
      const walkRes = ctx.out();
      if (walkRes.ok && walkRes.reachable) { WALK.path = walkRes.path.slice(); WALK.hops = walkRes.hops; }
      const walkCanvas = $('[data-basics="walkCanvas"]');
      function drawWalk() {
        const fit = ctx.fitCanvas(walkCanvas); if (!fit) return;
        const { g, W, H } = fit, P = ctx.palette();
        const path = WALK.path;
        // all links faint, path links highlighted
        EDGES.forEach(e => {
          const a = topoPos(e[0], W, H), b = topoPos(e[1], W, H);
          g.save(); g.strokeStyle = P.line2; g.lineWidth = 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore();
        });
        for (let i = 0; i + 1 < path.length; i++) {
          const a = topoPos(path[i], W, H), b = topoPos(path[i + 1], W, H);
          const done = i < WALK.k;
          g.save(); g.strokeStyle = done ? P.orange : ctx.rgba(P.orange, 0.35); g.lineWidth = done ? 5 : 3; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore();
        }
        const R = Math.max(14, Math.min(21, W * 0.026));
        NODES.forEach((n, i) => {
          const p = topoPos(i, W, H);
          const idx = path.indexOf(i);
          const cur = idx === WALK.k, passed = idx >= 0 && idx < WALK.k;
          g.save(); g.fillStyle = cur ? ctx.rgba(P.orange, 0.22) : (passed ? ctx.rgba(P.teal, 0.14) : P.panel);
          g.strokeStyle = cur ? P.orange : (passed ? P.teal : P.line2); g.lineWidth = cur ? 3.5 : 2;
          g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
          ctx.text(g, String(i), p.x, p.y, { color: cur ? P.orange : (passed ? P.teal : P.ink), align: 'center', font: `700 ${R * 0.72}px ui-monospace, monospace` });
          ctx.text(g, n.name, p.x, p.y + R + 11, { color: P.ink, align: 'center', font: '600 10.5px ui-sans-serif, system-ui, sans-serif' });
        });
      }
      const walkWrap = document.createElement('div');
      walkWrap.innerHTML = ctx.playerUI();
      $('[data-basics="walkPlayer"]').appendChild(walkWrap);
      walkWrap.addEventListener('click', ev => { if (ev.target.closest('[data-pact]')) WALK.acted = true; });
      const walkPlayer = ctx.player(walkWrap, {
        count: () => Math.max(1, WALK.path.length),
        interval: 900,
        render(k) {
          WALK.k = k;
          const node = WALK.path[k];
          const prev = k > 0 ? WALK.path[k - 1] : null;
          const note = $('[data-basics="walkNote"]');
          if (node == null) { note.textContent = 'Press Play to start the walk.'; drawWalk(); return; }
          let msg = k === 0
            ? 'Step 1 / ' + WALK.path.length + ' · Packet starts at ' + NODES[node].name + ' (node ' + node + '). It looks up the destination and forwards to the next hop.'
            : (k === WALK.path.length - 1
              ? 'Step ' + (k + 1) + ' / ' + WALK.path.length + ' · Packet arrives at ' + NODES[node].name + ' (node ' + node + ') from ' + NODES[prev].name + '. Total: ' + WALK.hops + ' hop(s). ✓ Delivered.'
              : 'Step ' + (k + 1) + ' / ' + WALK.path.length + ' · ' + NODES[node].name + ' (node ' + node + ') receives the packet from ' + NODES[prev].name + ' and forwards it onward.');
          note.innerHTML = '<b>Hop ' + k + ' / ' + WALK.hops + '.</b> ' + H(msg);
          note.className = 'cn-note' + (k === WALK.path.length - 1 ? ' good' : '');
          $('[data-basics="walkChips"]').innerHTML = WALK.path.map((n, i) =>
            `<span class="cn-chip${i === k ? ' warn' : (i < k ? ' good' : '')}">${i + 1}. ${H(NODES[n].name)}</span>`).join('');
          drawWalk();
          if (WALK.acted && k === WALK.path.length - 1) ctx.complete('basics-walk');
        },
      });
      draws.push(drawWalk);
      walkPlayer.refresh();

      /* ==================================================== DEBUG (s6) */
      const DBG_NODES = ['Laptop', 'Switch', 'Router', 'Server'];
      const DBG_EDGES = [[0, 1], [1, 2], [2, 3], [1, 3]];
      const dbg = { down: new Set([0, 2]), tested: false, ok: false };
      function dbgCompute() {
        const vals = [];
        DBG_EDGES.forEach((e, i) => vals.push(e[0], e[1], dbg.down.has(i) ? 0 : 1));
        ctx.putFloats(vals);
        ctx.wasm.cn_topo_path(4, DBG_EDGES.length, 0, 3);
        const r = ctx.out();
        const chips = $('[data-basics="dbgChips"]');
        chips.innerHTML = DBG_EDGES.map((e, i) => {
          const down = dbg.down.has(i);
          return `<button type="button" class="cn-btn cn-sm${down ? ' cn-warn' : ''}" data-dedge="${i}" aria-pressed="${down}">${DBG_NODES[e[0]]}–${DBG_NODES[e[1]]} · ${down ? 'DOWN' : 'up'}</button>`;
        }).join('');
        const st = $('[data-basics="dbgStats"]'), ex = $('[data-basics="dbgExplain"]'), note = $('[data-basics="dbgNote"]');
        if (!r.ok) { ex.innerHTML = ctx.note(H(r.error || 'Engine error'), 'bad'); return; }
        st.innerHTML = [
          ctx.stat('Status', r.reachable ? 'Reachable' : 'Unreachable', r.reachable ? 'good' : 'bad'),
          ctx.stat('Hops', r.reachable ? r.hops : '—'),
          ctx.stat('Links up', r.edgesUp + ' / ' + DBG_EDGES.length),
          ctx.stat('Components', r.components),
        ].join('');
        ex.innerHTML = '<b>Path:</b> ' + (r.reachable ? r.path.map(i => H(DBG_NODES[i])).join(' → ') : 'none') +
          '<br><span style="color:var(--rr-muted)">' + H(r.explanation || '') + '</span>';
        note.className = 'cn-note' + (r.reachable ? ' good' : ' bad');
        note.innerHTML = r.reachable
          ? '✓ A path exists. Click <b>Test path</b> to verify delivery from Laptop to Server.'
          : 'Still unreachable — bring at least one more link up so Laptop and Server share a component.';
        dbg.ok = !!r.reachable;
      }
      $('[data-basics="dbgChips"]').addEventListener('click', ev => {
        const b = ev.target.closest('[data-dedge]'); if (!b) return;
        const i = +b.dataset.dedge;
        if (dbg.down.has(i)) dbg.down.delete(i); else dbg.down.add(i);
        dbg.tested = false;
        dbgCompute();
      });
      $('[data-basics="dbgTest"]').addEventListener('click', () => {
        dbg.tested = true;
        dbgCompute();
        const note = $('[data-basics="dbgNote"]');
        if (dbg.ok) {
          note.className = 'cn-note good';
          note.innerHTML = '✓ Fixed! The Laptop can reach the Server again. <b>Debug task complete.</b>';
          ctx.complete('basics-debug');
        } else {
          note.className = 'cn-note bad';
          note.innerHTML = '<b>Still down.</b> The packet is dropped: no path from Laptop to Server. Bring another link up and test again.';
          ctx.toast('Still unreachable — check which links are down');
        }
      });
      dbgCompute();
    },
  });

  /* ====================================================================== */
  /* MODULE 2 — DATA TRANSMISSION                                           */
  /* ====================================================================== */
  CN.register('transmission', {
    title: 'Data Transmission',
    level: 'Beginner',
    summary: 'How information becomes bits and signals: number bases, text encoding, bandwidth vs latency, transmission and propagation delay, serial vs parallel and simplex / half / full-duplex.',
    tasks: [
      { id: 'transmission-base', label: 'Convert a value (at least 8 bits) between number bases' },
      { id: 'transmission-bits', label: 'Encode a text message into UTF-8 bytes, bits and parity bits' },
      { id: 'transmission-delay', label: 'Calculate transmission, propagation, RTT and BDP, then save the experiment' },
      { id: 'transmission-duplex', label: 'Step through simplex, half-duplex and full-duplex timelines' },
      { id: 'transmission-debug', label: 'Fix a zero-bandwidth link error and get a valid delay calculation' },
    ],
    quiz: [
      {
        q: 'A 1500-byte packet is sent over a 10 Mbps link. What is the transmission delay (ignoring headers)?',
        options: ['0.12 ms', '1.2 ms', '12 ms', '120 ms'],
        answer: 1,
        why: '1500 bytes × 8 = 12,000 bits. Transmission delay = bits ÷ bandwidth = 12,000 ÷ 10,000,000 = 0.0012 s = 1.2 ms.',
      },
      {
        q: 'How is propagation delay calculated?',
        options: ['Bits ÷ bandwidth', 'Distance ÷ propagation speed in the medium', 'Bandwidth × round-trip time', 'Packets ÷ hops'],
        answer: 1,
        why: 'Propagation delay is the time for a signal edge to travel the physical distance: distance ÷ speed. In copper or fibre, speed is roughly 2×10⁸ m/s (about ⅔ of the speed of light in vacuum).',
      },
      {
        q: 'What does the bandwidth–delay product (BDP) tell you?',
        options: ['The number of bits that can be in flight in the link at once', 'The total number of packets a router can queue', 'The number of hops on the path', 'The maximum packet size'],
        answer: 0,
        why: 'BDP = bandwidth × round-trip time: the amount of data that fills the pipe while an ACK is on its way back. It is why a single Stop-and-Wait frame wastes a long, fast link.',
      },
      {
        q: 'Which duplex mode lets both sides transmit at the same time?',
        options: ['Simplex', 'Half-duplex', 'Full-duplex', 'Broadcast'],
        answer: 2,
        why: 'Full-duplex allows simultaneous transmission in both directions (e.g. switched Ethernet, modern Wi-Fi, phone calls). Half-duplex allows both directions but only one at a time; simplex allows one direction only.',
      },
      {
        q: 'If the cable distance doubles while bandwidth and propagation speed stay the same, what happens to the propagation delay?',
        options: ['It halves', 'It stays the same', 'It doubles', 'It becomes zero'],
        answer: 2,
        why: 'Propagation delay = distance ÷ speed. Speed is unchanged, so doubling distance doubles the propagation delay (and therefore increases RTT).',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const H = ctx.esc;
      const U = ctx.ui;
      const draws = [];
      ctx.onRedraw(() => draws.forEach(fn => { try { fn(); } catch (_) {} }));

      host.innerHTML = U.map('transmission') + [
        /* ---------------------------------------------------------- 1 PROBLEM */
        U.stage('transmission', 1, 'The same photo, two very different waits', 'The problem', `
          <p>You send a 1,500-byte photo over home Wi-Fi and over a long-distance fibre link. Both links might be called “fast”, yet the photo arrives in milliseconds on one and takes measurably longer on the other. The reason is that delivery time has two separate parts: <b>how fast bits are pushed onto the wire</b> (bandwidth) and <b>how long a signal takes to cross the distance</b> (propagation).</p>
          <p>Networks also speak in bits and bytes: IP addresses, ports, checksums and headers are all binary patterns shown in hex for readability. In this module you will convert between number bases, encode text to UTF-8 bits, calculate delays and bandwidth–delay product, and compare simplex, half-duplex and full-duplex timelines.</p>
          <div class="cn-chips">${['bits & bytes', 'UTF-8 / ASCII', 'bandwidth vs latency', 'serial vs parallel', 'simplex / half / full'].map(x => `<span class="cn-chip">${H(x)}</span>`).join('')}</div>
          ${ctx.note('<b>Key idea:</b> bandwidth is how wide the pipe is (bits per second); latency is how long the pipe is (milliseconds). Adding bandwidth does not shorten the pipe — and shortening the pipe does not widen it.')}
        `),

        /* ----------------------------------------------------- 2 FUNDAMENTALS */
        U.stage('transmission', 2, 'Bits, bytes, signals and delay', 'Fundamentals', `
          <p><b>Bits and bytes.</b> One bit is 0 or 1; one byte is 8 bits (two hex digits, two nibbles of 4 bits). A byte can hold 256 values. Human-friendly bases: decimal (base 10), binary (base 2), octal (base 8) and hexadecimal (base 16).</p>
          ${ctx.table(['Term', 'Meaning', 'Example'], [
            ['<b>Bit</b>', 'One binary digit — the smallest unit on the wire', '<code>1</code>'],
            ['<b>Nibble</b>', '4 bits = 1 hex digit', '<code>1010₂ = A₁₆</code>'],
            ['<b>Byte</b>', '8 bits = 2 hex digits', '<code>255 = 11111111₂ = FF₁₆</code>'],
            ['<b>ASCII</b>', '7-bit code for basic English characters (stored in 8 bits)', '<code>A = 65 = 01000001₂</code>'],
            ['<b>UTF-8</b>', 'Variable-width Unicode encoding: 1 byte for ASCII, up to 4 bytes for other characters', '<code>é = C3 A9</code>'],
          ])}
          ${ctx.explain([
            ['Transmission delay (serialisation)', 'Time to push all bits of one packet onto the link: <b>bits ÷ bandwidth</b>. Sometimes called store-and-forward delay.'],
            ['Propagation delay', 'Time for one bit-edge to travel the medium: <b>distance ÷ propagation speed</b>. About 5 µs per km in fibre (200,000 km/s).'],
            ['Total one-way delay', 'First bit arrives after propagation delay; last bit arrives after transmission + propagation for one hop (plus per-hop processing and queueing in real networks).'],
            ['Round-trip time (RTT)', 'Time for a bit to go to the far end and an ACK to come back — roughly 2 × propagation delay (plus serialisation and processing).'],
            ['Bandwidth–delay product (BDP)', 'Bandwidth × RTT — how many bits can be “in flight” in the pipe at once.'],
            ['Serial vs parallel', 'Serial sends one bit per wire (fewer wires, no skew, long distances). Parallel sends several bits at once (higher short-run rate, but wires must stay aligned; skew limits distance).'],
            ['Duplex modes', '<b>Simplex</b>: one direction only. <b>Half-duplex</b>: both directions, one at a time (walkie-talkie; classic Ethernet hub). <b>Full-duplex</b>: both directions at once (switched Ethernet, phone call).'],
          ])}
          ${ctx.note('<b>Units:</b> 1 kbps = 10³ bits/s, 1 Mbps = 10⁶ bits/s, 1 Gbps = 10⁹ bits/s (decimal, as carriers use). Storage is often binary: 1 KiB = 1024 bytes. The delay calculator below uses decimal bandwidth units.')}
        `),

        /* ------------------------------------------------------------ 3 DEMO */
        U.stage('transmission', 3, 'Demo: number bases and text → bits', 'Demo · cn_base_convert + cn_ascii_bits', `
          <div class="cn-layout cn-even">
            <div class="cn-card">
              <h4>Base converter <small style="font-weight:500;color:var(--rr-muted)">— decimal, binary, octal, hex</small></h4>
              <div class="cn-row">
                <label class="cn-field" style="flex:2 1 150px"><span>Value</span><input type="text" data-t="baseInput" value="255" maxlength="40" autocomplete="off" spellcheck="false" aria-label="Value to convert"></label>
                <div class="cn-field" style="flex:0 1 auto"><span>Input base</span>${U.seg('data-t="baseSeg"', [['2', '2'], ['8', '8'], ['10', '10'], ['16', '16']], 2)}</div>
              </div>
              <div class="cn-row" style="margin-top:8px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-t="baseRun">Convert</button>
                <button type="button" class="cn-btn cn-sm" data-t="basePreset" data-v="0x2a" data-base="16">Try 0x2A</button>
                <button type="button" class="cn-btn cn-sm" data-t="basePreset" data-v="1010_1010" data-base="2">Try 1010_1010₂</button>
              </div>
              <div class="cn-note bad" data-t="baseErr" style="margin-top:8px" hidden></div>
              <div class="cn-stats" data-t="baseStats" style="margin-top:10px"></div>
              <div class="cn-note" data-t="baseNote" style="margin-top:8px"></div>
            </div>
            <div class="cn-card">
              <h4>Text encoder <small style="font-weight:500;color:var(--rr-muted)">— UTF-8 bytes, bits and even parity</small></h4>
              <div class="cn-row">
                <label class="cn-field" style="flex:2 1 150px"><span>Message</span><input type="text" data-t="txtInput" value="Hi" maxlength="24" autocomplete="off" spellcheck="false" aria-label="Text to encode"></label>
              </div>
              <div class="cn-row" style="margin-top:8px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-t="txtRun">Encode</button>
                <button type="button" class="cn-btn cn-sm" data-t="txtPreset" data-v="Hi">Hi</button>
                <button type="button" class="cn-btn cn-sm" data-t="txtPreset" data-v="A">A</button>
                <button type="button" class="cn-btn cn-sm" data-t="txtPreset" data-v="café">café</button>
              </div>
              <div class="cn-note bad" data-t="txtErr" style="margin-top:8px" hidden></div>
              <div class="cn-stats" data-t="txtStats" style="margin-top:10px"></div>
              <div class="cn-bits" data-t="txtBits" style="margin-top:8px"></div>
              <div data-t="txtTable" style="margin-top:8px"></div>
            </div>
          </div>
        `),

        /* ------------------------------------------------------ 4 EXPERIMENT */
        U.stage('transmission', 4, 'Experiment: delay calculator', 'Experiment · cn_tx_calc', `
          <p>Change payload, bandwidth, distance, propagation speed, overhead bits and hop count. The Rust engine computes transmission delay, propagation delay, RTT, parallel-vs-serial time and the bandwidth–delay product. Try the presets first, then vary one field at a time.</p>
          <div class="cn-card">
            <div class="cn-row" style="margin-bottom:8px">
              <button type="button" class="cn-btn cn-sm" data-t="txPreset" data-p="1500" data-bw="1e9" data-d="0.1" data-sp="200000" data-ov="0" data-hops="1">LAN · 1500 B @ 1 Gbps, 0.1 km</button>
              <button type="button" class="cn-btn cn-sm" data-t="txPreset" data-p="1500" data-bw="1e7" data-d="5000" data-sp="200000" data-ov="0" data-hops="2">WAN · 1500 B @ 10 Mbps, 5000 km</button>
              <button type="button" class="cn-btn cn-sm" data-t="txPreset" data-p="1000" data-bw="1e6" data-d="100" data-sp="200000" data-ov="40" data-hops="1">Classic · 1000 B @ 1 Mbps, 100 km</button>
            </div>
            <div class="cn-grid3">
              <label class="cn-field"><span>Payload <b>bytes</b></span><input type="number" data-t="txPayload" min="1" max="1000000" value="1500"></label>
              <label class="cn-field"><span>Bandwidth</span><select data-t="txBw">
                <option value="1000000">1 Mbps</option><option value="10000000" selected>10 Mbps</option>
                <option value="100000000">100 Mbps</option><option value="1000000000">1 Gbps</option>
              </select></label>
              <label class="cn-field"><span>Distance <b>km</b></span><input type="number" data-t="txDist" min="0" max="100000" step="0.1" value="50"></label>
              <label class="cn-field"><span>Propagation speed</span><select data-t="txSpeed">
                <option value="200000" selected>Fibre/copper · 200,000 km/s</option>
                <option value="300000">Vacuum · 300,000 km/s</option>
                <option value="150000">Slow cable model · 150,000 km/s</option>
              </select></label>
              <label class="cn-field"><span>Overhead <b>bits</b></span><input type="number" data-t="txOverhead" min="0" max="10000" value="0"></label>
              <label class="cn-field"><span>Hops <b>routers</b></span><input type="number" data-t="txHops" min="1" max="8" value="1"></label>
            </div>
            <div class="cn-row" style="margin-top:9px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="txRun">▶ Calculate delay</button>
              <button type="button" class="cn-btn cn-sm" data-t="txSave">💾 Save experiment</button>
            </div>
            <div class="cn-note bad" data-t="txErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-t="txStats" style="margin-top:10px"></div>
            <div class="cn-note" data-t="txExplain" style="margin-top:8px"></div>
            <div data-t="txCompare" style="margin-top:9px"></div>
          </div>
        `),

        /* -------------------------------------------------- 5 STEP EXECUTION */
        U.stage('transmission', 5, 'Step execution: simplex, half-duplex and full-duplex', 'Step execution · cn_duplex_sim', `
          <p>Run each duplex mode with the same frames and watch the timeline. Blocks on the top lane are DATA frames from sender to receiver; blocks on the bottom lane are ACKs back. In <b>simplex</b> there are no ACKs; in <b>half-duplex</b> both directions share one channel so a sender must wait; in <b>full-duplex</b> DATA and ACKs overlap and the total time drops.</p>
          <div class="cn-card">
            <div class="cn-row" style="align-items:flex-end">
              ${U.seg('data-t="dupSeg"', [['Simplex', '0'], ['Half-duplex', '1'], ['Full-duplex', '2']], 2)}
            </div>
            <div class="cn-grid3" style="margin-top:9px">
              <label class="cn-field"><span>Frames</span><input type="number" data-t="dupFrames" min="1" max="6" value="3"></label>
              <label class="cn-field"><span>Frame size <b>bits</b></span><input type="number" data-t="dupBits" min="2" max="60" value="10"></label>
              <label class="cn-field"><span>ACK size <b>bits</b></span><input type="number" data-t="dupAck" min="0" max="20" value="2"></label>
              <label class="cn-field"><span>Propagation <b>ticks</b></span><input type="number" data-t="dupProp" min="0" max="8" value="2"></label>
            </div>
            <div class="cn-row" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="dupRun">▶ Run timeline</button>
              <span style="color:var(--rr-muted);font-size:12px">view all three modes and step a timeline to complete the task</span>
            </div>
            <div class="cn-note bad" data-t="dupErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-t="dupStats" style="margin-top:9px"></div>
            <div class="cn-canvas-wrap" style="margin-top:9px"><canvas data-t="dupCanvas" aria-label="Duplex timeline chart"></canvas></div>
            <div data-t="dupPlayer" style="margin-top:8px"></div>
            <div class="cn-note" data-t="dupNote" style="margin-top:8px"></div>
            <div class="cn-trace" data-t="dupTrace" style="margin-top:8px"></div>
          </div>
        `),

        /* ---------------------------------------------------- 6 BREAK & DEBUG */
        U.stage('transmission', 6, 'Break & debug: bandwidth is zero', 'Debug · fix the broken link parameters', `
          <div class="cn-note bad" style="margin-bottom:8px"><b>Incident:</b> the delay calculator below refuses to run — the link was configured with <b>0 Mbps</b>. One of the fields is invalid. Find the cause from the engine error, fix the value and run the calculation again.</div>
          <div class="cn-card">
            <div class="cn-grid3">
              <label class="cn-field"><span>Payload <b>bytes</b></span><input type="number" data-t="dbgPayload" min="1" value="1500"></label>
              <label class="cn-field"><span>Bandwidth <b>Mbps</b></span><input type="number" data-t="dbgBw" min="0" step="0.1" value="0"></label>
              <label class="cn-field"><span>Distance <b>km</b></span><input type="number" data-t="dbgDist" min="0" value="50"></label>
            </div>
            <div class="cn-row" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="dbgRun">▶ Run calculation</button>
              <span style="color:var(--rr-muted);font-size:12px">propagation speed 200,000 km/s, no overhead, 1 hop</span>
            </div>
            <div class="cn-note bad" data-t="dbgMsg" style="margin-top:9px"></div>
            <div class="cn-stats" data-t="dbgStats" style="margin-top:9px"></div>
          </div>
        `),
      ].join('');

      U.anchors(host, 'transmission');

      /* ================================================== BASE CONVERTER */
      const baseState = { base: 10, last: null };
      function runBase(fromUser) {
        const raw = $('[data-t="baseInput"]').value;
        const r = ctx.callText('cn_base_convert', raw, baseState.base);
        const errBox = $('[data-t="baseErr"]'), stats = $('[data-t="baseStats"]'), note = $('[data-t="baseNote"]');
        baseState.last = r;
        if (!r.ok) {
          errBox.hidden = false; errBox.textContent = r.error || 'Conversion failed';
          stats.innerHTML = ''; note.innerHTML = '';
          if (fromUser) ctx.toast('Conversion error — check the digits for the chosen base');
          return;
        }
        errBox.hidden = true;
        stats.innerHTML = [
          ctx.stat('Binary', H(r.bin)), ctx.stat('Octal', H(r.oct)), ctx.stat('Decimal', H(r.dec)), ctx.stat('Hex', H(r.hex)),
          ctx.stat('Bit length', r.bitLength), ctx.stat('1-bits', r.oneBits + ' / ' + (r.oneBits + r.zeroBits)),
        ].join('');
        note.innerHTML = 'Nibbles: <span class="cn-chip">' + (r.nibbleGroups || []).map(H).join('</span> <span class="cn-chip">') + '</span> · Base ' + r.base + ' input read as <b>' + H(r.value) + '</b>. ' + H(r.note || '');
        if (fromUser && r.ok && r.bitLength >= 8) ctx.complete('transmission-base');
      }
      U.bindSeg(host, 'data-t="baseSeg"', val => { baseState.base = +val; runBase(true); });
      $('[data-t="baseRun"]').addEventListener('click', () => runBase(true));
      $('[data-t="baseInput"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); runBase(true); } });
      $$('[data-t="basePreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-t="baseInput"]').value = b.dataset.v;
        baseState.base = +b.dataset.base;
        $$('[data-t="baseSeg"] button').forEach(x => x.classList.toggle('active', +x.dataset.val === baseState.base));
        runBase(true);
      }));

      /* ===================================================== TEXT ENCODER */
      function runText(fromUser) {
        const raw = $('[data-t="txtInput"]').value;
        const r = ctx.callText('cn_ascii_bits', raw);
        const errBox = $('[data-t="txtErr"]'), stats = $('[data-t="txtStats"]'), bits = $('[data-t="txtBits"]'), tbl = $('[data-t="txtTable"]');
        if (!r.ok) {
          errBox.hidden = false; errBox.textContent = r.error || 'Encoding failed';
          stats.innerHTML = ''; bits.innerHTML = ''; tbl.innerHTML = '';
          return;
        }
        errBox.hidden = true;
        stats.innerHTML = [
          ctx.stat('Characters', r.count), ctx.stat('UTF-8 bytes', r.bytes.length), ctx.stat('Bits', r.bitCount),
          ctx.stat('1-bits', r.bitString.split('').filter(c => c === '1').length),
        ].join('');
        bits.innerHTML = (r.bitString.length <= 128 ? ctx.bitRow(r.bitString) : '<span style="color:var(--rr-muted);font-size:12px">' + r.bitCount + ' bits (too long to show individually)</span>');
        tbl.innerHTML = ctx.table(['Char', 'Code', 'Binary', 'Hex', 'UTF-8', 'Parity'], r.chars.map(c => [
          '<b>' + H(c.ch === ' ' ? '␠' : c.ch) + '</b>', c.code, H(c.bin), H(c.hex), H(c.utf8Hex), String(c.parityBit),
        ]));
        if (fromUser) ctx.complete('transmission-bits');
      }
      $('[data-t="txtRun"]').addEventListener('click', () => runText(true));
      $('[data-t="txtInput"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); runText(true); } });
      $$('[data-t="txtPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-t="txtInput"]').value = b.dataset.v; runText(true); }));
      runBase(false);
      runText(false);

      /* =================================================== DELAY CALCULATOR */
      const txState = { last: null, label: '' };
      function runTx(fromUser) {
        const payload = Math.round(+$('[data-t="txPayload"]').value);
        const bps = +$('[data-t="txBw"]').value;
        const dist = +$('[data-t="txDist"]').value;
        const speed = +$('[data-t="txSpeed"]').value;
        const overhead = Math.round(+$('[data-t="txOverhead"]').value);
        const hops = Math.round(+$('[data-t="txHops"]').value);
        ctx.wasm.cn_tx_calc(payload, bps, dist, speed, overhead, hops);
        const r = ctx.out();
        const errBox = $('[data-t="txErr"]'), stats = $('[data-t="txStats"]'), explain = $('[data-t="txExplain"]'), cmp = $('[data-t="txCompare"]');
        if (!r.ok) {
          errBox.hidden = false; errBox.textContent = r.error || 'Invalid delay inputs';
          stats.innerHTML = ''; explain.innerHTML = ''; cmp.innerHTML = ''; txState.last = null;
          return;
        }
        errBox.hidden = true;
        txState.last = r;
        const bpsLbl = $('[data-t="txBw"]').selectedOptions[0].textContent;
        txState.label = r.payloadBytes + ' B @ ' + bpsLbl + ', ' + r.distanceKm + ' km, ' + r.hops + ' hop(s)';
        stats.innerHTML = [
          ctx.stat('Transmission', ctx.fmt(r.serialTxMs, 3) + ' ms'),
          ctx.stat('Propagation', ctx.fmt(r.propMs, 3) + ' ms'),
          ctx.stat('Total serial', ctx.fmt(r.serialTotalMs, 3) + ' ms'),
          ctx.stat('RTT', ctx.fmt(r.rttMs, 3) + ' ms'),
          ctx.stat('Parallel tx', ctx.fmt(r.parallelTxMs, 3) + ' ms'),
          ctx.stat('Parallel total', ctx.fmt(r.parallelTotalMs, 3) + ' ms'),
          ctx.stat('Speed-up', r.speedup + '×'),
          ctx.stat('Bits in flight', r.bitsInFlight),
          ctx.stat('BDP', ctx.fmt(r.bdpBytes, 1) + ' B'),
          ctx.stat('Effective', H(r.effectiveThroughputLabel)),
        ].join('');
        explain.innerHTML = '<b>' + H(r.explanation || '') + '</b>' +
          '<div style="margin-top:6px;color:var(--rr-muted)">Total bits = payload × 8 + overhead = ' + r.totalBits + ' bits. Serial sends 1 bit per wire; parallel sends 8 bits at once, so its transmit time is ÷ 8 but skew limits distance in practice.</div>';
        cmp.innerHTML = ctx.table(['Mode', 'Bits', 'Transmit (ms)', 'Propagation (ms)', 'Total (ms)'], [
          ['Serial', r.totalBits, ctx.fmt(r.serialTxMs, 3), ctx.fmt(r.propMs, 3), ctx.fmt(r.serialTotalMs, 3)],
          ['Parallel (8 wires)', r.totalBits, ctx.fmt(r.parallelTxMs, 3), ctx.fmt(r.propMs, 3), ctx.fmt(r.parallelTotalMs, 3) + ' (× ' + r.hops + ' hop)'],
        ]);
        if (fromUser) ctx.complete('transmission-delay');
      }
      $('[data-t="txRun"]').addEventListener('click', () => runTx(true));
      $('[data-t="txBw"]').addEventListener('change', () => runTx(true));
      $('[data-t="txSpeed"]').addEventListener('change', () => runTx(true));
      $$('[data-t="txPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-t="txPayload"]').value = b.dataset.p;
        $('[data-t="txBw"]').value = String(+b.dataset.bw);
        $('[data-t="txDist"]').value = b.dataset.d;
        $('[data-t="txSpeed"]').value = b.dataset.sp;
        $('[data-t="txOverhead"]').value = b.dataset.ov;
        $('[data-t="txHops"]').value = b.dataset.hops;
        runTx(true);
      }));
      $('[data-t="txSave"]').addEventListener('click', () => {
        const r = txState.last;
        if (!r || !r.ok) { ctx.toast('Calculate a valid delay result first'); return; }
        ctx.saveExperiment('Delay — ' + txState.label + ' → tx ' + ctx.fmt(r.serialTxMs, 2) + ' ms + prop ' + ctx.fmt(r.propMs, 2) + ' ms = ' + ctx.fmt(r.serialTotalMs, 2) + ' ms, BDP ' + ctx.fmt(r.bdpBytes, 1) + ' B');
      });
      runTx(false);

      /* ===================================================== DUPLEX TIMELINE */
      const DUP = { mode: 2, seen: new Set(), acted: false, res: null, k: 0, userRun: false };
      const dupCanvas = $('[data-t="dupCanvas"]');
      const MODE_COL = { 0: 'Simplex', 1: 'Half-duplex', 2: 'Full-duplex' };
      function dupRun(fromUser) {
        const frames = Math.round(+$('[data-t="dupFrames"]').value);
        const frameBits = Math.round(+$('[data-t="dupBits"]').value);
        const ackBits = Math.round(+$('[data-t="dupAck"]').value);
        const propTicks = Math.round(+$('[data-t="dupProp"]').value);
        ctx.wasm.cn_duplex_sim(DUP.mode, frames, frameBits, ackBits, propTicks);
        const r = ctx.out();
        const errBox = $('[data-t="dupErr"]');
        DUP.userRun = !!fromUser;
        if (!r.ok) {
          errBox.hidden = false; errBox.textContent = r.error || 'Invalid duplex parameters';
          DUP.res = null;
          $('[data-t="dupStats"]').innerHTML = ''; $('[data-t="dupTrace"]').innerHTML = ''; $('[data-t="dupNote"]').innerHTML = '';
          dupPlayer.setIndex(0, true);
          return;
        }
        errBox.hidden = true;
        DUP.res = r;
        if (fromUser) { DUP.seen.add(DUP.mode); checkDup(); }
        $('[data-t="dupStats"]').innerHTML = [
          ctx.stat('Mode', H(r.modeName)), ctx.stat('Total ticks', r.totalTicks),
          ctx.stat('Events', r.events.length), ctx.stat('Link utilisation', ctx.fmt((r.efficiency || 0) * 100, 1) + '%'),
        ].join('');
        $('[data-t="dupTrace"]').innerHTML = r.events.map((e, i) =>
          `<div class="cn-ev${i === DUP.k ? ' cur' : ''}"><span class="cn-ev-t">t=${e.t}</span><span class="cn-ev-d"><span class="cn-ev-tag">${e.kind === 'ack' ? 'ACK' : 'DATA'}</span>F${e.frame}: ${e.from} → ${e.to}, ${e.dur} tick(s), ends t=${e.t + e.dur}</span></div>`).join('');
        dupPlayer.setIndex(0, true);
      }
      function checkDup() {
        if (DUP.seen.size === 3 && DUP.acted) ctx.complete('transmission-duplex');
      }
      function drawDup() {
        const fit = ctx.fitCanvas(dupCanvas); if (!fit) return;
        const { g, W, H } = fit, P = ctx.palette(), r = DUP.res;
        g.clearRect(0, 0, W, H);
        if (!r || !r.ok) { ctx.text(g, 'Pick a mode and run the timeline', W / 2, H / 2, { color: P.muted, align: 'center', font: '600 12px ui-sans-serif, system-ui, sans-serif' }); return; }
        const left = Math.max(46, W * 0.12), right = W - 12, top = 28, bot = H - 24;
        const total = Math.max(1, r.totalTicks), xFor = t => left + (t / total) * (right - left);
        const ySend = top + (bot - top) * 0.28, yRec = top + (bot - top) * 0.72;
        // lanes
        g.save(); g.fillStyle = ctx.rgba(P.teal, 0.05); ctx.roundRect(g, left - 6, ySend - 20, right - left + 12, 40, 10); g.fill(); g.restore();
        g.save(); g.fillStyle = ctx.rgba(P.violet, 0.05); ctx.roundRect(g, left - 6, yRec - 20, right - left + 12, 40, 10); g.fill(); g.restore();
        ctx.text(g, 'Sender', left - 10, ySend, { color: P.muted, align: 'right', font: '700 9.5px ui-sans-serif, system-ui, sans-serif' });
        ctx.text(g, 'Receiver', left - 10, yRec, { color: P.muted, align: 'right', font: '700 9.5px ui-sans-serif, system-ui, sans-serif' });
        // axis
        g.save(); g.strokeStyle = P.line; g.lineWidth = 1; g.beginPath(); g.moveTo(left, bot + 8); g.lineTo(right, bot + 8); g.stroke(); g.restore();
        const stepT = Math.max(1, Math.ceil(total / 8));
        for (let t = 0; t <= total; t += stepT) {
          const x = xFor(t);
          g.save(); g.strokeStyle = ctx.rgba(P.line, 0.55); g.setLineDash([2, 4]); g.beginPath(); g.moveTo(x, top - 8); g.lineTo(x, bot + 8); g.stroke(); g.restore();
          ctx.text(g, 't=' + t, x, bot + 19, { color: P.muted, align: 'center', font: '600 8.5px ui-monospace, monospace' });
        }
        (r.receipts || []).forEach(rc => {
          g.save(); g.strokeStyle = P.green; g.lineWidth = 1.6; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(xFor(rc.t), yRec - 20); g.lineTo(xFor(rc.t), yRec + 20); g.stroke(); g.restore();
        });
        r.events.forEach((e, i) => {
          const x1 = xFor(e.t), x2 = xFor(e.t + e.dur);
          const isAck = e.kind === 'ack', y = isAck ? yRec + 7 : ySend - 7;
          const cur = i === DUP.k;
          g.save(); g.fillStyle = isAck ? ctx.rgba(P.violet, cur ? 0.9 : 0.55) : ctx.rgba(P.orange, cur ? 0.95 : 0.6);
          if (cur) { g.strokeStyle = P.ink; g.lineWidth = 2; } else { g.strokeStyle = 'transparent'; }
          ctx.roundRect(g, x1 + 1, y, Math.max(3, x2 - x1 - 2), 14, 4); g.fill(); if (cur) g.stroke(); g.restore();
          const w = x2 - x1;
          if (w > 24) ctx.text(g, (isAck ? 'ACK ' : 'F') + e.frame, (x1 + x2) / 2, y + 7, { color: '#fff', align: 'center', font: '700 9px ui-monospace, monospace' });
          if (cur) {
            g.save(); g.strokeStyle = P.orange; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x1, top - 8); g.lineTo(x1, bot + 8); g.stroke(); g.restore();
          }
        });
        ctx.text(g, r.modeName + ' · ' + r.frames + ' frames · ' + r.totalTicks + ' ticks', right, 12, { color: P.muted, align: 'right', font: '700 9.5px ui-monospace, monospace', maxWidth: W - 60 });
      }
      const dupWrap = document.createElement('div');
      dupWrap.innerHTML = ctx.playerUI();
      $('[data-t="dupPlayer"]').appendChild(dupWrap);
      dupWrap.addEventListener('click', ev => { if (ev.target.closest('[data-pact]')) { DUP.acted = true; } });
      const dupPlayer = ctx.player(dupWrap, {
        count: () => (DUP.res && DUP.res.ok && DUP.res.events.length) ? DUP.res.events.length : 1,
        interval: 650,
        render(k) {
          DUP.k = k;
          const r = DUP.res;
          const note = $('[data-t="dupNote"]'), trace = $('[data-t="dupTrace"]');
          if (!r || !r.ok || !r.events.length) { note.textContent = ''; drawDup(); return; }
          const e = r.events[Math.min(k, r.events.length - 1)];
          const msg = e.kind === 'ack'
            ? 'Event ' + (k + 1) + ' / ' + r.events.length + ' · t=' + e.t + ': receiver sends ACK for frame ' + e.frame + ' (' + e.dur + ' ticks, arrives t=' + (e.t + e.dur) + ').'
            : 'Event ' + (k + 1) + ' / ' + r.events.length + ' · t=' + e.t + ': sender transmits frame ' + e.frame + ' (' + e.dur + ' ticks, first bit reaches receiver at t=' + (e.t + e.dur + r.propTicks) + ').';
          note.innerHTML = '<b>' + H(r.modeName) + ':</b> ' + H(msg) + ' ' + H(r.explanation || '');
          trace.querySelectorAll('.cn-ev').forEach((el, i) => el.classList.toggle('cur', i === k));
          drawDup();
          if (DUP.acted && k === r.events.length - 1) checkDup();
        },
      });
      function setDupMode(mode, fromUser) {
        DUP.mode = mode;
        $$('[data-t="dupSeg"] button').forEach(b => b.classList.toggle('active', +b.dataset.val === mode));
        dupRun(fromUser);
      }
      U.bindSeg(host, 'data-t="dupSeg"', val => { DUP.acted = true; setDupMode(+val, true); });
      $('[data-t="dupRun"]').addEventListener('click', () => dupRun(true));
      ['dupFrames', 'dupBits', 'dupAck', 'dupProp'].forEach(k => $('[data-t="' + k + '"]').addEventListener('change', () => dupRun(true)));
      draws.push(drawDup);
      dupRun(false);

      /* ======================================================= DEBUG (s6) */
      function runDbg(fromUser) {
        const payload = Math.round(+$('[data-t="dbgPayload"]').value);
        const bwMbps = +$('[data-t="dbgBw"]').value;
        const dist = +$('[data-t="dbgDist"]').value;
        ctx.wasm.cn_tx_calc(payload, (isFinite(bwMbps) ? bwMbps : 0) * 1e6, dist, 200000, 0, 1);
        const r = ctx.out();
        const msg = $('[data-t="dbgMsg"]'), stats = $('[data-t="dbgStats"]');
        if (!r.ok) {
          msg.className = 'cn-note bad';
          msg.innerHTML = '<b>Engine rejected the link:</b> <code>' + H(r.error || 'invalid input') + '</code>' + (fromUser ? ' <em>Still broken — fix the field and run again.</em>' : '');
          stats.innerHTML = '';
          return;
        }
        msg.className = 'cn-note good';
        msg.innerHTML = '✓ Link is valid now: ' + r.totalBits + ' bits at ' + H(r.bandwidthLabel) + ' takes <b>' + ctx.fmt(r.serialTxMs, 3) + ' ms</b> to transmit plus <b>' + ctx.fmt(r.propMs, 3) + ' ms</b> propagation = <b>' + ctx.fmt(r.serialTotalMs, 3) + ' ms</b> total.';
        stats.innerHTML = [
          ctx.stat('Transmission', ctx.fmt(r.serialTxMs, 3) + ' ms'),
          ctx.stat('Propagation', ctx.fmt(r.propMs, 3) + ' ms'),
          ctx.stat('Total', ctx.fmt(r.serialTotalMs, 3) + ' ms'),
          ctx.stat('RTT', ctx.fmt(r.rttMs, 3) + ' ms'),
        ].join('');
        if (fromUser) ctx.complete('transmission-debug');
      }
      $('[data-t="dbgRun"]').addEventListener('click', () => runDbg(true));
      $('[data-t="dbgBw"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); runDbg(true); } });
      runDbg(false);
    },
  });
})();
