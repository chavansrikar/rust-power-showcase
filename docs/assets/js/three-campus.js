/* RustRush 2.0 — ACE Engineering College, Ghatkesar · Stylized 3D Campus + Student Complete Guide
   ----------------------------------------------------------------------------------------------
   Scene features taken directly from the official campus tour (OakXwCxhMkQ) and public
   walk videos (see the Student Complete Guide sources panel). This is a STYLIZED
   illustration, not an official campus map and not a surveyed scale model.

   In the scene (approx. layout, gate at the south end, north = academic core):
   - Main gate as filmed: taller terracotta left wall with Telugu lettering + window, warm
     peach right wall with bronze/silver ACE crest, "ACE Engineering College / UGC
     AUTONOMOUS", flat white slab canopy with floodlights, brick pillars, white slatted
     gates, TEDx ACE hoarding, planters of spiky shrubs
   - Straight palm-lined avenue with dashed centre line, white zig-zag kerbs, lamps, and a
     white two-panel campus directory board (SATHYAM BLOCK & staff quarters / Ramaiah
     Auditorium / Subham Girls Hostel / Subhash Boys Hostel)
   - "I ❤ ACE" chrome-letter lawn with red heart on a dark rail, dense royal-palm grove
   - Sports zone: blue basketball court with coral-red keys, yellow/black hoop pads, green
     chain-link fence; three green-framed cricket nets; sand volleyball court with white
     net; green/yellow open-gym bars; red-earth ground
   - Canteen & Food Court with blue awnings, snack counter, kiosks and outdoor seating
   - Academic Block 1 "Mallikarjuna": white 4-storey block, peach parapet and central
     peach stair tower with MALLIKARJUNA and tall teal glass, grey stone panels, portico
     signed "ACADEMIC BLOCK", external stairs, rooftop AC units
   - Sathyam Block (Central Library): white and grey stone facade, two terracotta/red-oxide
     panels lettered CENTRAL LIBRARY, INCUBATION CENTRE and EXAMINATION CELL, a central
     SATHYAM tower with tall teal glass, exterior steps, rooftop AC and solar array
   - Academic Block 2 (cream courtyard U-block, maroon columns, white railings)
   - Academic Block 3 Labs + Microsoft Innovation Center (MIC) plaque
   - Ramaiah Auditorium (cream/mustard facade, white fins, sweeping white curved roof,
     crest medallions, wide steps)
   - Subhash Boys Hostel + Mess and Subham Girls Hostel (white/cream 4-storey blocks with
     open balconies, railings, roof water tanks and solar)
   - Bus bay with bright-yellow college buses (white roofs, black window frames) + van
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
      id: 'gate', name: 'Main Gate', short: 'Entrance · terracotta & peach walls',
      what: 'The tour’s opening shot: an asymmetric terracotta left wall with Telugu lettering and a security window, a taller warm-peach right wall carrying the bronze crest and “ACE Engineering College · UGC AUTONOMOUS”, a flat white slab canopy with floodlights, red-brick pillars, white slatted gate leaves and a small security cabin.',
      students: 'First checkpoint for ID checks, visitor entries and day-scholar buses. It is the natural meeting point if your group splits up.',
      tip: 'Keep your ID card handy and note the gate timings. The bus bay is just inside on the left; the I ❤ ACE lawn is on the right.',
      nearby: ['iloveace', 'busbay', 'canteen'],
      pos: [0, 8.8, 100], tgt: [0, 6.8, 64], fov: 42, label: [0, 12.4, 64]
    },
    {
      id: 'iloveace', name: 'I ❤ ACE Lawn', short: 'Photo lawn · chrome letters & palms',
      what: 'Just inside the gate, a lawn with mirror-finish chrome “I ❤ ACE” letters and a red heart on a low dark rail, a dense royal-palm grove behind and white kerbs along the avenue.',
      students: 'The favourite first-day, farewell and convocation photo spot — and an easy landmark to orient yourself when you walk in.',
      tip: 'The letters photograph best from the avenue side in the evening light.',
      nearby: ['gate', 'sports', 'canteen'],
      pos: [14, 6.2, 60.5], tgt: [25, 2.1, 51], fov: 48, label: [25, 5.6, 51]
    },
    {
      id: 'sports', name: 'Sports & Games Zone', short: 'Basketball · volleyball · badminton · cricket · gym',
      what: 'The sports zone from the tour: a blue basketball court with coral-red keys, a yellow centre circle and yellow-black hoop pads behind a green chain-link fence; a sand volleyball court with white net poles; a green badminton court with a white net; three green-framed cricket nets on red earth; a sand long-jump pit with a clay runway; green-and-yellow open-gym bars; and an open red-earth ground.',
      students: 'Evening practice, inter-branch matches and informal games between periods — the tour shows students playing basketball, volleyball and cricket here.',
      tip: 'Courts are busiest after the last period; carry your own gear and a water bottle.',
      nearby: ['iloveace', 'auditorium', 'busbay'],
      pos: [30, 16, 69], tgt: [56, 3, 42], fov: 48, label: [53, 11.5, 43]
    },
    {
      id: 'canteen', name: 'Canteen & Food Court', short: 'Snack counter · juice stalls · seating',
      what: 'A low cream canteen with blue awnings, a wooden service counter, juice and snack kiosks and shaded outdoor tables and umbrellas. The campus directory lists “Cafeteria / Canteen” under Sathyam Block; this kiosk-style court stands in for it in the stylized model.',
      students: 'Lunch break, chai and quick snacks between classes or labs.',
      tip: 'The rush peaks right after bells; carry a water bottle and keep small change handy.',
      nearby: ['gate', 'library', 'block2'],
      pos: [-33, 9, 51], tgt: [-47, 3.8, 37], fov: 46, label: [-46, 8.4, 34]
    },
    {
      id: 'library', name: 'Central Library · Sathyam Block', short: 'Library · Incubation · Exam Cell',
      what: 'The white-and-grey Sathyam Block: grey stone-clad window bays, two terracotta/red-oxide panels lettered “CENTRAL LIBRARY”, “INCUBATION CENTRE” and “EXAMINATION CELL”, a tall central “SATHYAM” tower with a teal glass stair bay, exterior steps, rooftop AC units and a solar array. The campus directory also places the Principal Office, Exam Branch, Administrative Cell, Training & Placement Cell and Cafeteria here.',
      students: 'Textbooks, reference reading and quiet study, plus incubation and startup activity, placement and exam-cell paperwork.',
      tip: 'Carry your ID; check current opening hours and borrowing rules on the notice board. Exam and placement notices are posted in Sathyam Block.',
      nearby: ['block2', 'canteen', 'block1'],
      pos: [-4, 15, 38], tgt: [-44, 8, 14], fov: 46, label: [-44, 21.8, 14]
    },
    {
      id: 'block1', name: 'Academic Block 1 · Mallikarjuna', short: 'Academic block · MALLIKARJUNA',
      what: 'The Mallikarjuna academic block from the tour: a four-storey white and grey block with a warm peach parapet and central peach stair tower carrying “MALLIKARJUNA” over a tall teal glass bay, grey stone panels with glass strips, an entrance portico signed “ACADEMIC BLOCK”, an external staircase and rooftop AC units. Its portico faces the palm-lined avenue, with the big central garden and its circular palm island just to the south.',
      students: 'Core theory classes, tutorials and department offices — most morning sessions start here.',
      tip: 'Classroom and department notices are posted at the portico; the external stairs are the quickest way up at change of period.',
      nearby: ['library', 'block2', 'block3'],
      pos: [2, 13, 2], tgt: [0, 12, -42], fov: 46, label: [0, 24.0, -46]
    },
    {
      id: 'block2', name: 'Academic Block 2', short: 'Courtyard classrooms',
      what: 'A cream-white U-shaped classroom wing with maroon pilasters, open balconies with white railings and a lawn courtyard with palms and benches. The tour’s directory names the Sathyam and Mallikarjuna blocks, so treat “Block 2” as the model’s label for this courtyard wing — confirm room allocation on the notice board.',
      students: 'Classrooms and faculty rooms arranged around the courtyard across the wings.',
      tip: 'The courtyard is a shaded shortcut between the east and west wings.',
      nearby: ['library', 'block1', 'canteen'],
      pos: [-19, 25, 5], tgt: [-50, 8, -25], fov: 46, label: [-49, 20.2, -33]
    },
    {
      id: 'block3', name: 'Academic Block 3 · Labs & MIC', short: 'Labs · workshops · Microsoft Innovation Center',
      what: 'The labs and workshops block: computer labs with rows of desktops, the Microsoft Innovation Center (MIC) with its steel wall plaque and MIC Skill Center, electronics and machine-shop equipment, fluid-machinery rigs, welding and carpentry benches, and a large bright examination hall.',
      students: 'Computer and programming labs, workshop practice, specialised engineering laboratories and exam sessions.',
      tip: 'Lab and workshop sessions usually need closed shoes and a lab coat; check the lab notice board for batch lists and timings.',
      nearby: ['block1', 'block2', 'auditorium'],
      pos: [18, 17, 8], tgt: [48, 8, -27], fov: 48, label: [49, 19.4, -30]
    },
    {
      id: 'auditorium', name: 'Ramaiah Auditorium', short: 'Events · lectures · fests',
      what: 'Ramaiah Auditorium, named on the campus directory board: a broad hall with a sweeping white curved roof, cream and mustard facade with slim white fins, wooden doors, wide white-and-black steps and circular ACE crest medallions. It faces the central lawn with its circular palm-island garden, ring path and round planters. The tour also shows its interior: blue seats, golden ceiling slats, white wall fins, round ACE emblems and a stage screen.',
      students: 'Guest lectures, inductions, cultural nights and college fests.',
      tip: 'Big events fill up early; the wide steps are a handy place to meet before the doors open. Confirm event timings with the college.',
      nearby: ['block3', 'girlshostel', 'sports'],
      pos: [33, 15, 47], tgt: [50, 8.5, 14], fov: 48, label: [50, 18.4, 14]
    },
    {
      id: 'boyshostel', name: 'Subhash Boys Hostel & Mess', short: 'Residence · Subhash Boys Hostel + Mess',
      what: 'Subhash Boys Hostel — a four-storey cream-white residence with open balconies and railings around a lawn courtyard, rooms with beds and red accent walls, roof water tanks and solar panels, and the attached mess hall.',
      students: 'Hostel residents live here; the mess hall serves shared meals for boarders.',
      tip: 'Visitor rules, entry timings and mess timings change — confirm current details at the warden’s office.',
      nearby: ['block2', 'block3', 'library'],
      pos: [-69, 16, -45], tgt: [-50, 8.5, -63], fov: 46, label: [-50, 20.2, -62]
    },
    {
      id: 'girlshostel', name: 'Subham Girls Hostel', short: 'Residence · Subham Girls Hostel',
      what: 'Subham Girls Hostel — a cream-white four-storey residence on the north-east side among trees, with balconied corridors, railings, courtyard greenery and roof water tanks.',
      students: 'Hostel residents and their registered visitors.',
      tip: 'Entry timings and visitor rules are strict — always check with the warden in advance.',
      nearby: ['auditorium', 'block3', 'boyshostel'],
      pos: [69, 16, -45], tgt: [50, 8.5, -63], fov: 46, label: [51, 20.2, -62]
    },
    {
      id: 'busbay', name: 'Bus Bay & Transport', short: 'Yellow college buses · parking yard',
      what: 'A parking yard just inside the gate on the left with rows of bright-yellow college buses — white roofs, black window frames and ACE lettering — plus a white service van. More buses park beyond the volleyball ground in the tour.',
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
        b.textContent = s.name.replace(' · Mallikarjuna', ' (Mallikarjuna)').replace(' · Labs & MIC', ' Labs & MIC');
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
          '<p class="campusDetailTagline">The guided tour walks all 12 stops in a sensible order: gate → I ❤ ACE lawn → sports → canteen → Central Library (Sathyam Block) → Academic Block 1 (Mallikarjuna) → Block 2 → Block 3 Labs & MIC → Ramaiah Auditorium → Subhash Boys Hostel → Subham Girls Hostel → bus bay.</p>' +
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

  /* fine grain + weather helpers shared by the upgraded surface textures */
  const grainSrc = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const im = g.createImageData(128, 128);
    let s = 424242;
    for (let i = 0; i < im.data.length; i += 4) {
      s = (s * 16807) % 2147483647;
      const v = 96 + Math.floor((s / 2147483647) * 64);
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
      im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  })();
  function grain(g, w, h, alpha) {
    g.save();
    g.globalAlpha = alpha === undefined ? 0.32 : alpha;
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = g.createPattern(grainSrc, 'repeat');
    g.fillRect(0, 0, w, h);
    g.restore();
  }
  function softBlotches(g, w, h, colors, count, minR, maxR, alpha, seed0) {
    let s = seed0 || 1337;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.save();
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h, rad = minR + r() * (maxR - minR);
      const col = colors[Math.floor(r() * colors.length)];
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, col);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = alpha * (0.5 + r() * 0.6);
      g.fillStyle = grd;
      g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
    }
    g.restore();
  }
  function stains(g, w, h, x0, x1, y0, y1, n, rgb, alpha, len) {
    let s = 7919 + Math.round(x0 * 13 + y0 * 7);
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.save();
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0);
      const y = y0 + r() * (y1 - y0);
      const L = len * (0.35 + r() * 0.65);
      const wd = 2 + r() * 5;
      const grd = g.createLinearGradient(0, y, 0, y + L);
      grd.addColorStop(0, 'rgba(' + rgb + ',' + (alpha * (0.6 + r() * 0.5)).toFixed(3) + ')');
      grd.addColorStop(0.6, 'rgba(' + rgb + ',' + (alpha * 0.25).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = grd;
      g.fillRect(x, y, wd, L);
    }
    g.restore();
  }
  /* running-bond brick / paver field: per-block tone variation + joints + light grain */
  function blockField(g, w, h, bw, bh, palette, jointCol, jointW, seed0) {
    let s = seed0 || 99;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = jointCol;
    g.fillRect(0, 0, w, h);
    const rows = Math.round(h / bh);
    for (let row = 0; row < rows; row++) {
      const y = row * bh;
      const off = (row % 2) * (bw / 2);
      for (let x = -bw; x < w + bw; x += bw) {
        const bx = x + off;
        g.fillStyle = palette[Math.floor(r() * palette.length)];
        g.fillRect(bx + jointW / 2, y + jointW / 2, bw - jointW, bh - jointW);
        if (r() > 0.55) {
          g.fillStyle = 'rgba(255,255,255,0.06)';
          g.fillRect(bx + jointW / 2, y + jointW / 2, bw - jointW, 2);
        }
        if (r() > 0.6) {
          g.fillStyle = 'rgba(0,0,0,0.07)';
          g.fillRect(bx + jointW / 2, y + bh - jointW / 2 - 3, bw - jointW, 3);
        }
      }
    }
    /* slight wrap seam blend so tiles meet without hard lines */
    g.fillStyle = 'rgba(0,0,0,0.05)';
    g.fillRect(0, h - 2, w, 2);
  }

  const texGrass = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5f8b3f'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#6f9b48', '#537c34', '#7ca550', '#4a742e', '#8b914c'], 30, 28, 105, 0.55, 77);
    speckle(g, w, h, ['#537c33', '#75a04b', '#486f2e', '#86ad58', '#3f6428'], 2400, 1, 3.2, 0.42);
    speckle(g, w, h, ['#a5a063', '#b6ab6d'], 130, 1, 2.2, 0.3);
    grain(g, w, h, 0.42);
  });
  const texLawn = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6da346'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = (x / 32) % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.045)';
      g.fillRect(x, 0, 32, h);
    }
    softBlotches(g, w, h, ['#7cb350', '#5f943b', '#89bc5e'], 10, 18, 55, 0.4, 311);
    speckle(g, w, h, ['#7ab250', '#63963f', '#82b85a', '#588a38'], 780, 1, 2.4, 0.34);
    grain(g, w, h, 0.3);
  });
  const texEarth = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#a65b3c'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#b96e4b', '#8f4c2e', '#c27d58', '#7f4228', '#caa07c'], 34, 22, 90, 0.5, 515);
    speckle(g, w, h, ['#93502f', '#ba6c49', '#c47c58', '#8a482b', '#d6a37e', '#6f3a22'], 2100, 1, 4.2, 0.38);
    speckle(g, w, h, ['#5f6870', '#8b8f8f', '#b9b2a6'], 110, 1, 2.6, 0.4);
    grain(g, w, h, 0.46);
  });
  const texRoad = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#4a4d50'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#5a5e62', '#3c3f42', '#56595c', '#606366'], 26, 30, 100, 0.35, 808);
    speckle(g, w, h, ['#55595c', '#404346', '#606468', '#6d7175', '#37393c'], 3400, 1, 2.1, 0.3);
    /* faint aggregate glints + hairline tar seams + worn wheel bands */
    speckle(g, w, h, ['#9a9da0', '#c0c2c3'], 260, 0.6, 1.3, 0.3);
    g.strokeStyle = 'rgba(20,22,24,0.22)'; g.lineWidth = 2;
    let s = 4321;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 3; k++) {
      let x = r() * w, y = 0;
      g.beginPath(); g.moveTo(x, y);
      while (y < h) { y += 38; x += (r() - 0.5) * 26; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.07)';
    g.fillRect(w * 0.22, 0, w * 0.13, h);
    g.fillRect(w * 0.65, 0, w * 0.13, h);
    grain(g, w, h, 0.4);
  });
  const texFoot = canvasTex(512, 512, (g, w, h) => {
    blockField(g, w, h, 64, 32, ['#a85a45', '#b0624c', '#9d5140', '#b56a53', '#a25643', '#bd7259'], '#7d4032', 3, 123);
    speckle(g, w, h, ['#b96c54', '#964c3a', '#c07860', '#d09a7d'], 520, 0.8, 3, 0.24);
    grain(g, w, h, 0.36);
  });
  const texPaver = canvasTex(512, 512, (g, w, h) => {
    blockField(g, w, h, 128, 64, ['#d8cab8', '#cfc0ad', '#e0d3c2', '#c7b7a4', '#d4c5b2', '#dbcbb9'], '#a89885', 4, 456);
    speckle(g, w, h, ['#e5d9ca', '#c0b09c', '#ccbca9'], 460, 0.8, 3, 0.24);
    grain(g, w, h, 0.32);
  });
  const texStone = canvasTex(256, 256, (g, w, h) => {
    blockField(g, w, h, 128, 64, ['#cbc5b7', '#d3cdc0', '#c3bdb0', '#d8d3c6', '#beb8aa'], '#9b9587', 3, 222);
    speckle(g, w, h, ['#d6d0c3', '#b8b2a4', '#e0dbcf'], 280, 0.8, 3.4, 0.25);
    grain(g, w, h, 0.3);
  });
  const texConcrete = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d6d1c6'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#e0dbd1', '#c8c2b6', '#cfc9bd', '#bdb7aa'], 16, 22, 70, 0.45, 901);
    g.strokeStyle = 'rgba(70,62,50,0.16)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    speckle(g, w, h, ['#e2ddd3', '#b9b3a7', '#f0ece3'], 260, 0.8, 3, 0.28);
    grain(g, w, h, 0.34);
  });
  /* patchwork fields / scrub around the campus, as in the tour's aerials */
  const texField = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#839a54'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = (y / 16) % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(30,50,15,0.07)';
      g.fillRect(0, y, w, 16);
    }
    softBlotches(g, w, h, ['#95ab62', '#6f8746', '#a3995b', '#7a9550'], 12, 22, 70, 0.4, 606);
    speckle(g, w, h, ['#9db56a', '#6d8a45', '#b0a56a', '#5d7a3b'], 900, 1, 3, 0.3);
    grain(g, w, h, 0.36);
  });
  /* green badminton court with white lines */
  const texBadminton = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#3c7f60'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#468a6a', '#357356', '#4f9373'], 10, 20, 70, 0.35, 717);
    g.fillStyle = '#2f6b50'; g.fillRect(0, 0, 20, h); g.fillRect(w - 20, 0, 20, h);
    g.strokeStyle = '#f4f1e6'; g.lineWidth = 4;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.beginPath(); g.moveTo(26, h * 0.36); g.lineTo(w - 26, h * 0.36); g.stroke();
    g.beginPath(); g.moveTo(26, h * 0.42); g.lineTo(w - 26, h * 0.42); g.stroke();
    g.beginPath(); g.moveTo(26, h * 0.58); g.lineTo(w - 26, h * 0.58); g.stroke();
    g.beginPath(); g.moveTo(26, h * 0.64); g.lineTo(w - 26, h * 0.64); g.stroke();
    g.beginPath(); g.moveTo(w / 2, h * 0.36); g.lineTo(w / 2, h * 0.64); g.stroke();
    g.beginPath(); g.moveTo(26, h / 2); g.lineTo(w - 26, h / 2); g.stroke();
    speckle(g, w, h, ['#4a8f6e', '#337355'], 260, 0.8, 2.6, 0.25);
    grain(g, w, h, 0.3);
  }, { clamp: true });
  const texSand = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9a987'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#d6b998', '#bc9b78', '#e0c4a6', '#b3906d'], 14, 18, 55, 0.45, 787);
    speckle(g, w, h, ['#d4b695', '#bd9c79', '#e0c4a6', '#b3906d', '#8f7253'], 800, 0.8, 3, 0.32);
    grain(g, w, h, 0.36);
  });
  const texNet = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#f3f1ea'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 8) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
    }
  });

  /* facades (each tile = one bay × one floor; tile sizes in metres) */
  const TILES = {
    brickGlass: [4.4, 3.85], block2: [4.5, 4], block3: [4, 3.9],
    library: [4.2, 3.8], auditorium: [2.6, 5], hostel: [4.2, 3.6], canteen: [4, 4.4]
  };
  /* subtle stucco/plaster noise (used with material colour) */
  const texPlaster = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f7f4ed'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#fdfbf6', '#ece8df', '#f2eee5', '#e6e1d6'], 14, 20, 60, 0.4, 121);
    speckle(g, w, h, ['#ece8df', '#fdfbf6', '#e4dfd4'], 420, 1, 4, 0.28);
    stains(g, w, h, 0, w, 0, 10, 8, '120,104,82', 0.05, 70);
    g.strokeStyle = 'rgba(120,105,85,0.045)'; g.lineWidth = 3;
    for (let y = 8; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 3); g.stroke(); }
    grain(g, w, h, 0.26);
  });
  /* white + grey stone + teal glass bays of Academic Block 1 "Mallikarjuna" */
  function drawBrickGlass(g, w, h) {
    g.fillStyle = '#f3efe6'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#faf7f0', '#e9e4d9'], 130, 2, 6, 0.22);
    /* grey ashlar stone pier on the left of the bay */
    g.fillStyle = '#8e9499'; g.fillRect(0, 0, 36, h);
    speckle(g, w, h, ['#9aa1a7', '#7f878d'], 60, 2, 5, 0.25);
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(36, y); g.stroke(); }
    g.beginPath(); g.moveTo(36, 0); g.lineTo(36, h); g.stroke();
    /* peach parapet band at the top of the floor */
    g.fillStyle = '#e3a777'; g.fillRect(0, 0, w, 20);
    g.fillStyle = '#f7f3ea'; g.fillRect(0, 20, w, 5);
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, 25, w, 4);
    /* window: white surround + two-pane blue-teal glass */
    const gx = 62, gy = 54, gw = 164, gh = 140;
    g.fillStyle = '#d8d2c5'; g.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#8cc0d4'); grd.addColorStop(0.45, '#43819b'); grd.addColorStop(1, '#25546c');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#e9e4d7'; g.lineWidth = 6; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 4; g.beginPath();
    g.moveTo(gx + gw / 2, gy); g.lineTo(gx + gw / 2, gy + gh);
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.moveTo(gx + 12, gy + gh); g.lineTo(gx + 54, gy); g.lineTo(gx + 86, gy); g.lineTo(gx + 44, gy + gh); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(gx - 8, gy + gh + 6, gw + 16, 6);
    /* floor slab line */
    g.fillStyle = 'rgba(90,80,68,0.16)'; g.fillRect(0, h - 6, w, 6);
  }
  const texBrickGlass = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawBrickGlass(g, 256, 256); g.restore();
    /* baked shading: softer light at the top of the bay, dust in the corners, rain streaks */
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,252,240,0.10)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(60,50,38,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 108, 300, 12, '86,78,64', 0.07, 150);
    grain(g, w, h, 0.24);
  });
  /* cream courtyard wing: maroon pilaster, peach band, open balcony + railing */
  function drawBlock2(g, w, h) {
    g.fillStyle = '#f0e9da'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f8f2e6', '#e6ddca'], 150, 2, 6, 0.2);
    g.fillStyle = '#76392d'; g.fillRect(0, 0, 32, h);
    g.fillStyle = 'rgba(255,255,255,0.26)'; g.fillRect(28, 0, 4, h);
    g.fillStyle = '#ecc7a5'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#f8f4ea'; g.fillRect(0, 16, w, 4);
    /* window */
    const gx = 62, gy = 38, gw = w - 106, gh = 78;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#6f97b0'); grd.addColorStop(1, '#33536a');
    g.fillStyle = '#d9d2c4'; g.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f4efe2'; g.lineWidth = 4; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 3; g.beginPath(); g.moveTo(gx + gw / 2, gy); g.lineTo(gx + gw / 2, gy + gh); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(gx - 6, gy + gh + 5, gw + 12, 5);
    /* open corridor recess with door + white railing */
    g.fillStyle = '#b8a795'; g.fillRect(24, 132, w - 34, h - 150);
    g.fillStyle = '#6c4a37'; g.fillRect(88, 138, 54, h - 160);
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(88, 138, 54, 6);
    g.fillStyle = '#f2eee3'; g.fillRect(24, h - 46, w - 34, 7);
    g.strokeStyle = '#f2eee3'; g.lineWidth = 4;
    for (let x = 34; x < w - 14; x += 16) { g.beginPath(); g.moveTo(x, h - 42); g.lineTo(x, h - 20); g.stroke(); }
    g.fillStyle = '#d9cdb8'; g.fillRect(24, h - 18, w - 34, 10);
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, h - 5, w, 5);
  }
  const texBlock2 = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawBlock2(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,250,238,0.10)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(60,50,38,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 100, 290, 12, '86,78,64', 0.065, 140);
    grain(g, w, h, 0.24);
  });
  function drawBlock3(g, w, h) {
    g.fillStyle = '#f0e9db'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f8f2e6', '#e2d8c2'], 140, 2, 6, 0.2);
    g.fillStyle = '#2f7f8f'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#dfd6c4'; g.fillRect(0, h - 26, w, 26);
    const gy = 52, gh = h - 106;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#62a5c8'); grd.addColorStop(0.5, '#3a7ba0'); grd.addColorStop(1, '#235271');
    g.fillStyle = '#d9d2c2'; g.fillRect(14, gy - 6, w - 28, gh + 12);
    g.fillStyle = grd; g.fillRect(20, gy, w - 40, gh);
    g.strokeStyle = '#f3efe2'; g.lineWidth = 5;
    g.strokeRect(20, gy, w - 40, gh);
    g.lineWidth = 3;
    for (let x = 20 + 54; x < w - 20; x += 54) { g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.moveTo(60, gy + gh); g.lineTo(96, gy); g.lineTo(128, gy); g.lineTo(92, gy + gh); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(16, gy + gh + 4, w - 32, 5);
  }
  const texBlock3 = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawBlock3(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,252,240,0.09)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(55,48,38,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 110, 300, 12, '84,76,62', 0.065, 150);
    grain(g, w, h, 0.24);
  });
  /* Sathyam Block bays: white walls, grey stone piers, 3-pane teal glass */
  function drawLibrary(g, w, h) {
    g.fillStyle = '#f3f0e7'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#faf7f0', '#e8e3d8'], 130, 2, 6, 0.2);
    g.fillStyle = '#dcd6c8'; g.fillRect(0, 0, w, 12);
    /* grey ashlar stone cladding strips framing the window (left and right) */
    for (const sx of [0, 214]) {
      g.fillStyle = '#8f959b'; g.fillRect(sx, 12, 42, h - 12);
      g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 2;
      for (let y = 12; y <= h; y += 32) { g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 42, y); g.stroke(); }
      g.beginPath(); g.moveTo(sx + 42, 12); g.lineTo(sx + 42, h); g.stroke();
    }
    speckle(g, w, h, ['#9ca3a9', '#7e868c'], 50, 2, 5, 0.22);
    /* 3-pane teal glass window */
    const gx = 68, gy = 44, gw = 132, gh = 154;
    g.fillStyle = '#cfc9bd'; g.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#a2cfdd'); grd.addColorStop(0.4, '#4a91aa'); grd.addColorStop(0.75, '#2c6e88'); grd.addColorStop(1, '#1d4f65');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f0ece0'; g.lineWidth = 5; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 4;
    for (let k = 1; k < 3; k++) { const x = gx + gw * k / 3; g.beginPath(); g.moveTo(x, gy); g.lineTo(x, gy + gh); g.stroke(); }
    g.beginPath(); g.moveTo(gx, gy + gh * 0.52); g.lineTo(gx + gw, gy + gh * 0.52); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.moveTo(gx + 8, gy + gh); g.lineTo(gx + 44, gy); g.lineTo(gx + 70, gy); g.lineTo(gx + 34, gy + gh); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(gx - 8, gy + gh + 6, gw + 16, 6);
    g.fillStyle = 'rgba(80,72,60,0.14)'; g.fillRect(0, h - 6, w, 6);
  }
  const texLibrary = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawLibrary(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,253,244,0.10)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(58,50,40,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 110, 300, 12, '84,78,68', 0.065, 150);
    /* stone joint lines on the grey piers at full resolution */
    g.strokeStyle = 'rgba(0,0,0,0.10)'; g.lineWidth = 2;
    for (const sx of [0, 428]) {
      for (let y = 88; y <= h; y += 64) { g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 84, y); g.stroke(); }
    }
    grain(g, w, h, 0.24);
  });
  /* Ramaiah Auditorium: cream-yellow panels, white ribs, dark slit glazing */
  function drawAuditorium(g, w, h) {
    g.fillStyle = '#e6cd94'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f0dbaa', '#d6b976', '#e9d39f'], 240, 2, 8, 0.24);
    g.strokeStyle = 'rgba(100,75,30,0.16)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0; y < h; y += 64) {
      for (let x = ((y / 32) % 2) * 32; x <= w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
    g.fillStyle = '#f6f1e2'; g.fillRect(0, 0, 22, h); g.fillRect(w - 22, 0, 22, h);
    g.fillStyle = '#f6f1e2'; g.fillRect(104, 24, 48, h - 44);
    g.fillStyle = '#203c4c'; g.fillRect(113, 34, 30, h - 62);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(119, 36, 7, h - 66);
    g.fillStyle = '#d2c4a6'; g.fillRect(0, h - 18, w, 18);
  }
  const texAuditorium = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawAuditorium(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,250,230,0.12)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(70,55,30,0.12)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 70, 360, 14, '96,78,44', 0.07, 170);
    grain(g, w, h, 0.26);
  });
  /* hostels: cream-white walls, peach band, open balcony with white railing */
  function drawHostel(g, w, h) {
    g.fillStyle = '#f4efe4'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#fbf8f0', '#e9e1d2'], 160, 2, 7, 0.22);
    g.fillStyle = '#ecc9a8'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#fbf8f0'; g.fillRect(0, 16, w, 4);
    const gx = 48, gy = 34, gw = w - 96, gh = 64;
    g.fillStyle = '#d6cdbb'; g.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#6f92a9'); grd.addColorStop(1, '#314d62');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#7a6650'; g.lineWidth = 5; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, gy); g.lineTo(w / 2, gy + gh); g.stroke();
    /* open balcony: shadowed recess, brown door, white railing */
    g.fillStyle = '#cbbba7'; g.fillRect(26, 112, w - 52, h - 134);
    g.fillStyle = '#f4efe4'; g.fillRect(26, 112, w - 52, 7);
    g.fillStyle = 'rgba(70,55,40,0.18)'; g.fillRect(26, 119, w - 52, 16);
    g.fillStyle = '#6d4c39'; g.fillRect(74, 124, 56, h - 150);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(74, 124, 56, 6);
    g.fillStyle = '#6d4c39'; g.fillRect(w - 78, 126, 36, h - 152);
    g.fillStyle = '#f3efe4'; g.fillRect(26, h - 58, w - 52, 8);
    g.strokeStyle = '#f3efe4'; g.lineWidth = 4;
    for (let x = 36; x < w - 24; x += 16) { g.beginPath(); g.moveTo(x, h - 54); g.lineTo(x, h - 30); g.stroke(); }
    g.fillStyle = '#e4d9c6'; g.fillRect(26, h - 26, w - 52, 12);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(26, h - 14, w - 52, 6);
    g.fillStyle = 'rgba(80,70,55,0.14)'; g.fillRect(0, h - 6, w, 6);
  }
  const texHostel = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawHostel(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,252,242,0.10)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(60,52,40,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 76, 260, 12, '88,78,62', 0.065, 130);
    grain(g, w, h, 0.24);
  });
  function drawCanteen(g, w, h) {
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
  }
  const texCanteen = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawCanteen(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,250,236,0.10)'); sh.addColorStop(0.65, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(64,48,28,0.10)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 70, 240, 10, '90,74,48', 0.06, 120);
    grain(g, w, h, 0.24);
  });
  /* basketball court from the tour: blue surface, coral-red keys, yellow centre circle */
  const texCourt = canvasTex(512, 340, (g, w, h) => {
    g.fillStyle = '#3f72b4'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#4a7fc2', '#3565a4', '#5a8bcb', '#34619f'], 16, 30, 95, 0.35, 424);
    speckle(g, w, h, ['#4a7fc2', '#3565a4', '#5a8bcb'], 420, 2, 6, 0.2);
    /* outer blue-grey run-off border */
    g.strokeStyle = '#2f5a95'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    /* coral-red keys */
    g.fillStyle = '#d15162';
    g.fillRect(26, h / 2 - 72, 112, 144); g.fillRect(w - 138, h / 2 - 72, 112, 144);
    speckle(g, w, h, ['#c14656', '#e06170'], 80, 2, 5, 0.16);
    /* yellow centre circle with white outline */
    g.fillStyle = '#e9c65b'; g.beginPath(); g.arc(w / 2, h / 2, 54, 0, 6.283); g.fill();
    g.strokeStyle = '#f4eedb'; g.lineWidth = 5;
    g.strokeRect(26, 26, w - 52, h - 52);
    g.beginPath(); g.arc(w / 2, h / 2, 54, 0, 6.283); g.stroke();
    g.beginPath(); g.moveTo(w / 2, 26); g.lineTo(w / 2, h - 26); g.stroke();
    g.strokeRect(26, h / 2 - 72, 112, 144); g.strokeRect(w - 138, h / 2 - 72, 112, 144);
    g.beginPath(); g.arc(126, h / 2, 46, -1.57, 1.57); g.stroke();
    g.beginPath(); g.arc(w - 126, h / 2, 46, 1.57, 4.71); g.stroke();
    /* backboards / hoops shadows at the ends */
    g.fillStyle = '#d8d2c2'; g.fillRect(8, h / 2 - 28, 18, 56); g.fillRect(w - 26, h / 2 - 28, 18, 56);
    g.strokeStyle = '#e2833d'; g.lineWidth = 6;
    g.beginPath(); g.arc(34, h / 2, 13, 0, 6.283); g.stroke();
    g.beginPath(); g.arc(w - 34, h / 2, 13, 0, 6.283); g.stroke();
    grain(g, w, h, 0.26);
  }, { clamp: true });
  /* sand volleyball court: white lines on packed sand */
  const texVolley = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#c9a987'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#d4b695', '#bd9c79', '#e0c4a6', '#b3906d'], 700, 1, 4, 0.32);
    g.strokeStyle = '#fbf7ee'; g.lineWidth = 5;
    g.strokeRect(22, 22, w - 44, h - 44);
    g.beginPath(); g.moveTo(22, h / 2); g.lineTo(w - 22, h / 2); g.stroke();
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(22, h * 0.34); g.lineTo(w - 22, h * 0.34); g.stroke();
    g.beginPath(); g.moveTo(22, h * 0.66); g.lineTo(w - 22, h * 0.66); g.stroke();
  }, { clamp: true });
  /* rooftop solar array (grid of cells) */
  const texSolar = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#162b52'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        const grd = g.createLinearGradient(x, y, x + 32, y + 32);
        grd.addColorStop(0, '#274d86'); grd.addColorStop(0.5, '#173462'); grd.addColorStop(1, '#2c5a98');
        g.fillStyle = grd; g.fillRect(x + 2, y + 2, 28, 28);
      }
    }
    g.strokeStyle = 'rgba(200,215,235,0.7)'; g.lineWidth = 1.5;
    for (let k = 0; k <= 4; k++) {
      g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32, h); g.stroke();
      g.beginPath(); g.moveTo(0, k * 32); g.lineTo(w, k * 32); g.stroke();
    }
  });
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
    paver: new THREE.MeshStandardMaterial({ map: texPaver, roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.9 }),
    brickGlass: new THREE.MeshStandardMaterial({ map: texBrickGlass, roughness: 0.82 }),
    block2: new THREE.MeshStandardMaterial({ map: texBlock2, roughness: 0.86 }),
    block3: new THREE.MeshStandardMaterial({ map: texBlock3, roughness: 0.86 }),
    library: new THREE.MeshStandardMaterial({ map: texLibrary, roughness: 0.82 }),
    auditorium: new THREE.MeshStandardMaterial({ map: texAuditorium, roughness: 0.88 }),
    hostel: new THREE.MeshStandardMaterial({ map: texHostel, roughness: 0.86 }),
    canteen: new THREE.MeshStandardMaterial({ map: texCanteen, roughness: 0.86 }),
    brick: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xa5432f, roughness: 0.9 }),
    brickDark: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0x7e2e22, roughness: 0.9 }),
    terracotta: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xbd7249, roughness: 0.93 }),
    peach: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xe3a878, roughness: 0.93 }),
    peachDark: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xb97950, roughness: 0.92 }),
    greyStone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8f959b, roughness: 0.9 }),
    glassTeal: new THREE.MeshStandardMaterial({ color: 0x3b8ea6, roughness: 0.22, metalness: 0.38, emissive: 0x0e3b4a, emissiveIntensity: 0.25 }),
    solar: new THREE.MeshStandardMaterial({ map: texSolar, roughness: 0.35, metalness: 0.3 }),
    volley: new THREE.MeshStandardMaterial({ map: texVolley, roughness: 0.95 }),
    badminton: new THREE.MeshStandardMaterial({ map: texBadminton, roughness: 0.9 }),
    sand: new THREE.MeshStandardMaterial({ map: texSand, roughness: 0.96 }),
    netWhite: new THREE.MeshBasicMaterial({ map: texNet, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, color: 0xf4f2ec }),
    field: new THREE.MeshStandardMaterial({ map: texField, roughness: 0.97 }),
    fieldDry: new THREE.MeshStandardMaterial({ map: texField, color: 0xd9c091, roughness: 0.97 }),
    gymGreen: std(0x5aa340, { roughness: 0.72 }),
    cream: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xead9b4, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xf3efe3, roughness: 0.88 }),
    ochre: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xb9722b, roughness: 0.9 }),
    ochreDark: std(0x8f5220),
    yellow: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xd9a93a, roughness: 0.88 }),
    maroon: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0x6f2c29, roughness: 0.88 }),
    roof: new THREE.MeshStandardMaterial({ map: texConcrete, color: 0xe8e3da, roughness: 0.92 }),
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
    busYellow: std(0xf0be1f, { roughness: 0.55 }),
    busBlue: std(0x2b5fa8, { roughness: 0.55 }),
    tank: std(0x2e3236, { roughness: 0.6 }),
    fence: new THREE.MeshBasicMaterial({ map: texFence, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }),
    court: new THREE.MeshStandardMaterial({ map: texCourt, roughness: 0.9 }),
    lamp: std(0xfff0d0, { emissive: 0xffd28a, emissiveIntensity: 0.25, roughness: 0.4 }),
    trunk: std(0x5b4230, { roughness: 0.95 }),
    leaf: std(0xffffff, { roughness: 0.92, vertexColors: true }),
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
  const ATLAS_W = 2048, ATLAS_H = 1280;
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = ATLAS_W; atlasCanvas.height = ATLAS_H;
  const ag = atlasCanvas.getContext('2d');
  const AR = {
    gateCrest:  [0, 0, 256, 256],
    gateSign:   [256, 0, 768, 256],
    gateTelugu: [1024, 0, 768, 256],
    tedx:       [1792, 0, 256, 256],
    mallikarjuna: [0, 256, 768, 160],
    sathyam:    [768, 256, 512, 160],
    mic:        [1280, 256, 640, 160],
    auditorium: [0, 416, 512, 112],
    boyshostel: [512, 416, 512, 112],
    girlshostel:[1024, 416, 512, 112],
    canteen:    [1536, 416, 512, 112],
    block1:     [0, 544, 512, 96],
    block2:     [512, 544, 512, 96],
    block3:     [1024, 544, 512, 96],
    snackbell:  [1536, 544, 384, 96],
    busbay:     [1536, 640, 384, 96],
    iloveace:   [0, 752, 768, 256],
    dirL:       [768, 752, 432, 520],
    dirR:       [1200, 752, 432, 300],
    mess:       [1200, 1064, 384, 80],
    incubation: [1632, 752, 384, 60],
    examcell:   [1632, 812, 384, 60],
    centrallib: [1632, 872, 384, 60]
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
  function fitFont(txt, maxW, size, weight, family, style) {
    let fs = size;
    for (let guard = 0; guard < 120; guard++) {
      ag.font = (style ? style + ' ' : '') + (weight || 800) + ' ' + fs + 'px ' + (family || '"DejaVu Sans", Arial, sans-serif');
      if (ag.measureText(txt).width <= maxW || fs <= 10) break;
      fs -= 1;
    }
    return fs;
  }
  function roundRect(x, y, w, h, rad) {
    ag.beginPath();
    ag.moveTo(x + rad, y); ag.lineTo(x + w - rad, y); ag.quadraticCurveTo(x + w, y, x + w, y + rad);
    ag.lineTo(x + w, y + h - rad); ag.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ag.lineTo(x + rad, y + h); ag.quadraticCurveTo(x, y + h, x, y + h - rad);
    ag.lineTo(x, y + rad); ag.quadraticCurveTo(x, y, x + rad, y); ag.closePath();
  }
  /* gate crest: bronze-and-silver circular emblem with laurel, torch and open book */
  (function drawCrest() {
    const r = AR.gateCrest, cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, R = r[2] / 2 - 4;
    ag.save();
    ag.letterSpacing = '0px';
    ag.beginPath(); ag.arc(cx, cy, R, 0, 6.283);
    const ring = ag.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    ring.addColorStop(0, '#d9dee2'); ring.addColorStop(0.28, '#8b949c'); ring.addColorStop(0.5, '#eef2f5');
    ring.addColorStop(0.72, '#8a7a66'); ring.addColorStop(1, '#c9b089');
    ag.fillStyle = ring; ag.fill();
    ag.beginPath(); ag.arc(cx, cy, R - 15, 0, 6.283);
    const inner = ag.createRadialGradient(cx - 18, cy - 24, 8, cx, cy, R - 15);
    inner.addColorStop(0, '#7a5a3b'); inner.addColorStop(0.55, '#4f3724'); inner.addColorStop(1, '#2e1f14');
    ag.fillStyle = inner; ag.fill();
    ag.lineWidth = 4; ag.strokeStyle = '#e6d3ae'; ag.stroke();
    /* laurel wreath arcs */
    ag.strokeStyle = '#e9d7b4'; ag.lineWidth = 5;
    for (const side of [-1, 1]) {
      ag.beginPath(); ag.arc(cx, cy + 4, R - 38, side > 0 ? 0.55 : Math.PI - 0.55, side > 0 ? 2.15 : Math.PI + 0.95, side < 0);
      ag.stroke();
      for (let k = 0; k < 7; k++) {
        const a = (side > 0 ? 0.72 : Math.PI - 0.72) + side * k * 0.2;
        const lx = cx + Math.cos(a) * (R - 42), ly = cy + 4 + Math.sin(a) * (R - 42);
        ag.save(); ag.translate(lx, ly); ag.rotate(a + side * 0.9);
        ag.beginPath(); ag.ellipse(0, 0, 9, 4, 0, 0, 6.283); ag.fillStyle = '#ead9b8'; ag.fill();
        ag.restore();
      }
    }
    /* torch */
    ag.fillStyle = '#f0dfbf';
    ag.beginPath(); ag.moveTo(cx, cy - 60); ag.quadraticCurveTo(cx + 17, cy - 30, cx + 5, cy - 8); ag.quadraticCurveTo(cx - 5, cy + 2, cx - 13, cy - 10); ag.quadraticCurveTo(cx - 13, cy - 34, cx, cy - 60); ag.fill();
    ag.fillRect(cx - 5, cy - 10, 10, 30);
    ag.fillRect(cx - 16, cy - 12, 32, 6);
    /* open book */
    ag.beginPath(); ag.moveTo(cx - 40, cy + 26); ag.quadraticCurveTo(cx - 20, cy + 20, cx, cy + 34); ag.quadraticCurveTo(cx + 20, cy + 20, cx + 40, cy + 26);
    ag.lineTo(cx + 40, cy + 48); ag.quadraticCurveTo(cx + 20, cy + 42, cx, cy + 56); ag.quadraticCurveTo(cx - 20, cy + 42, cx - 40, cy + 48); ag.closePath();
    ag.fillStyle = '#f4e6ca'; ag.fill();
    ag.strokeStyle = '#5b3a22'; ag.lineWidth = 2;
    ag.beginPath(); ag.moveTo(cx, cy + 34); ag.lineTo(cx, cy + 56); ag.stroke();
    /* SINCE 2007 ribbon */
    ag.fillStyle = '#c0392b';
    ag.beginPath(); ag.moveTo(cx - 42, cy + 68); ag.lineTo(cx + 42, cy + 68); ag.lineTo(cx + 42, cy + 88); ag.lineTo(cx, cy + 80); ag.lineTo(cx - 42, cy + 88); ag.closePath(); ag.fill();
    ag.fillStyle = '#fdf2dd'; ag.font = '700 17px "DejaVu Sans", Arial, sans-serif'; ag.textAlign = 'center'; ag.textBaseline = 'middle';
    ag.fillText('SINCE 2007', cx, cy + 73);
    ag.restore();
  })();
  /* gate right-wall lettering: ACE / Engineering College / UGC AUTONOMOUS */
  (function drawGateSign() {
    const r = AR.gateSign, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    const metal = ag.createLinearGradient(0, y + 10, 0, y + h - 26);
    metal.addColorStop(0, '#fff6e2'); metal.addColorStop(0.45, '#ecd3a8'); metal.addColorStop(0.7, '#d8b681'); metal.addColorStop(1, '#f6e5c4');
    const line = (txt, cy, size, weight, spacing) => {
      ag.font = weight + ' ' + size + 'px "DejaVu Sans", Arial, sans-serif';
      ag.letterSpacing = spacing + 'px';
      ag.lineJoin = 'round'; ag.strokeStyle = 'rgba(92,48,18,0.72)'; ag.lineWidth = Math.max(4, size * 0.075);
      ag.strokeText(txt, x + w / 2, cy);
      ag.fillStyle = metal; ag.fillText(txt, x + w / 2, cy);
    };
    line('ACE', y + 84, 138, 900, 10);
    line('Engineering College', y + 160, 48, 800, 2);
    line('UGC AUTONOMOUS', y + 214, 34, 700, 7);
    ag.restore();
  })();
  /* gate left-wall Telugu lettering */
  (function drawGateTelugu() {
    const r = AR.gateTelugu, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    const fam = '"Noto Sans Telugu", "Nirmala UI", "Kohinoor Telugu", "DejaVu Sans", sans-serif';
    const put = (txt, cy, size, weight) => {
      const fs = fitFont(txt, w - 46, size, weight, fam);
      ag.font = weight + ' ' + fs + 'px ' + fam;
      ag.lineJoin = 'round'; ag.strokeStyle = 'rgba(70,30,10,0.62)'; ag.lineWidth = Math.max(5, fs * 0.08);
      ag.strokeText(txt, x + w / 2, cy);
      ag.fillStyle = '#f9ebd2'; ag.fillText(txt, x + w / 2, cy);
    };
    put('ఏస్ ఇంజినీరింగ్ కళాశాల', y + 96, 82, 800);
    put('యూజీసీ అటానమస్', y + 186, 50, 700);
    ag.restore();
  })();
  /* TEDx hoarding beside the gate */
  (function drawTedx() {
    const r = AR.tedx, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    const g = ag.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#152238'); g.addColorStop(1, '#0a1120');
    ag.fillStyle = g; ag.fillRect(x, y, w, h);
    ag.strokeStyle = '#e62b1e'; ag.lineWidth = 6; ag.strokeRect(x + 3, y + 3, w - 6, h - 6);
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    ag.font = '900 62px "DejaVu Sans", Arial, sans-serif'; ag.fillStyle = '#e62b1e';
    ag.fillText('TEDx', x + w / 2 - 14, y + 52);
    ag.font = '900 34px "DejaVu Sans", Arial, sans-serif'; ag.fillStyle = '#ffffff';
    ag.fillText('ACE', x + w / 2 + 62, y + 62);
    ag.font = '600 17px "DejaVu Sans", Arial, sans-serif'; ag.fillStyle = '#e8eef7';
    ag.fillText('Engineering College', x + w / 2, y + 96);
    ag.strokeStyle = 'rgba(255,255,255,0.35)'; ag.lineWidth = 2;
    ag.beginPath(); ag.moveTo(x + 30, y + 116); ag.lineTo(x + w - 30, y + 116); ag.stroke();
    ag.fillStyle = '#ffffff'; ag.font = '700 16px "DejaVu Sans", Arial, sans-serif';
    ag.fillText('Welcome to TEDx ACE', x + w / 2, y + 140);
    ag.fillText('Engineering College!', x + w / 2, y + 161);
    ag.fillStyle = '#f2c14e'; ag.font = '600 12.5px "DejaVu Sans", Arial, sans-serif';
    ag.fillText('Discover the power of U-Turns & transform', x + w / 2, y + 190);
    ag.fillText('setbacks into success!', x + w / 2, y + 207);
    ag.restore();
  })();
  atlasText('mallikarjuna', 'MALLIKARJUNA', { color: '#fff6e6', size: 108, spacing: 8, shadow: true, stroke: 'rgba(120,62,24,0.72)', strokeW: 6 });
  atlasText('sathyam', 'SATHYAM', { color: '#fff6e6', size: 108, spacing: 12, shadow: true, stroke: 'rgba(120,62,24,0.72)', strokeW: 6 });
  atlasText('block1', 'ACADEMIC BLOCK', { bg: '#f6f1e4', color: '#17345c', size: 52, spacing: 5, radius: 12 });
  atlasText('block2', 'ACADEMIC BLOCK - 2', { bg: '#f6f1e4', color: '#6f2c29', size: 50, spacing: 5, radius: 12 });
  atlasText('block3', 'ACADEMIC BLOCK - 3', { bg: '#f6f1e4', color: '#1f6a7a', size: 50, spacing: 5, radius: 12 });
  atlasText('auditorium', 'RAMAIAH AUDITORIUM', { bg: '#f6f1e4', color: '#6b4a12', size: 48, spacing: 3, radius: 12 });
  atlasText('boyshostel', 'SUBHASH BOYS HOSTEL', { bg: '#f6f1e4', color: '#5a3a12', size: 44, spacing: 3, radius: 12 });
  atlasText('girlshostel', 'SUBHAM GIRLS HOSTEL', { bg: '#f6f1e4', color: '#5a3a12', size: 44, spacing: 3, radius: 12 });
  atlasText('canteen', 'CAFETERIA · CANTEEN', { bg: '#f6f1e4', color: '#2b5ea6', size: 46, spacing: 3, radius: 12 });
  atlasText('snackbell', 'SNACK BELL', { bg: '#7a4e2c', color: '#ffe9c4', size: 55, spacing: 6, radius: 10, border: '#3f2712' });
  atlasText('busbay', 'BUS BAY', { bg: '#2b5ea6', color: '#ffffff', size: 56, spacing: 8, radius: 10 });
  atlasText('mess', 'MESS', { bg: '#f6f1e4', color: '#7a4e2c', size: 54, spacing: 8, radius: 10 });
  /* Sathyam Block terracotta panel lettering */
  atlasText('incubation', 'INCUBATION CENTRE', { color: '#3a1c15', size: 42, spacing: 1.5 });
  atlasText('examcell', 'EXAMINATION CELL', { color: '#3a1c15', size: 42, spacing: 1.5 });
  atlasText('centrallib', 'CENTRAL LIBRARY', { color: '#3a1c15', size: 42, spacing: 1.5 });
  /* Microsoft Innovation Center brushed-steel plaque */
  (function drawMIC() {
    const r = AR.mic, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    const g = ag.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#dfe4e8'); g.addColorStop(0.35, '#f4f6f8'); g.addColorStop(0.6, '#b9c1c8'); g.addColorStop(1, '#e6eaee');
    ag.fillStyle = g; ag.fillRect(x, y, w, h);
    ag.strokeStyle = 'rgba(60,68,76,0.65)'; ag.lineWidth = 4; ag.strokeRect(x + 2, y + 2, w - 4, h - 4);
    const sq = 24, gap = 4, lx = x + 38, ly = y + 36;
    const cols = ['#f25022', '#7fba00', '#00a4ef', '#ffb900'];
    for (let i = 0; i < 4; i++) {
      ag.fillStyle = cols[i];
      ag.fillRect(lx + (i % 2) * (sq + gap), ly + Math.floor(i / 2) * (sq + gap), sq, sq);
    }
    ag.textAlign = 'left'; ag.textBaseline = 'middle';
    ag.fillStyle = '#22272b'; ag.font = '700 40px "DejaVu Sans", Arial, sans-serif';
    ag.fillText('Microsoft', lx + 68, y + 54);
    const mw = ag.measureText('Microsoft').width;
    ag.fillStyle = '#5b646b'; ag.fillRect(lx + 68 + mw + 16, y + 30, 3, 46);
    ag.fillStyle = '#2b3137'; ag.font = '600 25px "DejaVu Sans", Arial, sans-serif';
    ag.fillText('Innovation', lx + 68 + mw + 34, y + 43);
    ag.fillText('Center', lx + 68 + mw + 34, y + 69);
    ag.strokeStyle = 'rgba(60,68,76,0.4)'; ag.lineWidth = 2;
    ag.beginPath(); ag.moveTo(x + 36, y + 106); ag.lineTo(x + w - 36, y + 106); ag.stroke();
    ag.textAlign = 'center'; ag.fillStyle = '#8a2f24'; ag.font = '700 24px "DejaVu Sans", Arial, sans-serif';
    if (ag.letterSpacing !== undefined) ag.letterSpacing = '4px';
    ag.fillText('ACE  ·  MIC SKILL CENTER', x + w / 2, y + 132);
    ag.restore();
  })();
  /* white two-panel campus directory board (left: Sathyam Block; right: other landmarks) */
  (function drawDirectory() {
    const panel = (r, chevronSide) => {
      const x = r[0], y = r[1], w = r[2], h = r[3];
      ag.save();
      ag.shadowColor = 'rgba(0,0,0,0.28)'; ag.shadowBlur = 10; ag.shadowOffsetY = 4;
      ag.fillStyle = '#f7f4ec'; roundRect(x + 6, y + 6, w - 12, h - 12, 16); ag.fill();
      ag.restore();
      ag.save();
      ag.strokeStyle = '#c9c2b2'; ag.lineWidth = 3;
      roundRect(x + 6, y + 6, w - 12, h - 12, 16); ag.stroke();
      /* red chevrons on the outer edge */
      ag.strokeStyle = '#c0392b'; ag.lineWidth = 9; ag.lineCap = 'round'; ag.lineJoin = 'round';
      const cxs = chevronSide < 0 ? x + 34 : x + w - 34;
      const dir = chevronSide < 0 ? -1 : 1;
      for (const oy of [0, 34]) {
        const cy = y + h / 2 - 17 + oy;
        ag.beginPath(); ag.moveTo(cxs - dir * 9, cy - 13); ag.lineTo(cxs + dir * 9, cy); ag.lineTo(cxs - dir * 9, cy + 13); ag.stroke();
      }
      ag.restore();
      return { x, y, w, h };
    };
    const famSerif = 'Georgia, "DejaVu Serif", serif';
    /* LEFT PANEL — SATHYAM BLOCK list */
    {
      const p = panel(AR.dirL, -1);
      const cx = p.x + p.w / 2 + 16;
      ag.save(); ag.letterSpacing = '0px'; ag.textAlign = 'center'; ag.textBaseline = 'middle';
      ag.fillStyle = '#1f3f7a';
      let fs = fitFont('SATHYAM BLOCK', p.w - 112, 38, 800);
      ag.font = '800 ' + fs + 'px "DejaVu Sans", Arial, sans-serif';
      ag.fillText('SATHYAM BLOCK', cx, p.y + 54);
      ag.strokeStyle = '#c9a34a'; ag.lineWidth = 4;
      ag.beginPath(); ag.moveTo(p.x + 72, p.y + 84); ag.lineTo(p.x + p.w - 56, p.y + 84); ag.stroke();
      const items = ['Principal Office', 'Exam Branch', 'Administrative Cell', 'Central Library', 'Training & Placement Cell', 'Incubation Centres', 'Cafeteria / Canteen'];
      ag.fillStyle = '#7c2b22';
      items.forEach((txt, i) => {
        const cy = p.y + 126 + i * 55;
        const f = fitFont(txt, p.w - 118, 33, 700, famSerif, 'italic');
        ag.font = 'italic 700 ' + f + 'px ' + famSerif;
        ag.fillText(txt, cx, cy);
        if (i < items.length - 1) {
          ag.strokeStyle = 'rgba(124,43,34,0.18)'; ag.lineWidth = 1.5;
          ag.beginPath(); ag.moveTo(p.x + 94, cy + 28); ag.lineTo(p.x + p.w - 74, cy + 28); ag.stroke();
        }
      });
      ag.restore();
    }
    /* RIGHT PANEL — other named destinations */
    {
      const p = panel(AR.dirR, 1);
      const cx = p.x + p.w / 2 - 14;
      ag.save(); ag.letterSpacing = '0px'; ag.textAlign = 'center'; ag.textBaseline = 'middle';
      const lines = ['JAGANNADHA', 'STAFF QUARTERS', 'RAMAIAH AUDITORIUM', 'SUBHAM GIRLS HOSTEL', 'SUBHASH BOYS HOSTEL'];
      ag.fillStyle = '#1f3f7a';
      let cy = p.y + 44;
      lines.forEach((txt, i) => {
        const f = fitFont(txt, p.w - 112, i === 0 ? 32 : 30, 800);
        ag.font = '800 ' + f + 'px "DejaVu Sans", Arial, sans-serif';
        ag.fillText(txt, cx, cy);
        cy += 36;
        if (i === 1) {
          ag.strokeStyle = '#c9a34a'; ag.lineWidth = 3;
          ag.beginPath(); ag.moveTo(p.x + 62, cy - 12); ag.lineTo(p.x + p.w - 62, cy - 12); ag.stroke();
          cy += 14;
        }
      });
      ag.restore();
    }
  })();
  /* chrome I ❤ ACE letters on transparent background (red heart, dark outline) */
  (function drawILoveACE() {
    const r = AR.iloveace, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    ag.font = '900 176px "DejaVu Sans", Arial, sans-serif';
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    const cy = y + h / 2 + 4;
    const chrome = ag.createLinearGradient(0, y + 28, 0, y + h - 26);
    chrome.addColorStop(0, '#ffffff'); chrome.addColorStop(0.22, '#e7eef4'); chrome.addColorStop(0.42, '#9aa8b4');
    chrome.addColorStop(0.55, '#f9fcff'); chrome.addColorStop(0.74, '#6f7f8c'); chrome.addColorStop(0.9, '#cfd9e1'); chrome.addColorStop(1, '#f2f7fb');
    const drawT = (txt, cx) => {
      ag.lineJoin = 'round'; ag.strokeStyle = '#16212b'; ag.lineWidth = 13; ag.strokeText(txt, cx, cy + 2);
      ag.fillStyle = chrome; ag.fillText(txt, cx, cy + 2);
      ag.strokeStyle = 'rgba(255,255,255,0.55)'; ag.lineWidth = 2; ag.strokeText(txt, cx, cy + 2);
    };
    drawT('I', x + 96);
    drawT('ACE', x + 566);
    /* red heart */
    const hx = x + 268, hy = y + h / 2 + 8, s = 92;
    ag.beginPath();
    ag.moveTo(hx, hy + s * 0.72);
    ag.bezierCurveTo(hx - s * 1.18, hy + s * 0.02, hx - s * 0.86, hy - s * 0.86, hx - s * 0.34, hy - s * 0.62);
    ag.bezierCurveTo(hx - s * 0.12, hy - s * 0.52, hx, hy - s * 0.34, hx, hy - s * 0.22);
    ag.bezierCurveTo(hx, hy - s * 0.34, hx + s * 0.12, hy - s * 0.52, hx + s * 0.34, hy - s * 0.62);
    ag.bezierCurveTo(hx + s * 0.86, hy - s * 0.86, hx + s * 1.18, hy + s * 0.02, hx, hy + s * 0.72);
    ag.closePath();
    const hg = ag.createLinearGradient(hx - s, hy - s, hx + s, hy + s);
    hg.addColorStop(0, '#ff6a5e'); hg.addColorStop(0.45, '#e4231c'); hg.addColorStop(1, '#a9120f');
    ag.lineJoin = 'round'; ag.strokeStyle = '#3a0908'; ag.lineWidth = 12; ag.stroke();
    ag.fillStyle = hg; ag.fill();
    ag.fillStyle = 'rgba(255,255,255,0.42)';
    ag.beginPath(); ag.ellipse(hx - s * 0.42, hy - s * 0.36, s * 0.16, s * 0.09, -0.6, 0, 6.283); ag.fill();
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
  pushGround(M.grass, 760, 760, 0, -0.02, -8, 22);
  /* semi-rural patchwork fields around the campus, as seen in the tour aerials */
  for (const f of [
    [-154, -98, 152, 62, M.fieldDry, 0.05], [-154, -34, 152, 62, M.field, -0.04], [-154, 30, 152, 64, M.fieldDry, 0.03],
    [-152, 92, 148, 56, M.field, 0.02], [-45, 94, 66, 60, M.fieldDry, -0.05], [45, 94, 66, 60, M.field, 0.04],
    [78, -60, 150, 64, M.field, 0.03], [78, 6, 150, 60, M.fieldDry, -0.04], [78, 76, 150, 48, M.field, 0.05],
    [153, 104, 150, 44, M.fieldDry, -0.02], [-30, -118, 92, 80, M.fieldDry, 0.04], [66, -118, 92, 80, M.field, -0.03],
    [-121, 177, 218, 70, M.fieldDry, 0.03], [121, 177, 218, 70, M.field, -0.04], [0, 247, 460, 66, M.fieldDry, 0.02]
  ]) {
    const tw = Math.max(8, Math.round(f[2] / 9.5)), th = Math.max(6, Math.round(f[3] / 9.5));
    pushGround(f[4], f[2], f[3], f[0], -0.008, f[1], tw, th, f[5]);
  }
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

  /* ---------- MAIN GATE (z = 64) · terracotta + peach walls as filmed ---------- */
  (function buildGate() {
    /* sloped wall wedge: front/back/top/sides, indexed with full position/normal/uv */
    function slopedWall(mat, xa, ha, xb, hb, z, thick) {
      const zf = z + thick / 2, zb = z - thick / 2;
      const P = [], N = [], U = [], I = [];
      const quad = (verts, n, uvFn) => {
        const base = P.length / 3;
        verts.forEach((v, i) => {
          P.push(v[0], v[1], v[2]);
          N.push(n[0], n[1], n[2]);
          U.push(uvFn(v, i)[0], uvFn(v, i)[1]);
        });
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      const uvf = v => [(v[0] - xa) / 4, v[1] / 4];
      const uvt = v => [v[0] / 4, v[2] / 4];
      quad([[xa, 0, zf], [xb, 0, zf], [xb, hb, zf], [xa, ha, zf]], [0, 0, 1], uvf);
      quad([[xb, 0, zb], [xa, 0, zb], [xa, ha, zb], [xb, hb, zb]], [0, 0, -1], uvf);
      const dxT = xb - xa, dyT = hb - ha;
      const tl = Math.hypot(dxT, dyT, thick) || 1;
      const nT = [-dyT * thick / tl * (thick > 0 ? 1 : 1), dxT * thick / tl, 0];
      nT[0] = -dyT / tl; nT[1] = dxT / tl; nT[2] = 0;
      if (dyT < 0) { nT[0] = -dyT / Math.hypot(dxT, dyT); nT[1] = Math.abs(dxT) / Math.hypot(dxT, dyT); }
      else { nT[0] = -dyT / Math.hypot(dxT, dyT); nT[1] = dxT / Math.hypot(dxT, dyT); }
      const nTl = Math.hypot(nT[0], nT[1]) || 1; nT[0] /= nTl; nT[1] /= nTl;
      quad([[xa, ha, zf], [xb, hb, zf], [xb, hb, zb], [xa, ha, zb]], [nT[0], Math.abs(nT[1]), 0], uvt);
      quad([[xa, 0, zb], [xa, 0, zf], [xa, ha, zf], [xa, ha, zb]], [-1, 0, 0], uvt);
      quad([[xb, 0, zf], [xb, 0, zb], [xb, hb, zb], [xb, hb, zf]], [1, 0, 0], uvt);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I);
      bucketOf(mat, true, false).geos.push(g);
    }
    /* asymmetric gate walls: terracotta left (high outside), peach right (high outside) */
    slopedWall(M.terracotta, -27.5, 9.6, -10.2, 7.3, 64, 1.0);
    slopedWall(M.peach, 10.2, 7.5, 27.5, 10.2, 64, 1.0);
    /* stone plinth along both gate walls */
    pushBox(M.stone, 17.3, 0.5, 1.12, -18.85, 0.25, 64);
    pushBox(M.stone, 17.3, 0.5, 1.12, 18.85, 0.25, 64);
    /* low cream boundary wall continuing to the campus corners + brick pillars */
    for (const side of [-1, 1]) {
      for (let x = side * 30.5; Math.abs(x) <= 70; x += side * 8.2) {
        const w = Math.min(8.2, 73 - Math.abs(x));
        if (w <= 0.2) continue;
        pushBox(M.cream, w, 2.3, 0.5, x, 1.15, 64);
        pushBox(M.cream, w, 0.22, 0.68, x, 2.4, 64);
      }
      for (let x = side * 28; Math.abs(x) <= 71; x += side * 11) {
        pushBox(M.brick, 1.25, 3.0, 1.25, x, 1.5, 64);
        pushBox(M.white, 1.45, 0.22, 1.45, x, 3.1, 64);
      }
    }
    /* bronze crest + metallic ACE lettering on the peach right wall */
    addSign('gateCrest', 2.35, 2.35, 18.6, 7.62, 64.56, 0, { circle: true });
    addSign('gateSign', 10.2, 3.2, 18.6, 4.88, 64.56, 0);
    /* Telugu lettering on the terracotta left wall */
    addSign('gateTelugu', 10.2, 3.4, -18.6, 6.35, 64.56, 0);
    /* security window with white frame + mullions on the left wall */
    pushBox(M.white, 2.7, 2.0, 0.14, -14.4, 3.15, 64.55);
    pushBox(M.glassDark, 2.36, 1.66, 0.1, -14.4, 3.15, 64.62);
    pushBox(M.white, 0.09, 1.66, 0.12, -14.4, 3.15, 64.66);
    pushBox(M.white, 2.36, 0.09, 0.12, -14.4, 3.15, 64.66);
    pushBox(M.white, 2.85, 0.13, 0.42, -14.4, 2.08, 64.72);
    /* potted spiky shrubs along the wall bases (before the TEDx board) */
    for (let x = -25.6; x <= -11.2; x += 1.55) {
      pushBox(M.cream, 1.15, 0.42, 1.0, x, 0.21, 65.15);
      for (let k = 0; k < 5; k++) {
        const g = new THREE.ConeGeometry(0.16, 1.15 + (k % 2) * 0.35, 5);
        g.rotateZ((k - 2) * 0.26); g.rotateX((k % 2 ? 1 : -1) * 0.16);
        pushGeo(k % 2 ? M.gymGreen : M.hedge, g, x + (k - 2) * 0.14, 0.88 + (k % 2) * 0.1, 65.15 + ((k % 3) - 1) * 0.16, { cast: false });
      }
    }
    for (let x = 11.2; x <= 20.2; x += 1.55) {
      pushBox(M.cream, 1.15, 0.42, 1.0, x, 0.21, 65.15);
      for (let k = 0; k < 5; k++) {
        const g = new THREE.ConeGeometry(0.16, 1.15 + (k % 2) * 0.35, 5);
        g.rotateZ((k - 2) * 0.26); g.rotateX((k % 2 ? 1 : -1) * 0.16);
        pushGeo(k % 2 ? M.gymGreen : M.hedge, g, x + (k - 2) * 0.14, 0.88 + (k % 2) * 0.1, 65.15 + ((k % 3) - 1) * 0.16, { cast: false });
      }
    }
    /* dark TEDx ACE hoarding beside the gate */
    pushBox(M.dark, 0.14, 2.9, 0.14, 22.0, 1.45, 65.62);
    pushBox(M.dark, 0.14, 2.9, 0.14, 23.6, 1.45, 65.32);
    pushBox(M.dark, 3.42, 3.42, 0.16, 22.8, 2.2, 65.44, { ry: -0.24 });
    addSign('tedx', 3.2, 3.2, 22.76, 2.2, 65.56, -0.24);
    /* red-brick pillars on stone pedestals with thin stone caps */
    for (const side of [-1, 1]) {
      pushBox(M.stone, 2.25, 0.9, 2.25, side * 10.6, 0.45, 64);
      pushBox(M.brick, 1.8, 6.7, 1.8, side * 10.6, 4.25, 64);
      for (const y of [2.7, 4.5, 6.3]) pushBox(M.white, 1.94, 0.22, 1.94, side * 10.6, y, 64);
      pushBox(M.stone, 2.05, 0.22, 2.05, side * 10.6, 7.7, 64);
    }
    /* flat white slab canopy with fascia + soffit and two floodlights */
    pushBox(M.white, 24.6, 0.85, 5.6, 0, 8.35, 63.4);
    pushBox(M.white, 25.0, 0.95, 0.28, 0, 8.35, 66.34);
    pushBox(M.slab, 23.4, 0.12, 5.2, 0, 7.9, 63.4);
    for (const fx of [-9.8, 9.8]) {
      pushBox(M.dark, 1.6, 0.62, 1.0, fx, 9.08, 65.6);
      pushBox(M.steel, 0.16, 0.5, 0.16, fx, 8.95, 65.2);
      pushBox(M.lamp, 1.36, 0.4, 0.1, fx, 9.06, 66.12);
    }
    /* white horizontal-slat gate leaves, swung open inward */
    for (const side of [-1, 1]) {
      const hx = side * 9.55, hz = 63.85;
      const a = 1.12;
      const dx = -side * Math.cos(a), dz = -Math.sin(a);
      const ry = Math.atan2(-dz, dx);
      const L = 9.0;
      const at = (t, y) => [hx + dx * t, y, hz + dz * t];
      let p;
      for (const y of [0.72, 1.22, 1.72, 2.22, 2.72, 3.22]) {
        p = at(L / 2, y);
        pushBox(M.white, L - 0.36, 0.2, 0.1, p[0], p[1], p[2], { ry });
      }
      for (const t of [0.16, L - 0.16]) {
        p = at(t, 1.95);
        pushBox(M.steel, 0.26, 3.72, 0.2, p[0], p[1], p[2], { ry });
      }
      p = at(L / 2, 3.68);
      pushBox(M.steel, L, 0.16, 0.16, p[0], p[1], p[2], { ry });
      p = at(L / 2, 0.34);
      pushBox(M.steel, L, 0.16, 0.16, p[0], p[1], p[2], { ry });
    }
    /* security cabin (left of gate, inside) with cream-white roof */
    pushBox(M.cream, 3.4, 3.0, 3.0, -15, 1.6, 58.4, { tw: 4, th: 4 });
    pushBox(M.white, 3.95, 0.26, 3.55, -15, 3.22, 58.4);
    pushBox(M.slab, 4.3, 0.16, 3.9, -15, 3.42, 58.4);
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
    /* white two-panel campus directory signpost on the west footpath */
    (function directoryBoard() {
      const px = -12.25, pz = 43.6;
      pushBox(M.dark, 0.16, 4.5, 0.16, px, 2.25, pz);
      pushBox(M.steel, 0.5, 0.14, 0.5, px, 0.07, pz);
      /* backing trays so the board reads from both sides */
      pushBox(M.steel, 2.07, 2.49, 0.08, -13.3, 3.3, pz - 0.04);
      pushBox(M.steel, 2.07, 1.44, 0.08, -11.15, 3.55, pz - 0.04);
      addSign('dirL', 2.05, 2.47, -13.3, 3.3, pz + 0.015, 0);
      addSign('dirR', 2.05, 1.42, -11.15, 3.55, pz + 0.015, 0);
    })();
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

  /* ---------- SATHYAM BLOCK · CENTRAL LIBRARY (west, z 4..24) ---------- */
  (function buildLibrary() {
    const x = -44, z = 14, w = 30, d = 20, h = 15.2;
    const top = addBuilding(x, z, w, d, h, M.library, TILES.library, { parapetMat: M.white });
    const fz = z + d / 2;   /* front face z = 24 */
    /* two terracotta / red-oxide panels on the front facade */
    for (const pc of [-54.3, -33.7]) {
      pushBox(M.terracotta, 8.0, 9.8, 0.3, pc, 10.3, fz + 0.13);
      pushBox(M.peachDark, 8.2, 0.2, 0.36, pc, 15.28, fz + 0.13);
      /* grid of small dark glass windows */
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          pushBox(M.glassDark, 1.15, 0.78, 0.1, pc - 2.85 + c * 1.9, 6.9 + r * 1.5, fz + 0.31);
          pushBox(M.white, 1.31, 0.08, 0.12, pc - 2.85 + c * 1.9, 7.33 + r * 1.5, fz + 0.31);
        }
      }
    }
    addSign('centrallib', 5.9, 0.92, -54.3, 13.75, fz + 0.31, 0);
    addSign('incubation', 5.9, 0.92, -54.3, 12.45, fz + 0.31, 0);
    addSign('examcell', 5.9, 0.92, -33.7, 13.75, fz + 0.31, 0);
    /* central SATHYAM tower with tall teal glass stair bay */
    pushBox(M.terracotta, 8.6, 18.4, 1.3, x, 10.2, fz - 0.05);
    pushBox(M.peachDark, 9.0, 0.3, 1.55, x, 19.55, fz);
    pushBox(M.white, 8.9, 0.22, 1.4, x, 16.55, fz);
    pushBox(M.glassTeal, 7.0, 12.1, 0.14, x, 10.35, fz + 0.63);
    /* white mullions framing the teal glass */
    for (const mx of [-3.55, 3.55]) pushBox(M.white, 0.24, 12.3, 0.24, x + mx, 10.35, fz + 0.66);
    for (const my of [7.38, 10.35, 13.28]) pushBox(M.white, 7.3, 0.16, 0.22, x, my, fz + 0.68);
    pushBox(M.white, 0.18, 12.1, 0.22, x, 10.35, fz + 0.68);
    pushBox(M.white, 7.4, 0.2, 0.26, x, 4.3, fz + 0.66);
    pushBox(M.white, 7.4, 0.2, 0.26, x, 16.42, fz + 0.66);
    addSign('sathyam', 7.4, 2.31, x, 18.05, fz + 0.66, 0);
    /* glass entrance doors + white/terracotta portico and steps */
    addSteps(x, fz + 0.3, 10, 4, M.stone);
    pushBox(M.terracotta, 6.0, 4.3, 0.3, x, 3.0, fz + 0.55);
    pushBox(M.glassDark, 3.8, 3.4, 0.14, x, 2.75, fz + 0.73);
    pushBox(M.white, 0.12, 3.4, 0.16, x, 2.75, fz + 0.76);
    pushBox(M.white, 4.0, 0.14, 0.18, x, 4.15, fz + 0.74);
    pushBox(M.white, 3.8, 0.14, 0.18, x, 1.85, fz + 0.74);
    addColumns([-47.8, -46.2, -41.8, -40.2], fz + 3.25, 0, 4.85, 0.66, M.white);
    pushBox(M.white, 9.2, 0.42, 3.9, x, 5.02, fz + 2.05);
    pushBox(M.terracotta, 9.5, 0.22, 4.15, x, 5.34, fz + 2.05);
    pushBox(M.white, 0.16, 0.16, 3.8, x, 4.55, fz + 2.05);
    /* exterior staircase on the east side */
    for (let i = 0; i < 13; i++) {
      pushBox(M.stone, 2.6, 0.22, 0.55, -28.5, 0.22 + i * 0.22, 22.8 - i * 0.55, { cast: i < 3 });
    }
    pushBox(M.white, 2.6, 0.32, 5.4, -28.5, 3.08, 19.7);
    for (const zz of [17.4, 19.7, 22.0]) pushBox(M.white, 0.14, 1.0, 0.14, -27.3, 3.75, zz);
    pushBox(M.white, 0.16, 0.14, 5.4, -27.3, 4.28, 19.7);
    /* rooftop AC units + tilted solar array */
    const roofY = top + 0.48;
    pushBox(M.slab, 5.0, 1.7, 3.4, -55.0, roofY + 0.85, 8.6);
    pushBox(M.slab, 4.2, 1.5, 3.2, -32.6, roofY + 0.75, 8.2);
    for (const px of [-56.2, -51.0, -36.8, -31.6]) {
      for (const pz of [19.4, 12.6]) {
        pushBox(M.solar, 4.8, 0.14, 2.7, px, roofY + 0.55, pz, { rx: -0.34, cast: false });
      }
    }
    for (const px of [-54.0, -48.8, -34.4, -29.4]) {
      pushBox(M.steel, 0.14, 0.85, 0.14, px, roofY + 0.35, 11.2);
      pushBox(M.steel, 0.14, 0.85, 0.14, px, roofY + 0.35, 13.8);
    }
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
    /* RAMAIAH AUDITORIUM lettering + circular crest medallions on the facade */
    addSign('auditorium', 11.2, 2.24, x, 8.35, 23.55, 0);
    addSign('gateCrest', 2.2, 2.2, 39.8, 8.55, 23.55, 0, { circle: true });
    addSign('gateCrest', 2.2, 2.2, 60.2, 8.55, 23.55, 0, { circle: true });
    /* slim white fins on the facade for depth */
    for (let fx = 37; fx <= 63; fx += 4.3) pushBox(M.white, 0.42, 10.2, 0.5, fx, 6.0, 23.2);
    pushBox(M.cream, 33, 0.4, 0.9, x, 11.1, 23.1);
  })();

  /* ---------- ACADEMIC BLOCK 1 · MALLIKARJUNA (north centre, z −60..−38) ---------- */
  (function buildBlock1() {
    const x = 0, z = -49, w = 42, d = 22, h = 15.4;
    const top = addBuilding(x, z, w, d, h, M.brickGlass, TILES.brickGlass, { parapetMat: M.peach });
    const fz = z + d / 2;   /* front facade z = -38 */
    /* grey-stone piers + teal glass strips flanking the central tower */
    for (const side of [-1, 1]) {
      pushBox(M.greyStone, 2.2, 14.2, 0.34, side * 8.4, 8.3, fz + 0.05);
      pushBox(M.glassTeal, 1.5, 10.2, 0.16, side * 11.0, 9.8, fz + 0.14);
      pushBox(M.greyStone, 2.2, 14.2, 0.34, side * 13.7, 8.3, fz + 0.05);
      pushBox(M.glassTeal, 1.4, 10.2, 0.16, side * 16.3, 9.8, fz + 0.14);
      pushBox(M.greyStone, 2.4, 14.2, 0.34, side * 19.2, 8.3, fz + 0.05);
      /* narrow teal stair-well glazing on the side walls */
      pushBox(M.glassTeal, 0.14, 8.6, 4.2, side * 21.07, 9.8, -52);
      pushBox(M.white, 0.2, 0.2, 4.4, side * 21.06, 14.18, -52);
      pushBox(M.white, 0.2, 0.2, 4.4, side * 21.06, 5.42, -52);
    }
    /* central peach stair tower with MALLIKARJUNA + tall teal glass */
    pushBox(M.peach, 11.0, 19.4, 1.4, x, 10.7, fz + 0.35);
    pushBox(M.peachDark, 11.5, 0.32, 1.7, x, 20.52, fz + 0.35);
    pushBox(M.white, 11.25, 0.24, 1.5, x, 17.18, fz + 0.36);
    pushBox(M.white, 11.2, 0.22, 0.34, x, 4.5, fz + 0.5);
    for (const sx of [-5.55, 5.55]) pushBox(M.white, 0.26, 19.4, 0.3, sx, 10.7, fz + 0.98);
    pushBox(M.glassTeal, 8.2, 12.5, 0.14, x, 10.85, fz + 1.07);
    for (const sx of [-4.1, 4.1]) pushBox(M.white, 0.22, 12.7, 0.24, sx, 10.85, fz + 1.1);
    for (const sy of [7.68, 10.85, 14.02]) pushBox(M.white, 8.4, 0.16, 0.22, x, sy, fz + 1.12);
    pushBox(M.white, 0.18, 12.5, 0.22, x, 10.85, fz + 1.12);
    addSign('mallikarjuna', 10.2, 2.13, x, 18.85, fz + 1.16, 0);
    /* glass entrance doors under the tower */
    pushBox(M.glassDark, 4.6, 3.35, 0.16, x, 2.72, fz + 1.06);
    pushBox(M.white, 0.14, 3.35, 0.2, x, 2.72, fz + 1.1);
    pushBox(M.white, 4.8, 0.16, 0.22, x, 4.4, fz + 1.1);
    pushBox(M.white, 4.8, 0.16, 0.22, x, 1.06, fz + 1.1);
    /* entrance portico with ACADEMIC BLOCK fascia, columns and steps */
    addSteps(x, fz + 1.0, 14, 4, M.stone);
    addColumns([-6.6, -4.4, 4.4, 6.6], fz + 3.5, 0, 6.1, 0.8, M.white);
    pushBox(M.white, 15.6, 1.3, 4.8, x, 6.75, fz + 3.0);
    pushBox(M.peach, 16.0, 0.26, 5.2, x, 7.53, fz + 3.0);
    addSign('block1', 7.4, 1.39, x, 6.75, fz + 5.7, 0);
    /* external concrete staircase on the east side */
    for (let i = 0; i < 14; i++) {
      pushBox(M.stone, 3.0, 0.24, 0.62, 23.0, 0.24 + i * 0.24, -38.8 - i * 0.62, { cast: true });
    }
    pushBox(M.white, 3.2, 0.34, 3.2, 23.0, 3.42, -48.5);
    for (const pz of [-47.2, -49.8]) for (const px of [21.6, 24.4]) {
      pushBox(M.white, 0.32, 3.25, 0.32, px, 1.62, pz);
    }
    pushBox(M.white, 0.1, 0.1, 8.7, 24.45, 2.9, -42.83, { rx: 0.37 });
    for (const rp of [[-39.3, 0.62], [-43.0, 1.55], [-46.7, 2.48]]) {
      pushBox(M.white, 0.1, 1.1, 0.1, 24.45, rp[1], rp[0]);
    }
    /* rooftop setback structure + AC units */
    pushBox(M.white, 10, 1.9, 5.6, -9, top + 1.4, -52);
    pushBox(M.peach, 10.5, 0.26, 6.0, -9, top + 2.47, -52);
    pushBox(M.slab, 4.6, 1.5, 3.2, 8, top + 1.2, -52);
    pushBox(M.slab, 3.8, 1.3, 3.0, 12, top + 1.1, -45);
    pushBox(M.slab, 4.2, 1.4, 3.0, -10, top + 1.15, -45);
  })();

  /* ---------- ACADEMIC BLOCK 2 (west U-block around a courtyard) ---------- */
  (function buildBlock2() {
    const h = 15.6, tile = TILES.block2;
    /* north bar */
    const topN = addBuilding(-49, -37, 38, 10, h, M.block2, tile, { parapetMat: M.white });
    /* west + east wings running south */
    addBuilding(-63.5, -22, 9, 22, h, M.block2, tile, { parapetMat: M.white });
    addBuilding(-34.5, -22, 9, 22, h, M.block2, tile, { parapetMat: M.white });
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
    /* Microsoft Innovation Center (MIC) plaque on the avenue-facing and south faces */
    addSign('mic', 7.4, 1.85, 30.86, 8.55, -31.5, -Math.PI / 2);
    addSign('mic', 7.6, 1.9, 55.0, 9.15, -9.92, 0);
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
    const top = addBuilding(x, z, w, d, h, M.hostel, TILES.hostel, { parapetMat: M.white });
    addSign('boyshostel', 10.4, 2.28, x, top + 1.45, z + d / 2 + 0.5, 0);
    /* roof water tanks + solar array */
    for (const dx of [-10, 8]) {
      pushGeo(M.tank, new THREE.CylinderGeometry(1.25, 1.25, 2.2, 12), x + dx, top + 1.6, z - 2);
      pushBox(M.dark, 1.8, 0.5, 1.8, x + dx, top + 0.55, z - 2);
    }
    for (const px of [-14.2, -8.4, 3.2, 9.0]) {
      pushBox(M.solar, 5.0, 0.14, 2.6, x + px + 3.4, top + 0.92, z + 2.2, { rx: -0.34, cast: false });
    }
    for (const px of [-11.0, -2.2, 9.6]) pushBox(M.steel, 0.14, 0.8, 0.14, x + px, top + 0.5, z + 2.2);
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
    const top = addBuilding(x, z, w, d, h, M.hostel, TILES.hostel, { parapetMat: M.white });
    addSign('girlshostel', 10.2, 2.24, x, top + 1.45, z + d / 2 + 0.5, 0);
    for (const dx of [-9, 9]) {
      pushGeo(M.tank, new THREE.CylinderGeometry(1.25, 1.25, 2.2, 12), x + dx, top + 1.6, z - 2);
      pushBox(M.dark, 1.8, 0.5, 1.8, x + dx, top + 0.55, z - 2);
    }
    for (const px of [-15.0, -9.2, 1.0, 6.8]) {
      pushBox(M.solar, 5.0, 0.14, 2.6, x + px + 3.4, top + 0.92, z + 2.2, { rx: -0.34, cast: false });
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
      const wid = 2.5;
      /* body: bright yellow (or white van), tall lower panel, window band, white roof */
      pushBox(colorMat, len, 1.55, wid, cx, 1.3, cz);
      pushBox(colorMat, len, 1.0, wid, cx, 2.5, cz);
      /* black window frames + inset tinted glass, black pillars between bays */
      pushBox(M.dark, len * 0.86, 0.68, wid + 0.05, cx, 2.52, cz);
      pushBox(M.glassDark, len * 0.82, 0.54, wid + 0.1, cx, 2.52, cz);
      const bays = isService ? 2 : 4;
      for (let i = -bays; i <= bays; i++) {
        pushBox(M.dark, 0.12, 0.62, wid + 0.13, cx + i * len * 0.82 / (bays * 2 + 1), 2.52, cz);
      }
      pushBox(M.white, len + 0.12, 0.3, wid + 0.04, cx, 3.08, cz);
      pushBox(M.dark, len + 0.14, 0.34, wid + 0.06, cx, 0.5, cz);
      /* front end (+x): black surround, windscreen, headlights, bumper */
      pushBox(M.dark, 0.14, 1.25, wid * 0.92, cx + len / 2 + 0.02, 2.2, cz);
      pushBox(M.glassDark, 0.08, 1.02, wid * 0.78, cx + len / 2 + 0.09, 2.24, cz);
      pushBox(M.dark, 0.16, 0.42, wid * 0.96, cx + len / 2 + 0.02, 0.62, cz);
      for (const hz of [-wid * 0.33, wid * 0.33]) {
        pushBox(M.lamp, 0.08, 0.28, 0.34, cx + len / 2 + 0.11, 1.16, cz + hz);
      }
      /* rear end (-x) with tail lights */
      for (const hz of [-wid * 0.34, wid * 0.34]) {
        pushBox(M.gateRed, 0.08, 0.28, 0.28, cx - len / 2 - 0.05, 1.3, cz + hz);
      }
      if (isService) {
        pushBox(M.blue, len + 0.02, 0.2, wid + 0.07, cx, 1.62, cz);
        pushBox(M.white, len * 0.5, 0.5, wid * 0.8, cx - len * 0.2, 3.4, cz);
      } else {
        pushBox(M.dark, 0.12, 0.16, wid * 0.9, cx, 1.84, cz);   /* thin dark trim line */
        pushBox(M.slab, len * 0.3, 0.2, wid * 0.64, cx - len * 0.1, 3.32, cz);   /* roof hatch */
      }
      for (const wx of [-len * 0.31, len * 0.31]) {
        for (const wz of [-wid / 2 - 0.05, wid / 2 + 0.05]) {
          pushGeo(M.dark, new THREE.CylinderGeometry(0.5, 0.5, 0.32, 12), cx + wx, 0.5, cz + wz, { rx: Math.PI / 2 });
        }
      }
    }
    const busXs = [-62, -52, -42, -32];
    for (const bx of busXs) addBus(bx, 59.2, 8.6, M.busYellow, false);
    for (const bx of [-57, -46.5, -36]) addBus(bx, 51.6, 8.6, M.busYellow, false);
    addBus(-31, 45.8, 5.2, M.white, true);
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
    /* low dark rail under the chrome letters with two legs */
    pushBox(M.dark, 13.0, 0.24, 0.22, 25, 0.92, 50.4);
    for (const lx of [20.2, 29.8]) pushBox(M.dark, 0.24, 0.86, 0.24, lx, 0.43, 50.4);
    /* white kerb around the lawn edge along the avenue */
    pushBox(M.white, 0.35, 0.22, 15, 13.3, 0.11, 53.5);
    /* pots with clipped shrubs flanking the lawn */
    for (const p of [[16.2, 58.8], [33.8, 58.8], [16.2, 47.6], [33.8, 47.6]]) {
      pushGeo(M.cream, new THREE.CylinderGeometry(0.65, 0.5, 0.7, 10), p[0], 0.35, p[1]);
      pushGeo(M.hedge, new THREE.SphereGeometry(0.56, 7, 5), p[0], 0.98, p[1]);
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
    /* court hoops: steel post with yellow/black striped pad, white backboard, red rim */
    for (const side of [-1, 1]) {
      const px = cx + side * 7.35;
      pushBox(M.steel, 0.18, 3.6, 0.18, px, 1.8, cz);
      for (let k = 0; k < 4; k++) {
        pushBox(k % 2 ? M.dark : M.busYellow, 0.5, 0.44, 0.56, px, 0.3 + k * 0.46, cz);
      }
      pushBox(M.steel, 0.72, 0.12, 0.14, cx + side * 7.0, 3.42, cz);
      pushBox(M.white, 0.14, 1.05, 1.75, cx + side * 6.6, 3.25, cz);
      pushBox(M.gateRed, 0.06, 0.62, 0.64, cx + side * 6.55, 3.25, cz, { cast: false });
      pushGeo(M.gateRed, new THREE.TorusGeometry(0.34, 0.055, 6, 14), cx + side * 6.12, 2.98, cz, { rx: Math.PI / 2 });
    }
    /* sand volleyball court with white net poles and net */
    (function volleyball() {
      const vx = 65.4, vz = 51.0;
      const g = new THREE.PlaneGeometry(9, 10);
      g.rotateX(-Math.PI / 2);
      g.translate(vx, 0.07, vz);
      bucketOf(M.volley, false, true).geos.push(g);
      pushBox(M.white, 0.14, 2.7, 0.14, vx - 4.3, 1.35, vz);
      pushBox(M.white, 0.14, 2.7, 0.14, vx + 4.3, 1.35, vz);
      pushPanel(M.fence, 8.6, 0.95, vx, 2.05, vz, 0, 0.8, 0.8);
      pushBox(M.white, 8.6, 0.09, 0.07, vx, 2.55, vz);
      pushBox(M.gateRed, 0.06, 2.5, 0.06, vx - 4.34, 1.25, vz);
      pushBox(M.gateRed, 0.06, 2.5, 0.06, vx + 4.34, 1.25, vz);
    })();
    /* green badminton court beside the basketball fence, with steel posts and a white net */
    (function badminton() {
      const bx = 38.9, bz = 50.2, bw = 5.8, bd = 11.6;
      const g = new THREE.PlaneGeometry(bw, bd);
      g.rotateX(-Math.PI / 2);
      g.translate(bx, 0.072, bz);
      bucketOf(M.badminton, false, true).geos.push(g);
      for (const sx of [bx - bw / 2 + 0.05, bx + bw / 2 - 0.05]) pushBox(M.steel, 0.09, 1.55, 0.09, sx, 0.805, bz);
      const netGeo = new THREE.PlaneGeometry(bw - 0.2, 0.78);
      const nuv = netGeo.attributes.uv;
      for (let i = 0; i < nuv.count; i++) nuv.setXY(i, nuv.getX(i) * 9, nuv.getY(i) * 1.4);
      netGeo.translate(bx, 1.17, bz);
      bucketOf(M.netWhite, false, false).geos.push(netGeo);
      pushBox(M.white, bw - 0.12, 0.07, 0.05, bx, 1.57, bz, { cast: false });
    })();
    /* long-jump pit in the south-east strip of the sports ground: clay runway, take-off board, sand bed */
    pushGround(M.clay, 8.0, 1.15, 60.8, 0.052, 59.4, 4);
    pushGround(M.sand, 4.8, 1.8, 67.6, 0.058, 59.4, 2);
    pushBox(M.white, 0.22, 0.03, 1.15, 64.55, 0.058, 59.4, { cast: false });
    /* cricket nets: three green-framed lanes on red earth */
    for (let lane = 0; lane < 3; lane++) {
      const lz = 31.6 + lane * 4.2, lx1 = 46.4, lx2 = 55.2, lh = 2.5, lw = 3.4;
      for (const px of [lx1, lx2]) for (const pz of [lz - lw / 2, lz + lw / 2]) pushBox(M.gymGreen, 0.16, lh, 0.16, px, lh / 2 + 0.05, pz);
      pushBox(M.gymGreen, lx2 - lx1 + 0.16, 0.14, 0.14, (lx1 + lx2) / 2, lh + 0.05, lz - lw / 2);
      pushBox(M.gymGreen, lx2 - lx1 + 0.16, 0.14, 0.14, (lx1 + lx2) / 2, lh + 0.05, lz + lw / 2);
      pushPanel(M.fence, lx2 - lx1, lw, (lx1 + lx2) / 2, lh + 0.03, lz, 0, 0.8, 0.8, { rx: -Math.PI / 2 });
      pushPanel(M.fence, lx2 - lx1, lh, (lx1 + lx2) / 2, lh / 2 + 0.05, lz - lw / 2, 0, 0.8, 0.8);
      pushPanel(M.fence, lx2 - lx1, lh, (lx1 + lx2) / 2, lh / 2 + 0.05, lz + lw / 2, 0, 0.8, 0.8);
      pushPanel(M.fence, lw, lh, lx2, lh / 2 + 0.05, lz, Math.PI / 2, 0.8, 0.8);
      pushGround(M.clay, 7.6, 1.7, (lx1 + lx2) / 2, 0.06, lz, 4);
    }
    /* open gym: green posts with yellow and green bars, plus a second pull-up station */
    const gy = 36.5, gx = 64.5;
    for (const px of [gx - 2.2, gx + 2.2]) {
      for (const pz of [gy - 1.5, gy + 1.5]) pushBox(M.gymGreen, 0.16, 2.7, 0.16, px, 1.35, pz);
      pushBox(M.busYellow, 0.14, 0.14, 3.3, px, 2.66, gy);
      pushBox(M.busYellow, 0.12, 0.12, 3.0, px, 2.0, gy);
      pushBox(M.gymGreen, 0.12, 0.12, 2.4, px, 1.7, gy);
      pushBox(M.busYellow, 0.12, 0.12, 3.0, px, 1.35, gy);
    }
    pushBox(M.busYellow, 4.6, 0.14, 0.14, gx, 2.66, gy - 1.5);
    pushBox(M.busYellow, 4.6, 0.14, 0.14, gx, 2.66, gy + 1.5);
    /* parallel bars station south of the main frame */
    const sx = 66.2, sz = 30.6;
    for (const pz of [sz - 1.3, sz + 1.3]) {
      pushBox(M.gymGreen, 0.16, 2.3, 0.16, sx - 1.1, 1.15, pz);
      pushBox(M.gymGreen, 0.16, 2.3, 0.16, sx + 1.1, 1.15, pz);
      pushBox(M.busYellow, 2.5, 0.13, 0.13, sx, 2.3, pz);
    }
    pushBox(M.busYellow, 0.14, 0.14, 2.7, sx - 1.1, 1.5, sz);
    pushBox(M.gymGreen, 0.14, 0.14, 2.7, sx + 1.1, 1.5, sz);
    /* floodlight poles */
    for (const f of [[38.6, 60.6, 0.8], [68.4, 25.4, -0.8]]) {
      pushBox(M.steel, 0.22, 10.4, 0.22, f[0], 5.2, f[1]);
      pushBox(M.steel, 3.2, 0.22, 0.22, f[0], 10.2, f[1], { ry: f[2] });
      for (let i = -1; i <= 1; i++) {
        pushBox(M.lamp, 0.7, 0.34, 0.8, f[0] + Math.cos(f[2]) * i * 1.1, 10.0, f[1] - Math.sin(f[2]) * i * 1.1);
      }
    }
  })();

  /* ---------- CENTRAL GARDENS: west ring garden + the big east lawn with its palm island ---------- */
  const flowerAnchors = [];
  (function buildGarden() {
    const benchAt = (x, z, ry) => {
      pushBox(M.wood, 1.7, 0.14, 0.62, x, 0.62, z, { ry: ry });
      pushBox(M.dark, 1.4, 0.44, 0.14, x, 0.32, z, { ry: ry });
    };
    const planterAt = (x, z, r, seed) => {
      pushGeo(M.cream, new THREE.CylinderGeometry(r, r + 0.07, 0.46, 16), x, 0.23, z);
      pushGeo(M.earth, new THREE.CylinderGeometry(r - 0.14, r - 0.14, 0.05, 14), x, 0.475, z, { cast: false });
      pushGeo(M.hedge, new THREE.SphereGeometry(r * 0.62, 8, 6), x, 0.46 + r * 0.42, z);
      let s = (seed || 17) * 7919;
      const next = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let k = 0; k < 5; k++) {
        const a = next() * Math.PI * 2, rad = next() * r * 0.62;
        flowerAnchors.push({ x: x + Math.cos(a) * rad, z: z + Math.sin(a) * rad, y: 0.46 + r * 0.42 + r * 0.5 });
      }
    };
    const paverPath = (x1, z1, x2, z2, wid, y) => {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
      pushGround(M.paver, len + wid * 0.5, wid, (x1 + x2) / 2, y, (z1 + z2) / 2, 1.6, 1.6, Math.atan2(-dz, dx));
    };
    const paverNode = (x, z, r, y) => pushGeo(M.paver, new THREE.CircleGeometry(r, 14).rotateX(-Math.PI / 2), x, y, z);

    /* west garden (between avenue and library path): circular paver ring round a raised palm island */
    {
      const cx = -19, cz = 38.6;
      pushGeo(M.paver, new THREE.RingGeometry(2.4, 4.3, 30).rotateX(-Math.PI / 2), cx, 0.05, cz);
      pushGeo(M.cream, new THREE.CylinderGeometry(2.3, 2.38, 0.38, 24), cx, 0.22, cz);
      pushGeo(M.earth, new THREE.CircleGeometry(2.12, 22).rotateX(-Math.PI / 2), cx, 0.412, cz, { cast: false });
      for (let k = 0; k < 5; k++) {
        const a = k * 1.257 + 0.4;
        pushGeo(M.hedge, new THREE.SphereGeometry(0.62, 7, 5), cx + Math.cos(a) * 1.5, 0.78, cz + Math.sin(a) * 1.5);
      }
      /* links to avenue footpath, library path and canteen branch */
      paverPath(-14.75, cz, -11.25, cz, 1.5, 0.047);
      paverPath(cx, 34.35, cx, 28.95, 1.5, 0.047);
      paverPath(cx, 42.75, cx, 43.75, 1.6, 0.047);
      /* benches facing the island */
      for (const a of [0.45, 2.35, 3.4, 4.15]) {
        benchAt(cx + Math.cos(a) * 4.95, cz + Math.sin(a) * 4.95, -(a + Math.PI / 2));
      }
      /* flanking planters between ring and library path */
      planterAt(-24.8, 32.9, 0.95, 31);
      planterAt(-21.5, 31.4, 0.9, 32);
      planterAt(-16.5, 31.4, 0.9, 33);
    }

    /* east central garden: the big lawn with circular ring path, palm island and meandering paths */
    {
      const cx = 23.5, cz = 36.3;
      pushGround(M.lawn, 22.4, 15.0, 22.65, 0.038, 36.7, 5, 5);
      pushGeo(M.paver, new THREE.RingGeometry(4.15, 4.95, 32).rotateX(-Math.PI / 2), cx, 0.056, cz);
      pushGeo(M.cream, new THREE.CylinderGeometry(3.56, 3.66, 0.4, 28), cx, 0.24, cz);
      pushGeo(M.earth, new THREE.CircleGeometry(3.4, 26).rotateX(-Math.PI / 2), cx, 0.447, cz, { cast: false });
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047 + 0.2;
        pushGeo(M.hedge, new THREE.SphereGeometry(0.78, 7, 5), cx + Math.cos(a) * 2.55, 0.92, cz + Math.sin(a) * 2.55);
      }
      pushGeo(M.hedge, new THREE.SphereGeometry(1.0, 8, 6), cx, 1.0, cz);
      /* meandering paver paths: west to the avenue, north-west to the auditorium path, south to the sports branch */
      paverPath(11.25, cz, 18.65, cz, 1.6, 0.05);
      paverPath(27.0, 33.05, 33.25, 31.3, 1.5, 0.05);
      paverPath(22.75, 31.9, 18.0, 29.55, 1.5, 0.05);
      paverPath(18.0, 29.55, 13.2, 29.55, 1.5, 0.05);
      paverPath(23.6, 40.95, 27.6, 42.2, 1.5, 0.05);
      paverPath(27.6, 42.2, 30.65, 43.95, 1.5, 0.05);
      paverNode(27.6, 42.2, 0.92, 0.0505);
      paverNode(18.0, 29.55, 0.92, 0.0505);
      /* benches round the ring */
      for (const a of [0.35, 1.9, 2.7, 3.5, 5.95]) {
        benchAt(cx + Math.cos(a) * 5.75, cz + Math.sin(a) * 5.75, -(a + Math.PI / 2));
      }
      /* round raised planters with clipped shrubs */
      let pi = 1;
      for (const p of [[14.2, 31.2, 0.92], [18.0, 42.6, 0.95], [26.4, 30.4, 0.9], [32.2, 35.0, 0.95], [15.6, 40.0, 0.92], [31.2, 40.0, 0.95], [15.2, 42.0, 0.85], [28.2, 30.0, 0.88], [12.8, 33.9, 0.85], [24.2, 30.1, 0.84]]) {
        planterAt(p[0], p[1], p[2], 50 + pi++);
      }
    }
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
    [-28, -7, 26, 55], [-28, -10, 52, 63],
    [-27, -18, 14, 30], [11.4, 34.2, 28.8, 44.5]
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
        treeSpots.push({ x: side * rr(20.8, 23.2), z: z + rr(-1.6, 1.6), h: rr(5.8, 7.8), r: rr(3.4, 4.6), tone: Math.floor(rnd() * 6) });
      }
      if (rnd() > 0.35) {
        const bx = side > 0 && z < 99 ? rr(27, 33) : rr(27, 33);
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
  for (const p of [[-17.5, 18, 6.8, 4.0], [17, 32, 6.4, 3.8], [32.4, 42.6, 6.2, 3.4], [-67, 8, 7.0, 4.2], [67, -2, 7.3, 4.4], [-68, -54, 6.2, 3.6], [68, -50, 6.4, 3.8], [-24, -52, 6.6, 3.8], [24, -44, 6.2, 3.6], [-17.0, 51.2, 7.0, 3.8], [17.3, 21.6, 7.0, 4.0]]) {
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
    /* baked ambient shading on the canopy: darker underside, sunlit crown (multiplies instance tint) */
    {
      const cp = canopyGeo.attributes.position;
      const shade = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) {
        const v = clamp(0.6 + (cp.getY(i) + 0.9) * 0.24 + (cp.getZ(i) + 1) * 0.035, 0.46, 1.0);
        shade[i * 3] = v; shade[i * 3 + 1] = v; shade[i * 3 + 2] = v;
      }
      canopyGeo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
    }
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
    [-17.2, -33.4], [-12.0, -32.6], [12.0, -32.6], [17.2, -33.4],
    [-61, 19], [-26.5, 11], [36.4, 29.2], [62.8, 29.2],
    [-52, -27], [-45.5, -16.5], [-62.5, -55.6], [-39.5, -55.6],
    [41, -55.2], [61.8, -55.2], [-59.6, 43.6], [-24.4, 31.2],
    [-24.6, 35.6], [-24.8, 46.4], [40.2, 44.2], [-66.5, 26.5],
    [67.5, 30.5], [-68.5, 57.2], [8.5, 44.5]
  ]) {
    palmSpots.push({ x: p[0], z: p[1], h: rr(8.4, 10.6) });
  }
  /* garden-island palms: west ring garden and the east central garden */
  for (const p of [
    [-20.0, 38.9, 8.0], [-18.3, 37.7, 7.4], [-18.2, 39.9, 8.4],
    [22.2, 36.7, 7.2], [23.7, 34.9, 7.8], [25.0, 36.9, 7.0], [23.2, 37.8, 8.1], [23.6, 36.4, 6.6]
  ]) {
    palmSpots.push({ x: p[0], z: p[1], h: p[2] });
  }
  /* dense royal-palm grove behind the I ❤ ACE letters */
  for (const p of [
    [17.8, 47.2, 8.4], [20.3, 46.9, 9.3], [22.9, 47.3, 8.2], [25.5, 46.8, 9.5],
    [28.1, 47.2, 8.5], [30.7, 46.9, 9.1], [33.2, 47.3, 8.3]
  ]) {
    palmSpots.push({ x: p[0], z: p[1], h: p[2] });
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
    const add = (x, z, y) => spots.push({ x: x + rr(-0.5, 0.5), z: z + rr(-0.7, 0.7), y: y === undefined ? 0.42 : y, c: cols[Math.floor(rnd() * cols.length)], s: rr(0.75, 1.25) });
    const addRing = (cx, cz, count, r0, r1, y) => {
      for (let i = 0; i < count; i++) {
        const a = rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0);
        spots.push({ x: cx + Math.cos(a) * r + rr(-0.1, 0.1), z: cz + Math.sin(a) * r + rr(-0.1, 0.1), y: y, c: cols[Math.floor(rnd() * cols.length)], s: rr(0.5, 0.82) });
      }
    };
    for (let z = 58; z >= -30; z -= 2.2) { add(-7.3, z); add(7.3, z); }
    /* flower bands hugging the two circular garden paths */
    addRing(-19, 38.6, 48, 4.45, 5.35, 0.34);
    addRing(23.5, 36.3, 64, 5.12, 5.52, 0.34);
    /* flowers on the raised garden planters */
    for (const f of flowerAnchors) spots.push({ x: f.x, z: f.z, y: f.y, c: cols[Math.floor(rnd() * cols.length)], s: rr(0.42, 0.68) });
    for (let x = 14.5; x <= 35.5; x += 1.4) { add(x, 60.4); add(x, 48.2); }
    for (let i = 0; i < 22; i++) { add(rr(-30, 30), rr(-32, -28.6)); }
    for (let i = 0; i < 14; i++) { add(rr(-60, -28), rr(25.2, 26.2)); }
    for (let i = 0; i < 14; i++) { add(rr(34, 66), rr(24.6, 25.8)); }
    for (let i = 0; i < 14; i++) { add(rr(-24, -10), rr(62.4, 63.2)); }
    for (let i = 0; i < 14; i++) { add(rr(10, 24), rr(62.4, 63.2)); }
    const geo = new THREE.OctahedronGeometry(0.38, 0);
    geo.scale(1, 0.85, 1);
    const t = spots.map(s => ({ x: s.x, y: s.y, z: s.z, sx: s.s, sy: s.s, sz: s.s, ry: rnd() * 6.28 }));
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
      const labelText = s.name.replace(' · Mallikarjuna', '').replace(' · Sathyam Block', '').replace(' · Labs & MIC', ' · Labs');
      el.textContent = labelText;
      labelsLayer.appendChild(el);
      labelEls.push({ el, x: s.label[0], y: s.label[1], z: s.label[2], w: Math.max(88, Math.round(labelText.length * 6.4)) });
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
      M.glassTeal.emissiveIntensity = 0.85;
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
      M.glassTeal.emissiveIntensity = 0.25;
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
    /* keep the drifting clouds out of the high overview shots so they never blot out the campus */
    const showClouds = camera.position.y < 72;
    if (clouds.length && clouds[0].visible !== showClouds) for (const c of clouds) c.visible = showClouds;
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
