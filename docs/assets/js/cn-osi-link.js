/* ==========================================================================
   CN Lab — Module 3 (OSI & TCP/IP Models) + Module 4 (Framing & Data Link).
   Real Rust/WASM calls: cn_encap, cn_charcount, cn_bitstuff, cn_bitdestuff,
   cn_byte_stuff, cn_byte_destuff, cn_hdlc_frame, cn_hdlc_parse, cn_ppp_frame,
   cn_mac_parse.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  /* ====================================================================== */
  /* MODULE 3 — OSI & TCP/IP MODELS                                         */
  /* ====================================================================== */
  CN.register('osi', {
    title: 'OSI & TCP/IP Models',
    level: 'Beginner',
    summary: 'Why networking is layered, the seven OSI layers mapped to the TCP/IP model, and how data grows headers as it is encapsulated down the stack and stripped on the way back up.',
    tasks: [
      { id: 'osi-layers', label: 'Explore all seven OSI layers' },
      { id: 'osi-encap', label: 'Step through encapsulation and decapsulation of a message' },
      { id: 'osi-quiz', label: 'Pass the Module 3 knowledge check' },
    ],
    quiz: [
      {
        q: 'Which OSI layer sits closest to the user and carries application data such as HTTP messages?',
        options: ['Layer 1 — Physical', 'Layer 3 — Network', 'Layer 5 — Session', 'Layer 7 — Application'],
        answer: 3,
        why: 'Layer 7 (Application) is where user-facing protocols such as HTTP, DNS, SMTP and FTP live. It produces the raw data that lower layers will encapsulate.',
      },
      {
        q: 'At which OSI layer does a router make forwarding decisions based on IP addresses?',
        options: ['Layer 1 — Physical', 'Layer 2 — Data Link', 'Layer 3 — Network', 'Layer 4 — Transport'],
        answer: 2,
        why: 'The Network layer (Layer 3) handles logical addressing (IP) and routing. Routers are Layer 3 devices; switches are Layer 2.',
      },
      {
        q: 'What is the PDU (protocol data unit) of the transport layer?',
        options: ['Data', 'Segment', 'Packet', 'Frame'],
        answer: 1,
        why: 'At the transport layer, TCP calls its PDU a segment and UDP calls it a datagram. The network layer creates packets, the data link layer creates frames, and the physical layer sends bits.',
      },
      {
        q: 'What does encapsulation mean?',
        options: [
          'Encrypting a message before sending it',
          'Each layer adds its own header (and sometimes a trailer) around the data received from the layer above',
          'Compressing a packet to make it smaller',
          'Splitting one message across many separate wires',
        ],
        answer: 1,
        why: 'Going down the stack, every layer wraps the upper-layer PDU with its own control information. On the receiving host, decapsulation removes those headers one by one.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-o-s1"><b>1</b> The seven layers</a>
          <a href="#cn-o-s2"><b>2</b> Encapsulation journey</a>
        </div>

        <section class="cn-stage" id="cn-o-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>Layered thinking: OSI vs TCP/IP</h4><small>Layer explorer</small></div>
          <p>Networks are built in <b>layers</b> so each problem can be solved independently. The <b>OSI reference model</b> describes seven layers from physical signals up to user applications. The <b>TCP/IP model</b> that the Internet actually runs condenses these into four practical layers. Layering means a browser does not need to know whether it is running on Wi-Fi or fibre, and a new application can use the same TCP/IP stack unchanged.</p>
          <p>Data moves <b>down</b> the sender's stack (each layer adds a header — and sometimes a trailer), crosses the network, then moves <b>up</b> the receiver's stack where each layer removes its header. This is <b>encapsulation</b> and <b>decapsulation</b>.</p>
          ${ctx.note('<b>Real-world:</b> When you open a website, your browser speaks HTTP (Layer 7) over TLS (between Layers 4 and 7), TCP (Layer 4), IP (Layer 3), Ethernet or Wi-Fi (Layers 2 and 1). A packet capture in Wireshark shows exactly this nested structure.')}
          <div class="cn-layout" style="margin-top:10px">
            <div class="cn-card">
              <h4>The seven OSI layers <small style="font-weight:500;color:var(--rr-muted)">— select each layer</small></h4>
              <div class="cn-stack" style="gap:5px" data-o="layerList"></div>
              <div class="cn-note" style="margin-top:9px">Mnemonic top → bottom: <b>All People Seem To Need Data Processing</b> · bottom → top: <b>Please Do Not Throw Sausage Pizza Away</b>.</div>
            </div>
            <div class="cn-card cn-flat">
              <h4>Layer detail</h4>
              <div data-o="layerDetail"></div>
            </div>
          </div>
          <div class="cn-card cn-flat" style="margin-top:12px">
            <h4>How OSI maps onto the four-layer TCP/IP model</h4>
            ${ctx.table(['TCP/IP layer', 'OSI layers', 'Typical protocols', 'Main job'], [
              ['Application', '7 Application · 6 Presentation · 5 Session', 'HTTP(S), DNS, SMTP, SSH, FTP, TLS', 'User services, data representation, sessions'],
              ['Transport', '4 Transport', 'TCP, UDP, QUIC', 'End-to-end delivery, ports, reliability or speed'],
              ['Internet', '3 Network', 'IPv4, IPv6, ICMP, routing protocols', 'Logical addressing, routing packets between networks'],
              ['Network access', '2 Data Link · 1 Physical', 'Ethernet, Wi-Fi, ARP, PPP', 'Framing, MAC addressing, media access, signals'],
            ])}
            <div class="cn-note" style="margin-top:8px">The four-layer TCP/IP model is what real stacks implement; OSI is still useful vocabulary for talking precisely about where a protocol or device lives.</div>
          </div>
        </section>

        <section class="cn-stage" id="cn-o-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>Encapsulation journey</h4><small>cn_encap — step-by-step</small></div>
          <p>Type a message and watch it become a <b>TCP segment</b>, an <b>IPv4 packet</b>, an <b>Ethernet frame</b> and finally <b>bits on the wire</b>. Use <b>Prev / Play / Next / End</b> to step down the sender's stack (encapsulation) and back up the receiver's stack (decapsulation). At every step the Rust engine shows the real header bytes, fields and the checksum it computed.</p>
          ${ctx.note('<b>Real-world:</b> Encapsulation is why a single Ethernet frame can carry an IP packet whose payload is a TCP segment whose payload is an HTTP request. Each layer only reads its own header.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Encapsulate a message <small style="font-weight:500;color:var(--rr-muted)">— from cn_encap</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Application message</span><input type="text" data-o="encIn" value="Hello Rust" maxlength="120" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-o="encGo" style="min-height:42px">Encapsulate →</button>
            </div>
            <div class="cn-note bad" data-o="encErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-o="encStats" style="margin-top:9px"></div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-o="encCanvas" aria-label="Bar chart of data unit size at each network layer"></canvas></div>
            <div data-o="encPlayer" style="margin-top:9px"></div>
            <div class="cn-note" data-o="encStepNote" style="margin-top:8px"></div>
            <div class="cn-grid2" style="margin-top:10px;align-items:start">
              <div class="cn-stack" data-o="encStack"></div>
              <div class="cn-stack" data-o="encDetail"></div>
            </div>
            <div class="cn-chips" data-o="encOrder" style="margin-top:9px"></div>
          </div>
        </section>`;

      /* ---------------------------------------------------------- layers */
      const LAYERS = [
        { n: 7, name: 'Application', tcpip: 'Application', pdu: 'Data', role: 'The layer the user and application software actually talk to: web pages, email, name lookups, file transfers and chat. It defines the message format and the rules for exchanging it.', protocols: 'HTTP/HTTPS, DNS, SMTP, IMAP, FTP, SSH, WebSocket', devices: 'End hosts: browsers, servers, phones (plus Layer 7 gateways and proxies)', example: 'Your browser builds an HTTP GET request for /index.html.', pduNote: 'Data / message' },
        { n: 6, name: 'Presentation', tcpip: 'Application', pdu: 'Data', role: 'Translates between system data formats and a common network format: character encoding, compression and encryption. In TCP/IP this job is handled by libraries and protocols such as TLS rather than a separate layer.', protocols: 'TLS/SSL, UTF-8, JPEG, GIF, MPEG, gzip', devices: 'Typically software run on end hosts', example: 'TLS encrypts the HTTP message before TCP sends it.', pduNote: 'Data' },
        { n: 5, name: 'Session', tcpip: 'Application', pdu: 'Data', role: 'Establishes, manages and ends conversations (sessions) between applications: opening a dialogue, checkpointing long transfers and closing cleanly. In practice TCP connections and application protocols like HTTP cookies carry most of this.', protocols: 'RPC, SOCKS, NetBIOS, session handling inside HTTP/TLS', devices: 'End hosts and application servers', example: 'A login session stays alive across several HTTP requests.', pduNote: 'Data' },
        { n: 4, name: 'Transport', tcpip: 'Transport', pdu: 'Segment', role: 'Delivers data process-to-process using port numbers. TCP provides connection setup, ordered reliable delivery, flow control and congestion control; UDP offers a minimal, connectionless datagram service. It segments large messages and reassembles them at the receiver.', protocols: 'TCP, UDP, QUIC, SCTP', devices: 'End hosts only (firewalls inspect ports as stateful L4 filters)', example: 'TCP splits a file into numbered segments and retransmits any that are lost.', pduNote: 'Segment (TCP) / datagram (UDP)' },
        { n: 3, name: 'Network', tcpip: 'Internet', pdu: 'Packet', role: 'Moves packets between networks using logical addresses (IPv4/IPv6). Routers examine the destination address, pick the best next hop from a routing table and decrement the TTL. Fragmentation and ICMP error reporting also live here.', protocols: 'IPv4, IPv6, ICMP, ICMPv6, OSPF, BGP', devices: 'Routers, Layer 3 switches, firewalls', example: 'A router forwards a packet from your 192.168.1.0/24 LAN toward a web server on another network.', pduNote: 'Packet / datagram' },
        { n: 2, name: 'Data Link', tcpip: 'Network access', pdu: 'Frame', role: 'Turns packets into frames for one link at a time: adds MAC addresses, detects errors with an FCS (CRC) and controls access to the shared medium. Switches forward frames by MAC address; ARP resolves IP addresses to MAC addresses.', protocols: 'Ethernet (802.3), Wi-Fi (802.11), PPP, HDLC, ARP', devices: 'Switches, bridges, access points, NICs', example: 'An Ethernet switch delivers a frame to the port where the destination MAC was learned.', pduNote: 'Frame' },
        { n: 1, name: 'Physical', tcpip: 'Network access', pdu: 'Bits', role: 'Transmits raw bits as electrical, optical or radio signals over the medium. It defines connectors, pinouts, voltages, modulation, line coding and data rates — and nothing about meaning.', protocols: 'Ethernet PHYs, fibre (1000BASE-SX), Wi-Fi radio, DSL, USB', devices: 'Cables, connectors, hubs, repeaters, transceivers, radio antennas', example: 'The NIC sends an Ethernet frame as 1-0 voltage transitions with a preamble and SFD.', pduNote: 'Bits / symbols' },
      ];
      const seenLayers = new Set();
      const layerList = $('[data-o="layerList"]');
      const layerDetail = $('[data-o="layerDetail"]');
      layerList.innerHTML = LAYERS.map(l => `<button type="button" class="cn-btn cn-sm" data-layer="${l.n}" aria-pressed="false" style="justify-content:flex-start;text-align:left;width:100%"><span style="display:inline-flex;width:22px;height:22px;align-items:center;justify-content:center;border-radius:7px;background:var(--rr-panel-2);font:700 11px ui-monospace,monospace;margin-right:7px">${l.n}</span><span style="font-weight:650">${l.name}</span><small style="margin-left:auto;color:var(--rr-muted);font:600 10px ui-monospace,monospace">${l.pdu}</small></button>`).join('');
      function renderLayer(n) {
        const l = LAYERS.find(x => x.n === n) || LAYERS[0];
        layerDetail.innerHTML = `
          <h4 style="font-size:16px;margin-bottom:5px">Layer ${l.n} · ${l.name}</h4>
          <p style="margin-bottom:8px">${ctx.esc(l.role)}</p>
          ${ctx.table(['Detail', 'Value'], [
            ['TCP/IP layer', ctx.esc(l.tcpip)],
            ['PDU', ctx.esc(l.pduNote)],
            ['Protocols', ctx.esc(l.protocols)],
            ['Devices / where', ctx.esc(l.devices)],
            ['Real-world example', ctx.esc(l.example)],
          ])}
          <div class="cn-chips" style="margin-top:8px">
            ${LAYERS.map(x => `<span class="cn-chip" style="${x.n === l.n ? 'border-color:var(--cn-a);color:var(--cn-a)' : ''}" title="${x.name}">L${x.n}</span>`).join('')}
          </div>`;
        layerList.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.layer === l.n ? 'true' : 'false'));
        layerList.querySelectorAll('[data-layer]').forEach(b => {
          if (+b.dataset.layer === l.n) b.classList.add('cn-primary'); else b.classList.remove('cn-primary');
        });
      }
      layerList.addEventListener('click', ev => {
        const b = ev.target.closest('[data-layer]'); if (!b) return;
        const n = +b.dataset.layer;
        renderLayer(n); seenLayers.add(n);
        if (seenLayers.size === 7) ctx.complete('osi-layers');
      });
      renderLayer(7);

      /* ---------------------------------------------------------- encap */
      const STACK_IDS = ['app', 'transport', 'network', 'link', 'physical'];
      let encResult = null, encStep = 0;
      const encCanvas = $('[data-o="encCanvas"]');
      const encPlayerRoot = document.createElement('div');
      encPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-o="encPlayer"]').appendChild(encPlayerRoot);
      const encPlayer = ctx.player(encPlayerRoot, {
        count: () => 10,
        interval: 1100,
        render(k) { encStep = k; renderEncap(); },
      });
      function encLayerAt(k) {
        if (!encResult || !encResult.ok) return null;
        const isEncap = k < 5;
        const id = isEncap ? encResult.encapOrder[k] : encResult.decapOrder[k - 5];
        const idx = STACK_IDS.indexOf(id);
        const layer = encResult.layers[idx];
        return { phase: isEncap ? 'encap' : 'decap', id, idx, layer };
      }
      function drawEncapCanvas() {
        const fit = ctx.fitCanvas(encCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        if (!encResult || !encResult.ok) { ctx.text(g, 'Encapsulate a message to see the data unit grow', W / 2, H / 2, { color: P.muted, align: 'center', font: '600 12px ui-sans-serif, system-ui, sans-serif' }); return; }
        const cur = encLayerAt(encStep);
        const layers = encResult.layers;
        const maxBytes = Math.max.apply(null, layers.map(l => l.totalBytes || 1));
        const left = Math.max(62, W * 0.20), right = W - 42, top = 20, rowH = Math.min(38, (H - 34) / layers.length);
        const colFor = id => id === 'transport' ? P.orange : id === 'network' ? P.violet : id === 'link' ? P.sky : id === 'physical' ? P.green : P.teal;
        layers.forEach((l, i) => {
          const y = top + i * rowH; const isCur = cur && cur.idx === i;
          if (isCur) {
            g.save(); g.fillStyle = ctx.rgba(P.teal, 0.09); ctx.roundRect(g, 4, y - 2, W - 8, rowH - 4, 8); g.fill(); g.restore();
          }
          ctx.text(g, 'L' + l.num + ' ' + l.name, 8, y + rowH / 2 - 4, { color: isCur ? P.ink : P.muted, font: (isCur ? '700 ' : '600 ') + '10px ui-sans-serif, system-ui, sans-serif', maxWidth: left - 12 });
          ctx.text(g, l.pdu, 8, y + rowH / 2 + 8, { color: P.muted, font: '600 8.5px ui-monospace, monospace' });
          const barW = Math.max(3, ((right - left) * l.totalBytes) / maxBytes);
          const segs = [
            { v: l.headerBytes, c: P.sky, a: 0.55 },
            { v: l.payloadBytes, c: colFor(l.id), a: 0.4 },
            { v: l.trailerBytes, c: P.red, a: 0.5 },
          ];
          let x = left;
          segs.forEach(s => {
            if (!s.v) return;
            const w = (barW * s.v) / l.totalBytes;
            g.save(); g.fillStyle = ctx.rgba(s.c, s.a); g.strokeStyle = isCur ? P.ink : ctx.rgba(P.line2, 0.6); g.lineWidth = isCur ? 1.5 : 0.8;
            g.beginPath(); g.rect(x, y + 4, Math.max(1, w), rowH - 12); g.fill(); if (isCur) g.stroke(); g.restore();
            x += w;
          });
          ctx.text(g, l.totalBytes + ' B', right + 5, y + rowH / 2 - 3, { color: isCur ? P.ink : P.muted, font: '700 10px ui-monospace, monospace' });
        });
        ctx.text(g, 'header · payload · trailer   (current layer outlined)', W / 2, H - 8, { color: P.muted, align: 'center', font: '600 9px ui-monospace, monospace', maxWidth: W - 10 });
      }
      function renderEncap() {
        const err = $('[data-o="encErr"]');
        const stats = $('[data-o="encStats"]');
        const stack = $('[data-o="encStack"]');
        const detail = $('[data-o="encDetail"]');
        const stepNote = $('[data-o="encStepNote"]');
        const order = $('[data-o="encOrder"]');
        if (!encResult || !encResult.ok) {
          stats.innerHTML = ''; stack.innerHTML = ''; detail.innerHTML = ''; stepNote.textContent = ''; order.innerHTML = '';
          drawEncapCanvas(); return;
        }
        const r = encResult;
        stats.innerHTML = [
          ctx.stat('Message', r.messageBytes + ' B'),
          ctx.stat('Overhead', r.overheadBytes + ' B'),
          ctx.stat('Frame', r.frameBytes + ' B'),
          ctx.stat('On the wire', r.totalBits + ' bits'),
        ].join('');
        const cur = encLayerAt(encStep);
        stack.innerHTML = r.layers.map((l, i) => {
          const isCur = cur.idx === i;
          const seg = (cls, label, val, flex) => val > 0 ? `<span class="${cls}" style="flex:${val} 1 0;min-width:0">${label}</span>` : '';
          return `<div class="cn-layer${isCur ? ' cur' : ''}" style="${i > cur.idx ? 'opacity:.45' : ''}">
            <div class="cn-layer-head"><b>Layer ${l.num} · ${ctx.esc(l.name)}</b><small>${ctx.esc(l.pdu)} · ${l.totalBytes} B</small></div>
            <div class="cn-segbar">
              ${seg('hdr', 'HDR ' + l.headerBytes + 'B', l.headerBytes)}
              ${seg('pay', 'PAYLOAD ' + l.payloadBytes + 'B', l.payloadBytes)}
              ${seg('trl', 'FCS ' + l.trailerBytes + 'B', l.trailerBytes)}
            </div>
            <div class="cn-layer-sum">${ctx.esc(l.summary)}</div>
          </div>`;
        }).join('');
        // detail panel
        const l = cur.layer;
        const isEncap = cur.phase === 'encap';
        const phaseText = isEncap
          ? (cur.id === 'app'
            ? 'The application hands its raw message to the transport layer. No header is added here — the PDU is simply Data.'
            : `Encapsulation: the ${l.name} layer wraps the payload from the layer above into a <b>${ctx.esc(l.pdu)}</b>, adding a ${l.headerBytes}-byte header${l.trailerBytes ? ' and a ' + l.trailerBytes + '-byte trailer' : ''}.`)
          : (cur.id === 'app'
            ? 'Decapsulation is complete: the application receives the original message.'
            : `Decapsulation: the ${l.name} layer reads its header${l.trailerBytes ? ' and trailer' : ''}, validates it (including any checksum), removes it and passes the payload up to the next layer.`);
        const hexBlock = (label, hex) => {
          if (!hex) return '';
          return `<div><div style="font:700 10px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.05em;color:var(--rr-muted);margin:5px 0 3px">${label}</div>${ctx.hexdump(ctx.hexToBytes(hex))}</div>`;
        };
        detail.innerHTML = `<div class="cn-card cn-flat" style="border-color:var(--cn-a)">
          <h4>${isEncap ? '⬇ Encapsulating' : '⬆ Decapsulating'} · Layer ${l.num} ${ctx.esc(l.name)} <span class="cn-chip" style="margin-left:4px">${ctx.esc(l.pdu)}</span></h4>
          <p style="margin-bottom:8px">${phaseText}</p>
          <div class="cn-note" style="margin-bottom:8px">${ctx.esc(l.summary)}</div>
          ${l.checksumOk != null ? `<div class="cn-chips" style="margin-bottom:8px"><span class="cn-chip ${l.checksumOk ? 'good' : 'bad'}">${l.checksumOk ? '✓ checksum verified' : '✗ checksum mismatch'} ${ctx.esc(l.checksumHex || '')}</span><span class="cn-chip">${l.headerBytes} B header${l.trailerBytes ? ' + ' + l.trailerBytes + ' B trailer' : ''}</span></div>` : ''}
          ${ctx.table(['Field', 'Value'], (l.fields || []).map(f => [ctx.esc(f.name), ctx.esc(f.value) + (f.hex ? ' <small style="color:var(--rr-muted)">(' + ctx.esc(f.hex) + ')</small>' : '')]))}
          ${hexBlock('Header bytes (' + l.headerBytes + ' B)', l.headerHex)}
          ${hexBlock((isEncap ? 'Payload passed down' : 'Payload passed up') + ' (' + l.payloadBytes + ' B)', l.payloadHex)}
          ${hexBlock('Trailer / FCS (' + l.trailerBytes + ' B)', l.trailerHex)}
        </div>`;
        const total = 10;
        const label = isEncap ? 'Encapsulation' : 'Decapsulation';
        stepNote.innerHTML = `<b>Step ${encStep + 1} / ${total} · ${label}</b> — Layer ${l.num} ${ctx.esc(l.name)} (${ctx.esc(l.pdu)}, ${l.totalBytes} bytes)` +
          (encStep === 9 ? ' · <b style="color:var(--rr-green)">Journey complete:</b> the original message reaches the receiving application.' : '');
        if (encStep === 9 && r.messageBytes > 0) ctx.complete('osi-encap');
        order.innerHTML = '<span class="cn-chip">encap: ' + r.encapOrder.map(x => ctx.esc(x)).join(' → ') + '</span><span class="cn-chip">decap: ' + r.decapOrder.map(x => ctx.esc(x)).join(' → ') + '</span>';
        drawEncapCanvas();
      }
      function runEncap() {
        const text = $('[data-o="encIn"]').value;
        const err = $('[data-o="encErr"]');
        if (!text.length) { err.hidden = false; err.textContent = 'Enter a non-empty message to encapsulate.'; return; }
        const r = ctx.callText('cn_encap', text);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Engine could not encapsulate this message.'; encResult = null; renderEncap(); return; }
        err.hidden = true; encResult = r; encStep = 0;
        encPlayer.setIndex(0, true);
        drawEncapCanvas();
      }
      $('[data-o="encGo"]').addEventListener('click', runEncap);
      $('[data-o="encIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runEncap(); });

      ctx.onRedraw(() => { drawEncapCanvas(); });

      // initial
      encResult = ctx.callText('cn_encap', 'Hello Rust');
      if (encResult && encResult.ok) encPlayer.setIndex(0, true);
      else renderEncap();
    },
  });

  /* ====================================================================== */
  /* MODULE 4 — FRAMING & DATA LINK                                         */
  /* ====================================================================== */
  CN.register('framing', {
    title: 'Framing & Data Link Layer',
    level: 'Intermediate',
    summary: 'How receivers find frame boundaries: character count, bit stuffing and byte stuffing, then real HDLC/PPP frame builders and MAC address decoding.',
    tasks: [
      { id: 'framing-charcount', label: 'Frame a message longer than the character-count limit' },
      { id: 'framing-bitstuff', label: 'Stuff a bit stream with two inserted zeros and step to the end' },
      { id: 'framing-destuff', label: 'Destuff a stuffed bit stream and recover the original bits' },
      { id: 'framing-bytestuff', label: 'Frame and destuff a message containing ~ or }' },
      { id: 'framing-hdlc', label: 'Build an HDLC frame and verify its FCS by parsing it' },
      { id: 'framing-mac', label: 'Inspect unicast, multicast and broadcast MAC addresses' },
      { id: 'framing-quiz', label: 'Pass the Module 4 knowledge check' },
    ],
    quiz: [
      {
        q: 'Why does HDLC use bit stuffing?',
        options: [
          'To compress the payload before transmission',
          'To prevent payload data from containing the flag pattern 01111110, which would look like a frame boundary',
          'To encrypt the frame on the wire',
          'To add a MAC address to each frame',
        ],
        answer: 1,
        why: 'HDLC marks frame boundaries with the flag 01111110. After five consecutive 1s the sender always inserts a 0, so six 1s can never appear inside the payload — the receiver can safely recognise the flag.',
      },
      {
        q: 'After how many consecutive 1s does a bit-stuffing sender insert a 0?',
        options: ['Three', 'Four', 'Five', 'Six'],
        answer: 2,
        why: 'After every run of five 1s a 0 is inserted and the counter resets. This prevents six consecutive 1s from occurring before the flag.',
      },
      {
        q: 'In byte stuffing, how are the flag byte 0x7E and escape byte 0x7D transmitted inside the frame body?',
        options: ['0x7E → 0x7D 0x5E and 0x7D → 0x7D 0x5D', '0x7E → 0x7E 0x7E and 0x7D → 0x7D 0x7D', '0x7E → 0x7F and 0x7D → 0x7C', 'They are deleted from the payload'],
        answer: 0,
        why: 'The byte-stuffing escape is 0x7D. The flag 0x7E is sent as 0x7D 0x5E, and a literal 0x7D becomes 0x7D 0x5D, so the raw flag byte never appears inside a frame.',
      },
      {
        q: 'Which destination MAC address reaches every device on the local Ethernet segment?',
        options: ['00:1A:2B:3C:4D:5E', '01:00:5E:00:00:01', 'FF:FF:FF:FF:FF:FF', 'AA:BB:CC:DD:EE:FF'],
        answer: 2,
        why: 'FF:FF:FF:FF:FF:FF is the broadcast MAC address; every NIC on the LAN accepts it. 01:00:5E:... is an IPv4 multicast address, and AA:... is a locally administered unicast address.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const e = () => ctx.wasm;

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-f-s1"><b>1</b> Framing &amp; character count</a>
          <a href="#cn-f-s2"><b>2</b> Bit stuffing</a>
          <a href="#cn-f-s3"><b>3</b> Byte stuffing, HDLC &amp; PPP</a>
          <a href="#cn-f-s4"><b>4</b> MAC addresses</a>
        </div>

        <section class="cn-stage" id="cn-f-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>Finding the frame boundary</h4><small>Character-count framing</small></div>
          <p>A link layer must tell the receiver where one frame ends and the next begins. The simplest method is <b>character-count framing</b>: put a length field at the start of each frame telling how many payload bytes follow. Split a stream into chunks and each chunk becomes <code>[count][payload…]</code>.</p>
          <p>It works until the count byte itself is corrupted: if the first count is damaged, the receiver loses synchronisation for the following frame too. That weakness is why real protocols use <b>flag bytes with stuffing</b> or explicit length + CRC checks.</p>
          ${ctx.note('<b>Real-world:</b> Character count is rarely used alone. Modern Ethernet uses frame delimiters plus a length/type field and a CRC; HDLC and PPP use flag bytes; TCP uses sequence numbers (a byte-stream count) for the same idea at Layer 4.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Character-count framer <small style="font-weight:500;color:var(--rr-muted)">— from cn_charcount</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Payload text</span><input type="text" data-f="ccIn" value="HelloWorld" maxlength="80" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="flex:1 1 110px"><span>Max payload <b>1–32</b></span><input type="number" data-f="ccMax" min="1" max="32" value="4"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="ccGo" style="min-height:42px">Frame →</button>
            </div>
            <div class="cn-note bad" data-f="ccErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-f="ccStats" style="margin-top:9px"></div>
            <div data-f="ccFrames" style="margin-top:9px"></div>
            <div data-f="ccNotes" style="margin-top:9px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-f-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>Bit stuffing — step by step</h4><small>cn_bitstuff / cn_bitdestuff</small></div>
          <p>HDLC-style synchronous links mark each frame with the 8-bit flag <b>01111110</b>. To make sure the payload can never contain that pattern, the sender watches its bit stream: every time <b>five consecutive 1s</b> have been sent, it inserts a <b>0</b> immediately, then resets its counter. The receiver does the reverse — after five 1s it expects a stuffed 0, deletes it and carries on.</p>
          <div class="cn-note" style="margin-top:8px">${ctx.bitGroup('HDLC flag', '01111110', { flag: [0,1,2,3,4,5,6,7] })} <span style="margin-left:8px">The flag has six 1s in a row — a raw payload can never be allowed to produce that pattern.</span></div>
          ${ctx.note('<b>Real-world:</b> Bit stuffing is used in HDLC, PPP over synchronous links, CAN bus (different rule) and many serial protocols. It costs a small amount of bandwidth (at most one extra bit per five data bits of all 1s) in exchange for reliable frame synchronisation.')}
          <div style="margin-top:10px" data-f="stuffLabs"></div>
        </section>

        <section class="cn-stage" id="cn-f-s3">
          <div class="cn-stage-head"><span class="cn-stage-n">3</span><h4>Byte stuffing, HDLC and PPP</h4><small>Three labs</small></div>
          <p><b>Byte stuffing</b> solves the same boundary problem for byte-oriented links: a special flag byte (<code>0x7E</code>) marks the start and end of a frame. If the payload itself contains <code>0x7E</code> or the escape byte <code>0x7D</code>, the sender replaces them with two-byte escape sequences so the flag value never appears inside the frame body.</p>
          <p><b>HDLC</b> (High-Level Data Link Control) is a bit-oriented data link protocol: flag, address, control, payload and a 16-bit FCS computed with CRC-16/CCITT, with byte stuffing between flags. <b>PPP</b> (Point-to-Point Protocol) is a byte-oriented HDLC-like framing used on serial links, PPPoE broadband and VPNs; it adds a protocol field so one link can carry IPv4, IPv6, LCP and more.</p>
          <div style="margin-top:10px" data-f="frameLabs"></div>
        </section>

        <section class="cn-stage" id="cn-f-s4">
          <div class="cn-stage-head"><span class="cn-stage-n">4</span><h4>MAC addresses</h4><small>48-bit hardware addressing</small></div>
          <p>An Ethernet MAC address is <b>48 bits</b> (6 bytes), normally written as six hex pairs such as <code>00:1A:2B:3C:4D:5E</code>. The first 3 bytes are the <b>OUI</b> assigned to the manufacturer. Two bits in the first byte carry special meaning:</p>
          ${ctx.explain([
            ['I/G bit — least significant bit of the first byte', '0 = unicast (one destination NIC), 1 = multicast group. The broadcast address FF:FF:FF:FF:FF:FF is a special multicast that every NIC accepts.'],
            ['U/L bit — second-least-significant bit of the first byte', '0 = globally unique (registered OUI), 1 = locally administered (common for virtual machines and containers).'],
            ['Forwarded locally only', 'MAC addresses matter only on the local link. Routers strip the old frame and build a new one with the next hop\'s MAC while the IP packet stays end-to-end.'],
            ['Switches learn source MACs', 'A switch records which port each source MAC came from, then forwards frames for known destinations only out of that port.'],
          ])}
          <div class="cn-card" style="margin-top:10px">
            <h4>MAC address inspector <small style="font-weight:500;color:var(--rr-muted)">— from cn_mac_parse</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>MAC address</span><input type="text" data-f="macIn" value="00:1A:2B:3C:4D:5E" maxlength="40" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="macGo" style="min-height:42px">Inspect →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-sm" data-f="macPreset" data-mac="00:1A:2B:3C:4D:5E">Global unicast</button>
              <button type="button" class="cn-btn cn-sm" data-f="macPreset" data-mac="AA:BB:CC:DD:EE:FF">Local unicast</button>
              <button type="button" class="cn-btn cn-sm" data-f="macPreset" data-mac="01:00:5E:00:00:01">Multicast</button>
              <button type="button" class="cn-btn cn-sm" data-f="macPreset" data-mac="FF:FF:FF:FF:FF:FF">Broadcast</button>
            </div>
            <div class="cn-note bad" data-f="macErr" style="margin-top:8px" hidden></div>
            <div data-f="macOut" style="margin-top:9px"></div>
          </div>
        </section>`;

      /* ------------------------------------------------------ char count */
      function runCharCount(fromUser) {
        const text = $('[data-f="ccIn"]').value;
        const max = Math.round(+$('[data-f="ccMax"]').value);
        const err = $('[data-f="ccErr"]');
        const r = ctx.callText('cn_charcount', text, max);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Invalid parameters'; $('[data-f="ccStats"]').innerHTML = ''; $('[data-f="ccFrames"]').innerHTML = ''; $('[data-f="ccNotes"]').innerHTML = '';
          return;
        }
        err.hidden = true;
        $('[data-f="ccStats"]').innerHTML = [
          ctx.stat('Frames', r.frameCount),
          ctx.stat('Payload', r.payloadBytes + ' B'),
          ctx.stat('Overhead', r.overheadBytes + ' B'),
          ctx.stat('Max payload', r.maxPayload + ' B'),
        ].join('');
        $('[data-f="ccFrames"]').innerHTML = r.frames.length ? r.frames.map(f => `
          <div class="cn-card cn-flat" style="margin-bottom:8px">
            <div class="cn-layer-head"><b>Frame ${f.index}</b><small>count byte = ${f.count} · total ${f.totalBytes} B</small></div>
            <div class="cn-segbar">
              <span class="hdr" style="flex:0 0 24%;min-width:56px">COUNT ${f.count}</span>
              <span class="pay" style="flex:1 1 0">PAYLOAD ${ctx.esc(f.payloadAscii)} (${f.payloadBytes} B)</span>
            </div>
            <div style="margin-top:6px">${ctx.hexdump(ctx.hexToBytes(f.frameHex))}</div>
          </div>`).join('') : ctx.note('Nothing to frame — the payload is empty.');
        $('[data-f="ccNotes"]').innerHTML = '<ul class="cn-explain">' + (r.notes || []).map(n => '<li>' + ctx.esc(n) + '</li>').join('') + '</ul>';
        if (fromUser && r.frameCount >= 2) ctx.complete('framing-charcount');
      }
      $('[data-f="ccGo"]').addEventListener('click', () => runCharCount(true));
      $('[data-f="ccIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runCharCount(true); });
      $('[data-f="ccMax"]').addEventListener('change', () => runCharCount(false));

      /* ----------------------------------------------------- bit stuffing */
      const stuffLabs = $('[data-f="stuffLabs"]');
      ctx.labs(stuffLabs, [
        {
          id: 'bitstuff', label: 'Bit stuffing (sender)',
          body: `<div class="cn-card">
            <h4>Stuff a bit stream <small style="font-weight:500;color:var(--rr-muted)">— watch the ones counter</small></h4>
            <p>Enter bits (0 and 1 only). Press <b>Stuff bits</b>, then use <b>Next</b> or <b>Play</b> to advance one event at a time: each event is either reading a bit from the input, or inserting an orange stuffed zero after five consecutive 1s.</p>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Input bit stream</span><input type="text" data-f="bsIn" value="111110111111" maxlength="64" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="bsGo" style="min-height:42px">Stuff bits →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-f="bsPreset" data-bits="111111">111111 (one insert)</button>
              <button type="button" class="cn-btn cn-sm" data-f="bsPreset" data-bits="111110111111">111110111111 (two inserts)</button>
              <button type="button" class="cn-btn cn-sm" data-f="bsPreset" data-bits="01111110">01111110 (raw flag)</button>
              <button type="button" class="cn-btn cn-sm" data-f="bsPreset" data-bits="010101111101010">alternating with five 1s</button>
            </div>
            <div class="cn-note bad" data-f="bsErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-f="bsStats" style="margin-top:9px"></div>
            <div data-f="bsPlayer" style="margin-top:9px"></div>
            <div class="cn-note" data-f="bsEvent" style="margin-top:8px"></div>
            <div class="cn-card cn-flat" style="margin-top:9px">
              <div data-f="bsRows"></div>
            </div>
            <div class="cn-note" data-f="bsFinal" style="margin-top:8px"></div>
          </div>`,
        },
        {
          id: 'bitdestuff', label: 'Bit destuffing (receiver)',
          body: `<div class="cn-card">
            <h4>Destuff a stuffed stream <small style="font-weight:500;color:var(--rr-muted)">— the receiver removes inserted zeros</small></h4>
            <p>The receiver watches for five consecutive 1s and expects the next bit to be a stuffed <b>0</b>, which it drops. If the next bit is a 1 instead (six 1s) the stream is invalid — that would be a flag or a transmission error.</p>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Stuffed bit stream</span><input type="text" data-f="bdIn" value="11111001111101" maxlength="96" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="bdGo" style="min-height:42px">Destuff bits →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-f="bdPreset" data-bits="1111101">1111101</button>
              <button type="button" class="cn-btn cn-sm" data-f="bdPreset" data-bits="11111001111101">11111001111101</button>
              <button type="button" class="cn-btn cn-sm" data-f="bdPreset" data-bits="1111100111111010">1111100111111010</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-f="bdPreset" data-bits="01111111">invalid: six 1s</button>
            </div>
            <div class="cn-note bad" data-f="bdErr" style="margin-top:8px" hidden></div>
            <div data-f="bdOut" style="margin-top:9px"></div>
          </div>`,
        },
      ]);

      /* bit stuff state */
      let bs = null, bsStep = 0;
      const bsPlayerRoot = document.createElement('div');
      bsPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-f="bsPlayer"]').appendChild(bsPlayerRoot);
      const bsPlayer = ctx.player(bsPlayerRoot, {
        count: () => (bs && bs.events && bs.events.length) ? bs.events.length : 1,
        interval: 620,
        render(k) { bsStep = k; renderBs(); },
      });
      function renderBs() {
        const rows = $('[data-f="bsRows"]');
        const evNote = $('[data-f="bsEvent"]');
        const finalNote = $('[data-f="bsFinal"]');
        if (!bs || !bs.ok) { rows.innerHTML = ''; evNote.textContent = ''; finalNote.textContent = ''; return; }
        const inserted = new Set();
        bs.events.forEach(ev => { if (ev.action === 'insert') inserted.add(ev.outIndex); });
        const k = Math.min(bsStep, bs.events.length - 1);
        const ev = bs.events[k];
        rows.innerHTML = `
          <div class="cn-lab-sub"><span class="cn-tag step">step ${k + 1} / ${bs.events.length}</span><span class="cn-tag ${ev.action === 'insert' ? 'exp' : ''}">${ev.action === 'insert' ? 'insert 0' : 'read bit'}</span></div>
          ${ctx.bitGroup('Input', bs.input, { cur: ev.i, muted: ev.i + 1 })}
          <div style="height:8px"></div>
          ${ctx.bitGroup('Output so far', bs.output, { ins: inserted, cur: ev.outIndex, muted: ev.outIndex + 1 })}
          <div class="cn-note" style="margin-top:8px;border-style:solid;${ev.action === 'insert' ? 'border-color:rgba(255,122,24,.5);background:rgba(255,122,24,.07)' : ''}">
            <b>${ev.action === 'insert' ? 'Inserted 0' : 'Read bit ' + ctx.esc(ev.bit)}</b> —
            ${ev.action === 'insert'
              ? `five consecutive 1s were reached, so a stuffed <b>0</b> is written at output position ${ev.outIndex + 1} and the ones counter resets ${ev.onesBefore} → ${ev.onesAfter}.`
              : `input bit at index ${ev.i + 1} is <b>${ctx.esc(ev.bit)}</b>; consecutive 1s ${ev.onesBefore} → <b>${ev.onesAfter}</b>; written to output position ${ev.outIndex + 1}.`}
          </div>
          <div class="cn-chips" style="margin-top:8px">
            <span class="cn-chip">input bit ${ev.i + 1} / ${bs.inputLen}</span>
            <span class="cn-chip">ones run: <b>${ev.onesAfter}</b></span>
            <span class="cn-chip">${ev.action === 'insert' ? 'stuffed bit at output #' + (ev.outIndex + 1) : 'output bit #' + (ev.outIndex + 1)}</span>
          </div>`;
        if (k === bs.events.length - 1) {
          finalNote.innerHTML = `✓ <b>Output complete:</b> <code>${ctx.esc(bs.output)}</code> · ${bs.stuffedCount} stuffed zero${bs.stuffedCount === 1 ? '' : 's'} inserted (overhead ${ctx.fmt(bs.overheadPct, 2)}%). No run of six 1s exists in the output.`;
          finalNote.className = 'cn-note good';
          if (bs.stuffedCount >= 2) ctx.complete('framing-bitstuff');
        } else {
          finalNote.innerHTML = 'Orange bits are inserted zeros. The dimmed suffix has not been written yet — keep stepping, or press <b>End</b> to jump to the final output.';
          finalNote.className = 'cn-note';
        }
      }
      function runBitStuff(fromUser) {
        const bits = $('[data-f="bsIn"]').value.trim();
        const err = $('[data-f="bsErr"]');
        const r = ctx.callText('cn_bitstuff', bits);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Invalid bits'; bs = null;
          $('[data-f="bsStats"]').innerHTML = ''; renderBs(); return;
        }
        err.hidden = true; bs = r; bsStep = 0;
        $('[data-f="bsStats"]').innerHTML = [
          ctx.stat('Input bits', r.inputLen),
          ctx.stat('Output bits', r.outputLen),
          ctx.stat('Stuffed zeros', r.stuffedCount, r.stuffedCount > 0 ? 'warn' : ''),
          ctx.stat('Overhead', ctx.fmt(r.overheadPct, 2) + '%'),
        ].join('');
        $('[data-f="bsEvent"]').textContent = '';
        bsPlayer.setIndex(0, true);
        renderBs();
      }
      $('[data-f="bsGo"]').addEventListener('click', () => runBitStuff(true));
      $('[data-f="bsIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runBitStuff(true); });
      $$('[data-f="bsPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-f="bsIn"]').value = b.dataset.bits; runBitStuff(true); }));

      /* bit destuff state */
      let bdFromUser = false;
      function runBitDestuff(fromUser) {
        const bits = $('[data-f="bdIn"]').value.trim();
        const err = $('[data-f="bdErr"]');
        const out = $('[data-f="bdOut"]');
        const r = ctx.callText('cn_bitdestuff', bits);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Invalid stuffed bits';
          out.innerHTML = ''; return;
        }
        err.hidden = true;
        const dropped = new Set(r.dropped || []);
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Input bits', r.inputLen)}
            ${ctx.stat('Output bits', r.outputLen)}
            ${ctx.stat('Dropped zeros', r.droppedCount, 'good')}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            ${ctx.bitGroup('Received (stuffed)', r.input, { ins: dropped })}
            <div style="height:8px"></div>
            ${ctx.bitGroup('Recovered data', r.output)}
            <div class="cn-note" style="margin-top:8px">Orange bits are stuffed zeros that the receiver detected after five 1s and removed. Dropped at input indices: ${(r.dropped || []).map(i => i + 1).join(', ') || '—'}.</div>
          </div>`;
        if (fromUser && r.droppedCount >= 1 && r.output.length > 0) ctx.complete('framing-destuff');
      }
      $('[data-f="bdGo"]').addEventListener('click', () => runBitDestuff(true));
      $('[data-f="bdIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runBitDestuff(true); });
      $$('[data-f="bdPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-f="bdIn"]').value = b.dataset.bits; runBitDestuff(true); }));

      /* ------------------------------------------------- byte/HDLC/PPP labs */
      const frameLabs = $('[data-f="frameLabs"]');
      ctx.labs(frameLabs, [
        {
          id: 'bytestuff', label: 'Byte stuffing',
          body: `<div class="cn-card">
            <h4>Byte stuffing &amp; framing <small style="font-weight:500;color:var(--rr-muted)">— escape 0x7E and 0x7D</small></h4>
            <p>Type ASCII text. Characters <code>~</code> (0x7E) and <code>}</code> (0x7D) are special on a byte-stuffed link: <code>0x7E</code> becomes <code>0x7D 0x5E</code>, and <code>0x7D</code> becomes <code>0x7D 0x5D</code>. Frames start and end with the flag byte <code>0x7E</code>.</p>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Payload text</span><input type="text" data-f="byteIn" value="A~E}B" maxlength="40" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="byteStuffGo" style="min-height:42px">Stuff &amp; frame →</button>
            </div>
            <div class="cn-note bad" data-f="byteErr" style="margin-top:8px" hidden></div>
            <div data-f="byteOut" style="margin-top:9px"></div>
            <div class="cn-card cn-flat" style="margin-top:10px">
              <h4>Receiver: destuff &amp; unframe</h4>
              <label class="cn-field"><span>Framed / stuffed hex (flags optional; stripped if present)</span><textarea data-f="destuffIn" rows="2" spellcheck="false" autocomplete="off">7E417D5E457D5D427E</textarea></label>
              <div class="cn-row" style="margin-top:7px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-f="destuffGo">Destuff hex →</button>
                <button type="button" class="cn-btn cn-sm cn-warn" data-f="destuffBad">Try an unescaped 0x7E inside</button>
              </div>
              <div class="cn-note bad" data-f="destuffErr" style="margin-top:8px" hidden></div>
              <div data-f="destuffOut" style="margin-top:9px"></div>
            </div>
          </div>`,
        },
        {
          id: 'hdlc', label: 'HDLC builder',
          body: `<div class="cn-card">
            <h4>Build an HDLC frame <small style="font-weight:500;color:var(--rr-muted)">— cn_hdlc_frame</small></h4>
            <p>HDLC frame = <b>flag 0x7E</b> · <b>address</b> · <b>control</b> · <b>payload</b> (byte-stuffed if it contains 0x7E/0x7D) · <b>16-bit FCS</b> (CRC-16/CCITT-FALSE, low byte first) · <b>flag 0x7E</b>.</p>
            <div class="cn-grid3">
              <label class="cn-field"><span>Address <b>0–255</b></span><input type="text" data-f="hdlcAddr" value="1" autocomplete="off"></label>
              <label class="cn-field"><span>Control <b>0–255</b></span><input type="text" data-f="hdlcCtrl" value="3" autocomplete="off"></label>
              <label class="cn-field"><span>Payload text</span><input type="text" data-f="hdlcPayload" value="Hello" maxlength="40" autocomplete="off"></label>
            </div>
            <div class="cn-row" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-f="hdlcBuild">Build HDLC frame →</button>
              <button type="button" class="cn-btn cn-sm" data-f="hdlcUse">Use built wire &amp; parse ↓</button>
            </div>
            <div class="cn-note bad" data-f="hdlcBuildErr" style="margin-top:8px" hidden></div>
            <div data-f="hdlcOut" style="margin-top:9px"></div>
            <div class="cn-card cn-flat" style="margin-top:10px">
              <h4>Parse an HDLC wire frame <small style="font-weight:500;color:var(--rr-muted)">— cn_hdlc_parse verifies the FCS</small></h4>
              <label class="cn-field"><span>Wire hex</span><textarea data-f="hdlcWire" rows="2" spellcheck="false" autocomplete="off">7E010348656C6C6F994C7E</textarea></label>
              <div class="cn-row" style="margin-top:7px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-f="hdlcParse">Parse wire →</button>
                <button type="button" class="cn-btn cn-sm cn-warn" data-f="hdlcCorrupt">Flip one payload bit &amp; parse</button>
              </div>
              <div class="cn-note bad" data-f="hdlcParseErr" style="margin-top:8px" hidden></div>
              <div data-f="hdlcParseOut" style="margin-top:9px"></div>
            </div>
          </div>`,
        },
        {
          id: 'ppp', label: 'PPP builder',
          body: `<div class="cn-card">
            <h4>Build a PPP frame <small style="font-weight:500;color:var(--rr-muted)">— cn_ppp_frame</small></h4>
            <p>PPP framing (HDLC-like, RFC 1662) = <b>flag 0x7E</b> · <b>address 0xFF</b> · <b>control 0x03</b> · <b>16-bit protocol</b> · payload · <b>FCS</b> · <b>flag 0x7E</b>. The protocol field tells the receiver what is inside the payload.</p>
            <div class="cn-grid2">
              <label class="cn-field"><span>Protocol</span>
                <select data-f="pppProto">
                  <option value="33">0x0021 · IPv4</option>
                  <option value="49185">0xC021 · Link Control Protocol (LCP)</option>
                  <option value="32801">0x8021 · IP Control Protocol (IPCP)</option>
                  <option value="41">0x0029 · AppleTalk</option>
                </select>
              </label>
              <label class="cn-field"><span>Payload text</span><input type="text" data-f="pppPayload" value="Hello" maxlength="40" autocomplete="off"></label>
            </div>
            <div class="cn-row" style="margin-top:8px"><button type="button" class="cn-btn cn-primary cn-sm" data-f="pppBuild">Build PPP frame →</button></div>
            <div class="cn-note bad" data-f="pppErr" style="margin-top:8px" hidden></div>
            <div data-f="pppOut" style="margin-top:9px"></div>
          </div>`,
        },
      ]);

      /* byte stuff */
      let lastStuff = null;
      function byteChips(bytes, framed) {
        const arr = Array.from(bytes || []);
        return '<span class="cn-bits">' + arr.map((b, i) => {
          const hex = b.toString(16).toUpperCase().padStart(2, '0');
          let cls = 'cn-bit';
          if (framed && (i === 0 || i === arr.length - 1) && b === 0x7E) cls += ' flag';
          else if (framed && (b === 0x7D || b === 0x5E || b === 0x5D)) cls += ' ins';
          return `<span class="${cls}" title="0x${hex}">${hex}</span>`;
        }).join('') + '</span>';
      }
      function renderByteStuff() {
        const r = lastStuff;
        $('[data-f="byteOut"]').innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Input bytes', r.inputBytes)}
            ${ctx.stat('Stuffed bytes', r.stuffedHex.length / 2)}
            ${ctx.stat('Escaped', r.stuffedCount, r.stuffedCount ? 'warn' : '')}
            ${ctx.stat('Framed bytes', r.framed.length)}
          </div>
          <div class="cn-card cn-flat" style="margin-top:8px">
            <div class="cn-lab-sub"><span class="cn-tag">input</span><span class="cn-chip">${ctx.esc(r.inputHex)}</span><span style="color:var(--rr-muted)">${ctx.esc(r.inputAscii)}</span></div>
            <div class="cn-lab-sub" style="margin-top:6px"><span class="cn-tag exp">stuffed</span>${byteChips(ctx.hexToBytes(r.stuffedHex), false)}</div>
            <div class="cn-lab-sub" style="margin-top:6px"><span class="cn-tag step">framed</span>${byteChips(r.framed, true)}</div>
            <div class="cn-note" style="margin-top:8px"><b>Framed hex:</b> <code>${ctx.esc(r.framedHex)}</code><br>${ctx.esc(r.note || '')}</div>
            ${r.escapedPositions && r.escapedPositions.length ? ctx.table(['Source byte', 'Value', 'Output position'], r.escapedPositions.map(x => ['#' + (x.srcIndex + 1), ctx.esc(x.byte), '#' + (x.outIndex + 1)])) : ''}
          </div>`;
      }
      function doByteStuff(fromUser) {
        const text = $('[data-f="byteIn"]').value;
        const err = $('[data-f="byteErr"]');
        const bytes = Array.from(new TextEncoder().encode(text));
        const r = ctx.callBytes('cn_byte_stuff', bytes);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Could not stuff bytes'; lastStuff = null; $('[data-f="byteOut"]').innerHTML = ''; return; }
        err.hidden = true; lastStuff = r;
        $('[data-f="destuffIn"]').value = r.framedHex;
        renderByteStuff();
        if (fromUser) {
          // destuff automatically so the round trip is visible
          doByteDestuff(false);
          const inp = $('[data-f="destuffIn"]').value;
          if ((text.indexOf('~') >= 0 || text.indexOf('}') >= 0) && lastStuff.stuffedCount >= 1) {
            const back = ctx.callBytes('cn_byte_destuff', ctx.hexToBytes(inp));
            if (back.ok && back.outputHex === lastStuff.inputHex) ctx.complete('framing-bytestuff');
          }
        }
      }
      function doByteDestuff(fromUser) {
        const hex = $('[data-f="destuffIn"]').value.trim();
        const err = $('[data-f="destuffErr"]'); const out = $('[data-f="destuffOut"]');
        if (!hex) { err.hidden = false; err.textContent = 'Enter hex bytes such as 7E417D5E457E'; out.innerHTML = ''; return; }
        const bytes = ctx.hexToBytes(hex);
        if (!bytes.length) { err.hidden = false; err.textContent = 'No complete hex bytes found'; out.innerHTML = ''; return; }
        const r = ctx.callBytes('cn_byte_destuff', bytes);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Destuffing failed'; out.innerHTML = ''; return; }
        err.hidden = true;
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Input bytes', r.inputBytes)}
            ${ctx.stat('Output bytes', r.output.length)}
            ${ctx.stat('As ASCII', ctx.esc(r.outputAscii || '—'))}
          </div>
          <div class="cn-card cn-flat" style="margin-top:8px">
            <div class="cn-lab-sub"><span class="cn-tag">input</span>${byteChips(bytes, true)}</div>
            <div class="cn-lab-sub" style="margin-top:6px"><span class="cn-tag demo">output</span>${byteChips(r.output, false)}</div>
            <div class="cn-note" style="margin-top:8px"><b>Recovered hex:</b> <code>${ctx.esc(r.outputHex)}</code> · <b>ASCII:</b> ${ctx.esc(r.outputAscii || '(non-printable)')}<br>${ctx.esc(r.note || '')}</div>
          </div>`;
        if (fromUser && lastStuff && lastStuff.stuffedCount >= 1 && r.outputHex === lastStuff.inputHex &&
            ($('[data-f="byteIn"]').value.indexOf('~') >= 0 || $('[data-f="byteIn"]').value.indexOf('}') >= 0)) {
          ctx.complete('framing-bytestuff');
        }
      }
      $('[data-f="byteStuffGo"]').addEventListener('click', () => doByteStuff(true));
      $('[data-f="destuffGo"]').addEventListener('click', () => doByteDestuff(true));
      $('[data-f="destuffBad"]').addEventListener('click', () => { $('[data-f="destuffIn"]').value = '7E417E427E'; doByteDestuff(true); });
      $('[data-f="byteIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') doByteStuff(true); });

      /* HDLC */
      let hdlcBuilt = null, hdlcBuiltOk = false, hdlcParsedValid = false;
      function parseAddressVal(s) {
        const t = String(s || '').trim();
        if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t, 16);
        if (/^[0-9]+$/.test(t)) return parseInt(t, 10);
        return NaN;
      }
      function buildHdlc(fromUser) {
        const err = $('[data-f="hdlcBuildErr"]'); const out = $('[data-f="hdlcOut"]');
        const addr = parseAddressVal($('[data-f="hdlcAddr"]').value), ctrl = parseAddressVal($('[data-f="hdlcCtrl"]').value);
        const payload = $('[data-f="hdlcPayload"]').value;
        if (isNaN(addr) || isNaN(ctrl)) { err.hidden = false; err.textContent = 'Address and control must be numbers 0–255 (decimal or 0x hex).'; out.innerHTML = ''; return; }
        const n = ctx.putText(payload);
        e().cn_hdlc_frame(addr, ctrl, n);
        const r = ctx.out();
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Could not build HDLC frame'; out.innerHTML = ''; return; }
        err.hidden = true; hdlcBuilt = r; hdlcBuiltOk = true;
        $('[data-f="hdlcWire"]').value = r.wireHex;
        out.innerHTML = `
          <div class="cn-chips">
            <span class="cn-chip">${r.wireBytes} bytes</span>
            <span class="cn-chip">FCS ${ctx.esc(r.fcsHex)}</span>
            <span class="cn-chip ${r.stuffingCount ? 'warn' : ''}">byte-stuffed: ${r.stuffingCount}</span>
            <span class="cn-chip">overhead ${r.overheadBytes} B</span>
          </div>
          <div class="cn-card cn-flat" style="margin-top:8px">
            <div class="cn-lab-sub"><span class="cn-tag step">wire</span>${byteChips(r.wire, true)}</div>
            <div class="cn-note" style="margin-top:8px"><b>Wire hex:</b> <code>${ctx.esc(r.wireHex)}</code><br>${ctx.esc(r.note || '')}</div>
            ${ctx.hexdump(r.wire)}
            ${ctx.table(['Field', 'Value', 'Hex'], (r.fields || []).map(f => [ctx.esc(f.name), ctx.esc(f.value), ctx.esc(f.hex || '')]))}
          </div>`;
        if (fromUser && hdlcBuiltOk && hdlcParsedValid) ctx.complete('framing-hdlc');
      }
      function parseHdlc(fromUser) {
        const err = $('[data-f="hdlcParseErr"]'); const out = $('[data-f="hdlcParseOut"]');
        const bytes = ctx.hexToBytes($('[data-f="hdlcWire"]').value);
        if (bytes.length < 5) { err.hidden = false; err.textContent = 'Enter a complete wire frame in hex (at least flag + header + FCS + flag).'; out.innerHTML = ''; return; }
        const r = ctx.callBytes('cn_hdlc_parse', bytes);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Could not parse HDLC frame'; out.innerHTML = ''; return; }
        err.hidden = true;
        const valid = !!r.validFcs;
        if (fromUser) { hdlcParsedValid = valid && hdlcBuiltOk; }
        out.innerHTML = `
          <div class="cn-chips">
            <span class="cn-chip ${valid ? 'good' : 'bad'}">${valid ? '✓ FCS valid' : '✗ FCS mismatch'}</span>
            <span class="cn-chip">address 0x${r.address.toString(16).toUpperCase().padStart(2, '0')}</span>
            <span class="cn-chip">control 0x${r.control.toString(16).toUpperCase().padStart(2, '0')}</span>
            <span class="cn-chip">FCS received ${ctx.esc(r.fcsReceived)} · computed ${ctx.esc(r.fcsComputed)}</span>
          </div>
          <div class="cn-card cn-flat" style="margin-top:8px">
            <div class="cn-note" style="${valid ? '' : 'border-color:rgba(225,29,72,.4);background:rgba(225,29,72,.07)'}">
              <b>${valid ? 'Frame accepted.' : 'Frame rejected.'}</b> ${ctx.esc(r.error || 'Payload passed the FCS check.')}
            </div>
            <div class="cn-lab-sub" style="margin-top:8px"><span class="cn-tag ${valid ? 'demo' : 'dbg'}">payload</span><span class="cn-chip">${ctx.esc(r.payloadHex)}</span><span style="color:var(--rr-muted)">${ctx.esc(r.payloadAscii || '')}</span></div>
            ${ctx.table(['Field', 'Value'], (r.fields || []).map(f => [ctx.esc(f.name), ctx.esc(f.value) + (f.hex ? ' (' + ctx.esc(f.hex) + ')' : '')]))}
          </div>`;
        if (fromUser && valid && hdlcBuiltOk) ctx.complete('framing-hdlc');
      }
      $('[data-f="hdlcBuild"]').addEventListener('click', () => buildHdlc(true));
      $('[data-f="hdlcParse"]').addEventListener('click', () => parseHdlc(true));
      $('[data-f="hdlcUse"]').addEventListener('click', () => {
        if (!hdlcBuilt) { ctx.toast('Build an HDLC frame first'); return; }
        $('[data-f="hdlcWire"]').value = hdlcBuilt.wireHex;
        parseHdlc(true);
      });
      $('[data-f="hdlcCorrupt"]').addEventListener('click', () => {
        const bytes = ctx.hexToBytes($('[data-f="hdlcWire"]').value);
        if (bytes.length < 6) { ctx.toast('Enter a wire frame first'); return; }
        const idx = Math.min(bytes.length - 3, Math.max(1, Math.floor(bytes.length / 2)));
        bytes[idx] ^= 0x01;
        $('[data-f="hdlcWire"]').value = ctx.bytesToHex(bytes);
        parseHdlc(true);
      });

      /* PPP */
      function buildPpp(fromUser) {
        const err = $('[data-f="pppErr"]'); const out = $('[data-f="pppOut"]');
        const proto = +$('[data-f="pppProto"]').value;
        const payload = $('[data-f="pppPayload"]').value;
        const n = ctx.putText(payload);
        e().cn_ppp_frame(proto, n);
        const r = ctx.out();
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Could not build PPP frame'; out.innerHTML = ''; return; }
        err.hidden = true;
        out.innerHTML = `
          <div class="cn-chips">
            <span class="cn-chip">${ctx.esc(r.protocolName)} (${ctx.esc(r.protocolHex)})</span>
            <span class="cn-chip">${r.wireBytes} bytes</span>
            <span class="cn-chip">FCS ${ctx.esc(r.fcsHex)}</span>
            <span class="cn-chip">overhead ${r.overheadBytes} B</span>
            ${r.stuffingCount ? `<span class="cn-chip warn">byte-stuffed: ${r.stuffingCount}</span>` : ''}
          </div>
          <div class="cn-card cn-flat" style="margin-top:8px">
            <div class="cn-lab-sub"><span class="cn-tag step">wire</span>${byteChips(r.wire, true)}</div>
            <div class="cn-note" style="margin-top:8px"><b>Wire hex:</b> <code>${ctx.esc(r.wireHex)}</code><br>${ctx.esc(r.note || '')}</div>
            ${ctx.hexdump(r.wire)}
            ${ctx.table(['Field', 'Value', 'Hex'], (r.fields || []).map(f => [ctx.esc(f.name), ctx.esc(f.value), ctx.esc(f.hex || '')]))}
          </div>`;
      }
      $('[data-f="pppBuild"]').addEventListener('click', () => buildPpp(true));
      $('[data-f="pppProto"]').addEventListener('change', () => buildPpp(false));

      /* MAC */
      const seenMacTypes = new Set();
      function runMac(fromUser) {
        const mac = $('[data-f="macIn"]').value.trim();
        const err = $('[data-f="macErr"]'); const out = $('[data-f="macOut"]');
        const r = ctx.callText('cn_mac_parse', mac);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Enter a 48-bit MAC address like 00:1A:2B:3C:4D:5E'; out.innerHTML = ''; return; }
        err.hidden = true;
        if (fromUser) {
          seenMacTypes.add(r.type);
          if (seenMacTypes.has('Unicast') && seenMacTypes.has('Multicast') && seenMacTypes.has('Broadcast')) ctx.complete('framing-mac');
        }
        const octets = r.octets || [];
        const first = octets[0] || 0;
        const firstBits = first.toString(2).padStart(8, '0');
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Normalised', '<span style="font-size:13px">' + ctx.esc(r.normalized) + '</span>')}
            ${ctx.stat('Type', ctx.esc(r.type), r.type === 'Broadcast' ? 'warn' : (r.type === 'Multicast' ? 'warn' : 'good'))}
            ${ctx.stat('Scope', ctx.esc(r.scope))}
            ${ctx.stat('OUI', ctx.esc(r.oui))}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            <div class="cn-row" style="gap:5px">
              ${octets.map((b, i) => `<span class="cn-bit" style="flex-direction:column;min-width:52px;height:auto;padding:5px 6px;${i === 0 ? 'border-color:var(--cn-a)' : ''}"><b style="font-size:13px">${b.toString(16).toUpperCase().padStart(2, '0')}</b><small style="font:600 9px ui-monospace,monospace;color:var(--rr-muted)">${b.toString(2).padStart(8, '0')}</small></span>`).join('')}
            </div>
            <div class="cn-note" style="margin-top:8px">
              First byte <b>0x${first.toString(16).toUpperCase().padStart(2, '0')}</b> = <code>${firstBits}</code><br>
              I/G bit (LSB, right-most) = <b>${+firstBits[7]}</b> → ${r.isMulticast ? 'multicast / broadcast group' : 'unicast (one NIC)'} ·
              U/L bit (next bit left) = <b>${+firstBits[6]}</b> → ${r.isLocallyAdministered ? 'locally administered' : 'globally unique (IEEE OUI)'}
            </div>
            <div class="cn-note" style="margin-top:8px">${ctx.esc(r.note || '')}</div>
            ${ctx.chips ? '' : ''}
            <div class="cn-chips" style="margin-top:8px">
              <span class="cn-chip ${r.isUnicast ? 'good' : ''}">unicast: ${r.isUnicast ? 'yes' : 'no'}</span>
              <span class="cn-chip ${r.isMulticast ? 'warn' : ''}">multicast: ${r.isMulticast ? 'yes' : 'no'}</span>
              <span class="cn-chip ${r.isBroadcast ? 'warn' : ''}">broadcast: ${r.isBroadcast ? 'yes' : 'no'}</span>
              <span class="cn-chip">${ctx.esc(r.vendor || r.oui)}</span>
            </div>
          </div>`;
      }
      $('[data-f="macGo"]').addEventListener('click', () => runMac(true));
      $('[data-f="macIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runMac(true); });
      $$('[data-f="macPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-f="macIn"]').value = b.dataset.mac; runMac(true); }));

      /* initial runs (visuals populated; tasks need user interactions) */
      runCharCount(false);
      runBitStuff(false);
      runBitDestuff(false);
      doByteStuff(false);
      buildHdlc(false);
      parseHdlc(false);
      buildPpp(false);
    },
  });
})();
