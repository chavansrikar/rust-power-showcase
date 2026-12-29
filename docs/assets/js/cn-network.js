/* ==========================================================================
   CN Lab — Module 7 (Network Layer: IPv4, Subnetting, Routing, LPM, NAT).
   Real Rust/WASM calls: cn_ipv4, cn_subnet, cn_subnet_split, cn_route,
   cn_lpm, cn_nat_reset, cn_nat_out, cn_nat_in.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  CN.register('network', {
    title: 'Network Layer: IP, Routing & NAT',
    level: 'Intermediate',
    summary: 'Logical addressing at Layer 3: read IPv4 headers, design subnets, watch distance-vector and link-state routing converge, match routes by longest prefix and trace a packet through NAT.',
    tasks: [
      { id: 'network-ipv4', label: 'Analyse one private and one public IPv4 address' },
      { id: 'network-split', label: 'Calculate a subnet and split a /24 into four or more subnets' },
      { id: 'network-route', label: 'Take a link down and still deliver a packet over the backup route' },
      { id: 'network-dvls', label: 'Run both Distance Vector and Link-State routing' },
      { id: 'network-lpm', label: 'Find a longest-prefix match among four or more matching routes' },
      { id: 'network-nat', label: 'Translate outbound, match an inbound reply, and drop an unsolicited packet in NAT' },
      { id: 'network-quiz', label: 'Pass the Module 7 knowledge check' },
    ],
    quiz: [
      {
        q: 'How many usable host addresses does a /26 subnet have?',
        options: ['64', '62', '30', '126'],
        answer: 1,
        why: 'A /26 leaves 6 host bits: 2⁶ = 64 total addresses. Subtract the network address and the broadcast address → 62 usable hosts. (/31 point-to-point links are a special RFC 3021 case with 2 usable addresses.)',
      },
      {
        q: 'A packet arrives for 10.1.2.3 and the routing table has 0.0.0.0/0, 10.0.0.0/8, 10.1.0.0/16 and 10.1.2.0/24. Which route is chosen?',
        options: ['0.0.0.0/0 because default routes always win', '10.0.0.0/8 because it was configured first', '10.1.2.0/24 because it is the longest matching prefix', 'None — the routes conflict'],
        answer: 2,
        why: 'Routers use longest-prefix match: among all routes whose network bits match the destination, the one with the largest prefix length (most specific) wins. Here /24 is the most specific match.',
      },
      {
        q: 'What is the key difference between distance-vector and link-state routing?',
        options: [
          'Distance-vector sends every router a full map of the topology; link-state only gossips to neighbours',
          'Distance-vector routers exchange distance vectors with neighbours ("routing by rumour"); link-state routers flood link-state advertisements so every router builds the same map and runs Dijkstra',
          'Link-state routing only works inside a single subnet',
          'Distance-vector computes shortest paths with Dijkstra',
        ],
        answer: 1,
        why: 'Distance-vector (RIP) is iterative and distributed: each router tells neighbours its distance to every destination (Bellman-Ford). Link-state (OSPF, IS-IS) floods link information so every router has an identical graph and independently runs Dijkstra\'s shortest-path algorithm.',
      },
      {
        q: 'Why does NAT make it hard for an external host to connect to a server running inside a private LAN?',
        options: [
          'Private IP addresses are encrypted',
          'The NAT box only forwards unsolicited inbound packets to a private host if an explicit port-forwarding (static mapping) rule exists; otherwise it drops them because no mapping matches',
          'Private LANs cannot run TCP servers',
          'Inbound packets do not contain a destination port',
        ],
        answer: 1,
        why: 'NAPT maps (private IP:port) ↔ (public IP:port) on outbound traffic and only translates replies that match an existing mapping. An unsolicited connection from the Internet has no matching mapping, so it is dropped unless the administrator has configured static port forwarding.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const e = () => ctx.wasm;

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-n-s1"><b>1</b> IPv4 &amp; subnets</a>
          <a href="#cn-n-s2"><b>2</b> Routing: DV &amp; LS</a>
          <a href="#cn-n-s3"><b>3</b> Longest-prefix match</a>
          <a href="#cn-n-s4"><b>4</b> NAT</a>
        </div>

        <section class="cn-stage" id="cn-n-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>IPv4 addresses and subnetting</h4><small>32 bits, masks and usable hosts</small></div>
          <p>An <b>IPv4 address</b> is a 32-bit number written as four decimal <b>octets</b> (0–255) separated by dots — for example <code>192.168.1.130</code>. A <b>subnet mask</b> (prefix length <code>/n</code>) marks the first <i>n</i> bits as the network part and the remaining 32 − n bits as the host part. Every device on the same subnet shares the same network bits and can reach each other directly without a router.</p>
          ${ctx.note('<b>Real-world:</b> Private ranges (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) are reused in homes and offices and translated by NAT at the Internet edge. Loopback 127.0.0.0/8 never leaves the host, and link-local 169.254.0.0/16 is what a device gives itself when DHCP fails.')}
          <div class="cn-layout" style="margin-top:10px">
            <div class="cn-card">
              <h4>IPv4 analyser <small style="font-weight:500;color:var(--rr-muted)">— from cn_ipv4</small></h4>
              <div class="cn-row" style="align-items:flex-end">
                <label class="cn-field" style="flex:2 1 160px"><span>IPv4 address</span><input type="text" data-n="ipIn" value="192.168.1.130" maxlength="20" autocomplete="off" spellcheck="false"></label>
                <button type="button" class="cn-btn cn-primary cn-sm" data-n="ipGo" style="min-height:42px">Analyse →</button>
              </div>
              <div class="cn-row cn-tight" style="margin-top:7px">
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="192.168.1.130">192.168.1.130</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="8.8.8.8">8.8.8.8</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="10.0.0.2">10.0.0.2</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="127.0.0.1">127.0.0.1</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="224.0.0.1">224.0.0.1</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="169.254.1.1">169.254.1.1</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="192.0.2.10">192.0.2.10</button>
                <button type="button" class="cn-btn cn-sm" data-n="ipPreset" data-ip="255.255.255.255">255.255.255.255</button>
              </div>
              <div class="cn-note bad" data-n="ipErr" style="margin-top:8px" hidden></div>
              <div data-n="ipOut" style="margin-top:10px"></div>
            </div>
            <div class="cn-card cn-flat">
              <h4>Address classes and special ranges</h4>
              ${ctx.table(['First octet', 'Class / meaning', 'Default mask', 'Notes'], [
                ['1–126', 'A', '/8', '127 is reserved for loopback'],
                ['128–191', 'B', '/16', ''],
                ['192–223', 'C', '/24', 'Most LANs use 192.168.x.x'],
                ['224–239', 'D — multicast', '—', 'One address reaches a group of hosts, e.g. 224.0.0.1 all hosts'],
                ['240–255', 'E — reserved', '—', '255.255.255.255 is limited broadcast'],
              ])}
              ${ctx.explain([
                ['Classful is history', 'Modern networks use CIDR (classless prefixes), but class letters still appear in exam questions and tools.'],
                ['Network & broadcast', 'The all-0 host part names the network itself; the all-1 host part is the subnet broadcast address. Neither can be assigned to a host.'],
                ['Same subnet?', 'Two hosts communicate directly only if (IP AND mask) is identical for both. Otherwise they send the packet to their default gateway.'],
              ])}
            </div>
          </div>

          <div class="cn-card" style="margin-top:12px">
            <h4>Subnet calculator <small style="font-weight:500;color:var(--rr-muted)">— from cn_subnet</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 160px"><span>IPv4 address</span><input type="text" data-n="subIp" value="192.168.1.130" maxlength="20" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="flex:1 1 130px"><span>Prefix <b>/0–/32</b></span><input type="number" data-n="subPrefix" min="0" max="32" value="26"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-n="subGo" style="min-height:42px">Calculate →</button>
            </div>
            <div class="cn-row" style="margin-top:7px;gap:8px">
              <input type="range" data-n="subRange" min="0" max="32" value="26" aria-label="Prefix length slider" style="flex:1 1 160px;accent-color:var(--cn-a)">
              <span class="cn-chip" data-n="subRangeLabel">/26</span>
            </div>
            <div class="cn-row cn-tight" style="margin-top:6px">
              <button type="button" class="cn-btn cn-sm" data-n="subPreset" data-p="24">/24 · 254 hosts</button>
              <button type="button" class="cn-btn cn-sm" data-n="subPreset" data-p="26">/26 · 62 hosts</button>
              <button type="button" class="cn-btn cn-sm" data-n="subPreset" data-p="30">/30 · 2 hosts</button>
              <button type="button" class="cn-btn cn-sm" data-n="subPreset" data-p="32">/32 · host route</button>
            </div>
            <div class="cn-note bad" data-n="subErr" style="margin-top:8px" hidden></div>
            <div data-n="subOut" style="margin-top:10px"></div>
            <div data-n="subBits" style="margin-top:9px"></div>
          </div>

          <div class="cn-card" style="margin-top:12px">
            <h4>VLSM / subnet splitter <small style="font-weight:500;color:var(--rr-muted)">— from cn_subnet_split</small></h4>
            <p>Borrow extra bits from the host part to turn one address block into several smaller, equal-sized subnets. Each extra bit doubles the number of subnets and halves the hosts per subnet.</p>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 160px"><span>Base network</span><input type="text" data-n="spIp" value="192.168.1.0" maxlength="20" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="flex:1 1 90px"><span>Base prefix</span><input type="number" data-n="spBase" min="0" max="32" value="24"></label>
              <label class="cn-field" style="flex:1 1 90px"><span>New prefix</span><input type="number" data-n="spNew" min="0" max="32" value="26"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-n="spGo" style="min-height:42px">Split →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-n="spPreset" data-ip="192.168.1.0" data-b="24" data-np="26">192.168.1.0/24 → 4 × /26</button>
              <button type="button" class="cn-btn cn-sm" data-n="spPreset" data-ip="10.0.0.0" data-b="8" data-np="10">10.0.0.0/8 → 4 × /10</button>
              <button type="button" class="cn-btn cn-sm" data-n="spPreset" data-ip="172.16.0.0" data-b="16" data-np="20">172.16.0.0/16 → 16 × /20</button>
              <button type="button" class="cn-btn cn-sm" data-n="spPreset" data-ip="192.168.10.0" data-b="24" data-np="28">192.168.10.0/24 → 16 × /28</button>
            </div>
            <div class="cn-note bad" data-n="spErr" style="margin-top:8px" hidden></div>
            <div data-n="spOut" style="margin-top:10px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-n-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>Routing: how packets find a path</h4><small>Distance Vector vs Link-State</small></div>
          <p>Routers build a <b>forwarding table</b> mapping each destination network to a next hop. Routing protocols compute those tables automatically:</p>
          ${ctx.table(['Algorithm', 'How it works', 'Protocols in the real world'], [
            ['<b>Distance Vector (Bellman-Ford)</b>', 'Every router periodically sends its whole distance table to direct neighbours. Each router updates its own table using “through neighbour N, cost = w + cost(N→dest)”. Converges slowly and suffers from count-to-infinity when links fail.', 'RIP (hop count), IGRP/EIGRP (advanced distance vector)'],
            ['<b>Link-State (Dijkstra)</b>', 'Every router floods a description of its own links to the whole area, so each router builds an identical topology graph. Then each runs Dijkstra from itself to compute shortest paths and a shortest-path tree.', 'OSPF, IS-232/IS-IS, and the internal view of a BGP-free IGP'],
          ])}
          ${ctx.note('<b>Real-world:</b> Inside an ISP or campus, OSPF/IS-IS (link-state) is standard because it converges quickly and scales with areas. Between autonomous systems — between ISPs and large networks — BGP (a path-vector protocol) is used instead. Your home router simply uses a default route plus a few connected subnets.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Routing simulator <small style="font-weight:500;color:var(--rr-muted)">— from cn_route</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-n="algoSeg" role="tablist" aria-label="Routing algorithm">
                <button type="button" class="active" data-algo="0">Distance Vector</button>
                <button type="button" data-algo="1">Link-State</button>
              </div>
              <label class="cn-field" style="flex:0 1 110px"><span>Source</span><select data-n="rSrc"></select></label>
              <label class="cn-field" style="flex:0 1 110px"><span>Destination</span><select data-n="rDst"></select></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-n="rSend" style="min-height:42px">▶ Send packet</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-n="rEdgeReset">↺ All links up</button>
              <button type="button" class="cn-btn cn-sm" data-n="rBasis" data-down="">Baseline</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-n="rBasis" data-down="2">Take link 2-4 down (cost 3)</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-n="rBasis" data-down="2,3">Take 2-4 &amp; 0-3 down</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-n="rBasis" data-down="2,3,5">Disconnect node 4</button>
            </div>
            <div class="cn-chips" data-n="rEdges" style="margin-top:9px"></div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-n="routeCanvas" aria-label="Routing topology with five nodes and weighted links"></canvas></div>
            <div class="cn-stats" data-n="rStats" style="margin-top:9px"></div>
            <div class="cn-note" data-n="rNote" style="margin-top:8px"></div>
            <div data-n="rPlayer" style="margin-top:9px"></div>
            <div class="cn-note" data-n="rStepNote" style="margin-top:8px"></div>
            <div class="cn-grid2" style="margin-top:10px;align-items:start">
              <div data-n="rUpdates"></div>
              <div data-n="rTables"></div>
            </div>
            <div style="margin-top:10px" data-n="rForward"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-n-s3">
          <div class="cn-stage-head"><span class="cn-stage-n">3</span><h4>Longest-prefix match</h4><small>The routing table lookup</small></div>
          <p>A real routing table has overlapping routes: a default route (<code>0.0.0.0/0</code>), summary routes (<code>10.0.0.0/8</code>), and more specific subnets (<code>10.1.2.0/24</code>). For each arriving packet the router checks which routes match the destination and picks the one with the <b>largest prefix length</b> — the most specific route always wins, regardless of the order in the table.</p>
          <p>Routers implement this lookup in hardware (TCAMs) at line rate, checking all prefixes in parallel and choosing the longest match.</p>
          ${ctx.note('<b>Real-world:</b> Your home router has a default route 0.0.0.0/0 pointing at your ISP plus connected routes for 192.168.1.0/24. A campus core router may hold a full BGP table of ~950,000+ IPv4 prefixes and still pick the longest match in nanoseconds.')}
          <div class="cn-layout" style="margin-top:10px">
            <div class="cn-card">
              <h4>Routing table lookup <small style="font-weight:500;color:var(--rr-muted)">— from cn_lpm</small></h4>
              <label class="cn-field"><span>Destination IP</span><input type="text" data-n="lpmDst" value="10.1.2.3" maxlength="20" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="margin-top:8px"><span>Routes <b>one prefix per line, optional “via &lt;name&gt;”</b></span>
                <textarea data-n="lpmRoutes" rows="6" spellcheck="false" autocomplete="off">0.0.0.0/0 via isp-gw
10.0.0.0/8 via core-a
10.1.0.0/16 via area-1
10.1.2.0/24 via floor-3-switch
10.1.2.128/25 via lab-router</textarea>
              </label>
              <div class="cn-row" style="margin-top:8px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-n="lpmGo">Look up →</button>
                <button type="button" class="cn-btn cn-sm" data-n="lpmPreset" data-p="std">Standard table</button>
                <button type="button" class="cn-btn cn-sm" data-n="lpmPreset" data-p="host">Host route /32 wins</button>
                <button type="button" class="cn-btn cn-sm" data-n="lpmPreset" data-p="none">No matching route</button>
              </div>
              <div class="cn-note bad" data-n="lpmErr" style="margin-top:8px" hidden></div>
              <div class="cn-stats" data-n="lpmStats" style="margin-top:9px"></div>
              <div class="cn-note" data-n="lpmDecision" style="margin-top:8px"></div>
              <div style="margin-top:10px" data-n="lpmTable"></div>
            </div>
            <div class="cn-card cn-flat">
              <h4>Why longest match?</h4>
              ${ctx.explain([
                ['Hierarchical addressing', 'A /8 route reaches an organisation; /16, /24 and /32 routes carve out smaller pieces inside it. Longest match lets the hierarchy coexist in one table.'],
                ['Default route is the fallback', '0.0.0.0/0 matches every address with zero network bits, so it is chosen only when nothing more specific matches.'],
                ['Order does not matter', 'Unlike access-control lists, routing lookups are not first-match; the longest prefix wins (ties broken by metric).'],
                ['Try it', 'Look up 10.1.2.3, then change the destination to 10.1.2.200 — the /25 route at 10.1.2.128 wins because it matches 25 bits vs 24.'],
              ])}
            </div>
          </div>
        </section>

        <section class="cn-stage" id="cn-n-s4">
          <div class="cn-stage-head"><span class="cn-stage-n">4</span><h4>Network Address Translation</h4><small>Many private hosts, one public address</small></div>
          <p>Your LAN uses private addresses such as <code>10.0.0.2</code>, which are not routable on the Internet. The home router performs <b>NAPT</b> (Network Address and Port Translation): when a packet leaves the LAN, it rewrites the source to the router's public IP plus a unique port and records that mapping. Replies arriving at the public IP and that port are translated back to the right private host and port. Inbound packets that match no mapping are dropped.</p>
          ${ctx.note('<b>Real-world:</b> NAT is how a whole home or office shares one IPv4 address. It also acts as an accidental firewall: unsolicited inbound connections fail unless you add a port-forwarding rule. NAT breaks end-to-end addressing, which is one reason IPv6 was designed with abundant addresses and no NAT requirement.')}
          <div class="cn-layout" style="margin-top:10px">
            <div class="cn-card">
              <h4>NAT gateway lab <small style="font-weight:500;color:var(--rr-muted)">— cn_nat_reset / cn_nat_out / cn_nat_in</small></h4>
              <div class="cn-lab-sub"><span class="cn-tag step">outbound</span><span style="color:var(--rr-muted)">LAN host → Internet</span></div>
              <div class="cn-grid3" style="margin-top:7px">
                <label class="cn-field"><span>Private host</span>
                  <select data-n="natHost">
                    <option value="167772162">10.0.0.2</option>
                    <option value="167772163">10.0.0.3</option>
                    <option value="3232235796">192.168.1.20</option>
                  </select>
                </label>
                <label class="cn-field"><span>Source port</span><input type="number" data-n="natPort" min="1024" max="65535" value="40000"></label>
                <label class="cn-field"><span>Destination <b>ip:port</b></span><input type="text" data-n="natDst" value="8.8.8.8:53" autocomplete="off" spellcheck="false"></label>
              </div>
              <div class="cn-row cn-tight" style="margin-top:8px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-n="natOut">▶ Send outbound</button>
                <button type="button" class="cn-btn cn-sm" data-n="natOut2">Send from 10.0.0.3:50000</button>
              </div>
              <div class="cn-lab-sub" style="margin-top:12px"><span class="cn-tag demo">inbound</span><span style="color:var(--rr-muted)">Internet → public port on the router</span></div>
              <div class="cn-grid2" style="margin-top:7px">
                <label class="cn-field"><span>Inbound destination port</span><input type="number" data-n="natInPort" min="1" max="65535" value="40001"></label>
                <label class="cn-field"><span>Inbound source <b>ip:port</b></span><input type="text" data-n="natSrc" value="8.8.8.8:53" autocomplete="off" spellcheck="false"></label>
              </div>
              <div class="cn-row cn-tight" style="margin-top:8px">
                <button type="button" class="cn-btn cn-primary cn-sm" data-n="natIn">◀ Inject inbound packet</button>
                <button type="button" class="cn-btn cn-sm cn-warn" data-n="natDrop">Unsolicited packet (port 40099)</button>
                <button type="button" class="cn-btn cn-sm" data-n="natReset">↺ Reset NAT table</button>
              </div>
              <div class="cn-note bad" data-n="natErr" style="margin-top:8px" hidden></div>
              <div class="cn-note" data-n="natNote" style="margin-top:9px"></div>
              <div style="margin-top:9px" data-n="natTable"></div>
            </div>
            <div class="cn-stack">
              <div class="cn-card cn-flat">
                <h4>Gateway view <small style="font-weight:500;color:var(--rr-muted)">— public IP 203.0.113.5</small></h4>
                <div class="cn-canvas-wrap"><canvas data-n="natCanvas" aria-label="NAT gateway diagram showing private LAN, router translation table and public Internet"></canvas></div>
              </div>
              <div class="cn-card cn-flat">
                <h4>What NAPT rewrites</h4>
                ${ctx.explain([
                  ['Outbound', 'Source privateIP:port → publicIP:newPort. A new mapping row is created (and reused if the same flow repeats).'],
                  ['Inbound reply', 'Destination publicIP:port is looked up; the packet is rewritten to privateIP:port and forwarded into the LAN.'],
                  ['Unsolicited inbound', 'No mapping matches → dropped. This is why an internal web server needs a static port-forward rule to be reachable from outside.'],
                  ['Port exhaustion', 'NAPT multiplexes many hosts on one IP using ports; the mapping table is keyed by destination too in real routers for full-cone/symmetric behaviour.'],
                ])}
              </div>
            </div>
          </div>
        </section>`;

      /* ============================================================= IPv4 */
      const seenIp = { priv: false, pub: false };
      function renderIp(r, fromUser) {
        const out = $('[data-n="ipOut"]');
        const flags = [
          ['Private (RFC 1918)', r.isPrivate], ['Loopback', r.isLoopback], ['Link-local', r.isLinkLocal],
          ['Multicast', r.isMulticast], ['Limited broadcast', r.isBroadcast], ['Documentation', r.isDocumentation],
        ];
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Address', '<span style="font-size:14px">' + ctx.esc(r.ip) + '</span>')}
            ${ctx.stat('Class', r.class || '—')}
            ${ctx.stat('Integer', r.integer)}
            ${ctx.stat('Hex', '0x' + r.hex)}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            <div class="cn-row" style="gap:5px;flex-wrap:wrap">
              ${r.octets.map((o, i) => `<span class="cn-bit" style="flex-direction:column;min-width:64px;height:auto;padding:5px 8px"><b style="font-size:14px">${o}</b><small style="font:600 9px ui-monospace,monospace;color:var(--rr-muted)">${r.binaryOctets[i]}</small><small style="font:600 8.5px ui-monospace,monospace;color:var(--rr-muted)">hex ${o.toString(16).toUpperCase().padStart(2, '0')}</small></span>`).join('')}
            </div>
            <div style="margin-top:8px">${ctx.bitGroup('32 bits', r.binary.replace(/\./g, '').replace(/\s/g, ''), {})}</div>
            <div class="cn-chips" style="margin-top:8px">
              ${flags.map(f => `<span class="cn-chip ${f[1] ? 'warn' : ''}" style="${f[1] ? '' : 'opacity:.55'}">${f[1] ? '✓' : '·'} ${f[0]}</span>`).join('')}
            </div>
            <div class="cn-note" style="margin-top:8px">${ctx.esc(r.note || '')}</div>
          </div>`;
        if (fromUser) {
          if (r.isPrivate) seenIp.priv = true;
          else if (!r.isLoopback && !r.isLinkLocal && !r.isMulticast && !r.isBroadcast && !r.isDocumentation) seenIp.pub = true;
          if (seenIp.priv && seenIp.pub) ctx.complete('network-ipv4');
        }
      }
      function runIp(fromUser) {
        const ip = $('[data-n="ipIn"]').value.trim();
        const err = $('[data-n="ipErr"]');
        const r = ctx.callText('cn_ipv4', ip);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Enter a valid IPv4 address such as 192.168.1.1.'; $('[data-n="ipOut"]').innerHTML = ''; return; }
        err.hidden = true; renderIp(r, fromUser);
      }
      $('[data-n="ipGo"]').addEventListener('click', () => runIp(true));
      $('[data-n="ipIn"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runIp(true); });
      $$('[data-n="ipPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-n="ipIn"]').value = b.dataset.ip; runIp(true); }));

      /* =========================================================== Subnet */
      const subState = { userRun: false, lastPrefix: 0 };
      function drawSubmask(r) {
        const b = r.binary;
        $('[data-n="subBits"]').innerHTML = `
          <div class="cn-card cn-flat">
            <div class="cn-lab-sub"><span class="cn-tag step">${r.prefix} network bits</span><span class="cn-tag exp">${32 - r.prefix} host bits</span><span style="color:var(--rr-muted)">violet = network (mask bit 1) · plain = host (mask bit 0)</span></div>
            <div style="margin-top:8px">${ctx.bitGroup('IP', b.ip.replace(/\./g, ''), { fcs: Array.from({ length: r.prefix }, (_, i) => i), cur: r.prefix < 32 ? r.prefix - 1 : -1 })}</div>
            <div style="margin-top:6px">${ctx.bitGroup('Mask', b.mask.replace(/\./g, ''), { fcs: Array.from({ length: r.prefix }, (_, i) => i) })}</div>
            <div style="margin-top:6px">${ctx.bitGroup('Network', b.network.replace(/\./g, ''), { fcs: Array.from({ length: r.prefix }, (_, i) => i) })}</div>
            <div style="margin-top:6px">${ctx.bitGroup('Broadcast', b.broadcast.replace(/\./g, ''), { fcs: Array.from({ length: r.prefix }, (_, i) => i) })}</div>
            <div class="cn-note" style="margin-top:8px">Network bits (violet) stay fixed for every host in this subnet; host bits (plain) range from all 0s (network address) to all 1s (broadcast address).</div>
          </div>`;
      }
      function renderSubnet(r, fromUser) {
        const out = $('[data-n="subOut"]');
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Network', '<span style="font-size:14px">' + r.network + '</span>')}
            ${ctx.stat('Broadcast', '<span style="font-size:14px">' + r.broadcast + '</span>')}
            ${ctx.stat('Usable range', '<span style="font-size:12px">' + r.firstHost + ' – ' + r.lastHost + '</span>')}
            ${ctx.stat('Total addresses', r.totalAddresses)}
            ${ctx.stat('Usable hosts', r.usableHosts, 'good')}
            ${ctx.stat('Mask', r.maskPrefix + ' · ' + r.mask)}
            ${ctx.stat('Wildcard', r.wildcard)}
            ${ctx.stat('Host bits', 32 - r.prefix)}
          </div>
          <div style="margin-top:8px" class="cn-chips">
            <span class="cn-chip">CIDR: ${ctx.esc(r.network + r.maskPrefix)}</span>
            <span class="cn-chip">Class ${ctx.esc(r.class || '—')}</span>
            ${r.isPrivate ? '<span class="cn-chip warn">RFC 1918 private</span>' : '<span class="cn-chip">public</span>'}
            <span class="cn-chip">Range ${ctx.esc(r.range)}</span>
          </div>
          <div class="cn-note" style="margin-top:8px"><ul class="cn-explain" style="margin:0">${(r.notes || []).map(n => '<li>' + ctx.esc(n) + '</li>').join('')}</ul></div>`;
        drawSubmask(r);
        if (fromUser && r.prefix >= 24) subState.subDone = true;
        if (subState.subDone && subState.splitDone) ctx.complete('network-split');
      }
      function runSubnet(fromUser, prefixOverride) {
        const ip = $('[data-n="subIp"]').value.trim();
        let p = prefixOverride != null ? prefixOverride : Math.round(+$('[data-n="subPrefix"]').value);
        if (isNaN(p)) p = 0; p = ctx.clamp(p, 0, 32);
        $('[data-n="subPrefix"]').value = p; $('[data-n="subRange"]').value = p; $('[data-n="subRangeLabel"]').textContent = '/' + p;
        const err = $('[data-n="subErr"]');
        const r = ctx.callText('cn_subnet', ip, p);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Invalid address or prefix.'; $('[data-n="subOut"]').innerHTML = ''; $('[data-n="subBits"]').innerHTML = ''; return; }
        err.hidden = true; subState.userRun = subState.userRun || !!fromUser; subState.lastPrefix = p;
        renderSubnet(r, fromUser);
      }
      $('[data-n="subRange"]').addEventListener('input', () => { $('[data-n="subPrefix"]').value = $('[data-n="subRange"]').value; $('[data-n="subRangeLabel"]').textContent = '/' + $('[data-n="subRange"]').value; });
      $('[data-n="subRange"]').addEventListener('change', () => runSubnet(true));
      $('[data-n="subPrefix"]').addEventListener('change', () => runSubnet(true));
      $('[data-n="subGo"]').addEventListener('click', () => runSubnet(true));
      $('[data-n="subIp"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runSubnet(true); });
      $$('[data-n="subPreset"]').forEach(b => b.addEventListener('click', () => runSubnet(true, +b.dataset.p)));

      /* ============================================================ Split */
      function renderSplit(r, fromUser) {
        const out = $('[data-n="spOut"]');
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Base network', r.baseNetwork + '/' + r.basePrefix)}
            ${ctx.stat('New prefix', '/' + r.newPrefix)}
            ${ctx.stat('Subnets', r.count, 'good')}
            ${ctx.stat('Borrowed bits', r.newPrefix - r.basePrefix)}
            ${ctx.stat('Hosts per subnet', r.subnets[0] ? r.subnets[0].usableHosts : '—')}
          </div>
          <div class="cn-note" style="margin-top:8px"><b>Rule:</b> borrowing <i>b</i> bits creates 2<sup>b</sup> subnets; hosts per subnet drop from 2<sup>(32−base)</sup> to 2<sup>(32−new)</sup>. Make sure the new prefix covers the base network size.</div>
          ${ctx.table(['#', 'Subnet (CIDR)', 'Network', 'Broadcast', 'Usable hosts', 'Host range'], r.subnets.slice(0, 32).map(s => [
            s.index + 1, '<b>' + ctx.esc(s.cidr) + '</b>', ctx.esc(s.network), ctx.esc(s.broadcast),
            s.usableHosts, ctx.esc(s.firstHost + ' – ' + s.lastHost),
          ]))}
          ${r.count > 32 ? `<div class="cn-note" style="margin-top:8px">Showing the first 32 of ${r.count} subnets.</div>` : ''}
          <div class="cn-note" style="margin-top:8px"><ul class="cn-explain" style="margin:0">${(r.notes || []).map(n => '<li>' + ctx.esc(n) + '</li>').join('')}</ul></div>`;
        if (fromUser && r.count >= 4) subState.splitDone = true;
        if (subState.subDone && subState.splitDone) ctx.complete('network-split');
      }
      function runSplit(fromUser) {
        const ip = $('[data-n="spIp"]').value.trim();
        const base = Math.round(+$('[data-n="spBase"]').value), np = Math.round(+$('[data-n="spNew"]').value);
        const err = $('[data-n="spErr"]');
        const r = ctx.callText('cn_subnet_split', ip, base, np);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Invalid split parameters.'; $('[data-n="spOut"]').innerHTML = ''; return; }
        err.hidden = true; renderSplit(r, fromUser);
      }
      $('[data-n="spGo"]').addEventListener('click', () => runSplit(true));
      $$('[data-n="spPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-n="spIp"]').value = b.dataset.ip; $('[data-n="spBase"]').value = b.dataset.b; $('[data-n="spNew"]').value = b.dataset.np; runSplit(true);
      }));

      /* =========================================================== ROUTING */
      const RNODES = ['0 · A', '1 · B', '2 · C', '3 · D', '4 · E'];
      const RPOS = [
        { x: 0.10, y: 0.30 }, { x: 0.36, y: 0.13 }, { x: 0.62, y: 0.16 }, { x: 0.36, y: 0.80 }, { x: 0.87, y: 0.62 },
      ];
      const REDGES = [
        [0, 1, 2], [1, 2, 2], [2, 4, 3], [0, 3, 1], [3, 4, 10], [1, 3, 4],
      ];
      const rState = { algo: 0, src: 0, dst: 4, down: new Set(), result: null, step: 0, seenAlgo: new Set(), userDown: false, packet: null, anim: 0, raf: 0 };
      const rCanvas = $('[data-n="routeCanvas"]');
      const rEdgesChips = $('[data-n="rEdges"]');
      const rSrc = $('[data-n="rSrc"]'), rDst = $('[data-n="rDst"]');
      rSrc.innerHTML = RNODES.map((n, i) => `<option value="${i}">Node ${i}</option>`).join('');
      rDst.innerHTML = RNODES.map((n, i) => `<option value="${i}">Node ${i}</option>`).join('');
      rSrc.value = '0'; rDst.value = '4';
      function rEdgeKey(a, b) { return a < b ? a + '-' + b : b + '-' + a; }
      const rPlayerRoot = document.createElement('div');
      rPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-n="rPlayer"]').appendChild(rPlayerRoot);

      function drawRoute() {
        const fit = ctx.fitCanvas(rCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const padX = Math.max(28, W * 0.07), padY = Math.max(30, H * 0.14);
        const pos = i => ({ x: padX + RPOS[i].x * (W - 2 * padX), y: padY + RPOS[i].y * (H - 2 * padY) });
        const r = rState.result;
        const pathSet = new Set();
        if (r && r.ok && r.reachable && Array.isArray(r.path)) for (let i = 0; i + 1 < r.path.length; i++) pathSet.add(rEdgeKey(r.path[i], r.path[i + 1]));
        const treeSet = new Set();
        if (r && r.ok && r.algorithm === 'ls' && r.treeEdges) r.treeEdges.forEach(e => treeSet.add(rEdgeKey(e[0], e[1])));
        REDGES.forEach((e, i) => {
          const a = pos(e[0]), b = pos(e[1]);
          const down = rState.down.has(i);
          const onPath = pathSet.has(rEdgeKey(e[0], e[1]));
          const onTree = treeSet.has(rEdgeKey(e[0], e[1]));
          g.save();
          g.strokeStyle = down ? P.red : (onPath ? P.orange : (onTree ? P.violet : P.line2));
          g.lineWidth = down ? 2 : (onPath ? 5 : (onTree ? 3.5 : 2.5));
          if (down) g.setLineDash([6, 5]);
          g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore();
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          // weight badge
          g.save();
          g.fillStyle = P.panel; g.strokeStyle = down ? P.red : (onPath ? P.orange : P.line2); g.lineWidth = 1.2;
          ctx.roundRect(g, mx - 13, my - 10, 26, 20, 8); g.fill(); g.stroke(); g.restore();
          ctx.text(g, down ? '×' : String(e[2]), mx, my + 0.5, { color: down ? P.red : (onPath ? P.orange : P.ink), align: 'center', font: '700 10px ui-monospace, monospace' });
          if (onPath && !down) ctx.arrow(g, a.x + (b.x - a.x) * 0.5, a.y + (b.y - a.y) * 0.5, a.x + (b.x - a.x) * 0.72, a.y + (b.y - a.y) * 0.72, P.orange, { width: 2.5, head: 6 });
        });
        // packet animation
        if (rState.packet && rState.packet.path.length > 1) {
          const pts = rState.packet.path.map(pos);
          const segs = []; let total = 0;
          for (let i = 0; i + 1 < pts.length; i++) { const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); segs.push(d); total += d; }
          let target = ctx.clamp(rState.anim, 0, 1) * total, idx = 0;
          while (idx < segs.length - 1 && target > segs[idx]) { target -= segs[idx]; idx++; }
          const a = pts[idx], b = pts[idx + 1], f = segs[idx] ? ctx.clamp(target / segs[idx], 0, 1) : 0;
          const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          g.save(); g.fillStyle = P.orange; g.strokeStyle = P.panel; g.lineWidth = 2.5;
          ctx.roundRect(g, x - 9, y - 7, 18, 14, 4); g.fill(); g.stroke(); g.restore();
        }
        const R = Math.max(15, Math.min(21, W * 0.023));
        RPOS.forEach((np, i) => {
          const p = pos(i);
          const isSrc = i === rState.src, isDst = i === rState.dst;
          const stroke = isSrc ? P.teal : (isDst ? P.violet : P.line2);
          g.save(); g.fillStyle = P.panel; g.strokeStyle = stroke; g.lineWidth = isSrc || isDst ? 3 : 2;
          g.beginPath(); g.arc(p.x, p.y, R, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
          ctx.text(g, String(i), p.x, p.y, { color: isSrc ? P.teal : (isDst ? P.violet : P.ink), align: 'center', font: `700 ${R * 0.72}px ui-monospace, monospace` });
          ctx.text(g, i === rState.src ? 'source' : (i === rState.dst ? 'destination' : 'router'), p.x, p.y + R + 11, { color: P.muted, align: 'center', font: '600 9px ui-sans-serif, system-ui, sans-serif' });
        });
        ctx.text(g, 'orange = chosen path · violet = Dijkstra tree (LS) · red dashed = link down · badge = link cost', W / 2, H - 9, { color: P.muted, align: 'center', font: '600 9px ui-monospace, monospace', maxWidth: W - 12 });
      }
      function bindRouteClicks() {
        rCanvas.addEventListener('click', ev => {
          const fit = ctx.fitCanvas(rCanvas); if (!fit) return;
          const rect = rCanvas.getBoundingClientRect();
          const x = (ev.clientX - rect.left) * (fit.W / rect.width), y = (ev.clientY - rect.top) * (fit.H / rect.height);
          const W = fit.W, H = fit.H, padX = Math.max(28, W * 0.07), padY = Math.max(30, H * 0.14);
          const pos = i => ({ x: padX + RPOS[i].x * (W - 2 * padX), y: padY + RPOS[i].y * (H - 2 * padY) });
          let best = -1, bd = 1e9;
          REDGES.forEach((e, i) => { const a = pos(e[0]), b = pos(e[1]); const d = Math.hypot(x - (a.x + b.x) / 2, y - (a.y + b.y) / 2); if (d < bd) { bd = d; best = i; } });
          if (best >= 0 && bd < 26) { rState.userDown = true; toggleRouteEdge(best); }
        });
      }
      function toggleRouteEdge(i) {
        if (rState.down.has(i)) rState.down.delete(i); else rState.down.add(i);
        rState.userDown = true; rState.packet = null; if (rState.raf) { cancelAnimationFrame(rState.raf); rState.raf = 0; }
        runRoute(true);
      }
      rEdgesChips.addEventListener('click', ev => { const b = ev.target.closest('[data-edge]'); if (b) toggleRouteEdge(+b.dataset.edge); });
      function renderRouteChips() {
        rEdgesChips.innerHTML = REDGES.map((e, i) => `<button type="button" class="cn-btn cn-sm${rState.down.has(i) ? ' cn-warn' : ''}" data-edge="${i}" aria-pressed="${rState.down.has(i) ? 'true' : 'false'}">×${i} · ${e[0]}–${e[1]} · cost ${e[2]}${rState.down.has(i) ? ' · DOWN' : ''}</button>`).join('');
      }
      function renderRouteTables() {
        const r = rState.result;
        if (!r || !r.ok) return;
        const step = r.steps[Math.min(rState.step, r.steps.length - 1)];
        const updatesHost = $('[data-n="rUpdates"]'), tablesHost = $('[data-n="rTables"]');
        // updates / settled panel
        if (r.algorithm === 'dv') {
          const changed = step.changedNodes || [];
          updatesHost.innerHTML = `<div class="cn-card cn-flat" style="height:100%">
            <h4>Round ${step.round} changes <small style="font-weight:500;color:var(--rr-muted)">— ${changed.length} node(s) updated</small></h4>
            ${step.updates && step.updates.length ? ctx.table(['Node', 'Destination', 'Old cost', 'New cost', 'Via'], step.updates.slice(0, 14).map(u => [
              'R' + u.node, 'R' + u.dest, u.oldCost < 0 ? '∞' : u.oldCost, '<b>' + u.newCost + '</b>', 'R' + u.via,
            ])) + (step.updates.length > 14 ? `<div class="cn-note" style="margin-top:6px">Showing 14 of ${step.updates.length} updates this round.</div>` : '')
              : '<div class="cn-note">No entries changed in this round — every router already has its shortest distances, so the protocol has <b>converged</b>.</div>'}
            <div class="cn-note" style="margin-top:8px">Each round every router sends its distance vector to its neighbours and relaxes its table (Bellman-Ford): <code>dist(A→D) = min over neighbours N of (cost(A,N) + dist(N→D))</code>.</div>
          </div>`;
          const tables = step.tables || [];
          const rows = Array.from({ length: r.n }, (_, d) => {
            const row = ['<b>R' + d + '</b>'];
            for (let dest = 0; dest < r.n; dest++) {
              const ent = tables.find(t => t.node === d); if (!ent) { row.push('—'); continue; }
              const c = ent.dist[dest];
              row.push(c < 0 ? '<span style="color:var(--rr-muted)">∞</span>' : String(c));
            }
            return row;
          });
          tablesHost.innerHTML = `<div class="cn-card cn-flat" style="height:100%">
            <h4>Distance tables after round ${step.round}</h4>
            ${ctx.table(['From \\ to'].concat(Array.from({ length: r.n }, (_, d) => 'to R' + d)), rows)}
            <div class="cn-note" style="margin-top:8px">Cost = distance to each destination in this topology's weight units; ∞ = unreachable.</div>
          </div>`;
        } else {
          const settled = (r.settledOrder || []).slice(0, rState.step + 1);
          updatesHost.innerHTML = `<div class="cn-card cn-flat" style="height:100%">
            <h4>Dijkstra step ${rState.step + 1} <small style="font-weight:500;color:var(--rr-muted)">— settle node R${step.node}</small></h4>
            <div class="cn-chips" style="margin-bottom:8px"><span class="cn-chip">Settled order: ${settled.map(n => 'R' + n).join(' → ')}</span><span class="cn-chip ${settled.length === r.n ? 'good' : ''}">${settled.length} / ${r.n}</span></div>
            ${step.updated && step.updated.length ? ctx.table(['Neighbour', 'Old cost', 'New cost', 'Via'], step.updated.map(u => ['R' + u.node, u.oldCost < 0 ? '∞' : u.oldCost, '<b>' + u.newCost + '</b>', 'R' + u.via])) : '<div class="cn-note">No neighbour improved its cost from this node.</div>'}
            <div class="cn-note" style="margin-top:8px">Dijkstra repeatedly takes the unvisited node with the smallest tentative distance, marks it settled, and relaxes its outgoing links. Each router floods its links first so everyone has the same graph.</div>
          </div>`;
          tablesHost.innerHTML = `<div class="cn-card cn-flat" style="height:100%">
            <h4>Tentative distances from source R${r.src}</h4>
            ${ctx.table(['Node', 'Distance', 'Previous hop', 'Settled?'], Array.from({ length: r.n }, (_, n) => [
              'R' + n,
              step.dist[n] < 0 ? '<span style="color:var(--rr-muted)">∞</span>' : (n === r.src ? '<b>0</b>' : String(step.dist[n])),
              step.prev[n] < 0 ? '<span style="color:var(--rr-muted)">—</span>' : 'R' + step.prev[n],
              settled.includes(n) ? '<span class="cn-tag exp">settled</span>' : '<span class="cn-tag">tentative</span>',
            ]))}
            <div class="cn-note" style="margin-top:8px">After the last node settles, following <code>prev</code> backwards from any destination gives the shortest-path tree (violet edges on the canvas).</div>
          </div>`;
        }
        // forwarding table for the source node
        const fwd = (r.forwarding || []).filter(f => f.node === rState.src);
        const content = r.algorithm === 'dv' ? 'Distance Vector' : 'Link-State';
        $('[data-n="rForward"]').innerHTML = `<div class="cn-card cn-flat">
          <h4>Forwarding table at source R${rState.src} <small style="font-weight:500;color:var(--rr-muted)">— computed by ${content} at the final step</small></h4>
          ${ctx.table(['Destination', 'Next hop', 'Total cost'], fwd.map(f => ['R' + f.dest, f.dest === rState.src ? '— (local)' : 'R' + f.nextHop, f.cost]))}
        </div>`;
      }
      function renderRouteStep() {
        const r = rState.result;
        if (!r || !r.ok) { $('[data-n="rStepNote"]').textContent = ''; return; }
        const steps = r.steps || [];
        const k = Math.min(rState.step, Math.max(0, steps.length - 1));
        const st = steps[k];
        const total = steps.length;
        const last = k === total - 1;
        let txt;
        if (r.algorithm === 'dv') txt = `<b>Step ${k + 1} / ${total} · round ${st.round}</b> — ${(st.changedNodes || []).length} router(s) updated their distance vectors; ${(st.updates || []).length} table entries changed.`;
        else txt = `<b>Step ${k + 1} / ${total} · settling node R${st.node}</b> — tentative distances ${JSON.stringify(st.dist)}.`;
        if (last) txt += r.reachable
          ? ` · <b style="color:var(--rr-green)">Converged:</b> shortest path R${r.src} → R${r.dst} is ${r.path.map(n => 'R' + n).join(' → ')} with total cost ${r.pathCost}.`
          : ` · <b style="color:var(--rr-red)">Converged with R${r.dst} unreachable</b> — the failed links disconnected the destination. Restore a link to reconnect.`;
        $('[data-n="rStepNote"]').innerHTML = txt;
        if (last && r.reachable && rState.down.size > 0 && rState.userDown && rState.userStep) ctx.complete('network-route');
      }
      function renderRouteResult() {
        const r = rState.result;
        const stats = $('[data-n="rStats"]'), note = $('[data-n="rNote"]');
        if (!r || !r.ok) { stats.innerHTML = ''; note.innerHTML = ctx.note(ctx.esc(r && r.error || 'Routing failed'), 'bad'); return; }
        stats.innerHTML = [
          ctx.stat('Algorithm', r.algorithm === 'dv' ? 'Distance Vector' : 'Link-State'),
          ctx.stat('Path', r.reachable ? r.path.map(n => 'R' + n).join(' → ') : 'Unreachable', r.reachable ? 'good' : 'bad'),
          ctx.stat('Total cost', r.reachable ? r.pathCost : '—'),
          ctx.stat('Hops', r.reachable ? r.hops : '—'),
          ctx.stat(r.algorithm === 'dv' ? 'Rounds' : 'Settled nodes', r.algorithm === 'dv' ? r.rounds : (r.settledOrder || []).length),
        ].join('');
        note.innerHTML = r.reachable
          ? `<b>Route found:</b> ${r.path.map(n => 'R' + n).join(' → ')} (cost ${r.pathCost}). ${r.down.length ? '<b style="color:var(--rr-amber)">' + r.down.length + ' link(s) down</b> — the protocol rerouted around the failure.' : 'No failures — this is the baseline shortest path.'}`
          : `<b style="color:var(--rr-red)">Destination unreachable.</b> Link(s) ${r.down.join(', ')} down disconnect R${r.src} from R${r.dst}. Bring a link back up to restore connectivity.`;
        note.className = 'cn-note' + (r.reachable ? (r.down.length ? ' warn' : '') : ' bad');
        renderRouteTables();
        renderRouteStep();
        drawRoute();
      }
      function runRoute(fromUser) {
        const dv = new Set();
        rState.down.forEach(i => dv.add(i));
        rState.result = (() => {
          ctx.putFloats(REDGES.flat());
          ctx.putTextZ(Array.from(rState.down).sort((a, b) => a - b).join(','));
          e().cn_route(5, REDGES.length, rState.algo, rState.src, rState.dst);
          return ctx.out();
        })();
        renderRouteChips();
        if (fromUser) {
          rState.seenAlgo.add(rState.algo === 0 ? 'dv' : 'ls');
          if (rState.seenAlgo.has('dv') && rState.seenAlgo.has('ls')) ctx.complete('network-dvls');
        }
        rState.step = 0;
        rPlayer.setIndex(0, true);
        renderRouteResult();
      }
      function startRoutePacket() {
        const r = rState.result;
        if (!r || !r.ok) return;
        if (!r.reachable) {
          ctx.toast('Unreachable — restore a link');
          $('[data-n="rNote"]').innerHTML = '<b>Packet dropped:</b> no active path from R' + rState.src + ' to R' + rState.dst + '. The router has no route to that destination.';
          $('[data-n="rNote"]').className = 'cn-note bad';
          return;
        }
        if (rState.raf) cancelAnimationFrame(rState.raf);
        rState.packet = { path: r.path.slice() };
        if (ctx.reducedMotion()) { rState.anim = 1; drawRoute(); finishRoutePacket(); return; }
        const start = performance.now(), dur = 900 + r.path.length * 150;
        const stepFn = now => {
          rState.anim = Math.min(1, (now - start) / dur);
          drawRoute();
          if (rState.anim < 1) rState.raf = requestAnimationFrame(stepFn);
          else { rState.raf = 0; finishRoutePacket(); }
        };
        rState.raf = requestAnimationFrame(stepFn);
      }
      function finishRoutePacket() {
        const r = rState.result;
        if (!r || !r.ok || !r.reachable) return;
        const note = $('[data-n="rNote"]');
        note.innerHTML = `✓ <b>Packet delivered</b> to R${r.dst} along ${r.path.map(n => 'R' + n).join(' → ')} (${r.hops} hop${r.hops === 1 ? '' : 's'}, cost ${r.pathCost}).${rState.down.size ? ' Delivered over the backup route with ' + rState.down.size + ' link(s) down.' : ''}`;
        note.className = 'cn-note good';
        if (rState.down.size > 0 && rState.userDown) ctx.complete('network-route');
      }
      const rPlayer = ctx.player(rPlayerRoot, {
        count: () => (rState.result && rState.result.ok && rState.result.steps) ? Math.max(1, rState.result.steps.length) : 1,
        interval: 1150,
        render(k) { rState.step = k; rState.userStep = true; renderRouteTables(); renderRouteStep(); },
      });
      $$('[data-n="algoSeg"] button').forEach(b => b.addEventListener('click', () => {
        rState.algo = +b.dataset.algo;
        $$('[data-n="algoSeg"] button').forEach(x => x.classList.toggle('active', x === b));
        rState.packet = null; runRoute(true);
      }));
      rSrc.addEventListener('change', () => { rState.src = +rSrc.value; rState.packet = null; runRoute(true); });
      rDst.addEventListener('change', () => { rState.dst = +rDst.value; rState.packet = null; runRoute(true); });
      $('[data-n="rSend"]').addEventListener('click', startRoutePacket);
      $('[data-n="rEdgeReset"]').addEventListener('click', () => { rState.down.clear(); rState.userDown = false; rState.userStep = false; rState.packet = null; runRoute(true); ctx.toast('All links restored'); });
      $$('[data-n="rBasis"]').forEach(b => b.addEventListener('click', () => {
        rState.down = new Set((b.dataset.down || '').split(',').map(s => s.trim()).filter(s => s !== '').map(Number).filter(n => !isNaN(n)));
        rState.userDown = rState.down.size > 0; rState.userStep = false; rState.packet = null;
        if (rState.raf) { cancelAnimationFrame(rState.raf); rState.raf = 0; }
        runRoute(true);
        rPlayer.setIndex((rState.result.steps || []).length - 1, true);
      }));

      /* =============================================================== LPM */
      const LPM_PRESETS = {
        std: {
          dst: '10.1.2.3',
          routes: '0.0.0.0/0 via isp-gw\n10.0.0.0/8 via core-a\n10.1.0.0/16 via area-1\n10.1.2.0/24 via floor-3-switch\n10.1.2.128/25 via lab-router',
        },
        host: {
          dst: '10.1.2.200',
          routes: '0.0.0.0/0 via isp-gw\n10.0.0.0/8 via core-a\n10.1.0.0/16 via area-1\n10.1.2.0/24 via floor-3-switch\n10.1.2.128/25 via lab-router',
        },
        none: {
          dst: '8.8.8.8',
          routes: '10.0.0.0/8 via core-a\n10.1.0.0/16 via area-1\n10.1.2.0/24 via floor-3-switch\n10.1.2.128/25 via lab-router',
        },
      };
      function renderLpm(r, fromUser) {
        const stats = $('[data-n="lpmStats"]'), dec = $('[data-n="lpmDecision"]'), out = $('[data-n="lpmTable"]');
        stats.innerHTML = [
          ctx.stat('Destination', r.dst),
          ctx.stat('Routes checked', r.entries.length),
          ctx.stat('Routes matching', r.matchedCount, r.matchedCount ? 'good' : 'warn'),
          ctx.stat('Chosen prefix', r.best ? '/' + r.best.prefix : 'none', r.best ? 'good' : 'bad'),
        ].join('');
        dec.innerHTML = r.best ? `<b>Decision:</b> ${ctx.esc(r.decision)} ${r.best.prefix === 32 ? 'A /32 host route is the most specific match possible.' : ''}` : `<b>No route to host:</b> ${ctx.esc(r.decision)}`;
        dec.className = 'cn-note' + (r.best ? ' good' : ' bad');
        out.innerHTML = ctx.table(['#', 'Route', 'Prefix', 'Mask', 'Matches destination?', 'Network bits matched', 'Result'], r.entries.map((en, i) => {
          const isBest = r.best && r.best.index === i;
          return [
            i + 1,
            '<code>' + ctx.esc(en.cidr) + '</code>',
            '/' + en.prefix,
            ctx.esc(en.mask),
            en.matches ? '<span class="cn-tag exp">yes</span>' : '<span class="cn-tag">no</span>',
            en.matches ? (isBest ? '<b>' + r.best.matchBits + '/32</b>' : '≤' + en.prefix) : '—',
            isBest ? '<b style="color:var(--rr-green)">★ longest match — chosen</b>' : (en.matches ? 'matches, but shorter' : 'ignored'),
          ];
        }), r.entries.map((en, i) => r.best && r.best.index === i ? 'best' : ''));
        if (!r.matchedCount) out.innerHTML += ctx.note('No entry matched all its network bits. Real routers respond with an ICMP “destination network unreachable” error when neither a specific route nor a default route matches.', 'bad');
        if (fromUser && r.matchedCount >= 4) ctx.complete('network-lpm');
      }
      function runLpm(fromUser) {
        const dst = $('[data-n="lpmDst"]').value.trim();
        const routes = $('[data-n="lpmRoutes"]').value;
        const err = $('[data-n="lpmErr"]');
        const r = ctx.callText('cn_lpm', dst + '\n' + routes);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Enter a destination IPv4 address and routes like 10.0.0.0/8 via core.'; $('[data-n="lpmStats"]').innerHTML = ''; $('[data-n="lpmDecision"]').textContent = ''; $('[data-n="lpmTable"]').innerHTML = ''; return; }
        err.hidden = true; renderLpm(r, fromUser);
      }
      $('[data-n="lpmGo"]').addEventListener('click', () => runLpm(true));
      $$('[data-n="lpmPreset"]').forEach(b => b.addEventListener('click', () => {
        const p = LPM_PRESETS[b.dataset.p];
        $('[data-n="lpmDst"]').value = p.dst; $('[data-n="lpmRoutes"]').value = p.routes; runLpm(true);
      }));

      /* =============================================================== NAT */
      const nat = { entries: [], last: null, action: 'idle', seen: { out: false, in: false, drop: false } };
      const natCanvas = $('[data-n="natCanvas"]');
      function drawNat() {
        const fit = ctx.fitCanvas(natCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const cy = H * 0.46;
        const lanW = Math.min(120, W * 0.27), rtrW = Math.min(112, W * 0.26), netW = Math.min(96, W * 0.22);
        const lanX = W * 0.14, rtrX = W * 0.5, netX = W * 0.86;
        // LAN hosts
        g.save(); g.fillStyle = ctx.rgba(P.teal, 0.12); g.strokeStyle = P.teal; g.lineWidth = 1.5;
        ctx.roundRect(g, lanX - lanW / 2, cy - 36, lanW, 72, 10); g.fill(); g.stroke(); g.restore();
        ctx.text(g, 'Private LAN', lanX, cy - 23, { color: P.ink, align: 'center', font: '700 10px ui-sans-serif, system-ui, sans-serif' });
        const hosts = ['10.0.0.2', '10.0.0.3', '192.168.1.20'];
        hosts.forEach((h, i) => {
          const y = cy - 11 + i * 14;
          const active = nat.last && nat.last.private && (nat.last.private.host === h || (nat.last.action === 'out' && nat.last.private && nat.last.private.host === h));
          ctx.text(g, h, lanX, y, { color: active ? P.orange : P.muted, align: 'center', font: (active ? '700 ' : '600 ') + '8.5px ui-monospace, monospace' });
        });
        // NAT router
        g.save(); g.fillStyle = ctx.rgba(P.orange, 0.13); g.strokeStyle = P.orange; g.lineWidth = 2;
        ctx.roundRect(g, rtrX - rtrW / 2, cy - 32, rtrW, 64, 10); g.fill(); g.stroke(); g.restore();
        ctx.text(g, 'NAT router', rtrX, cy - 18, { color: P.ink, align: 'center', font: '700 10px ui-sans-serif, system-ui, sans-serif' });
        ctx.text(g, '203.0.113.5', rtrX, cy - 4, { color: P.orange, align: 'center', font: '700 9px ui-monospace, monospace' });
        ctx.text(g, nat.entries.length + ' mapping' + (nat.entries.length === 1 ? '' : 's'), rtrX, cy + 10, { color: P.muted, align: 'center', font: '600 8.5px ui-monospace, monospace' });
        const ent = nat.entries.slice(-2);
        ent.forEach((en, i) => ctx.text(g, en.publicPort + ' → ' + en.privateHost + ':' + en.privatePort, rtrX, cy + 22 + i * 10, { color: P.muted, align: 'center', font: '600 7.5px ui-monospace, monospace', maxWidth: rtrW - 6 }));
        // Internet cloud
        g.save(); g.fillStyle = ctx.rgba(P.sky, 0.14); g.strokeStyle = P.sky; g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(netX - netW * 0.28, cy + 4, netW * 0.36, 22, 0, 0, Math.PI * 2);
        g.ellipse(netX + 2, cy - 8, netW * 0.4, 25, 0, 0, Math.PI * 2);
        g.ellipse(netX + netW * 0.28, cy + 4, netW * 0.34, 21, 0, 0, Math.PI * 2);
        g.fill(); g.stroke(); g.restore();
        ctx.text(g, 'Internet', netX, cy, { color: P.ink, align: 'center', font: '700 10px ui-sans-serif, system-ui, sans-serif' });
        ctx.text(g, nat.last && nat.last.dst ? nat.last.dst.ip + ':' + nat.last.dst.port : '8.8.8.8:53', netX, cy + 38, { color: P.muted, align: 'center', font: '600 8.5px ui-monospace, monospace', maxWidth: netW + 20 });
        // base links
        g.save(); g.strokeStyle = P.line2; g.lineWidth = 2;
        g.beginPath(); g.moveTo(lanX + lanW / 2, cy); g.lineTo(rtrX - rtrW / 2, cy); g.moveTo(rtrX + rtrW / 2, cy); g.lineTo(netX - netW * 0.5, cy); g.stroke(); g.restore();
        // action annotation
        const l = nat.last;
        if (l && l.ok) {
          if (l.action === 'out') {
            ctx.arrow(g, lanX + lanW / 2 + 4, cy - 8, rtrX - rtrW / 2 - 4, cy - 8, P.orange, { width: 2.5, head: 7 });
            ctx.arrow(g, rtrX + rtrW / 2 + 4, cy - 8, netX - netW * 0.52, cy - 8, P.orange, { width: 2.5, head: 7 });
            ctx.text(g, 'SNAT: ' + l.private.host + ':' + l.private.port + ' → ' + l.public.ip + ':' + l.public.port, W / 2, 16, { color: P.orange, align: 'center', font: '700 9.5px ui-monospace, monospace', maxWidth: W - 12 });
          } else if (l.action === 'in') {
            ctx.arrow(g, netX - netW * 0.52, cy - 8, rtrX + rtrW / 2 + 4, cy - 8, P.teal, { width: 2.5, head: 7 });
            ctx.arrow(g, rtrX - rtrW / 2 - 4, cy - 8, lanX + lanW / 2 + 4, cy - 8, P.teal, { width: 2.5, head: 7 });
            ctx.text(g, 'DNAT: ' + l.public.ip + ':' + l.public.port + ' → ' + l.private.host + ':' + l.private.port, W / 2, 16, { color: P.teal, align: 'center', font: '700 9.5px ui-monospace, monospace', maxWidth: W - 12 });
          } else if (l.action === 'drop') {
            ctx.arrow(g, netX - netW * 0.52, cy - 8, rtrX + rtrW / 2 + 8, cy - 8, P.red, { width: 2.5, head: 7 });
            g.save(); g.strokeStyle = P.red; g.lineWidth = 3;
            g.beginPath(); g.moveTo(rtrX + rtrW / 2 + 10, cy - 18); g.lineTo(rtrX + rtrW / 2 + 24, cy - 4); g.moveTo(rtrX + rtrW / 2 + 24, cy - 18); g.lineTo(rtrX + rtrW / 2 + 10, cy - 4); g.stroke(); g.restore();
            ctx.text(g, 'DROP: no mapping for port ' + (l.public ? l.public.port : '?') + ' — unsolicited inbound', W / 2, 16, { color: P.red, align: 'center', font: '700 9.5px ui-monospace, monospace', maxWidth: W - 12 });
          }
        } else {
          ctx.text(g, 'Send an outbound packet to create a NAT mapping', W / 2, 16, { color: P.muted, align: 'center', font: '600 9.5px ui-sans-serif, system-ui, sans-serif' });
        }
        ctx.text(g, 'Private hosts share one public IP; the router rewrites addresses and ports and remembers each flow', W / 2, H - 9, { color: P.muted, align: 'center', font: '600 8.5px ui-sans-serif, system-ui, sans-serif', maxWidth: W - 10 });
      }
      function renderNatTable() {
        const host = $('[data-n="natTable"]');
        if (!nat.entries.length) { host.innerHTML = ctx.note('The NAT translation table is empty. Send an outbound packet to create the first mapping.'); return; }
        host.innerHTML = ctx.table(['Private host:port', 'Public IP:port', 'Destination (flow)'], nat.entries.map(e => [
          '<b>' + e.privateHost + ':' + e.privatePort + '</b>',
          e.publicIp + ':' + e.publicPort,
          e.dstIp + ':' + e.dstPort,
        ]));
      }
      function applyNatResult(r, kind, fromUser) {
        const err = $('[data-n="natErr"]');
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'NAT operation failed.'; return false; }
        err.hidden = true;
        nat.last = r; nat.action = kind;
        if (Array.isArray(r.entries)) nat.entries = r.entries;
        const note = $('[data-n="natNote"]');
        const cls = r.action === 'drop' ? ' bad' : (r.action === 'in' ? ' good' : '');
        note.className = 'cn-note' + cls;
        let extra = '';
        if (r.action === 'out') extra = `<div class="cn-chips" style="margin-top:6px"><span class="cn-chip">private ${r.private.host}:${r.private.port}</span><span class="cn-chip warn">public ${r.public.ip}:${r.public.port}</span><span class="cn-chip">→ ${r.dst.ip}:${r.dst.port}</span><span class="cn-chip ${r.created ? 'good' : ''}">${r.created ? 'new mapping created' : 'existing mapping reused'}</span></div>`;
        else if (r.action === 'in') extra = `<div class="cn-chips" style="margin-top:6px"><span class="cn-chip">public ${r.public.ip}:${r.public.port}</span><span class="cn-chip good">forwarded to ${r.private.host}:${r.private.port}</span><span class="cn-chip">from ${r.src.ip}:${r.src.port}</span></div>`;
        else if (r.action === 'drop') extra = `<div class="cn-chips" style="margin-top:6px"><span class="cn-chip bad">public port ${r.public ? r.public.port : '?'}</span><span class="cn-chip bad">no mapping → dropped</span></div>`;
        note.innerHTML = `<b>${r.action === 'out' ? 'Outbound translated' : (r.action === 'in' ? 'Inbound reply translated' : 'Unsolicited packet dropped')}:</b> ${ctx.esc(r.note || '')}${extra}`;
        renderNatTable(); drawNat();
        if (fromUser) {
          if (kind === 'out') nat.seen.out = true;
          else if (kind === 'in' && r.action === 'in') nat.seen.in = true;
          else if (kind === 'drop' && r.action === 'drop') nat.seen.drop = true;
          if (nat.seen.out && nat.seen.in && nat.seen.drop) ctx.complete('network-nat');
        }
        return true;
      }
      function natReset(fromUser) {
        e().cn_nat_reset();
        const r = ctx.out();
        nat.entries = (r && r.entries) || []; nat.last = null; nat.action = 'idle';
        $('[data-n="natErr"]').hidden = true;
        $('[data-n="natNote"]').className = 'cn-note';
        $('[data-n="natNote"]').innerHTML = 'Translation table cleared. Send an outbound packet to start a new flow.';
        if (fromUser) ctx.toast('NAT table reset');
        renderNatTable(); drawNat();
      }
      function natOutbound(hostInt, port, dst) {
        const n = ctx.putText(dst);
        e().cn_nat_out(hostInt, port, n);
        return ctx.out();
      }
      function natInbound(port, src) {
        const n = ctx.putText(src);
        e().cn_nat_in(port, n);
        return ctx.out();
      }
      $('[data-n="natOut"]').addEventListener('click', () => {
        const host = +$('[data-n="natHost"]').value, port = Math.round(+$('[data-n="natPort"]').value), dst = $('[data-n="natDst"]').value.trim();
        const r = natOutbound(host, port, dst);
        if (applyNatResult(r, 'out', true) && r.action === 'out') {
          const ip = $('[data-n="natHost"]').selectedOptions[0].textContent.trim();
          $('[data-n="natInPort"]').value = String(r.public.port);
          ctx.toast(`${ip}:${port} translated to ${r.public.ip}:${r.public.port}`);
        }
      });
      $('[data-n="natOut2"]').addEventListener('click', () => {
        const host = 167772163, port = 50000, dst = $('[data-n="natDst"]').value.trim() || '8.8.8.8:53';
        const r = natOutbound(host, port, dst);
        if (applyNatResult(r, 'out', true) && r.action === 'out') {
          $('[data-n="natInPort"]').value = String(r.public.port);
          ctx.toast(`10.0.0.3:${port} translated to ${r.public.ip}:${r.public.port}`);
        }
      });
      $('[data-n="natIn"]').addEventListener('click', () => {
        const port = Math.round(+$('[data-n="natInPort"]').value), src = $('[data-n="natSrc"]').value.trim() || '8.8.8.8:53';
        applyNatResult(natInbound(port, src), 'in', true);
      });
      $('[data-n="natDrop"]').addEventListener('click', () => {
        const src = $('[data-n="natSrc"]').value.trim() || '8.8.8.8:53';
        applyNatResult(natInbound(40099, src), 'drop', true);
      });
      $('[data-n="natReset"]').addEventListener('click', () => natReset(true));

      ctx.onRedraw(() => { drawRoute(); drawNat(); });

      /* ------------------------------------------------------------ initial */
      runIp(false);
      runSubnet(false);
      runSplit(false);
      bindRouteClicks();
      runRoute(false);
      runLpm(false);
      natReset(false);
    },
  });
})();
