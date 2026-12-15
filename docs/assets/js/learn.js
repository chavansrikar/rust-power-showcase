/* RustRush 2.0 — Learn Rust
   A self-contained, dependency-free interactive course. The 3D scene is optional:
   every lesson, control and quiz remains fully usable if WebGL or a CDN fails. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const track = $('lessonTrack');
  const panel = $('lessonPanel');
  const progressText = $('learnProgressText');
  const progressBar = $('learnProgressBar');
  const quizApp = $('quizApp');
  if (!track || !panel) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const award = (n, label, key) => { try { if (typeof window.awardXP === 'function') window.awardXP(n, label, key); } catch (_) {} };

  const LESSONS = [
    {
      kicker: 'CHAPTER 01 · THE FOUNDATION',
      title: 'What is Rust, and why trust it?',
      lead: 'Rust is a systems programming language: the speed of C++ with a compiler that refuses to let whole classes of bugs through.',
      body: '<p>It gives you direct control of memory, but tracks every value with rules called <b>ownership</b>. There is no garbage collector. Instead, the compiler proves that memory is used safely before the program runs.</p><p>That is the trust model: not “Rust programmers never make mistakes”, but “the dangerous mistakes cannot silently ship”.</p>',
      analogy: '<b>The building inspector analogy.</b> Rust inspects the wiring before the building opens. Other languages sometimes wait for the fire.',
      code: 'fn main() {\n    let language = String::from("Rust");\n    println!("{language} is fast and safe.");\n}',
      takeaway: '<b>Remember this:</b> Rust moves the safety check from runtime to compile time. The cost is up-front thinking; the reward is software that fails less.'
    },
    {
      kicker: 'CHAPTER 02 · OWNERSHIP',
      title: 'One owner. One job.',
      lead: 'Every value has exactly one owner. When ownership moves, the old name stops being valid — and the compiler tells you immediately.',
      body: '<p>For a <code>String</code>, assignment moves the value instead of copying its heap buffer. This prevents two owners from freeing the same memory twice.</p><p>Types that are cheap to copy, such as integers and booleans, implement <code>Copy</code>. A <code>String</code> does not: moving it is explicit, fast, and safe.</p>',
      analogy: '<b>The house-key analogy.</b> There is one set of keys. Handing them to someone else means you no longer have them. You can duplicate the address, not the house.',
      code: 'let a = String::from("Ferris");\nlet b = a;          // ownership moves to b\nprintln!("{a}");    // compile error: use after move',
      takeaway: '<b>Remember this:</b> a move is not a copy. The old binding is invalid, so use-after-free is stopped at compile time.'
    },
    {
      kicker: 'CHAPTER 03 · BORROWING',
      title: 'Borrow without stealing.',
      lead: 'A reference lets you use a value without taking ownership. The rule is simple: many readers, or one writer — never both at the same time.',
      body: '<p>Shared references (<code>&amp;T</code>) are read-only. A mutable reference (<code>&amp;mut T</code>) is exclusive. The compiler tracks these borrows and rejects a change while a reader still needs the old value.</p><p>Borrows end when they are last used, not necessarily at the end of the function. That is why a short mutable borrow can be perfectly fine.</p>',
      analogy: '<b>The library-book analogy.</b> Many people can read the same book at once. If someone is editing it, everyone else must wait — otherwise the pages they read could change underneath them.',
      code: 'let mut data = vec![1, 2, 3];\nlet first = &data[0];\ndata.push(4);       // error: data is still borrowed\nprintln!("{first}");\n\n// fix: end the borrow before mutating\ndata.push(4);\nlet first = &data[0];\nprintln!("{first}");',
      takeaway: '<b>Remember this:</b> aliasing and mutation cannot overlap. That one rule removes data races and iterator invalidation.'
    },
    {
      kicker: 'CHAPTER 04 · DETERMINISTIC CLEANUP',
      title: 'Drop, not pause.',
      lead: 'Rust has no garbage collector, so it never pauses your program to hunt for unused memory. Values are cleaned up when their owner goes out of scope.',
      body: '<p>This pattern is called <b>RAII</b>: resource acquisition is initialization. The same mechanism closes files, releases locks and frees heap memory — deterministically.</p><p>Zero-cost abstractions mean the compiler can optimise high-level code into the same machine instructions you would write by hand. You pay only for what you use.</p>',
      analogy: '<b>The lights-off analogy.</b> When you leave the room, you switch off the light. You do not wait for a cleaner to walk through the building and find every empty room.',
      code: '{\n    let owned = String::from("memory");\n    println!("{owned}");\n} // owned dropped here — immediately, deterministically',
      takeaway: '<b>Remember this:</b> no GC means no surprise pauses. Predictable cleanup is why Rust fits games, trading systems and edge networks.'
    },
    {
      kicker: 'CHAPTER 05 · ERRORS AS VALUES',
      title: 'Failure is not an exception.',
      lead: 'Rust makes failure part of the return type. Option handles absence; Result handles recoverable errors. Neither is a hidden null or an untyped exception.',
      body: '<p><code>Option&lt;T&gt;</code> is either <code>Some(value)</code> or <code>None</code>. <code>Result&lt;T, E&gt;</code> is either <code>Ok(value)</code> or <code>Err(error)</code>. The compiler makes you handle the empty or failed path before using the value.</p><p>For errors you cannot recover from, <code>panic!</code> stops the thread. For everything else, the <code>?</code> operator propagates an error to the caller explicitly.</p>',
      analogy: '<b>The return-receipt analogy.</b> A transaction does not silently fail. It hands you a receipt marked success or failure — and you must read it.',
      code: 'fn parse_age(s: &str) -> Result<u8, std::num::ParseIntError> {\n    s.parse::<u8>()\n}\n\nlet age = match parse_age("42") {\n    Ok(n) => n,\n    Err(_) => 0,\n};',
      takeaway: '<b>Remember this:</b> errors are values, not control-flow surprises. The compiler cannot forget a <code>None</code> or an <code>Err</code>.'
    },
    {
      kicker: 'CHAPTER 06 · FEARLESS CONCURRENCY',
      title: 'Threads without the knife fight.',
      lead: 'Shared, mutable state is where data races live. Rust’s ownership rules extend across threads, so the compiler blocks unsafe sharing before it runs.',
      body: '<p>Shared references are read-only; mutable references are exclusive. Types that are safe to send between threads implement <code>Send</code>; types safe to share implement <code>Sync</code>. The compiler checks both.</p><p>Channels, locks and scoped threads let you build concurrency without turning every race into a production mystery. “Fearless” does not mean magic — it means the compiler has your back.</p>',
      analogy: '<b>The traffic-law analogy.</b> Many cars share the road safely because the lanes and signals are enforced. Rust enforces the lanes between threads.',
      code: 'use std::thread;\n\nlet data = vec![1, 2, 3];\nthread::scope(|s| {\n    s.spawn(|| println!("{data:?}"));\n}); // safe: shared read-only data',
      takeaway: '<b>Remember this:</b> Rust does not make concurrency trivial. It makes the dangerous mistakes visible at compile time.'
    }
  ];

  let current = 0;
  let seen = new Set();
  try {
    const saved = parseInt(localStorage.getItem('rust-lessons-v1') || '0', 10);
    if (saved >= 0 && saved < LESSONS.length) current = saved;
  } catch (_) {}

  function renderLesson(index, focus = false) {
    current = Math.max(0, Math.min(LESSONS.length - 1, index));
    const lesson = LESSONS[current];
    track.querySelectorAll('.lesson-tab').forEach(btn => {
      const on = Number(btn.dataset.lesson) === current;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
    });
    const actions = current === 1 || current === 2
      ? '<a class="btn btn-ghost" href="#ownershipLab">Try the ownership lab ↓</a>'
      : '<a class="btn btn-ghost" href="#lab">See this in the Live Lab</a>';
    panel.innerHTML = `
      <p class="lesson-kicker">${lesson.kicker}</p>
      <h3>${lesson.title}</h3>
      <p class="lesson-lead">${lesson.lead}</p>
      ${lesson.body}
      <div class="lesson-analogy"><span aria-hidden="true">💡</span><div>${lesson.analogy}</div></div>
      <pre class="lesson-code"><code>${escapeHtml(lesson.code)}</code></pre>
      <div class="lesson-takeaway">${lesson.takeaway}</div>
      <div class="lesson-actions">
        <a class="btn btn-primary" href="#docs">Read the official book <span class="btn-arrow">→</span></a>
        ${actions}
      </div>`;
    if (progressText) progressText.textContent = `Chapter ${current + 1} of ${LESSONS.length}`;
    if (progressBar) {
      progressBar.style.width = `${((current + 1) / LESSONS.length) * 100}%`;
      const bar = progressBar.parentElement;
      if (bar) bar.setAttribute('aria-valuenow', String(current + 1));
    }
    try { localStorage.setItem('rust-lessons-v1', String(current)); } catch (_) {}
    if (!seen.has(current)) {
      seen.add(current);
      award(5, 'Read chapter ' + (current + 1), 'learn-chapter-' + current);
    }
    if (focus) panel.focus({ preventScroll: true });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  track.addEventListener('click', e => {
    const btn = e.target.closest('.lesson-tab');
    if (!btn) return;
    renderLesson(Number(btn.dataset.lesson), true);
  });
  track.addEventListener('keydown', e => {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    let next = current;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (current + 1) % LESSONS.length;
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = (current - 1 + LESSONS.length) % LESSONS.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = LESSONS.length - 1;
    renderLesson(next);
    const target = track.querySelector(`.lesson-tab[data-lesson="${next}"]`);
    if (target) target.focus();
  });

  renderLesson(current);

  /* ---------- ownership playground ---------- */
  const own = {
    owner: 'a',
    shared: 0,
    mutable: false,
    dropped: false,
    error: false
  };
  const slotA = $('slotA'), slotB = $('slotB'), ownLog = $('ownLog'), ownCode = $('ownCode');
  const stageTitle = $('ownStageTitle'), stageSub = $('ownStageSub');

  const initialOwnershipMessage = '<b>State:</b> <code>a</code> owns the value. Nothing has been copied; one owner, one responsibility.';
  const resetOwnershipMessage = '<b>State:</b> <code>a</code> owns the value. One owner, one responsibility.';

  function paintOwnership(message = initialOwnershipMessage, isError = false) {
    if (slotA && slotB) {
      const aHas = own.owner === 'a' && !own.dropped;
      const bHas = own.owner === 'b' && !own.dropped;
      slotA.classList.toggle('empty', !aHas);
      slotA.classList.toggle('moved', bHas);
      slotA.classList.toggle('error', isError && own.owner === 'a');
      slotB.classList.toggle('empty', !bHas);
      slotB.classList.toggle('moved', bHas);
      slotA.querySelector('b').textContent = aHas ? 'Ferris' : '—';
      slotA.querySelector('small').textContent = aHas ? (own.mutable ? 'mutably borrowed' : own.shared ? `${own.shared} shared borrow${own.shared > 1 ? 's' : ''}` : 'owner') : (bHas ? 'moved away' : 'empty');
      slotB.querySelector('b').textContent = bHas ? 'Ferris' : '—';
      slotB.querySelector('small').textContent = bHas ? 'new owner' : 'empty';
    }
    if (ownLog) {
      ownLog.classList.toggle('error', isError);
      ownLog.innerHTML = message;
    }
    if (ownCode) {
      ownCode.textContent = own.dropped
        ? '// The owner left scope.\n// Rust dropped the value immediately.\n// No garbage collector, no pause.'
        : own.owner === 'b'
          ? 'let a = String::from("Ferris");\nlet b = a; // moved: a is no longer valid\nprintln!("{b}"); // only b may be used'
          : own.mutable
            ? 'let mut a = String::from("Ferris");\nlet r = &mut a; // one exclusive borrow\nr.push_str(" 🦀");'
            : own.shared
              ? 'let a = String::from("Ferris");\nlet r1 = &a; // shared read-only borrow\nlet r2 = &a; // many readers are allowed'
              : 'let a = String::from("Ferris");\nlet b = a; // ownership moves to b';
    }
    if (stageTitle && stageSub) {
      if (isError) { stageTitle.textContent = 'Compile error'; stageSub.textContent = 'The borrow checker stopped an unsafe access.'; }
      else if (own.dropped) { stageTitle.textContent = 'Dropped'; stageSub.textContent = 'Memory is freed deterministically.'; }
      else if (own.owner === 'b') { stageTitle.textContent = 'Moved'; stageSub.textContent = 'One owner. The old binding is invalid.'; }
      else if (own.mutable) { stageTitle.textContent = 'Exclusive borrow'; stageSub.textContent = 'One writer; no readers.'; }
      else if (own.shared) { stageTitle.textContent = 'Shared borrow'; stageSub.textContent = 'Many readers; no writer.'; }
      else { stageTitle.textContent = 'One owner'; stageSub.textContent = 'The value lives in slot a.'; }
    }
    try {
      window.dispatchEvent(new CustomEvent('rustrush:ownership', {
        detail: {
          step: isError ? 'conflict' : own.dropped ? 'drop' : own.owner === 'b' ? 'move' : own.mutable ? 'mut' : own.shared ? 'borrow' : 'own',
          state: { ...own }
        }
      }));
    } catch (_) {}
  }

  function resetOwnership(announce = true) {
    own.owner = 'a'; own.shared = 0; own.mutable = false; own.dropped = false; own.error = false;
    paintOwnership(announce ? resetOwnershipMessage : initialOwnershipMessage);
  }
  function borrowBlocked() {
    own.error = true;
    paintOwnership('<b>Compile error:</b> cannot borrow <code>a</code> as mutable because it is also borrowed as immutable. Readers must finish first.', true);
    setTimeout(() => { own.error = false; }, 900);
  }

  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  bind('ownMove', () => {
    if (own.dropped) { paintOwnership('<b>Compile error:</b> <code>a</code> was dropped; there is no value to move.', true); return; }
    if (own.shared || own.mutable) { paintOwnership('<b>Compile error:</b> cannot move out of <code>a</code> while it is borrowed. Release the borrow first.', true); return; }
    own.owner = 'b'; own.shared = 0; own.mutable = false;
    paintOwnership('<b>Moved.</b> <code>b</code> now owns the value. Using <code>a</code> here would be a compile error: value moved.');
  });
  bind('ownBorrow', () => {
    if (own.dropped) { paintOwnership('<b>Compile error:</b> the value was dropped; there is nothing to borrow.', true); return; }
    if (own.mutable) { paintOwnership('<b>Compile error:</b> cannot borrow <code>a</code> as immutable while a mutable borrow exists.', true); return; }
    if (own.shared >= 2) { paintOwnership('<b>Borrowed twice.</b> That is allowed: many readers can share the same immutable value. No writer is active.', false); return; }
    own.shared += 1;
    paintOwnership('<b>Shared borrow.</b> <code>&amp;a</code> is read-only. Any number of readers may coexist; no writer may run at the same time.');
  });
  bind('ownMut', () => {
    if (own.dropped) { paintOwnership('<b>Compile error:</b> the value was dropped; there is nothing to borrow.', true); return; }
    if (own.shared) { borrowBlocked(); return; }
    if (own.mutable) { paintOwnership('<b>Already exclusive.</b> One <code>&amp;mut</code> is the limit; create a second after the first ends.', false); return; }
    own.mutable = true;
    paintOwnership('<b>Exclusive borrow.</b> <code>&amp;mut a</code> can change the value, but no reader or second writer may coexist.');
  });
  bind('ownConflict', () => {
    own.shared = Math.max(own.shared, 1);
    own.mutable = false;
    borrowBlocked();
  });
  bind('ownDrop', () => {
    if (own.shared || own.mutable) { paintOwnership('<b>Compile error:</b> cannot drop <code>a</code> while it is borrowed. The reader could still use it.', true); return; }
    own.dropped = true; own.owner = null; own.shared = 0; own.mutable = false;
    paintOwnership('<b>Dropped.</b> The owner left scope. Rust ran the destructor immediately — deterministic cleanup, no GC pause.');
  });
  bind('ownReset', () => resetOwnership(true));
  resetOwnership(false);

  /* ---------- quiz ---------- */
  const QUESTIONS = [
    { q: 'What does Rust guarantee at compile time?', options: ['Memory safety without a garbage collector', 'Every runtime error is impossible', 'The program will always be faster than C++', 'Network requests cannot fail'], answer: 0, why: 'Rust’s ownership and borrowing rules prevent whole classes of memory bugs before the program runs. It does not eliminate logic errors or network failures.' },
    { q: 'After `let b = a;` where `a` is a String, what happens?', options: ['The String is copied and both names stay valid', 'Ownership moves to b; using a is a compile error', 'a is deleted at runtime', 'The String becomes immutable'], answer: 1, why: 'A String owns a heap buffer. Assignment moves ownership to b; using a afterwards would risk a double free, so the compiler rejects it.' },
    { q: 'Which borrow is allowed at the same time as one `&mut data`?', options: ['Any number of `&data` readers', 'One more `&mut data` writer', 'No other borrow — mutable access is exclusive', 'Only a `&mut` inside a loop'], answer: 2, why: 'A mutable reference is exclusive. While it lives, no other shared or mutable reference to the same value may exist.' },
    { q: 'Why does Rust not need a garbage collector for ordinary ownership?', options: ['It leaks all memory', 'It uses a background thread to scan the heap', 'Values are dropped deterministically when their owner leaves scope', 'The operating system frees every allocation'], answer: 2, why: 'Rust ties cleanup to scope. When the owner is dropped, its destructor runs immediately. That is deterministic resource management.' },
    { q: 'Which Rust type represents “a value may be missing” without null?', options: ['Option<T>', 'Null<T>', 'Maybe<T>', 'Void<T>'], answer: 0, why: 'Option<T> is Some(T) or None. The compiler forces you to handle both cases; there is no nullable reference by default.' },
    { q: 'What is `Result<T, E>` designed for?', options: ['Recoverable errors the caller can handle', 'Stopping the whole process on every error', 'Only parsing numbers', 'Replacing all types with strings'], answer: 0, why: 'Result makes failure explicit in the type. The caller can match Ok and Err, propagate with ?, or handle the error deliberately.' },
    { q: 'Why does Rust make data races hard to write?', options: ['Threads are not allowed in Rust', 'Shared references are read-only and mutable references are exclusive; Send/Sync are checked', 'It serialises every thread automatically', 'It pauses the program before every read'], answer: 1, why: 'The same aliasing XOR mutation rule applies across threads. The compiler checks Send and Sync, blocking unsafe sharing before runtime.' },
    { q: 'What happens when an owning value leaves scope?', options: ['It stays in memory until a GC runs', 'Rust asks the OS to scan for it', 'Its destructor runs and its resources are released', 'It is copied into a global variable'], answer: 2, why: 'Drop runs at the end of the owner’s scope. File handles close, locks release and heap buffers free — immediately and predictably.' }
  ];
  let qi = 0, score = 0, answered = false;
  let best = 0, awarded = false;
  try { best = parseInt(localStorage.getItem('rust-quiz-best-v1') || '0', 10) || 0; awarded = localStorage.getItem('rust-quiz-awarded-v1') === '1'; } catch (_) {}

  function renderQuiz() {
    if (!quizApp) return;
    const q = QUESTIONS[qi];
    if (!q) {
      const passed = score >= 6;
      const pct = Math.round(score / QUESTIONS.length * 100);
      const isBest = score > best;
      if (isBest) {
        best = score;
        try { localStorage.setItem('rust-quiz-best-v1', String(best)); } catch (_) {}
      }
      if (passed && !awarded) {
        awarded = true;
        try { localStorage.setItem('rust-quiz-awarded-v1', '1'); } catch (_) {}
        award(25, 'Passed the Rust trust quiz', 'learn-quiz');
        window.dispatchEvent(new CustomEvent('rustrush:quiz-pass', { detail: { score, best } }));
      }
      quizApp.innerHTML = `
        <div class="quiz-result" role="status">
          <h4>${passed ? 'You can trust your instincts.' : 'Almost. The compiler is patient.'}</h4>
          <p>You scored <b>${score} / ${QUESTIONS.length}</b> (${pct}%). ${passed ? 'That is a passing signal — you understand ownership, borrowing and deterministic cleanup.' : 'Revisit chapters 2–4, then try again. Reading the error is half the skill.'}</p>
          <p class="muted">Best score on this device: ${best} / ${QUESTIONS.length}${awarded ? ' · quiz XP earned' : ''}</p>
          <div class="row"><button id="quizRetry">↺ Try again</button><a class="btn btn-ghost" href="#ownershipLab">Practice ownership</a><a class="btn btn-ghost" href="#lab">Open the Live Lab</a></div>
        </div>`;
      const meter = $('quizScore'); if (meter) meter.textContent = String(score);
      const count = $('quizCount'); if (count) count.textContent = `Question ${QUESTIONS.length} / ${QUESTIONS.length}`;
      const retry = $('quizRetry'); if (retry) retry.addEventListener('click', () => { qi = 0; score = 0; answered = false; renderQuiz(); });
      return;
    }
    quizApp.innerHTML = `
      <p class="quiz-q">${qi + 1}. ${q.q}</p>
      <div class="quiz-options" role="group" aria-label="Answer choices">
        ${q.options.map((opt, i) => `<button class="quiz-opt" data-opt="${i}">${opt}</button>`).join('')}
      </div>
      <p class="quiz-feedback" id="quizFeedback" aria-live="polite">Choose the answer you believe is correct.</p>
      <div class="quiz-footer"><span class="muted">Best on this device: ${best} / ${QUESTIONS.length}</span><button id="quizNext" disabled>Next question →</button></div>`;
    const meter = $('quizScore'); if (meter) meter.textContent = String(score);
    const count = $('quizCount'); if (count) count.textContent = `Question ${qi + 1} / ${QUESTIONS.length}`;
    quizApp.querySelectorAll('.quiz-opt').forEach(btn => btn.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const chosen = Number(btn.dataset.opt);
      const ok = chosen === q.answer;
      if (ok) score++;
      quizApp.querySelectorAll('.quiz-opt').forEach((b, i) => {
        b.disabled = true;
        if (i === q.answer) b.classList.add('correct');
        else if (i === chosen) b.classList.add('wrong');
      });
      const fb = $('quizFeedback');
      if (fb) fb.innerHTML = `<b>${ok ? 'Correct.' : 'Not quite.'}</b> ${q.why}`;
      const next = $('quizNext'); if (next) next.disabled = false;
      const meter2 = $('quizScore'); if (meter2) meter2.textContent = String(score);
    }));
    const next = $('quizNext');
    if (next) next.addEventListener('click', () => { qi++; answered = false; renderQuiz(); });
  }
  renderQuiz();

  /* expose a tiny, testable surface for the 3D scene and future lessons */
  window.RustLearn = {
    chapter: () => current,
    openChapter: i => renderLesson(i, true),
    ownershipState: () => ({ ...own }),
    resetOwnership: () => resetOwnership(true),
    quiz: () => ({ index: qi, score, best })
  };
})();
