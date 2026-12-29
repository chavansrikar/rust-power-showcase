/* ==========================================================================
   CN Lab — Module 5 (Error Detection & Correction).
   Real Rust/WASM calls: cn_parity_encode, cn_parity_check, cn_checksum,
   cn_crc, cn_hamming_encode, cn_hamming_decode, cn_error_compare.
   ========================================================================== */
(function () {
  'use strict';
  const CN = window.CNLab;
  if (!CN) return;

  CN.register('errors', {
    title: 'Error Detection & Correction',
    level: 'Intermediate',
    summary: 'Interference flips bits on real links. Add redundancy yourself: parity bits, Internet checksums, CRC polynomial division and Hamming codes — then compare what each method catches and fixes.',
    tasks: [
      { id: 'errors-parity', label: 'Encode data with a parity bit and catch a flipped bit' },
      { id: 'errors-checksum', label: 'Inject a bit flip and watch the checksum verification fail' },
      { id: 'errors-crc', label: 'Corrupt a CRC codeword, step through verification and see the non-zero remainder' },
      { id: 'errors-hamming', label: 'Correct a single-bit error with the Hamming syndrome' },
      { id: 'errors-compare', label: 'Compare all four schemes under a burst of 4+ bit errors' },
      { id: 'errors-quiz', label: 'Pass the Module 5 knowledge check' },
    ],
    quiz: [
      {
        q: 'A single even-parity bit added to a byte can…',
        options: [
          'correct any single-bit error automatically',
          'detect an odd number of flipped bits, but cannot locate the error',
          'detect and fix two-bit errors',
          'detect every possible burst error',
        ],
        answer: 1,
        why: 'Parity makes the total number of 1s even. Any odd number of flips (1, 3, 5…) breaks parity and is detected, but the receiver cannot tell which bit is wrong, and an even number of flips passes unnoticed.',
      },
      {
        q: 'What is the main weakness of the simple 16-bit Internet checksum compared with a CRC?',
        options: [
          'It takes far more header bytes than a CRC',
          'It cannot be computed in software',
          'It adds words with 1\'s-complement arithmetic and misses some patterns, such as two errors in different words that offset each other or certain reordered/byte errors',
          'It only works on binary numbers, not hex',
        ],
        answer: 2,
        why: 'The checksum sums 16-bit words using 1\'s-complement addition. Two bit flips whose place values cancel (one +, one −) leave the sum unchanged, so it fails to detect some two-bit errors. CRC\'s polynomial division over GF(2) detects all single-bit, double-bit, odd-weight and burst errors up to its degree.',
      },
      {
        q: 'In CRC, a received codeword is accepted when…',
        options: [
          'the remainder after dividing by the generator polynomial is zero',
          'the remainder equals the generator polynomial',
          'the quotient is zero',
          'the number of 1s is even',
        ],
        answer: 0,
        why: 'The sender appends a remainder so the transmitted codeword is an exact multiple of the generator polynomial. The receiver divides again: remainder 0 means no detectable error; a non-zero remainder is the syndrome that reveals corruption.',
      },
      {
        q: 'A Hamming(7,4) code has 3 parity bits. What is the minimum number of bit positions it can uniquely identify, and what does it correct?',
        options: [
          '3 positions; corrects any burst',
          '7 positions; corrects any single-bit error (but can mis-correct some two-bit errors)',
          '4 positions; corrects two errors',
          '16 positions; corrects all errors',
        ],
        answer: 1,
        why: 'With r parity bits the syndrome is an r-bit number, so r=3 checks give 2^3 = 8 patterns: 0 means no error, and 1–7 point to the erroneous bit among 7 positions. It is a single-error-correcting code; a two-bit error can produce a non-zero syndrome that points to a third, wrong bit.',
      },
    ],
    build(host, ctx) {
      const $ = s => host.querySelector(s);
      const $$ = s => Array.from(host.querySelectorAll(s));
      const e = () => ctx.wasm;

      host.innerHTML = `
        <div class="cn-stage-map">
          <a href="#cn-e-s1"><b>1</b> Parity</a>
          <a href="#cn-e-s2"><b>2</b> Checksum</a>
          <a href="#cn-e-s3"><b>3</b> CRC</a>
          <a href="#cn-e-s4"><b>4</b> Hamming</a>
          <a href="#cn-e-s5"><b>5</b> Compare</a>
        </div>

        <section class="cn-stage" id="cn-e-s1">
          <div class="cn-stage-head"><span class="cn-stage-n">1</span><h4>Parity: one extra bit</h4><small>Detect odd numbers of flips</small></div>
          <p>A <b>parity bit</b> is the simplest redundancy: append one bit so the total number of 1s is always even (or always odd). When a single bit flips anywhere on the link, the receiver counts 1s and immediately knows something went wrong. It cannot tell <i>which</i> bit — parity only detects, it does not correct.</p>
          ${ctx.note('<b>Real-world:</b> Serial links (UART), old RAM modules and SCSI buses use parity. It is cheap and catches the most common noise event (one flipped bit), but two flips in the same word cancel out and pass silently.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Parity lab <small style="font-weight:500;color:var(--rr-muted)">— encode, then click a received bit to flip it</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:1 1 100px"><span>Parity mode</span>
                <select data-e="parMode"><option value="0">Even parity</option><option value="1">Odd parity</option></select>
              </label>
              <label class="cn-field" style="flex:2 1 160px"><span>Data bits</span><input type="text" data-e="parData" value="1011" maxlength="32" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-e="parGo" style="min-height:42px">Add parity →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-e="parPreset" data-bits="1011">1011 (3 ones)</button>
              <button type="button" class="cn-btn cn-sm" data-e="parPreset" data-bits="1100">1100 (2 ones)</button>
              <button type="button" class="cn-btn cn-sm" data-e="parPreset" data-bits="1111111">1111111 (7 ones)</button>
            </div>
            <div class="cn-note bad" data-e="parErr" style="margin-top:8px" hidden></div>
            <div data-e="parOut" style="margin-top:10px"></div>
            <div class="cn-card cn-flat" data-e="parRx" style="margin-top:10px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-e-s2">
          <div class="cn-stage-head"><span class="cn-stage-n">2</span><h4>Internet checksum</h4><small>1's-complement word sums</small></div>
          <p>The Internet checksum (used by IPv4, ICMP, UDP and TCP) treats the header as a list of <b>16-bit words</b>, adds them using <b>1's-complement arithmetic</b> (end-around carry), then transmits the bitwise complement of the sum. The receiver adds all words <i>including</i> the checksum: if nothing changed the wrapped sum is <code>0xFFFF</code> and its complement is zero.</p>
          ${ctx.note('<b>Real-world:</b> The IPv4 header checksum covers only the 20+ byte IP header at every hop (the TTL changes, so it is recomputed). TCP and UDP checksums cover a pseudo-header plus payload end to end. Software computes these very fast, which is why routers use them instead of CRCs at Layer 3.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Checksum lab <small style="font-weight:500;color:var(--rr-muted)">— edit the hex words, inject an error, verify</small></h4>
            <label class="cn-field"><span>Data words (16-bit hex, space separated)</span><textarea data-e="ckWords" rows="2" spellcheck="false" autocomplete="off">4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005</textarea></label>
            <div class="cn-grid2" style="margin-top:8px">
              <label class="cn-field"><span>Corrupt word <b>index (0-based) or none</b></span>
                <select data-e="ckCorruptWord"><option value="-1">None — verify clean</option></select>
              </label>
              <label class="cn-field"><span>Flip bit <b>1–16 (1 = least significant)</b></span>
                <select data-e="ckCorruptBit"><option value="-1">None</option></select>
              </label>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-primary cn-sm" data-e="ckGo">Compute &amp; verify →</button>
              <button type="button" class="cn-btn cn-sm" data-e="ckPreset" data-w="none">Clean header</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-e="ckPreset" data-w="bit">Flip a payload bit</button>
            </div>
            <div class="cn-note bad" data-e="ckErr" style="margin-top:8px" hidden></div>
            <div data-e="ckOut" style="margin-top:10px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-e-s3">
          <div class="cn-stage-head"><span class="cn-stage-n">3</span><h4>CRC: polynomial division over GF(2)</h4><small>Step through long division</small></div>
          <p>A <b>Cyclic Redundancy Check</b> treats the bit string as a polynomial with coefficients 0 and 1. The sender appends <i>r</i> zero bits (where <i>r</i> is the degree of an agreed generator polynomial such as <code>10011</code> = x⁴ + x + 1), divides by the generator using <b>XOR</b> (no carries), and replaces the zeros with the remainder. That remainder becomes the <b>FCS</b> (Frame Check Sequence) appended to the frame.</p>
          <p>At the receiver, dividing the whole codeword by the same generator must leave remainder <b>0000</b>. Any non-zero remainder means the frame was corrupted — and usually the frame is silently dropped. Ethernet uses CRC-32, HDLC and PPP use CRC-16, and Wi-Fi uses CRC-32 in its FCS.</p>
          <div class="cn-card" style="margin-top:10px">
            <h4>CRC long-division lab <small style="font-weight:500;color:var(--rr-muted)">— generation and verification steps</small></h4>
            <div class="cn-grid2">
              <label class="cn-field"><span>Data bits <b>message</b></span><input type="text" data-e="crcData" value="1101011011" maxlength="64" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field"><span>Generator polynomial <b>1…1, degree ≥1</b></span><input type="text" data-e="crcPoly" value="10011" maxlength="24" autocomplete="off" spellcheck="false"></label>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-sm" data-e="crcPreset" data-d="1101011011" data-p="10011">Classic (CRC-4)</button>
              <button type="button" class="cn-btn cn-sm" data-e="crcPreset" data-d="101101101" data-p="1001">CRC-3</button>
              <button type="button" class="cn-btn cn-sm" data-e="crcPreset" data-d="101101" data-p="1101">Short message</button>
            </div>
            <div class="cn-row" style="margin-top:9px;align-items:flex-end">
              <label class="cn-field" style="flex:1 1 160px"><span>When verifying, corrupt bit <b>position (1-based), 0 = intact</b></span><input type="number" data-e="crcCorrupt" min="0" max="255" value="0"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-e="crcGo" style="min-height:42px">Compute CRC →</button>
              <button type="button" class="cn-btn cn-sm cn-warn" data-e="crcFlip" style="min-height:42px">Flip a bit &amp; verify</button>
            </div>
            <div class="cn-note bad" data-e="crcErr" style="margin-top:8px" hidden></div>
            <div class="cn-stats" data-e="crcStats" style="margin-top:9px"></div>
            <div class="cn-card cn-flat" style="margin-top:9px" data-e="crcGen"></div>
            <div class="cn-card cn-flat" style="margin-top:10px" data-e="crcVerify"></div>
            <div class="cn-card cn-flat" style="margin-top:9px">
              <div class="cn-lab-sub"><span class="cn-tag step">verify player</span><span style="color:var(--rr-muted)">watch the receiver divide the received codeword</span></div>
              <div data-e="crcPlayer" style="margin-top:7px"></div>
              <div class="cn-note" data-e="crcStepNote" style="margin-top:8px"></div>
            </div>
          </div>
        </section>

        <section class="cn-stage" id="cn-e-s4">
          <div class="cn-stage-head"><span class="cn-stage-n">4</span><h4>Hamming codes: locate and fix</h4><small>Single-error correction</small></div>
          <p>Hamming codes add several parity bits at positions that are <b>powers of two</b> (1, 2, 4, 8…). Each parity bit checks every position whose index has that bit set, using even parity. In <b>Hamming(7,4)</b>, 4 data bits occupy positions 3, 5, 6, 7 and 3 parity bits occupy positions 1, 2, 4, giving a 7-bit codeword.</p>
          <p>On receipt, the decoder recomputes the three checks. Reading the failing checks as a binary number gives the <b>syndrome</b>: 0 means no error; any value 1–7 points straight at the flipped bit, which the receiver simply flips back. That is <b>forward error correction</b> — the receiver repairs the data without asking for a retransmission.</p>
          ${ctx.note('<b>Real-world:</b> Hamming-style codes and their descendants protect ECC RAM, satellite and deep-space telemetry, QR codes and NAND flash storage. Hamming(7,4) was used in early computer memory; modern systems use extended Hamming or BCH/LDPC for stronger protection.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Hamming(7,4) lab <small style="font-weight:500;color:var(--rr-muted)">— encode 4 bits, flip received bits, decode</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Data bits <b>1–64 bits (Hamming(7,4) shown for 4)</b></span><input type="text" data-e="hamData" value="1011" maxlength="64" autocomplete="off" spellcheck="false"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-e="hamGo" style="min-height:42px">Encode →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:7px">
              <button type="button" class="cn-btn cn-sm" data-e="hamPreset" data-bits="1011">1011</button>
              <button type="button" class="cn-btn cn-sm" data-e="hamPreset" data-bits="0110">0110</button>
              <button type="button" class="cn-btn cn-sm" data-e="hamPreset" data-bits="11010010">8 bits (2 blocks)</button>
            </div>
            <div class="cn-note bad" data-e="hamErr" style="margin-top:8px" hidden></div>
            <div data-e="hamOut" style="margin-top:10px"></div>
            <div class="cn-card cn-flat" data-e="hamRx" style="margin-top:10px"></div>
          </div>
        </section>

        <section class="cn-stage" id="cn-e-s5">
          <div class="cn-stage-head"><span class="cn-stage-n">5</span><h4>Head to head: which scheme catches what?</h4><small>Same error, four checkers</small></div>
          <p>Nothing is magic: each scheme trades overhead for detection strength. Parity is one bit and catches single flips. The 16-bit checksum is weak against paired errors inside 16-bit words. CRC catches all single-bit errors, all double-bit errors (for a suitable polynomial), any odd number of errors and bursts shorter than its degree. Hamming does more than detect — it <b>corrects</b> one error per codeword, at the cost of several parity bits.</p>
          ${ctx.note('<b>Real-world:</b> A real stack uses them together: Ethernet CRC-32 rejects corrupted frames, IP/TCP checksums catch header and transport corruption, Wi-Fi adds FEC for noisy radio, and ECC memory corrects bit flips inside the machine.')}
          <div class="cn-card" style="margin-top:10px">
            <h4>Error-control comparison <small style="font-weight:500;color:var(--rr-muted)">— from cn_error_compare</small></h4>
            <div class="cn-row" style="align-items:flex-end">
              <label class="cn-field" style="flex:2 1 180px"><span>Data bits <b>4–64 bits</b></span><input type="text" data-e="cmpData" value="1011010011" maxlength="64" autocomplete="off" spellcheck="false"></label>
              <label class="cn-field" style="flex:1 1 100px"><span>Error start <b>1-based</b></span><input type="number" data-e="cmpPos" min="0" max="64" value="2"></label>
              <label class="cn-field" style="flex:1 1 100px"><span>Burst length <b>bits</b></span><input type="number" data-e="cmpBurst" min="1" max="64" value="1"></label>
              <button type="button" class="cn-btn cn-primary cn-sm" data-e="cmpGo" style="min-height:42px">Compare →</button>
            </div>
            <div class="cn-row cn-tight" style="margin-top:8px">
              <button type="button" class="cn-btn cn-sm" data-e="cmpPreset" data-pos="0" data-b="1">No error</button>
              <button type="button" class="cn-btn cn-sm" data-e="cmpPreset" data-pos="2" data-b="1">1-bit flip</button>
              <button type="button" class="cn-btn cn-sm" data-e="cmpPreset" data-pos="2" data-b="4">4-bit burst</button>
              <button type="button" class="cn-btn cn-sm" data-e="cmpPreset" data-pos="3" data-b="8">8-bit burst</button>
            </div>
            <div class="cn-note bad" data-e="cmpErr" style="margin-top:8px" hidden></div>
            <div data-e="cmpOut" style="margin-top:10px"></div>
          </div>
        </section>`;

      /* ============================================================== PARITY */
      const par = { mode: 0, encoded: null, received: '', toggled: new Set(), userEncoded: false };
      let parModes = { 0: false, 1: false };
      function renderParityRx() {
        const rx = $('[data-e="parRx"]');
        const r = par.check;
        if (!par.encoded || !r) { rx.innerHTML = ''; return; }
        const bits = par.received.split('');
        rx.innerHTML = `
          <div class="cn-lab-sub"><span class="cn-tag step">receiver</span><span style="color:var(--rr-muted)">click any bit below to flip it in transit</span></div>
          <div style="margin-top:8px" class="cn-bits">
            ${bits.map((b, i) => `<button type="button" class="cn-bit${b === '0' ? ' zero' : ''}${par.toggled.has(i) ? ' err' : ''}" data-parbit="${i}" aria-label="Received bit ${i + 1}: ${b}, click to flip" style="cursor:pointer;font-family:inherit;font-size:12.5px">${b}</button>`).join('')}
          </div>
          <div class="cn-chips" style="margin-top:8px">
            <span class="cn-chip">${par.toggled.size ? par.toggled.size + ' bit(s) flipped by noise' : 'no bit flipped yet'}</span>
            <span class="cn-chip">1s counted: ${r.ones} (${par.mode === 0 ? 'even' : 'odd'} parity expects ${par.mode === 0 ? 'even' : 'odd'})</span>
            <span class="cn-chip ${r.valid ? 'good' : 'bad'}">${r.valid ? '✓ parity holds' : '✗ parity broken'}</span>
          </div>
          <div class="cn-note ${r.valid ? '' : 'bad'}" style="margin-top:8px">${ctx.esc(r.note || '')}</div>
          ${par.toggled.size >= 2 ? `<div class="cn-note" style="margin-top:8px"><b>Two flips cancel out!</b> The received word still has the right parity, so parity says "valid" even though two bits are wrong. This is why parity alone is weak detection.</div>` : ''}`;
        rx.querySelectorAll('[data-parbit]').forEach(btn => btn.addEventListener('click', () => {
          const i = +btn.dataset.parbit;
          const arr = par.received.split('');
          arr[i] = arr[i] === '0' ? '1' : '0';
          par.received = arr.join('');
          if (arr[i] === par.encoded.codeword[i]) par.toggled.delete(i); else par.toggled.add(i);
          par.check = ctx.callText('cn_parity_check', par.received, par.mode);
          renderParityRx();
          if (par.toggled.size === 1 && par.check.ok && par.check.detected) ctx.complete('errors-parity');
        }));
      }
      function renderParity() {
        const out = $('[data-e="parOut"]');
        const enc = par.encoded;
        if (!enc || !enc.ok) { out.innerHTML = ''; $('[data-e="parRx"]').innerHTML = ''; return; }
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Data bits', enc.dataLen)}
            ${ctx.stat('Ones in data', enc.ones)}
            ${ctx.stat('Parity bit', enc.parityBit, 'warn')}
            ${ctx.stat('Codeword', enc.codeword.length + ' bits')}
          </div>
          <div style="margin-top:9px">
            ${ctx.bitGroup('Data', enc.data)}
            <span style="color:var(--rr-muted);padding:0 5px">+</span>
            ${ctx.bitGroup('Parity', String(enc.parityBit), { ins: [0] })}
            <span style="color:var(--rr-muted);padding:0 5px">=</span>
            ${ctx.bitGroup('Codeword sent', enc.codeword)}
          </div>
          <div class="cn-note" style="margin-top:8px">${ctx.esc(enc.explanation || '')} <b>Parity bit = ${enc.parityBit}</b> because the data has ${enc.ones} one${enc.ones === 1 ? '' : 's'} (${enc.dataLen + enc.parityBit} total after appending).</div>`;
        par.check = ctx.callText('cn_parity_check', par.received, par.mode);
        renderParityRx();
      }
      function runParity(fromUser) {
        const data = $('[data-e="parData"]').value.trim();
        par.mode = +$('[data-e="parMode"]').value;
        const err = $('[data-e="parErr"]');
        const enc = ctx.callText('cn_parity_encode', data, par.mode);
        if (!enc.ok) { err.hidden = false; err.textContent = enc.error || 'Enter binary data (0s and 1s only).'; par.encoded = null; renderParity(); return; }
        err.hidden = true; par.encoded = enc;
        par.received = enc.codeword; par.toggled = new Set();
        if (fromUser) parModes[par.mode] = true;
        renderParity();
      }
      $('[data-e="parGo"]').addEventListener('click', () => runParity(true));
      $('[data-e="parMode"]').addEventListener('change', () => runParity(true));
      $$('[data-e="parPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-e="parData"]').value = b.dataset.bits; runParity(true); }));

      /* ============================================================ CHECKSUM */
      const ck = { selectedWord: -1 };
      function hexWordsToSpaced(words) { return (words || []).map(w => w.toString(16).toUpperCase().padStart(4, '0')).join(' '); }
      function populateChecksumSelects(count) {
        const ws = $('[data-e="ckCorruptWord"]'), bs = $('[data-e="ckCorruptBit"]');
        const prevW = ws.value, prevB = bs.value;
        const n = Math.max(0, count || 0);
        ws.innerHTML = `<option value="-1">None — verify clean</option>` + Array.from({ length: Math.min(n, 20) }, (_, i) => `<option value="${i}">Word #${i + 1} (index ${i})</option>`).join('');
        bs.innerHTML = `<option value="-1">None</option>` + Array.from({ length: 16 }, (_, i) => `<option value="${i}">Bit ${i + 1} (mask 0x${(1 << i).toString(16).toUpperCase().padStart(4, '0')})</option>`).join('');
        ws.value = Array.from(ws.options).some(o => o.value === prevW) ? prevW : '-1';
        bs.value = Array.from(bs.options).some(o => o.value === prevB) ? prevB : '-1';
      }
      function renderChecksum(r, corrupt) {
        const out = $('[data-e="ckOut"]');
        const wordChips = (arr, markIdx) => '<span class="cn-bits">' + arr.map((w, i) => `<span class="cn-bit${markIdx === i ? ' err' : ''}" title="0x${w.toString(16).toUpperCase().padStart(4, '0')}">${w.toString(16).toUpperCase().padStart(4, '0')}</span>`).join('') + '</span>';
        const n = r.words.length;
        const sumHex = '0x' + r.wrappedSum.toString(16).toUpperCase().padStart(4, '0');
        const ckHex = '0x' + r.checksum.toString(16).toUpperCase().padStart(4, '0');
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Data words', r.wordCount)}
            ${ctx.stat('Wrapped sum', sumHex)}
            ${ctx.stat('Checksum sent', ckHex, 'warn')}
            ${ctx.stat('Verify sum', '0x' + r.verifyWrappedSum.toString(16).toUpperCase().padStart(4, '0'), r.valid ? 'good' : 'bad')}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            <div class="cn-lab-sub"><span class="cn-tag">data words</span>${wordChips(r.words, corrupt.word)}</div>
            <div class="cn-lab-sub" style="margin-top:7px"><span class="cn-tag exp">checksum</span><span class="cn-bit ins" style="font-family:var(--rr-font-mono)">${ckHex.slice(2)}</span><span style="color:var(--rr-muted);margin-left:6px">appended as the last word (index ${n})</span></div>
            <div class="cn-lab-sub" style="margin-top:7px"><span class="cn-tag ${r.valid ? 'demo' : 'dbg'}">received</span>${wordChips(r.received, corrupt.word)}</div>
            <div class="cn-lab-sub" style="margin-top:7px"><span class="cn-tag">verification</span>${wordChips(r.received.concat([r.checksum]), corrupt.word)}</div>
            <div class="cn-note ${r.valid ? '' : 'bad'}" style="margin-top:9px">
              <b>${r.valid ? '✓ Checksum valid' : '✗ Checksum mismatch — frame discarded'}</b><br>${ctx.esc(r.detectionNote || '')}
            </div>
            <div class="cn-note" style="margin-top:8px">
              Sum of data words = <code>0x${(r.rawSum & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}</code>${r.rawSum > 0xFFFF ? ' (carry wrapped around)' : ''} → wrapped <code>${sumHex}</code>. Complement → checksum <code>${ckHex}</code>.
              On receipt the sum of all words including checksum wrapped to <code>0x${r.verifyWrappedSum.toString(16).toUpperCase().padStart(4, '0')}</code>${r.valid ? ' — the all-ones result means no error was detected.' : ' instead of 0xFFFF, so the check fails.'}
            </div>
          </div>`;
      }
      function runChecksum(fromUser, force) {
        const wordsText = $('[data-e="ckWords"]').value.trim();
        const ws = $('[data-e="ckCorruptWord"]'), bs = $('[data-e="ckCorruptBit"]');
        const err = $('[data-e="ckErr"]');
        // populate selects based on number of words in text
        if (!ws.options.length || ws.options.length === 1) {
          const cnt = wordsText.split(/\s+/).filter(Boolean).length;
          populateChecksumSelects(cnt);
        }
        let w = force && force.word != null ? force.word : +ws.value;
        let b = force && force.bit != null ? force.bit : +bs.value;
        if (w >= 0 && b < 0) b = 0;
        if (w < 0) b = -1;
        if (force) { if (ws.querySelector(`option[value="${w}"]`)) ws.value = String(w); if (bs.querySelector(`option[value="${b}"]`)) bs.value = String(b); }
        const r = ctx.callText('cn_checksum', wordsText, w, b);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Enter valid space-separated hex words (each up to 4 hex digits).';
          $('[data-e="ckOut"]').innerHTML = ''; return;
        }
        err.hidden = true;
        // update selects option count if words changed
        const cnt = r.wordCount;
        if (ws.options.length - 1 !== cnt) populateChecksumSelects(cnt);
        if (w >= 0) ws.value = String(w);
        renderChecksum(r, { word: w });
        if (fromUser && w >= 0 && b >= 0 && r.valid === false) ctx.complete('errors-checksum');
      }
      $('[data-e="ckGo"]').addEventListener('click', () => runChecksum(true));
      $('[data-e="ckWords"]').addEventListener('input', () => {
        const cnt = $('[data-e="ckWords"]').value.trim().split(/\s+/).filter(Boolean).length;
        const cur = $('[data-e="ckCorruptWord"]').value;
        populateChecksumSelects(cnt); $('[data-e="ckCorruptWord"]').value = Array.from($('[data-e="ckCorruptWord"]').options).some(o => o.value === cur) ? cur : '-1';
      });
      $$('[data-e="ckPreset"]').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.w === 'none') {
          $('[data-e="ckWords"]').value = '4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005';
          populateChecksumSelects(10);
          $('[data-e="ckCorruptWord"]').value = '-1'; $('[data-e="ckCorruptBit"]').value = '-1';
        } else {
          $('[data-e="ckWords"]').value = '4500 003C 1C46 4000 4006 0000 0A00 0002 0A00 0005';
          populateChecksumSelects(10);
          $('[data-e="ckCorruptWord"]').value = '4'; $('[data-e="ckCorruptBit"]').value = '0';
        }
        runChecksum(true);
      }));

      /* ================================================================= CRC */
      const crc = { result: null, corruptPos: 0, step: 0, fromUser: false };
      const crcPlayerRoot = document.createElement('div');
      crcPlayerRoot.innerHTML = ctx.playerUI();
      $('[data-e="crcPlayer"]').appendChild(crcPlayerRoot);
      const crcPlayer = ctx.player(crcPlayerRoot, {
        count: () => (crc.result && crc.result.ok && crc.result.verifySteps) ? Math.max(1, crc.result.verifySteps.length) : 1,
        interval: 700,
        render(k) { crc.step = k; renderCrcVerify(); },
      });
      function renderCrc() {
        const r = crc.result;
        const stats = $('[data-e="crcStats"]'), gen = $('[data-e="crcGen"]'), ver = $('[data-e="crcVerify"]');
        if (!r || !r.ok) { stats.innerHTML = ''; gen.innerHTML = ''; ver.innerHTML = ''; $('[data-e="crcStepNote"]').textContent = ''; return; }
        stats.innerHTML = [
          ctx.stat('Degree', r.degree),
          ctx.stat('Data bits', r.nData),
          ctx.stat('Remainder / FCS', r.remainder, 'warn'),
          ctx.stat('Codeword', r.codeword.length + ' bits'),
        ].join('');
        // generation
        gen.innerHTML = `
          <div class="cn-lab-sub"><span class="cn-tag exp">sender</span><span style="color:var(--rr-muted)">append ${r.degree} zero bits, divide by ${ctx.esc(r.poly)}</span></div>
          <div style="margin-top:8px">${ctx.bitGroup('Message', r.data)} ${ctx.bitGroup('Padded (' + r.padded.length + ' bits)', r.padded, { fcs: Array.from({ length: r.degree }, (_, i) => r.nData + i) })}</div>
          <div class="cn-table-wrap" style="margin-top:8px"><table class="cn-table">
            <thead><tr><th>Step</th><th>Position</th><th>Working bits</th><th>XOR with polynomial</th><th>Result</th></tr></thead>
            <tbody>${(r.steps || []).map((s, i) => `<tr><td>${i + 1}</td><td>bit ${s.pos + 1}</td><td><code style="font-size:10.5px">${ctx.esc(s.before)}</code></td><td><code style="font-size:10.5px">${ctx.esc(s.xor)}</code></td><td><code style="font-size:10.5px">${ctx.esc(s.after)}</code></td></tr>`).join('')}</tbody>
          </table></div>
          <div class="cn-note" style="margin-top:8px"><b>Remainder = ${ctx.esc(r.remainder)}</b> → replace the ${r.degree} appended zeros with it. <b>Transmitted codeword:</b> <code>${ctx.esc(r.codeword)}</code> (${r.nData} data bits + ${r.degree}-bit FCS).</div>`;
        // verify header
        ver.innerHTML = `
          <div class="cn-lab-sub"><span class="cn-tag ${r.valid ? 'demo' : 'dbg'}">receiver</span>
            <span class="cn-chip">corrupt pos: ${r.corruptPos > 0 ? 'bit ' + r.corruptPos + ' flipped' : 'none (intact)'}</span>
            <span class="cn-chip ${r.valid ? 'good' : 'bad'}">${r.valid ? '✓ remainder 0 — accepted' : '✗ non-zero remainder — rejected'}</span>
          </div>
          <div style="margin-top:8px">${ctx.bitGroup('Received codeword', r.received, { err: r.corruptPos > 0 ? [r.corruptPos - 1] : [] })}</div>
          <div class="cn-note ${r.valid ? '' : 'bad'}" style="margin-top:8px">${ctx.esc(r.note || '')}</div>`;
        crc.step = 0;
        crcPlayer.setIndex(0, true);
      }
      function renderCrcVerify() {
        const r = crc.result;
        const note = $('[data-e="crcStepNote"]');
        if (!r || !r.ok || !r.verifySteps || !r.verifySteps.length) { note.textContent = ''; return; }
        const k = Math.min(crc.step, r.verifySteps.length - 1);
        const s = r.verifySteps[k];
        const last = k === r.verifySteps.length - 1;
        const pad = s.before.length;
        const active = []; for (let i = 0; i < pad; i++) if (s.xor[i] === '1') active.push(i);
        note.innerHTML = `<b>Verification step ${k + 1} / ${r.verifySteps.length}</b> — leading 1 at position ${s.pos + 1}, so XOR the next ${r.poly.length} bits with the polynomial.<br>
          <span style="display:inline-block;margin-top:6px">${ctx.bitGroup('Before', s.before, { cur: s.pos })}</span>
          <span style="display:inline-block;margin-top:6px">${ctx.bitGroup('XOR bits', s.xor, { ins: active })}</span>
          <span style="display:inline-block;margin-top:6px">${ctx.bitGroup('After', s.after)}</span><br>
          ${last ? (r.valid
            ? 'Final remainder is <b>0000</b> — the codeword divides evenly, so the frame is accepted.'
            : `Final remainder is <b>${ctx.esc(r.verifyRemainder)}</b> (non-zero) — the frame is rejected and would be discarded or retransmitted.`) : 'Keep stepping to finish the division.'}`;
        if (last && r.corruptPos > 0 && r.valid === false && crc.fromUser) ctx.complete('errors-crc');
      }
      function runCrc(fromUser, corruptPos) {
        const data = $('[data-e="crcData"]').value.trim();
        const poly = $('[data-e="crcPoly"]').value.trim();
        const err = $('[data-e="crcErr"]');
        const cpInput = $('[data-e="crcCorrupt"]');
        let cp = corruptPos != null ? corruptPos : Math.round(+cpInput.value || 0);
        if (cp < 0) cp = 0;
        const maxBits = data.length + Math.max(0, poly.length - 1);
        if (cp > maxBits) cp = maxBits;
        cpInput.value = String(cp);
        const r = ctx.callText('cn_crc', data + '\n' + poly, cp);
        if (!r.ok) {
          err.hidden = false; err.textContent = r.error || 'Enter binary data and a generator polynomial (both 0/1, polynomial starting and ending in 1).';
          crc.result = null; renderCrc(); crcPlayer.refresh(); return;
        }
        err.hidden = true; crc.result = r; crc.corruptPos = cp; crc.fromUser = fromUser || crc.fromUser;
        renderCrc();
        crcPlayer.refresh();
      }
      $('[data-e="crcGo"]').addEventListener('click', () => { crc.fromUser = true; runCrc(true, Math.round(+$('[data-e="crcCorrupt"]').value || 0)); });
      $('[data-e="crcFlip"]').addEventListener('click', () => {
        crc.fromUser = true;
        runCrc(true, 3);
        ctx.toast('Flipped bit 3 — step through the verification division or press End');
      });
      $$('[data-e="crcPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-e="crcData"]').value = b.dataset.d; $('[data-e="crcPoly"]').value = b.dataset.p;
        $('[data-e="crcCorrupt"]').value = '0'; crc.fromUser = false; runCrc(false, 0);
      }));

      /* ============================================================= HAMMING */
      const ham = { encoded: null, received: '', userEncode: false };
      function renderHamRx() {
        const rx = $('[data-e="hamRx"]');
        const enc = ham.encoded;
        const r = ham.decoded;
        if (!enc || !enc.ok || !r) { rx.innerHTML = ''; return; }
        const bits = ham.received.split('');
        const diffIdx = [];
        for (let i = 0; i < bits.length; i++) if (bits[i] !== enc.codeword[i]) diffIdx.push(i);
        const single = diffIdx.length === 1;
        const dataPosSet = new Set(enc.dataPositions.map(p => p - 1));
        rx.innerHTML = `
          <div class="cn-lab-sub"><span class="cn-tag step">receiver</span><span style="color:var(--rr-muted)">click any received bit to flip it (try one flip, then a second flip)</span></div>
          <div style="margin-top:8px" class="cn-bits">
            ${bits.map((b, i) => `<button type="button" class="cn-bit${b === '0' ? ' zero' : ''}${diffIdx.includes(i) ? ' err' : ''}${dataPosSet.has(i) ? ' flag' : ''}" data-hambit="${i}" aria-label="Received bit ${i + 1}: ${b}, click to flip" style="cursor:pointer;font-family:inherit;font-size:12.5px">${b}</button>`).join('')}
          </div>
          <div class="cn-chips" style="margin-top:8px">
            <span class="cn-chip">1-based positions: ${bits.map((_, i) => i + 1).join(' ')}</span>
            <span class="cn-chip ${diffIdx.length === 0 ? 'good' : 'warn'}">${diffIdx.length} bit(s) differ from sent codeword</span>
            <span class="cn-chip ${r.errorFound ? 'bad' : 'good'}">syndrome ${r.syndrome} (binary ${r.syndrome.toString(2).padStart(r.parityCount, '0')})</span>
          </div>
          ${ctx.table(['Check', 'Parity position', 'XOR of covered bits', 'Result'], (r.parityChecks || []).map(c => [
            'k=' + c.check, 'bit ' + c.parityPos, String(c.xor), c.ok ? '<span style="color:var(--rr-green)">✓ even</span>' : '<span style="color:var(--rr-red)">✗ odd</span>',
          ]))}
          <div class="cn-stats" style="margin-top:9px">
            ${ctx.stat('Syndrome', r.syndrome, r.errorFound ? 'bad' : 'good')}
            ${ctx.stat('Error position', r.errorFound ? 'bit ' + r.errorPos : 'none')}
            ${ctx.stat('Corrected codeword', r.corrected ? r.corrected.length + ' bits' : '—')}
            ${ctx.stat('Decoded data', r.data || '—')}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            ${ctx.bitGroup('Received', r.received, { err: diffIdx, fcs: r.errorFound ? [r.errorPos - 1] : [] })}
            <div style="height:7px"></div>
            ${ctx.bitGroup('Corrected', r.corrected, { fcs: r.errorFound ? [r.errorPos - 1] : [] })}
            <div style="height:7px"></div>
            ${ctx.bitGroup('Decoded data', r.data)}
          </div>
          <div class="cn-note ${diffIdx.length === 0 ? '' : (single ? 'good' : 'warn')}" style="margin-top:8px">
            ${single
              ? `<b>✓ Single-bit error corrected:</b> syndrome ${r.syndrome} points at bit ${r.errorPos}; flipping it restores the original codeword and data <b>${ctx.esc(r.data)}</b>.`
              : diffIdx.length === 0
                ? `No bits flipped. Codeword is intact (syndrome 0) and decodes to <b>${ctx.esc(r.data)}</b>. Now click one bit to inject a single-bit error.`
                : `<b>⚠ ${diffIdx.length} bits were flipped.</b> ${r.errorFound ? `The decoder blindly trusts syndrome ${r.syndrome} and flipped bit ${r.errorPos}, which is not one of the corrupted bits — the data now decodes to <b>${ctx.esc(r.data)}</b> instead of <b>${ctx.esc(enc.data)}</b>.` : 'Syndrome 0 — the two errors cancelled and the decoder did not notice.'} Hamming(7,4) is a <b>single-error-correcting</b> code: with 2 errors it can silently miscorrect.`
            }
          </div>`;
        rx.querySelectorAll('[data-hambit]').forEach(btn => btn.addEventListener('click', () => {
          const i = +btn.dataset.hambit;
          const arr = ham.received.split('');
          arr[i] = arr[i] === '0' ? '1' : '0';
          ham.received = arr.join('');
          ham.decoded = ctx.callText('cn_hamming_decode', ham.received);
          if (!ham.decoded.ok) { $('[data-e="hamErr"]').hidden = false; $('[data-e="hamErr"]').textContent = ham.decoded.error || 'Decode failed'; return; }
          renderHamRx();
          const diff = [];
          for (let k = 0; k < ham.received.length; k++) if (ham.received[k] !== enc.codeword[k]) diff.push(k);
          if (diff.length === 1 && ham.decoded.syndrome > 0 && ham.decoded.corrected === enc.codeword && ham.decoded.data === enc.data) {
            ctx.complete('errors-hamming');
          }
        }));
      }
      function runHamming(fromUser) {
        const data = $('[data-e="hamData"]').value.trim();
        const err = $('[data-e="hamErr"]'), out = $('[data-e="hamOut"]');
        const enc = ctx.callText('cn_hamming_encode', data);
        if (!enc.ok) { err.hidden = false; err.textContent = enc.error || 'Enter 1–64 data bits (0s and 1s).'; ham.encoded = null; $('[data-e="hamRx"]').innerHTML = ''; out.innerHTML = ''; return; }
        err.hidden = true; ham.encoded = enc; ham.received = enc.codeword; ham.userEncode = ham.userEncode || fromUser;
        ham.decoded = ctx.callText('cn_hamming_decode', ham.received);
        const positions = [];
        for (let i = 0; i < enc.totalBits; i++) positions.push(i + 1);
        const covered = p => enc.parityBits.find(pb => pb.pos === p);
        const covText = p => { const c = covered(p + 1); return c ? `covers bits ${c.covers.join(', ')}` : 'data bit at position ' + (p + 1); };
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Data bits', enc.nData)}
            ${ctx.stat('Parity bits', enc.parityCount)}
            ${ctx.stat('Codeword length', enc.totalBits + ' bits')}
            ${ctx.stat('Codeword', enc.codeword)}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            <div class="cn-lab-sub"><span class="cn-tag exp">sent codeword</span>${ctx.bitGroup('Positions 1…' + enc.totalBits, enc.codeword, { fcs: enc.parityPositions.map(p => p - 1) })}</div>
            <div class="cn-note" style="margin-top:8px"><span style="color:var(--rr-violet);font-weight:700">Purple</span> = parity bits at positions ${enc.parityPositions.join(', ')} · plain = data bits at positions ${enc.dataPositions.join(', ')}. ${ctx.esc(enc.explanation || '')}</div>
            ${ctx.table(['Position', 'Role', 'Bit value', 'Covers / checked positions'], positions.map(p => {
              const isP = enc.parityPositions.includes(p);
              const c = covered(p);
              return ['#' + p, isP ? '<b style="color:var(--rr-violet)">parity</b>' : 'data', enc.codeword[p - 1], c ? c.covers.join(', ') : covText(p - 1)];
            }))}
          </div>`;
        renderHamRx();
      }
      $('[data-e="hamGo"]').addEventListener('click', () => runHamming(true));
      $('[data-e="hamData"]').addEventListener('keydown', ev => { if (ev.key === 'Enter') runHamming(true); });
      $$('[data-e="hamPreset"]').forEach(b => b.addEventListener('click', () => { $('[data-e="hamData"]').value = b.dataset.bits; runHamming(true); }));

      /* ============================================================== COMPARE */
      function renderCompare(r, pos, burst) {
        const out = $('[data-e="cmpOut"]');
        const res = r.results || {};
        const rows = [
          ['Parity', res.parity],
          ['Internet checksum', res.checksum],
          ['CRC', res.crc],
          ['Hamming(7,4)', res.hamming],
        ];
        const errSet = new Set();
        if (pos > 0) for (let i = pos - 1; i < Math.min(r.dataLen, pos - 1 + burst); i++) errSet.add(i);
        const label = { parity: 'Parity', checksum: 'Checksum', crc: 'CRC', hamming: 'Hamming' };
        const keyMap = { Parity: 'parity', 'Internet checksum': 'checksum', CRC: 'crc', 'Hamming(7,4)': 'hamming' };
        out.innerHTML = `
          <div class="cn-stats">
            ${ctx.stat('Data', r.dataLen + ' bits')}
            ${ctx.stat('Error start', pos > 0 ? 'bit ' + pos : 'none')}
            ${ctx.stat('Burst', pos > 0 ? burst + ' bit(s)' : '—')}
            ${ctx.stat('Bits flipped', errSet.size)}
          </div>
          <div class="cn-card cn-flat" style="margin-top:9px">
            ${ctx.bitGroup('Original data', r.data)}
            <div style="height:8px"></div>
            ${ctx.bitGroup('Received (corrupted)', r.corrupted, { err: Array.from(errSet) })}
            <div class="cn-note" style="margin-top:8px">${ctx.esc(r.summary || '')}</div>
          </div>
          <div class="cn-table-wrap" style="margin-top:9px"><table class="cn-table">
            <thead><tr><th>Scheme</th><th>Overhead</th><th>Detected?</th><th>Corrected?</th><th>What the receiver sees</th></tr></thead>
            <tbody>${rows.map(row => {
              const k = keyMap[row[0]]; const rr = res[k] || {};
              const det = rr.detected ? '<span class="cn-tag exp">yes</span>' : '<span class="cn-tag">no</span>';
              let corr = '—';
              if (k === 'hamming') corr = rr.correctedBlocks ? `${rr.correctedBlocks}/${rr.totalBlocks} block${rr.totalBlocks === 1 ? '' : 's'}` : 'no';
              else corr = rr.corrected ? 'yes' : 'no';
              return `<tr><td><b>${row[0]}</b></td><td>${rr.overheadPct != null ? '+' + rr.overheadPct + '%' : '—'}</td><td>${det}</td><td>${corr}</td><td>${ctx.esc(rr.note || '')}</td></tr>`;
            }).join('')}</tbody>
          </table></div>
          <div class="cn-note" style="margin-top:8px">
            ${pos > 0 && burst >= 4
              ? '<b>Experiment insight:</b> a burst of four or more flipped bits defeats single-bit parity. Hamming(7,4) only corrects one bit per 7-bit block, so multi-bit bursts overwhelm it too (it may even miscorrect). The 16-bit checksum often catches bursts, but CRC is specifically designed for them — any burst shorter than the polynomial degree is guaranteed to be detected.'
              : 'Try a 4-bit or 8-bit burst (or toggle "No error") and compare which schemes still detect the corruption.'}
          </div>`;
      }
      function runCompare(fromUser) {
        const data = $('[data-e="cmpData"]').value.trim();
        const pos = Math.round(+$('[data-e="cmpPos"]').value || 0);
        const burst = Math.round(+$('[data-e="cmpBurst"]').value || 1);
        const err = $('[data-e="cmpErr"]');
        const r = ctx.callText('cn_error_compare', data, pos, burst);
        if (!r.ok) { err.hidden = false; err.textContent = r.error || 'Invalid data, position or burst length.'; $('[data-e="cmpOut"]').innerHTML = ''; return; }
        err.hidden = true;
        renderCompare(r, pos, burst);
        if (fromUser && r.errorPos > 0 && r.burstLen >= 4) ctx.complete('errors-compare');
      }
      $('[data-e="cmpGo"]').addEventListener('click', () => runCompare(true));
      $$('[data-e="cmpPreset"]').forEach(b => b.addEventListener('click', () => {
        $('[data-e="cmpPos"]').value = b.dataset.pos; $('[data-e="cmpBurst"]').value = b.dataset.b;
        runCompare(true);
      }));

      ctx.onRedraw(() => {});

      /* initial (silent) runs */
      runParity(false);
      runChecksum(false);
      runCrc(false, 0);
      runHamming(false);
      runCompare(false);
    },
  });
})();
