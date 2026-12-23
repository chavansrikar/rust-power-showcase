/* RustRush 2.0 — ACE Engineering College, Ghatkesar · Stylized 3D Campus + Student Complete Guide
   ----------------------------------------------------------------------------------------------
   Rebuilt from frame-by-frame study of public ACE Ghatkesar campus-tour videos (see the
   Student Complete Guide sources panel). This is a STYLIZED illustration, not an official
   campus map and not a surveyed scale model.

   In the scene (approx. layout, gate at the south end, north = academic core):
   - Ochre gate wall with blue ACE crest, cream canopy bridge, red-brick pillars, slatted red
     gates, security cabin, yellow bus bay with buses and a blue service truck
   - Straight palm-lined avenue with dashed centre line, blue banners and direction boards
   - "I ❤ ACE" lawn, central garden, canteen with blue awnings + food stalls, sports zone
     (painted basketball court with chain-link fence, green cricket nets, open gym)
   - Academic Block 1 "Mallikarjuna" (red brick + blue glass, cream bands, external stairs)
   - Academic Block 2 (yellow/cream U-block, maroon columns, white railings, green courtyard)
   - Academic Block 3 (cream labs block with blue window bands)
   - Central Library (red brick + white bands + blue glass, exterior steps)
   - Auditorium (mustard stone with dark-green slit windows, sweeping white curved roof)
   - Boys Hostel + Mess and Girls Hostel (yellow/beige, balconies, roof tanks)
   - Perimeter wall, hedges, instanced rain trees, royal palms, flowers, lamps, clouds, stars

   Camera & guide
   - Enter campus glide, Complete overview + slow orbit, 12 landmark viewpoints
   - Student Complete Guide with clickable cards, detail panel, prev/next guided tour
   - Projected HTML labels, day/night themes, reduced-motion static frames, WebGL fallback

   Efficiency
   - Lazy: waits for the Home view + an IntersectionObserver hit near the stage before importing
     Three.js; the guide UI works even when WebGL is unavailable.
   - Static geometry merged per material; trees/palms/flowers/lamps instanced; all signage on one
     canvas atlas (single draw call); facade detail baked into small tiling textures.
   - ACES filmic tone mapping + EffectComposer grade pass (split toning, contrast, saturation,
     vignette) with a custom MSAA HalfFloat render target.
   - rAF runs only while a tween, orbit, cloud drift or drag inertia is active; shadow map is
     rendered once per theme; DPR is capped and steps down if frames run slow.
*/
(async () => {
  'use strict';
  const stage = document.getElementById('campusStage');
  const canvas = document.getElementById('campusCanvas');
  if (!stage || !canvas) return;

  const fallback = document.getElementById('campusFallback');
  const statusEl = document.getElementById('campusStatus');
  const enteringEl = document.getElementById('campusEntering');
  const enterBarEl = document.getElementById('campusEnterBar');
  const loadingEl = document.getElementById('campusLoading');
  const labelsLayer = document.getElementById('campusLabels');
  const enterBtn = document.getElementById('campusEnter');
  const overviewBtn = document.getElementById('campusOverview');
  const orbitBtn = document.getElementById('campusOrbit');
  const labelsBtn = document.getElementById('campusLabelsToggle');
  const viewsEl = document.getElementById('campusViews');
  const guideEl = document.getElementById('campusGuide');
  const guideListEl = document.getElementById('campusGuideList');
  const guideDetailEl = document.getElementById('campusGuideDetail');
  const guideTourBtn = document.getElementById('campusGuideTour');
  const guidePrevBtn = document.getElementById('campusGuidePrev');
  const guideNextBtn = document.getElementById('campusGuideNext');
  const guideProgressEl = document.getElementById('campusGuideProgress');

  const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let reduced = !!reduceQuery.matches;
  let lost = false;
  let running = false;
  let raf = 0;
  let lastTs = 0;
  let viewActive = !document.body.dataset.view || document.body.dataset.view === 'home';
  let stageNear = false;
  let booted = false;

  /* =====================================================================
     STUDENT COMPLETE GUIDE DATA (also drives viewpoints, labels, chips)
     ===================================================================== */
  const STOPS = [
    {
      id: 'gate', name: 'Main Gate', short: 'Entrance · ochre wall & canopy',
      what: 'The ochre entrance wall with the blue ACE crest and lettering, a cream canopy bridge, red-brick pillars with white bands, slatted red gate leaves and a small security cabin.',
      students: 'First checkpoint for ID checks, visitor entries and day-scholar buses. It is the natural meeting point if your group splits up.',
      tip: 'Keep your ID card handy and note the gate timings. Buses board from the bus bay just inside, to the left.',
      nearby: ['iloveace', 'busbay', 'canteen'],
      pos: [0, 8.8, 100], tgt: [0, 6.8, 64], fov: 42, label: [0, 12.4, 64]
    },
    {
      id: 'iloveace', name: 'I ❤ ACE Lawn', short: 'Photo lawn · inside the gate',
      what: 'A landscaped lawn just inside the gate with the big “I ❤ ACE” letters, low hedges, flower beds and palms.',
      students: 'The favourite first-day, farewell and convocation photo spot — and an easy landmark to orient yourself when you walk in.',
      tip: 'The letters photograph best from the avenue side in the evening light.',
      nearby: ['gate', 'sports', 'canteen'],
      pos: [14, 6.2, 60.5], tgt: [25, 2.1, 51], fov: 48, label: [25, 5.6, 51]
    },
    {
      id: 'sports', name: 'Sports & Games Zone', short: 'Basketball · cricket nets · gym',
      what: 'A painted red-and-blue basketball court behind a green chain-link fence, green-framed cricket nets on red earth, open-gym bars and a large ground.',
      students: 'Evening practice, inter-branch matches and informal games between periods.',
      tip: 'Courts are busiest after the last period; carry your own gear and a water bottle.',
      nearby: ['iloveace', 'auditorium', 'busbay'],
      pos: [30, 16, 69], tgt: [56, 3, 42], fov: 48, label: [53, 11.5, 43]
    },
    {
      id: 'canteen', name: 'Canteen & Food Court', short: 'Snacks · meals · outdoor seating',
      what: 'A low cream canteen with blue awnings, a wooden snack counter, juice and snack stalls and shaded outdoor seating.',
      students: 'Lunch break, chai and quick snacks between classes or labs.',
      tip: 'The rush peaks right after bells; carry a water bottle and keep small change handy.',
      nearby: ['gate', 'library', 'block2'],
      pos: [-33, 9, 51], tgt: [-47, 3.8, 37], fov: 46, label: [-46, 8.4, 34]
    },
    {
      id: 'library', name: 'Central Library', short: 'Reading halls · book stacks',
      what: 'A red-brick, white and blue-glass building with exterior steps, reading tables and grey-green book stacks inside.',
      students: 'Textbooks, reference reading and quiet study time, especially around internals and semester exams.',
      tip: 'Carry your ID; check the current opening hours and borrowing rules on the notice board.',
      nearby: ['block2', 'canteen', 'block1'],
      pos: [-4, 15, 38], tgt: [-44, 7, 14], fov: 46, label: [-44, 17.2, 14]
    },
    {
      id: 'block1', name: 'Academic Block 1 · Mallikarjuna', short: 'Flagship academic block',
      what: 'The five-storey red-brick and blue-glass flagship block with cream floor bands, a palm-lined forecourt, “MALLIKARJUNA” roof sign and an external staircase.',
      students: 'Core theory classes, tutorials and department offices — most morning sessions start here.',
      tip: 'Room numbers are posted at the portico; the external stairs are the quickest way up at change of period.',
      nearby: ['library', 'block2', 'block3'],
      pos: [2, 13, 2], tgt: [0, 12, -42], fov: 46, label: [0, 28.4, -44]
    },
    {
      id: 'block2', name: 'Academic Block 2', short: 'Courtyard classrooms',
      what: 'A yellow-cream U-shaped block with maroon columns, white railings and a green courtyard with palms and benches.',
      students: 'Classrooms and faculty rooms arranged around the courtyard across the wings.',
      tip: 'The courtyard is a shaded shortcut between the east and west wings.',
      nearby: ['library', 'block1', 'canteen'],
      pos: [-19, 25, 5], tgt: [-50, 8, -25], fov: 46, label: [-49, 20.2, -33]
    },
    {
      id: 'block3', name: 'Academic Block 3 · Labs', short: 'Engineering & computer labs',
      what: 'A cream laboratory block with blue window bands, teal accents and covered access from the avenue side.',
      students: 'Computer labs, workshop spaces and specialised engineering laboratories.',
      tip: 'Lab sessions usually need closed shoes and a lab coat; check the lab notice board for batch lists.',
      nearby: ['block1', 'block2', 'auditorium'],
      pos: [18, 17, 8], tgt: [48, 8, -27], fov: 48, label: [49, 19.4, -30]
    },
    {
      id: 'auditorium', name: 'Auditorium', short: 'Events · lectures · fests',
      what: 'A golden mustard stone-clad hall with narrow dark-green slit windows, wooden double doors, wide white-and-black steps and a sweeping white curved roof.',
      students: 'Guest lectures, inductions, cultural nights and college fests.',
      tip: 'Big events fill up early; the wide steps are a handy place to meet before the doors open.',
      nearby: ['block3', 'girlshostel', 'sports'],
      pos: [33, 15, 47], tgt: [50, 8.5, 14], fov: 48, label: [50, 18.4, 14]
    },
    {
      id: 'boyshostel', name: 'Boys Hostel & Mess', short: 'Residence · dining hall',
      what: 'A four-storey yellow-beige block with balconies, roof water tanks and the attached mess hall.',
      students: 'Hostel residents live here; the mess hall serves shared meals for boarders.',
      tip: 'Visitor rules, entry timings and mess timings change — confirm current details at the warden’s office.',
      nearby: ['block2', 'block3', 'library'],
      pos: [-69, 16, -45], tgt: [-50, 8, -63], fov: 46, label: [-50, 17.4, -62]
    },
    {
      id: 'girlshostel', name: 'Girls Hostel', short: 'Residence · north-east side',
      what: 'A cream-yellow four-storey hostel block on the north-east side among trees, with balconies and roof water tanks.',
      students: 'Hostel residents and their registered visitors.',
      tip: 'Entry timings and visitor rules are strict — always check with the warden in advance.',
      nearby: ['auditorium', 'block3', 'boyshostel'],
      pos: [69, 16, -45], tgt: [50, 8, -63], fov: 46, label: [51, 17.4, -62]
    },
    {
      id: 'busbay', name: 'Bus Bay & Transport', short: 'College buses · service bay',
      what: 'A yard just inside the gate on the left with a row of yellow college buses and a blue service vehicle.',
      students: 'Day scholars board route buses here in the morning and evening.',
      tip: 'Note your route number and be at the bay on time; departure timings often shift on exam days.',
      nearby: ['gate', 'canteen', 'sports'],
      pos: [-16, 11, 60], tgt: [-46, 3, 51], fov: 48, label: [-48, 8.2, 54]
    }
  ];
  const STOP_BY_ID = {};
  STOPS.forEach((s, i) => { s.index = i; STOP_BY_ID[s.id] = s; });

  /* ---------- guide state + UI (built before any 3D/network work) ---------- */
  let guideSelected = null;
  let tourOn = false;
  const chipEls = new Map();
  const cardEls = new Map();

  function buildGuideUI() {
    if (viewsEl) {
      for (const s of STOPS) {
        const b = document.createElement('button');
        b.className = 'secondary campusChip';
        b.type = 'button';
        b.dataset.campusView = s.id;
        b.setAttribute('aria-pressed', 'false');
        b.textContent = s.name.replace(' · Mallikarjuna', ' (Mallikarjuna)').replace(' · Labs', ' Labs');
        b.addEventListener('click', () => goToStop(s.id));
        viewsEl.appendChild(b);
        chipEls.set(s.id, b);
      }
    }
    if (guideListEl) {
      for (const s of STOPS) {
        const b = document.createElement('button');
        b.className = 'campusGuideCard';
        b.type = 'button';
        b.dataset.guideStop = s.id;
        b.setAttribute('aria-pressed', 'false');
        b.innerHTML = '<span class="campusCardNum">' + String(s.index + 1).padStart(2, '0') + '</span>' +
          '<span class="campusCardText"><b>' + s.name + '</b><small>' + s.short + '</small></span>';
        b.addEventListener('click', () => goToStop(s.id));
        guideListEl.appendChild(b);
        cardEls.set(s.id, b);
      }
    }
    if (guideTourBtn) guideTourBtn.addEventListener('click', () => { if (tourOn) stopTour(); else startTour(); });
    if (guidePrevBtn) guidePrevBtn.addEventListener('click', prevStop);
    if (guideNextBtn) guideNextBtn.addEventListener('click', nextStop);
    if (guideEl) {
      guideEl.addEventListener('click', e => {
        const fly = e.target.closest && e.target.closest('[data-guide-fly]');
        if (fly) { goToStop(fly.getAttribute('data-guide-fly')); return; }
        const near = e.target.closest && e.target.closest('[data-guide-nearby]');
        if (near) goToStop(near.getAttribute('data-guide-nearby'));
      });
    }
    renderGuide();
  }

  function detailHTML(s) {
    const nearby = s.nearby.map(id => STOP_BY_ID[id]).filter(Boolean)
      .map(n => '<button class="campusNearbyChip" type="button" data-guide-nearby="' + n.id + '">' + n.name + '</button>').join('');
    const canFly = booted && !lost;
    const hint = lost ? '3D unavailable here — reading guide only' : 'Camera flies to this stop';
    return '<div class="campusDetailTag">Stop ' + String(s.index + 1).padStart(2, '0') + ' of ' + STOPS.length + '</div>' +
      '<h4>' + s.name + '</h4>' +
      '<p class="campusDetailTagline">' + s.short + '</p>' +
      '<dl class="campusDetailRows">' +
        '<div class="campusDetailRow"><dt>What it is</dt><dd>' + s.what + '</dd></div>' +
        '<div class="campusDetailRow"><dt>For students</dt><dd>' + s.students + '</dd></div>' +
        '<div class="campusDetailRow"><dt>Good to know</dt><dd>' + s.tip + '</dd></div>' +
        '<div class="campusDetailRow"><dt>Nearby</dt><dd><div class="campusDetailNearby">' + nearby + '</div></dd></div>' +
      '</dl>' +
      '<div class="campusDetailActions">' +
        '<button class="secondary campusBtn' + (canFly ? '' : '') + '" type="button" data-guide-fly="' + s.id + '"' + (canFly ? '' : ' disabled') + '>🎥 Show in 3D</button>' +
        '<span class="campusDetailHint">' + hint + '</span>' +
      '</div>';
  }

  function renderGuide() {
    const s = guideSelected ? STOP_BY_ID[guideSelected] : null;
    chipEls.forEach((el, id) => {
      const on = guideSelected === id;
      el.classList.toggle('active', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    cardEls.forEach((el, id) => {
      const on = guideSelected === id;
      el.classList.toggle('active', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (guideTourBtn) {
      guideTourBtn.classList.toggle('active', tourOn);
      guideTourBtn.setAttribute('aria-pressed', tourOn ? 'true' : 'false');
      guideTourBtn.textContent = tourOn ? '■ Stop tour' : '▶ Start guided tour';
    }
    if (guideProgressEl) {
      guideProgressEl.textContent = s
        ? 'Stop ' + (s.index + 1) + ' of ' + STOPS.length + ' · ' + (tourOn ? 'guided tour' : s.name)
        : 'Overview · ' + STOPS.length + ' stops';
    }
    if (guideDetailEl) {
      if (s) {
        guideDetailEl.innerHTML = detailHTML(s);
      } else {
        guideDetailEl.innerHTML = '<div class="campusDetailTag">Campus overview</div>' +
          '<h4>Start at the gate, finish at the bus bay.</h4>' +
          '<p class="campusDetailTagline">The guided tour walks all 12 stops in a sensible order: gate → I ❤ ACE lawn → sports → canteen → library → Academic Block 1 → Block 2 → Block 3 → auditorium → Boys Hostel → Girls Hostel → bus bay.</p>' +
          '<p class="campusDetailEmpty">Pick any card to read <b>what it is</b>, <b>what it is used for</b> and a <b>good-to-know</b> tip, then press <b>Show in 3D</b> (or just tap the card) to fly the camera there. The guide keeps working even if 3D is unavailable on your device.</p>';
      }
    }
  }

  function goToStop(id, opts) {
    opts = opts || {};
    const s = STOP_BY_ID[id];
    if (!s) return;
    if (!opts.fromTour) tourOn = false;
    guideSelected = id;
    renderGuide();
    if (booted && !lost) {
      showView(id);
    } else if (lost) {
      setStatus('3D unavailable here · guide is open at ' + s.name);
    } else {
      setStatus('Guide: ' + s.name + ' · 3D is still loading');
    }
  }
  function startTour() {
    tourOn = true;
    guideSelected = STOPS[0].id;
    renderGuide();
    if (booted && !lost) showView(STOPS[0].id);
    else if (lost) setStatus('3D unavailable here · guided tour in reading mode (stop 1 of ' + STOPS.length + ')');
  }
  function stopTour() {
    tourOn = false;
    renderGuide();
    if (booted && !lost && guideSelected) setStatus(STOP_BY_ID[guideSelected].name + ' viewpoint · drag to look around');
  }
  function stepStop(delta) {
    let idx = guideSelected ? STOP_BY_ID[guideSelected].index : (delta > 0 ? -1 : 0);
    idx = (idx + delta + STOPS.length) % STOPS.length;
    goToStop(STOPS[idx].id, { fromTour: tourOn });
  }
  function nextStop() { stepStop(1); }
  function prevStop() { stepStop(-1); }

  buildGuideUI();
  let viewBtns = Array.from(document.querySelectorAll('[data-campus-view]'));

  /* ---------- status + early API stub ---------- */
  const setStatus = text => { if (statusEl) statusEl.textContent = text; };

  function stubAPI(isLost) {
    return {
      ready: false,
      lost: !!isLost,
      enter() {}, overview() {}, setOrbit() {}, setLabels() {},
      showView: id => goToStop(id),
      selectStop: id => goToStop(id),
      nextStop, prevStop, startTour, stopTour,
      viewpoints: STOPS.map(s => s.id),
      landmarks: STOPS.map(s => s.name),
      stops: STOPS.map(s => ({ id: s.id, name: s.name, short: s.short })),
      getState() {
        return {
          ready: false, lost: !!isLost, reduced, viewActive, stageNear, booted: false,
          guideSelected, tourActive: tourOn, stopCount: STOPS.length
        };
      }
    };
  }
  window.RustCampus = stubAPI(false);

  function fail(why) {
    lost = true;
    stopLoop();
    stage.classList.add('no-webgl');
    if (fallback) fallback.hidden = false;
    if (loadingEl) loadingEl.hidden = true;
    if (enteringEl) enteringEl.hidden = true;
    setStatus('3D needs WebGL — the Student Complete Guide still works below');
    renderGuide();
    console.warn('[campus]', why);
    window.RustCampus = stubAPI(true);
  }

  /* ---------- wait for the Home view, then for the stage to approach the viewport ---------- */
  if (!viewActive) {
    await new Promise(resolve => {
      const onView = e => {
        if (e.detail && e.detail.name === 'home') {
          window.removeEventListener('rustrush:view', onView);
          viewActive = true;
          resolve();
        }
      };
      window.addEventListener('rustrush:view', onView);
    });
  }
  if ('IntersectionObserver' in window) {
    await new Promise(resolve => {
      const io = new IntersectionObserver(entries => {
        const en = entries[0];
        if (en && en.isIntersecting) {
          stageNear = true;
          io.disconnect();
          resolve();
        }
      }, { rootMargin: '260px 0px', threshold: 0.01 });
      io.observe(stage);
    });
  } else {
    stageNear = true;
  }

  let THREE, OrbitControls, mergeGeometries, EffectComposer = null, RenderPass = null, ShaderPass = null, OutputPass = null;
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    ({ mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js'));
  } catch (err) {
    fail('Three.js could not load');
    return;
  }
  try {
    ({ EffectComposer } = await import('three/addons/postprocessing/EffectComposer.js'));
    ({ RenderPass } = await import('three/addons/postprocessing/RenderPass.js'));
    ({ ShaderPass } = await import('three/addons/postprocessing/ShaderPass.js'));
    ({ OutputPass } = await import('three/addons/postprocessing/OutputPass.js'));
  } catch (err) {
    EffectComposer = null;
  }

  const smallScreen = window.innerWidth < 700;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    fail('WebGL is unavailable');
    return;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('WebGL context lost'); });

  renderer.setClearColor(0xa9d0ee, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;

  let night = document.body.classList.contains('night');
  let autoOrbit = false;
  let labelsOn = true;
  let mode = 'outside';       // outside | enter | overview | viewpoint | explore | entered
  let activeView = '';
  let tween = null;
  let interacting = false;
  let clock = 0;
  let stats = { drawCalls: 0, triangles: 0 };
  let composer = null, gradePass = null;
  let baseDpr = 1, dprCap = smallScreen ? 1.35 : 1.6, dpr = 1;
  let slowFrames = 0, frameSamples = 0, frameAccum = 0;

  /* ---------- seeded RNG ---------- */
  let seed = 20261223;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rr = (a, b) => a + rnd() * (b - a);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  /* =====================================================================
     PROCEDURAL TEXTURES (small tiling canvases; detail baked into maps)
     ===================================================================== */
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  function canvasTex(w, h, draw, opts) {
    opts = opts || {};
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  }
  function speckle(g, w, h, colors, count, minR, maxR, alpha) {
    let s = 911;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      g.fillStyle = colors[Math.floor(r() * colors.length)];
      const rad = minR + r() * (maxR - minR);
      g.globalAlpha = (alpha || 0.35) * (0.5 + r() * 0.7);
      g.beginPath();
      g.arc(r() * w, r() * h, rad, 0, 6.283);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  const texGrass = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5f8a3e'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#537c33', '#6f9a46', '#4c7530', '#7aa552'], 850, 1, 4, 0.35);
  });
  const texLawn = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#6fa346'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 6;
    for (let x = 0; x < w; x += 18) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    speckle(g, w, h, ['#7cb14f', '#63943d'], 260, 1, 3, 0.3);
  });
  const texEarth = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a95d3d'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#93502f', '#ba6c49', '#c47c58', '#8a482b'], 700, 1, 5, 0.35);
  });
  const texRoad = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4d50'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#55595c', '#404346', '#606468'], 900, 1, 2.4, 0.28);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(40, 0); g.lineTo(60, 120); g.lineTo(52, 256); g.stroke();
    g.beginPath(); g.moveTo(200, 10); g.lineTo(180, 140); g.stroke();
  });
  const texFoot = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a85a45'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8b4636'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 21) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      const off = ((y / 21) % 2) * 21;
      for (let x = off; x <= w; x += 42) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 21); g.stroke(); }
    }
    speckle(g, w, h, ['#b96c54', '#964c3a', '#c07860'], 320, 1, 4, 0.22);
  });
  const texStone = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c8c2b4'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    speckle(g, w, h, ['#d2cdc0', '#b8b2a4'], 120, 1, 4, 0.25);
  });

  /* facades (each tile = one bay × one floor; tile sizes in metres) */
  const TILES = {
    brickGlass: [4, 4.2], block2: [4.5, 4], block3: [4, 3.9],
    library: [4, 4.3], auditorium: [2.6, 5], hostel: [4.2, 3.6], canteen: [4, 4.4]
  };
  const texBrickGlass = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9a3a2b'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 1;
    for (let y = 0; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    speckle(g, w, h, ['#a84734', '#8d3124', '#b35440'], 220, 2, 7, 0.25);
    g.fillStyle = '#ead9b3'; g.fillRect(0, h - 24, w, 24);
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, h - 29, w, 5);
    const gx = 42, gy = 28, gw = w - 84, gh = h - 88;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#63a3cf'); grd.addColorStop(0.45, '#3574a4'); grd.addColorStop(1, '#1d4a72');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#efe6d2'; g.lineWidth = 7; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 4; g.beginPath();
    g.moveTo(w / 2, gy); g.lineTo(w / 2, gy + gh);
    g.moveTo(gx, gy + gh * 0.42); g.lineTo(gx + gw, gy + gh * 0.42); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath(); g.moveTo(gx + 10, gy + gh); g.lineTo(gx + 54, gy); g.lineTo(gx + 84, gy); g.lineTo(gx + 40, gy + gh); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(gx - 4, gy + gh + 4, gw + 8, 6);
  });
  const texBlock2 = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e3c476'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#ecd08a', '#d6b564'], 160, 2, 6, 0.2);
    g.fillStyle = '#74302c'; g.fillRect(0, 0, 34, h);
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(30, 0, 4, h);
    g.fillStyle = '#f1ead8'; g.fillRect(0, 0, w, 12);
    g.fillStyle = '#f1ead8'; g.fillRect(0, h - 46, w, 46);
    g.strokeStyle = '#b8a98a'; g.lineWidth = 3;
    for (let x = 46; x < w; x += 18) { g.beginPath(); g.moveTo(x, h - 44); g.lineTo(x, h - 4); g.stroke(); }
    g.fillStyle = '#f1ead8'; g.fillRect(0, h - 48, w, 5);
    const gx = 66, gy = 36, gw = w - 100, gh = h - 124;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#456a86'); grd.addColorStop(1, '#263f55');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f4efe2'; g.lineWidth = 5; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 3; g.beginPath(); g.moveTo((gx + gx + gw) / 2, gy); g.lineTo((gx + gx + gw) / 2, gy + gh); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(gx - 3, gy + gh + 3, gw + 6, 5);
  });
  const texBlock3 = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ece2c9'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f4ecd8', '#ddd1b4'], 140, 2, 6, 0.2);
    g.fillStyle = '#2f7f8f'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#d9cdb2'; g.fillRect(0, h - 26, w, 26);
    const gy = 52, gh = h - 106;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#4f93c4'); grd.addColorStop(1, '#1f4d73');
    g.fillStyle = grd; g.fillRect(20, gy, w - 40, gh);
    g.strokeStyle = '#f3efe2'; g.lineWidth = 5;
    g.strokeRect(20, gy, w - 40, gh);
    g.lineWidth = 3;
    for (let x = 20 + 54; x < w - 20; x += 54) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.moveTo(60, gy + gh); g.lineTo(96, gy); g.lineTo(128, gy); g.lineTo(92, gy + gh); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(16, gy + gh + 4, w - 32, 5);
  });
  const texLibrary = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9d3d2c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 1;
    for (let y = 0; y < h; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    speckle(g, w, h, ['#ab4935', '#8c3224', '#b85843'], 180, 2, 7, 0.25);
    g.fillStyle = '#efe8d8'; g.fillRect(0, 0, w, 10);
    g.fillStyle = '#efe8d8'; g.fillRect(0, h - 32, w, 32);
    const gx = 34, gy = 26, gw = w - 68, gh = h - 94;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#69a9d4'); grd.addColorStop(0.5, '#3577a8'); grd.addColorStop(1, '#22517a');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f2ecdd'; g.lineWidth = 7; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 4;
    for (let x = gx + gw / 3; x < gx + gw - 6; x += gw / 3) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke(); }
    g.beginPath(); g.moveTo(gx, gy + gh * 0.5); g.lineTo(gx + gw, gy + gh * 0.5); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(gx - 4, gy + gh + 4, gw + 8, 5);
  });
  const texAuditorium = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c3953c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#d3a64c', '#b3852f', '#caa04a'], 260, 2, 8, 0.28);
    g.strokeStyle = 'rgba(70,45,10,0.22)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0; y < h; y += 64) {
      for (let x = ((y / 32) % 2) * 32; x <= w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
    g.fillStyle = '#e2c98f'; g.fillRect(108, 28, 40, h - 50);
    g.fillStyle = '#1d3a2b'; g.fillRect(116, 36, 24, h - 66);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(120, 38, 6, h - 70);
  });
  const texHostel = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e0b24a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#ecc266', '#d2a33c'], 160, 2, 7, 0.22);
    g.fillStyle = '#f2ead6'; g.fillRect(0, 0, w, 10);
    const gx = 48, gy = 30, gw = w - 96, gh = 56;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#4d718c'); grd.addColorStop(1, '#2a4257');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f4efe2'; g.lineWidth = 4; g.strokeRect(gx, gy, gw, gh);
    g.fillStyle = '#5b4424'; g.fillRect(28, 116, w - 56, h - 140);
    g.fillStyle = '#7d5c30'; g.fillRect(28, 116, w - 56, 8);
    g.strokeStyle = '#f0e8d5'; g.lineWidth = 4;
    for (let x = 36; x < w - 30; x += 17) { g.beginPath(); g.moveTo(x, h - 62); g.lineTo(x, h - 26); g.stroke(); }
    g.beginPath(); g.moveTo(28, h - 64); g.lineTo(w - 28, h - 64); g.stroke();
    g.fillStyle = '#d9d6ce'; g.fillRect(w - 66, 40, 26, 20);
    g.strokeStyle = '#8e8b83'; g.lineWidth = 2; g.strokeRect(w - 66, 40, 26, 20);
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(28, h - 24, w - 56, 8);
  });
  const texCanteen = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#efe3c8'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f7eedb', '#e2d4b4'], 140, 2, 6, 0.22);
    g.fillStyle = '#2d6aa8'; g.fillRect(0, 58, w, 24);
    g.fillStyle = '#f4efe2'; g.fillRect(0, 82, w, 5);
    g.fillStyle = '#3b2a1f'; g.fillRect(28, 100, w - 56, h - 142);
    g.fillStyle = '#ffcf87';
    g.beginPath(); g.arc(70, 142, 9, 0, 6.283); g.fill();
    g.beginPath(); g.arc(150, 150, 7, 0, 6.283); g.fill();
    g.fillStyle = '#8a5a32'; g.fillRect(20, h - 48, w - 40, 22);
    g.fillStyle = '#6c4526'; g.fillRect(20, h - 26, w - 40, 10);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(20, h - 16, w - 40, 6);
  });
  const texCourt = canvasTex(512, 340, (g, w, h) => {
    g.fillStyle = '#b43a2c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f5da8'; g.fillRect(26, 26, w - 52, h - 52);
    g.fillStyle = '#e2b23a'; g.fillRect(26, h / 2 - 70, 104, 140); g.fillRect(w - 130, h / 2 - 70, 104, 140);
    g.strokeStyle = '#f4eedb'; g.lineWidth = 5;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.beginPath(); g.arc(w / 2, h / 2, 50, 0, 6.283); g.stroke();
    g.beginPath(); g.moveTo(w / 2, 26); g.lineTo(w / 2, h - 26); g.stroke();
    g.beginPath(); g.arc(130, h / 2, 34, -1.57, 1.57); g.stroke();
    g.beginPath(); g.arc(w - 130, h / 2, 34, 1.57, 4.71); g.stroke();
    g.fillStyle = '#d8d2c2'; g.fillRect(8, h / 2 - 26, 18, 52); g.fillRect(w - 26, h / 2 - 26, 18, 52);
    g.strokeStyle = '#8a6a20'; g.lineWidth = 6;
    g.beginPath(); g.arc(34, h / 2, 13, 0, 6.283); g.stroke();
    g.beginPath(); g.arc(w - 34, h / 2, 13, 0, 6.283); g.stroke();
  }, { clamp: true });
  const texFence = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#4b8f56'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
  });

  const skyDayTex = canvasTex(16, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#5f9ad6'); grd.addColorStop(0.42, '#a8cfee');
    grd.addColorStop(0.58, '#e9dcc4'); grd.addColorStop(0.72, '#f7dfba'); grd.addColorStop(1, '#e4c59c');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { clamp: true });
  const skyNightTex = canvasTex(16, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#050b18'); grd.addColorStop(0.45, '#0b1a33');
    grd.addColorStop(0.62, '#172c4c'); grd.addColorStop(0.75, '#273a58'); grd.addColorStop(1, '#1c2a3e');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { clamp: true });
  const glowTex = canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { clamp: true, linear: true });

  /* ---------- shared materials ---------- */
  const std = (color, opts) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.88, metalness: 0.02 }, opts || {}));
  const M = {
    grass: new THREE.MeshStandardMaterial({ map: texGrass, roughness: 0.96 }),
    lawn: new THREE.MeshStandardMaterial({ map: texLawn, roughness: 0.95 }),
    earth: new THREE.MeshStandardMaterial({ map: texEarth, roughness: 0.97 }),
    road: new THREE.MeshStandardMaterial({ map: texRoad, roughness: 0.94 }),
    foot: new THREE.MeshStandardMaterial({ map: texFoot, roughness: 0.93 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.9 }),
    brickGlass: new THREE.MeshStandardMaterial({ map: texBrickGlass, roughness: 0.82 }),
    block2: new THREE.MeshStandardMaterial({ map: texBlock2, roughness: 0.86 }),
    block3: new THREE.MeshStandardMaterial({ map: texBlock3, roughness: 0.86 }),
    library: new THREE.MeshStandardMaterial({ map: texLibrary, roughness: 0.82 }),
    auditorium: new THREE.MeshStandardMaterial({ map: texAuditorium, roughness: 0.88 }),
    hostel: new THREE.MeshStandardMaterial({ map: texHostel, roughness: 0.86 }),
    canteen: new THREE.MeshStandardMaterial({ map: texCanteen, roughness: 0.86 }),
    brick: std(0xa5432f, { roughness: 0.9 }),
    brickDark: std(0x7e2e22),
    cream: std(0xead9b4),
    white: std(0xf3efe3),
    ochre: std(0xb9722b, { roughness: 0.9 }),
    ochreDark: std(0x8f5220),
    yellow: std(0xd9a93a),
    maroon: std(0x6f2c29),
    roof: std(0xb7b0a0),
    slab: std(0xd8d2c4),
    roofWhite: new THREE.MeshStandardMaterial({ color: 0xece8de, roughness: 0.62, side: THREE.DoubleSide }),
    blue: std(0x2b5ea6),
    gateRed: std(0xb02a26),
    wood: std(0x7a4e2c),
    steel: std(0x4a4e52, { roughness: 0.6, metalness: 0.35 }),
    dark: std(0x2a2d30, { roughness: 0.7 }),
    glassDark: std(0x22384a, { roughness: 0.35, metalness: 0.2, emissive: 0x16324e, emissiveIntensity: 0.15 }),
    hedge: std(0x2f5a2a, { roughness: 0.95 }),
    clay: std(0xb8603e, { roughness: 0.96 }),
    busYellow: std(0xe5b31e, { roughness: 0.55 }),
    busBlue: std(0x2b5fa8, { roughness: 0.55 }),
    tank: std(0x2e3236, { roughness: 0.6 }),
    fence: new THREE.MeshBasicMaterial({ map: texFence, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }),
    court: new THREE.MeshStandardMaterial({ map: texCourt, roughness: 0.9 }),
    lamp: std(0xfff0d0, { emissive: 0xffd28a, emissiveIntensity: 0.25, roughness: 0.4 }),
    trunk: std(0x5b4230, { roughness: 0.95 }),
    leaf: std(0xffffff, { roughness: 0.92 }),
    palmTrunk: std(0x7a6242, { roughness: 0.92 }),
    palmLeaf: std(0xffffff, { roughness: 0.88, side: THREE.DoubleSide }),
    cloud: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: false, depthWrite: false }),
    sun: new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2cc, transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
    moon: new THREE.SpriteMaterial({ map: glowTex, color: 0xdbe8ff, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    star: new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false })
  };
  const FACADE_MATS = [M.brickGlass, M.block2, M.block3, M.library, M.auditorium, M.hostel, M.canteen];

  /* =====================================================================
     SCENE, CAMERA, LIGHTS, SKY
     ===================================================================== */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf1d7b4, 175, 470);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 1100);

  const hemi = new THREE.HemisphereLight(0xdceeff, 0x9a8258, 0.95);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xffeac8, 2.5);
  sunLight.position.set(-80, 110, 74);
  sunLight.target.position.set(0, 0, -4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(smallScreen ? 1024 : 2048, smallScreen ? 1024 : 2048);
  sunLight.shadow.camera.left = -98; sunLight.shadow.camera.right = 98;
  sunLight.shadow.camera.top = 98; sunLight.shadow.camera.bottom = -98;
  sunLight.shadow.camera.near = 20; sunLight.shadow.camera.far = 330;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);
  scene.add(sunLight.target);
  const fillLight = new THREE.DirectionalLight(0xffd8b8, 0.42);
  fillLight.position.set(90, 48, -50);
  scene.add(fillLight);

  const skyMat = new THREE.MeshBasicMaterial({ map: skyDayTex, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(540, 24, 12), skyMat);
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  const sunSprite = new THREE.Sprite(M.sun);
  sunSprite.position.set(-235, 215, 300);
  sunSprite.scale.set(70, 70, 1);
  scene.add(sunSprite);
  const moonSprite = new THREE.Sprite(M.moon);
  moonSprite.position.set(220, 180, -280);
  moonSprite.scale.set(48, 48, 1);
  scene.add(moonSprite);

  const starGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const az = rnd() * Math.PI * 2;
      const el = rr(0.14, 1.45);
      const r = 500;
      pos[i * 3] = Math.cos(el) * Math.cos(az) * r;
      pos[i * 3 + 1] = Math.sin(el) * r;
      pos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  const stars = new THREE.Points(starGeo, M.star);
  stars.visible = false;
  scene.add(stars);

  const clouds = [];
  (function buildClouds() {
    const puffGeos = [];
    const puffs = [[0, 0, 0, 1], [1.3, 0.15, 0.1, 0.78], [-1.25, 0.05, -0.12, 0.72], [0.55, 0.5, -0.1, 0.66], [-0.5, 0.42, 0.15, 0.6]];
    for (const p of puffs) {
      const g = new THREE.SphereGeometry(p[3], 8, 5);
      g.scale(1.25, 0.72, 1);
      g.translate(p[0], p[1], p[2]);
      puffGeos.push(g);
    }
    const merged = mergeGeometries(puffGeos, false);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(merged, M.cloud);
      m.position.set(rr(-220, 220), rr(82, 118), rr(-190, 140));
      const s = rr(8, 14);
      m.scale.set(s, s * rr(0.8, 1.0), s);
      m.userData.speed = rr(0.8, 1.6);
      m.renderOrder = -5;
      scene.add(m);
      clouds.push(m);
    }
  })();

  /* =====================================================================
     STATIC BATCHING HELPERS
     ===================================================================== */
  const buckets = new Map();
  function bucketOf(mat, cast, receive) {
    const key = mat.uuid + (cast ? '|c' : '') + (receive ? '|r' : '');
    let b = buckets.get(key);
    if (!b) { b = { mat, cast, receive, geos: [] }; buckets.set(key, b); }
    return b;
  }
  function worldBox(w, h, d, tw, th) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tw) {
      const uv = g.attributes.uv;
      const dims = [[d / tw, h / (th || tw)], [d / tw, h / (th || tw)], [w / tw, d / tw], [w / tw, d / tw], [w / tw, h / (th || tw)], [w / tw, h / (th || tw)]];
      for (let f = 0; f < 6; f++) {
        for (let i = 0; i < 4; i++) {
          const idx = f * 4 + i;
          uv.setXY(idx, uv.getX(idx) * dims[f][0], uv.getY(idx) * dims[f][1]);
        }
      }
    }
    return g;
  }
  function pushGeo(mat, geo, x, y, z, opts) {
    opts = opts || {};
    if (opts.rx) geo.rotateX(opts.rx);
    if (opts.rz) geo.rotateZ(opts.rz);
    if (opts.ry) geo.rotateY(opts.ry);
    geo.translate(x, y, z);
    bucketOf(mat, opts.cast !== false, !!opts.receive).geos.push(geo);
  }
  function pushBox(mat, w, h, d, x, y, z, opts) {
    opts = opts || {};
    const g = opts.tw ? worldBox(w, h, d, opts.tw, opts.th || opts.tw) : new THREE.BoxGeometry(w, h, d);
    pushGeo(mat, g, x, y, z, opts);
  }
  function pushPanel(mat, w, h, x, y, z, ry, tw, th, opts) {
    opts = opts || {};
    const g = new THREE.PlaneGeometry(w, h);
    if (tw) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tw, uv.getY(i) * h / (th || tw));
    }
    if (ry) g.rotateY(ry);
    if (opts.rx) g.rotateX(opts.rx);
    if (opts.rz) g.rotateZ(opts.rz);
    g.translate(x, y, z);
    bucketOf(mat, opts.cast !== false, !!opts.receive).geos.push(g);
  }
  function pushGround(mat, w, d, x, y, z, tw, th, ry) {
    const g = new THREE.PlaneGeometry(w, d);
    if (tw) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tw, uv.getY(i) * d / (th || tw));
    }
    g.rotateX(-Math.PI / 2);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    bucketOf(mat, false, true).geos.push(g);
  }
  function finalizeBatches() {
    let mergedCount = 0;
    for (const b of buckets.values()) {
      if (!b.geos.length) continue;
      let geo = null;
      try { geo = b.geos.length > 1 ? mergeGeometries(b.geos, false) : b.geos[0]; }
      catch (err) { geo = null; }
      if (!geo) continue;
      const m = new THREE.Mesh(geo, b.mat);
      m.castShadow = b.cast;
      m.receiveShadow = b.receive;
      m.matrixAutoUpdate = false;
      scene.add(m);
      mergedCount++;
    }
    return mergedCount;
  }
  function instanced(geo, mat, transforms, colors, cast, receive) {
    const m = new THREE.InstancedMesh(geo, mat, transforms.length);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    transforms.forEach((t, i) => {
      d.position.set(t.x, t.y, t.z);
      d.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
      d.scale.set(t.sx === undefined ? 1 : t.sx, t.sy === undefined ? 1 : t.sy, t.sz === undefined ? 1 : t.sz);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      if (colors) { col.set(colors[i]); m.setColorAt(i, col); }
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = cast !== false;
    m.receiveShadow = !!receive;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  }

  /* =====================================================================
     SIGN ATLAS (one canvas texture → one merged draw call for all signs)
     ===================================================================== */
  const ATLAS_W = 2048, ATLAS_H = 1024;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = ATLAS_W; atlasCanvas.height = ATLAS_H;
  const ag = atlasCanvas.getContext('2d');
  const AR = {
    gateSign:   [0, 0, 768, 256],
    crest:      [768, 0, 256, 256],
    mallikarjuna:[0, 256, 768, 160],
    block1:     [0, 416, 512, 96],
    block2:     [512, 416, 512, 96],
    block3:     [0, 512, 512, 96],
    library:    [512, 512, 512, 128],
    auditorium: [0, 640, 512, 112],
    boyshostel: [512, 640, 512, 112],
    girlshostel:[0, 752, 512, 112],
    canteen:    [512, 752, 512, 112],
    snackbell:  [1024, 0, 384, 96],
    busbay:     [1024, 96, 384, 96],
    iloveace:   [1024, 192, 768, 256],
    dir1:       [1024, 448, 384, 80],
    dir2:       [1408, 448, 384, 80],
    dir3:       [1024, 528, 384, 80],
    dir4:       [1408, 528, 384, 80],
    mess:       [1024, 608, 384, 80]
  };
  function atlasText(name, text, o) {
    o = o || {};
    const r = AR[name];
    const x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save();
    ag.beginPath(); ag.rect(x, y, w, h); ag.clip();
    if (o.bg) {
      ag.fillStyle = o.bg;
      const rad = o.radius || 0;
      if (rad) {
        ag.beginPath();
        ag.moveTo(x + rad, y); ag.lineTo(x + w - rad, y); ag.quadraticCurveTo(x + w, y, x + w, y + rad);
        ag.lineTo(x + w, y + h - rad); ag.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
        ag.lineTo(x + rad, y + h); ag.quadraticCurveTo(x, y + h, x, y + h - rad);
        ag.lineTo(x, y + rad); ag.quadraticCurveTo(x, y, x + rad, y); ag.closePath(); ag.fill();
      } else ag.fillRect(x, y, w, h);
    }
    if (o.border) {
      ag.strokeStyle = o.border; ag.lineWidth = o.borderW || 4;
      ag.strokeRect(x + 4, y + 4, w - 8, h - 8);
    }
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    ag.fillStyle = o.color || '#ffffff';
    if (o.shadow) { ag.shadowColor = 'rgba(0,0,0,0.45)'; ag.shadowBlur = 8; ag.shadowOffsetY = 3; }
    const lines = String(text).split('\n');
    let fs = o.size || Math.floor(h * (lines.length > 1 ? 0.34 : 0.5));
    if (ag.letterSpacing !== undefined) ag.letterSpacing = (o.spacing || 0) + 'px';
    const maxW = w - 34;
    for (let guard = 0; guard < 80; guard++) {
      ag.font = (o.weight || 800) + ' ' + fs + 'px "DejaVu Sans", Arial, sans-serif';
      let widest = 0;
      for (const ln of lines) widest = Math.max(widest, ag.measureText(ln).width);
      if (widest <= maxW || fs <= 12) break;
      fs -= 2;
    }
    const lh = o.lineHeight ? Math.min(o.lineHeight, fs * 1.22) : fs * 1.18;
    lines.forEach((ln, i) => {
      const cy = y + h / 2 + (i - (lines.length - 1) / 2) * lh + (o.dy || 0);
      if (o.stroke) { ag.strokeStyle = o.stroke; ag.lineWidth = o.strokeW || 8; ag.strokeText(ln, x + w / 2, cy); }
      ag.fillText(ln, x + w / 2, cy);
    });
    ag.restore();
  }
  atlasText('gateSign', 'ACE ENGINEERING COLLEGE\nUGC AUTONOMOUS', { color: '#fff6e8', size: 66, shadow: true, lineHeight: 84, spacing: 3, stroke: 'rgba(70,35,8,0.55)', strokeW: 7 });
  atlasText('mallikarjuna', 'MALLIKARJUNA', { color: '#17345c', size: 104, spacing: 12 });
  atlasText('block1', 'ACADEMIC BLOCK - 1', { bg: '#f6f1e4', color: '#17345c', size: 50, spacing: 5, radius: 12 });
  atlasText('block2', 'ACADEMIC BLOCK - 2', { bg: '#f6f1e4', color: '#6f2c29', size: 50, spacing: 5, radius: 12 });
  atlasText('block3', 'ACADEMIC BLOCK - 3', { bg: '#f6f1e4', color: '#1f6a7a', size: 50, spacing: 5, radius: 12 });
  atlasText('library', 'CENTRAL LIBRARY', { bg: '#f6f1e4', color: '#7e2e22', size: 66, spacing: 6, radius: 12 });
  atlasText('auditorium', 'AUDITORIUM', { bg: '#f6f1e4', color: '#6b4a12', size: 60, spacing: 7, radius: 12 });
  atlasText('boyshostel', 'BOYS HOSTEL', { bg: '#f6f1e4', color: '#5a3a12', size: 60, spacing: 6, radius: 12 });
  atlasText('girlshostel', 'GIRLS HOSTEL', { bg: '#f6f1e4', color: '#5a3a12', size: 60, spacing: 6, radius: 12 });
  atlasText('canteen', 'CANTEEN · FOOD COURT', { bg: '#f6f1e4', color: '#2b5ea6', size: 48, spacing: 4, radius: 12 });
  atlasText('snackbell', 'SNACK BELL', { bg: '#7a4e2c', color: '#ffe9c4', size: 55, spacing: 6, radius: 10, border: '#3f2712' });
  atlasText('busbay', 'BUS BAY', { bg: '#2b5ea6', color: '#ffffff', size: 56, spacing: 8, radius: 10 });
  atlasText('mess', 'MESS', { bg: '#f6f1e4', color: '#7a4e2c', size: 54, spacing: 8, radius: 10 });
  atlasText('dir1', 'ACADEMIC BLOCK 1  ↑', { bg: '#24549a', color: '#ffffff', size: 40, spacing: 2, radius: 8, border: '#ffffff', borderW: 4 });
  atlasText('dir2', '←  LIBRARY', { bg: '#24549a', color: '#ffffff', size: 40, spacing: 2, radius: 8, border: '#ffffff', borderW: 4 });
  atlasText('dir3', 'AUDITORIUM  →', { bg: '#24549a', color: '#ffffff', size: 40, spacing: 2, radius: 8, border: '#ffffff', borderW: 4 });
  atlasText('dir4', 'SPORTS  →', { bg: '#24549a', color: '#ffffff', size: 40, spacing: 2, radius: 8, border: '#ffffff', borderW: 4 });
  /* crest: blue disc with white rings + torch/book emblem */
  (function drawCrest() {
    const r = AR.crest, cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, R = r[2] / 2 - 8;
    ag.save();
    ag.beginPath(); ag.arc(cx, cy, R, 0, 6.283); ag.fillStyle = '#1e4e9e'; ag.fill();
    ag.lineWidth = 10; ag.strokeStyle = '#f6f1e4'; ag.stroke();
    ag.beginPath(); ag.arc(cx, cy, R - 24, 0, 6.283); ag.lineWidth = 4; ag.stroke();
    ag.fillStyle = '#f6f1e4';
    ag.beginPath(); ag.moveTo(cx, cy - 74); ag.quadraticCurveTo(cx + 30, cy - 30, cx + 8, cy + 6); ag.quadraticCurveTo(cx - 8, cy + 20, cx - 22, cy - 4); ag.quadraticCurveTo(cx - 22, cy - 40, cx, cy - 74); ag.fill();
    ag.fillRect(cx - 34, cy + 14, 68, 10);
    ag.beginPath(); ag.moveTo(cx - 44, cy + 34); ag.quadraticCurveTo(cx - 20, cy + 30, cx, cy + 42); ag.quadraticCurveTo(cx + 20, cy + 30, cx + 44, cy + 34); ag.lineTo(cx + 44, cy + 52); ag.quadraticCurveTo(cx + 20, cy + 48, cx, cy + 60); ag.quadraticCurveTo(cx - 20, cy + 48, cx - 44, cy + 52); ag.closePath(); ag.fill();
    ag.restore();
  })();
  /* I ❤ ACE letters on transparent background */
  (function drawILoveACE() {
    const r = AR.iloveace, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save();
    ag.font = '900 168px "DejaVu Sans", Arial, sans-serif';
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    const cy = y + h / 2 + 6;
    const drawT = (txt, cx, col) => {
      ag.lineJoin = 'round'; ag.strokeStyle = '#1b3a22'; ag.lineWidth = 18; ag.strokeText(txt, cx, cy);
      ag.fillStyle = col; ag.fillText(txt, cx, cy);
    };
    drawT('I', x + 110, '#ffffff');
    drawT('♥', x + 265, '#e0312e');
    drawT('ACE', x + 570, '#ffffff');
    ag.restore();
  })();
  const atlasTex = new THREE.CanvasTexture(atlasCanvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = maxAniso;
  atlasTex.wrapS = atlasTex.wrapT = THREE.ClampToEdgeWrapping;
  const signMat = new THREE.MeshBasicMaterial({ map: atlasTex, alphaTest: 0.25, side: THREE.FrontSide });
  const signGeos = [];
  function addSign(name, w, h, x, y, z, ry, opts) {
    opts = opts || {};
    const r = AR[name];
    const g = opts.circle ? new THREE.CircleGeometry(w / 2, 28) : new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, (r[0] + u * r[2]) / ATLAS_W, 1 - (r[1] + (1 - v) * r[3]) / ATLAS_H);
    }
    if (opts.rx) g.rotateX(opts.rx);
    if (opts.rz) g.rotateZ(opts.rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    signGeos.push(g);
  }
  function finalizeSigns() {
    if (!signGeos.length) return 0;
    const merged = mergeGeometries(signGeos, false);
    const m = new THREE.Mesh(merged, signMat);
    m.matrixAutoUpdate = false;
    scene.add(m);
    return 1;
  }

  /* =====================================================================
     CAMPUS LAYOUT — gate at z≈64, north (academic core) toward −z
     ===================================================================== */
  /* ground + roads + footpaths */
  pushGround(M.grass, 760, 760, 0, -0.02, -8, 11);
  pushGround(M.road, 22, 68, 0, 0.02, 98, 8);              // approach road outside the gate
  pushGround(M.road, 300, 13, 0, 0.021, 134, 8);           // cross road outside
  pushGround(M.road, 13, 102, 0, 0.026, 15, 8);            // main avenue
  pushGround(M.foot, 34, 8.5, 0, 0.032, 60.6, 2.6);        // gate apron
  pushGround(M.foot, 3, 102, -9.7, 0.036, 15, 2.6);        // red-brick footpaths
  pushGround(M.foot, 3, 102, 9.7, 0.036, 15, 2.6);
  pushGround(M.foot, 36, 9, 0, 0.048, -34, 2.6);           // Block 1 forecourt plaza
  pushGround(M.foot, 46, 4.6, -29.5, 0.045, 26.6, 2.6);    // path to Library
  pushGround(M.foot, 34, 4.6, 24, 0.045, 26.6, 2.6);       // path to Auditorium
  pushGround(M.foot, 17, 4.2, -16.5, 0.043, 45.5, 2.6);    // Canteen / garden branch
  pushGround(M.foot, 27, 4.2, 21.5, 0.043, 45.5, 2.6);     // Sports branch
  pushGround(M.foot, 23, 4.2, -19.5, 0.043, -23, 2.6);     // Block 2 branch
  pushGround(M.foot, 24, 4.2, 19.5, 0.043, -23, 2.6);      // Block 3 branch
  pushGround(M.foot, 3.6, 28, -26, 0.044, -43.5, 2.6);     // path to Boys Hostel
  pushGround(M.foot, 3.6, 28, 26, 0.044, -43.5, 2.6);      // path to Girls Hostel

  /* centre-line dashes (merged into white batch) */
  for (let z = 128; z >= 72; z -= 6) pushBox(M.white, 0.3, 0.02, 2.6, 0, 0.045, z, { cast: false });
  for (let z = 60; z >= -22; z -= 7) pushBox(M.white, 0.26, 0.02, 2.8, 0, 0.052, z, { cast: false });

  /* ---------- MAIN GATE (z = 64) ---------- */
  (function buildGate() {
    /* ochre wings */
    for (const side of [-1, 1]) {
      pushBox(M.ochre, 16, 5.2, 0.8, side * 18, 2.6, 64);
      pushBox(M.cream, 16.6, 0.35, 1.1, side * 18, 5.35, 64);
      pushBox(M.cream, 16.6, 0.7, 1.15, side * 18, 0.35, 64);
      pushBox(M.ochreDark, 4.6, 1.15, 0.9, side * 20.6, 5.95, 64);
      pushBox(M.cream, 4.9, 0.22, 1.08, side * 20.6, 6.62, 64);
      /* low wall continuing to the campus corners with brick pillars */
      for (let x = side * 27; Math.abs(x) <= 70; x += side * 8) {
        const w = Math.min(8, 72 - Math.abs(x));
        pushBox(M.cream, w, 2.4, 0.5, x, 1.2, 64);
        pushBox(M.cream, w, 0.25, 0.7, x, 2.5, 64);
      }
      for (let x = side * 27; Math.abs(x) <= 71; x += side * 11) {
        pushBox(M.brick, 1.3, 3.1, 1.3, x, 1.55, 64);
        pushBox(M.white, 1.5, 0.22, 1.5, x, 3.2, 64);
      }
    }
    addSign('crest', 2.7, 2.7, -17, 3.55, 64.45, 0, { circle: true });
    addSign('gateSign', 12.4, 4.15, 17.4, 3.45, 64.45, 0);

    /* red-brick pillars with white bands */
    for (const side of [-1, 1]) {
      pushBox(M.brick, 2.1, 8.1, 2.1, side * 9.8, 4.05, 64);
      for (const y of [1.5, 4.3, 7.1]) pushBox(M.white, 2.3, 0.38, 2.3, side * 9.8, y, 64);
      pushBox(M.white, 2.55, 0.34, 2.55, side * 9.8, 8.25, 64);
      pushBox(M.ochre, 2.0, 0.9, 2.0, side * 9.8, 0.45, 64);
    }
    /* cream canopy bridge */
    pushBox(M.cream, 23.6, 0.6, 4.7, 0, 8.72, 63.9);
    pushBox(M.white, 22.6, 0.2, 3.9, 0, 8.4, 63.9);
    pushBox(M.blue, 23.7, 0.16, 0.14, 0, 8.65, 66.24);
    pushBox(M.blue, 23.7, 0.16, 0.14, 0, 8.65, 61.56);
    /* slatted red gate leaves, swung open inward */
    for (const side of [-1, 1]) {
      const cx = side * 7.3, cz = 61.6, ry = -side * 1.05;
      pushBox(M.gateRed, 3.8, 3.3, 0.14, cx, 2.05, cz, { ry });
      for (const y of [0.75, 1.35, 1.95, 2.55, 3.15]) pushBox(M.white, 3.5, 0.14, 0.2, cx, y, cz, { ry });
      pushBox(M.white, 0.2, 3.3, 0.24, cx + side * 1.35, 2.05, cz, { ry: 0 });
    }
    /* security cabin (left of gate, inside) */
    pushBox(M.cream, 3.4, 3.0, 3.0, -15, 1.6, 58.4, { tw: 4, th: 4 });
    pushBox(M.blue, 3.9, 0.26, 3.5, -15, 3.22, 58.4);
    pushBox(M.glassDark, 2.1, 1.1, 0.12, -14.4, 2.05, 59.96);
    pushBox(M.glassDark, 0.12, 1.1, 1.8, -13.24, 2.05, 58.4);
    pushBox(M.wood, 0.9, 1.9, 0.12, -16, 1.1, 59.96);
    pushBox(M.white, 1.2, 0.3, 4.6, -11.2, 0.15, 62.2, { tw: 2.6 });
  })();

  /* ---------- direction boards + avenue lamps + banners ---------- */
  (function buildStreetFurniture() {
    const lampPositions = [];
    function lamp(x, z, bannerSide) {
      pushBox(M.steel, 0.16, 6.4, 0.16, x, 3.2, z);
      pushBox(M.steel, 0.1, 0.1, 1.0, x, 6.35, z + 0.35);
      pushBox(M.steel, 0.5, 0.12, 0.5, x, 6.22, z + 0.45);
      lampPositions.push({ x, y: 6.0, z: z + 0.45 });
      if (bannerSide) {
        const ry = bannerSide > 0 ? -Math.PI / 2 : Math.PI / 2;
        pushBox(M.blue, 0.08, 2.0, 0.8, x + bannerSide * 0.1, 4.7, z, { ry: 0 });
        pushBox(M.white, 0.09, 0.22, 0.8, x + bannerSide * 0.11, 5.42, z);
        pushBox(M.orange || M.yellow, 0.09, 0.2, 0.8, x + bannerSide * 0.11, 4.0, z);
      }
    }
    for (let z = 58; z >= -22; z -= 10) { lamp(-10.5, z, 1); lamp(10.5, z, -1); }
    lamp(-8.5, -35); lamp(8.5, -35);
    lamp(-24, 47); lamp(-25.5, 26.5);
    lamp(38, 47); lamp(70, 42); lamp(37, 24);
    lamp(-27, -47); lamp(27, -47);
    lamp(-27, 2); lamp(27, 2);
    /* direction boards just inside the gate */
    pushBox(M.steel, 0.16, 3.8, 0.16, 13.2, 1.9, 57.6);
    addSign('dir1', 3.4, 0.72, 13.2, 3.35, 57.7, 0);
    addSign('dir2', 3.4, 0.72, 13.2, 2.48, 57.7, 0);
    pushBox(M.steel, 0.16, 3.8, 0.16, -13.2, 1.9, 57.6);
    addSign('dir3', 3.4, 0.72, -13.2, 3.35, 57.7, 0);
    addSign('dir4', 3.4, 0.72, -13.2, 2.48, 57.7, 0);
    /* lamp globes (instanced, emissive) */
    const globeGeo = new THREE.SphereGeometry(0.3, 8, 6);
    instanced(globeGeo, M.lamp, lampPositions, null, false, false);
  })();

  /* ---------- building helpers ---------- */
  function addBuilding(x, z, w, d, h, mat, tile, opts) {
    opts = opts || {};
    const baseH = opts.baseH === undefined ? 1.0 : opts.baseH;
    pushBox(M.white, w + 1.5, baseH, d + 1.5, x, baseH / 2, z);
    pushBox(mat, w, h, d, x, baseH + h / 2, z, { tw: tile[0], th: tile[1] });
    pushBox(M.roof, w + 0.4, 0.45, d + 0.4, x, baseH + h + 0.22, z);
    const py = baseH + h + 0.78;
    pushBox(opts.parapetMat || M.cream, w + 0.5, 0.95, 0.32, x, py, z + d / 2 + 0.08);
    pushBox(opts.parapetMat || M.cream, w + 0.5, 0.95, 0.32, x, py, z - d / 2 - 0.08);
    pushBox(opts.parapetMat || M.cream, 0.32, 0.95, d + 0.5, x - w / 2 - 0.08, py, z);
    pushBox(opts.parapetMat || M.cream, 0.32, 0.95, d + 0.5, x + w / 2 + 0.08, py, z);
    return baseH + h;
  }
  function addSteps(x, z, w, n, mat, stepD, stepH) {
    stepD = stepD || 0.46; stepH = stepH || 0.22;
    for (let i = 0; i < n; i++) {
      pushBox(mat || M.white, w, stepH, stepD, x, stepH / 2 + (n - 1 - i) * stepH, z + i * stepD + stepD / 2, { cast: false });
    }
  }
  function addColumns(xs, z, yBase, colH, colW, mat) {
    for (const x of xs) {
      pushBox(mat || M.white, colW, colH, colW, x, yBase + colH / 2, z);
      pushBox(mat || M.white, colW + 0.24, 0.22, colW + 0.24, x, yBase + colH - 0.1, z);
    }
  }

  /* ---------- CENTRAL LIBRARY (west, z 4..24) ---------- */
  (function buildLibrary() {
    const x = -44, z = 14, w = 30, d = 20, h = 13.2;
    const top = addBuilding(x, z, w, d, h, M.library, TILES.library, { parapetMat: M.white });
    addSign('library', 13, 3.2, x, top + 1.15, z + d / 2 + 0.55, 0);
    /* entrance portico + steps */
    addSteps(-44, 24.2, 12, 4, M.stone);
    addColumns([-49.2, -46.4, -41.6, -38.8], 26.6, 0.9, 5.4, 0.85, M.white);
    pushBox(M.white, 12.4, 0.5, 3.4, -44, 6.5, 26.4);
    pushBox(M.cream, 12.9, 0.25, 3.9, -44, 6.86, 26.4);
    pushBox(M.glassDark, 5.4, 4.0, 0.18, -44, 3.0, 24.15);
    pushBox(M.blue, 6.2, 0.3, 0.25, -44, 5.2, 24.2);
    /* exterior staircase on the east side */
    for (let i = 0; i < 11; i++) {
      pushBox(M.stone, 2.6, 0.22, 0.55, -28.6, 0.22 + i * 0.22, 22.8 - i * 0.55, { cast: i < 3 });
    }
    pushBox(M.white, 2.6, 0.95, 6.6, -28.6, 2.95, 20.4);
    for (const zz of [18.2, 20.4, 22.6]) pushBox(M.white, 0.14, 1.0, 0.14, -27.4, 3.9, zz);
    pushBox(M.white, 0.16, 0.14, 6.6, -27.4, 4.42, 21.2);
  })();

  /* ---------- AUDITORIUM (east, z 2..24) ---------- */
  (function buildAuditorium() {
    const x = 50, z = 13, w = 32, d = 20, h = 11.4;
    addBuilding(x, z, w, d, h, M.auditorium, TILES.auditorium, { baseH: 0.8, parapetMat: M.cream });
    /* sweeping white curved roof (half cylinder along x) */
    const roofGeo = new THREE.CylinderGeometry(6.4, 6.4, 35.5, 22, 1, false, 0, Math.PI);
    roofGeo.rotateZ(Math.PI / 2);
    roofGeo.scale(1, 0.62, 1.04);
    pushGeo(M.roofWhite, roofGeo, x, 13.45, z, { cast: true });
    pushBox(M.cream, 34.5, 0.5, 20.8, x, 12.55, z);
    /* wide white/black steps */
    addSteps(x, 24.2, 18, 6, M.white, 0.5, 0.24);
    for (let i = 0; i < 6; i++) pushBox(M.dark, 18.3, 0.06, 0.16, x, 0.24 + (5 - i) * 0.24 + 0.12, 24.2 + i * 0.5 + 0.18, { cast: false });
    /* wooden double doors + canopy */
    pushBox(M.wood, 4.6, 4.2, 0.25, x, 2.9, 24.12);
    pushBox(M.wood, 4.9, 0.28, 0.4, x, 5.1, 24.2);
    pushBox(M.dark, 0.12, 4.0, 0.3, x, 2.9, 24.16);
    pushBox(M.white, 12, 0.42, 4.0, x, 6.6, 26.4);
    addColumns([44.6, 55.4], 28.1, 0.9, 5.6, 0.75, M.white);
    addSign('auditorium', 8.4, 1.9, x, 7.8, 24.3, 0);
    /* vertical stone fins on the facade for depth */
    for (let fx = 37; fx <= 63; fx += 4.3) pushBox(M.ochre, 0.55, 10.2, 0.5, fx, 6.0, 23.2);
    pushBox(M.cream, 33, 0.4, 0.9, x, 11.1, 23.1);
  })();

  /* ---------- ACADEMIC BLOCK 1 · MALLIKARJUNA (north centre, z −60..−38) ---------- */
  (function buildBlock1() {
    const x = 0, z = -49, w = 42, d = 22, h = 20.5;
    const top = addBuilding(x, z, w, d, h, M.brickGlass, TILES.brickGlass, { parapetMat: M.cream });
    /* central blue-glass bay + cream frame */
    pushBox(M.brickGlass, 12, h - 1.2, 1.2, x, 1.0 + (h - 1.2) / 2, -37.6, { tw: TILES.brickGlass[0], th: TILES.brickGlass[1] });
    pushBox(M.cream, 13.4, 0.6, 1.5, x, 5.8, -37.5);
    pushBox(M.white, 13.4, 0.6, 1.5, x, 1.3, -37.4);
    /* entrance portico, columns and steps */
    addSteps(x, -37.1, 13, 4, M.stone);
    addColumns([-5.4, -1.8, 1.8, 5.4], -35.2, 1.0, 5.4, 1.0, M.white);
    pushBox(M.white, 13.6, 0.55, 4.2, x, 6.5, -35.6);
    pushBox(M.cream, 14.4, 0.3, 4.8, x, 6.92, -35.6);
    pushBox(M.glassDark, 5.6, 4.2, 0.2, x, 3.1, -37.85);
    /* “ACADEMIC BLOCK - 1” fascia + “MALLIKARJUNA” roof sign */
    addSign('block1', 7.6, 1.42, x, 6.55, -33.42, 0);
    pushBox(M.cream, 21, 3.6, 0.5, x, top + 2.6, -37.9);
    pushBox(M.cream, 21.8, 0.35, 0.8, x, top + 4.5, -37.9);
    addSign('mallikarjuna', 17, 3.5, x, top + 2.7, -37.6, 0);
    /* external concrete staircase on the east side */
    for (let i = 0; i < 14; i++) {
      pushBox(M.stone, 3.0, 0.24, 0.62, 23.0, 0.24 + i * 0.24, -38.8 - i * 0.62, { cast: true });
    }
    pushBox(M.white, 3.0, 1.0, 4.2, 23.0, 4.4, -47.6);
    pushBox(M.white, 3.0, 1.0, 4.2, 23.0, 7.8, -47.6);
    /* side wing ledges */
    for (const side of [-1, 1]) {
      pushBox(M.cream, 1.6, h - 1.4, 5.2, side * 21.6, 1.0 + (h - 1.4) / 2, -44);
      pushBox(M.glassDark, 0.2, 8.0, 3.6, side * 22.45, 12.0, -47);
    }
    /* rooftop units */
    pushBox(M.slab, 6, 1.6, 4, -10, top + 2.0, -52);
    pushBox(M.slab, 5, 1.4, 4, 9, top + 1.9, -53);
  })();

  /* ---------- ACADEMIC BLOCK 2 (west U-block around a courtyard) ---------- */
  (function buildBlock2() {
    const h = 15.6, tile = TILES.block2;
    /* north bar */
    const topN = addBuilding(-49, -37, 38, 10, h, M.block2, tile, { parapetMat: M.cream });
    /* west + east wings running south */
    addBuilding(-63.5, -22, 9, 22, h, M.block2, tile, { parapetMat: M.cream });
    addBuilding(-34.5, -22, 9, 22, h, M.block2, tile, { parapetMat: M.cream });
    /* maroon corner pilasters + white bands on the avenue-facing wing */
    for (const zz of [-33, -28, -23, -18, -13]) {
      pushBox(M.maroon, 0.7, h, 0.7, -29.85, 1.0 + h / 2, zz);
    }
    pushBox(M.maroon, 9.2, 0.6, 0.4, -34.5, 17.0, -10.8);
    /* east-wing entrance portico facing the avenue */
    addSteps(-29.4, -22, 5.2, 3, M.stone, 0.5, 0.22);
    addColumns([-29.2, -29.2], -24.8, 1.0, 4.6, 0.8, M.maroon);
    pushBox(M.white, 2.2, 0.4, 5.6, -29.2, 5.8, -24.8);
    addSign('block2', 8.2, 1.5, -29.82, 12.4, -21, -Math.PI / 2);
    /* courtyard lawn + paths + benches */
    pushGround(M.lawn, 18, 20, -49, 0.05, -22, 6);
    pushGround(M.foot, 4, 22, -49, 0.055, -22, 2.6);
    pushBox(M.hedge, 18, 0.55, 0.6, -49, 0.4, -12.4);
    for (const zz of [-18, -26]) {
      for (const xx of [-56.5, -41.5]) {
        pushBox(M.wood, 0.7, 0.14, 1.7, xx, 0.62, zz);
        pushBox(M.dark, 0.6, 0.42, 0.12, xx, 0.32, zz - 0.6);
        pushBox(M.dark, 0.6, 0.42, 0.12, xx, 0.32, zz + 0.6);
      }
    }
    /* small portico on the north bar (courtyard side) */
    addColumns([-53, -49, -45], -31.6, 1.0, 4.2, 0.7, M.maroon);
    pushBox(M.white, 10, 0.4, 2.8, -49, 5.4, -31.4);
  })();

  /* ---------- ACADEMIC BLOCK 3 · LABS (east-north) ---------- */
  (function buildBlock3() {
    const x = 49, z = -26, w = 36, d = 32, h = 15.2, tile = TILES.block3;
    const top = addBuilding(x, z, w, d, h, M.block3, tile, { parapetMat: M.white });
    /* teal + white accent bands */
    pushBox(M.blue, 36.6, 0.5, 32.6, x, 11.3, z);
    pushBox(M.white, 36.8, 0.35, 32.8, x, 6.4, z);
    /* west entrance facing avenue + south entrance facing forecourt */
    addSteps(30.4, -20, 6, 3, M.stone);
    addColumns([30.8, 30.8], -22.4, 1.0, 4.4, 0.8, M.white);
    pushBox(M.white, 2.2, 0.42, 5.4, 30.8, 5.6, -22.2);
    addSign('block3', 8.2, 1.5, 30.82, 11.9, -18, -Math.PI / 2);
    addSteps(44, -9.4, 6, 3, M.stone);
    pushBox(M.blue, 6, 0.35, 2.4, 44, 4.9, -8.2);
    addColumns([41.4, 46.6], -8.0, 1.0, 3.9, 0.6, M.white);
    /* roof lab vents */
    pushBox(M.slab, 7, 1.6, 5, 42, top + 2.0, -32);
    pushBox(M.slab, 4, 1.3, 4, 56, top + 1.85, -20);
    pushBox(M.steel, 1.2, 2.6, 1.2, 60, top + 2.4, -36);
  })();

  /* ---------- BOYS HOSTEL + MESS (north-west) ---------- */
  (function buildBoysHostel() {
    const x = -51, z = -64, w = 34, d = 13, h = 14.2;
    const top = addBuilding(x, z, w, d, h, M.hostel, TILES.hostel, { parapetMat: M.cream });
    addSign('boyshostel', 8.4, 1.85, x, top + 1.15, z + d / 2 + 0.5, 0);
    /* roof water tanks + solar */
    for (const dx of [-10, 8]) {
      pushGeo(M.tank, new THREE.CylinderGeometry(1.25, 1.25, 2.2, 12), x + dx, top + 1.6, z - 2);
      pushBox(M.dark, 1.8, 0.5, 1.8, x + dx, top + 0.55, z - 2);
    }
    pushBox(M.steel, 5.4, 0.18, 2.6, x - 1, top + 1.1, z + 2.4, { rx: 0.32 });
    /* front canopy + steps */
    addSteps(x, z + d / 2 + 1.2, 8, 3, M.stone);
    pushBox(M.cream, 9.6, 0.4, 2.6, x, 4.6, z + d / 2 + 1.4);
    addColumns([x - 3.6, x + 3.6], z + d / 2 + 2.2, 1.0, 3.6, 0.6, M.cream);
    /* attached mess hall to the east */
    const mx = -29.5, mz = -64.5, mw = 9.5, md = 12, mh = 5.4;
    const mtop = addBuilding(mx, mz, mw, md, mh, M.canteen, TILES.canteen, { parapetMat: M.cream });
    addSign('mess', 4.2, 0.9, mx + 2, mtop + 1.0, mz + md / 2 + 0.4, 0);
    addSteps(mx, mz + md / 2 + 0.2, 5, 2, M.stone, 0.5, 0.22);
  })();

  /* ---------- GIRLS HOSTEL (north-east) ---------- */
  (function buildGirlsHostel() {
    const x = 51, z = -63, w = 34, d = 13, h = 14.2;
    const top = addBuilding(x, z, w, d, h, M.hostel, TILES.hostel, { parapetMat: M.cream });
    addSign('girlshostel', 8.4, 1.85, x, top + 1.15, z + d / 2 + 0.5, 0);
    for (const dx of [-9, 9]) {
      pushGeo(M.tank, new THREE.CylinderGeometry(1.25, 1.25, 2.2, 12), x + dx, top + 1.6, z - 2);
      pushBox(M.dark, 1.8, 0.5, 1.8, x + dx, top + 0.55, z - 2);
    }
    addSteps(x, z + d / 2 + 1.2, 8, 3, M.stone);
    pushBox(M.cream, 9.6, 0.4, 2.6, x, 4.6, z + d / 2 + 1.4);
    addColumns([x - 3.6, x + 3.6], z + d / 2 + 2.2, 1.0, 3.6, 0.6, M.cream);
    /* white entrance gate wall on the path from the avenue */
    pushBox(M.white, 0.6, 3.0, 0.6, 24.4, 1.5, -47);
    pushBox(M.white, 0.6, 3.0, 0.6, 27.6, 1.5, -47);
    pushBox(M.blue, 3.8, 0.45, 0.5, 26, 3.2, -47);
  })();

  /* ---------- CANTEEN & FOOD COURT (west, near gate) ---------- */
  (function buildCanteen() {
    const x = -46, z = 34.5, w = 22, d = 13, h = 4.4;
    const top = addBuilding(x, z, w, d, h, M.canteen, TILES.canteen, { baseH: 0.5, parapetMat: M.blue });
    addSign('canteen', 9.4, 2.05, x + 2, top + 1.0, z + d / 2 + 0.45, 0);
    addSign('snackbell', 4.2, 1.05, x - 5.4, 3.45, z + d / 2 + 0.55, 0);
    /* blue awnings over the counter */
    for (const dx of [-6.6, 0, 6.6]) {
      pushBox(M.blue, 6.2, 0.14, 2.6, x + dx, 3.35, z + d / 2 + 1.05, { rx: 0.26 });
      pushBox(M.white, 6.25, 0.16, 0.22, x + dx, 2.97, z + d / 2 + 2.25);
    }
    /* service counter ledge */
    pushBox(M.wood, 16, 0.25, 1.0, x, 1.35, z + d / 2 + 0.6);
    addSteps(x - 2, z + d / 2 + 0.2, 12, 2, M.stone, 0.5, 0.18);
    /* outdoor tables, chairs and umbrellas */
    const tables = [[-54, 45.5], [-47.5, 46.6], [-40.5, 45.6], [-60.5, 42.4], [-31, 44.6]];
    for (const t of tables) {
      pushGeo(M.white, new THREE.CylinderGeometry(0.85, 0.85, 0.1, 12), t[0], 1.18, t[1]);
      pushBox(M.steel, 0.18, 1.14, 0.18, t[0], 0.57, t[1]);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.4;
        pushBox(M.blue, 0.62, 0.38, 0.5, t[0] + Math.cos(a) * 1.35, 0.42, t[1] + Math.sin(a) * 1.35, { ry: -a + Math.PI / 2 });
        pushBox(M.steel, 0.42, 0.42, 0.42, t[0] + Math.cos(a) * 1.35, 0.21, t[1] + Math.sin(a) * 1.35);
      }
    }
    for (const u of [[-50.5, 46], [-36.5, 46.6], [-58.5, 43]]) {
      pushBox(M.steel, 0.12, 2.7, 0.12, u[0], 1.35, u[1]);
      pushGeo(M.blue, new THREE.ConeGeometry(1.9, 0.9, 10), u[0], 3.0, u[1], { cast: true });
      pushGeo(M.white, new THREE.ConeGeometry(1.35, 0.62, 10), u[0], 3.1, u[1], { cast: false });
    }
    /* two small juice / snack kiosks with colourful awnings */
    for (const k of [[-28.5, 39.4, M.yellow], [-28.5, 33.6, M.gateRed]]) {
      pushBox(M.cream, 3.2, 2.7, 3.0, k[0], 1.35, k[1]);
      pushBox(k[2], 3.8, 0.16, 3.6, k[0], 2.8, k[1], { rx: 0.16 });
      pushBox(M.glassDark, 2.4, 1.2, 0.12, k[0], 1.9, k[1] + 1.56);
      pushBox(M.wood, 2.8, 0.16, 0.6, k[0], 1.15, k[1] + 1.75);
    }
  })();

  /* ---------- BUS BAY (west of the gate, inside) ---------- */
  (function buildBusBay() {
    pushGround(M.road, 39, 17, -49, 0.045, 53.8, 8);
    pushBox(M.cream, 39.4, 0.35, 0.4, -49, 0.2, 45.2);
    addSign('busbay', 5.6, 1.3, -31.2, 3.1, 48.8, 0);
    pushBox(M.steel, 0.18, 3.4, 0.18, -33.6, 1.7, 48.8);
    pushBox(M.steel, 0.18, 3.4, 0.18, -28.8, 1.7, 48.8);
    function addBus(cx, cz, len, colorMat, isService) {
      const hgt = isService ? 2.3 : 2.55, wid = 2.5;
      pushBox(colorMat, len, 1.5, wid, cx, 1.35, cz);
      pushBox(colorMat, len, 0.95, wid, cx, 2.45, cz);
      pushBox(M.glassDark, len * 0.82, 0.72, wid + 0.06, cx, 2.52, cz);
      pushBox(M.white, len + 0.12, 0.28, wid + 0.04, cx, 3.0, cz);
      pushBox(M.dark, len + 0.16, 0.32, wid + 0.06, cx, 0.62, cz);
      pushBox(M.gateRed, len * 0.95, 0.16, wid + 0.08, cx, 1.75, cz);
      if (!isService) {
        pushBox(M.white, len * 0.86, 0.1, wid + 0.1, cx, 2.95, cz);
        for (let i = -2; i <= 2; i++) pushBox(M.glassDark, 0.12, 0.7, wid + 0.1, cx + i * len * 0.17, 2.52, cz);
      }
      for (const wx of [-len * 0.31, len * 0.31]) {
        for (const wz of [-wid / 2 - 0.05, wid / 2 + 0.05]) {
          pushGeo(M.dark, new THREE.CylinderGeometry(0.5, 0.5, 0.32, 12), cx + wx, 0.52, cz + wz, { rx: Math.PI / 2 });
        }
      }
    }
    const busXs = [-62, -52, -42, -32];
    for (const bx of busXs) addBus(bx, 59.2, 8.6, M.busYellow, false);
    for (const bx of [-57, -46.5, -36]) addBus(bx, 51.6, 8.6, M.busYellow, false);
    addBus(-31, 45.8, 5.2, M.busBlue, true);
  })();

  /* ---------- I ❤ ACE LAWN (east inside the gate) ---------- */
  (function buildILoveACE() {
    pushGround(M.lawn, 23, 15, 25, 0.04, 53.5, 6);
    /* low hedge border + backdrop hedge behind the letters */
    pushBox(M.hedge, 23.4, 0.6, 0.7, 25, 0.34, 61.1);
    pushBox(M.hedge, 0.7, 0.6, 15, 13.4, 0.34, 53.5);
    pushBox(M.hedge, 0.7, 0.6, 15, 36.6, 0.34, 53.5);
    pushBox(M.hedge, 13.6, 1.25, 0.9, 25, 0.66, 48.6);
    pushBox(M.hedge, 13.6, 0.5, 0.9, 25, 0.27, 59.6);
    addSign('iloveace', 12.8, 4.3, 25, 2.25, 50.4, 0);
    /* palms + pots flanking the lawn */
    for (const p of [[16.6, 58.4], [33.4, 58.4], [16.6, 49.6], [33.4, 49.6]]) {
      pushGeo(M.cream, new THREE.CylinderGeometry(0.65, 0.5, 0.7, 10), p[0], 0.35, p[1]);
    }
  })();

  /* ---------- SPORTS ZONE (east near gate) ---------- */
  (function buildSports() {
    pushGround(M.earth, 35, 39, 53, 0.03, 42.5, 8);
    /* painted basketball court */
    const cx = 52, cz = 50;
    const courtGeo = new THREE.PlaneGeometry(15, 10);
    courtGeo.rotateX(-Math.PI / 2);
    courtGeo.translate(cx, 0.075, cz);
    bucketOf(M.court, false, true).geos.push(courtGeo);
    /* chain-link fence around the court */
    const x1 = 43.3, x2 = 60.7, z1 = 43.7, z2 = 56.3, fh = 2.7;
    pushPanel(M.fence, x2 - x1, fh, cx, fh / 2 + 0.05, z2, 0, 0.8, 0.8);
    pushPanel(M.fence, x2 - x1, fh, cx, fh / 2 + 0.05, z1, Math.PI, 0.8, 0.8);
    pushPanel(M.fence, z2 - z1, fh, x1, fh / 2 + 0.05, cz, -Math.PI / 2, 0.8, 0.8);
    pushPanel(M.fence, z2 - z1, fh, x2, fh / 2 + 0.05, cz, Math.PI / 2, 0.8, 0.8);
    for (const px of [x1, cx, x2]) for (const pz of [z1, z2]) pushBox(M.hedge, 0.2, fh + 0.2, 0.2, px, (fh + 0.2) / 2, pz);
    for (const pz of [cz]) for (const px of [x1, x2]) pushBox(M.hedge, 0.2, fh + 0.2, 0.2, px, (fh + 0.2) / 2, pz);
    pushBox(M.hedge, x2 - x1 + 0.3, 0.12, 0.12, cx, fh + 0.12, z2);
    pushBox(M.hedge, x2 - x1 + 0.3, 0.12, 0.12, cx, fh + 0.12, z1);
    pushBox(M.hedge, 0.12, 0.12, z2 - z1 + 0.3, x1, fh + 0.12, cz);
    pushBox(M.hedge, 0.12, 0.12, z2 - z1 + 0.3, x2, fh + 0.12, cz);
    /* court hoops */
    for (const side of [-1, 1]) {
      pushBox(M.steel, 0.16, 3.0, 0.16, cx + side * 7.1, 1.5, cz);
      pushBox(M.white, 0.14, 1.0, 1.7, cx + side * 6.6, 3.15, cz);
      pushGeo(M.gateRed, new THREE.TorusGeometry(0.34, 0.05, 6, 12), cx + side * 6.15, 2.95, cz, { rx: Math.PI / 2 });
    }
    /* cricket nets: three green-framed lanes on red earth */
    for (let lane = 0; lane < 3; lane++) {
      const lz = 31.6 + lane * 4.2, lx1 = 46.4, lx2 = 55.2, lh = 2.5, lw = 3.4;
      for (const px of [lx1, lx2]) for (const pz of [lz - lw / 2, lz + lw / 2]) pushBox(M.hedge, 0.16, lh, 0.16, px, lh / 2 + 0.05, pz);
      pushBox(M.hedge, lx2 - lx1 + 0.16, 0.14, 0.14, (lx1 + lx2) / 2, lh + 0.05, lz - lw / 2);
      pushBox(M.hedge, lx2 - lx1 + 0.16, 0.14, 0.14, (lx1 + lx2) / 2, lh + 0.05, lz + lw / 2);
      pushPanel(M.fence, lx2 - lx1, lw, (lx1 + lx2) / 2, lh + 0.03, lz, 0, 0.8, 0.8, { rx: -Math.PI / 2 });
      pushPanel(M.fence, lx2 - lx1, lh, (lx1 + lx2) / 2, lh / 2 + 0.05, lz - lw / 2, 0, 0.8, 0.8);
      pushPanel(M.fence, lx2 - lx1, lh, (lx1 + lx2) / 2, lh / 2 + 0.05, lz + lw / 2, 0, 0.8, 0.8);
      pushPanel(M.fence, lw, lh, lx2, lh / 2 + 0.05, lz, Math.PI / 2, 0.8, 0.8);
      pushGround(M.clay, 7.6, 1.7, (lx1 + lx2) / 2, 0.06, lz, 4);
    }
    /* open gym bars */
    const gy = 36.5, gx = 64.5;
    for (const px of [gx - 2.2, gx + 2.2]) {
      for (const pz of [gy - 1.5, gy + 1.5]) pushBox(M.yellow, 0.16, 2.7, 0.16, px, 1.35, pz);
      pushBox(M.yellow, 0.14, 0.14, 3.3, px, 2.66, gy);
      pushBox(M.gateRed, 0.12, 0.12, 3.0, px, 2.0, gy);
      pushBox(M.blue, 0.12, 0.12, 3.0, px, 1.35, gy);
      pushBox(M.yellow, 0.12, 0.12, 2.4, px, 1.7, gy);
    }
    pushBox(M.yellow, 4.6, 0.14, 0.14, gx, 2.66, gy - 1.5);
    pushBox(M.yellow, 4.6, 0.14, 0.14, gx, 2.66, gy + 1.5);
    /* floodlight poles */
    for (const f of [[38.6, 60.6, 0.8], [68.4, 25.4, -0.8]]) {
      pushBox(M.steel, 0.22, 10.4, 0.22, f[0], 5.2, f[1]);
      pushBox(M.steel, 3.2, 0.22, 0.22, f[0], 10.2, f[1], { ry: f[2] });
      for (let i = -1; i <= 1; i++) {
        pushBox(M.lamp, 0.7, 0.34, 0.8, f[0] + Math.cos(f[2]) * i * 1.1, 10.0, f[1] - Math.sin(f[2]) * i * 1.1);
      }
    }
  })();

  /* ---------- CENTRAL GARDEN + benches (west of avenue) ---------- */
  (function buildGarden() {
    /* circular plaza with radial paths */
    pushGeo(M.stone, new THREE.CircleGeometry(5.4, 20).rotateX(-Math.PI / 2), -18.5, 0.042, 40.5);
    pushGeo(M.foot, new THREE.RingGeometry(5.4, 6.4, 20).rotateX(-Math.PI / 2), -18.5, 0.044, 40.5);
    for (const ang of [0.2, 1.3, 2.5, 3.8]) {
      const dx = Math.cos(ang), dz = Math.sin(ang);
      for (let k = 0; k < 6; k++) {
        pushGeo(M.stone, new THREE.CircleGeometry(1.05 - k * 0.12, 10).rotateX(-Math.PI / 2), -18.5 + dx * (6.6 + k * 1.55), 0.043, 40.5 + dz * (6.6 + k * 1.55));
      }
    }
    /* hedges arcs (boxes) + benches */
    for (const h of [[-11.6, 34, 1.0, 7.6], [-11.6, 47.5, 1.0, 7.2], [-25.4, 39, 1.0, 8], [-18.4, 51.6, 9.6, 1.0], [-18.4, 29.6, 9.6, 1.0]]) {
      pushBox(M.hedge, h[2], 0.8, h[3], h[0], 0.42, h[1]);
    }
    for (const b of [[-13.6, 38.4, 0.5], [-13.6, 44.4, 0.5], [-23.2, 36.6, 1.9], [-21.6, 46.4, 0.9]]) {
      pushBox(M.wood, 1.7, 0.14, 0.62, b[0], 0.62, b[1], { ry: b[2] });
      pushBox(M.dark, 1.4, 0.44, 0.14, b[0], 0.32, b[1], { ry: b[2] });
    }
    pushGeo(M.blue, new THREE.CylinderGeometry(2.6, 2.8, 0.55, 14), -18.5, 0.3, 40.5);
    pushGeo(M.stone, new THREE.CylinderGeometry(2.2, 2.2, 0.12, 14), -18.5, 0.6, 40.5);
  })();

  /* ---------- PERIMETER WALLS + HEDGES ---------- */
  (function buildPerimeter() {
    function wallRun(x1, z1, x2, z2, horizontal) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      if (horizontal) {
        pushBox(M.cream, len, 2.6, 0.55, cx, 1.3, cz);
        pushBox(M.cream, len, 0.24, 0.75, cx, 2.72, cz);
        for (let x = x1; x <= x2 + 0.01; x += 11) {
          pushBox(M.brick, 1.2, 3.3, 1.2, x, 1.65, cz);
          pushBox(M.white, 1.4, 0.22, 1.4, x, 3.4, cz);
        }
      } else {
        pushBox(M.cream, 0.55, 2.6, len, cx, 1.3, cz);
        pushBox(M.cream, 0.75, 0.24, len, cx, 2.72, cz);
        for (let z = z1; z <= z2 + 0.01; z += 11) {
          pushBox(M.brick, 1.2, 3.3, 1.2, cx, 1.65, z);
          pushBox(M.white, 1.4, 0.22, 1.4, cx, 3.4, z);
        }
      }
    }
    wallRun(-74, -76, 74, -76, true);
    wallRun(-74, -76, -74, 64, false);
    wallRun(74, -76, 74, 64, false);
    wallRun(-74, 64, -25, 64, true);
    wallRun(25, 64, 74, 64, true);
    /* hedges just inside the front and side walls */
    pushBox(M.hedge, 46, 1.1, 1.1, -48, 0.55, 62.2);
    pushBox(M.hedge, 46, 1.1, 1.1, 48, 0.55, 62.2);
    pushBox(M.hedge, 1.2, 1.1, 128, -72.2, 0.55, -6);
    pushBox(M.hedge, 1.2, 1.1, 128, 72.2, 0.55, -6);
    pushBox(M.hedge, 138, 1.1, 1.2, 0, 0.55, -74.2);
    /* low hedges + planters along the avenue footpaths */
    for (const z of [48, 36, 12, 0, -14]) {
      for (const side of [-1, 1]) {
        pushBox(M.hedge, 1.0, 0.7, 5.2, side * 11.75, 0.38, z);
        pushBox(M.cream, 1.2, 0.28, 5.4, side * 11.75, 0.14, z);
      }
    }
  })();

  /* =====================================================================
     LANDSCAPING — instanced rain trees, royal palms, flowers
     ===================================================================== */
  const EXCL = [
    [-15, 15, -36, 134], [-24, 24, -64, -29], [-71, -27, -49, -8],
    [-63, -26, 1, 29], [27, 71, -45, -6], [29, 71, -1, 30],
    [-71, -24, 26, 51], [-71, -25, 49, 65], [35, 73, 21, 65],
    [12, 38, 43, 63], [-72, -21, -74, -53], [31, 72, -73, -51],
    [-28, -7, 26, 55], [-28, -10, 52, 63]
  ];
  function blocked(x, z, pad) {
    pad = pad || 0;
    for (const r of EXCL) {
      if (x > r[0] - pad && x < r[1] + pad && z > r[2] - pad && z < r[3] + pad) return true;
    }
    return false;
  }

  const treeSpots = [];
  /* perimeter belt + scattered clusters (seeded, repeatable) */
  /* roadside rain trees along the approach road outside the gate
     (east side set back so the gate sign stays readable from the outside view) */
  for (const side of [-1, 1]) {
    for (let z = 73; z <= 131; z += 9.2) {
      if (side < 0 || z >= 99) {
        treeSpots.push({ x: side * rr(17.8, 20.0), z: z + rr(-1.6, 1.6), h: rr(6.2, 8.6), r: rr(3.8, 5.2), tone: Math.floor(rnd() * 6) });
      }
      if (rnd() > 0.35) {
        const bx = side > 0 && z < 99 ? rr(31, 37) : rr(25, 31);
        treeSpots.push({ x: side * bx, z: z + rr(-3, 3), h: rr(5.6, 8.0), r: rr(3.4, 4.8), tone: Math.floor(rnd() * 6) });
      }
    }
  }
  for (let i = 0; i < 3200 && treeSpots.length < 128; i++) {
    const x = rr(-69, 69), z = rr(-71, 60);
    if (blocked(x, z, 2.4)) continue;
    let ok = true;
    for (const t of treeSpots) {
      const dx = t.x - x, dz = t.z - z;
      if (dx * dx + dz * dz < 21) { ok = false; break; }
    }
    if (!ok) continue;
    /* keep the avenue corridor open besides the palms */
    if (Math.abs(x) < 17.5 && z > -32 && z < 66) continue;
    treeSpots.push({ x, z, h: rr(5.2, 8.2), r: rr(3.0, 4.8), tone: Math.floor(rnd() * 6) });
  }
  /* a few deliberate shade trees inside the campus lawns */
  for (const p of [[-17.5, 18, 6.8, 4.0], [17, 32, 6.4, 3.8], [-67, 8, 7.0, 4.2], [67, -2, 7.3, 4.4], [-68, -54, 6.2, 3.6], [68, -50, 6.4, 3.8], [-24, -52, 6.6, 3.8], [24, -44, 6.2, 3.6]]) {
    treeSpots.push({ x: p[0], z: p[1], h: p[2], r: p[3], tone: treeSpots.length % 6 });
  }

  const leafPalette = ['#3f7a2e', '#4d8a37', '#356b28', '#5a9640', '#2f6024', '#6d9a3c'];
  (function buildTrees() {
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 1, 6);
    const parts = [];
    const blobs = [[0, 0, 0, 1], [0.78, -0.24, 0.2, 0.72], [-0.72, -0.2, -0.24, 0.68], [0.08, 0.48, -0.08, 0.64]];
    for (const b of blobs) {
      const g = new THREE.SphereGeometry(1, 7, 5);
      g.scale(b[3], b[3] * 0.82, b[3]);
      g.translate(b[0], b[1], b[2]);
      parts.push(g);
    }
    const canopyGeo = mergeGeometries(parts, false);
    const trunkT = [], canopyT = [], colors = [];
    for (const t of treeSpots) {
      trunkT.push({ x: t.x, y: t.h / 2, z: t.z, sx: 1, sy: t.h, sz: 1 });
      canopyT.push({ x: t.x, y: t.h + t.r * 0.42, z: t.z, sx: t.r, sy: t.r, sz: t.r, ry: rnd() * 6.28 });
      colors.push(leafPalette[t.tone]);
    }
    instanced(trunkGeo, M.trunk, trunkT, null, true, false);
    instanced(canopyGeo, M.leaf, canopyT, colors, true, false);
  })();

  /* royal palms */
  const palmSpots = [];
  for (let z = 56; z >= -24; z -= 8) {
    palmSpots.push({ x: 12.5, z, h: rr(8.6, 10.4) });
    if (z < 34 || z > 48) palmSpots.push({ x: -12.5, z, h: rr(8.6, 10.4) });
  }
  for (const p of [
    [-14.5, -34.4], [-7, -35.2], [7, -35.2], [14.5, -34.4],
    [-61, 19], [-26.5, 11], [36.4, 29.2], [62.8, 29.2],
    [-52, -27], [-45.5, -16.5], [-62.5, -55.6], [-39.5, -55.6],
    [41, -55.2], [61.8, -55.2], [-59.6, 43.6], [-24.4, 31.2],
    [-24.6, 35.6], [-24.8, 46.4], [40.2, 44.2], [-66.5, 26.5],
    [67.5, 30.5], [-68.5, 57.2], [8.5, 44.5]
  ]) {
    palmSpots.push({ x: p[0], z: p[1], h: rr(8.4, 10.6) });
  }
  (function buildPalms() {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.3, 1, 6);
    const fronds = [];
    for (let k = 0; k < 9; k++) {
      const g = new THREE.ConeGeometry(0.4, 2.95, 4);
      g.translate(0, 1.48, 0);
      g.rotateX(1.86);
      g.rotateY(k * Math.PI * 2 / 9);
      fronds.push(g);
    }
    const crownGeo = mergeGeometries(fronds, false);
    const trunkT = [], crownT = [], colors = [];
    const pcolors = ['#3e7b34', '#4a8b3b', '#356f2f', '#5b923f'];
    for (const p of palmSpots) {
      trunkT.push({ x: p.x, y: p.h / 2, z: p.z, sx: 1, sy: p.h, sz: 1 });
      crownT.push({ x: p.x, y: p.h + 0.1, z: p.z, sx: rr(0.82, 1.04), sy: rr(0.82, 1.04), sz: rr(0.82, 1.04), ry: rnd() * 6.28 });
      colors.push(pcolors[Math.floor(rnd() * pcolors.length)]);
    }
    instanced(trunkGeo, M.palmTrunk, trunkT, null, true, false);
    instanced(crownGeo, M.palmLeaf, crownT, colors, true, false);
  })();

  /* flower beds (instanced octahedra, one draw call) */
  (function buildFlowers() {
    const spots = [];
    const cols = ['#e0568a', '#f08a2e', '#f2c53d', '#e34b3e', '#f5f0e2', '#c94b9a'];
    const add = (x, z) => spots.push({ x: x + rr(-0.5, 0.5), z: z + rr(-0.7, 0.7), c: cols[Math.floor(rnd() * cols.length)], s: rr(0.75, 1.25) });
    for (let z = 58; z >= -30; z -= 2.2) { add(-7.3, z); add(7.3, z); }
    for (let i = 0; i < 44; i++) {
      const a = rnd() * Math.PI * 2, r = 6.8 + rnd() * 4.6;
      add(-18.5 + Math.cos(a) * r, 40.5 + Math.sin(a) * r);
    }
    for (let x = 14.5; x <= 35.5; x += 1.4) { add(x, 60.4); add(x, 48.2); }
    for (let i = 0; i < 22; i++) { add(rr(-30, 30), rr(-32, -28.6)); }
    for (let i = 0; i < 14; i++) { add(rr(-60, -28), rr(25.2, 26.2)); }
    for (let i = 0; i < 14; i++) { add(rr(34, 66), rr(24.6, 25.8)); }
    for (let i = 0; i < 14; i++) { add(rr(-24, -10), rr(62.4, 63.2)); }
    for (let i = 0; i < 14; i++) { add(rr(10, 24), rr(62.4, 63.2)); }
    const geo = new THREE.OctahedronGeometry(0.38, 0);
    geo.scale(1, 0.85, 1);
    const t = spots.map(s => ({ x: s.x, y: 0.42, z: s.z, sx: s.s, sy: s.s, sz: s.s, ry: rnd() * 6.28 }));
    instanced(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), t, spots.map(s => s.c), false, false);
  })();

  /* merge all static geometry per material + all signs into one atlas batch */
  const mergedBatches = finalizeBatches();
  const signBatches = finalizeSigns();

  /* =====================================================================
     LANDMARK LABELS (projected HTML overlay) + POSES
     ===================================================================== */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const VIEWPOINTS = {};
  for (const s of STOPS) VIEWPOINTS[s.id] = { name: s.name, pos: s.pos, tgt: s.tgt, fov: s.fov };

  const labelEls = [];
  (function buildLabels() {
    if (!labelsLayer) return;
    for (const s of STOPS) {
      const el = document.createElement('span');
      el.className = 'campusLabel';
      el.dataset.landmark = s.id;
      el.textContent = s.name.replace(' · Mallikarjuna', '');
      labelsLayer.appendChild(el);
      labelEls.push({ el, x: s.label[0], y: s.label[1], z: s.label[2], w: 88 });
    }
  })();
  const _proj = new THREE.Vector3();
  const _dist = new THREE.Vector3();
  let sizeW = 1, sizeH = 1;
  function updateLabels() {
    if (!labelsLayer) return;
    if (!labelsOn) { labelsLayer.hidden = true; return; }
    labelsLayer.hidden = false;
    const items = [];
    for (const l of labelEls) {
      _proj.set(l.x, l.y, l.z).project(camera);
      const behind = _proj.z > 1 || _proj.z < -1;
      const px = (_proj.x * 0.5 + 0.5) * sizeW;
      const py = (-_proj.y * 0.5 + 0.5) * sizeH;
      if (behind || px < -60 || px > sizeW + 60 || py < -40 || py > sizeH + 40) {
        l.el.style.visibility = 'hidden';
        continue;
      }
      const d = _dist.set(l.x, l.y, l.z).distanceTo(camera.position);
      const half = (l.w || 88) / 2 + 5;
      const cx = sizeW > half * 2 ? clamp(px, half, sizeW - half) : sizeW / 2;
      const cy = clamp(py, 24, sizeH - 8);
      items.push({ l, cx, cy, d, half });
    }
    /* nearest labels win; hide any that would collide with one already placed */
    items.sort((a, b) => a.d - b.d);
    const placed = [];
    for (const it of items) {
      const h = it.l.w ? 24 : 22;
      const x1 = it.cx - it.half * 0.82, x2 = it.cx + it.half * 0.82, y1 = it.cy - h - 2, y2 = it.cy;
      let clash = false;
      for (const r of placed) {
        if (x1 < r.x2 && x2 > r.x1 && y1 < r.y2 && y2 > r.y1) { clash = true; break; }
      }
      if (clash) { it.l.el.style.visibility = 'hidden'; continue; }
      placed.push({ x1, x2, y1, y2 });
      it.l.el.style.visibility = 'visible';
      it.l.el.style.opacity = it.d > 290 ? '0.5' : '1';
      it.l.el.style.transform = 'translate3d(' + it.cx.toFixed(1) + 'px,' + it.cy.toFixed(1) + 'px,0) translate(-50%,-105%)';
    }
  }

  /* =====================================================================
     COLOR GRADING PIPELINE (ACES filmic + EffectComposer grade pass)
     ===================================================================== */
  const GradeShader = {
    uniforms: {
      tDiffuse: { value: null },
      uContrast: { value: 1.07 },
      uSaturation: { value: 1.12 },
      uVignette: { value: 0.22 },
      uShadowTint: { value: new THREE.Vector3(0.94, 0.98, 1.05) },
      uHighlightTint: { value: new THREE.Vector3(1.05, 1.01, 0.94) },
      uLift: { value: new THREE.Vector3(0.015, 0.012, 0.008) }
    },
    vertexShader: [
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = uv;',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D tDiffuse;',
      'uniform float uContrast;',
      'uniform float uSaturation;',
      'uniform float uVignette;',
      'uniform vec3 uShadowTint;',
      'uniform vec3 uHighlightTint;',
      'uniform vec3 uLift;',
      'varying vec2 vUv;',
      'void main() {',
      '  vec4 tex = texture2D(tDiffuse, vUv);',
      '  vec3 c = tex.rgb;',
      '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
      '  float sw = 1.0 - smoothstep(0.0, 0.58, l);',
      '  float hw = smoothstep(0.42, 1.0, l);',
      '  c *= mix(vec3(1.0), uShadowTint, sw);',
      '  c = mix(c, c * uHighlightTint, hw);',
      '  c = (c - 0.5) * uContrast + 0.5;',
      '  l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
      '  c = mix(vec3(l), c, uSaturation);',
      '  c += uLift * (1.0 - c);',
      '  vec2 d = vUv - 0.5;',
      '  float vig = 1.0 - uVignette * smoothstep(0.34, 0.92, length(d) * 1.25);',
      '  c *= vig;',
      '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
      '}'
    ].join('\n')
  };
  const renderTarget = new THREE.WebGLRenderTarget(2, 2, {
    type: THREE.HalfFloatType,
    samples: smallScreen ? 0 : 4
  });
  try {
    composer = new EffectComposer(renderer, renderTarget);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new OutputPass());
    gradePass = new ShaderPass(GradeShader);
    composer.addPass(gradePass);
  } catch (err) {
    composer = null;
    gradePass = null;
  }
  function setGrade(day) {
    if (!gradePass) return;
    const u = gradePass.uniforms;
    if (day) {
      u.uContrast.value = 1.075; u.uSaturation.value = 1.13; u.uVignette.value = 0.22;
      u.uShadowTint.value.set(0.93, 0.975, 1.06);
      u.uHighlightTint.value.set(1.055, 1.012, 0.94);
      u.uLift.value.set(0.015, 0.012, 0.007);
    } else {
      u.uContrast.value = 1.10; u.uSaturation.value = 1.06; u.uVignette.value = 0.38;
      u.uShadowTint.value.set(0.88, 0.965, 1.12);
      u.uHighlightTint.value.set(1.055, 1.0, 0.93);
      u.uLift.value.set(0.004, 0.009, 0.018);
    }
  }

  /* =====================================================================
     THEME (day golden-hour / night blue-hour), RESIZE, CONTROLS
     ===================================================================== */
  for (const m of FACADE_MATS) {
    m.emissive = new THREE.Color(0xffb866);
    m.emissiveIntensity = 0;
    m.emissiveMap = m.map;
    m.needsUpdate = true;
  }
  const HIGHLIGHT = 0x17345c;

  function applyTheme(isNight) {
    night = !!isNight;
    if (night) {
      if (scene.fog) { scene.fog.color.setHex(0x0b1322); scene.fog.near = 110; scene.fog.far = 390; }
      skyMat.map = skyNightTex; skyMat.needsUpdate = true;
      hemi.color.setHex(0x4a6696); hemi.groundColor.setHex(0x1e2838); hemi.intensity = 0.86;
      sunLight.color.setHex(0x9fb6e8); sunLight.intensity = 0.9;
      sunLight.position.set(62, 98, -48);
      fillLight.color.setHex(0xff9a5c); fillLight.intensity = 0.3;
      fillLight.position.set(-70, 42, 80);
      for (const m of FACADE_MATS) m.emissiveIntensity = 0.5;
      M.glassDark.emissiveIntensity = 1.25;
      M.lamp.emissiveIntensity = 2.7;
      M.lamp.color.setHex(0xffe2a8);
      M.court.color.setHex(0x8a7f80);
      M.cloud.color.setHex(0x33415f); M.cloud.opacity = 0.32;
      M.star.opacity = 0.92; stars.visible = true;
      M.sun.opacity = 0; M.moon.opacity = 0.95;
      renderer.toneMappingExposure = 1.08;
    } else {
      if (scene.fog) { scene.fog.color.setHex(0xf1d7b4); scene.fog.near = 175; scene.fog.far = 470; }
      skyMat.map = skyDayTex; skyMat.needsUpdate = true;
      hemi.color.setHex(0xdceeff); hemi.groundColor.setHex(0x9a8258); hemi.intensity = 0.95;
      sunLight.color.setHex(0xffeac8); sunLight.intensity = 2.5;
      sunLight.position.set(-80, 110, 74);
      fillLight.color.setHex(0xffd8b8); fillLight.intensity = 0.42;
      fillLight.position.set(90, 48, -50);
      for (const m of FACADE_MATS) m.emissiveIntensity = 0;
      M.glassDark.emissiveIntensity = 0.15;
      M.lamp.emissiveIntensity = 0.25;
      M.lamp.color.setHex(0xfff0d0);
      M.court.color.setHex(0xffffff);
      M.cloud.color.setHex(0xffffff); M.cloud.opacity = 0.82;
      M.star.opacity = 0; stars.visible = false;
      M.sun.opacity = 0.95; M.moon.opacity = 0;
      renderer.toneMappingExposure = 1.06;
    }
    setGrade(!night);
    if (booted) renderer.shadowMap.needsUpdate = true;
  }

  function resize() {
    sizeW = Math.max(1, stage.clientWidth);
    sizeH = Math.max(1, stage.clientHeight);
    baseDpr = Math.min(window.devicePixelRatio || 1, dprCap);
    dpr = Math.max(1, +(baseDpr * dprScale).toFixed(3));
    renderer.setPixelRatio(dpr);
    renderer.setSize(sizeW, sizeH, false);
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(sizeW, sizeH);
    }
    camera.aspect = sizeW / sizeH;
    camera.updateProjectionMatrix();
    for (const l of labelEls) l.w = l.el.offsetWidth || 88;
  }
  function fovFit(baseFov) {
    if (camera.aspect >= 1.15) return baseFov;
    const k = Math.min(1.42, 1.15 / Math.max(0.45, camera.aspect));
    return Math.min(72, baseFov * k);
  }
  function overviewScale() {
    const a = camera.aspect || 1;
    const s = a < 1.2 ? 1 + (1.2 - a) * 0.78 : 1;
    return Math.min(1.85, s);
  }

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.085;
  controls.enablePan = false;
  controls.minDistance = 9;
  controls.maxDistance = 520;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI * 0.497;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.autoRotateSpeed = 0.55;
  controls.target.set(0, 6.4, 66);
  canvas.style.touchAction = 'pan-y';
  canvas.tabIndex = 0;

  /* ---------- state helpers & UI ---------- */
  let orbitWanted = false;
  let settleLeft = 0;
  function showEnterOverlay(on) {
    if (enteringEl) enteringEl.hidden = !on;
    if (on && enterBarEl) enterBarEl.style.transform = 'scaleX(0)';
  }
  function updateUI() {
    stage.dataset.mode = mode;
    if (enterBtn) {
      const on = mode === 'enter' || mode === 'entered';
      enterBtn.classList.toggle('active', on);
      enterBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (overviewBtn) {
      const on = mode === 'overview';
      overviewBtn.classList.toggle('active', on);
      overviewBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (orbitBtn) {
      orbitBtn.classList.toggle('active', autoOrbit);
      orbitBtn.setAttribute('aria-pressed', autoOrbit ? 'true' : 'false');
      orbitBtn.textContent = autoOrbit ? '⟳ Orbit on' : '⟳ Orbit off';
      orbitBtn.disabled = reduced;
      orbitBtn.title = reduced ? 'Auto-orbit is off while reduced motion is enabled' : 'Toggle the slow overview orbit';
    }
    for (const b of viewBtns) {
      const on = activeView === b.dataset.campusView;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (labelsBtn) {
      labelsBtn.classList.toggle('active', labelsOn);
      labelsBtn.setAttribute('aria-pressed', labelsOn ? 'true' : 'false');
      labelsBtn.textContent = labelsOn ? '🏷 Labels on' : '🏷 Labels off';
    }
    if (labelsLayer) labelsLayer.hidden = !labelsOn;
  }

  /* ---------- tween engine ---------- */
  function arcCurve(a, b, lift) {
    const mid = a.clone().lerp(b, 0.5);
    const dist = a.distanceTo(b);
    mid.y += Math.max(0.8, dist * (lift || 0.08));
    return new THREE.CatmullRomCurve3([a.clone(), mid, b.clone()], false, 'catmullrom', 0.4);
  }
  function applyTweenAt(e) {
    if (!tween) return;
    const p = tween.posCurve.getPoint(e);
    const tg = tween.tgtCurve.getPoint(e);
    camera.position.copy(p);
    controls.target.copy(tg);
    camera.lookAt(tg);
    camera.fov = clamp(tween.fovStart + (tween.fovEnd - tween.fovStart) * e, 18, 85);
    camera.updateProjectionMatrix();
    if (tween.onProgress) tween.onProgress(e);
  }
  function finishTween() {
    if (!tween) return;
    const done = tween.done;
    const entering = tween.entering;
    applyTweenAt(1);
    tween = null;
    controls.enabled = true;
    controls.update();
    if (entering) showEnterOverlay(false);
    if (done) done();
  }
  function startTween(opts) {
    autoOrbit = false;
    controls.autoRotate = false;
    controls.enabled = false;
    settleLeft = 0;
    if (!opts.entering) showEnterOverlay(false);
    tween = {
      posCurve: opts.posCurve,
      tgtCurve: opts.tgtCurve,
      fovStart: camera.fov,
      fovEnd: opts.fovEnd,
      dur: opts.dur,
      elapsed: 0,
      onProgress: opts.onProgress || null,
      done: opts.done || null,
      entering: !!opts.entering
    };
    if (reduced || opts.dur <= 0) {
      finishTween();
      draw();
      return;
    }
    ensureLoop();
  }

  /* ---------- flight paths ---------- */
  const OUTSIDE_POS = V3(0, 8.6, 122);
  const OUTSIDE_TGT = V3(0, 6.4, 66);
  const ENTER_POS = new THREE.CatmullRomCurve3([
    V3(0, 9.4, 128), V3(0, 9.2, 104), V3(0, 8.6, 86), V3(0, 6.9, 71),
    V3(0, 6.4, 55), V3(0, 8.2, 40), V3(0, 11.8, 20), V3(0, 14.0, 8)
  ], false, 'catmullrom', 0.5);
  const ENTER_TGT = new THREE.CatmullRomCurve3([
    V3(0, 6.4, 64), V3(0, 7.4, 46), V3(0, 9.2, 16), V3(0, 11.8, -42)
  ], false, 'catmullrom', 0.5);
  const ENTER_FOV = 52;

  /* ---------- actions ---------- */
  function clearSelection() {
    guideSelected = null;
    tourOn = false;
    renderGuide();
  }
  function enterCampus() {
    if (!booted || lost || !controls) return;
    clearSelection();
    activeView = '';
    orbitWanted = false;
    mode = 'enter';
    setStatus('Entering campus — gliding under the gate canopy and down the avenue…');
    if (!reduced) showEnterOverlay(true);
    updateUI();
    startTween({
      posCurve: ENTER_POS,
      tgtCurve: ENTER_TGT,
      fovEnd: fovFit(ENTER_FOV),
      dur: 6.0,
      entering: true,
      onProgress(e) { if (enterBarEl) enterBarEl.style.transform = 'scaleX(' + e.toFixed(3) + ')'; },
      done() {
        showEnterOverlay(false);
        mode = 'entered';
        activeView = '';
        setStatus('Inside campus · facing Academic Block 1 “Mallikarjuna” — pick any block in the guide');
        updateUI();
      }
    });
  }

  function overviewCampus(opts) {
    opts = opts || {};
    if (!booted || lost || !controls) return;
    clearSelection();
    activeView = '';
    mode = 'overview';
    orbitWanted = opts.orbit !== false && !reduced;
    const target = V3(0, 3, -5);
    const off = V3(96, 82, 126).multiplyScalar(overviewScale());
    const endPos = target.clone().add(off);
    setStatus(reduced ? 'Complete overview · static frame' : 'Pulling back to the complete overview…');
    updateUI();
    startTween({
      posCurve: arcCurve(camera.position.clone(), endPos, 0.06),
      tgtCurve: new THREE.CatmullRomCurve3([controls.target.clone(), controls.target.clone().lerp(target, 0.5), target.clone()], false, 'catmullrom', 0.3),
      fovEnd: fovFit(42),
      dur: reduced ? 0 : 2.0,
      done() {
        mode = 'overview';
        autoOrbit = orbitWanted && !reduced;
        controls.autoRotate = autoOrbit;
        controls.update();
        setStatus(reduced ? 'Complete overview · static (reduced motion)' : (autoOrbit ? 'Complete overview · slow orbit' : 'Complete overview · orbit paused'));
        updateUI();
        if (autoOrbit) ensureLoop();
      }
    });
  }

  function setOrbit(v) {
    if (!booted || lost) return;
    orbitWanted = !!v && !reduced;
    if (mode === 'overview' && !tween) {
      autoOrbit = orbitWanted;
      controls.autoRotate = autoOrbit;
      if (autoOrbit) { interacting = false; settleLeft = 0; ensureLoop(); }
      else draw();
      setStatus(autoOrbit ? 'Complete overview · slow orbit' : 'Complete overview · orbit paused');
    } else if (v) {
      overviewCampus({ orbit: true });
    }
    updateUI();
  }

  function showView(id) {
    if (!booted || lost || !controls) return;
    const vp = VIEWPOINTS[id];
    if (!vp) return;
    const stop = STOP_BY_ID[id];
    activeView = id;
    guideSelected = id;
    mode = 'viewpoint';
    orbitWanted = false;
    autoOrbit = false;
    controls.autoRotate = false;
    renderGuide();
    const endPos = V3(vp.pos[0], vp.pos[1], vp.pos[2]);
    const endTgt = V3(vp.tgt[0], vp.tgt[1], vp.tgt[2]);
    setStatus('Moving to ' + vp.name + '…');
    updateUI();
    startTween({
      posCurve: arcCurve(camera.position.clone(), endPos, 0.1),
      tgtCurve: new THREE.CatmullRomCurve3([controls.target.clone(), controls.target.clone().lerp(endTgt, 0.5), endTgt.clone()], false, 'catmullrom', 0.3),
      fovEnd: fovFit(vp.fov),
      dur: reduced ? 0 : 1.35,
      done() {
        mode = 'viewpoint';
        setStatus(vp.name + ' · stop ' + (stop.index + 1) + ' of ' + STOPS.length + (tourOn ? ' · guided tour' : ' · drag to look around'));
        updateUI();
      }
    });
  }

  function setLabels(v) {
    labelsOn = typeof v === 'boolean' ? v : !labelsOn;
    updateUI();
    draw();
    return labelsOn;
  }

  /* ---------- loop control (runs only while something is moving) ---------- */
  function shouldRun() {
    if (!booted || lost || reduced || !viewActive || !stageVisible || document.hidden) return false;
    return !!tween || autoOrbit || interacting || settleLeft > 0;
  }
  function ensureLoop() {
    if (!shouldRun() || raf) return;
    running = true;
    lastTs = 0;
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    running = false;
    lastTs = 0;
  }
  function draw() {
    if (!booted || lost) return;
    renderer.info.reset();
    updateLabels();
    if (composer) composer.render();
    else renderer.render(scene, camera);
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  }
  function step(dt, tSec) {
    clock += dt;
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt * 1.6;
      if (c.position.x > 250) c.position.x = -250;
    }
    if (tween) {
      tween.elapsed += dt;
      const k = clamp(tween.elapsed / tween.dur, 0, 1);
      applyTweenAt(easeInOut(k));
      if (k >= 1) finishTween();
      return;
    }
    if (autoOrbit) {
      controls.autoRotate = true;
      controls.update(dt);
      return;
    }
    if (interacting || settleLeft > 0) {
      const px = camera.position.x, py = camera.position.y, pz = camera.position.z;
      controls.update(dt);
      if (!interacting && settleLeft > 0) {
        settleLeft -= dt;
        const moved = Math.abs(camera.position.x - px) + Math.abs(camera.position.y - py) + Math.abs(camera.position.z - pz);
        if (moved < 1e-4 || settleLeft <= 0) {
          settleLeft = 0;
          if (mode === 'explore') { mode = 'viewpoint'; setStatus('Exploring the campus · drag to orbit, pinch to zoom'); updateUI(); }
        }
      }
    }
  }
  function adaptQuality(dt) {
    if (reduced) return;
    frameAccum += dt; frameSamples++;
    if (frameSamples >= 42) {
      const avg = frameAccum / frameSamples;
      frameAccum = 0; frameSamples = 0;
      if (avg > 0.034 && dprScale > 0.63) {
        dprScale = Math.max(0.62, dprScale * 0.84);
        resize();
      }
    }
  }
  function frame(ts) {
    raf = 0;
    if (!shouldRun()) { running = false; return; }
    const dt = Math.min(0.25, lastTs ? Math.max(0, (ts - lastTs) / 1000) : 0.016);
    lastTs = ts;
    if (ts && dt > 0 && dt < 0.2) adaptQuality(dt);
    step(dt, ts / 1000);
    draw();
    if (shouldRun()) { raf = requestAnimationFrame(frame); }
    else { running = false; }
  }

  /* reduced-motion changes at runtime */
  function onReduceChange() {
    reduced = !!reduceQuery.matches;
    controls.enableDamping = !reduced;
    if (reduced) {
      if (tween) { stopLoop(); finishTween(); draw(); }
      else {
        autoOrbit = false; orbitWanted = false;
        controls.autoRotate = false;
        stopLoop();
        draw();
      }
      if (mode === 'overview') setStatus('Complete overview · static (reduced motion)');
    } else {
      ensureLoop();
    }
    updateUI();
  }
  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
  else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);

  /* ---------- controls interaction ---------- */
  controls.addEventListener('start', () => {
    interacting = true;
    autoOrbit = false; orbitWanted = false;
    controls.autoRotate = false;
    settleLeft = 0;
    if (mode === 'overview' || mode === 'entered') { mode = 'explore'; activeView = ''; }
    setStatus('Exploring · drag to orbit, pinch or scroll to zoom');
    updateUI();
    ensureLoop();
  });
  controls.addEventListener('change', () => {
    if (!running && !raf) draw();
  });
  controls.addEventListener('end', () => {
    interacting = false;
    settleLeft = reduced ? 0 : 1.0;
    if (reduced) draw();
    else ensureLoop();
  });

  /* keyboard orbit for the focusable canvas */
  canvas.addEventListener('keydown', e => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    autoOrbit = false; orbitWanted = false; controls.autoRotate = false;
    if (tween) return;
    const off = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    const stepA = 0.12;
    if (e.key === 'ArrowLeft') sph.theta += stepA;
    else if (e.key === 'ArrowRight') sph.theta -= stepA;
    else if (e.key === 'ArrowUp') sph.phi = clamp(sph.phi - stepA, controls.minPolarAngle, controls.maxPolarAngle);
    else sph.phi = clamp(sph.phi + stepA, controls.minPolarAngle, controls.maxPolarAngle);
    off.setFromSpherical(sph);
    camera.position.copy(controls.target).add(off);
    camera.lookAt(controls.target);
    controls.update();
    if (mode === 'overview' || mode === 'entered') { mode = 'explore'; activeView = ''; }
    setStatus('Exploring · drag to orbit, pinch or zoom');
    updateUI();
    draw();
  });

  /* ---------- view / visibility / resize / theme wiring ---------- */
  let stageVisible = true;
  if ('IntersectionObserver' in window) {
    const stageIO = new IntersectionObserver(entries => {
      const en = entries[0];
      stageVisible = !!(en && en.isIntersecting);
      if (stageVisible) { if (!tween && !autoOrbit && !interacting) draw(); ensureLoop(); }
      else stopLoop();
    }, { threshold: 0.02 });
    stageIO.observe(stage);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else { ensureLoop(); if (!running) draw(); }
  });
  window.addEventListener('rustrush:view', e => {
    viewActive = !!(e.detail && e.detail.name === 'home');
    if (viewActive) {
      resize();
      if (!tween && !autoOrbit && !interacting) draw();
      ensureLoop();
    } else {
      stopLoop();
    }
  });
  window.addEventListener('rustrush:theme', e => {
    const isNight = e.detail && typeof e.detail.night === 'boolean' ? e.detail.night : document.body.classList.contains('night');
    applyTheme(isNight);
    if (!running) draw();
  });
  if ('ResizeObserver' in window) {
    let resizeRaf = 0;
    new ResizeObserver(() => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        resize();
        if (!running) draw();
      });
    }).observe(stage);
  } else {
    window.addEventListener('resize', () => { resize(); if (!running) draw(); });
  }

  /* ---------- button wiring ---------- */
  if (enterBtn) enterBtn.addEventListener('click', enterCampus);
  if (overviewBtn) overviewBtn.addEventListener('click', () => overviewCampus({ orbit: true }));
  if (orbitBtn) orbitBtn.addEventListener('click', () => {
    if (mode === 'overview' && !tween) setOrbit(!autoOrbit);
    else overviewCampus({ orbit: true });
  });
  for (const b of viewBtns) b.addEventListener('click', () => goToStop(b.dataset.campusView));
  if (labelsBtn) labelsBtn.addEventListener('click', () => setLabels());

  /* ---------- boot ---------- */
  let dprScale = 1;
  booted = true;
  stage.classList.add('ready');
  if (loadingEl) loadingEl.hidden = true;
  resize();
  camera.position.copy(OUTSIDE_POS);
  controls.target.copy(OUTSIDE_TGT);
  camera.fov = fovFit(44);
  camera.updateProjectionMatrix();
  camera.lookAt(OUTSIDE_TGT);
  controls.update();
  applyTheme(night);
  renderer.shadowMap.needsUpdate = true;
  mode = 'outside';
  activeView = '';
  setStatus('Outside the main gate · press “Enter campus” or pick any block in the guide');
  renderGuide();
  updateUI();
  draw();

  window.RustCampus = {
    ready: true,
    lost: false,
    enter: enterCampus,
    overview: overviewCampus,
    showView: id => goToStop(id),
    selectStop: id => goToStop(id),
    nextStop, prevStop, startTour, stopTour,
    setOrbit,
    setLabels,
    viewpoints: STOPS.map(s => s.id),
    landmarks: STOPS.map(s => s.name),
    stops: STOPS.map(s => ({ id: s.id, name: s.name, short: s.short })),
    getState() {
      return {
        ready: true,
        lost,
        reduced,
        night,
        mode,
        activeView,
        activeStop: guideSelected,
        guideSelected,
        tourActive: tourOn,
        stopCount: STOPS.length,
        autoOrbit,
        orbitWanted,
        labelsOn,
        tween: !!tween,
        rafActive: running || !!raf,
        interacting,
        viewActive,
        stageVisible,
        visible: !document.hidden,
        width: sizeW,
        height: sizeH,
        fov: +camera.fov.toFixed(1),
        camera: camera.position.toArray().map(n => +n.toFixed(2)),
        target: controls.target.toArray().map(n => +n.toFixed(2)),
        labelsVisible: labelsOn ? labelEls.filter(l => l.el.style.visibility === 'visible').length : 0,
        treeCount: treeSpots.length,
        palmCount: palmSpots.length,
        mergedBatches,
        signBatches,
        composer: !!composer,
        grade: !!gradePass,
        dpr,
        drawCalls: stats.drawCalls,
        triangles: stats.triangles
      };
    }
  };
})();
