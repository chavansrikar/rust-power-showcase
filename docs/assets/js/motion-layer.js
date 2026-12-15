/* RustRush 2.0 — Motion layer
   Progressive enhancement only: content is visible if this file or its CDN fails.
   Libraries: Motion 15 (global Motion), canvas-confetti (global confetti), anime.js remains for existing micro-interactions. */
(() => {
  'use strict';
  const root = document.documentElement;
  root.classList.add('rr-js');
  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedQuery.matches;
  if (reduced) root.classList.add('rr-reduced');

  const hasMotion = !!(window.Motion && window.Motion.animate && window.Motion.inView);
  const $ = id => document.getElementById(id);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }

  /* ---------- confetti / celebration (centralised, reduced-motion safe) ---------- */
  function celebrate(kind = 'small') {
    if (reduced || typeof window.confetti !== 'function') return;
    const colors = ['#FF5A1F', '#FF8A4F', '#FFC29E', '#C2410C', '#7A2A0C'];
    if (kind === 'level') {
      const burst = (x) => window.confetti({
        particleCount: 70,
        spread: 62,
        startVelocity: 42,
        origin: { x, y: .72 },
        colors,
        scalar: .9,
        disableForReducedMotion: true,
        zIndex: 9999
      });
      burst(.16);
      setTimeout(() => burst(.84), 160);
      setTimeout(() => window.confetti({ particleCount: 45, spread: 110, origin: { x: .5, y: .45 }, colors, scalar: .7, disableForReducedMotion: true, zIndex: 9999 }), 330);
    } else {
      window.confetti({ particleCount: 28, spread: 48, startVelocity: 26, origin: { x: .5, y: .68 }, colors, scalar: .72, disableForReducedMotion: true, zIndex: 9999 });
    }
  }
  window.celebrate = celebrate;

  /* ---------- animated counters (IntersectionObserver + rAF, no library dependency) ---------- */
  const counters = $$('[data-count]').filter(el => el.dataset.count !== '');
  if (counters.length && !reduced) {
    const easeOut = t => 1 - Math.pow(1 - t, 3);
    const animateCount = el => {
      if (el.dataset.counted === '1') return;
      el.dataset.counted = '1';
      const target = Number(el.dataset.count);
      if (!Number.isFinite(target)) return;
      /* Hold briefly so count-ups are visible after the strip's entrance. */
      const start = performance.now() + 360;
      const duration = 1100;
      const tick = now => {
        const p = Math.max(0, Math.min(1, (now - start) / duration));
        el.textContent = String(Math.round(target * easeOut(p)));
        if (p < 1) requestAnimationFrame(tick);
        else el.textContent = String(target);
      };
      requestAnimationFrame(tick);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        entries.forEach(en => { if (en.isIntersecting) { animateCount(en.target); io.unobserve(en.target); } });
      }, { threshold: .4 });
      counters.forEach(el => io.observe(el));
    } else counters.forEach(animateCount);
  }

  /* ---------- reveal on first view (Motion inView, content visible by default) ---------- */
  if (hasMotion && !reduced) {
    const revealTargets = $$('[data-reveal], .section-head, .learn-hero, .lesson-shell, .ownership-lab, .quiz-shell, .live-demo, .manifesto, .statband, .trust-card');
    revealTargets.forEach(el => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(24px)';
      el.style.willChange = 'transform, opacity';
    });
    Motion.inView(revealTargets, (el, entry) => {
      if (!entry.isIntersecting || reduced) return;
      if (el.dataset.revealed === '1') return;
      el.dataset.revealed = '1';
      Motion.animate(el, { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] }, {
        duration: .68,
        delay: Math.min(.2, (revealTargets.indexOf(el) % 6) * .04),
        easing: [.22, 1, .36, 1]
      }).finished.then(() => { el.style.willChange = ''; });
    }, { amount: .12 });
  }

  /* ---------- capability filter (instant, keyboard friendly) ---------- */
  const chips = $$('.filterChip[data-filter]');
  const capCards = $$('#capGrid .cap-card');
  if (chips.length && capCards.length) {
    const applyFilter = (filter, chip) => {
      chips.forEach(c => { c.classList.toggle('active', c === chip); c.setAttribute('aria-pressed', String(c === chip)); });
      capCards.forEach(card => {
        const show = filter === 'all' || card.dataset.cat === filter;
        card.classList.toggle('is-hidden', !show);
        if (show) {
          card.classList.remove('is-filtering');
          void card.offsetWidth;
          if (!reduced) card.classList.add('is-filtering');
        }
      });
    };
    chips.forEach(chip => chip.addEventListener('click', () => applyFilter(chip.dataset.filter || 'all', chip)));
  }

  /* ---------- spotlight on capability cards (fine pointers only) ---------- */
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('.cap-card').forEach(card => {
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
      }, { passive: true });
    });
  }

  /* ---------- view entrance: light touch, only direct hero/section heads ---------- */
  let viewAnimating = false;
  function animateView() {
    if (!hasMotion || reduced || viewAnimating) return;
    const active = document.querySelector('.view.active');
    if (!active) return;
    const targets = $$('.section-head, .learn-hero, .docs-intro, .ownership-copy, .demo-copy, .view.active > section > h2', active).slice(0, 8);
    if (!targets.length) return;
    viewAnimating = true;
    Motion.animate(targets, { opacity: [0, 1], transform: ['translateY(10px)', 'translateY(0px)'] }, {
      duration: .48, delay: Motion.stagger(.04), easing: [.22, 1, .36, 1]
    }).finished.then(() => { viewAnimating = false; });
  }
  window.addEventListener('rustrush:view', animateView);
  window.addEventListener('rustrush:view', () => {
    const active = document.querySelector('.view.active');
    if (active && active.id === 'view-learn') {
      // ensure the progress panel is visible even if the browser restores a stale scroll position
      setTimeout(() => { const el = document.querySelector('.learn-hero'); if (el) el.scrollIntoView({ block: 'nearest' }); }, 60);
    }
  });

  /* ---------- ticker pause/play control (WCAG 2.2.2) ---------- */
  const ticker = document.querySelector('.dash-ticker');
  const tickerToggle = ticker && ticker.querySelector('.dash-ticker-toggle');
  if (ticker && tickerToggle) {
    tickerToggle.addEventListener('click', () => {
      const paused = ticker.classList.toggle('is-paused');
      tickerToggle.setAttribute('aria-pressed', String(paused));
      tickerToggle.textContent = paused ? '▶' : '❚❚';
      tickerToggle.setAttribute('aria-label', paused ? 'Play highlights ticker' : 'Pause highlights ticker');
      tickerToggle.title = paused ? 'Play highlights' : 'Pause highlights';
    });
  }

  /* ---------- dashboard ambient motion: pause when off-screen or tab hidden ---------- */
  const dashStrip = document.querySelector('.dash-strip');
  if (dashStrip) {
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        entries.forEach(en => { dashStrip.dataset.animIdle = en.isIntersecting ? '0' : '1'; });
      }, { rootMargin: '80px' }).observe(dashStrip);
    }
    const syncHidden = () => { document.body.dataset.docHidden = document.hidden ? '1' : '0'; };
    document.addEventListener('visibilitychange', syncHidden);
    syncHidden();
  }

  /* ---------- XP celebration (level-up confetti; ordinary XP stays quiet) ---------- */
  window.addEventListener('rustrush:xp', e => {
    const d = e.detail || {};
    if (d.levelUp) {
      celebrate('level');
      toast('Level up: ' + (d.level || 'Rustacean') + ' — keep going.');
    }
  });
  window.addEventListener('rustrush:quiz-pass', () => celebrate('small'));

  /* ---------- theme meta colour ---------- */
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const syncTheme = night => { if (themeMeta) themeMeta.setAttribute('content', night ? '#08111F' : '#FFF7EE'); };
  window.addEventListener('rustrush:theme', e => syncTheme(!!(e.detail && e.detail.night)));
  syncTheme(document.body.classList.contains('night'));

  /* ---------- reduce-motion live update ---------- */
  const onReduce = e => {
    reduced = e.matches;
    root.classList.toggle('rr-reduced', reduced);
    if (reduced) {
      $$('[data-reveal], .section-head, .learn-hero, .lesson-shell, .ownership-lab, .quiz-shell, .live-demo, .manifesto, .statband, .trust-card').forEach(el => {
        el.style.opacity = '';
        el.style.transform = '';
        el.style.willChange = '';
      });
    }
  };
  if (reducedQuery.addEventListener) reducedQuery.addEventListener('change', onReduce);

  window.RustMotion = { celebrate, reduced: () => reduced, hasMotion };
})();
