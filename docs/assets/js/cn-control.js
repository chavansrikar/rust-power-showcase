/* ==========================================================================
   CN Lab — Module 6 (Flow & Error Control: ARQ).
   Real Rust/WASM call: cn_arq_sim.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  CN.register('control', {
    title: 'Flow & Error Control (ARQ)',
    level: 'Intermediate',
    summary: 'Dropped frames and acknowledgements are normal on real links. Simulate Stop-and-Wait, Go-Back-N and Selective Repeat tick by tick, inject losses and compare how each recovers.',
    tasks: [
      { id: 'control-sim', label: 'Run a lossy ARQ simulation and step to the final event' },
      { id: 'control-compare', label: 'Run all three protocols (Stop-and-Wait, Go-Back-N, Selective Repeat)' },
      { id: 'control-window', label: 'Run Go-Back-N or Selective Repeat with a window of 3 or more' },
      { id: 'control-quiz', label: 'Pass the Module 6 knowledge check' },
    ],
    quiz: [
      {
        q: 'What does ARQ stand for, and what is its core idea?',
        options: [
          'Automatic Repeat reQuest — the receiver acknowledges data and the sender retransmits when an acknowledgement does not arrive in time',
          'Advanced Routing Queue — routers queue packets by priority',
          'Automatic Rate Quota — senders slow down when the network is busy',
          'Asynchronous Reception Queue — receivers buffer frames in order',
        ],
        answer: 0,
        why: 'ARQ adds error-control to a link: the receiver confirms frames with ACKs (or NAKs), a timer runs at the sender, and any unacknowledged frame is retransmitted. Stop-and-Wait, Go-Back-N and Selective Repeat are the three classic ARQ schemes.',
      },
      {
        q: 'A Go-Back-N sender has sent frames 1–4 with a window of 4. Frame 2 is lost, but frames 3 and 4 arrive at the receiver. What does the receiver do?',
        options: [
          'Buffers 3 and 4 and sends individual ACKs for each',
          'Discards 3 and 4 because they are out of order; the sender later retransmits frames 2, 3 and 4',
          'Requests only frame 3 again',
          'Delivers 3 and 4 to the network layer out of order',
        ],
        answer: 1,
        why: 'GBN receivers keep no out-of-order buffer: they only accept the next expected frame, so 3 and 4 are discarded. When the timer for frame 2 expires, the sender goes back to 2 and retransmits the whole window (2, 3, 4). That is why GBN wastes bandwidth on lossy links.',
      },
      {
        q: 'Why does Selective Repeat need a larger sequence-number space than Go-Back-N for the same window size?',
        options: [
          'It sends more frames per second',
          'The receiver buffers out-of-order frames, so sequence numbers must be large enough that new frames cannot wrap around and collide with buffered old frames',
          'It does not use acknowledgements',
          'It compresses sequence numbers',
        ],
        answer: 1,
        why: 'Selective Repeat accepts and buffers frames outside the current window. The sequence number space must be at least twice the window size so the sender cannot wrap around and reuse a number that still names an unacknowledged or buffered frame.',
      },
      {
        q: 'On a link with a long propagation delay (for example a satellite link), why is Stop-and-Wait inefficient?',
        options: [
          'It does not detect errors',
          'The sender can have only one frame in flight, so it sits idle for a whole round-trip time waiting for each ACK; the bandwidth–delay product is mostly unused',
          'It requires a bigger header than GBN',
          'It delivers frames out of order',
        ],
        answer: 1,
        why: 'Stop-and-Wait efficiency is roughly 1 / (1 + 2 × propagation / transmission). When the round-trip propagation is much longer than sending one frame, the pipe is empty most of the time. Pipelining with a window (GBN/SR) keeps many frames in flight and fills the link.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const e = () => ctx.wasm;

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-c-s1"><b>1</b> Why ARQ?</a>
          <a href="#cn-c-s2"><b>2</b> ARQ simulator</a>
          <a href="#cn-c-s3"><b>3</b> Experiments &amp; challenges</a>
        </div>

        <section class="cn-stage" id="cn-c-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>Reliable delivery over unreliable links</h4><small>ACKs, timers and windows</small></div>
          <p>A real link occasionally loses or corrupts frames. <b>ARQ (Automatic Repeat reQuest)</b> turns such a link into a reliable one using three ingredients: a <b>sequence number</b> on each frame so duplicates can be recognised, an <b>acknowledgement (ACK)</b> from the receiver, and a <b>retransmission timer</b> at the sender. If the ACK does not arrive before the timer expires, the sender sends the frame again.</p>
          <p>Waiting for one ACK before sending the next frame is simple but slow. <b>Pipelining</b> allows several unacknowledged frames in flight at once, controlled by a <b>window</b>. That is the difference between Stop-and-Wait, Go-Back-N and Selective Repeat.</p>
          ${ctx.note('<b>Real-world:</b> Wi-Fi (802.11) uses Stop-and-Wait with a bit more sophistication (ACKs at the link layer), HDLC and Bluetooth use Go-Back-N / Selective Repeat at the data link layer, and TCP is a sliding-window ARQ protocol at the transport layer (with cumulative ACKs like GBN and selective ACKs as an option).')}
          <div class="cn-card" style="margin-top:10px">
            <h4>The three ARQ schemes</h4>
            ${ctx.table(['Scheme', 'Sender window', 'Receiver buffer', 'On one lost frame', 'Best for'], [
              ['<b>Stop-and-Wait</b>', '1', 'None — accepts only the next expected frame', 'Sender waits for timeout, resends that one frame', 'Simple links, short delay, tiny devices'],
              ['<b>Go-Back-N (GBN)</b>', 'N > 1 (up to 2ⁿ − 1 with n-bit seq)', 'None — discards out-of-order frames; sends cumulative ACKs', 'All frames in the window from the lost one onward are retransmitted after timeout', 'Low error rates, simple receivers'],
              ['<b>Selective Repeat (SR)</b>', 'N > 1 (with N ≤ half the sequence space)', 'Buffers out-of-order frames and ACKs each frame individually', 'Only the missing frame is retransmitted (after its own timer expires)', 'Lossy or high bandwidth–delay links'],
            ])}
            <div class="cn-note" style="margin-top:8px"><b>Key trade-off:</b> Selective Repeat saves bandwidth on retransmissions but puts more state (buffers, per-frame timers, individual ACKs) in the receiver. Go-Back-N keeps the receiver trivial but re-sends frames that already arrived safely.</div>
          </div>
          <div class="cn-card cn-flat" style="margin-top:10px">
            <h4>How the discrete-event simulator works</h4>
            ${ctx.explain([
              ['Integer ticks', 'One tick serialises one DATA frame or one ACK. Propagation adds prop_ticks in each direction.'],
              ['Loss injection', 'A drop token f:&lt;frame&gt;:&lt;n&gt; drops the n-th transmission of that DATA frame; a:&lt;ack&gt;:&lt;n&gt; drops the n-th ACK with that number.'],
              ['Timers', 'Each unacknowledged frame (or the oldest frame in GBN) has a timeout counter; expiry triggers retransmission.'],
              ['Tip', 'Compare the same drop pattern in GBN and SR: it shows exactly how many frames each protocol resends.'],
            ])}
          </div>
        </section>

        <section class="cn-stage" id="cn-c-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>ARQ simulator</h4><small>Step through every transmission event</small></div>
          <div class="cn-card" style="margin-top:4px">
            <h4>Configure the channel <small style="font-weight:500;color:var(--rr-muted)">— from cn_arq_sim</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <div class="cn-seg" data-c="protoSeg" role="tablist" aria-label="ARQ protocol">
                <button type="button" class="active" data-proto="0">Stop-and-Wait</button>
                <button type="button" data-proto="1">Go-Back-N</button>
                <button type="button" data-proto="2">Selective Repeat</button>
              </div>
            </div>
            <div class="cn-grid3" style="margin-top:9px">
              <label class="cn-field"><span>Frames</span><input type="number" data-c="frames" min="1" max="8" value="4"></label>
              <label class="cn-field"><span>Window <b>1–8</b></span><input type="number" data-c="window" min="1" max="8" value="2"></label>
              <label class="cn-field"><span>Timeout <b>ticks</b></span><input type="number" data-c="timeout" min="2" max="20" value="5"></label>
              <label class="cn-field"><span>Propagation <b>ticks each way</b></span><input type="number" data-c="prop" min="0" max="6" value="1"></label>
              <label class="cn-field" style="grid-column:span 2"><span>Drop tokens <b>f:frame:n · a:ack:n (comma or space separated)</b></span><input type="text" data-c="drop" value="" placeholder="e.g. f:2:1, a:3:1" autocomplete="off" spellcheck="false"></label>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-c="run">▶ Run simulation</button>
              <button type="button" class="cn-btn cn-sm" data-c="dropPreset" data-d="">Clean link</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-c="dropPreset" data-d="f:2:1">Drop DATA frame 2 once</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-c="dropPreset" data-d="a:2:1">Drop ACK 2 once</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-c="dropPreset" data-d="f:2:1, a:3:1">Drop DATA 2 + ACK 3</button>
              <button type="button" class="cn-btn cn-sm" data-c="dropPreset" data-d="f:1:1, f:1:2">Drop frame 1 twice</button>
            </div>
            <div class="cn-note" style="margin-top:8px"><b>Window note:</b> Stop-and-Wait always runs with window 1; the value matters for GBN and SR. With a window of 1, GBN and SR behave like Stop-and-Wait.</div>
            <div class="cn-note bad" data-c="err" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-c="stats" style="margin-top:10px"></div>
            <div class="cn-canvas-wrap" style="margin-top:10px"><canvas data-c="canvas" aria-label="Timeline of ARQ events at sender, channel and receiver"></canvas></div>
            <div data-c="player" style="margin-top:9px"></div>
            <div class="cn-note" data-c="event" style="margin-top:8px"></div>
            <div class="cn-lab-sub" style="margin-top:10px"><span class="cn-tag step">event trace</span><span style="color:var(--rr-muted)">the current step is highlighted and the timeline cursor follows it</span></div>
            <div class="cn-trace" data-c="trace" style="margin-top:7px"></div>
            <div style="margin-top:10px" data-c="frameTable"></div>
            <div class="cn-note" style="margin-top:10px" data-c="notes"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-c-s3">
          <div class="cn-stage-head"><span class="cn-stage-n">3</span><h4>Experiments &amp; challenges</h4><small>Compare, then break things</small></div>
          <p>Run each protocol with the same frames, window, timeout, propagation and drop tokens. The comparison below updates as you run simulations in the lab above.</p>
          <div class="cn-card" style="margin-top:6px">
            <h4>Protocol comparison <small style="font-weight:500;color:var(--rr-muted)">— latest run of each protocol</small></h4>
            <div data-c="cmpTable"></div>
            <div class="cn-note" style="margin-top:8px"><b>Try this:</b> set Frames = 5, Window = 3, Timeout = 5, Propagation = 1 and drop tokens <code>f:2:1</code>. Compare Go-Back-N and Selective Repeat: GBN resends frames 2, 3 and 4 after the timeout; SR resends only frame 2.</div>
          </div>
          <div class="cn-card" style="margin-top:10px">
            <h4>Challenges <small style="font-weight:500;color:var(--rr-muted)">— one click loads the setup into the simulator</small></h4>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="0" data-frames="4" data-window="1" data-timeout="5" data-prop="1" data-drop="">1 · Baseline Stop-and-Wait, no loss</button>
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="1" data-frames="4" data-window="2" data-timeout="5" data-prop="1" data-drop="f:2:1">2 · GBN with a lost DATA frame</button>
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="2" data-frames="4" data-window="2" data-timeout="5" data-prop="1" data-drop="f:2:1">3 · SR with the same lost DATA frame</button>
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="1" data-frames="5" data-window="3" data-timeout="4" data-prop="2" data-drop="a:2:1">4 · GBN with a lost ACK</button>
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="2" data-frames="5" data-window="3" data-timeout="4" data-prop="2" data-drop="f:2:1, f:3:1">5 · SR, two DATA frames lost</button>
              <button type="button" class="cn-btn cn-sm" data-c="challenge" data-proto="2" data-frames="4" data-window="1" data-timeout="5" data-prop="2" data-drop="">6 · Small window on a long link</button>
            </div>
            <div class="cn-note" style="margin-top:10px">
              <b>Think:</b> which protocol would you choose for a geostationary satellite link (round-trip ≈ 500 ms) and why? What about a sensor with 2 KB of RAM? There is no single right answer — the comparison table gives you the language to justify a choice (throughput, retransmissions, receiver memory).
            </div>
            <div class="cn-row cn-tight" style="margin-top:9px">
              <button type="button" class="cn-btn cn-sm" data-c="saveExp">💾 Save last experiment</button>
            </div>
          </div>
        </section>`;

      /* ------------------------------------------------------------ state */
      let proto = 0, result = null, curStep = 0, lastRunFromUser = false, lastDrop = '';
      const seenProto = new Set();
      const latest = { 0: null, 1: null, 2: null };
      const protoNames = { 0: 'Stop-and-Wait', 1: 'Go-Back-N', 2: 'Selective Repeat' };
      const KIND_COL = k => ({ send: '#F97316', retransmit: '#EF4444', recv: '#0D9488', deliver: '#16A34A', ack: '#0D9488', 'ack-recv': '#0D9488', drop: '#E11D48', 'ack-drop': '#E11D48', timeout: '#D97706', window: '#64748B', done: '#16A34A' }[k] || '#64748B');
      const KIND_LABEL = k => ({ send: 'DATA sent', retransmit: 'Retransmit', recv: 'DATA received', deliver: 'Delivered up', ack: 'ACK sent', 'ack-recv': 'ACK received', drop: 'DATA dropped', 'ack-drop': 'ACK dropped', timeout: 'Timeout', window: 'Window slid', done: 'Done' }[k] || k);

      const canvas = $('[data-c="canvas"]');
      const playerRoot = document.createElement('div');
      playerRoot.innerHTML = ctx.playerUI();
      $('[data-c="player"]').appendChild(playerRoot);
      const player = ctx.player(playerRoot, {
        count: () => (result && result.ok && result.events && result.events.length) ? result.events.length : 1,
        interval: 720,
        render(k) { curStep = k; renderStep(); },
      });

      function drawTimeline() {
        const fit = ctx.fitCanvas(canvas); if (!fit) return;
        const { g, W, H } = fit; const P = ctx.palette();
        g.clearRect(0, 0, W, H);
        if (!result || !result.ok) {
          ctx.text(g, 'Configure the channel and run a simulation', W / 2, H / 2, { color: P.muted, align: 'center', font: '600 12px ui-sans-serif, system-ui, sans-serif' });
          return;
        }
        const r = result;
        const evs = r.events || [];
        const total = Math.max(1, r.metrics.totalTicks);
        const left = Math.max(40, W * 0.10), right = W - 14, top = 36, bot = H - 28;
        const xFor = t => left + (t / total) * (right - left);
        const rows = { sender: top + (bot - top) * 0.16, channel: top + (bot - top) * 0.5, receiver: top + (bot - top) * 0.84 };
        const rowLabel = { sender: 'Sender', channel: 'Channel', receiver: 'Receiver' };
        // lane strips
        Object.keys(rows).forEach((side, i) => {
          const y = rows[side];
          g.save();
          g.fillStyle = ctx.rgba(i === 1 ? P.red : P.teal, 0.045);
          ctx.roundRect(g, left - 6, y - 16, right - left + 12, 32, 10); g.fill();
          g.strokeStyle = ctx.rgba(P.line, 0.6); g.lineWidth = 1;
          g.beginPath(); g.moveTo(left - 6, y + 16); g.lineTo(right + 6, y + 16); g.stroke();
          g.restore();
          ctx.text(g, rowLabel[side], left - 12, y, { color: P.muted, align: 'right', font: '700 9.5px ui-sans-serif, system-ui, sans-serif' });
        });
        // time grid
        const stepT = Math.max(1, Math.ceil(total / 10));
        for (let t = 0; t <= total; t += stepT) {
          const x = xFor(t);
          g.save(); g.strokeStyle = ctx.rgba(P.line, 0.5); g.lineWidth = 1; g.setLineDash([2, 4]);
          g.beginPath(); g.moveTo(x, top - 10); g.lineTo(x, bot + 12); g.stroke(); g.restore();
          ctx.text(g, 't=' + t, x, bot + 22, { color: P.muted, align: 'center', font: '600 8.5px ui-monospace, monospace' });
        }
        // dedupe events per (side,t): keep list
        const perRow = { sender: [], channel: [], receiver: [] };
        evs.forEach((ev, i) => {
          const side = rows[ev.side] != null ? ev.side : (ev.kind === 'ack-drop' || ev.kind === 'drop' ? 'channel' : 'receiver');
          perRow[side].push({ ev, i });
        });
        const R = Math.max(5, Math.min(8, W * 0.009));
        Object.keys(perRow).forEach(side => {
          const byT = {};
          perRow[side].forEach(({ ev, i }) => { (byT[ev.t] = byT[ev.t] || []).push({ ev, i }); });
          Object.keys(byT).forEach(t => {
            const arr = byT[t];
            arr.forEach(({ ev, i }, j) => {
              const x = xFor(ev.t);
              const off = arr.length > 1 ? (j - (arr.length - 1) / 2) * 9 : 0;
              const y = rows[side] + off;
              const isCur = i === curStep;
              const col = KIND_COL(ev.kind);
              g.save();
              g.fillStyle = col; g.strokeStyle = isCur ? P.ink : P.panel; g.lineWidth = isCur ? 2.5 : 1.3;
              g.beginPath(); g.arc(x, y, isCur ? R + 2.5 : R, 0, Math.PI * 2); g.fill(); g.stroke();
              g.restore();
              if (isCur) {
                g.save(); g.strokeStyle = ctx.rgba(P.orange, 0.65); g.lineWidth = 1.5; g.setLineDash([3, 3]);
                g.beginPath(); g.moveTo(x, top - 10); g.lineTo(x, bot + 12); g.stroke(); g.restore();
              }
            });
          });
        });
        // legend
        const legend = [['send', 'DATA'], ['ack', 'ACK'], ['drop', 'drop'], ['timeout', 'timeout'], ['deliver', 'deliver']];
        let lx = left;
        legend.forEach(([k, lab]) => {
          g.save(); g.fillStyle = KIND_COL(k); g.beginPath(); g.arc(lx + 4, H - 8, 3.5, 0, Math.PI * 2); g.fill(); g.restore();
          ctx.text(g, lab, lx + 11, H - 8, { color: P.muted, font: '600 9px ui-sans-serif, system-ui, sans-serif' });
          lx += 48;
        });
        ctx.text(g, r.protocolName + ' · ' + (r.dropSpec || 'no drops'), right, H - 8, { color: P.muted, align: 'right', font: '600 9px ui-monospace, monospace', maxWidth: Math.max(80, right - lx) });
      }

      function renderStep() {
        const r = result;
        const evBox = $('[data-c="event"]');
        const trace = $('[data-c="trace"]');
        if (!r || !r.ok) { evBox.textContent = ''; trace.innerHTML = ''; drawTimeline(); return; }
        const evs = r.events || [];
        const k = Math.min(curStep, evs.length - 1);
        const ev = evs[k];
        evBox.innerHTML = `<b>Event ${k + 1} / ${evs.length} · t = ${ev.t} · ${KIND_LABEL(ev.kind)}</b><br>${ctx.esc(ev.detail || '')} ${k === evs.length - 1 ? '<b style="color:var(--rr-green)">✓ Simulation finished — all frames accounted for.</b>' : ''}`;
        trace.innerHTML = evs.map((x, i) => `<div class="cn-ev${i === k ? ' cur' : ''}"><span class="cn-ev-t">t=${x.t}</span><span class="cn-ev-d"><span class="cn-ev-tag" style="color:${KIND_COL(x.kind)}">${ctx.esc(KIND_LABEL(x.kind))}</span>${ctx.esc(x.detail || '')}</span></div>`).join('');
        const cur = trace.querySelector('.cn-ev.cur');
        if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (_) {} }
        drawTimeline();
        if (k === evs.length - 1) {
          if (lastRunFromUser && lastDrop && (r.metrics.droppedFrames + r.metrics.droppedAcks) > 0) ctx.complete('control-sim');
          if (lastRunFromUser && (proto === 1 || proto === 2) && r.window >= 3) ctx.complete('control-window');
        }
      }

      function renderResult() {
        const r = result;
        const m = r && r.ok ? r.metrics : null;
        $('[data-c="stats"]').innerHTML = m ? [
          ctx.stat('Protocol', ctx.esc(r.protocolName)),
          ctx.stat('Total ticks', m.totalTicks),
          ctx.stat('Transmissions', m.transmissions),
          ctx.stat('Retransmissions', m.retransmissions, m.retransmissions > 0 ? 'warn' : ''),
          ctx.stat('Dropped DATA', m.droppedFrames, m.droppedFrames > 0 ? 'bad' : ''),
          ctx.stat('Dropped ACKs', m.droppedAcks, m.droppedAcks > 0 ? 'bad' : ''),
          ctx.stat('Timeouts', m.timeouts, m.timeouts > 0 ? 'warn' : ''),
          ctx.stat('Delivered', m.delivered + ' / ' + r.nFrames, m.delivered === r.nFrames ? 'good' : 'bad'),
          ctx.stat('Efficiency', ctx.fmt(m.efficiency * 100, 1) + '%'),
          ctx.stat('Overhead', m.overheadPct + '%'),
        ].join('') : '';
        $('[data-c="frameTable"]').innerHTML = r && r.ok && r.frames ? (r.frames.length ? ctx.table(['Frame', 'Transmissions', 'First sent', 'Delivered at', 'Delivered?', 'ACKed?'], r.frames.map(f => [
          '#' + f.frame, String(f.transmissions), 't=' + f.firstSend, f.deliveredAt != null ? 't=' + f.deliveredAt : '—',
          f.delivered ? '<span class="cn-tag exp">yes</span>' : '<span class="cn-tag">no</span>',
          f.acked ? '<span class="cn-tag exp">yes</span>' : '<span class="cn-tag">no</span>',
        ])) : '') : '';
        $('[data-c="notes"]').innerHTML = r && r.ok && r.notes ? '<b>Model notes:</b><ul class="cn-explain" style="margin-top:6px">' + r.notes.map(n => '<li>' + ctx.esc(n) + '</li>').join('') + '</ul>' : '';
      }

      function renderCompare() {
        const rows = [0, 1, 2].map(p => {
          const r = latest[p];
          if (!r) return [`<b>${protoNames[p]}</b>`, '<span style="color:var(--rr-muted)">not run yet</span>', '—', '—', '—', '—', '—', '—', '—'];
          const m = r.metrics;
          return [`<b>${protoNames[p]}</b>`, '<code>' + ctx.esc(r.dropSpec || 'clean') + '</code>', m.totalTicks, m.transmissions, m.retransmissions, (m.droppedFrames + '/' + m.droppedAcks), m.timeouts, ctx.fmt(m.efficiency * 100, 1) + '%', m.delivered + '/' + r.nFrames];
        });
        $('[data-c="cmpTable"]').innerHTML = ctx.table(['Protocol', 'Drops', 'Ticks', 'Tx', 'Retx', 'Drops hit (D/A)', 'Timeouts', 'Efficiency', 'Delivered'], rows);
      }

      function runSim(fromUser) {
        const frames = Math.round(+$('[data-c="frames"]').value), win = Math.round(+$('[data-c="window"]').value);
        const timeout = Math.round(+$('[data-c="timeout"]').value), prop = Math.round(+$('[data-c="prop"]').value);
        const drop = $('[data-c="drop"]').value.trim();
        const n = ctx.putText(drop);
        e().cn_arq_sim(proto, frames, win, timeout, prop, n);
        const r = ctx.out();
        const err = $('[data-c="err"]');
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Invalid simulation parameters.';
          result = null; $('[data-c="stats"]').innerHTML = ''; renderResult(); player.setIndex(0, true); return;
        }
        err.hidden = true; result = r; lastDrop = drop; lastRunFromUser = !!fromUser;
        latest[proto] = r; renderCompare();
        if (fromUser) {
          seenProto.add(proto);
          if (seenProto.size === 3) ctx.complete('control-compare');
        }
        renderResult();
        curStep = 0;
        player.setIndex(0, true);
      }

      $$('[data-c="protoSeg"] button').forEach(b => b.addEventListener('click', () => {
        proto = +b.dataset.proto;
        $$('[data-c="protoSeg"] button').forEach(x => x.classList.toggle('active', x === b));
        runSim(true);
      }));
      $('[data-c="run"]').addEventListener('click', () => runSim(true));
      $$('[data-c="dropPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-c="drop"]').value = b.dataset.d; runSim(true);
      }));
      ['frames', 'window', 'timeout', 'prop'].forEach(k => $('[data-c="' + k + '"]').addEventListener('change', () => runSim(true)));
      $('[data-c="drop"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runSim(true); });
      $$('[data-c="challenge"]').forEach(b => b.addEventListener('click', () => {
        proto = +b.dataset.proto;
        $$('[data-c="protoSeg"] button').forEach(x => x.classList.toggle('active', +x.dataset.proto === proto));
        $('[data-c="frames"]').value = b.dataset.frames;
        $('[data-c="window"]').value = b.dataset.window;
        $('[data-c="timeout"]').value = b.dataset.timeout;
        $('[data-c="prop"]').value = b.dataset.prop;
        $('[data-c="drop"]').value = b.dataset.drop;
        runSim(true);
        const sec = document.getElementById('cn-c-s2');
        if (sec && sec.scrollIntoView) { try { sec.scrollIntoView({ behavior: ctx.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); } catch (_) {} }
        ctx.toast('Challenge loaded — step through the events or press End');
      }));
      $('[data-c="saveExp"]').addEventListener('click', () => {
        if (!result || !result.ok) { ctx.toast('Run a simulation first'); return; }
        const m = result.metrics;
        ctx.saveExperiment(protoNames[proto] + ': ' + result.nFrames + ' frames, win ' + result.window + ', drops "' + (result.dropSpec || 'none') + '" → ' + m.totalTicks + ' ticks, ' + m.retransmissions + ' retx, ' + ctx.fmt(m.efficiency * 100, 1) + '% eff');
      });

      ctx.onRedraw(() => { drawTimeline(); });

      // initial display (silent)
      runSim(false);
    },
  });
})();
