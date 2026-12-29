/* ==========================================================================
   CN Lab — Module 8 (Transport, Application & Security).
   Real Rust/WASM calls: cn_tcp_handshake, cn_tcp_close, cn_tcp_congestion,
   cn_socket_sim, cn_dns_resolve, cn_http.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  CN.register('transport', {
    title: 'Transport, Applications & Security',
    level: 'Advanced',
    summary: 'TCP connections, congestion control, sockets, DNS, HTTP and TLS/HTTPS — the layer where real applications meet the network. Step through handshakes, watch cwnd react to loss, resolve records, parse HTTP and see what an eavesdropper does (and does not) see.',
    tasks: [
      { id: 'transport-tcp', label: 'Step through both the TCP handshake and the TCP teardown to the final event' },
      { id: 'transport-congestion', label: 'Run TCP Reno with a loss and with a timeout, then compare TCP Tahoe' },
      { id: 'transport-sockets', label: 'Run a TCP and a UDP socket simulation and compare their events' },
      { id: 'transport-dns', label: 'Resolve a CNAME chain, an NXDOMAIN name and a NODATA type' },
      { id: 'transport-http', label: 'Send a POST /echo request and hit a 404 Not Found response' },
      { id: 'transport-https', label: 'Send a message over plain HTTP and over HTTPS and compare what the eavesdropper sees' },
      { id: 'transport-quiz', label: 'Pass the Module 8 knowledge check' },
    ],
    quiz: [
      {
        q: 'Why does TCP use a three-way handshake (SYN → SYN-ACK → ACK) instead of sending data immediately?',
        options: [
          'To agree on a single window size that never changes',
          'So both sides exchange initial sequence numbers and confirm each can send and receive; stale duplicate connection requests cannot be mistaken for a new connection',
          'To encrypt the connection before any data flows',
          'To elect which side will act as the router',
        ],
        answer: 1,
        why: 'Each side proposes an initial sequence number (ISN): the client sends SYN with its ISN, the server replies SYN+ACK with its own ISN and acknowledges the client, and the client ACKs the server. Both directions are proven reachable before data flows. TCP options (MSS, window scaling) are also negotiated in the SYN segments, and the ISNs prevent old duplicate segments from being accepted in a new connection.',
      },
      {
        q: 'Which application is the best fit for UDP rather than TCP?',
        options: [
          'Downloading a large software update',
          'A live voice/video call or online game, where a late packet is useless and small occasional loss is acceptable',
          'An online banking transfer',
          'Retrieving a web page that must arrive intact',
        ],
        answer: 1,
        why: 'UDP is connectionless and unreliable: no handshake, no ACKs, no retransmissions, no ordering, and only an 8-byte header. That makes it ideal for real-time traffic (voice, video, games) where retransmitting a late packet would only add delay, and for request/response protocols like DNS that fit in one datagram. Reliability is either unnecessary or added above UDP (QUIC does this for HTTP/3).',
      },
      {
        q: 'A TCP flow starts with cwnd = 1 MSS and ssthresh = 16 MSS. What does TCP Reno do during slow start, congestion avoidance and after a timeout?',
        options: [
          'cwnd doubles every RTT until ssthresh, then grows about 1 MSS per RTT; a timeout sets ssthresh to roughly half the current cwnd and resets cwnd to 1 MSS',
          'cwnd grows by 1 MSS every RTT from the start; a timeout leaves cwnd unchanged',
          'cwnd stays at 1 MSS until an ACK arrives, then jumps straight to 16 MSS',
          'cwnd doubles forever; timeouts only reorder packets',
        ],
        answer: 0,
        why: 'Slow start probes the path: cwnd starts at 1 MSS and doubles each RTT (1 → 2 → 4 → 8 → 16). Once cwnd reaches ssthresh, congestion avoidance switches to additive increase of about 1 MSS per RTT. On a timeout the sender cuts ssthresh to max(floor(cwnd/2), 2), resets cwnd to 1 and restarts slow start. Reno also has fast retransmit/fast recovery for three duplicate ACKs: ssthresh is halved, cwnd jumps to ssthresh + 3, then deflates to ssthresh.',
      },
      {
        q: 'A DNS query for mail.example.com AAAA returns NOERROR with zero answers. How should you interpret this?',
        options: [
          'The name mail.example.com does not exist (NXDOMAIN)',
          'The name exists, but it has no AAAA records — this is NODATA (NOERROR with an empty answer); NXDOMAIN would mean the name itself does not exist',
          'The recursive resolver could not reach a root server',
          'mail.example.com is an alias pointing at another name',
        ],
        answer: 1,
        why: 'NXDOMAIN (RCODE 3) means the queried name does not exist at all. NODATA is different: the name exists (here it has an A record), the query succeeded (RCODE 0), but the zone holds no records of the requested type. A CNAME answer would include the alias target in the answer section, and a server failure would return SERVFAIL (RCODE 2).',
      },
      {
        q: 'A browser requests GET /old, receives 301 with Location: /, then loads / over HTTPS. What do these mean?',
        options: [
          '301 means the resource moved permanently (the browser follows Location), and the HTTPS response is protected by TLS: encrypted, integrity-checked, and the server is authenticated with its certificate',
          '301 means the page is missing; HTTPS only compresses the response',
          '301 means the server crashed; HTTPS hides the server certificate from the browser',
          '301 means try again later; HTTPS encrypts packets but does not authenticate the server',
        ],
        answer: 0,
        why: '3xx codes are redirections: 301 Moved Permanently includes a Location header and clients may cache it. HTTPS is HTTP sent inside a TLS session: TLS 1.3 authenticates the server with an X.509 certificate chained to a trusted CA, negotiates ephemeral session keys, and then encrypts and integrity-protects every message with an AEAD cipher. 404 means unknown path, 405 means the path exists but not for that method, and 5xx means server error.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const e = () => ctx.wasm;
      const short = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-t-s1"><b>1</b> TCP lifecycle</a>
          <a href="#cn-t-s2"><b>2</b> Congestion control</a>
          <a href="#cn-t-s3"><b>3</b> Sockets: TCP vs UDP</a>
          <a href="#cn-t-s4"><b>4</b> DNS</a>
          <a href="#cn-t-s5"><b>5</b> HTTP</a>
          <a href="#cn-t-s6"><b>6</b> HTTPS &amp; TLS</a>
        </div>

        <section class="cn-stage" id="cn-t-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>TCP: connection setup and teardown</h4><small>SYN, SYN-ACK, ACK … and FIN</small></div>
          <p>The <b>transport layer</b> is where programs talk to each other, not just machines to machines. <b>TCP</b> turns an unreliable packet network into a reliable, ordered <b>byte stream</b>: it numbers every byte, acknowledges what arrived, retransmits what did not, and controls how fast it sends. Before any data flows, both sides must establish a connection with the <b>three-way handshake</b>; when they are done, they close it cleanly with a <b>four-way teardown</b>.</p>
          <p>Each side starts by choosing an <b>initial sequence number (ISN)</b>. The client sends <code>SYN</code> with its ISN; the server replies with <code>SYN, ACK</code> carrying its own ISN and acknowledging the client's; the client sends the final <code>ACK</code>. Only then is the connection <b>ESTABLISHED</b>. Closing is symmetric — TCP is full duplex, so each direction is shut down independently by a <code>FIN</code> that the other side acknowledges.</p>
          ${ctx.note('<b>Real-world:</b> Every HTTPS page load, SSH session, email delivery (SMTP) and file transfer runs over TCP. The handshake costs one full round-trip before the first byte of data — one reason TLS 1.3 and QUIC work hard to reduce setup round-trips. Attackers flood servers with half-open SYNs (SYN floods), which is why SYN cookies exist; a middlebox or closed port answers a wayward segment with <code>RST</code> instead of FIN.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Connection lifecycle player <small style="font-weight:500;color:var(--rr-muted)">— cn_tcp_handshake / cn_tcp_close</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-t="tcpPhaseSeg" role="tablist" aria-label="TCP phase">
                <button type="button" class="active" role="tab" aria-selected="true" data-phase="handshake">① Connection setup (3-way handshake)</button>
                <button type="button" role="tab" aria-selected="false" data-phase="teardown">② Connection teardown (4-way close)</button>
              </div>
            </div>
            <div class="cn-note" data-t="tcpPhaseNote" style="margin-top:8px"></div>
            <div class="cn-chips" data-t="tcpStates" style="margin-top:8px"></div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-t="tcpCanvas" aria-label="TCP sequence diagram between client and server lifelines"></canvas></div>
            <div data-t="tcpPlayer" style="margin-top:9px"></div>
            <div class="cn-note" data-t="tcpStepNote" style="margin-top:8px"></div>
            <div style="margin-top:10px" data-t="tcpTable"></div>
            <div class="cn-note" data-t="tcpSummary" style="margin-top:9px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-t-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>TCP congestion control</h4><small>Slow start, AIMD, fast recovery and timeouts</small></div>
          <p>TCP cannot just blast data as fast as it likes — routers in the middle have finite queues, and sending too much too fast causes congestion collapse. The sender therefore keeps a <b>congestion window (cwnd)</b>: at most cwnd segments may be unacknowledged at once. Two classic algorithms show the core ideas:</p>
          ${ctx.table(['Algorithm', 'Start', 'On reaching ssthresh', 'On 3 duplicate ACKs (loss)', 'On timeout'], [
            ['<b>Slow start</b>', 'cwnd = 1 MSS, doubles every RTT (exponential)', 'Switch to congestion avoidance at ssthresh', '—', '—'],
            ['<b>TCP Tahoe</b>', 'Slow start', 'Grow ~1 MSS per RTT (additive increase)', 'ssthresh = cwnd/2, cwnd = 1, slow start again', 'ssthresh = cwnd/2, cwnd = 1, slow start'],
            ['<b>TCP Reno</b>', 'Slow start', 'Grow ~1 MSS per RTT (additive increase)', 'ssthresh = cwnd/2, <b>fast retransmit + fast recovery</b>: cwnd = ssthresh + 3, then deflate to ssthresh on a new ACK', 'ssthresh = cwnd/2, cwnd = 1, slow start'],
          ])}
          <p>The sawtooth you are about to draw is the signature of <b>AIMD</b> — additive increase, multiplicative decrease: probe for bandwidth gently, then back off sharply when loss signals congestion.</p>
          ${ctx.note('<b>Real-world:</b> A single timeout is treated more seriously than three duplicate ACKs because the ACK clock has stopped — the path may be badly overloaded. Modern Linux uses CUBIC (and increasingly BBR) instead of Reno, but the vocabulary of cwnd, ssthresh, slow start and fast recovery is still how congestion control is explained and debugged.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Congestion window simulator <small style="font-weight:500;color:var(--rr-muted)">— from cn_tcp_congestion</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-t="cgAlgoSeg" role="tablist" aria-label="Congestion algorithm">
                <button type="button" class="active" role="tab" aria-selected="true" data-algo="0">TCP Reno</button>
                <button type="button" role="tab" aria-selected="false" data-algo="1">TCP Tahoe</button>
              </div>
            </div>
            <div class="cn-grid3" style="margin-top:9px">
              <label class="cn-field"><span>Rounds <b>RTTs · 1–40</b></span><input type="number" data-t="cgRounds" min="1" max="40" value="16"></label>
              <label class="cn-field"><span>Loss round <b>0 = none · max 32</b></span><input type="number" data-t="cgLoss" min="0" max="32" value="5"></label>
              <label class="cn-field"><span>Timeout round <b>0 = none · max 32</b></span><input type="number" data-t="cgTimeout" min="0" max="32" value="10"></label>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="cgRun">▶ Run simulation</button>
              <button type="button" class="cn-btn cn-sm" data-t="cgPreset" data-algo="0" data-rounds="16" data-loss="5" data-timeout="10">Reno · loss r5 + timeout r10</button>
              <button type="button" class="cn-btn cn-sm" data-t="cgPreset" data-algo="1" data-rounds="16" data-loss="5" data-timeout="10">Tahoe · same events</button>
              <button type="button" class="cn-btn cn-sm" data-t="cgPreset" data-algo="0" data-rounds="12" data-loss="0" data-timeout="0">Reno · clean line</button>
              <button type="button" class="cn-btn cn-sm" data-t="cgPreset" data-algo="0" data-rounds="10" data-loss="0" data-timeout="4">Reno · early timeout</button>
            </div>
            <div class="cn-note" style="margin-top:8px">Set <b>loss round</b> for a triple-duplicate-ACK event (fast retransmit) and <b>timeout round</b> for a retransmission timeout. Use 0 to disable an event; the same round cannot be both. Events are only accepted for rounds 1–32.</div>
            <div class="cn-note bad" data-t="cgErr" style="margin-top:8px" hidden></div>
            <div class="cn-chips" style="margin-top:9px">
              <span class="cn-chip"><span style="width:8px;height:8px;border-radius:50%;background:var(--rr-teal);display:inline-block"></span> slow start</span>
              <span class="cn-chip"><span style="width:8px;height:8px;border-radius:50%;background:var(--rr-sky);display:inline-block"></span> congestion avoidance</span>
              <span class="cn-chip"><span style="width:8px;height:8px;border-radius:50%;background:var(--rr-orange);display:inline-block"></span> fast recovery</span>
              <span class="cn-chip"><span style="width:14px;height:0;border-top:2px dashed var(--rr-violet);display:inline-block"></span> ssthresh</span>
              <span class="cn-chip"><span style="color:var(--rr-red)">◯</span> loss &nbsp; <span style="color:var(--rr-red)">□</span> timeout</span>
            </div>
            <div class="cn-canvas-wrap" style="margin-top:8px"><canvas data-t="cgCanvas" aria-label="Chart of congestion window over rounds with ssthresh and loss markers"></canvas></div>
            <div class="cn-stats" data-t="cgStats" style="margin-top:9px"></div>
            <div class="cn-note" data-t="cgSummary" style="margin-top:8px"></div>
            <div style="margin-top:10px" data-t="cgTable"></div>
            <div class="cn-note" data-t="cgNotes" style="margin-top:9px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-t-s3">
          <div class="cn-stage-head"><span class="cn-stage-n">3</span><h4>Sockets: TCP vs UDP end to end</h4><small>What actually goes on the wire</small></div>
          <p>An application reaches the transport layer through a <b>socket</b>: an IP address, a port number and a protocol. <b>TCP sockets</b> are connection-oriented and reliable; <b>UDP sockets</b> are connectionless datagram endpoints. Send the same messages both ways and compare the events: TCP pays a 3-way handshake up front, 20 bytes of header per segment, explicit acknowledgements and a 4-way teardown. UDP pays an 8-byte header per datagram, no handshake, no ACKs, no teardown.</p>
          ${ctx.table(['Property', 'TCP', 'UDP'], [
            ['Connection', 'Connection-oriented (handshake)', 'Connectionless — each datagram is independent'],
            ['Reliability', 'ACKs + retransmission + checksum', 'Checksum only; lost datagrams are simply lost'],
            ['Ordering', 'Ordered byte stream', 'No ordering guarantee'],
            ['Flow / congestion control', 'Yes — window + cwnd', 'None (the application must pace itself)'],
            ['Header size', '20 bytes minimum', '8 bytes fixed'],
            ['Typical uses', 'HTTP(S)/1.1–2, SSH, SMTP, IMAP, FTP, database drivers', 'DNS, DHCP, VoIP/RTP, online games, QUIC (HTTP/3), SNMP, NTP'],
          ])}
          ${ctx.note('<b>Real-world:</b> Your browser opening this page uses TCP (and TLS); a DNS lookup for a new domain is normally one UDP request and one UDP reply; a video call sends RTP over UDP because a packet that arrives 300 ms late is worse than one that never arrives. HTTP/3 moves HTTP onto QUIC — a reliable, congestion-controlled protocol built on top of UDP.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Socket traffic simulator <small style="font-weight:500;color:var(--rr-muted)">— from cn_socket_sim</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-t="sockProtoSeg" role="tablist" aria-label="Transport protocol">
                <button type="button" class="active" role="tab" aria-selected="true" data-proto="1">TCP socket</button>
                <button type="button" role="tab" aria-selected="false" data-proto="0">UDP socket</button>
              </div>
              <label class="cn-field" style="flex:0 1 130px"><span>Messages <b>1–8</b></span><input type="number" data-t="sockN" min="1" max="8" value="2"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="sockRun" style="min-height:42px">▶ Run simulation</button>
            </div>
            <div class="cn-note" style="margin-top:8px">Each message carries 10 payload bytes. Watch the TCP lane include handshake and teardown events (violet) and an ACK from the server for every data segment (sky), while UDP has only a datagram each way plus delivery up to the application.</div>
            <div class="cn-note bad" data-t="sockErr" style="margin-top:8px" hidden></div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-t="sockCanvas" aria-label="Message sequence diagram between client, server and application"></canvas></div>
            <div data-t="sockPlayer" style="margin-top:9px"></div>
            <div class="cn-note" data-t="sockEvent" style="margin-top:8px"></div>
            <div class="cn-trace" data-t="sockTrace" style="margin-top:8px"></div>
            <div class="cn-stats" data-t="sockStats" style="margin-top:10px"></div>
            <div class="cn-note" data-t="sockSummary" style="margin-top:8px"></div>
            <div style="margin-top:10px" data-t="sockProps"></div>
            <div class="cn-note" data-t="sockNotes" style="margin-top:9px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-t-s4">
          <div class="cn-stage-head"><span class="cn-stage-n">4</span><h4>DNS: names to addresses</h4><small>A distributed, hierarchical database</small></div>
          <p>People remember names like <code>www.example.com</code>; routers need IP addresses. <b>DNS</b> is the Internet's distributed naming system. A stub resolver on your device asks a <b>recursive resolver</b> (often your ISP's or a public resolver such as 1.1.1.1 / 8.8.8.8). If the answer is not cached, the resolver walks the hierarchy: <b>root</b> servers → <b>TLD</b> servers (for <code>.com</code>) → the <b>authoritative</b> name servers for <code>example.com</code>. Each zone stores <b>resource records</b>:</p>
          ${ctx.table(['Record', 'Meaning', 'Example'], [
            ['<b>A</b>', 'IPv4 address for the name', '<code>example.com → 192.0.2.10</code>'],
            ['<b>AAAA</b>', 'IPv6 address for the name', '<code>example.com → 2001:db8::10</code>'],
            ['<b>CNAME</b>', 'Alias pointing at another name (resolvers follow it)', '<code>www.example.com → example.com</code>'],
            ['<b>MX</b>', 'Mail exchanger with a priority (lower = preferred)', '<code>10 mail.example.com</code>'],
            ['<b>NS</b>', 'Authoritative name server for the zone', '<code>ns1.example.com</code>'],
            ['<b>TXT</b>', 'Free-form text (SPF, DKIM, site verification)', '<code>v=spf1 -all</code>'],
          ])}
          <p>Two failure-like results are often confused. <b>NXDOMAIN</b> (RCODE 3) means the queried <i>name</i> does not exist anywhere in the zone. <b>NODATA</b> means the name <i>does</i> exist, the server answered NOERROR (RCODE 0), but it has no records of the requested <i>type</i>.</p>
          ${ctx.note('<b>Real-world:</b> This lab resolver runs entirely offline against built-in zones. A real resolver also caches every RRset for its TTL, which is why DNS records carry TTLs and why changes take time to propagate. DNS normally uses UDP port 53 for small queries, falling back to TCP for large replies or zone transfers; encrypted variants (DoT on 853, DoH on 443) protect queries in transit.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>DNS resolver <small style="font-weight:500;color:var(--rr-muted)">— from cn_dns_resolve</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 170px"><span>Domain name</span><input type="text" data-t="dnsName" value="www.example.com" maxlength="80" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="flex:0 1 110px"><span>Record type</span>
                <select data-t="dnsType">
                  <option value="A">A</option><option value="AAAA">AAAA</option><option value="CNAME">CNAME</option>
                  <option value="MX">MX</option><option value="NS">NS</option><option value="TXT">TXT</option>
                </select>
              </label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="dnsGo" style="min-height:42px">Resolve →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="www.example.com" data-type="A">CNAME chain · www.example.com A</button>
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="nope.example.com" data-type="A">NXDOMAIN · nope.example.com A</button>
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="mail.example.com" data-type="AAAA">NODATA · mail.example.com AAAA</button>
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="example.com" data-type="AAAA">AAAA · example.com</button>
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="ace.edu" data-type="MX">MX · ace.edu</button>
              <button type="button" class="cn-btn cn-sm" data-t="dnsPreset" data-name="www.ace.edu" data-type="A">CNAME · www.ace.edu A</button>
            </div>
            <div class="cn-note bad" data-t="dnsErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-t="dnsStats" style="margin-top:10px"></div>
            <div class="cn-chips" data-t="dnsFlags" style="margin-top:8px"></div>
            <div data-t="dnsChain" style="margin-top:8px"></div>
            <div data-t="dnsAnswers" style="margin-top:10px"></div>
            <div data-t="dnsSteps" style="margin-top:10px"></div>
            <div class="cn-note" data-t="dnsExplain" style="margin-top:9px"></div>
            <div class="cn-note" data-t="dnsNotes" style="margin-top:9px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-t-s5">
          <div class="cn-stage-head"><span class="cn-stage-n">5</span><h4>HTTP: request and response</h4><small>A text protocol you can read</small></div>
          <p><b>HTTP</b> is a request/response application protocol carried over TCP. A request is a text message: a <b>request line</b> (<code>METHOD SP target SP HTTP/1.1</code>), a set of <b>headers</b> (<code>Name: value</code>), a blank line, and an optional <b>body</b>. A response has a <b>status line</b> with a three-digit code, headers and a body. Status codes are grouped by their first digit:</p>
          ${ctx.table(['Class', 'Meaning', 'Examples you can trigger here'], [
            ['<b>2xx</b>', 'Success', '<code>200 OK</code> — GET /api/status, POST /echo, GET /echo?name=srikar'],
            ['<b>3xx</b>', 'Redirection', '<code>301 Moved Permanently</code> — GET /old with <code>Location: /</code>'],
            ['<b>4xx</b>', 'Client error', '<code>400 Bad Request</code> malformed request · <code>404 Not Found</code> unknown path · <code>405 Method Not Allowed</code> known path, wrong method'],
            ['<b>5xx</b>', 'Server error', 'Server-side failure (not produced by this teaching server)'],
          ])}
          <p>Try the presets, then edit the request: change the method, add a header, or change the body of a POST. Notice that <code>Content-Length</code> must match the body — if it asks for more bytes than were sent, the server rejects the request with 400.</p>
          ${ctx.note('<b>Real-world:</b> Every web page, REST API, mobile app sync and most command-line tools speak HTTP. Header names are case-insensitive; <code>GET</code> should be safe and idempotent, <code>POST</code> submits data, <code>PUT</code>/<code>PATCH</code> update, <code>DELETE</code> removes. This lab server handles one request per connection (<code>Connection: close</code>) and speaks plain HTTP/1.1 — no TLS; flip to Module 8 Stage 6 to see what changes with HTTPS.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>HTTP request editor <small style="font-weight:500;color:var(--rr-muted)">— from cn_http</small></h4>
            <label class="cn-field"><span>Raw request <b>request line · headers · blank line · optional body</b></span>
              <textarea data-t="httpReq" rows="8" spellcheck="false" autocomplete="off" style="font-family:var(--rr-font-mono);font-size:12px">GET /api/status HTTP/1.1
Host: lab.test

</textarea>
            </label>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="httpGo">▶ Send request</button>
              <button type="button" class="cn-btn cn-sm" data-http="home">GET /</button>
              <button type="button" class="cn-btn cn-sm" data-http="api">GET /api/status</button>
              <button type="button" class="cn-btn cn-sm" data-http="echoGet">GET /echo?name=srikar</button>
              <button type="button" class="cn-btn cn-sm" data-http="echoPost">POST /echo “hello”</button>
              <button type="button" class="cn-btn cn-sm" data-http="old">GET /old (301)</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-http="missing">GET /missing (404)</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-http="wrongMethod">DELETE /api/status (405)</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-http="badBody">POST with wrong Content-Length (400)</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-http="malformed">Malformed request line (400)</button>
            </div>
            <div class="cn-note bad" data-t="httpErr" style="margin-top:8px" hidden></div>
            <div data-t="httpOut" style="margin-top:10px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-t-s6">
          <div class="cn-stage-head"><span class="cn-stage-n">6</span><h4>HTTPS: what TLS adds to HTTP</h4><small>Confidentiality, integrity, authentication</small></div>
          <p>Plain HTTP is sent in the clear: anyone on the path — a Wi-Fi operator, an ISP, a compromised router — can read and even modify the bytes. <b>HTTPS</b> is simply HTTP carried inside a <b>TLS</b> session (normally on TCP port 443). The HTTP messages themselves do not change; they are encrypted, integrity-protected and sent to an authenticated server. TLS provides three guarantees:</p>
          ${ctx.explain([
            ['Confidentiality', 'Only the two endpoints can read the data. TLS 1.3 uses ephemeral (EC)DHE key exchange so that even the server\'s long-term private key cannot decrypt a recorded session later (forward secrecy).'],
            ['Integrity', 'Each record is protected with an AEAD cipher (AES-GCM or ChaCha20-Poly1305) plus sequence numbers, so any modified, reordered or replayed record is rejected.'],
            ['Authentication', 'The server proves its identity with an X.509 certificate signed by a certificate authority the browser trusts, binding the domain name (SAN) to a public key. Without this, encryption alone would not stop a man-in-the-middle.'],
          ])}
          ${ctx.note('<b>Real-world:</b> Every modern browser marks plain HTTP as “Not secure” and expects HTTPS. Let\'s Encrypt made certificates free and automated, so the vast majority of web traffic is now encrypted. TLS 1.3 cut the handshake to one round-trip (and 0-RTT resumption), and HTTP/3 runs over QUIC, which builds TLS 1.3 directly into its own UDP-based transport.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Eavesdropper lab <small style="font-weight:500;color:var(--rr-muted)">— illustrative only, not real cryptography</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-t="secModeSeg" role="tablist" aria-label="Protocol mode">
                <button type="button" class="active" role="tab" aria-selected="true" data-mode="plain">Plain HTTP</button>
                <button type="button" role="tab" aria-selected="false" data-mode="https">HTTPS (TLS)</button>
              </div>
              <label class="cn-field" style="flex:1 1 160px"><span>Message you send</span><input type="text" data-t="secMsg" value="password=hunter2" maxlength="80" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-t="secRun" style="min-height:42px">▶ Send</button>
            </div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-t="secCanvas" aria-label="Diagram comparing what an eavesdropper sees for plain HTTP and HTTPS"></canvas></div>
            <div class="cn-grid2" style="margin-top:9px;align-items:start">
              <div class="cn-card cn-flat" data-t="secPeek"></div>
              <div class="cn-card cn-flat" data-t="secServer"></div>
            </div>
            <div class="cn-note warn" style="margin-top:9px"><b>Important simplification:</b> the “encryption” drawn above uses a toy XOR stream cipher seeded deterministically so it runs offline in one file. It is <b>not</b> secure and shows only the idea that ciphertext looks meaningless to an eavesdropper. Real TLS uses authenticated key exchange (e.g. X25519), AEAD ciphers, MACs and certificates as described below.</div>
            <div style="margin-top:10px">${ctx.explain([
              ['① ClientHello', 'The browser sends its supported TLS version, cipher suites, a random nonce and a key share (e.g. an X25519 public key).'],
              ['② ServerHello + Certificate + Finished', 'The server selects the cipher suite, returns its key share, sends its certificate chain and a MAC over the handshake transcript.'],
              ['③ Both derive session keys', 'Each side computes the same shared secret from its own private key and the peer\'s public key, then derives symmetric traffic keys. The certificate (checked against trusted CAs and the domain name) proves who the server is.'],
              ['④ Encrypted application data', 'HTTP requests and responses travel inside AEAD-protected TLS records. An eavesdropper only sees record headers, sizes and timing — not the URL, headers, cookies or body.'],
            ])}</div>
          </div>
        </section>`;

      /* ================================================================ helpers */
      function listNotes(notes, title) {
        if (!Array.isArray(notes) || !notes.length) return '';
        return `<b>${title || 'Model notes:'}</b><ul class="cn-explain" style="margin-top:6px">${notes.map(n => '<li>' + ctx.esc(n) + '</li>').join('')}</ul>`;
      }
      function statusCls(code) { return code >= 200 && code < 300 ? 'good' : (code >= 300 && code < 400 ? 'warn' : 'bad'); }
      function preBlock(text, maxH) {
        return `<pre style="margin:8px 0 0;padding:10px;border-radius:10px;background:var(--rr-panel-2);border:1px solid var(--rr-line);font:600 11.5px/1.55 var(--rr-font-mono);color:var(--rr-ink);overflow-x:auto;overflow-y:auto;white-space:pre-wrap;overflow-wrap:anywhere;max-height:${maxH || 240}px">${ctx.esc(text == null ? '' : String(text))}</pre>`;
      }

      /* ================================================================== S1 TCP */
      const tcpCache = { hs: null, cl: null };
      e().cn_tcp_handshake(); tcpCache.hs = ctx.out();
      e().cn_tcp_close(); tcpCache.cl = ctx.out();

      const tcpCanvas = $('[data-t="tcpCanvas"]');
      const tcpPhaseSeg = $('[data-t="tcpPhaseSeg"]');
      const tcpStates = $('[data-t="tcpStates"]');
      const tcpStepNote = $('[data-t="tcpStepNote"]');
      const tcpTable = $('[data-t="tcpTable"]');
      const tcpPhaseNote = $('[data-t="tcpPhaseNote"]');
      const tcpSummary = $('[data-t="tcpSummary"]');
      let tcpPhase = 'handshake', tcpIdx = 0;
      const tcpTouched = { handshake: false, teardown: false };
      const tcpDone = { handshake: false, teardown: false };

      const tcpPlayerRoot = document.createElement('div');
      tcpPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-t="tcpPlayer"]').appendChild(tcpPlayerRoot);
      tcpPlayerRoot.addEventListener('click', ev => {
        const b = ev.target.closest('[data-pact]');
        if (b) tcpTouched[tcpPhase] = true;
      }, true);

      function tcpData() { return tcpPhase === 'handshake' ? tcpCache.hs : tcpCache.cl; }
      function tcpEvents() { const d = tcpData(); return (d && d.ok && d.events) ? d.events : []; }
      function tcpFlagColor(flags, P) {
        const f = String(flags || '');
        if (f.indexOf('RST') >= 0) return P.red;
        if (f.indexOf('FIN') >= 0) return P.orange;
        if (f.indexOf('SYN') >= 0) return P.violet;
        if (f.indexOf('PSH') >= 0) return P.teal;
        if (f.indexOf('ACK') >= 0) return P.sky;
        return P.teal;
      }
      function drawTcp() {
        const fit = ctx.fitCanvas(tcpCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const evs = tcpEvents();
        const s = W < 440 ? 0.82 : 1;
        const boxH = Math.max(20, Math.min(30, H * 0.105));
        const top = boxH + Math.round(H * 0.075), bottom = H - Math.max(8, H * 0.045);
        const cxL = W * 0.27, cxR = W * 0.73;
        const boxW = Math.min(96, W * 0.25);
        [['Client', cxL, P.teal], ['Server', cxR, P.sky]].forEach(([lab, x, col]) => {
          g.save(); g.fillStyle = ctx.rgba(col, 0.13); g.strokeStyle = col; g.lineWidth = 1.6;
          ctx.roundRect(g, x - boxW / 2, 6, boxW, boxH, 7); g.fill(); g.stroke(); g.restore();
          ctx.text(g, lab, x, 6 + boxH / 2, { color: P.ink, align: 'center', font: `700 ${10.5 * s}px ui-sans-serif, system-ui, sans-serif` });
          g.save(); g.strokeStyle = ctx.rgba(P.line2, 0.85); g.lineWidth = 1.4; g.setLineDash([4, 4]);
          g.beginPath(); g.moveTo(x, 6 + boxH + 3); g.lineTo(x, bottom + 3); g.stroke(); g.restore();
        });
        if (!evs.length) return;
        const n = evs.length;
        const slot = (bottom - top) / n;
        const yFor = i => top + (i + 0.5) * slot;
        const cur = Math.min(tcpIdx, n - 1);
        const bandH = Math.max(24, Math.min(34, slot * 0.86));
        g.save(); g.fillStyle = ctx.rgba(P.orange, 0.08);
        ctx.roundRect(g, 5, yFor(cur) - bandH / 2, W - 10, bandH, 8); g.fill(); g.restore();
        evs.forEach((ev, i) => {
          const y = yFor(i);
          const fromClient = ev.from === 'client';
          const x1 = fromClient ? cxL + 4 : cxR - 4;
          const x2 = fromClient ? cxR - 4 : cxL + 4;
          const col = tcpFlagColor(ev.flags, P);
          const isCur = i === cur, past = i < cur;
          ctx.arrow(g, x1, y, x2, y, col, { width: isCur ? 3.4 : (past ? 2.5 : 1.7), head: isCur ? 9 : 7, dash: (!isCur && !past) ? [4, 4] : null });
          g.save(); g.fillStyle = isCur ? col : P.panel; g.strokeStyle = col; g.lineWidth = 1.2;
          g.beginPath(); g.arc(x1, y, 7.5, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
          ctx.text(g, String(i + 1), x1, y + 0.5, { color: isCur ? P.panel : col, align: 'center', font: '700 8px ui-monospace, monospace' });
          const label = `${ev.flags || 'TCP'} · seq=${ev.seq}${ev.ack != null && ev.ack > 0 ? ' ack=' + ev.ack : ''}${ev.seqLen ? ' len=' + ev.seqLen : ''}`;
          ctx.text(g, label, (cxL + cxR) / 2, y - Math.min(11, slot * 0.32), { color: isCur ? P.ink : (past ? P.ink : P.muted), align: 'center', font: `${isCur ? 700 : 600} ${9.5 * s}px ui-monospace, monospace`, maxWidth: cxR - cxL - 24 });
        });
      }
      function renderTcp() {
        const d = tcpData();
        const evs = tcpEvents();
        tcpIdx = ctx.clamp(tcpIdx, 0, Math.max(0, evs.length - 1));
        const hs = tcpPhase === 'handshake';
        tcpPhaseNote.innerHTML = hs
          ? '<b>Three-way handshake:</b> the client opens with <code>SYN</code> and its initial sequence number; the server answers <code>SYN, ACK</code> with its own sequence number and an acknowledgement of the client\'s; the client completes the handshake with <code>ACK</code>. Both sides are now <b>ESTABLISHED</b>.'
          : '<b>Four-way teardown:</b> the active closer sends <code>FIN</code> to say “I have no more data to send”; the peer <code>ACK</code>s it, then sends its own <code>FIN</code> when it is finished too; the final <code>ACK</code> completes the close. Each direction shuts down independently because TCP is full duplex.';
        const ev = evs[tcpIdx] || {};
        const last = evs.length > 0 && tcpIdx === evs.length - 1;
        tcpStates.innerHTML = evs.length ? `
          <span class="cn-chip ${hs ? 'good' : 'warn'}">${hs ? 'connection setup' : 'connection teardown'} · event ${tcpIdx + 1}/${evs.length}</span>
          <span class="cn-chip">Client: <b>${ctx.esc(ev.clientState || '—')}</b></span>
          <span class="cn-chip">Server: <b>${ctx.esc(ev.serverState || '—')}</b></span>
          <span class="cn-chip">flags <b>${ctx.esc(ev.flags || '—')}</b></span>
          <span class="cn-chip">seq ${ev.seq}${ev.ack != null ? ' · ack ' + ev.ack : ''}${ev.seqLen ? ' · len ' + ev.seqLen : ''}</span>` : '';
        tcpStepNote.innerHTML = evs.length
          ? `<b>Event ${tcpIdx + 1} / ${evs.length} · t = ${ev.t} · ${ctx.esc(ev.from)} → ${ctx.esc(ev.to)} · ${ctx.esc(ev.flags || '')}</b><br>${ctx.esc(ev.detail || '')}`
            + (last ? (hs ? ' <b style="color:var(--rr-green)">✓ Connection established — data can now flow.</b>' : ' <b style="color:var(--rr-green)">✓ Connection closed cleanly.</b>') : '')
          : '';
        tcpTable.innerHTML = evs.length ? ctx.table(
          ['#', 't', 'From → To', 'Flags', 'Seq', 'Ack', 'Len', 'Client state', 'Server state', 'What happens'],
          evs.map((x, i) => [
            '<b>' + (i + 1) + '</b>', String(x.t), ctx.esc(x.from + ' → ' + x.to),
            '<span class="cn-tag step">' + ctx.esc(x.flags || '') + '</span>', String(x.seq),
            x.ack == null ? '—' : String(x.ack), x.seqLen == null ? '—' : String(x.seqLen),
            '<code style="font-size:10.5px">' + ctx.esc(x.clientState || '') + '</code>',
            '<code style="font-size:10.5px">' + ctx.esc(x.serverState || '') + '</code>',
            ctx.esc(x.detail || ''),
          ]),
          evs.map((_, i) => i === tcpIdx ? 'best' : '')
        ) : '';
        let sum = '';
        if (d && d.ok) {
          if (hs) {
            const so = d.sockets || {};
            sum = `<b>Result:</b> ${ctx.esc(d.summary || '')}` + `<div class="cn-chips" style="margin-top:6px">`
              + `<span class="cn-chip">client ${ctx.esc((so.client && so.client.ip) || '')}:${so.client ? so.client.port : ''} · ${ctx.esc((so.client && so.client.state) || '')}</span>`
              + `<span class="cn-chip">server ${ctx.esc((so.server && so.server.ip) || '')}:${so.server ? so.server.port : ''} · ${ctx.esc((so.server && so.server.state) || '')}</span>`
              + `<span class="cn-chip">next client seq ${d.nextSeq} · next expected ack ${d.nextAck}</span></div>`
              + listNotes(d.notes, 'Notes:');
          } else {
            const fs = d.finalStates || {};
            sum = `<b>Result:</b> ${ctx.esc(d.summary || '')}` + `<div class="cn-chips" style="margin-top:6px">`
              + `<span class="cn-chip">active closer: ${ctx.esc(d.activeCloser || '—')}</span>`
              + `<span class="cn-chip">client: ${ctx.esc(fs.client || '—')}</span>`
              + `<span class="cn-chip">server: ${ctx.esc(fs.server || '—')}</span>`
              + `<span class="cn-chip">start seq ${d.startSeq} · final next seq ${d.nextSeq}</span></div>`
              + listNotes(d.notes, 'Notes:');
          }
        }
        tcpSummary.innerHTML = sum;
        drawTcp();
        if (last && tcpTouched[tcpPhase]) {
          tcpDone[tcpPhase] = true;
          if (tcpDone.handshake && tcpDone.teardown) ctx.complete('transport-tcp');
        }
      }
      const tcpPlayer = ctx.player(tcpPlayerRoot, {
        count: () => Math.max(1, tcpEvents().length),
        interval: 900,
        render(k) { tcpIdx = k; renderTcp(); },
      });
      tcpPhaseSeg.addEventListener('click', ev => {
        const b = ev.target.closest('[data-phase]'); if (!b) return;
        if (b.dataset.phase === tcpPhase) return;
        tcpPhase = b.dataset.phase;
        $$('[data-t="tcpPhaseSeg"] [data-phase]').forEach(x => {
          const on = x.dataset.phase === tcpPhase;
          x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        tcpPlayer.setIndex(0, true);
        renderTcp();
      });

      /* ======================================================== S2 Congestion */
      let cgAlgo = 0, cgResult = null;
      const cgSeen = { renoLoss: false, renoTimeout: false, tahoe: false };
      const cgCanvas = $('[data-t="cgCanvas"]');
      const cgAlgoSeg = $('[data-t="cgAlgoSeg"]');
      function drawCongestion() {
        const fit = ctx.fitCanvas(cgCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const r = cgResult;
        if (!r || !r.ok) {
          ctx.text(g, 'Run a simulation to plot cwnd over rounds', W / 2, H / 2, { color: P.muted, align: 'center', font: '600 12px ui-sans-serif, system-ui, sans-serif' });
          return;
        }
        const s = W < 440 ? 0.82 : 1;
        const left = Math.max(34, W * 0.065), right = W - 12;
        const top = Math.max(22, H * 0.10), bottom = H - Math.max(24, H * 0.115);
        const rounds = r.rounds;
        const slotW = (right - left) / rounds;
        const xFor = k => left + ((k - 0.5) / rounds) * (right - left);
        const yMax = Math.max(r.peakCwnd, r.initial.ssthresh, 2) + 2;
        const yC = v => bottom - (v / yMax) * (bottom - top);
        // phase bands
        (r.trace || []).forEach(t => {
          const ph = t.phaseEnd || t.phaseStart;
          const col = ph === 'slow-start' ? P.teal : (ph === 'fast-recovery' ? P.orange : P.sky);
          g.save(); g.fillStyle = ctx.rgba(col, 0.055);
          g.fillRect(left + (t.round - 1) * slotW, top, slotW, bottom - top); g.restore();
        });
        // y grid
        const yStep = Math.max(1, Math.ceil(yMax / 5));
        for (let v = 0; v <= yMax; v += yStep) {
          const y = yC(v);
          g.save(); g.strokeStyle = ctx.rgba(P.line, 0.65); g.lineWidth = 1;
          g.beginPath(); g.moveTo(left, y); g.lineTo(right, y); g.stroke(); g.restore();
          ctx.text(g, String(v), left - 6, y, { color: P.muted, align: 'right', font: `600 ${8.5 * s}px ui-monospace, monospace` });
        }
        // x labels
        const labStep = Math.max(1, Math.ceil(rounds / 12));
        for (let k = 1; k <= rounds; k += labStep) {
          const x = xFor(k);
          g.save(); g.strokeStyle = ctx.rgba(P.line, 0.45); g.lineWidth = 1; g.setLineDash([2, 4]);
          g.beginPath(); g.moveTo(x, top); g.lineTo(x, bottom); g.stroke(); g.restore();
          ctx.text(g, String(k), x, bottom + 10, { color: P.muted, align: 'center', font: `600 ${8.5 * s}px ui-monospace, monospace` });
        }
        ctx.text(g, 'round (RTT)', right, bottom + 21, { color: P.muted, align: 'right', font: `600 ${8.5 * s}px ui-sans-serif, system-ui, sans-serif` });
        ctx.text(g, 'cwnd (MSS)', left - 30, top - 10, { color: P.muted, align: 'left', font: `600 ${8.5 * s}px ui-sans-serif, system-ui, sans-serif` });
        // ssthresh step line
        g.save(); g.strokeStyle = P.violet; g.lineWidth = 1.8; g.setLineDash([5, 4]);
        g.beginPath(); g.moveTo(left, yC(r.initial.ssthresh));
        let prevS = r.initial.ssthresh;
        (r.trace || []).forEach(t => {
          const x = xFor(t.round);
          g.lineTo(x, yC(t.ssthreshStart));
          g.lineTo(x, yC(t.ssthreshEnd));
          prevS = t.ssthreshEnd;
        });
        g.lineTo(right, yC(prevS)); g.stroke(); g.restore();
        // cwnd line
        g.save(); g.strokeStyle = P.teal; g.lineWidth = 2.2; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(left, yC(r.initial.cwnd));
        (r.trace || []).forEach(t => g.lineTo(xFor(t.round), yC(t.cwndEnd)));
        g.stroke(); g.restore();
        // points
        const colFor = ph => ph === 'slow-start' ? P.teal : (ph === 'fast-recovery' ? P.orange : P.sky);
        (r.trace || []).forEach(t => {
          const x = xFor(t.round), y = yC(t.cwndEnd);
          g.save(); g.fillStyle = colFor(t.phaseEnd || t.phaseStart); g.strokeStyle = P.panel; g.lineWidth = 1.5;
          g.beginPath(); g.arc(x, y, Math.max(3, 3.4 * s), 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
        });
        // loss / timeout markers
        (r.lossRounds || []).forEach(rd => {
          const t = r.trace[rd - 1]; if (!t) return;
          const x = xFor(rd), y = yC(t.cwndEnd);
          g.save(); g.strokeStyle = P.red; g.lineWidth = 1.8;
          g.beginPath(); g.arc(x, y, Math.max(6, 7.5 * s), 0, Math.PI * 2); g.stroke(); g.restore();
          ctx.text(g, 'loss', x, Math.max(top + 7, y - Math.max(12, 14 * s)), { color: P.red, align: 'center', font: `700 ${8.2 * s}px ui-monospace, monospace` });
        });
        (r.timeoutRounds || []).forEach(rd => {
          const t = r.trace[rd - 1]; if (!t) return;
          const x = xFor(rd), y = yC(t.cwndEnd);
          const h = Math.max(4, 4.6 * s);
          g.save(); g.strokeStyle = P.red; g.lineWidth = 1.8;
          g.strokeRect(x - h, y - h, h * 2, h * 2); g.restore();
          ctx.text(g, 'timeout', x, Math.max(top + 7, y - Math.max(12, 14 * s)), { color: P.red, align: 'center', font: `700 ${8.2 * s}px ui-monospace, monospace` });
        });
      }
      function renderCongestion() {
        const r = cgResult;
        const err = $('[data-t="cgErr"]');
        const stats = $('[data-t="cgStats"]'), summary = $('[data-t="cgSummary"]'), table = $('[data-t="cgTable"]'), notes = $('[data-t="cgNotes"]');
        if (!r || !r.ok) {
          stats.innerHTML = ''; summary.textContent = ''; table.innerHTML = ''; notes.innerHTML = ''; drawCongestion(); return;
        }
        const listOr = arr => (arr && arr.length) ? arr.map(x => 'r' + x).join(', ') : 'none';
        stats.innerHTML = [
          ctx.stat('Algorithm', ctx.esc(r.algoName)),
          ctx.stat('Rounds', r.rounds),
          ctx.stat('Peak cwnd', r.peakCwnd + ' MSS', 'warn'),
          ctx.stat('Final cwnd', r.final.cwnd + ' MSS', 'good'),
          ctx.stat('Final ssthresh', r.final.ssthresh + ' MSS'),
          ctx.stat('Final phase', ctx.esc(r.final.phase)),
          ctx.stat('Loss rounds', listOr(r.lossRounds), r.lossRounds.length ? 'bad' : ''),
          ctx.stat('Timeout rounds', listOr(r.timeoutRounds), r.timeoutRounds.length ? 'bad' : ''),
        ].join('');
        summary.innerHTML = `<b>${ctx.esc(r.algoName)}:</b> ${ctx.esc(r.summary || '')}`;
        table.innerHTML = ctx.table(
          ['Round', 'Phase start → end', 'cwnd start → end', 'ssthresh start → end', 'Event', 'What happened'],
          (r.trace || []).map(t => {
            const evTag = t.event === 'loss' ? '<span class="cn-tag dbg">loss</span>' : (t.event === 'timeout' ? '<span class="cn-tag dbg">timeout</span>' : '<span class="cn-tag">—</span>');
            return [
              '<b>' + t.round + '</b>',
              ctx.esc(t.phaseStart + ' → ' + t.phaseEnd),
              t.cwndStart + ' → <b>' + t.cwndEnd + '</b>',
              t.ssthreshStart + ' → ' + t.ssthreshEnd,
              evTag,
              ctx.esc(t.note || ''),
            ];
          }),
          (r.trace || []).map(t => t.event === 'loss' ? 'warn' : (t.event === 'timeout' ? 'bad' : ''))
        );
        notes.innerHTML = listNotes(r.notes, 'Model notes:');
        drawCongestion();
      }
      function runCongestion(fromUser, force) {
        const o = force || {};
        const err = $('[data-t="cgErr"]');
        let rounds = Math.round(+$('[data-t="cgRounds"]').value);
        if (!isFinite(rounds)) rounds = 16; rounds = ctx.clamp(rounds, 1, 40);
        $('[data-t="cgRounds"]').value = rounds;
        const maxEv = Math.min(rounds, 32);
        const readEv = (sel, v) => {
          let x = v != null ? v : Math.round(+$(sel).value || 0);
          if (!isFinite(x) || x < 0) x = 0; x = Math.min(x, maxEv);
          $(sel).value = x; return x;
        };
        const loss = readEv('[data-t="cgLoss"]', o.loss);
        const timeout = readEv('[data-t="cgTimeout"]', o.timeout);
        const mask = rd => rd > 0 ? ((1 << (rd - 1)) >>> 0) : 0;
        e().cn_tcp_congestion(cgAlgo, rounds, mask(loss), mask(timeout));
        const r = ctx.out();
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Invalid congestion-control parameters.';
          cgResult = null; renderCongestion(); return;
        }
        err.hidden = true; cgResult = r; renderCongestion();
        if (fromUser) {
          if (cgAlgo === 0 && r.lossRounds.length) cgSeen.renoLoss = true;
          if (cgAlgo === 0 && r.timeoutRounds.length) cgSeen.renoTimeout = true;
          if (cgAlgo === 1 && (r.lossRounds.length || r.timeoutRounds.length)) cgSeen.tahoe = true;
          if (cgSeen.renoLoss && cgSeen.renoTimeout && cgSeen.tahoe) ctx.complete('transport-congestion');
        }
      }
      cgAlgoSeg.addEventListener('click', ev => {
        const b = ev.target.closest('[data-algo]'); if (!b) return;
        cgAlgo = +b.dataset.algo;
        $$('[data-t="cgAlgoSeg"] [data-algo]').forEach(x => {
          const on = +x.dataset.algo === cgAlgo;
          x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        runCongestion(true);
      });
      $('[data-t="cgRun"]').addEventListener('click', () => runCongestion(true));
      $$('[data-t="cgPreset"]').forEach(b => b.addEventListener('click', () => {
        cgAlgo = +b.dataset.algo;
        $$('[data-t="cgAlgoSeg"] [data-algo]').forEach(x => {
          const on = +x.dataset.algo === cgAlgo;
          x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        $('[data-t="cgRounds"]').value = b.dataset.rounds;
        $('[data-t="cgLoss"]').value = b.dataset.loss;
        $('[data-t="cgTimeout"]').value = b.dataset.timeout;
        runCongestion(true);
      }));
      $('[data-t="cgLoss"]').addEventListener('change', () => runCongestion(true));
      $('[data-t="cgTimeout"]').addEventListener('change', () => runCongestion(true));
      $('[data-t="cgRounds"]').addEventListener('change', () => runCongestion(true));

      /* ========================================================== S3 Sockets */
      let sockProto = 1, sockN = 2, sockResult = null, sockIdx = 0;
      const sockSeen = { 0: false, 1: false };
      const sockCanvas = $('[data-t="sockCanvas"]');
      const sockProtoSeg = $('[data-t="sockProtoSeg"]');
      const sockTrace = $('[data-t="sockTrace"]');
      const sockEvent = $('[data-t="sockEvent"]');
      const sockPlayerRoot = document.createElement('div');
      sockPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-t="sockPlayer"]').appendChild(sockPlayerRoot);
      function sockKinds(k) {
        const P = ctx.palette();
        return ({
          control: { col: P.violet, label: 'control' },
          data: { col: P.orange, label: 'data' },
          datagram: { col: P.orange, label: 'datagram' },
          ack: { col: P.sky, label: 'ack' },
          deliver: { col: P.green, label: 'deliver' },
        }[k] || { col: P.muted, label: k || 'event' });
      }
      function sockLabel(ev, small) {
        if (ev.kind === 'deliver') return small ? `app ← msg ${ev.msg || ''}` : `deliver msg ${ev.msg || ''} to app`;
        if (ev.kind === 'datagram') return small ? `msg ${ev.msg} · 10 B` : `datagram msg ${ev.msg} (10 B)`;
        if (ev.kind === 'data') return small ? `${ev.flags || 'DATA'} · m${ev.msg}` : `${ev.flags || 'DATA'} · msg ${ev.msg}${ev.seq != null ? ' · seq ' + ev.seq : ''}`;
        if (ev.kind === 'ack') return small ? `${ev.flags || 'ACK'} ${ev.ack != null ? ev.ack : ''}` : `${ev.flags || 'ACK'} · ack ${ev.ack != null ? ev.ack : ''}`;
        return ev.flags || ev.kind || '';
      }
      function drawSockets() {
        const fit = ctx.fitCanvas(sockCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const r = sockResult;
        const small = W < 520, s = W < 440 ? 0.82 : 1;
        const lanes = [
          { key: 'client', x: W * 0.14, label: 'Client', col: P.teal },
          { key: 'server', x: W * 0.52, label: 'Server', col: P.orange },
          { key: 'app', x: W * 0.87, label: 'App', col: P.green },
        ];
        const boxH = Math.max(19, Math.min(28, H * 0.10));
        const top = boxH + Math.round(H * 0.07), bottom = H - Math.max(8, H * 0.045);
        const boxW = Math.min(84, W * 0.21);
        lanes.forEach(l => {
          g.save(); g.fillStyle = ctx.rgba(l.col, 0.12); g.strokeStyle = l.col; g.lineWidth = 1.5;
          ctx.roundRect(g, l.x - boxW / 2, 6, boxW, boxH, 7); g.fill(); g.stroke(); g.restore();
          ctx.text(g, l.label, l.x, 6 + boxH / 2, { color: P.ink, align: 'center', font: `700 ${10.5 * s}px ui-sans-serif, system-ui, sans-serif` });
          g.save(); g.strokeStyle = ctx.rgba(P.line2, 0.85); g.lineWidth = 1.3; g.setLineDash([4, 4]);
          g.beginPath(); g.moveTo(l.x, 6 + boxH + 3); g.lineTo(l.x, bottom + 3); g.stroke(); g.restore();
        });
        if (!r || !r.ok || !r.events || !r.events.length) {
          ctx.text(g, 'Run a socket simulation', W / 2, H * 0.55, { color: P.muted, align: 'center', font: '600 12px ui-sans-serif, system-ui, sans-serif' });
          return;
        }
        const laneX = { client: lanes[0].x, server: lanes[1].x, app: lanes[2].x };
        const evs = r.events, n = evs.length;
        const slot = (bottom - top) / n;
        const yFor = i => top + (i + 0.5) * slot;
        const cur = Math.min(sockIdx, n - 1);
        const bandH = Math.max(22, Math.min(32, slot * 0.86));
        g.save(); g.fillStyle = ctx.rgba(P.orange, 0.08);
        ctx.roundRect(g, 5, yFor(cur) - bandH / 2, W - 10, bandH, 8); g.fill(); g.restore();
        evs.forEach((ev, i) => {
          const y = yFor(i);
          const k = sockKinds(ev.kind);
          const fromX = laneX[ev.from] != null ? laneX[ev.from] : laneX.server;
          const toX = laneX[ev.to] != null ? laneX[ev.to] : laneX[ev.from === 'client' ? 'server' : 'client'];
          const dir = toX >= fromX ? 1 : -1;
          const x1 = fromX + dir * 5, x2 = toX - dir * 5;
          const isCur = i === cur, past = i < cur;
          ctx.arrow(g, x1, y, x2, y, k.col, { width: isCur ? 3.3 : (past ? 2.3 : 1.6), head: isCur ? 8.5 : 6.5, dash: (!isCur && !past) ? [4, 4] : null });
          // source index bubble (only for transmitting events, not deliver)
          if (ev.kind !== 'deliver') {
            g.save(); g.fillStyle = isCur ? k.col : P.panel; g.strokeStyle = k.col; g.lineWidth = 1.1;
            g.beginPath(); g.arc(x1, y, 6.6, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
            ctx.text(g, String(i + 1), x1, y + 0.5, { color: isCur ? P.panel : k.col, align: 'center', font: '700 7.5px ui-monospace, monospace' });
          }
          const tx = (x1 + x2) / 2;
          ctx.text(g, sockLabel(ev, small), tx, y - Math.min(10, slot * 0.31), { color: isCur ? P.ink : (past ? P.ink : P.muted), align: 'center', font: `${isCur ? 700 : 600} ${(small ? 8 : 9.2) * s}px ui-monospace, monospace`, maxWidth: Math.abs(x2 - x1) + 20 });
        });
      }
      function renderSockStep() {
        const r = sockResult;
        if (!r || !r.ok) { sockEvent.textContent = ''; sockTrace.innerHTML = ''; drawSockets(); return; }
        const evs = r.events || [];
        const k = Math.min(sockIdx, evs.length - 1);
        const ev = evs[k];
        const kk = sockKinds(ev.kind);
        sockEvent.innerHTML = `<b>Event ${k + 1} / ${evs.length} · t = ${ev.t} · ${ctx.esc(ev.from)} → ${ctx.esc(ev.to)} · ${ctx.esc(kk.label)}</b>`
          + (ev.flags ? ` · flags <code>${ctx.esc(ev.flags)}</code>` : '')
          + (ev.msg != null ? ` · msg ${ctx.esc(String(ev.msg))}` : '')
          + (ev.seq != null ? ` · seq ${ev.seq}` : '') + (ev.ack != null ? ` · ack ${ev.ack}` : '')
          + `<br>${ctx.esc(ev.detail || '')}`;
        sockTrace.innerHTML = evs.map((x, i) => {
          const kx = sockKinds(x.kind);
          const extra = (x.flags ? ' [' + x.flags + ']' : '') + (x.msg != null ? ' msg ' + x.msg : '') + (x.seq != null ? ' seq=' + x.seq : '') + (x.ack != null ? ' ack=' + x.ack : '');
          return `<div class="cn-ev${i === k ? ' cur' : ''}"><span class="cn-ev-t">t=${x.t}</span><span class="cn-ev-d"><span class="cn-ev-tag" style="color:${kx.col}">${ctx.esc(x.kind)}</span>${ctx.esc(x.from + ' → ' + x.to)}${ctx.esc(extra)} — ${ctx.esc(x.detail || '')}</span></div>`;
        }).join('');
        const cur = sockTrace.querySelector('.cn-ev.cur');
        if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
        drawSockets();
      }
      const sockPlayer = ctx.player(sockPlayerRoot, {
        count: () => Math.max(1, sockResult && sockResult.ok && sockResult.events ? sockResult.events.length : 1),
        interval: 700,
        render(k) { sockIdx = k; renderSockStep(); },
      });
      function renderSockets() {
        const r = sockResult;
        const err = $('[data-t="sockErr"]');
        const stats = $('[data-t="sockStats"]'), summary = $('[data-t="sockSummary"]'), props = $('[data-t="sockProps"]'), notes = $('[data-t="sockNotes"]');
        if (!r || !r.ok) {
          stats.innerHTML = ''; summary.textContent = ''; props.innerHTML = ''; notes.innerHTML = '';
          sockEvent.textContent = ''; sockTrace.innerHTML = ''; drawSockets(); return;
        }
        const m = r.metrics, pr = r.properties || {};
        stats.innerHTML = [
          ctx.stat('Protocol', r.protocol === 1 || r.protocol === 'tcp' ? 'TCP' : (r.protocolName || 'UDP')),
          ctx.stat('Events', m.eventCount),
          ctx.stat('Handshake events', m.handshakeEvents),
          ctx.stat('Data events', m.dataEvents),
          ctx.stat('Teardown events', m.teardownEvents),
          ctx.stat('Payload bytes', m.payloadBytes),
          ctx.stat('Header bytes', m.headerBytes),
          ctx.stat('Total wire bytes', m.totalWireBytes),
          ctx.stat('Overhead', m.overheadPct + '%'),
          ctx.stat('Efficiency', m.efficiencyPct + '%', 'good'),
        ].join('');
        summary.innerHTML = `<b>Summary:</b> ${ctx.esc(r.summary || '')}`;
        const yn = v => v ? '<span class="cn-tag exp">yes</span>' : '<span class="cn-tag">no</span>';
        const propRows = [
          ['Connection-oriented', yn(pr.connectionOriented)],
          ['Reliable delivery (ACK + retransmit)', yn(pr.reliable)],
          ['Ordered delivery', yn(pr.ordered)],
          ['Flow control', yn(pr.flowControl)],
          ['Congestion control', yn(pr.congestionControl)],
          ['Handshake events', String(pr.handshakeEvents)],
          ['Header bytes per segment/datagram', String(pr.headerBytesPerSegment)],
        ];
        props.innerHTML = `<div class="cn-card cn-flat"><h4>Observed properties</h4>${ctx.table(['Property', 'This run'], propRows)}</div>`;
        notes.innerHTML = listNotes(r.notes, 'Notes:');
        drawSockets();
      }
      function runSockets(fromUser) {
        const err = $('[data-t="sockErr"]');
        sockN = Math.round(+$('[data-t="sockN"]').value);
        if (!isFinite(sockN)) sockN = 2; sockN = ctx.clamp(sockN, 1, 8);
        $('[data-t="sockN"]').value = sockN;
        e().cn_socket_sim(sockProto, sockN);
        const r = ctx.out();
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Socket simulation failed.'; sockResult = null; renderSockets(); return; }
        err.hidden = true; sockResult = r; sockIdx = 0;
        renderSockets();
        sockPlayer.setIndex(0, true);
        if (fromUser) {
          sockSeen[sockProto] = true;
          if (sockSeen[0] && sockSeen[1]) ctx.complete('transport-sockets');
        }
      }
      sockProtoSeg.addEventListener('click', ev => {
        const b = ev.target.closest('[data-proto]'); if (!b) return;
        sockProto = +b.dataset.proto;
        $$('[data-t="sockProtoSeg"] [data-proto]').forEach(x => {
          const on = +x.dataset.proto === sockProto;
          x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        runSockets(true);
      });
      $('[data-t="sockRun"]').addEventListener('click', () => runSockets(true));
      $('[data-t="sockN"]').addEventListener('change', () => runSockets(true));

      /* ============================================================== S4 DNS */
      const dnsSeen = { chain: false, nx: false, nodata: false };
      function renderDns(r, fromUser) {
        const stats = $('[data-t="dnsStats"]'), flags = $('[data-t="dnsFlags"]'), chain = $('[data-t="dnsChain"]');
        const ans = $('[data-t="dnsAnswers"]'), steps = $('[data-t="dnsSteps"]'), explain = $('[data-t="dnsExplain"]'), notes = $('[data-t="dnsNotes"]');
        const q = r.query || {};
        stats.innerHTML = [
          ctx.stat('Query', ctx.esc((q.name || '') + ' ' + (q.type || ''))),
          ctx.stat('Zone', ctx.esc(r.zone || '—')),
          ctx.stat('Status', ctx.esc(r.status) + ' (' + r.statusCode + ')', r.nxdomain || r.nodata ? 'warn' : 'good'),
          ctx.stat('Canonical name', ctx.esc(r.canonical || '—')),
          ctx.stat('Answer records', r.answerCount, r.answerCount ? 'good' : 'warn'),
        ].join('');
        flags.innerHTML = `
          <span class="cn-chip ${r.status === 'NOERROR' ? 'good' : 'bad'}">RCODE ${r.statusCode} · ${ctx.esc(r.status)}</span>
          ${r.nxdomain ? '<span class="cn-chip bad">NXDOMAIN — the name does not exist</span>' : ''}
          ${r.nodata ? '<span class="cn-chip warn">NODATA — the name exists but has no records of this type</span>' : ''}
          ${(r.cnameChain || []).length > 1 ? '<span class="cn-chip warn">CNAME chain followed</span>' : ''}
          <span class="cn-chip">built-in zones: ${ctx.esc((r.knownZones || []).join(', '))}</span>`;
        chain.innerHTML = (r.cnameChain && r.cnameChain.length)
          ? `<div class="cn-lab-sub"><span class="cn-tag step">resolution path</span><span style="color:var(--rr-muted);font-size:12px">canonical name chain</span></div>
             <div class="cn-chips" style="margin-top:6px">${r.cnameChain.map((n, i) => `<span class="cn-chip${i === r.cnameChain.length - 1 ? ' good' : ''}">${ctx.esc(n)}</span>`).join('<span style="color:var(--rr-muted);align-self:center">→</span>')}</div>`
          : '';
        ans.innerHTML = (r.answers && r.answers.length)
          ? ctx.table(['Name', 'Type', 'TTL', 'Data'], r.answers.map(a => [
            '<code style="font-size:11px">' + ctx.esc(a.name) + '</code>',
            '<span class="cn-tag step">' + ctx.esc(a.type) + '</span>',
            a.ttl + ' s',
            '<code style="font-size:11.5px">' + ctx.esc(a.data) + '</code>',
          ]))
          : ctx.note(r.nxdomain
            ? `<b>No answers — NXDOMAIN.</b> The name <code>${ctx.esc(q.name || '')}</code> does not exist in zone <code>${ctx.esc(r.zone || '?')}</code>. A client should treat this as “host not found”, not as a temporary failure.`
            : r.nodata
              ? `<b>No answers — NODATA.</b> <code>${ctx.esc(q.name || '')}</code> exists, but it has no <code>${ctx.esc(q.type || '')}</code> records. The query succeeded (NOERROR), so try another record type (for example A instead of AAAA).`
              : '<b>No answers.</b> The zone returned an empty answer set.', r.nxdomain ? 'bad' : 'warn');
        steps.innerHTML = (r.steps && r.steps.length)
          ? `<div class="cn-lab-sub"><span class="cn-tag step">resolution trace</span><span style="color:var(--rr-muted);font-size:12px">how the resolver got the answer</span></div>
             <ol style="margin:8px 0 0;padding-left:20px;display:grid;gap:5px;font-size:12.5px;line-height:1.5;color:var(--rr-muted)">${r.steps.map(s => '<li>' + ctx.esc(s) + '</li>').join('')}</ol>`
          : '';
        explain.innerHTML = `<b>Explanation:</b> ${ctx.esc(r.explanation || '')}`;
        notes.innerHTML = listNotes(r.notes, 'Notes:');
        if (fromUser) {
          if ((r.cnameChain || []).length >= 2) dnsSeen.chain = true;
          if (r.nxdomain) dnsSeen.nx = true;
          if (r.nodata) dnsSeen.nodata = true;
          if (dnsSeen.chain && dnsSeen.nx && dnsSeen.nodata) ctx.complete('transport-dns');
        }
      }
      function runDns(fromUser) {
        const name = $('[data-t="dnsName"]').value.trim();
        const type = $('[data-t="dnsType"]').value;
        const err = $('[data-t="dnsErr"]');
        if (!name) { err.hidden = false; err.textContent = 'Enter a domain name such as www.example.com.'; return; }
        const r = ctx.callText('cn_dns_resolve', name + ' ' + type);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'DNS lookup failed — check the name and record type.';
          ['dnsStats', 'dnsFlags', 'dnsChain', 'dnsAnswers', 'dnsSteps', 'dnsExplain', 'dnsNotes'].forEach(k => { $('[data-t="' + k + '"]').innerHTML = ''; });
          return;
        }
        err.hidden = true; renderDns(r, fromUser);
      }
      $('[data-t="dnsGo"]').addEventListener('click', () => runDns(true));
      $('[data-t="dnsName"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runDns(true); });
      $('[data-t="dnsType"]').addEventListener('change', () => runDns(true));
      $$('[data-t="dnsPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-t="dnsName"]').value = b.dataset.name;
        $('[data-t="dnsType"]').value = b.dataset.type;
        runDns(true);
      }));

      /* ============================================================= S5 HTTP */
      const HTTP_PRESETS = {
        home: 'GET / HTTP/1.1\nHost: lab.test\n\n',
        api: 'GET /api/status HTTP/1.1\nHost: lab.test\n\n',
        echoGet: 'GET /echo?name=srikar HTTP/1.1\nHost: lab.test\n\n',
        echoPost: 'POST /echo HTTP/1.1\nHost: lab.test\nContent-Type: text/plain\nContent-Length: 5\n\nhello',
        old: 'GET /old HTTP/1.1\nHost: lab.test\n\n',
        missing: 'GET /missing HTTP/1.1\nHost: lab.test\n\n',
        wrongMethod: 'DELETE /api/status HTTP/1.1\nHost: lab.test\n\n',
        badBody: 'POST /echo HTTP/1.1\nHost: lab.test\nContent-Length: 99\n\nhello',
        malformed: 'HELLO\n\n',
      };
      const httpSeen = { postEcho: false, notFound: false };
      function renderHttp(r, fromUser) {
        const out = $('[data-t="httpOut"]');
        const parts = [];
        if (r.parseError) parts.push(ctx.note('<b>Parse error:</b> ' + ctx.esc(r.parseError) + ' → the server rejects the request with <b>400 Bad Request</b>.', 'bad'));
        if (r.request) {
          const q = r.request;
          parts.push(`<div class="cn-card cn-flat">
            <div class="cn-lab-sub"><span class="cn-tag step">request parsed by the server</span><span style="color:var(--rr-muted)">${ctx.esc(q.method)} ${ctx.esc(q.target)} ${ctx.esc(q.version)}</span></div>
            <div class="cn-stats" style="margin-top:8px">
              ${ctx.stat('Method', ctx.esc(q.method))}
              ${ctx.stat('Path', '<span style="font-size:13px">' + ctx.esc(q.path) + '</span>')}
              ${ctx.stat('Query string', q.query ? ctx.esc(q.query) : '—')}
              ${ctx.stat('Headers', q.headerCount)}
              ${ctx.stat('Body bytes', q.bodyBytes)}
            </div>
            ${(q.headers && q.headers.length) ? ctx.table(['Header', 'Value'], q.headers.map(h => ['<code>' + ctx.esc(h.name) + '</code>', ctx.esc(h.value)])) : '<div class="cn-note" style="margin-top:8px">No headers.</div>'}
            ${q.body ? `<div style="margin-top:8px"><div class="cn-lab-sub"><span class="cn-tag exp">request body</span><span style="color:var(--rr-muted)">${q.bodyBytes} byte(s)</span></div>${preBlock(q.body, 110)}</div>` : ''}
          </div>`);
        }
        if (r.response) {
          const s = r.response;
          const cls = statusCls(s.status);
          parts.push(`<div class="cn-card cn-flat" style="margin-top:10px">
            <div class="cn-lab-sub">
              <span class="cn-tag ${cls === 'good' ? 'demo' : (cls === 'warn' ? 'exp' : 'dbg')}">response</span>
              <span class="cn-chip ${cls}" style="font-size:12.5px"><b>${s.status} ${ctx.esc(s.statusText)}</b></span>
              <span class="cn-chip">${ctx.esc(s.httpVersion || 'HTTP/1.1')}</span>
              <span class="cn-chip">${s.bodyBytes} body byte(s)</span>
              <span class="cn-chip">${s.rawBytes} raw byte(s)</span>
            </div>
            <div style="margin-top:8px">${ctx.table(['Response header', 'Value'], (s.headers || []).map(h => ['<code>' + ctx.esc(h.name) + '</code>', ctx.esc(h.value)]))}</div>
            <div style="margin-top:9px"><div class="cn-lab-sub"><span class="cn-tag exp">response body</span><span style="color:var(--rr-muted)">UTF-8 text · ${s.bodyBytes} bytes</span></div>${preBlock(s.body, 200)}</div>
            <details style="margin-top:9px"><summary style="cursor:pointer;font:700 11px var(--rr-font-mono);color:var(--rr-muted);letter-spacing:.03em">Raw response on the wire (${s.rawBytes} bytes)</summary>${preBlock(s.raw, 220)}</details>
          </div>`);
        }
        if (r.steps && r.steps.length) {
          parts.push(`<div style="margin-top:10px"><div class="cn-lab-sub"><span class="cn-tag step">server trace</span><span style="color:var(--rr-muted);font-size:12px">parse → route → handler → response</span></div>
            <ol style="margin:8px 0 0;padding-left:20px;display:grid;gap:5px;font-size:12.5px;line-height:1.5;color:var(--rr-muted)">${r.steps.map(x => '<li>' + ctx.esc(x) + '</li>').join('')}</ol></div>`);
        }
        if (r.explanation) parts.push(`<div class="cn-note ${r.parseError ? 'bad' : (r.response ? statusCls(r.response.status) : '')}" style="margin-top:9px"><b>Explanation:</b> ${ctx.esc(r.explanation)}</div>`);
        if (r.notes && r.notes.length) parts.push(`<div class="cn-note" style="margin-top:9px">${listNotes(r.notes, 'Notes:')}</div>`);
        out.innerHTML = parts.join('');
        if (fromUser && r.response) {
          if (r.response.status === 404) httpSeen.notFound = true;
          if (r.request && r.request.method === 'POST' && r.request.path === '/echo' && r.response.status === 200) httpSeen.postEcho = true;
          if (httpSeen.postEcho && httpSeen.notFound) ctx.complete('transport-http');
        }
      }
      function runHttp(fromUser) {
        const text = $('[data-t="httpReq"]').value;
        const err = $('[data-t="httpErr"]');
        if (!text.trim()) { err.hidden = false; err.textContent = 'Enter an HTTP request such as "GET / HTTP/1.1" followed by headers and a blank line.'; return; }
        const r = ctx.callText('cn_http', text);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'HTTP engine failed to process the request.';
          $('[data-t="httpOut"]').innerHTML = ''; return;
        }
        err.hidden = true; renderHttp(r, fromUser);
      }
      $('[data-t="httpGo"]').addEventListener('click', () => runHttp(true));
      $('[data-t="httpReq"]').addEventListener('keydown', ev => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); runHttp(true); }
      });
      $$('[data-http]').forEach(b => b.addEventListener('click', () => {
        const key = b.dataset.http;
        if (HTTP_PRESETS[key] != null) $('[data-t="httpReq"]').value = HTTP_PRESETS[key];
        runHttp(true);
      }));

      /* ============================================================ S6 HTTPS */
      const secCanvas = $('[data-t="secCanvas"]');
      const secModeSeg = $('[data-t="secModeSeg"]');
      let secMode = 'plain', secResult = null;
      const secSeen = { plain: false, https: false };
      function secCompute(mode, msg) {
        const bytes = Array.from(new TextEncoder().encode(String(msg == null ? '' : msg)));
        const plainHex = ctx.bytesToHex(bytes);
        if (mode !== 'https') return { mode, msg, plainHex, keyHex: null, cipherHex: null };
        // Deterministic toy keystream — deliberately NOT real cryptography.
        const rnd = ctx.lcg(0x5ec7e7);
        const key = [], cipher = [];
        bytes.forEach(b => { const k = Math.floor(rnd() * 256) & 255; key.push(k); cipher.push((b ^ k) & 255); });
        return { mode, msg, plainHex, keyHex: ctx.bytesToHex(key), cipherHex: ctx.bytesToHex(cipher) };
      }
      function spacedHex(hex, maxBytes) {
        const h = String(hex || '').toUpperCase();
        const parts = [];
        for (let i = 0; i < h.length && i < (maxBytes || 64) * 2; i += 2) parts.push(h.slice(i, i + 2));
        return parts.join(' ') + (h.length > (maxBytes || 64) * 2 ? ' …' : '');
      }
      function drawSec() {
        const fit = ctx.fitCanvas(secCanvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        const res = secResult || secCompute('plain', 'password=hunter2');
        const https = res.mode === 'https';
        const s = W < 440 ? 0.84 : 1;
        const nodeY = Math.max(8, H * 0.07);
        const boxH = Math.max(26, Math.min(42, H * 0.17));
        const boxW = Math.min(W * 0.27, 150);
        const nodes = [
          { x: W * 0.16, title: 'Browser', sub: 'you', col: P.teal },
          { x: W * 0.5, title: https ? 'Encrypted' : 'Network', sub: https ? 'TLS tunnel' : 'eavesdropper', col: https ? P.violet : P.red },
          { x: W * 0.84, title: 'Server', sub: 'example.com', col: P.sky },
        ];
        nodes.forEach(n => {
          g.save(); g.fillStyle = ctx.rgba(n.col, 0.12); g.strokeStyle = n.col; g.lineWidth = 1.7;
          ctx.roundRect(g, n.x - boxW / 2, nodeY, boxW, boxH, 9); g.fill(); g.stroke(); g.restore();
          const fs = Math.max(8.5, 10.5 * s);
          ctx.text(g, n.title, n.x, nodeY + boxH * 0.36, { color: P.ink, align: 'center', font: `700 ${fs}px ui-sans-serif, system-ui, sans-serif`, maxWidth: boxW - 8 });
          ctx.text(g, n.sub, n.x, nodeY + boxH * 0.70, { color: P.muted, align: 'center', font: `600 ${Math.max(7.5, 8.6 * s)}px ui-sans-serif, system-ui, sans-serif`, maxWidth: boxW - 8 });
        });
        const arrowY = nodeY + boxH + Math.max(18, H * 0.11);
        const xL = nodes[0].x + boxW / 2, xM1 = nodes[1].x - boxW / 2, xM2 = nodes[1].x + boxW / 2, xR = nodes[2].x - boxW / 2;
        const aCol = https ? P.violet : P.orange;
        ctx.arrow(g, xL + 3, arrowY, xM1 - 3, arrowY, aCol, { width: 2.6, head: 7.5 });
        ctx.arrow(g, xM2 + 3, arrowY, xR - 3, arrowY, aCol, { width: 2.6, head: 7.5 });
        const wireLabel = https ? 'ciphertext only →' : 'plaintext visible →';
        ctx.text(g, wireLabel, W * 0.5, arrowY - Math.max(11, 12 * s), { color: aCol, align: 'center', font: `700 ${Math.max(8, 9.4 * s)}px ui-monospace, monospace`, maxWidth: W - 16 });
        ctx.text(g, https ? 'TLS 1.3 session keys' : 'no encryption', W * 0.5, arrowY + Math.max(11, 12 * s), { color: P.muted, align: 'center', font: `600 ${Math.max(7.5, 8.6 * s)}px ui-sans-serif, system-ui, sans-serif`, maxWidth: W - 16 });
        // eavesdropper callout
        const cx = W * 0.06, cw = W * 0.88, cy = Math.max(arrowY + Math.max(22, H * 0.10), H * 0.54), ch = H - cy - Math.max(8, H * 0.04);
        g.save(); g.fillStyle = ctx.rgba(https ? P.green : P.red, 0.075); g.strokeStyle = ctx.rgba(https ? P.green : P.red, 0.55); g.lineWidth = 1.5; g.setLineDash([5, 4]);
        ctx.roundRect(g, cx, cy, cw, Math.max(36, ch), 11); g.fill(); g.stroke(); g.restore();
        ctx.text(g, https ? 'Eavesdropper sees ciphertext — meaningless without the session keys' : 'Eavesdropper reads everything in the clear', W / 2, cy + Math.max(10, Math.min(15, ch * 0.2)), { color: https ? P.green : P.red, align: 'center', font: `700 ${Math.max(8, 9.6 * s)}px ui-sans-serif, system-ui, sans-serif`, maxWidth: cw - 16 });
        const bodyY = cy + Math.max(28, ch * 0.44);
        if (https) {
          const hex = spacedHex(res.cipherHex, 48);
          const mid = Math.ceil(hex.length / 2);
          const cut = hex.lastIndexOf(' ', mid) > 0 ? hex.lastIndexOf(' ', mid) : mid;
          ctx.text(g, hex.slice(0, cut), W / 2, bodyY, { color: P.ink, align: 'center', font: `600 ${Math.max(7.5, 8.8 * s)}px ui-monospace, monospace`, maxWidth: cw - 22 });
          if (ch > 62) ctx.text(g, hex.slice(cut + 1), W / 2, bodyY + Math.max(12, 13 * s), { color: P.ink, align: 'center', font: `600 ${Math.max(7.5, 8.8 * s)}px ui-monospace, monospace`, maxWidth: cw - 22 });
          if (ch > 86) ctx.text(g, '→ Server decrypts to: “' + short(res.msg, 30) + '”', W / 2, bodyY + Math.max(26, 27 * s), { color: P.green, align: 'center', font: `700 ${Math.max(8, 9.2 * s)}px ui-monospace, monospace`, maxWidth: cw - 22 });
        } else {
          ctx.text(g, '“' + short(res.msg, 42) + '”', W / 2, bodyY, { color: P.ink, align: 'center', font: `700 ${Math.max(9, 11 * s)}px ui-monospace, monospace`, maxWidth: cw - 22 });
          if (ch > 62) ctx.text(g, 'host, URL, cookies and body are all readable', W / 2, bodyY + Math.max(14, 15 * s), { color: P.muted, align: 'center', font: `600 ${Math.max(7.5, 8.8 * s)}px ui-sans-serif, system-ui, sans-serif`, maxWidth: cw - 22 });
        }
      }
      function renderSec() {
        const res = secResult || secCompute('plain', 'password=hunter2');
        const peek = $('[data-t="secPeek"]'), srv = $('[data-t="secServer"]');
        const https = res.mode === 'https';
        const msgHtml = `<code style="font-size:12px;overflow-wrap:anywhere">${ctx.esc(res.msg)}</code>`;
        if (!https) {
          peek.innerHTML = `<div class="cn-lab-sub"><span class="cn-tag dbg">eavesdropper · plain HTTP</span></div>
            <div class="cn-note bad" style="margin-top:7px"><b>Readable plaintext:</b><br>${msgHtml}</div>
            <div class="cn-note" style="margin-top:7px">On the wire (hex):<br><code style="font-size:11px;overflow-wrap:anywhere">${spacedHex(res.plainHex, 48)}</code></div>
            <div class="cn-note" style="margin-top:7px">Any router, Wi-Fi operator or compromised host on the path can read the message — and modify it without the endpoints noticing.</div>`;
          srv.innerHTML = `<div class="cn-lab-sub"><span class="cn-tag exp">server receives</span></div>
            <div class="cn-note" style="margin-top:7px"><b>Same plaintext:</b><br>${msgHtml}</div>
            <div class="cn-note" style="margin-top:7px">The server cannot tell whether the message was read or altered in transit. There is no authentication of the server either, so a man-in-the-middle could impersonate it.</div>`;
        } else {
          peek.innerHTML = `<div class="cn-lab-sub"><span class="cn-tag demo">eavesdropper · HTTPS</span></div>
            <div class="cn-note good" style="margin-top:7px"><b>Ciphertext captured on the wire</b> (illustrative XOR stream, hex):<br><code style="font-size:11px;overflow-wrap:anywhere">${spacedHex(res.cipherHex, 48)}</code></div>
            <div class="cn-note" style="margin-top:7px"><b>Keystream bytes:</b> <code style="font-size:11px;overflow-wrap:anywhere">${spacedHex(res.keyHex, 24)}</code><br>Without the TLS session keys these bytes reveal nothing about the original message. Real TLS uses AEAD with per-record nonces and authentication tags, so tampering is detected too.</div>`;
          srv.innerHTML = `<div class="cn-lab-sub"><span class="cn-tag demo">server receives</span></div>
            <div class="cn-note good" style="margin-top:7px"><b>Decrypted after TLS:</b><br>${msgHtml}</div>
            <div class="cn-note" style="margin-top:7px"><b>Certificate check:</b> the browser verified the server's X.509 certificate against trusted CAs and the hostname before sending any data, so the client knows it is really talking to <code>example.com</code>.</div>`;
        }
        drawSec();
      }
      function secIllustrate(mode, msg) {
        secResult = secCompute(mode, msg);
        renderSec();
      }
      function runSec(fromUser) {
        let msg = $('[data-t="secMsg"]').value;
        if (!msg) msg = 'password=hunter2';
        secResult = secCompute(secMode, msg);
        renderSec();
        if (fromUser) {
          secSeen[secMode] = true;
          if (secSeen.plain && secSeen.https) ctx.complete('transport-https');
        }
      }
      secModeSeg.addEventListener('click', ev => {
        const b = ev.target.closest('[data-mode]'); if (!b) return;
        if (b.dataset.mode === secMode) return;
        secMode = b.dataset.mode;
        $$('[data-t="secModeSeg"] [data-mode]').forEach(x => {
          const on = x.dataset.mode === secMode;
          x.classList.toggle('active', on); x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        const msg = $('[data-t="secMsg"]').value || 'password=hunter2';
        secIllustrate(secMode, msg);
      });
      $('[data-t="secRun"]').addEventListener('click', () => runSec(true));
      $('[data-t="secMsg"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runSec(true); });

      /* ------------------------------------------------------------- redraw */
      ctx.onRedraw(() => { drawTcp(); drawCongestion(); drawSockets(); drawSec(); });

      /* ------------------------------------------------------ initial silent */
      tcpPlayer.setIndex(0, true);
      cgAlgo = 0;
      runCongestion(false, { loss: 5, timeout: 10 });
      runSockets(false);
      runDns(false);
      runHttp(false);
      secIllustrate('plain', $('[data-t="secMsg"]').value || 'password=hunter2');
    },
  });
})();
