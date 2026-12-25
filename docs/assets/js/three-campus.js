/* RustRush 2.0 — ACE Engineering College, Ghatkesar · Stylized 3D Campus + Student Complete Guide
   ----------------------------------------------------------------------------------------------
   Scene features taken from the official campus tour (OakXwCxhMkQ), public walk videos
   (see the Student Complete Guide sources panel) and OpenStreetMap data
   (© OpenStreetMap contributors, ODbL) via the generated ./campus-plan.js module.
   This is a STYLIZED illustration, not an official campus map or surveyed scale model.

   OSM-grounded structure (scene frame: gate at 0,64, campus toward −z, scale 0.5):
   - Footprints, gate/boundary, roads/paths and sports facilities come from
     scripts/campus_plan/build_campus_plan.py -> docs/assets/js/campus-plan.js.
   - Academic Block 2 is extruded from its real 12-point OSM polygon as two notched
     classroom wings joined by front/rear bars around an open courtyard lawn, not a
     solid box; other blocks are positioned/rotated in their OSM frames.
   - Formal central garden traced from the tour's aerial frames and fitted inside the surveyed
     OSM garden polygon: salmon meander walk, 13 round planter discs, white-flowered circular
     bed ringed by fan palms, pink-paver ring garden with white petal swirls, brick plazas with
     white edging, a compressed arch-shaped loop, a lower-right brick plaza + spur and a
     perimeter tree belt. Roads are continuous mitered ribbons from OSM ways with raised kerbs,
     junction/dead-end pads and solid edge lines + dashed centre paint (track ways dropped).
   - Parking yard rebuilt with a light stone surface, white kerbs/bay lines, three planted
     centre islands (hedge + small tree) and refined cars.

   In the scene:
   - Main gate as filmed: terracotta left wall with Telugu lettering + window, warm peach
     right wall with ACE crest and "ACE Engineering College / UGC AUTONOMOUS", flat white
     slab canopy, brick pillars, white slatted gates, TEDx ACE hoarding
   - Tree-lined palm avenue with dashed centre line, white kerbs, lamps and a white
     two-panel campus directory board
   - "I ❤ ACE" bright white-letter lawn with red heart on a dark rail, dense royal-palm grove
   - Sports zone: blue basketball court behind a green chain-link fence; red-earth cricket
     strip with a grey matting pitch and practice nets near the gate; sand volleyball, green
     badminton, long-jump pit, green cricket and football fields west of the wall;
     green/yellow open-gym bars
   - Canteen & Food Court terrace in Sathyam Block's open notch: blue awnings, counter,
     kiosks and shaded outdoor seating
   - Academic Block 1 "Mallikarjuna": white 4-storey block, red-brick piers and spandrels,
     peach parapet/stair tower with MALLIKARJUNA over glass, portico "ACADEMIC BLOCK"
   - Sathyam Block (Central Library): white facade with terracotta/red-brick piers and
     panels lettered CENTRAL LIBRARY, INCUBATION CENTRE and EXAMINATION CELL, central
     SATHYAM tower, open courtyard, exterior steps, rooftop AC and solar array
   - Academic Block 2 (OSM footprint wings, maroon pilasters, white balconies, courtyard)
   - Academic Block 3 Labs + Microsoft Innovation Center (MIC) plaque
   - Ramaiah Auditorium (cream/mustard facade, white fins, sweeping white curved roof)
   - Subhash Boys Hostel + Mess (4 storeys), Subham Girls Hostel (5 storeys) and cream
     residential block: plain cream walls, paired windows under floor slab bands, mustard
     full-height entrance portals with dark glazing strips, white roof tanks + stair-head,
     plain white mess hall with steel dining tables
   - Bus bay with bright-yellow college buses + white service van
   - Cream perimeter wall with white coping/pillars and continuous inside hedge; twin
     swan-neck white street lamps; 153 instanced trees (two organic canopy variants built
     from seven displaced lobes, dapple foliage map, vertex shading + natural green palette),
     45 palms (royal + fan-palm ring), flowers, clouds, stars and outer semi-rural fields

   Shaders / motion / libraries
   - Clean daylight palette: blue sky dome (0x2b73c9 -> 0x8fc4ee -> 0xdce9f3 horizon),
     pale horizon fog (185-480), neutral sun/fill/hemisphere lights, desaturated brick/
     terracotta/peach/cream/maroon materials and fresher emerald grass/lawn/field textures.
   - Procedural GLSL sky dome (day/night gradients, drifting fbm wisps, sun halo, stars,
     moon glow) and a fresnel reflective glass ShaderMaterial (mullion grid + warm night
     cells) sharing uTime/uNight/uSunDir uniforms; GLASS_MATS keeps glass fogColor/fogNear/
     fogFar/uSky in sync with scene.fog in applyTheme(). Night grade is a readable blue-hour.
   - Lenis (see docs/assets/js/vendor/lenis.min.js) provides optional page smooth scroll
     and GSAP (vendored) runs small guide-card/detail transitions; both are skipped under
     prefers-reduced-motion. The WebGL loop stays independent and rAF-gated.

   Camera & guide
   - Enter campus glide, Complete overview + slow orbit, 12 landmark viewpoints
   - Student Complete Guide with clickable cards, detail panel, prev/next guided tour
   - Projected HTML labels with nearest-first overlap culling and vertical nudging on tight
     mobile stages (responsive CSS-hidden labels excluded), day/night themes, reduced-motion
     static frames, WebGL fallback (guide keeps working without 3D)

   Efficiency
   - Lazy: waits for the Home view + IntersectionObserver hit near the stage before importing
     Three.js/OrbitControls/addons; the guide UI works even when WebGL is unavailable.
   - Static geometry merged per material (58 batches, with a shadow-flag policy that folds
     lamps/lights, trim and ground beds into single buckets); trees/palms/flowers instanced,
     lamps share instanced globes; all signage on one canvas atlas (1 batch); facade/ground
     detail baked into tiling canvas textures; 69 draw calls at boot / ~71 draw calls and
     ~111k triangles in the complete overview at desktop (inside the 75-call / 130k-triangle
     budget).
   - Shared manual fog in the glass shader; ACES filmic tone mapping + EffectComposer grade
     pass with a custom MSAA HalfFloat render target.
   - rAF runs only while a tween, orbit, cloud drift or drag inertia is active; shadow map
     is rendered once per theme; DPR is capped and steps down if frames run slow.
*/
import { CAMPUS_PLAN } from './campus-plan.js';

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
      tip: 'Keep your ID card handy and note the gate timings. Inside, the I ❤ ACE lawn is on the left and the bus bay is on the right.',
      nearby: ['iloveace', 'busbay', 'canteen'],
      pos: [-10, 9.5, 102], tgt: [2, 6.4, 64], fov: 50, label: [0, 12.6, 64]
    },
    {
      id: 'iloveace', name: 'I ❤ ACE Lawn', short: 'Photo lawn · white letters & palms',
      what: 'Just inside the gate on the left, a lawn with bright white “I ❤ ACE” letters and a red heart on a low dark rail, a dense royal-palm grove behind and white kerbs along the entry road.',
      students: 'The favourite first-day, farewell and convocation photo spot — and an easy landmark to orient yourself when you walk in.',
      tip: 'The letters photograph best from the entry-road side in the evening light.',
      nearby: ['gate', 'sports', 'canteen'],
      pos: [8.2, 5.6, 56.4], tgt: [-1.44, 2.6, 48.8], fov: 46, label: [-1.44, 7.6, 48.8]
    },
    {
      id: 'sports', name: 'Sports & Games Zone', short: 'Basketball · volleyball · badminton · cricket · gym',
      what: 'The sports zone from the tour, spread along the west side: a blue basketball court with coral-red keys, a yellow centre circle and yellow-black hoop pads behind a green chain-link fence just inside the wall, a red-earth cricket strip with a grey matting pitch near the gate, and outside the west wall a sand volleyball court with white net poles, a green badminton court with a white net, sand and long-jump pits, a red-earth cricket field and a football field, plus green-and-yellow open-gym bars.',
      students: 'Evening practice, inter-branch matches and informal games between periods — the tour shows students playing basketball, volleyball and cricket here.',
      tip: 'Courts are busiest after the last period; carry your own gear and a water bottle.',
      nearby: ['iloveace', 'auditorium', 'busbay'],
      pos: [-60, 29, 42], tgt: [-48, 2, -14], fov: 56, label: [-43, 15, -16]
    },
    {
      id: 'canteen', name: 'Canteen & Food Court', short: 'Snack counter · juice stalls · seating',
      what: 'The canteen sits in the open east notch of Sathyam Block as a terrace food court: a wooden serving counter, blue awnings, snack and juice kiosks and shaded outdoor tables and umbrellas. The campus directory lists “Cafeteria / Canteen” under Sathyam Block.',
      students: 'Lunch break, chai and quick snacks between classes or labs.',
      tip: 'The rush peaks right after bells; carry a water bottle and keep small change handy.',
      nearby: ['gate', 'library', 'block2'],
      pos: [21.0, 9.0, -17.45], tgt: [15.0, 4.8, -23.0], fov: 62, label: [16.0, 10.4, -22.0]
    },
    {
      id: 'library', name: 'Central Library · Sathyam Block', short: 'Library · Incubation · Exam Cell',
      what: 'The Sathyam Block on the north side of the central garden: the Central Library on its first floor, white walls with red-brick/terracotta piers and two terracotta panels lettered “CENTRAL LIBRARY”, “INCUBATION CENTRE” and “EXAMINATION CELL”, a tall central “SATHYAM” tower with a reflective glass stair bay, an open internal courtyard, exterior steps, rooftop AC units and a solar array. The campus directory also places the Principal Office, Exam Branch, Administrative Cell, Training & Placement Cell and Cafeteria here.',
      students: 'Textbooks, reference reading and quiet study on the first floor, plus incubation and startup activity, placement and exam-cell paperwork.',
      tip: 'Carry your ID; check current opening hours and borrowing rules on the notice board. Exam and placement notices are posted in Sathyam Block.',
      nearby: ['block2', 'canteen', 'block1'],
      pos: [-7, 14.5, 4.5], tgt: [-1, 9.5, -23], fov: 46, label: [-0.5, 23.5, -23.5]
    },
    {
      id: 'block1', name: 'Academic Block 1 · Mallikarjuna', short: 'Academic block · MALLIKARJUNA',
      what: 'The Mallikarjuna academic block from the tour: a four-storey white block with red-brick piers and spandrels, a warm peach parapet and central stair tower carrying “MALLIKARJUNA” over a tall glass bay, glass strips between the brick bays, an entrance portico signed “ACADEMIC BLOCK”, an external staircase and rooftop AC units. It stands west of the big central garden, with its portico facing the garden and loop road.',
      students: 'Core theory classes, tutorials and department offices — most morning sessions start here.',
      tip: 'Classroom and department notices are posted at the portico; the external stairs are the quickest way up at change of period.',
      nearby: ['library', 'block2', 'block3'],
      pos: [2, 16, 21], tgt: [-24, 9.5, -2.5], fov: 50, label: [-24, 23.5, -4]
    },
    {
      id: 'block2', name: 'Academic Block 2', short: 'Courtyard classrooms',
      what: 'A classroom wing east of the central garden built from its real OSM footprint: two notched white wings with red-brick panels, maroon pilasters, open balconies with white railings and a lawn courtyard with palms and benches. The tour’s directory names the Sathyam and Mallikarjuna blocks, so treat “Block 2” as the model’s label for this courtyard wing — confirm room allocation on the notice board.',
      students: 'Classrooms and faculty rooms arranged around the courtyard across the wings.',
      tip: 'The courtyard is a shaded shortcut between the east and west wings.',
      nearby: ['library', 'block1', 'canteen'],
      pos: [7.8, 14, 24.9], tgt: [27.9, 9, 3.2], fov: 46, label: [35, 19, -4.5]
    },
    {
      id: 'block3', name: 'Academic Block 3 · Labs & MIC', short: 'Labs · workshops · Microsoft Innovation Center',
      what: 'The north-east labs cluster beyond the parking yard: Block 3 with the Microsoft Innovation Center (MIC) plaque and MIC Skill Center, joined by the mechanical lab, workshop and chemistry lab. The tour also shows computer labs with rows of desktops, electronics and machine-shop equipment, fluid-machinery rigs, welding and carpentry benches, and a large bright examination hall.',
      students: 'Computer and programming labs, workshop practice, specialised engineering laboratories and exam sessions.',
      tip: 'Lab and workshop sessions usually need closed shoes and a lab coat; check the lab notice board for batch lists and timings.',
      nearby: ['block1', 'block2', 'auditorium'],
      pos: [29, 25, -62], tgt: [44.5, 11.2, -81.2], fov: 50, label: [46, 18, -80]
    },
    {
      id: 'auditorium', name: 'Ramaiah Auditorium', short: 'Events · lectures · fests',
      what: 'Ramaiah Auditorium, named on the campus directory board, stands on the east side of the central garden: a broad hall with a sweeping white curved roof, cream and mustard facade with slim white fins, wooden doors, wide white-and-black steps and circular ACE crest medallions. It faces the garden with its circular palm-island, ring path and round planters. The tour also shows its interior: blue seats, golden ceiling slats, white wall fins, round ACE emblems and a stage screen.',
      students: 'Guest lectures, inductions, cultural nights and college fests.',
      tip: 'Big events fill up early; the wide steps are a handy place to meet before the doors open. Confirm event timings with the college.',
      nearby: ['block3', 'girlshostel', 'sports'],
      pos: [-1.8, 10, 17.2], tgt: [14.4, 7, 32], fov: 48, label: [17.4, 15.5, 34.7]
    },
    {
      id: 'boyshostel', name: 'Subhash Boys Hostel & Mess', short: 'Residence · Subhash Boys Hostel + Mess',
      what: 'Subhash Boys Hostel sits just inside the gate on the right, beside the bus bay and the auditorium: a four-storey cream-white residence with paired windows under each floor slab, a mustard full-height entrance portal with three dark glazing strips, white roof water tanks and a stair-head, and an attached plain white mess hall with steel dining tables.',
      students: 'Hostel residents live here; the mess hall serves shared meals for boarders.',
      tip: 'Visitor rules, entry timings and mess timings change — confirm current details at the warden’s office.',
      nearby: ['block2', 'block3', 'library'],
      pos: [-2, 17, 66], tgt: [10.5, 8.6, 42.3], fov: 50, label: [10.3, 17.2, 42.3]
    },
    {
      id: 'girlshostel', name: 'Subham Girls Hostel', short: 'Residence · Subham Girls Hostel',
      what: 'Subham Girls Hostel — a five-storey cream-white residence east of the central garden near the auditorium, with paired windows under each floor slab, a mustard full-height entrance portal with dark glazing strips, white roof water tanks and a stair-head.',
      students: 'Hostel residents and their registered visitors.',
      tip: 'Entry timings and visitor rules are strict — always check with the warden in advance.',
      nearby: ['auditorium', 'block3', 'boyshostel'],
      pos: [0.5, 15.8, 13.4], tgt: [24.9, 10.8, 26.2], fov: 48, label: [24.9, 20.4, 26.2]
    },
    {
      id: 'busbay', name: 'Bus Bay & Transport', short: 'Yellow college buses · parking yard',
      what: 'A bus bay just inside the gate on the right with bright-yellow college buses — white roofs, black window frames and ACE lettering — plus a white service van. The tour also shows more buses parked beyond the volleyball ground, and a separate parking yard by the north-east labs.',
      students: 'Day scholars board route buses here in the morning and evening.',
      tip: 'Note your route number and be at the bay on time; departure timings often shift on exam days.',
      nearby: ['gate', 'canteen', 'sports'],
      pos: [10.5, 7.5, 53.5], tgt: [18.2, 3.2, 61], fov: 58, label: [18.2, 8.0, 61]
    }
  ];
  const STOP_BY_ID = {};
  STOPS.forEach((s, i) => { s.index = i; STOP_BY_ID[s.id] = s; });

  /* ---------- guide state + UI (built before any 3D/network work) ---------- */
  let guideSelected = null;
  let tourOn = false;
  const chipEls = new Map();
  const cardEls = new Map();
  let lastDetailKey = null;

  /* GSAP helper (vendored assets/js/vendor/gsap.min.js): tiny guide transitions only.
     Skipped entirely under reduced motion, and clearProps removes inline styles. */
  function gsapFromTo(targets, fromVars, toVars) {
    if (reduced || !targets) return;
    const g = window.gsap;
    if (!g || typeof g.fromTo !== 'function') return;
    try {
      g.fromTo(targets, fromVars, Object.assign({ overwrite: 'auto', clearProps: 'all' }, toVars));
    } catch (_) {}
  }
  function guideIntro() {
    if (reduced || !guideListEl) return;
    const cards = Array.from(cardEls.values());
    if (!cards.length) return;
    let done = false;
    const play = () => {
      if (done || reduced) return;
      done = true;
      gsapFromTo(cards, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out', stagger: 0.028 });
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        if (entries[0] && entries[0].isIntersecting) { io.disconnect(); play(); }
      }, { threshold: 0.05, rootMargin: '0px 0px -30px 0px' });
      io.observe(guideListEl);
    } else play();
  }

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
      const key = s ? s.id : '__overview';
      const detailChanged = key !== lastDetailKey;
      lastDetailKey = key;
      if (s) {
        guideDetailEl.innerHTML = detailHTML(s);
      } else {
        guideDetailEl.innerHTML = '<div class="campusDetailTag">Campus overview</div>' +
          '<h4>Start at the gate, finish at the bus bay.</h4>' +
          '<p class="campusDetailTagline">The guided tour walks all 12 stops in a sensible order: gate → I ❤ ACE lawn → sports → canteen → Central Library (Sathyam Block) → Academic Block 1 (Mallikarjuna) → Block 2 → Block 3 Labs & MIC → Ramaiah Auditorium → Subhash Boys Hostel → Subham Girls Hostel → bus bay.</p>' +
          '<p class="campusDetailEmpty">Pick any card to read <b>what it is</b>, <b>what it is used for</b> and a <b>good-to-know</b> tip, then press <b>Show in 3D</b> (or just tap the card) to fly the camera there. The guide keeps working even if 3D is unavailable on your device.</p>';
      }
      if (detailChanged && booted) {
        gsapFromTo(guideDetailEl, { opacity: 0, y: 9 }, { opacity: 1, y: 0, duration: 0.32, ease: 'power2.out' });
      }
    }
  }

  /* When a guide card / Show in 3D / tour control is used while the stage is
     scrolled out of view, bring the stage back first so the (viewport-gated)
     camera tween is actually visible when it runs. */
  function bringStageIntoView() {
    if (!stage) return;
    const r = stage.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (r.bottom > 48 && r.top < vh - 48) return;
    const lenis = window.RustLenis;
    if (reduced || !lenis || typeof lenis.scrollTo !== 'function') {
      stage.scrollIntoView({ behavior: 'auto', block: 'center' });
    } else {
      lenis.scrollTo(stage, { duration: 0.7, offset: -10 });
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
      bringStageIntoView();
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
  guideIntro();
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
    setStatus('3D unavailable · WebGL could not start, but the Student Complete Guide still works below');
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
  /* Preflight WebGL2 on the stage canvas before handing it to Three.js: if the
     browser/device cannot create a context, show the fallback quietly (Three's
     constructor logs console errors on failure, which we want to avoid). */
  let glContext = null;
  try {
    glContext = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance'
    });
  } catch (err) { glContext = null; }
  if (!glContext) {
    fail('WebGL2 is unavailable');
    return;
  }
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context: glContext,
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
    g.fillStyle = '#5d8b49'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#6b9b54', '#517f3f', '#76a65d', '#4a7839', '#6d9757'], 30, 28, 105, 0.55, 77);
    speckle(g, w, h, ['#528140', '#72a35a', '#48753b', '#82b068', '#426e36'], 2400, 1, 3.2, 0.42);
    speckle(g, w, h, ['#99a06c', '#aaa876'], 80, 1, 2.2, 0.26);
    grain(g, w, h, 0.36);
  });
  const texLawn = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#69a050'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = (x / 32) % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.04)';
      g.fillRect(x, 0, 32, h);
    }
    softBlotches(g, w, h, ['#77ae5c', '#5c9246', '#83b969'], 10, 18, 55, 0.4, 311);
    speckle(g, w, h, ['#77ad5c', '#609549', '#7fb466', '#568b40'], 780, 1, 2.4, 0.34);
    grain(g, w, h, 0.26);
  });
  /* neutral, high-contrast foliage dapple map: multiplied by vertex + instance greens */
  const texFoliage = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#cfd3c6'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#e9ebe0', '#aeb5a2', '#909b85', '#f4f5ec', '#7f8b74', '#bcc4b0'], 46, 14, 56, 0.62, 921);
    speckle(g, w, h, ['#6f7c64', '#f6f6ee', '#9aa68d', '#dfe4d4', '#5f6c55', '#c4cdb8'], 1700, 1.2, 4.0, 0.55);
    speckle(g, w, h, ['#4f5c46', '#eef0e4'], 320, 1.5, 3.2, 0.4);
    grain(g, w, h, 0.34);
  });
  const texEarth = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9c6c55'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#aa7a61', '#8c5c46', '#b5876d', '#82533f', '#bd947c'], 34, 22, 90, 0.46, 515);
    speckle(g, w, h, ['#91614b', '#ab7b62', '#b68a70', '#865843', '#c29a82', '#754b38'], 2100, 1, 4.2, 0.34);
    speckle(g, w, h, ['#6c7378', '#969a98', '#bdb7ac'], 100, 1, 2.6, 0.34);
    grain(g, w, h, 0.36);
  });
  const texRoad = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#62666a'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#6e7276', '#575b5f', '#696d71', '#75797c'], 26, 30, 100, 0.36, 808);
    speckle(g, w, h, ['#6a6e72', '#565a5e', '#74787c', '#7f8386', '#4f5357'], 3400, 1, 2.1, 0.28);
    /* faint aggregate glints + hairline tar seams + worn wheel bands */
    speckle(g, w, h, ['#a9acaf', '#cfd1d2'], 300, 0.6, 1.3, 0.32);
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
    blockField(g, w, h, 64, 32, ['#a96c5c', '#b27665', '#9f6354', '#b77e6c', '#a5695a', '#bc8472'], '#815244', 3, 123);
    speckle(g, w, h, ['#b97f6e', '#975e4f', '#c18a77', '#cfa28e'], 520, 0.8, 3, 0.22);
    grain(g, w, h, 0.32);
  });
  const texPaver = canvasTex(512, 512, (g, w, h) => {
    blockField(g, w, h, 128, 64, ['#d8cec0', '#d0c5b6', '#dfd5c7', '#c9beae', '#d4c9ba', '#dbd1c3'], '#a89e8f', 4, 456);
    speckle(g, w, h, ['#e3dacc', '#c2b7a7', '#cec3b4'], 460, 0.8, 3, 0.22);
    grain(g, w, h, 0.32);
  });
  /* salmon / warm terracotta garden walkways + brick plazas (aerial reference) */
  const texGardenPath = canvasTex(512, 512, (g, w, h) => {
    blockField(g, w, h, 128, 64, ['#dca58c', '#d49a80', '#e3b098', '#ce9077', '#d8a087', '#e0aa92'], '#ad7763', 4, 611);
    softBlotches(g, w, h, ['#e5b39c', '#cf947c', '#daa188'], 12, 30, 80, 0.2, 623);
    speckle(g, w, h, ['#e6b7a0', '#c5856d', '#d59a82'], 520, 0.8, 3, 0.2);
    grain(g, w, h, 0.28);
  });
  const texGardenBrick = canvasTex(512, 512, (g, w, h) => {
    blockField(g, w, h, 64, 32, ['#b47764', '#bd806c', '#aa6e5c', '#c48974', '#b07462', '#c08570'], '#8b5a4b', 3, 737);
    softBlotches(g, w, h, ['#c68a76', '#a56c5a', '#b97d69'], 12, 26, 76, 0.2, 741);
    speckle(g, w, h, ['#ca917d', '#9f6655', '#bd816d'], 520, 0.8, 3, 0.22);
    grain(g, w, h, 0.3);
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
    g.fillStyle = '#7f9a5c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      g.fillStyle = (y / 16) % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(30,48,20,0.065)';
      g.fillRect(0, y, w, 16);
    }
    softBlotches(g, w, h, ['#8da668', '#6e884e', '#989b6a', '#769158'], 12, 22, 70, 0.38, 606);
    speckle(g, w, h, ['#97b072', '#6d8a4c', '#a7a274', '#5f7b42'], 900, 1, 3, 0.28);
    grain(g, w, h, 0.3);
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
    g.fillStyle = '#f8f6f1'; g.fillRect(0, 0, w, h);
    softBlotches(g, w, h, ['#fcfbf8', '#efebe4', '#f4f1ea', '#ebe6dd'], 12, 20, 60, 0.28, 121);
    speckle(g, w, h, ['#efebe4', '#fcfbf8', '#eae5dc'], 320, 1, 4, 0.18);
    stains(g, w, h, 0, w, 0, 10, 8, '120,110,96', 0.03, 70);
    g.strokeStyle = 'rgba(120,110,96,0.03)'; g.lineWidth = 3;
    for (let y = 8; y < h; y += 22) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 3); g.stroke(); }
    grain(g, w, h, 0.16);
  });
  /* white + grey stone + teal glass bays of Academic Block 1 "Mallikarjuna" */
  function drawBrickGlass(g, w, h) {
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#faf8f3', '#eae6dd'], 130, 2, 6, 0.2);
    /* terracotta red-brick pier on the left of the bay (white + brick tour facade) */
    g.fillStyle = '#9c5a4b'; g.fillRect(0, 0, 40, h);
    g.fillStyle = 'rgba(255,220,200,0.09)'; g.fillRect(0, 0, 40, h);
    speckle(g, w, h, ['#a96858', '#8a4d41', '#b47463', '#7f453a'], 90, 2, 5, 0.26);
    g.strokeStyle = 'rgba(62,32,26,0.26)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(40, y); g.stroke(); }
    for (let y = 0, r = 0; y < h; y += 16, r++) {
      for (let x = (r % 2) * 10; x < 40; x += 20) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 16); g.stroke(); }
    }
    g.fillStyle = '#f7f4ee'; g.fillRect(38, 0, 5, h);
    /* brick spandrel band beneath the window */
    g.fillStyle = '#9c5a4b'; g.fillRect(40, h - 38, w - 40, 38);
    g.strokeStyle = 'rgba(62,32,26,0.22)'; g.lineWidth = 2;
    for (let x = 40; x <= w; x += 22) { g.beginPath(); g.moveTo(x, h - 38); g.lineTo(x, h); g.stroke(); }
    for (const yy of [h - 25, h - 13]) { g.beginPath(); g.moveTo(40, yy); g.lineTo(w, yy); g.stroke(); }
    /* soft peach parapet band at the top of the floor */
    g.fillStyle = '#dcb69e'; g.fillRect(0, 0, w, 20);
    g.fillStyle = '#f7f4ee'; g.fillRect(0, 20, w, 5);
    g.fillStyle = 'rgba(0,0,0,0.09)'; g.fillRect(0, 25, w, 4);
    /* window: white surround + two-pane blue-teal glass */
    const gx = 62, gy = 54, gw = 164, gh = 140;
    g.fillStyle = '#dcd8cf'; g.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#9bc3d2'); grd.addColorStop(0.45, '#578ba0'); grd.addColorStop(1, '#316478');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#edebe4'; g.lineWidth = 6; g.strokeRect(gx, gy, gw, gh);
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
    g.fillStyle = '#f1ece2'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f9f6ef', '#e7e0d3'], 150, 2, 6, 0.2);
    g.fillStyle = '#754b44'; g.fillRect(0, 0, 32, h);
    g.fillStyle = 'rgba(255,255,255,0.24)'; g.fillRect(28, 0, 4, h);
    g.fillStyle = '#e0c4ad'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#f8f5ee'; g.fillRect(0, 16, w, 4);
    /* window */
    const gx = 62, gy = 38, gw = w - 106, gh = 78;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#7d9cb2'); grd.addColorStop(1, '#3d5c72');
    g.fillStyle = '#ded9cd'; g.fillRect(gx - 5, gy - 5, gw + 10, gh + 10);
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f4efe2'; g.lineWidth = 4; g.strokeRect(gx, gy, gw, gh);
    g.lineWidth = 3; g.beginPath(); g.moveTo(gx + gw / 2, gy); g.lineTo(gx + gw / 2, gy + gh); g.stroke();
    g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(gx - 6, gy + gh + 5, gw + 12, 5);
    /* open corridor recess with door + white railing */
    g.fillStyle = '#b9ada0'; g.fillRect(24, 132, w - 34, h - 150);
    g.fillStyle = '#6f5444'; g.fillRect(88, 138, 54, h - 160);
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
    g.fillStyle = '#f2ede3'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f9f6ef', '#e5ded0'], 140, 2, 6, 0.2);
    g.fillStyle = '#3f7d8a'; g.fillRect(0, 0, w, 16);
    g.fillStyle = '#e2dace'; g.fillRect(0, h - 26, w, 26);
    const gy = 52, gh = h - 106;
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#76aac7'); grd.addColorStop(0.5, '#4a83a3'); grd.addColorStop(1, '#2d5c78');
    g.fillStyle = '#ded8cc'; g.fillRect(14, gy - 6, w - 28, gh + 12);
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
    g.fillStyle = '#f4f2eb'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#faf8f3', '#eae5dc'], 130, 2, 6, 0.2);
    g.fillStyle = '#dedad0'; g.fillRect(0, 0, w, 12);
    /* terracotta red-brick cladding strips framing the window (left and right) */
    for (const sx of [0, 210]) {
      g.fillStyle = '#9c5a4b'; g.fillRect(sx, 12, 46, h - 12);
      g.fillStyle = 'rgba(255,220,200,0.09)'; g.fillRect(sx, 12, 46, h - 12);
      g.strokeStyle = 'rgba(62,32,26,0.24)'; g.lineWidth = 2;
      for (let y = 12, r = 0; y <= h; y += 16, r++) {
        g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 46, y); g.stroke();
        for (let x = sx + (r % 2) * 11; x < sx + 46; x += 22) {
          if (x > sx) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(h, y + 16)); g.stroke(); }
        }
      }
    }
    speckle(g, w, h, ['#a96858', '#8a4d41', '#b47463'], 70, 2, 5, 0.22);
    /* 3-pane teal glass window */
    const gx = 68, gy = 44, gw = 132, gh = 154;
    g.fillStyle = '#d3cec4'; g.fillRect(gx - 6, gy - 6, gw + 12, gh + 12);
    const grd = g.createLinearGradient(0, gy, 0, gy + gh);
    grd.addColorStop(0, '#a9cfdb'); grd.addColorStop(0.4, '#5a97ad'); grd.addColorStop(0.75, '#3a7a92'); grd.addColorStop(1, '#2b6178');
    g.fillStyle = grd; g.fillRect(gx, gy, gw, gh);
    g.strokeStyle = '#f1eee6'; g.lineWidth = 5; g.strokeRect(gx, gy, gw, gh);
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
    /* brick coursing on the cladding piers at full resolution */
    g.strokeStyle = 'rgba(62,32,26,0.18)'; g.lineWidth = 2;
    for (const sx of [0, 420]) {
      for (let y = 24, r = 0; y <= h; y += 32, r++) {
        g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 92, y); g.stroke();
        for (let x = sx + (r % 2) * 22; x < sx + 92; x += 44) {
          if (x > sx) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(h, y + 32)); g.stroke(); }
        }
      }
    }
    grain(g, w, h, 0.24);
  });
  /* Ramaiah Auditorium: cream-yellow panels, white ribs, dark slit glazing */
  function drawAuditorium(g, w, h) {
    g.fillStyle = '#e4d2a9'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#edddb9', '#d6c391', '#e8d7b0'], 240, 2, 8, 0.22);
    g.strokeStyle = 'rgba(100,82,48,0.14)'; g.lineWidth = 2;
    for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let y = 0; y < h; y += 64) {
      for (let x = ((y / 32) % 2) * 32; x <= w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
    g.fillStyle = '#f6f3e9'; g.fillRect(0, 0, 22, h); g.fillRect(w - 22, 0, 22, h);
    g.fillStyle = '#f6f3e9'; g.fillRect(104, 24, 48, h - 44);
    g.fillStyle = '#294552'; g.fillRect(113, 34, 30, h - 62);
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(119, 36, 7, h - 66);
    g.fillStyle = '#d2c7b0'; g.fillRect(0, h - 18, w, 18);
  }
  const texAuditorium = canvasTex(512, 512, (g, w, h) => {
    g.save(); g.scale(2, 2); drawAuditorium(g, 256, 256); g.restore();
    let sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,250,230,0.12)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(70,55,30,0.12)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    stains(g, w, h, 0, w, 70, 360, 14, '96,78,44', 0.07, 170);
    grain(g, w, h, 0.26);
  });
  /* hostels: plain cream walls with paired windows under each floor slab band + AC ledge */
  function drawHostel(g, w, h) {
    g.fillStyle = '#f3eee4'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#faf8f2', '#e8e1d4', '#efe9dd'], 180, 2, 7, 0.2);
    /* slab / floor band with a soft shadow line at the top of each storey */
    g.fillStyle = '#fbf9f4'; g.fillRect(0, 0, w, 15);
    g.fillStyle = '#e5dccb'; g.fillRect(0, 15, w, 5);
    g.fillStyle = 'rgba(92,78,58,0.16)'; g.fillRect(0, 20, w, 7);
    /* paired windows with white frames, central mullion and projecting sill */
    for (const wx of [26, 132]) {
      const ww = 98, wh = 96, wy = 46;
      g.fillStyle = '#dbd3c5'; g.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
      const grd = g.createLinearGradient(0, wy, 0, wy + wh);
      grd.addColorStop(0, '#7d9cb2'); grd.addColorStop(0.55, '#486479'); grd.addColorStop(1, '#334c60');
      g.fillStyle = grd; g.fillRect(wx, wy, ww, wh);
      g.strokeStyle = '#fbf9f3'; g.lineWidth = 5; g.strokeRect(wx + 2, wy + 2, ww - 5, wh - 5);
      g.beginPath(); g.moveTo(wx + ww / 2, wy + 3); g.lineTo(wx + ww / 2, wy + wh - 3); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(wx + 8, wy + 8, 22, wh - 20);
      g.fillStyle = '#f9f5ec'; g.fillRect(wx - 9, wy + wh + 5, ww + 18, 7);
      g.fillStyle = 'rgba(80,68,50,0.18)'; g.fillRect(wx - 9, wy + wh + 12, ww + 18, 4);
    }
    /* wall-mounted AC unit under the left window */
    g.fillStyle = '#e9e3d6'; g.fillRect(50, 168, 54, 32);
    g.fillStyle = '#c9c3b6'; g.fillRect(54, 172, 46, 24);
    g.fillStyle = 'rgba(60,55,48,0.35)';
    for (let k = 0; k < 4; k++) g.fillRect(58, 176 + k * 5, 38, 2);
    g.fillStyle = '#e0d6c3'; g.fillRect(0, h - 12, w, 12);
    g.fillStyle = 'rgba(84,72,54,0.16)'; g.fillRect(0, h - 15, w, 4);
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
    g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, ['#f7f1e2', '#e2d8c1'], 140, 2, 6, 0.2);
    g.fillStyle = '#3a6c9c'; g.fillRect(0, 58, w, 24);
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 82, w, 5);
    g.fillStyle = '#3c3028'; g.fillRect(28, 100, w - 56, h - 142);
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

  /* ---------- GLSL SKY + GLASS SHADERS (shared uniforms, updated per frame/theme) ---------- */
  const shaderTime = { value: 0 };
  const skyUniforms = {
    uTime: shaderTime,
    uNight: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.52, 0.47, 0.71).normalize() },
    uTopDay: { value: new THREE.Color(0x2b73c9) },
    uMidDay: { value: new THREE.Color(0x8fc4ee) },
    uHorizonDay: { value: new THREE.Color(0xdce9f3) },
    uTopNight: { value: new THREE.Color(0x030713) },
    uMidNight: { value: new THREE.Color(0x0b1b37) },
    uHorizonNight: { value: new THREE.Color(0x263f63) }
  };
  const skyShaderMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: [
      'varying vec3 vDir;',
      'void main() {',
      '  vDir = normalize(position);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying vec3 vDir;',
      'uniform float uTime;',
      'uniform float uNight;',
      'uniform vec3 uSunDir;',
      'uniform vec3 uTopDay;',
      'uniform vec3 uMidDay;',
      'uniform vec3 uHorizonDay;',
      'uniform vec3 uTopNight;',
      'uniform vec3 uMidNight;',
      'uniform vec3 uHorizonNight;',
      'float hash21(vec2 p) {',
      '  p = fract(p * vec2(123.34, 345.45));',
      '  p += dot(p, p + 34.345);',
      '  return fract(p.x * p.y);',
      '}',
      'float vnoise(vec2 p) {',
      '  vec2 i = floor(p); vec2 f = fract(p);',
      '  f = f * f * (3.0 - 2.0 * f);',
      '  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),',
      '             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);',
      '}',
      'float fbm(vec2 p) {',
      '  float a = 0.5; float s = 0.0;',
      '  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }',
      '  return s;',
      '}',
      'void main() {',
      '  vec3 d = normalize(vDir);',
      '  float h = d.y;',
      '  /* day sky: blue zenith fading to a clean pale horizon */',
      '  vec3 day = mix(uHorizonDay, uMidDay, smoothstep(-0.02, 0.24, h));',
      '  day = mix(day, uTopDay, smoothstep(0.16, 0.78, h));',
      '  /* high wispy cloud bands (procedural, slowly drifting with shaderTime) */',
      '  vec2 cuv = d.xz / (abs(d.y) + 0.22) * 0.5 + vec2(uTime * 0.004, 0.0);',
      '  float wisp = fbm(cuv * 1.5 + fbm(cuv * 0.6 + 3.1) * 1.6);',
      '  wisp = smoothstep(0.52, 0.86, wisp) * smoothstep(0.02, 0.22, h) * 0.5;',
      '  day = mix(day, vec3(1.0, 0.99, 0.975), wisp);',
      '  /* sun halo and hot core (+ horizon dust glow) */',
      '  vec3 sd = normalize(uSunDir);',
      '  float sun = max(dot(d, sd), 0.0);',
      '  day += vec3(1.0, 0.93, 0.8) * (pow(sun, 18.0) * 0.12 + pow(sun, 220.0) * 0.5);',
      '  day += vec3(0.05, 0.035, 0.02) * pow(1.0 - clamp(h * 3.6, 0.0, 1.0), 3.0);',
      '  /* night sky: navy zenith, indigo horizon, dusty stars + faint moon glow */',
      '  vec3 night = mix(uHorizonNight, uMidNight, smoothstep(-0.02, 0.28, h));',
      '  night = mix(night, uTopNight, smoothstep(0.2, 0.8, h));',
      '  vec2 suv = vec2(atan(d.z, d.x) * 58.0, asin(clamp(d.y, -1.0, 1.0)) * 46.0);',
      '  vec2 sid = floor(suv);',
      '  float sh = hash21(sid);',
      '  float star = step(0.988, sh) * smoothstep(0.04, 0.28, h);',
      '  float tw = 0.55 + 0.45 * sin(uTime * 1.6 + sh * 64.0);',
      '  night += vec3(0.82, 0.9, 1.0) * star * tw * 0.9;',
      '  float moon = max(dot(d, normalize(vec3(0.62, 0.52, -0.58))), 0.0);',
      '  night += vec3(0.55, 0.67, 0.9) * (pow(moon, 14.0) * 0.12 + pow(moon, 160.0) * 0.35);',
      '  vec3 col = mix(day, night, clamp(uNight, 0.0, 1.0));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'
    ].join('\n')
  });
  const GLASS_MATS = [];
  function makeGlassMat(deepHex, liteHex, opts) {
    opts = opts || {};
    const mat = new THREE.ShaderMaterial({
      fog: true,
      uniforms: {
        fogColor: { value: new THREE.Color(0xdce9f3) },
        fogNear: { value: 185 },
        fogFar: { value: 480 },
        uTime: shaderTime,
        uNight: skyUniforms.uNight,
        uSunDir: skyUniforms.uSunDir,
        uDeep: { value: new THREE.Color(deepHex) },
        uLite: { value: new THREE.Color(liteHex) },
        uSky: { value: new THREE.Color(0xd7ebfa) },
        uWarm: { value: new THREE.Color(0xffc070) },
        uGrid: { value: new THREE.Vector2(opts.gridX || 5.0, opts.gridY || 4.0) },
        uGlow: { value: opts.glow === undefined ? 1.0 : opts.glow }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWorldNormal;',
        'varying float vFogDepth;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  vWorldNormal = normalize(mat3(modelMatrix) * normal);',
        '  vec4 mv = viewMatrix * wp;',
        '  vFogDepth = -mv.z;',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uNight;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uDeep;',
        'uniform vec3 uLite;',
        'uniform vec3 uSky;',
        'uniform vec3 uWarm;',
        'uniform vec2 uGrid;',
        'uniform float uGlow;',
        'uniform vec3 fogColor;',
        'uniform float fogNear;',
        'uniform float fogFar;',
        'varying vec2 vUv;',
        'varying vec3 vWorldPos;',
        'varying vec3 vWorldNormal;',
        'varying float vFogDepth;',
        'float hash21(vec2 p) {',
        '  p = fract(p * vec2(123.34, 345.45));',
        '  p += dot(p, p + 34.345);',
        '  return fract(p.x * p.y);',
        '}',
        'void main() {',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  vec3 N = normalize(vWorldNormal);',
        '  float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);',
        '  float fres = pow(1.0 - ndv, 2.3);',
        '  /* sky reflection strengthens at grazing angles + vertical gradient in the pane */',
        '  vec3 col = mix(uDeep, uLite, 0.22 + 0.5 * (1.0 - ndv));',
        '  col = mix(col, uSky, fres * 0.62 + 0.08 * smoothstep(0.2, 0.95, vUv.y));',
        '  vec3 R = reflect(-V, N);',
        '  float sun = max(dot(R, normalize(uSunDir)), 0.0);',
        '  col += vec3(1.0, 0.9, 0.72) * pow(sun, 42.0) * 0.6 * (1.0 - uNight);',
        '  /* slow diagonal sheen (only moves when the scene is animating) */',
        '  float sheen = sin((vUv.x * 2.4 + vUv.y * 1.7) * 6.2831 + uTime * 0.45);',
        '  col += vec3(0.34, 0.42, 0.48) * smoothstep(0.93, 1.0, sheen) * 0.32;',
        '  /* mullion grid; each pane gets its own warm night-light cell */',
        '  vec2 cellUv = vUv * uGrid;',
        '  vec2 gd = abs(fract(cellUv) - 0.5);',
        '  float frame = smoothstep(0.43, 0.49, max(gd.x, gd.y));',
        '  col = mix(col, vec3(0.84, 0.87, 0.85), frame * 0.5);',
        '  vec2 cid = floor(cellUv);',
        '  float lit = step(0.56, hash21(cid + 4.7)) * (1.0 - frame);',
        '  float nightLights = lit * uGlow * uNight;',
        '  col += uWarm * nightLights * (0.5 + 0.12 * sin(uTime * 0.7 + cid.x * 1.7 + cid.y));',
        '  col = mix(col, fogColor, smoothstep(fogNear, fogFar, vFogDepth));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    GLASS_MATS.push(mat);
    return mat;
  }
  const glowTex = canvasTex(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.85)');
    grd.addColorStop(0.55, 'rgba(255,255,255,0.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }, { clamp: true, linear: true });

  /* ---------- shared materials ---------- */
  const std = (color, opts) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.88, metalness: 0.02 }, opts || {}));
  /* per-material shadow-flag policy (populated after M exists; see bucketOf) */
  const SHADOW_POLICY = new Map();
  const M = {
    grass: new THREE.MeshStandardMaterial({ map: texGrass, roughness: 0.96 }),
    lawn: new THREE.MeshStandardMaterial({ map: texLawn, roughness: 0.95 }),
    earth: new THREE.MeshStandardMaterial({ map: texEarth, roughness: 0.97 }),
    road: new THREE.MeshStandardMaterial({ map: texRoad, roughness: 0.94 }),
    foot: new THREE.MeshStandardMaterial({ map: texFoot, roughness: 0.93 }),
    paver: new THREE.MeshStandardMaterial({ map: texPaver, roughness: 0.9 }),
    gardenPath: new THREE.MeshStandardMaterial({ map: texGardenPath, roughness: 0.9 }),
    gardenBrick: new THREE.MeshStandardMaterial({ map: texGardenBrick, roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.9 }),
    brickGlass: new THREE.MeshStandardMaterial({ map: texBrickGlass, roughness: 0.82 }),
    block2: new THREE.MeshStandardMaterial({ map: texBlock2, roughness: 0.86 }),
    block3: new THREE.MeshStandardMaterial({ map: texBlock3, roughness: 0.86 }),
    library: new THREE.MeshStandardMaterial({ map: texLibrary, roughness: 0.82 }),
    auditorium: new THREE.MeshStandardMaterial({ map: texAuditorium, roughness: 0.88 }),
    hostel: new THREE.MeshStandardMaterial({ map: texHostel, roughness: 0.86 }),
    canteen: new THREE.MeshStandardMaterial({ map: texCanteen, roughness: 0.86 }),
    brick: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0x9c5a4b, roughness: 0.9 }),
    brickDark: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0x7a463b, roughness: 0.9 }),
    terracotta: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xb47f66, roughness: 0.93 }),
    peach: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xd9b095, roughness: 0.93 }),
    peachDark: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xb98b72, roughness: 0.92 }),
    greyStone: new THREE.MeshStandardMaterial({ map: texStone, color: 0x8e9396, roughness: 0.9 }),
    glassTeal: makeGlassMat(0x0f3a50, 0x4fa8c4, { gridX: 5, gridY: 4, glow: 1.0 }),
    solar: new THREE.MeshStandardMaterial({ map: texSolar, roughness: 0.35, metalness: 0.3 }),
    volley: new THREE.MeshStandardMaterial({ map: texVolley, roughness: 0.95 }),
    badminton: new THREE.MeshStandardMaterial({ map: texBadminton, roughness: 0.9 }),
    sand: new THREE.MeshStandardMaterial({ map: texSand, roughness: 0.96 }),
    netWhite: new THREE.MeshBasicMaterial({ map: texNet, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide, color: 0xf4f2ec }),
    field: new THREE.MeshStandardMaterial({ map: texField, roughness: 0.97 }),
    fieldDry: new THREE.MeshStandardMaterial({ map: texField, color: 0xd4c8a8, roughness: 0.97 }),
    gymGreen: std(0x5b9a4a, { roughness: 0.72 }),
    cream: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xe9dfc9, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xf4f1e8, roughness: 0.88 }),
    ochre: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xb47f3c, roughness: 0.9 }),
    ochreDark: std(0x8a6231),
    yellow: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0xd6b25a, roughness: 0.88 }),
    maroon: new THREE.MeshStandardMaterial({ map: texPlaster, color: 0x6e403c, roughness: 0.88 }),
    roof: new THREE.MeshStandardMaterial({ map: texConcrete, color: 0xe6e2d9, roughness: 0.92 }),
    roofWhite: new THREE.MeshStandardMaterial({ color: 0xeeece5, roughness: 0.62, side: THREE.DoubleSide }),
    blue: std(0x35639a),
    gateRed: std(0xa6322c),
    wood: std(0x75553c),
    steel: std(0x4a4e52, { roughness: 0.6, metalness: 0.35 }),
    dark: std(0x2a2d30, { roughness: 0.7 }),
    glassDark: makeGlassMat(0x102638, 0x3d6f92, { gridX: 3, gridY: 3, glow: 0.8 }),
    hedge: std(0x35603a, { roughness: 0.95 }),
    clay: std(0xb47a60, { roughness: 0.96 }),
    busYellow: std(0xe8bc2e, { roughness: 0.55 }),
    busBlue: std(0x35639a, { roughness: 0.55 }),
    tank: std(0x2e3236, { roughness: 0.6 }),
    fence: new THREE.MeshBasicMaterial({ map: texFence, transparent: true, alphaTest: 0.2, side: THREE.DoubleSide }),
    court: new THREE.MeshStandardMaterial({ map: texCourt, roughness: 0.9 }),
    lamp: std(0xfff0d0, { emissive: 0xffd28a, emissiveIntensity: 0.25, roughness: 0.4 }),
    trunk: std(0x5b4230, { roughness: 0.95 }),
    leaf: new THREE.MeshStandardMaterial({ map: texFoliage, color: 0xffffff, roughness: 0.92, vertexColors: true }),
    palmTrunk: std(0x7a6242, { roughness: 0.92 }),
    palmLeaf: std(0xffffff, { roughness: 0.88, side: THREE.DoubleSide }),
    cloud: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, fog: false, depthWrite: false }),
    sun: new THREE.SpriteMaterial({ map: glowTex, color: 0xfff2cc, transparent: true, opacity: 0.95, depthWrite: false, fog: false }),
    moon: new THREE.SpriteMaterial({ map: glowTex, color: 0xdbe8ff, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    star: new THREE.PointsMaterial({ color: 0xffffff, size: 2.4, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false })
  };
  /* share existing batches to keep draw calls low: slab trim + road lane paint ride on M.white */
  SHADOW_POLICY.set(M.lamp.uuid, { cast: false, receive: false });
  SHADOW_POLICY.set(M.gateRed.uuid, { cast: false, receive: false });
  SHADOW_POLICY.set(M.gymGreen.uuid, { cast: false, receive: false });
  SHADOW_POLICY.set(M.paver.uuid, { cast: false, receive: true });
  SHADOW_POLICY.set(M.earth.uuid, { cast: false, receive: true });
  M.slab = M.white;
  const LANE = M.white;
  M.lane = LANE;
  const FACADE_MATS = [M.brickGlass, M.block2, M.block3, M.library, M.auditorium, M.hostel, M.canteen];

  /* =====================================================================
     SCENE, CAMERA, LIGHTS, SKY
     ===================================================================== */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdce9f3, 185, 480);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.5, 1100);

  const hemi = new THREE.HemisphereLight(0xe4effc, 0xa5a48c, 1.0);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xfff5e4, 2.45);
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
  const fillLight = new THREE.DirectionalLight(0xbfd6ee, 0.4);
  fillLight.position.set(90, 48, -50);
  scene.add(fillLight);

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(820, 32, 18), skyShaderMat);
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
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
  /* Materials whose shadow flags are unified into a single bucket so the
     merged static scene stays inside the draw-call budget: lamps/lights and
     painted trim never need to cast, ground/bed materials only receive. */
  function bucketOf(mat, cast, receive) {
    const pol = SHADOW_POLICY.get(mat.uuid);
    if (pol) { cast = pol.cast; receive = pol.receive; }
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
  /* local→world placement frame: every layout block is authored in its own
     OSM local frame (+z = front face, +x = along the facade), then composed
     with CUR_T. world = R_y(T.ry) · local + (T.x, 0, T.z). */
  let CUR_T = null;
  function withXform(x, z, ry, fn) {
    const prev = CUR_T;
    let T;
    if (prev) {
      /* compose: world = parent ∘ child (supports nested placements) */
      const r = prev.ry + (ry || 0);
      T = {
        x: prev.x + x * prev.c + z * prev.s,
        z: prev.z - x * prev.s + z * prev.c,
        ry: r, c: Math.cos(r), s: Math.sin(r)
      };
    } else {
      const r = ry || 0;
      T = { x, z, ry: r, c: Math.cos(r), s: Math.sin(r) };
    }
    CUR_T = T;
    try { fn(T); } finally { CUR_T = prev; }
  }
  function xfPoint(x, z, ry, lx, lz) {
    const c = Math.cos(ry || 0), s = Math.sin(ry || 0);
    return [x + lx * c + lz * s, z - lx * s + lz * c];
  }
  function xfGeo(geo, x, y, z) {
    const T = CUR_T;
    if (!T) { geo.translate(x, y, z); return geo; }
    if (T.ry) geo.rotateY(T.ry);
    geo.translate(T.x + x * T.c + z * T.s, y, T.z - x * T.s + z * T.c);
    return geo;
  }
  function pushRawGeo(mat, geo, cast, receive) {
    const T = CUR_T;
    if (T) {
      if (T.ry) geo.rotateY(T.ry);
      geo.translate(T.x, 0, T.z);
    }
    bucketOf(mat, cast !== false, !!receive).geos.push(geo);
  }
  function pushGeo(mat, geo, x, y, z, opts) {
    opts = opts || {};
    if (opts.rx) geo.rotateX(opts.rx);
    if (opts.rz) geo.rotateZ(opts.rz);
    if (opts.ry) geo.rotateY(opts.ry);
    xfGeo(geo, x, y, z);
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
    xfGeo(g, x, y, z);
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
    xfGeo(g, x, y, z);
    bucketOf(mat, false, true).geos.push(g);
  }
  /* extruded OSM footprint prism: perimeter-tiled wall quads (+ optional roof cap).
     pts are local [x,z] pairs in the current withXform frame; y0/y1 are heights. */
  function pushPolyPrism(mat, pts, y0, y1, tileW, tileH, opts) {
    opts = opts || {};
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sign = area >= 0 ? 1 : -1;
    let run = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 0.02) continue;
      const nx = sign * dz / len, nz = -sign * dx / len;
      const u0 = run / tileW, u1 = (run + len) / tileW;
      const v1 = (y1 - y0) / tileH;
      const Pv = [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]];
      const Uv = [u0, 0, u1, 0, u1, v1, u0, v1];
      const Nv = [nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz];
      const Iv = sign > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(Pv, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Nv, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
      g.setIndex(Iv);
      pushRawGeo(mat, g, opts.cast !== false, !!opts.receive);
      run += len;
    }
    if (opts.cap) {
      const contour = pts.map(p => new THREE.Vector2(p[0], p[1]));
      const faces = THREE.ShapeUtils.triangulateShape(contour, []);
      const Pv = [], Nv = [], Uv = [], Iv = [];
      for (const p of pts) { Pv.push(p[0], y1, p[1]); Nv.push(0, 1, 0); Uv.push(p[0] / 4, p[1] / 4); }
      for (const f of faces) {
        const a = pts[f[0]], b = pts[f[1]], c = pts[f[2]];
        const ny = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
        if (ny >= 0) Iv.push(f[0], f[2], f[1]); else Iv.push(f[0], f[1], f[2]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(Pv, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Nv, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
      g.setIndex(Iv);
      pushRawGeo(opts.capMat || mat, g, !!opts.capCast, true);
    }
  }
  /* smooth ground ribbon along a sampled centreline (paths, avenues, garden loops) */
  function pushRibbon(mat, pts, width, y, tile, closed) {
    const n = pts.length;
    if (n < 2) return;
    const Pv = [], Uv = [], Iv = [];
    const hw = width / 2; let run = 0;
    for (let i = 0; i < n; i++) {
      const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      let tx = next[0] - prev[0], tz = next[1] - prev[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      if (i > 0) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      Pv.push(pts[i][0] + nx * hw, y, pts[i][1] + nz * hw, pts[i][0] - nx * hw, y, pts[i][1] - nz * hw);
      const tt = tile || 2;
      Uv.push(0, run / tt, width / tt, run / tt);
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = ((i + 1) % n) * 2, d = c + 1;
      Iv.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Pv, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
    g.setIndex(Iv);
    g.computeVertexNormals();
    pushRawGeo(mat, g, false, true);
  }
  /* road geometry helpers: mitered polylines so OSM ways read as one continuous
     carriageway with clean corners, junction pads, edge paint and raised kerbs */
  function roadFrames(pts) {
    const n = pts.length, fr = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      let nx, nz, scale = 1;
      if (n === 1) { nx = 0; nz = 1; }
      else if (i === 0) {
        const dx = pts[1][0] - p[0], dz = pts[1][1] - p[1], l = Math.hypot(dx, dz) || 1;
        nx = -dz / l; nz = dx / l;
      } else if (i === n - 1) {
        const dx = p[0] - pts[i - 1][0], dz = p[1] - pts[i - 1][1], l = Math.hypot(dx, dz) || 1;
        nx = -dz / l; nz = dx / l;
      } else {
        let d1x = p[0] - pts[i - 1][0], d1z = p[1] - pts[i - 1][1];
        let d2x = pts[i + 1][0] - p[0], d2z = pts[i + 1][1] - p[1];
        const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
        d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
        const n1x = -d1z, n1z = d1x, n2x = -d2z, n2z = d2x;
        let mx = n1x + n2x, mz = n1z + n2z;
        const ml = Math.hypot(mx, mz);
        if (ml < 0.12) { nx = n1x; nz = n1z; scale = 1; }
        else {
          mx /= ml; mz /= ml;
          const cosH = mx * n1x + mz * n1z;
          nx = mx; nz = mz;
          scale = Math.min(1.85, 1 / Math.max(0.42, cosH));
        }
      }
      fr.push({ x: p[0], z: p[1], nx, nz, scale });
    }
    return fr;
  }
  function offsetPolyline(pts, dist) {
    return roadFrames(pts).map(f => [f.x + f.nx * dist * f.scale, f.z + f.nz * dist * f.scale]);
  }
  /* flat mitered carriageway / path ribbon; pushRawGeo keeps it in the receive-only batch */
  function pushRoadRibbon(pts, width, y, mat, tile) {
    const n = pts.length;
    if (n < 2) return;
    const fr = roadFrames(pts), hw = width / 2, Pv = [], Uv = [], Iv = [];
    let run = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const f = fr[i], off = hw * f.scale;
      Pv.push(f.x + f.nx * off, y, f.z + f.nz * off, f.x - f.nx * off, y, f.z - f.nz * off);
      const tt = tile || 4;
      Uv.push(0, run / tt, width / tt, run / tt);
    }
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      Iv.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Pv, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
    g.setIndex(Iv);
    g.computeVertexNormals();
    pushRawGeo(mat, g, false, true);
  }
  /* raised kerb strip: flat top + both vertical faces, offset from a centreline */
  function pushKerb(pts, offset, y0, h, w, mat) {
    const line = offsetPolyline(pts, offset);
    const fr = roadFrames(line), n = line.length, hw = w / 2;
    if (n < 2) return;
    const P = [], N = [], U = [], I = [];
    let run = 0;
    const pushV = (x, y, z, nx, ny, nz, u, v) => { P.push(x, y, z); N.push(nx, ny, nz); U.push(u, v); return P.length / 3 - 1; };
    /* top strip (+y) */
    let b0 = P.length / 3; run = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const f = fr[i], off = hw * f.scale;
      pushV(f.x + f.nx * off, y0 + h, f.z + f.nz * off, 0, 1, 0, 0, run / 2);
      pushV(f.x - f.nx * off, y0 + h, f.z - f.nz * off, 0, 1, 0, w / 2, run / 2);
    }
    for (let i = 0; i < n - 1; i++) { const a = b0 + i * 2, b = a + 1, c = a + 2, d = a + 3; I.push(a, c, b, b, c, d); }
    /* outer (+n) face */
    b0 = P.length / 3; run = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const f = fr[i], off = hw * f.scale, x = f.x + f.nx * off, z = f.z + f.nz * off;
      pushV(x, y0 + h, z, f.nx, 0, f.nz, run / 2, h / 2);
      pushV(x, y0, z, f.nx, 0, f.nz, run / 2, 0);
    }
    for (let i = 0; i < n - 1; i++) { const t0 = b0 + i * 2, b1 = t0 + 1, t2 = t0 + 2, b3 = t0 + 3; I.push(b1, b3, t2, b1, t2, t0); }
    /* inner (−n) face */
    b0 = P.length / 3; run = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
      const f = fr[i], off = hw * f.scale, x = f.x - f.nx * off, z = f.z - f.nz * off;
      pushV(x, y0 + h, z, -f.nx, 0, -f.nz, run / 2, h / 2);
      pushV(x, y0, z, -f.nx, 0, -f.nz, run / 2, 0);
    }
    for (let i = 0; i < n - 1; i++) { const t0 = b0 + i * 2, b1 = t0 + 1, t2 = t0 + 2, b3 = t0 + 3; I.push(b1, t0, t2, b1, t2, b3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    pushRawGeo(mat, g, false, true);
  }
  function sampleClosedCurve(pts, perSeg) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'catmullrom', 0.5);
    return curve.getPoints(Math.max(12, pts.length * (perSeg || 8))).map(v => [v.x, v.z]);
  }
  function sampleOpenCurve(pts, perSeg) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'catmullrom', 0.5);
    return curve.getPoints(Math.max(8, (pts.length - 1) * (perSeg || 8))).map(v => [v.x, v.z]);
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
  /* bright white I ❤ ACE letters on transparent background (red heart, dark outline) */
  (function drawILoveACE() {
    const r = AR.iloveace, x = r[0], y = r[1], w = r[2], h = r[3];
    ag.save(); ag.letterSpacing = '0px';
    ag.font = '900 176px "DejaVu Sans", Arial, sans-serif';
    ag.textAlign = 'center'; ag.textBaseline = 'middle';
    const cy = y + h / 2 + 4;
    const white = ag.createLinearGradient(0, y + 28, 0, y + h - 26);
    white.addColorStop(0, '#ffffff'); white.addColorStop(0.34, '#f6f3ea');
    white.addColorStop(0.68, '#e4dfd2'); white.addColorStop(1, '#fbf9f3');
    const drawT = (txt, cx) => {
      ag.lineJoin = 'round'; ag.strokeStyle = '#2a2f33'; ag.lineWidth = 12; ag.strokeText(txt, cx, cy + 2);
      ag.fillStyle = white; ag.fillText(txt, cx, cy + 2);
      ag.strokeStyle = 'rgba(255,255,255,0.5)'; ag.lineWidth = 2; ag.strokeText(txt, cx, cy + 2);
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
    hg.addColorStop(0, '#ff7c6e'); hg.addColorStop(0.45, '#ef2b22'); hg.addColorStop(1, '#b81612');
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
    xfGeo(g, x, y, z);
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

  /* extra planting anchors collected while the layout is built */
  const layoutPalms = [];
  const layoutTrees = [];

  /* =====================================================================
     CAMPUS LAYOUT — laid out from the OpenStreetMap footprint (campus-plan.js)
     and the official tour (OakXwCxhMkQ); gate at (0, 64), campus toward −z.
     Every building block below is built in its own OSM local frame, so local
     +z is its front face and local +x runs along the facade.
     ===================================================================== */
  const P = CAMPUS_PLAN;
  const B = P.buildings;
  const HALF_PI = Math.PI / 2;
  const EXCL = [];
  function excl(cx, cz, w, d, ry, pad) { EXCL.push({ cx, cz, hw: w / 2 + (pad || 0), hd: d / 2 + (pad || 0), c: Math.cos(ry || 0), s: Math.sin(ry || 0) }); }

  /* ---------- ground + semi-rural patchwork fields outside the campus ---------- */
  pushGround(M.grass, 760, 760, 0, -0.02, -8, 22);
  for (const f of [
    [-172, -200, 172, 78, M.fieldDry, 0.04], [-172, -112, 172, 78, M.field, -0.03],
    [-172, -24, 172, 78, M.fieldDry, 0.03], [-172, 64, 172, 78, M.field, -0.04],
    [-172, 152, 172, 78, M.fieldDry, 0.02],
    [172, -200, 172, 78, M.field, 0.03], [172, -112, 172, 78, M.fieldDry, -0.03],
    [172, -24, 172, 78, M.field, 0.04], [172, 64, 172, 78, M.fieldDry, -0.04],
    [172, 152, 172, 78, M.field, 0.02],
    [0, -208, 172, 78, M.fieldDry, -0.02], [0, -128, 172, 62, M.field, 0.03],
    [-52, 132, 62, 70, M.fieldDry, 0.03], [52, 132, 62, 70, M.field, -0.03],
    [-52, 208, 62, 70, M.field, 0.02], [52, 208, 62, 70, M.fieldDry, -0.02],
    [0, 272, 300, 46, M.fieldDry, 0.02]
  ]) {
    const tw = Math.max(8, Math.round(f[2] / 9.5)), th = Math.max(6, Math.round(f[3] / 9.5));
    pushGround(f[4], f[2], f[3], f[0], -0.008, f[1], tw, th, f[5]);
  }

  /* ---------- OSM roads: continuous mitered ribbons, junction pads, kerbs + paint ----------
     The OSM geometry is used as surveyed (widths halved to scene scale); the loop road
     is no longer bent, so shared nodes meet without kinks or gaps. Track ways outside
     the campus are dropped (they were never carriageways). */
  const GARDEN_FRAME = (function () {
    const g = B.garden, c = Math.cos(g.ry), s = Math.sin(g.ry);
    return {
      toLocal: (x, z) => { const dx = x - g.c[0], dz = z - g.c[1]; return [dx * c - dz * s, dx * s + dz * c]; },
      toWorld: (lx, lz) => [g.c[0] + lx * c + lz * s, g.c[1] - lx * s + lz * c]
    };
  })();
  /* lane paint: continuous solid edge lines + crisp low-poly dashed centre line */
  function lanePaint(pts, width, y) {
    const hw = width / 2, edgeOff = hw - 0.27, edgeW = 0.11, dashW = 0.1, dashL = 1.2, gapL = 1.05;
    for (const s of [-1, 1]) pushRoadRibbon(offsetPolyline(pts, s * edgeOff), edgeW, y + 0.014, LANE, 1.2);
    for (let i = 0; i < pts.length - 1; i++) {
      const x1 = pts[i][0], z1 = pts[i][1], x2 = pts[i + 1][0], z2 = pts[i + 1][1];
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
      if (len < dashL * 0.8) continue;
      const ux = dx / len, uz = dz / len, ry = Math.atan2(-dz, dx);
      const step = dashL + gapL;
      const n = Math.max(1, Math.round(len / step));
      const span = n * dashL + (n - 1) * gapL;
      const start = (len - span) / 2 + dashL / 2;
      for (let k = 0; k < n; k++) {
        const t = start + k * step;
        pushGround(LANE, dashL, dashW, x1 + ux * t, y + 0.014, z1 + uz * t, 0, 0, ry);
      }
    }
  }
  const ROAD_GEOM = [];
  (function buildRoads() {
    const ways = P.roads.filter(r => r.kind !== 'track');
    const nodes = new Map();
    const note = (x, z, hw, y, end) => {
      const k = Math.round(x * 10) + ',' + Math.round(z * 10);
      let o = nodes.get(k);
      if (!o) { o = { x: 0, z: 0, n: 0, ends: 0, hw: 0, y: 0 }; nodes.set(k, o); }
      o.x += x; o.z += z; o.n++; o.hw = Math.max(o.hw, hw); o.y = Math.max(o.y, y);
      if (end) o.ends++;
    };
    for (const r of ways) {
      const paved = r.kind === 'tertiary' || r.kind === 'residential';
      const hw = (r.width * 0.5) / 2;
      const y = paved ? 0.022 : 0.03;
      const pts = r.pts.map(p => [p[0], p[1]]);
      const entry = r.osm === 1161578174 || r.osm === 1161578173;
      pts.forEach((p, i) => note(p[0], p[1], hw, y, i === 0 || i === pts.length - 1));
      ROAD_GEOM.push({ kind: r.kind, width: hw * 2, y, pts });
      pushRoadRibbon(pts, hw * 2, y, M.road, 5);
      pushKerb(pts, hw + 0.16, 0.0, 0.12, 0.26, LANE);
      pushKerb(pts, -(hw + 0.16), 0.0, 0.12, 0.26, LANE);
      if (paved || r.kind === 'loop' || entry) lanePaint(pts, hw * 2, y);
    }
    /* round junction pads + dead-end caps so every shared OSM node joins seamlessly */
    for (const o of nodes.values()) {
      if (o.n < 2 && !o.ends) continue;
      const r = o.n >= 2 ? o.hw + 0.12 : Math.max(0.7, o.hw - 0.02);
      const g = new THREE.CircleGeometry(r, 20); g.rotateX(-HALF_PI);
      pushGeo(M.road, g, o.x / o.n, o.y + 0.004, o.z / o.n, { cast: false, receive: true });
    }
  })();
  /* red-earth recreation ground west of the wall (OSM playground polygon) */
  (function () {
    const g = B.playground;
    pushGround(M.earth, g.w, g.d, g.c[0], 0.028, g.c[1], 8, 8, g.ry);
  })();

  /* ---------- campus paths, kerbs, entry avenue ---------- */
  (function buildPaths() {
    const T = { x: 0, z: 64, ry: -0.622 };
    withXform(T.x, T.z, T.ry, () => {
      /* light stone gate forecourt (below the carriageway), footpaths + roadside planters */
      pushGround(M.stone, 23, 7.5, 0, 0.016, -2.6, 2.6);
      pushGround(M.foot, 1.7, 15.5, 5.3, 0.034, -9, 2.6);
      pushGround(M.foot, 1.7, 15.5, -5.3, 0.034, -9, 2.6);
      for (const lz of [-4.0, -10.0]) {
        pushBox(M.cream, 1.1, 0.34, 3.4, 7.3, 0.17, lz);
        pushBox(M.hedge, 0.9, 0.55, 3.1, 7.3, 0.58, lz);
        pushBox(M.cream, 1.1, 0.34, 3.4, -7.3, 0.17, lz);
        pushBox(M.hedge, 0.9, 0.55, 3.1, -7.3, 0.58, lz);
      }
    });
    /* footpath branches from the loop road to the main blocks */
    const path = (x1, z1, x2, z2, wid, y) => {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
      pushGround(M.foot, len + wid * 0.4, wid, (x1 + x2) / 2, y || 0.045, (z1 + z2) / 2, 2.6, 2.6, Math.atan2(-dz, dx));
    };
    /* short connectors over the loop to the front doors of the main blocks */
    path(-10.5, 6.2, -21.5, -1.2, 2.4);
    path(11.5, -5.8, 25.5, -5.2, 2.4);
    path(10.0, -24.5, 30.0, -30.0, 2.4);
    path(31.5, -46.5, 39.0, -62.5, 2.2);
    pushGround(M.foot, 12, 3.2, 47.6, 0.046, 34.4, 2.4, 2.4, -2.31);
  })();

  /* ---------- MAIN GATE (world 0,64 · rotated to face the entry road) ---------- */
  (function buildGate() {
    withXform(0, 64, -0.622, () => {
      /* sloped wall wedge: front/back/top/sides, indexed with full position/normal/uv */
      function slopedWall(mat, xa, ha, xb, hb, z, thick) {
        const zf = z + thick / 2, zb = z - thick / 2;
        const Pv = [], Nv = [], Uv = [], Iv = [];
        const quad = (verts, n, uvFn) => {
          const base = Pv.length / 3;
          verts.forEach((v, i) => {
            Pv.push(v[0], v[1], v[2]);
            Nv.push(n[0], n[1], n[2]);
            Uv.push(uvFn(v, i)[0], uvFn(v, i)[1]);
          });
          Iv.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };
        const uvf = v => [(v[0] - xa) / 4, v[1] / 4];
        const uvt = v => [v[0] / 4, v[2] / 4];
        quad([[xa, 0, zf], [xb, 0, zf], [xb, hb, zf], [xa, ha, zf]], [0, 0, 1], uvf);
        quad([[xb, 0, zb], [xa, 0, zb], [xa, ha, zb], [xb, hb, zb]], [0, 0, -1], uvf);
        const dxT = xb - xa, dyT = hb - ha;
        let nx = -dyT, ny = Math.abs(dxT);
        const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        quad([[xa, ha, zf], [xb, hb, zf], [xb, hb, zb], [xa, ha, zb]], [nx, ny, 0], uvt);
        quad([[xa, 0, zb], [xa, 0, zf], [xa, ha, zf], [xa, ha, zb]], [-1, 0, 0], uvt);
        quad([[xb, 0, zf], [xb, 0, zb], [xb, hb, zb], [xb, hb, zf]], [1, 0, 0], uvt);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(Pv, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(Nv, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
        g.setIndex(Iv);
        pushRawGeo(mat, g, true, false);
      }
      /* asymmetric gate walls: terracotta left (high outside), peach right (high outside) */
      slopedWall(M.terracotta, -27.5, 9.6, -10.2, 7.3, 0, 1.0);
      slopedWall(M.peach, 10.2, 7.5, 27.5, 10.2, 0, 1.0);
      pushBox(M.stone, 17.3, 0.5, 1.12, -18.85, 0.25, 0);
      pushBox(M.stone, 17.3, 0.5, 1.12, 18.85, 0.25, 0);
      /* bronze crest + metallic ACE lettering on the peach right wall */
      addSign('gateCrest', 2.35, 2.35, 18.6, 7.62, 0.56, 0, { circle: true });
      addSign('gateSign', 10.2, 3.2, 18.6, 4.88, 0.56, 0);
      /* Telugu lettering on the terracotta left wall */
      addSign('gateTelugu', 10.2, 3.4, -18.6, 6.35, 0.56, 0);
      /* security window with white frame + mullions on the left wall */
      pushBox(M.white, 2.7, 2.0, 0.14, -14.4, 3.15, 0.55);
      pushBox(M.glassDark, 2.36, 1.66, 0.1, -14.4, 3.15, 0.62);
      pushBox(M.white, 0.09, 1.66, 0.12, -14.4, 3.15, 0.66);
      pushBox(M.white, 2.36, 0.09, 0.12, -14.4, 3.15, 0.66);
      pushBox(M.white, 2.85, 0.13, 0.42, -14.4, 2.08, 0.72);
      /* potted spiky shrubs along the wall bases (before the TEDx board) */
      for (const [x1, x2] of [[-25.6, -11.2], [11.2, 20.2]]) {
        for (let x = x1; x <= x2; x += 1.55) {
          pushBox(M.cream, 1.15, 0.42, 1.0, x, 0.21, 1.15);
          for (let k = 0; k < 5; k++) {
            const g = new THREE.ConeGeometry(0.16, 1.15 + (k % 2) * 0.35, 5);
            g.rotateZ((k - 2) * 0.26); g.rotateX((k % 2 ? 1 : -1) * 0.16);
            pushGeo(k % 2 ? M.gymGreen : M.hedge, g, x + (k - 2) * 0.14, 0.88 + (k % 2) * 0.1, 1.15 + ((k % 3) - 1) * 0.16, { cast: false });
          }
        }
      }
      /* dark TEDx ACE hoarding beside the gate */
      pushBox(M.dark, 0.14, 2.9, 0.14, 22.0, 1.45, 1.62);
      pushBox(M.dark, 0.14, 2.9, 0.14, 23.6, 1.45, 1.32);
      pushBox(M.dark, 3.42, 3.42, 0.16, 22.8, 2.2, 1.44, { ry: -0.24 });
      addSign('tedx', 3.2, 3.2, 22.76, 2.2, 1.56, -0.24);
      /* red-brick pillars on stone pedestals with thin stone caps */
      for (const side of [-1, 1]) {
        pushBox(M.stone, 2.25, 0.9, 2.25, side * 10.6, 0.45, 0);
        pushBox(M.brick, 1.8, 6.7, 1.8, side * 10.6, 4.25, 0);
        for (const y of [2.7, 4.5, 6.3]) pushBox(M.white, 1.94, 0.22, 1.94, side * 10.6, y, 0);
        pushBox(M.stone, 2.05, 0.22, 2.05, side * 10.6, 7.7, 0);
      }
      /* flat white slab canopy with fascia + soffit and two floodlights */
      pushBox(M.white, 24.6, 0.85, 5.6, 0, 8.35, -0.6);
      pushBox(M.white, 25.0, 0.95, 0.28, 0, 8.35, 2.34);
      pushBox(M.slab, 23.4, 0.12, 5.2, 0, 7.9, -0.6);
      for (const fx of [-9.8, 9.8]) {
        pushBox(M.dark, 1.6, 0.62, 1.0, fx, 9.08, 1.6);
        pushBox(M.steel, 0.16, 0.5, 0.16, fx, 8.95, 1.2);
        pushBox(M.lamp, 1.36, 0.4, 0.1, fx, 9.06, 2.12);
      }
      /* white horizontal-slat gate leaves, swung open inward */
      for (const side of [-1, 1]) {
        const hx = side * 9.55, hz = -0.15;
        const a = 1.28;
        const dx = -side * Math.cos(a), dz = -Math.sin(a);
        const ry = Math.atan2(-dz, dx);
        const L = 6.4;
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
      pushBox(M.cream, 3.4, 3.0, 3.0, -15, 1.6, -5.6, { tw: 4, th: 4 });
      pushBox(M.white, 3.95, 0.26, 3.55, -15, 3.22, -5.6);
      pushBox(M.slab, 4.3, 0.16, 3.9, -15, 3.42, -5.6);
      pushBox(M.glassDark, 2.1, 1.1, 0.12, -14.4, 2.05, -4.04);
      pushBox(M.glassDark, 0.12, 1.1, 1.8, -13.24, 2.05, -5.6);
      pushBox(M.wood, 0.9, 1.9, 0.12, -16, 1.1, -4.04);
      pushBox(M.white, 1.2, 0.3, 4.6, -11.2, 0.15, -1.8, { tw: 2.6 });
    });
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
  function netPanel(w, h, x, y, z, ry) {
    pushPanel(M.netWhite, w, h, x, y, z, ry || 0, w / 9, h / 1.4, { cast: false });
  }

  function withPlanXform(b, fn) {
    withXform(b.c[0], b.c[1], b.ry, fn);
    excl(b.c[0], b.c[1], b.w, b.d, b.ry, 1.2);
  }
  /* clear trees from the lawn/forecourt in front of the main facades */
  function exclFront(b, depth) {
    const c = xfPoint(b.c[0], b.c[1], b.ry, 0, b.d / 2 + depth / 2);
    excl(c[0], c[1], b.w + 8, depth, b.ry, 0);
  }
  exclFront(B.mallikarjuna, 10);
  exclFront(B.sathyam, 9);
  exclFront(B.block2, 36);
  exclFront(B.auditorium, 11);
  exclFront(B.boyshostel, 9);
  exclFront(B.girlshostel, 9);

  /* ---------- ACADEMIC BLOCK 1 · MALLIKARJUNA (OSM 1051811295) ---------- */
  (function buildBlock1() {
    const b = B.mallikarjuna;
    withPlanXform(b, () => {
      const w = b.w, d = b.d, h = 15.4, fz = d / 2;
      const top = addBuilding(0, 0, w, d, h, M.brickGlass, TILES.brickGlass, { parapetMat: M.peach });
      const halfW = w / 2;
      for (const side of [-1, 1]) {
        for (const px of [6.1, 10.5, 14.9]) {
          pushBox(M.brick, 2.0, 14.2, 0.34, side * px, 8.3, fz + 0.05);
          pushBox(M.white, 2.14, 0.24, 0.4, side * px, 15.3, fz + 0.05);
        }
        for (const gx of [8.3, 12.7]) pushBox(M.glassTeal, 1.35, 10.2, 0.16, side * gx, 9.8, fz + 0.14);
        pushBox(M.glassTeal, 0.14, 8.6, 3.2, side * (halfW + 0.07), 9.8, -1.4);
        pushBox(M.white, 0.2, 0.2, 3.4, side * (halfW + 0.06), 14.18, -1.4);
        pushBox(M.white, 0.2, 0.2, 3.4, side * (halfW + 0.06), 5.42, -1.4);
      }
      /* central peach stair tower with MALLIKARJUNA + tall teal glass */
      pushBox(M.peach, 9.4, 19.4, 1.4, 0, 10.7, fz + 0.35);
      pushBox(M.peachDark, 9.9, 0.32, 1.7, 0, 20.52, fz + 0.35);
      pushBox(M.white, 9.65, 0.24, 1.5, 0, 17.18, fz + 0.36);
      pushBox(M.white, 9.6, 0.22, 0.34, 0, 4.5, fz + 0.5);
      for (const sx of [-4.75, 4.75]) pushBox(M.white, 0.26, 19.4, 0.3, sx, 10.7, fz + 0.98);
      pushBox(M.glassTeal, 6.9, 12.5, 0.14, 0, 10.85, fz + 1.07);
      for (const sx of [-3.45, 3.45]) pushBox(M.white, 0.22, 12.7, 0.24, sx, 10.85, fz + 1.1);
      for (const sy of [7.68, 10.85, 14.02]) pushBox(M.white, 7.1, 0.16, 0.22, 0, sy, fz + 1.12);
      pushBox(M.white, 0.18, 12.5, 0.22, 0, 10.85, fz + 1.12);
      addSign('mallikarjuna', 8.8, 1.84, 0, 18.85, fz + 1.16, 0);
      /* glass entrance doors under the tower */
      pushBox(M.glassDark, 4.2, 3.35, 0.16, 0, 2.72, fz + 1.06);
      pushBox(M.white, 0.14, 3.35, 0.2, 0, 2.72, fz + 1.1);
      pushBox(M.white, 4.4, 0.16, 0.22, 0, 4.4, fz + 1.1);
      pushBox(M.white, 4.4, 0.16, 0.22, 0, 1.06, fz + 1.1);
      /* entrance portico with ACADEMIC BLOCK fascia, columns and steps */
      addSteps(0, fz + 1.0, 11.2, 4, M.stone);
      addColumns([-5.2, -3.4, 3.4, 5.2], fz + 3.2, 0, 6.1, 0.7, M.white);
      pushBox(M.white, 12.4, 1.3, 4.2, 0, 6.75, fz + 2.7);
      pushBox(M.peach, 12.8, 0.26, 4.6, 0, 7.53, fz + 2.7);
      addSign('block1', 6.2, 1.16, 0, 6.75, fz + 4.85, 0);
      /* external concrete staircase on the east side */
      const sx = halfW + 1.6;
      for (let i = 0; i < 12; i++) {
        pushBox(M.stone, 2.6, 0.24, 0.58, sx, 0.24 + i * 0.24, fz - 0.8 - i * 0.58, { cast: true });
      }
      pushBox(M.white, 2.8, 0.34, 2.8, sx, 3.2, -2.6);
      for (const pz of [-1.4, -3.8]) for (const px of [sx - 1.25, sx + 1.25]) {
        pushBox(M.white, 0.28, 3.1, 0.28, px, 1.55, pz);
      }
      pushBox(M.white, 0.1, 0.1, 7.4, sx + 1.35, 2.7, 1.3, { rx: 0.37 });
      /* rooftop setback structure + AC units */
      pushBox(M.white, 8.6, 1.8, 4.6, -5.5, top + 1.35, -1.6);
      pushBox(M.peach, 9.0, 0.26, 5.0, -5.5, top + 2.36, -1.6);
      pushBox(M.slab, 4.0, 1.4, 2.8, 5.2, top + 1.15, -1.8);
      pushBox(M.slab, 3.4, 1.25, 2.6, 9.2, top + 1.08, -1.8);
      pushBox(M.slab, 3.8, 1.35, 2.6, 1.2, top + 1.12, -3.2);
      /* small courtyard/West side generator? keep footprint clear */
    });
  })();


  /* ---------- ACADEMIC BLOCK 2 (OSM 1051811296) ----------
     Built from its real 12-point OSM footprint: two notched classroom wings joined by
     front and rear bars around a small open courtyard, instead of a solid box. */
  (function buildBlock2() {
    const b = B.block2;
    withPlanXform(b, () => {
      const pts = b.local, h = 15.4, top = 1.15 + h, tile = TILES.block2;
      /* white plinth, textured four-storey facade, roof slab + parapet rim */
      pushPolyPrism(M.white, pts, 0, 1.15, 4.5, 4);
      pushPolyPrism(M.block2, pts, 1.15, top, tile[0], tile[1]);
      pushPolyPrism(M.white, pts, top, top + 0.78, 4.5, 4);
      pushPolyPrism(M.cream, pts, top + 0.78, top + 0.94, 4.5, 4);
      pushPolyPrism(M.roof, pts, top - 0.02, top, 4.5, 4, { cap: true, capMat: M.roof, cast: false });

      /* garden-facing front bar: maroon pilasters + white balcony slabs */
      const fz = x => 10.48 + (10.04 - 10.48) * (x + 16.13) / 32.27;
      for (const px of [-15.4, -10.4, -5.3, 5.3, 10.4, 15.4]) {
        pushBox(M.maroon, 0.78, h, 0.56, px, 1.15 + h / 2, fz(px) + 0.2);
        pushBox(M.white, 1.02, 0.3, 0.72, px, top - 0.1, fz(px) + 0.2);
      }
      for (const py of [4.98, 8.82, 12.66]) {
        pushBox(M.white, 31.4, 0.28, 0.52, -0.1, py, 10.48 + 0.1);
        pushBox(M.white, 31.4, 0.09, 0.12, -0.1, py + 0.62, 10.48 + 0.34);
      }
      /* wing balconies stepping along the side links (visible from the canteen / library side) */
      for (const side of [-1, 1]) {
        for (const py of [4.98, 8.82, 12.66]) {
          pushBox(M.white, 0.5, 0.22, 7.4, side * 16.34, py, 0.15);
          pushBox(M.white, 0.1, 0.72, 7.2, side * 16.58, py + 0.42, 0.15);
          for (let k = -3; k <= 3; k++) pushBox(M.white, 0.08, 0.66, 0.08, side * 16.58, py + 0.38, 0.15 + k * 1.04);
        }
      }
      /* entrance portico, steps and ACADEMIC BLOCK - 2 fascia sign */
      addSteps(0, 10.7, 7.0, 4, M.stone, 0.46, 0.22);
      addColumns([-3.6, -1.85, 1.85, 3.6], 12.85, 0.9, 4.9, 0.7, M.maroon);
      pushBox(M.white, 8.7, 1.15, 3.8, 0, 6.65, 12.35);
      pushBox(M.terracotta, 9.0, 0.24, 4.05, 0, 7.34, 12.35);
      addSign('block2', 7.4, 1.35, 0, 6.88, 14.27, 0);
      /* glass entrance doors under the portico */
      pushBox(M.glassDark, 3.8, 3.3, 0.16, 0, 2.8, 10.4);
      pushBox(M.white, 0.14, 3.3, 0.2, 0, 2.8, 10.48);
      pushBox(M.white, 4.0, 0.16, 0.22, 0, 4.52, 10.48);

      /* open courtyard between the wings: lawn, path, hedges, benches */
      pushGround(M.lawn, 19.6, 6.6, -0.4, 0.052, -0.15, 4);
      pushGround(M.foot, 19.8, 1.7, -0.4, 0.062, -0.15, 2.4);
      for (const hz of [-2.85, 2.55]) {
        pushBox(M.hedge, 16.4, 0.62, 0.55, -0.5, 0.37, hz);
        pushBox(M.cream, 16.8, 0.2, 0.7, -0.5, 0.1, hz);
      }
      for (const bx of [-6.4, -2.2, 2.2, 6.4]) {
        pushBox(M.wood, 1.7, 0.14, 0.6, bx, 0.64, 1.55);
        pushBox(M.dark, 1.4, 0.44, 0.14, bx, 0.34, 1.55);
        pushBox(M.wood, 1.7, 0.14, 0.6, bx, 0.64, -1.85);
        pushBox(M.dark, 1.4, 0.44, 0.14, bx, 0.34, -1.85);
      }
      layoutPalms.push(
        { x: xfPoint(b.c[0], b.c[1], b.ry, -7.6, 0.2)[0], z: xfPoint(b.c[0], b.c[1], b.ry, -7.6, 0.2)[1], h: 8.6 },
        { x: xfPoint(b.c[0], b.c[1], b.ry, 7.2, 0.2)[0], z: xfPoint(b.c[0], b.c[1], b.ry, 7.2, 0.2)[1], h: 9.0 }
      );

      /* rooftop AC units, water tank + roof-access hut on the rear bar */
      pushBox(M.slab, 5.4, 1.5, 3.2, -9.4, top + 1.25, -7.4);
      pushBox(M.slab, 4.2, 1.35, 2.8, 7.8, top + 1.17, -7.5);
      pushGeo(M.tank, new THREE.CylinderGeometry(0.88, 0.88, 1.8, 12), 1.6, top + 1.42, -7.6);
      pushBox(M.white, 7.6, 1.8, 4.2, -10.2, top + 1.38, 7.5);
      pushBox(M.peach, 8.0, 0.26, 4.6, -10.2, top + 2.39, 7.5);
    });
  })();

  /* ---------- SATHYAM BLOCK · CENTRAL LIBRARY + CANTEEN TERRACE (OSM 886481355) ---------- */
  (function buildLibrary() {
    const b = B.sathyam;
    withPlanXform(b, () => {
      const h = 15.2, tile = TILES.library, fz = 10.35;
      /* OSM shape: back bar, front bar, two side links around an open courtyard */
      const top = addBuilding(0, -6.75, 33.25, 6.55, h, M.library, tile, { parapetMat: M.white });
      addBuilding(0.26, 7.35, 31.8, 6.0, h, M.library, tile, { parapetMat: M.white });
      addBuilding(-7.1, 0.43, 6.2, 7.85, h, M.library, tile, { parapetMat: M.white });
      addBuilding(7.1, 0.43, 5.95, 7.85, h, M.library, tile, { parapetMat: M.white });
      /* inner courtyard */
      pushGround(M.lawn, 7.7, 7.4, 0.02, 0.06, 0.42, 3);
      pushGround(M.foot, 2.0, 7.6, 0.02, 0.068, 0.42, 2);
      pushBox(M.hedge, 6.4, 0.5, 0.55, 0.02, 0.31, 3.3);
      pushBox(M.hedge, 6.4, 0.5, 0.55, 0.02, 0.31, -2.4);
      /* two terracotta / red-oxide panels on the front facade */
      for (const pc of [-8.8, 8.9]) {
        pushBox(M.terracotta, 7.6, 9.8, 0.3, pc, 10.3, fz + 0.13);
        pushBox(M.peachDark, 7.8, 0.2, 0.36, pc, 15.28, fz + 0.13);
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            pushBox(M.glassDark, 1.1, 0.78, 0.1, pc - 2.7 + c * 1.8, 6.9 + r * 1.5, fz + 0.31);
            pushBox(M.white, 1.26, 0.08, 0.12, pc - 2.7 + c * 1.8, 7.33 + r * 1.5, fz + 0.31);
          }
        }
      }
      addSign('centrallib', 5.5, 0.86, -8.8, 13.75, fz + 0.31, 0);
      addSign('incubation', 5.5, 0.86, -8.8, 12.45, fz + 0.31, 0);
      addSign('examcell', 5.5, 0.86, 8.9, 13.75, fz + 0.31, 0);
      /* central SATHYAM tower with tall teal glass stair bay */
      const tx = 0.3;
      pushBox(M.terracotta, 8.6, 18.4, 1.3, tx, 10.2, fz - 0.05);
      pushBox(M.peachDark, 9.0, 0.3, 1.55, tx, 19.55, fz);
      pushBox(M.white, 8.9, 0.22, 1.4, tx, 16.55, fz);
      pushBox(M.glassTeal, 7.0, 12.1, 0.14, tx, 10.35, fz + 0.63);
      for (const mx of [-3.55, 3.55]) pushBox(M.white, 0.24, 12.3, 0.24, tx + mx, 10.35, fz + 0.66);
      for (const my of [7.38, 10.35, 13.28]) pushBox(M.white, 7.3, 0.16, 0.22, tx, my, fz + 0.68);
      pushBox(M.white, 0.18, 12.1, 0.22, tx, 10.35, fz + 0.68);
      pushBox(M.white, 7.4, 0.2, 0.26, tx, 4.3, fz + 0.66);
      pushBox(M.white, 7.4, 0.2, 0.26, tx, 16.42, fz + 0.66);
      addSign('sathyam', 7.4, 2.31, tx, 18.05, fz + 0.66, 0);
      /* glass entrance doors + white/terracotta portico and steps */
      addSteps(tx, fz + 0.3, 9.6, 4, M.stone);
      pushBox(M.terracotta, 6.0, 4.3, 0.3, tx, 3.0, fz + 0.55);
      pushBox(M.glassDark, 3.8, 3.4, 0.14, tx, 2.75, fz + 0.73);
      pushBox(M.white, 0.12, 3.4, 0.16, tx, 2.75, fz + 0.76);
      pushBox(M.white, 4.0, 0.14, 0.18, tx, 4.15, fz + 0.74);
      pushBox(M.white, 3.8, 0.14, 0.18, tx, 1.85, fz + 0.74);
      addColumns([tx - 3.7, tx - 2.1, tx + 2.1, tx + 3.7], fz + 3.25, 0, 4.85, 0.66, M.white);
      pushBox(M.white, 9.0, 0.42, 3.9, tx, 5.02, fz + 2.05);
      pushBox(M.terracotta, 9.3, 0.22, 4.15, tx, 5.34, fz + 2.05);
      pushBox(M.white, 0.16, 0.16, 3.8, tx, 4.55, fz + 2.05);
      /* rooftop AC units + tilted solar array on the back bar */
      const roofY = top + 0.48;
      pushBox(M.slab, 4.4, 1.6, 3.0, -10.6, roofY + 0.8, -6.8);
      pushBox(M.slab, 3.8, 1.45, 2.8, 10.2, roofY + 0.72, -6.6);
      for (const px of [-12.2, -6.8, 6.4, 11.8]) {
        pushBox(M.solar, 4.4, 0.14, 2.3, px, roofY + 0.55, -7.2, { rx: -0.34, cast: false });
        pushBox(M.steel, 0.14, 0.8, 0.14, px - 1.8, roofY + 0.35, -7.2);
        pushBox(M.steel, 0.14, 0.8, 0.14, px + 1.8, roofY + 0.35, -7.2);
      }
      /* CANTEEN & FOOD COURT in the east notch (terrace, counter, blue awnings, tables) */
      pushGround(M.paver, 6.2, 7.4, 13.35, 0.052, 0.42, 2);
      /* serving counter + shelf along the spine's east wall */
      pushBox(M.wood, 0.9, 1.1, 5.6, 10.72, 0.62, 0.42);
      pushBox(M.white, 1.0, 0.14, 5.9, 10.72, 1.24, 0.42);
      pushBox(M.glassDark, 0.14, 1.5, 4.8, 10.2, 2.25, 0.42);
      pushBox(M.blue, 2.5, 0.14, 6.4, 11.25, 3.3, 0.42, { rz: -0.24 });
      pushBox(M.white, 0.16, 0.2, 6.45, 12.5, 2.98, 0.42);
      addSign('canteen', 5.8, 1.27, 10.22, 8.55, 0.42, HALF_PI);
      addSign('snackbell', 3.4, 0.85, 10.24, 2.75, 0.42, HALF_PI);
      /* front-facade canteen banner visible from the garden side */
      pushBox(M.terracotta, 6.8, 2.2, 0.2, 12.6, 8.1, fz + 0.14);
      addSign('canteen', 6.0, 1.31, 12.6, 8.1, fz + 0.26, 0);
      /* outdoor tables + umbrellas in the terrace */
      for (const t of [[13.2, -2.0], [13.4, 0.45], [13.2, 2.9]]) {
        pushGeo(M.white, new THREE.CylinderGeometry(0.62, 0.62, 0.09, 12), t[0], 1.12, t[1]);
        pushBox(M.steel, 0.16, 1.08, 0.16, t[0], 0.54, t[1]);
        for (let k = 0; k < 3; k++) {
          const a = k * 2.094 + 0.5;
          pushBox(M.blue, 0.5, 0.34, 0.44, t[0] + Math.cos(a) * 0.95, 0.4, t[1] + Math.sin(a) * 0.95, { ry: -a + HALF_PI });
          pushBox(M.steel, 0.36, 0.38, 0.36, t[0] + Math.cos(a) * 0.95, 0.19, t[1] + Math.sin(a) * 0.95);
        }
      }
      for (const u of [[13.3, -2.0], [13.3, 2.9]]) {
        pushBox(M.steel, 0.1, 2.5, 0.1, u[0], 1.25, u[1]);
        pushGeo(M.blue, new THREE.ConeGeometry(1.5, 0.7, 10), u[0], 2.74, u[1], { cast: true });
        pushGeo(M.white, new THREE.ConeGeometry(1.05, 0.5, 10), u[0], 2.82, u[1], { cast: false });
      }
      /* small juice kiosk at the north end of the terrace */
      pushBox(M.cream, 1.0, 2.4, 1.7, 15.7, 1.2, -2.4);
      pushBox(M.yellow, 1.6, 0.14, 2.2, 15.6, 2.55, -2.4, { rz: -0.18 });
      pushBox(M.glassDark, 0.12, 1.0, 1.2, 15.18, 1.75, -2.4);
      pushBox(M.wood, 0.7, 0.14, 1.7, 15.15, 1.05, -2.4);
    });
  })();

  /* ---------- RAMAIAH AUDITORIUM (OSM 1051811313) ---------- */
  (function buildAuditorium() {
    const b = B.auditorium;
    withPlanXform(b, () => {
      const w = b.w, d = b.d, h = 8.6, fz = d / 2;
      addBuilding(0, 0, w, d, h, M.auditorium, TILES.auditorium, { baseH: 0.8, parapetMat: M.cream });
      /* sweeping white curved roof */
      const roofGeo = new THREE.CylinderGeometry(4.55, 4.55, 15.4, 20, 1, false, 0, Math.PI);
      roofGeo.rotateZ(HALF_PI);
      roofGeo.scale(1, 0.62, 1.04);
      pushGeo(M.roofWhite, roofGeo, 0, 11.05, 0, { cast: true });
      pushBox(M.cream, 14.5, 0.45, 8.5, 0, 10.22, 0);
      /* wide white/black steps */
      addSteps(0, fz + 0.55, 11.4, 5, M.white, 0.48, 0.22);
      for (let i = 0; i < 5; i++) {
        pushBox(M.dark, 11.7, 0.05, 0.14, 0, 0.22 + (4 - i) * 0.22 + 0.11, fz + 0.55 + i * 0.48 + 0.18, { cast: false });
      }
      /* wooden double doors + canopy */
      pushBox(M.wood, 3.8, 3.8, 0.25, 0, 2.72, fz + 0.12);
      pushBox(M.wood, 4.1, 0.26, 0.38, 0, 4.72, fz + 0.2);
      pushBox(M.dark, 0.1, 3.6, 0.3, 0, 2.72, fz + 0.16);
      pushBox(M.white, 9.2, 0.38, 2.8, 0, 5.9, fz + 1.9);
      addColumns([-4.0, 4.0], fz + 3.0, 0.9, 4.5, 0.64, M.white);
      /* RAMAIAH AUDITORIUM lettering + circular crest medallions on the facade */
      addSign('auditorium', 8.4, 1.84, 0, 7.55, fz + 0.44, 0);
      addSign('gateCrest', 1.7, 1.7, -5.15, 7.75, fz + 0.44, 0, { circle: true });
      addSign('gateCrest', 1.7, 1.7, 5.15, 7.75, fz + 0.44, 0, { circle: true });
      for (let fx = -5.4; fx <= 5.5; fx += 2.15) pushBox(M.white, 0.34, 8.2, 0.42, fx, 5.1, fz - 0.08);
      pushBox(M.cream, 13.7, 0.36, 0.7, 0, 9.42, fz + 0.02);
    });
  })();

  /* ---------- HOSTELS + RESIDENTIAL + SMALL BLOCKS ---------- */
  function buildHostel(b, signKey, opts) {
    opts = opts || {};
    withPlanXform(b, () => {
      const w = b.w, d = b.d, h = opts.h || 13.6, fz = d / 2;
      const floors = opts.floors || [4.55, 7.95, 11.35];
      const top = addBuilding(0, 0, w, d, h, M.hostel, TILES.hostel, { parapetMat: M.white });
      /* plain cream facades: horizontal floor bands only (no balconies) */
      for (const py of floors) pushBox(M.cream, w + 0.28, 0.22, d + 0.28, 0, py, 0);
      pushBox(M.cream, w + 0.34, 0.24, d + 0.34, 0, 1.72, 0);
      /* mustard full-height entrance portal with 3 dark glazing strips + top band */
      const pw = Math.min(5.6, w * 0.34), ph = h - 0.05;
      pushBox(M.yellow, pw, ph, 0.46, 0, 1 + ph / 2, fz + 0.18);
      pushBox(M.yellow, pw + 0.36, 0.52, 0.64, 0, 1 + h + 0.08, fz + 0.22);
      pushBox(M.cream, pw + 0.5, 0.18, 0.74, 0, 1 + h + 0.43, fz + 0.22);
      const stripW = pw * 0.2, stripH = h - 4.4;
      for (const sx of [-pw * 0.29, 0, pw * 0.29]) {
        pushBox(M.glassDark, stripW, stripH, 0.12, sx, 2.55 + stripH / 2, fz + 0.44);
        pushBox(M.white, stripW + 0.14, 0.12, 0.16, sx, 2.55 + stripH + 0.08, fz + 0.45);
      }
      pushBox(M.glassDark, pw * 0.62, 2.6, 0.14, 0, 2.25, fz + 0.44);
      pushBox(M.white, 0.12, 2.6, 0.18, 0, 2.25, fz + 0.46);
      addSteps(0, fz + 0.5, pw * 0.8, 2, M.stone, 0.42, 0.18);
      /* roof: white cylindrical tanks + stair-head (no solar) */
      const nT = Math.max(1, Math.round(w / 9));
      for (let i = 0; i < nT; i++) {
        const dx = nT === 1 ? 0 : -w * 0.24 + i * (w * 0.48 / (nT - 1));
        pushGeo(M.white, new THREE.CylinderGeometry(0.84, 0.84, 1.75, 14), dx, top + 1.42, -d * 0.2);
        pushGeo(M.cream, new THREE.CylinderGeometry(0.88, 0.88, 0.16, 14), dx, top + 2.34, -d * 0.2);
        pushBox(M.cream, 1.3, 0.5, 1.3, dx, top + 0.52, -d * 0.2);
      }
      const shx = -w * 0.27;
      pushBox(M.white, 3.2, 2.1, 3.0, shx, top + 1.32, d * 0.18);
      pushBox(M.cream, 3.55, 0.24, 3.35, shx, top + 2.5, d * 0.18);
      pushBox(M.glassDark, 0.9, 1.9, 0.1, shx, top + 1.2, d * 0.18 + 1.55);
      if (signKey) {
        const sw = Math.min(8.2, w - 0.3), sh = Math.min(1.8, sw * 112 / 512);
        pushBox(M.cream, sw + 0.4, sh + 0.35, 0.36, 0, top + 1.45, fz + 0.42);
        addSign(signKey, sw, sh, 0, top + 1.45, fz + 0.62, 0);
      }
      if (opts.mess) {
        /* plain white mess hall on the east side with steel dining tables outside */
        const mx = (w / 2 + 2.5), mz = -0.4, mw = 4.2, md = 4.9, mh = 4.0;
        const mtop = addBuilding(mx, mz, mw, md, mh, M.white, [4.2, 3.6], { parapetMat: M.cream });
        pushBox(M.glassDark, 0.14, 1.5, 2.6, mx - mw / 2 - 0.06, 2.6, mz);
        pushBox(M.glassDark, 1.9, 1.3, 0.12, mx, 2.6, mz + md / 2 + 0.06);
        addSign('mess', 2.6, 0.55, mx, mtop + 0.9, mz + md / 2 + 0.42, 0);
        addSteps(mx, mz + md / 2 + 0.25, 3.2, 2, M.stone, 0.42, 0.2);
        for (let k = 0; k < 3; k++) {
          const tx = mx + 0.4, tz = mz - md / 2 - 1.3 - k * 1.8;
          pushBox(M.steel, 1.5, 0.08, 0.82, tx, 0.82, tz);
          for (const lx of [-0.62, 0.62]) for (const lz of [-0.3, 0.3]) pushBox(M.steel, 0.08, 0.8, 0.08, tx + lx, 0.4, tz + lz);
          pushBox(M.steel, 0.36, 0.06, 1.5, tx + 0.95, 0.44, tz);
          pushBox(M.steel, 0.36, 0.06, 1.5, tx - 0.95, 0.44, tz);
        }
      }
    });
  }
  buildHostel(B.boyshostel, 'boyshostel', { mess: true });
  buildHostel(B.girlshostel, 'girlshostel', { h: 17.0, floors: [4.55, 7.95, 11.35, 14.75] });
  buildHostel(B.externalResidential, null, { h: 13.2 });

  (function buildSmallBlocks() {
    withPlanXform(B.generatorRoom, () => {
      const w = B.generatorRoom.w * 0.66, d = B.generatorRoom.d * 0.7;
      addBuilding(0, 0, w, d, 3.4, M.cream, TILES.hostel, { baseH: 0.3, parapetMat: M.white });
      pushBox(M.slab, 2.6, 1.4, 2.0, w * 0.2, 4.2, 0);
      pushBox(M.steel, 0.7, 2.4, 0.7, -w * 0.24, 4.6, d * 0.15);
    });
    withPlanXform(B.feesBlock, () => {
      addBuilding(0, 0, B.feesBlock.w, B.feesBlock.d, 6.2, M.block2, TILES.block2, { parapetMat: M.white });
      addSteps(0, B.feesBlock.d / 2 + 0.35, 4.0, 2, M.stone, 0.42, 0.2);
    });
    withPlanXform(B.serviceQuarters, () => {
      addBuilding(-3.5, -2.0, 12.6, 5.8, 7.2, M.hostel, TILES.hostel, { parapetMat: M.white });
      addBuilding(4.6, 3.0, 8.6, 5.2, 7.2, M.hostel, TILES.hostel, { parapetMat: M.white });
    });
    /* small low service sheds beside the OSM library/cafeteria POIs (inside Sathyam block footprint) */
  })();

  /* ---------- LABS CLUSTER · BLOCK 3 & MIC (OSM 1051811318–1322) ---------- */
  (function buildLabs() {
    const heights = { mechanical: 9.4, workshop: 7.4, chemistry: 10.4, block3Main: 15.2, block3Annex: 10.2 };
    for (const lab of B.labs) {
      withPlanXform(lab, () => {
        const w = lab.w, d = lab.d, h = heights[lab.key] || 10;
        const top = addBuilding(0, 0, w, d, h, M.block3, TILES.block3, { parapetMat: M.white });
        pushBox(M.blue, w + 0.4, 0.42, d + 0.4, 0, 1 + h * 0.72, 0);
        pushBox(M.white, w + 0.46, 0.3, d + 0.46, 0, 1 + h * 0.4, 0);
        pushBox(M.slab, Math.min(5.2, w * 0.34), 1.3, Math.min(3.4, d * 0.5), w * 0.16, top + 1.0, -d * 0.1);
        if (lab.key === 'block3Main') {
          /* signs face the parking / avenue side (local −z) */
          pushBox(M.blue, 6.6, 0.42, 2.2, 0, 5.0, -d / 2 - 1.0);
          addColumns([-2.9, 2.9], -d / 2 - 1.6, 1.0, 3.9, 0.6, M.white);
          for (let i = 0; i < 3; i++) pushBox(M.stone, 7.0, 0.2, 0.48, 0, 0.1 + (2 - i) * 0.2, -d / 2 - 1.1 - i * 0.46);
          addSign('block3', 7.4, 1.39, 0, 12.6, -d / 2 - 0.48, Math.PI);
          addSign('mic', 7.4, 1.85, 0, 10.0, -d / 2 - 0.48, Math.PI);
          pushBox(M.steel, 1.0, 2.4, 1.0, w * 0.32, top + 1.55, d * 0.12);
        }
        if (lab.key === 'mechanical') {
          addSign('mic', 6.2, 1.55, 0, 6.6, -d / 2 - 0.42, Math.PI);
        }
      });
    }
  })();

  /* ---------- PARKING YARD (OSM 1051811317) ----------
     Light stone/asphalt surface with white kerbs, crisp bay lines, three planted
     islands down the centre line and refined cars (white/silver fleet accents). */
  (function buildParking() {
    const b = B.parking;
    withPlanXform(b, () => {
      const w = b.w, d = b.d;
      pushGround(M.stone, w - 0.8, d - 0.8, 0, 0.039, 0, 5.5, 5.5);
      /* white boundary kerbs */
      pushBox(M.white, w, 0.3, 0.4, 0, 0.15, -d / 2 + 0.42);
      pushBox(M.white, w, 0.3, 0.4, 0, 0.15, d / 2 - 0.42);
      pushBox(M.white, 0.4, 0.3, d, -w / 2 + 0.42, 0.15, 0);
      pushBox(M.white, 0.4, 0.3, d, w / 2 - 0.42, 0.15, 0);
      /* bay dividers + parked cars */
      const rows = [-8.6, -0.3, 8.0];
      const carCols = [M.white, M.steel, M.white, M.cream, M.dark, M.blue, M.white, M.steel, M.gateRed, M.cream, M.steel, M.white];
      let ci = 0;
      function car(cx, cz) {
        withXform(cx, cz, HALF_PI, () => {
          const col = carCols[ci++ % carCols.length];
          /* body, hood/trunk shoulders, cabin glasshouse, bumpers and wheels */
          pushBox(col, 4.15, 0.5, 1.7, 0, 0.66, 0);
          pushBox(col, 4.05, 0.2, 1.76, 0, 0.95, 0);
          pushBox(col, 2.2, 0.5, 1.54, -0.12, 1.28, 0);
          pushBox(M.glassDark, 2.26, 0.34, 1.58, -0.12, 1.3, 0);
          pushBox(col, 2.16, 0.08, 1.5, -0.12, 1.56, 0);
          pushBox(M.dark, 0.16, 0.34, 1.74, 2.04, 0.58, 0);
          pushBox(M.dark, 0.16, 0.34, 1.74, -2.04, 0.58, 0);
          pushBox(M.lamp, 0.06, 0.16, 0.34, 2.08, 0.78, -0.52, { cast: false });
          pushBox(M.lamp, 0.06, 0.16, 0.34, 2.08, 0.78, 0.52, { cast: false });
          pushBox(M.gateRed, 0.06, 0.15, 0.3, -2.08, 0.8, -0.52, { cast: false });
          pushBox(M.gateRed, 0.06, 0.15, 0.3, -2.08, 0.8, 0.52, { cast: false });
          for (const wx of [-1.28, 1.28]) for (const wz of [-0.86, 0.86]) {
            pushGeo(M.dark, new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), wx, 0.34, wz, { rx: HALF_PI });
            pushGeo(M.steel, new THREE.CylinderGeometry(0.14, 0.14, 0.235, 8), wx, 0.34, wz, { rx: HALF_PI, cast: false });
          }
        });
      }
      for (let r = 0; r < rows.length; r++) {
        const rz = rows[r];
        for (let i = 0; i <= 6; i++) {
          pushBox(M.white, 0.12, 0.02, 5.2, -w / 2 + 3.4 + i * 4.7, 0.051, rz, { cast: false });
        }
        /* planted centre island: cream kerb, soil bed, clipped hedge and a small canopy tree */
        pushBox(M.white, 1.5, 0.26, 4.6, 0, 0.15, rz);
        pushBox(M.cream, 1.34, 0.3, 4.44, 0, 0.17, rz);
        pushBox(M.earth, 1.0, 0.32, 4.1, 0, 0.19, rz, { cast: false });
        pushBox(M.hedge, 0.84, 0.46, 3.8, 0, 0.56, rz);
        pushBox(M.hedge, 0.84, 0.34, 0.6, 0, 0.5, rz - 2.05);
        pushBox(M.hedge, 0.84, 0.34, 0.6, 0, 0.5, rz + 2.05);
        const tw = xfPoint(b.c[0], b.c[1], b.ry, 0, rz);
        layoutTrees.push({ x: tw[0], z: tw[1], h: rr(4.2, 5.2), r: rr(1.65, 2.1), tone: r, variant: r % 2 });
        for (let k = 0; k < 6; k++) {
          if ((k + r * 2) % 5 === 3) continue;   /* a few empty bays */
          car(-w / 2 + 3.4 + 2.35 + k * 4.7, rz);
        }
      }
    });
  })();

  /* ---------- I ❤ ACE LAWN (left of the entry road, just inside the gate) ---------- */
  const LOVE = { x: -1.44, z: 48.83, ry: 0.949 };
  (function buildILoveACE() {
    withXform(LOVE.x, LOVE.z, LOVE.ry, () => {
      pushGround(M.lawn, 9.0, 7.0, 0, 0.04, 0, 5, 5);
      /* low hedge borders (sides + back) and front kerb */
      pushBox(M.hedge, 9.4, 0.58, 0.62, 0, 0.32, -3.35);
      pushBox(M.hedge, 0.62, 0.58, 6.8, -4.5, 0.32, 0);
      pushBox(M.hedge, 0.62, 0.58, 6.8, 4.5, 0.32, 0);
      pushBox(M.white, 9.0, 0.2, 0.3, 0, 0.1, 3.42);
      addSign('iloveace', 8.0, 2.67, 0, 2.02, 0.82, 0);
      /* low dark rail under the chrome letters */
      pushBox(M.dark, 8.2, 0.2, 0.2, 0, 0.82, 0.82);
      for (const lx of [-3.3, 3.3]) pushBox(M.dark, 0.22, 0.76, 0.22, lx, 0.38, 0.82);
      /* pots with clipped shrubs flanking the lawn */
      for (const p of [[-4.9, 3.1], [4.9, 3.1], [-4.9, -3.3], [4.9, -3.3]]) {
        pushGeo(M.cream, new THREE.CylinderGeometry(0.55, 0.44, 0.62, 10), p[0], 0.31, p[1]);
        pushGeo(M.hedge, new THREE.SphereGeometry(0.48, 7, 5), p[0], 0.88, p[1]);
      }
    });
    excl(LOVE.x, LOVE.z, 9.0, 7.0, LOVE.ry, 0.8);
  })();

  /* ---------- BUS BAY (right of the entry road, inside the gate) ---------- */
  const BUSB = { x: 18.2, z: 61.0, ry: 0.949 };
  (function buildBusBay() {
    function addBus(cx, cz, ry, len, colorMat, isService) {
      withXform(cx, cz, ry, () => {
        const wid = 2.5;
        pushBox(colorMat, len, 1.55, wid, 0, 1.3, 0);
        pushBox(colorMat, len, 1.0, wid, 0, 2.5, 0);
        pushBox(M.dark, len * 0.86, 0.68, wid + 0.05, 0, 2.52, 0);
        pushBox(M.glassDark, len * 0.82, 0.54, wid + 0.1, 0, 2.52, 0);
        const bays = isService ? 2 : 4;
        for (let i = -bays; i <= bays; i++) pushBox(M.dark, 0.12, 0.62, wid + 0.13, i * len * 0.82 / (bays * 2 + 1), 2.52, 0);
        pushBox(M.white, len + 0.12, 0.3, wid + 0.04, 0, 3.08, 0);
        pushBox(M.dark, len + 0.14, 0.34, wid + 0.06, 0, 0.5, 0);
        pushBox(M.dark, 0.14, 1.25, wid * 0.92, len / 2 + 0.02, 2.2, 0);
        pushBox(M.glassDark, 0.08, 1.02, wid * 0.78, len / 2 + 0.09, 2.24, 0);
        pushBox(M.dark, 0.16, 0.42, wid * 0.96, len / 2 + 0.02, 0.62, 0);
        for (const hz of [-wid * 0.33, wid * 0.33]) pushBox(M.lamp, 0.08, 0.28, 0.34, len / 2 + 0.11, 1.16, hz);
        for (const hz of [-wid * 0.34, wid * 0.34]) pushBox(M.gateRed, 0.08, 0.28, 0.28, -len / 2 - 0.05, 1.3, hz);
        if (isService) {
          pushBox(M.blue, len + 0.02, 0.2, wid + 0.07, 0, 1.62, 0);
          pushBox(M.white, len * 0.5, 0.5, wid * 0.8, -len * 0.2, 3.4, 0);
        } else {
          pushBox(M.dark, 0.12, 0.16, wid * 0.9, 0, 1.84, 0);
          pushBox(M.slab, len * 0.3, 0.2, wid * 0.64, -len * 0.1, 3.32, 0);
        }
        for (const wx of [-len * 0.31, len * 0.31]) for (const wz of [-wid / 2 - 0.05, wid / 2 + 0.05]) {
          pushGeo(M.dark, new THREE.CylinderGeometry(0.5, 0.5, 0.32, 12), wx, 0.5, wz, { rx: HALF_PI });
        }
      });
    }
    withXform(BUSB.x, BUSB.z, BUSB.ry, () => {
      pushGround(M.road, 17.0, 12.2, 0, 0.044, 0, 8);
      pushBox(M.cream, 17.2, 0.34, 0.36, 0, 0.17, 6.0);
      pushBox(M.cream, 17.2, 0.34, 0.36, 0, 0.17, -6.0);
      /* low canopy + bus bay sign facing the entry road */
      pushBox(M.steel, 0.18, 3.5, 0.18, -5.0, 1.75, -6.2);
      pushBox(M.steel, 0.18, 3.5, 0.18, 5.0, 1.75, -6.2);
      pushBox(M.blue, 10.6, 0.28, 0.24, 0, 3.62, -6.2);
      addSign('busbay', 5.4, 1.35, 0, 3.9, -6.3, Math.PI);
      addBus(1.2, -2.75, 0, 8.6, M.busYellow, false);
      addBus(1.2, 2.75, 0, 8.6, M.busYellow, false);
      addBus(-5.0, 0, 0, 5.2, M.white, true);
    });
    excl(BUSB.x, BUSB.z, 17.0, 12.2, BUSB.ry, 1.0);
  })();

  /* ---------- SPORTS & GAMES ZONE (OSM courts + fields around the west wall) ---------- */
  (function buildSports() {
    /* --- basketball court inside the wall (OSM 1051811308) --- */
    (function basketball() {
      const b = P.sports.basketball;
      withPlanXform(b, () => {
        const w = b.w, d = b.d;
        pushGround(M.earth, w + 5.4, d + 4.6, 0, 0.05, 0, 5);
        pushGround(M.court, w, d, 0, 0.075, 0, w, d);
        const x1 = -w / 2 - 0.9, x2 = w / 2 + 0.9, z1 = -d / 2 - 0.9, z2 = d / 2 + 0.9, fh = 2.7;
        pushPanel(M.fence, x2 - x1, fh, 0, fh / 2 + 0.05, z2, 0, 0.8, 0.8);
        pushPanel(M.fence, x2 - x1, fh, 0, fh / 2 + 0.05, z1, Math.PI, 0.8, 0.8);
        pushPanel(M.fence, z2 - z1, fh, x1, fh / 2 + 0.05, 0, -HALF_PI, 0.8, 0.8);
        pushPanel(M.fence, z2 - z1, fh, x2, fh / 2 + 0.05, 0, HALF_PI, 0.8, 0.8);
        for (const px of [x1, 0, x2]) for (const pz of [z1, z2]) pushBox(M.hedge, 0.2, fh + 0.2, 0.2, px, (fh + 0.2) / 2, pz);
        for (const pz of [0]) for (const px of [x1, x2]) pushBox(M.hedge, 0.2, fh + 0.2, 0.2, px, (fh + 0.2) / 2, pz);
        pushBox(M.hedge, x2 - x1 + 0.3, 0.12, 0.12, 0, fh + 0.12, z2);
        pushBox(M.hedge, x2 - x1 + 0.3, 0.12, 0.12, 0, fh + 0.12, z1);
        pushBox(M.hedge, 0.12, 0.12, z2 - z1 + 0.3, x1, fh + 0.12, 0);
        pushBox(M.hedge, 0.12, 0.12, z2 - z1 + 0.3, x2, fh + 0.12, 0);
        for (const side of [-1, 1]) {
          const px = side * (w / 2 - 0.6);
          pushBox(M.steel, 0.18, 3.6, 0.18, px, 1.8, 0);
          for (let k = 0; k < 4; k++) pushBox(k % 2 ? M.dark : M.busYellow, 0.5, 0.44, 0.56, px, 0.3 + k * 0.46, 0);
          pushBox(M.steel, 0.72, 0.12, 0.14, px, 3.42, 0);
          pushBox(M.white, 0.14, 1.05, 1.75, side * (w / 2 - 1.15), 3.25, 0);
          pushBox(M.gateRed, 0.06, 0.62, 0.64, side * (w / 2 - 1.22), 3.25, 0, { cast: false });
          pushGeo(M.gateRed, new THREE.TorusGeometry(0.34, 0.055, 6, 14), side * (w / 2 - 1.62), 2.98, 0, { rx: HALF_PI });
        }
      });
    })();

    /* --- cricket practice ground near the gate-left (OSM 1051811309) --- */
    (function cricketNearGate() {
      const b = P.sports.cricketNearGate;
      withPlanXform(b, () => {
        pushGround(M.earth, 18, 9.4, 0, 0.048, 0, 5);
        /* grey matting strip laid over the red-earth pitch */
        pushBox(M.roof, 11.5, 0.04, 2.2, 0, 0.072, -0.6);
        for (const px of [-4.7, 4.7]) pushBox(M.white, 0.12, 0.02, 2.2, px, 0.102, -0.6, { cast: false });
        for (const px of [-5.5, 5.5]) for (const pz of [-0.92, -0.6, -0.28]) {
          pushBox(M.wood, 0.07, 0.72, 0.07, px, 0.44, pz);
        }
        /* practice net cage along the north edge */
        const nx1 = -4.8, nx2 = 4.8, nz = 3.35, nh = 2.35;
        for (const px of [nx1, 0, nx2]) for (const pz of [nz - 1.0, nz + 1.0]) pushBox(M.gymGreen, 0.14, nh, 0.14, px, nh / 2 + 0.05, pz);
        pushBox(M.gymGreen, nx2 - nx1 + 0.14, 0.12, 0.12, 0, nh, nz - 1.0);
        pushBox(M.gymGreen, nx2 - nx1 + 0.14, 0.12, 0.12, 0, nh, nz + 1.0);
        pushPanel(M.fence, nx2 - nx1, 2.0, 0, nh / 2 + 0.03, nz, 0, 0.8, 0.8);
        pushPanel(M.fence, nx2 - nx1, 2.0, 0, nh / 2 + 0.03, nz + 1.0, 0, 0.8, 0.8);
        pushPanel(M.fence, nx2 - nx1, 2.0, 0, nh / 2 + 0.03, nz - 1.0, 0, 0.8, 0.8);
        pushPanel(M.fence, nx2 - nx1, 2.0, 0, nh + 0.02, nz, 0, 0.8, 0.8, { rx: -HALF_PI });
        pushGround(M.clay, 9.6, 2.4, 0, 0.06, nz, 4);
      });
    })();

    /* --- west cluster outside the wall: badminton, volleyball, sand pit, long jump --- */
    (function badminton() {
      const b = P.sports.badminton;
      withPlanXform(b, () => {
        pushGround(M.badminton, b.w, b.d, 0, 0.072, 0, b.w, b.d);
        for (const sx of [-b.w / 2 + 0.15, b.w / 2 - 0.15]) pushBox(M.steel, 0.09, 1.55, 0.09, sx, 0.805, 0);
        netPanel(b.w - 0.3, 0.78, 0, 1.17, 0, 0);
        pushBox(M.white, b.w - 0.2, 0.07, 0.05, 0, 1.57, 0, { cast: false });
      });
    })();
    (function volleyball() {
      const b = P.sports.volleyball;
      withPlanXform(b, () => {
        pushGround(M.sand, b.w + 2.6, b.d + 2.6, 0, 0.056, 0, 3);
        pushGround(M.volley, b.w, b.d, 0, 0.068, 0, b.w, b.d);
        pushBox(M.white, 0.14, 2.7, 0.14, -b.w / 2 + 0.4, 1.35, 0);
        pushBox(M.white, 0.14, 2.7, 0.14, b.w / 2 - 0.4, 1.35, 0);
        netPanel(b.w - 0.9, 0.95, 0, 2.05, 0, 0);
        pushBox(M.white, b.w - 0.85, 0.09, 0.07, 0, 2.55, 0);
        pushBox(M.gateRed, 0.06, 2.5, 0.06, -b.w / 2 + 0.36, 1.25, 0);
        pushBox(M.gateRed, 0.06, 2.5, 0.06, b.w / 2 - 0.36, 1.25, 0);
      });
    })();
    (function sandPit() {
      const b = P.sports.sandPit;
      withPlanXform(b, () => {
        pushGround(M.sand, b.w, b.d, 0, 0.06, 0, 2);
        for (const s of [-1, 1]) {
          pushBox(M.cream, b.w + 0.3, 0.18, 0.22, 0, 0.09, s * (b.d / 2 + 0.1));
          pushBox(M.cream, 0.22, 0.18, b.d, s * (b.w / 2 + 0.1), 0.09, 0);
        }
      });
    })();
    (function longJump() {
      const b = P.sports.longJump;
      withPlanXform(b, () => {
        pushGround(M.sand, b.w, b.d, 0, 0.06, 0, 2);
        pushBox(M.white, b.w + 0.3, 0.16, 0.2, 0, 0.08, -b.d / 2 - 0.08);
        pushBox(M.white, b.w + 0.3, 0.16, 0.2, 0, 0.08, b.d / 2 + 0.08);
        pushBox(M.white, 0.2, 0.16, b.d, -b.w / 2 - 0.08, 0.08, 0);
        pushBox(M.white, 0.2, 0.16, b.d, b.w / 2 + 0.08, 0.08, 0);
        pushGround(M.clay, 1.3, 7.2, 0, 0.058, b.d / 2 + 3.7, 4);
        pushBox(M.white, 1.34, 0.03, 0.22, 0, 0.066, b.d / 2 + 0.35);
      });
    })();

    /* --- cricket + football fields (OSM 1051811330 / 1051811331) --- */
    (function cricketField() {
      const b = P.sports.cricketField;
      withPlanXform(b, () => {
        const w = b.w, d = b.d;
        pushGround(M.field, w, d, 0, 0.046, 0, 7, 7);
        /* boundary rope + inner ring */
        for (const s of [-1, 1]) {
          pushBox(M.white, w - 0.5, 0.02, 0.14, 0, 0.054, s * (d / 2 - 0.6), { cast: false });
          pushBox(M.white, 0.14, 0.02, d - 1.2, s * (w / 2 - 0.7), 0.054, 0, { cast: false });
        }
        pushGround(M.sand, 10.5, 2.5, 0, 0.06, 0, 5);
        for (const px of [-4.6, 4.6]) pushBox(M.white, 0.12, 0.02, 2.5, px, 0.072, 0, { cast: false });
        for (const px of [-5.4, 5.4]) for (const pz of [-0.9, 0, 0.9]) pushBox(M.wood, 0.07, 0.72, 0.07, px, 0.43, pz);
        pushGeo(M.white, new THREE.RingGeometry(6.4, 6.52, 36).rotateX(-HALF_PI), 0, 0.06, 0, { cast: false });
      });
    })();
    (function footballField() {
      const b = P.sports.footballField;
      withPlanXform(b, () => {
        const w = b.w, d = b.d;
        pushGround(M.field, w, d, 0, 0.046, 0, 7, 7);
        for (const s of [-1, 1]) {
          pushBox(M.white, w, 0.02, 0.14, 0, 0.054, s * (d / 2 - 0.45), { cast: false });
          pushBox(M.white, 0.14, 0.02, d, s * (w / 2 - 0.45), 0.054, 0, { cast: false });
        }
        pushBox(M.white, 0.12, 0.02, d - 0.9, 0, 0.054, 0, { cast: false });
        pushGeo(M.white, new THREE.RingGeometry(1.35, 1.47, 28).rotateX(-HALF_PI), 0, 0.056, 0, { cast: false });
        for (const sx of [-1, 1]) {
          const gx = sx * (w / 2 - 0.45);
          for (const gz of [-1.25, 1.25]) pushBox(M.white, 0.14, 1.7, 0.14, gx, 0.9, gz);
          pushBox(M.white, 0.14, 0.14, 2.6, gx, 1.72, 0);
          pushBox(M.white, 0.02, 0.95, 2.6, gx - sx * 0.15, 1.05, 0, { cast: false });
        }
      });
    })();

    /* --- open gym + parallel bars + floodlights --- */
    withXform(-73.0, -7.5, 2.478, () => {
      const gx = 0, gy = 0;
      for (const px of [gx - 2.2, gx + 2.2]) {
        for (const pz of [gy - 1.5, gy + 1.5]) pushBox(M.gymGreen, 0.16, 2.7, 0.16, px, 1.35, pz);
        pushBox(M.busYellow, 0.14, 0.14, 3.3, px, 2.66, gy);
        pushBox(M.busYellow, 0.12, 0.12, 3.0, px, 2.0, gy);
        pushBox(M.gymGreen, 0.12, 0.12, 2.4, px, 1.7, gy);
        pushBox(M.busYellow, 0.12, 0.12, 3.0, px, 1.35, gy);
      }
      pushBox(M.busYellow, 4.6, 0.14, 0.14, gx, 2.66, gy - 1.5);
      pushBox(M.busYellow, 4.6, 0.14, 0.14, gx, 2.66, gy + 1.5);
      const sx2 = 0, sz2 = -5.2;
      for (const pz of [sz2 - 1.3, sz2 + 1.3]) {
        pushBox(M.gymGreen, 0.16, 2.3, 0.16, sx2 - 1.1, 1.15, pz);
        pushBox(M.gymGreen, 0.16, 2.3, 0.16, sx2 + 1.1, 1.15, pz);
        pushBox(M.busYellow, 2.5, 0.13, 0.13, sx2, 2.3, pz);
      }
    });
    for (const f of [[-27.5, -47.0, 0.8], [-66.5, -8.5, -0.8], [-48.0, -11.0, 0.4]]) {
      pushBox(M.steel, 0.22, 10.4, 0.22, f[0], 5.2, f[1]);
      pushBox(M.steel, 3.2, 0.22, 0.22, f[0], 10.2, f[1], { ry: f[2] });
      for (let i = -1; i <= 1; i++) pushBox(M.lamp, 0.7, 0.34, 0.8, f[0] + Math.cos(f[2]) * i * 1.1, 10.0, f[1] - Math.sin(f[2]) * i * 1.1);
    }
    /* exclusion rectangles for trees */
    excl(P.sports.basketball.c[0], P.sports.basketball.c[1], 19, 13, P.sports.basketball.ry, 1);
    excl(P.sports.cricketNearGate.c[0], P.sports.cricketNearGate.c[1], 21, 12, P.sports.cricketNearGate.ry, 1);
    for (const k of ['badminton', 'volleyball', 'sandPit', 'longJump', 'cricketField', 'footballField']) {
      const s = P.sports[k];
      excl(s.c[0], s.c[1], s.w, s.d, s.ry, 1.2);
    }
    excl(-73.0, -7.5, 12, 12, 2.478, 1);
  })();

  /* ---------- CENTRAL GARDEN (OSM 1051811310) ----------
     Laid out from the official-tour aerial shot and aerial garden reference onto the
     OSM garden frame: salmon meander walk, 13 planter discs, spine, circular garden
     with a white-flowered bed, pink-paver ring + fan-palm circle, right-hand walk with
     brick plazas, the arch-shaped loop in the lower lawn, white concrete path edging
     and a dense perimeter tree belt — all fitted inside the surveyed polygon. */
  const flowerAnchors = [];
  const palmSpots = [];
  (function buildGarden() {
    const g = B.garden;
    withPlanXform(g, (T) => {
      const toW = (lx, lz) => [T.x + lx * T.c + lz * T.s, T.z - lx * T.s + lz * T.c];
      const pathSegs = [];
      const addPad = (px, pz, r, y) => {
        const gg = new THREE.CircleGeometry(r, 22); gg.rotateX(-HALF_PI);
        pushGeo(M.white, gg, px, y, pz, { cast: false, receive: true });
      };
      const addPlaza = (px, pz, w, d, ry, y, tile) => {
        pushGround(M.white, w + 0.34, d + 0.34, px, y - 0.007, pz, 2.4, 2.4, ry);
        pushGround(M.gardenBrick, w, d, px, y, pz, tile || 2.2, tile || 2.2, ry);
      };
      const addPath = (pts, w, y, closed, mat, tile, opts) => {
        opts = opts || {};
        const sm = closed ? sampleClosedCurve(pts, 7) : sampleOpenCurve(pts, 8);
        pushRibbon(mat || M.gardenPath, sm, w, y, tile || 2.2, !!closed);
        pathSegs.push({ pts: sm, w });
        /* white concrete edging strips on both sides of every walk */
        if (!opts.noEdge && w >= 1.2) {
          const line = closed ? sm.slice(0, -1) : sm.slice();
          if (closed) line.push(line[0]);
          for (const s of [-1, 1]) pushRoadRibbon(M.white, offsetPolyline(line, s * (w / 2 + 0.085)), 0.17, y - 0.006, M.white, 1);
        }
        return sm;
      };
      const nearPath = (x, z, pad) => {
        for (const s of pathSegs) {
          for (let i = 0; i < s.pts.length - 1; i++) {
            if (distSeg(x, z, s.pts[i][0], s.pts[i][1], s.pts[i + 1][0], s.pts[i + 1][1]) < s.w / 2 + (pad || 0)) return true;
          }
        }
        return false;
      };
      const PLAZAS = [];   /* [x, z, halfW, halfD] kept clear of trees */
      const notePlaza = (px, pz, w, d) => PLAZAS.push([px, pz, w / 2, d / 2]);
      const nearPlaza = (x, z, pad) => {
        for (const q of PLAZAS) if (Math.abs(x - q[0]) < q[2] + pad && Math.abs(z - q[1]) < q[3] + pad) return true;
        return false;
      };

      /* ---- lawn inside the OSM garden polygon ---- */
      pushGround(M.lawn, 45.6, 30.0, 0.15, 0.036, 0, 5, 5);

      /* ---- 1. salmon meander walk: entry → big sweep left → junction ---- */
      addPath([
        [8.6, 13.95], [8.3, 12.9], [7.9, 11.68], [6.51, 10.1], [4.79, 9.08], [2.6, 8.26],
        [0.48, 7.64], [-1.76, 7.38], [-3.71, 7.26], [-5.57, 7.45], [-7.34, 7.94], [-9.08, 8.53],
        [-10.58, 9.9], [-11.85, 11.09], [-13.4, 11.46], [-14.81, 11.01], [-15.93, 9.92],
        [-16.56, 8.44], [-16.71, 6.72], [-16.44, 4.9], [-15.74, 3.22], [-14.69, 1.84],
        [-13.62, 0.57], [-12.85, -0.54]
      ], 1.8, 0.058, false);
      addPad(8.6, 13.95, 1.08, 0.052);

      /* ---- 2. spine, left branch → brick plaza → exit, connector to circular garden ---- */
      addPath([
        [-0.4, -1.87], [-2.05, -1.97], [-3.88, -1.69], [-5.75, -1.5], [-7.61, -1.27],
        [-9.48, -1.04], [-11.38, -0.85], [-12.6, -0.9]
      ], 1.8, 0.060, false);
      addPath([[-12.85, -0.54], [-14.62, -0.2], [-16.02, 0.07], [-18.2, 0.04], [-20.2, 0.12], [-22.62, 0.22]], 1.8, 0.059, false);
      addPath([[-12.6, -0.9], [-12.9, -2.2], [-13.1, -3.68]], 1.5, 0.061, false);
      addPad(-12.85, -0.54, 1.18, 0.052);
      addPad(-0.4, -1.87, 1.02, 0.052);
      addPad(-13.15, -3.72, 1.0, 0.052);

      /* ---- 3. circular garden loop + white-flower bed + white swirl accent ---- */
      addPath([
        [-14.54, -4.42], [-15.52, -6.21], [-16.09, -8.2], [-16.15, -10.43], [-15.47, -12.33],
        [-14.05, -13.82], [-12.25, -14.16], [-10.5, -13.93], [-8.76, -13.3], [-7.63, -12.48],
        [-6.97, -10.58], [-6.87, -8.66], [-7.59, -6.86], [-8.62, -5.65], [-10.17, -4.5],
        [-11.88, -3.78], [-13.34, -3.77]
      ], 1.7, 0.060, true);
      {
        const bx = -11.55, bz = -9.15;
        const bedG = new THREE.CylinderGeometry(1, 1.05, 0.16, 28);
        bedG.scale(3.05, 1, 3.4);
        pushGeo(M.hedge, bedG, bx, 0.085, bz);
        /* ~11 clipped bushes with white blossom clusters */
        const bushPos = [[0, 0]];
        for (let k = 0; k < 10; k++) { const a = k * 0.628 + 0.2; bushPos.push([Math.cos(a) * 2.2, Math.sin(a) * 2.45]); }
        for (const [ox, oz] of bushPos) {
          const br = rr(0.52, 0.76);
          pushGeo(M.hedge, new THREE.SphereGeometry(br, 7, 5), bx + ox, 0.36 + br * 0.35, bz + oz);
          for (let k = 0; k < 4; k++) {
            const a = k * 1.571 + ox;
            pushGeo(M.white, new THREE.SphereGeometry(0.14, 5, 4), bx + ox + Math.cos(a) * br * 0.55, 0.82 + br * 0.3, bz + oz + Math.sin(a) * br * 0.55, { cast: false });
          }
        }
        /* swirl accent in the lawn between loop top and the bed */
        addPath([[-14.3, -4.55], [-13.6, -4.95], [-12.7, -5.25], [-11.8, -5.05], [-11.0, -5.35], [-10.2, -5.7], [-9.2, -5.55], [-8.3, -5.8]], 0.16, 0.070, false, M.white, 1, { noEdge: true });
        addPath([[-13.2, -4.45], [-12.3, -4.35], [-11.6, -4.65], [-11.25, -5.0]], 0.14, 0.070, false, M.white, 1, { noEdge: true });
      }

      /* ---- 4. pink-paver ring garden with 4 white petal arcs + fan-palm ring ---- */
      const RING = [2.2, -2.3];
      pushGeo(M.paver, new THREE.RingGeometry(1.95, 3.05, 44).rotateX(-HALF_PI), RING[0], 0.058, RING[1]);
      pushGeo(M.cream, new THREE.CylinderGeometry(1.94, 2.0, 0.14, 32), RING[0], 0.07, RING[1]);
      pushGeo(M.earth, new THREE.CircleGeometry(1.86, 32).rotateX(-HALF_PI), RING[0], 0.144, RING[1], { cast: false });
      for (let k = 0; k < 4; k++) {
        const a0 = k * HALF_PI + 0.35, pts = [];
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, rad = 0.34 + 1.36 * t, ang = a0 + t * 2.35;
          pts.push([RING[0] + Math.cos(ang) * rad, RING[1] + Math.sin(ang) * rad]);
        }
        pushRibbon(M.white, pts, 0.17, 0.155, 1, false);
      }
      {
        const star = new THREE.Shape();
        for (let i = 0; i < 16; i++) {
          const rad = i % 2 ? 0.15 : 0.36, a = i * Math.PI / 8;
          const sx = Math.cos(a) * rad, sz = Math.sin(a) * rad;
          if (i === 0) star.moveTo(sx, sz); else star.lineTo(sx, sz);
        }
        star.closePath();
        const sg = new THREE.ShapeGeometry(star); sg.rotateX(HALF_PI);
        pushGeo(M.white, sg, RING[0], 0.162, RING[1], { cast: false });
      }
      {
        for (let k = 0; k < 20; k++) {
          const a = k * Math.PI * 2 / 20 + 0.12, rad = 4.08 + (k % 3) * 0.16;
          const px = RING[0] + Math.cos(a) * rad, pz = RING[1] + Math.sin(a) * rad;
          if (nearPath(px, pz, 0.55)) continue;
          const w = toW(px, pz);
          palmSpots.push({ x: w[0], z: w[1], h: rr(1.05, 1.5), fan: true });
        }
        /* flowers hugging the outer rim of the ring */
        for (let k = 0; k < 26; k++) {
          const a = k * 0.2417 + 0.1, rad = 3.25 + (k % 2) * 0.14;
          const px = RING[0] + Math.cos(a) * rad, pz = RING[1] + Math.sin(a) * rad;
          if (nearPath(px, pz, 0.2)) continue;
          const w = toW(px, pz);
          flowerAnchors.push({ x: w[0], z: w[1], y: 0.34, ring: true });
        }
      }

      /* ---- 5. 13 round planter discs in the sinuous lobe (tan disc + shrub + sapling) ---- */
      const PLANTERS = [
        [-13.59, 8.1], [-11.46, 8.15], [-9.55, 5.79], [-11.38, 5.52], [-13.41, 5.9],
        [-9.34, 3.47], [-15.1, 5.62], [-11.39, 3.27], [-13.17, 3.27], [-9.55, 1.1],
        [-15.1, 3.47], [-11.27, 0.96], [-13.19, 0.98]
      ];
      for (const [px, pz] of PLANTERS) {
        pushGeo(M.cream, new THREE.CylinderGeometry(0.72, 0.8, 0.24, 16), px, 0.12, pz);
        pushGeo(M.earth, new THREE.CircleGeometry(0.62, 16).rotateX(-HALF_PI), px, 0.246, pz, { cast: false });
        pushGeo(M.hedge, new THREE.SphereGeometry(0.44, 7, 5), px, 0.6, pz);
        const w = toW(px, pz);
        layoutTrees.push({ x: w[0], z: w[1], h: rr(2.7, 3.3), r: rr(0.95, 1.15), tone: 5, variant: 1 });
        for (let k = 0; k < 5; k++) {
          const a = k * 1.257 + px;
          const fw = toW(px + Math.cos(a) * 0.5, pz + Math.sin(a) * 0.5);
          flowerAnchors.push({ x: fw[0], z: fw[1], y: 0.46 });
        }
      }

      /* ---- 6. brick plazas + lower-right plaza + spur to the loop road ---- */
      addPlaza(-16.1, 0.0, 3.6, 2.8, 0.05, 0.066);
      notePlaza(-16.1, 0.0, 4.0, 3.2);
      addPlaza(15.3, -1.3, 4.2, 3.0, -0.54, 0.067);
      notePlaza(15.3, -1.3, 4.6, 3.4);
      addPlaza(21.6, -1.9, 2.8, 3.1, 0.04, 0.067);
      notePlaza(21.6, -1.9, 3.2, 3.5);
      addPad(11.9, -12.9, 1.95, 0.058);
      addPlaza(11.9, -12.9, 3.0, 2.7, 0.2, 0.067);
      notePlaza(11.9, -12.9, 3.4, 3.1);
      addPath([[12.15, -13.7], [12.2, -14.4], [12.2, -15.3], [12.2, -15.52]], 1.7, 0.064, false, M.gardenBrick, 2.0);
      addPad(12.2, -15.5, 1.02, 0.057);

      /* ---- 7. right-hand walk + right-down branch + arch loop ---- */
      addPath([
        [5.1, -2.87], [6.33, -3.24], [8.05, -3.42], [9.82, -3.29], [11.84, -3.36],
        [13.87, -3.38], [15.2, -2.7], [16.4, -1.9], [18.4, -1.6], [20.6, -1.7], [21.8, -1.9], [23.0, -2.0]
      ], 1.6, 0.0605, false);
      addPad(16.3, -2.6, 1.0, 0.053);
      addPath([
        [16.3, -2.6], [16.9, -5.0], [17.2, -7.5], [17.2, -9.7], [16.8, -11.3],
        [16.1, -12.15], [14.7, -12.75], [13.3, -12.95], [11.9, -12.9]
      ], 1.6, 0.0605, false);
      /* arch loop compressed in z to sit fully inside the OSM garden polygon */
      const AZ = (z) => -11.0 + (z + 11.5) * 0.36;
      addPath([
        [4.7, -12.1], [3.0, -11.5], [1.1, -11.7], [-0.8, -12.6], [-2.3, -14.1], [-3.2, -15.9],
        [-3.4, -17.6], [-2.9, -18.9], [-1.2, -19.7], [1.2, -19.9], [3.9, -19.9], [6.5, -19.5],
        [8.3, -18.6], [9.4, -17.6], [9.5, -16.0], [8.6, -14.5], [6.9, -13.3], [5.9, -12.7]
      ].map(p => [p[0], AZ(p[1])]), 1.5, 0.060, true);
      addPath([[9.35, -12.7], [10.4, -12.8], [11.5, -12.9]], 1.6, 0.060, false, M.gardenPath, 2.2);

      /* ---- 8. hedge + flower borders along the spine (lower edge) and right walk ---- */
      {
        const spinePts = [[-0.4, -1.87], [-2.05, -1.97], [-3.88, -1.69], [-5.75, -1.5], [-7.61, -1.27], [-9.48, -1.04], [-11.38, -0.85], [-12.6, -0.9]];
        const spSm = sampleOpenCurve(spinePts, 6);
        for (let i = 2; i < spSm.length - 3; i += 4) {
          const a = spSm[i], b = spSm[Math.min(spSm.length - 1, i + 1)];
          const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
          let nx = -dz / l, nz = dx / l;
          if (nz > 0) { nx = -nx; nz = -nz; }   /* south / lower edge */
          const hx = a[0] + nx * 1.34, hz = a[1] + nz * 1.34;
          if (nearPath(hx, hz, 0.18)) continue;
          pushBox(M.hedge, 1.5, 0.42, 0.46, hx, 0.23, hz, { ry: Math.atan2(-dz, dx) + HALF_PI });
          const fw = toW(a[0] + nx * 1.84, a[1] + nz * 1.84);
          flowerAnchors.push({ x: fw[0], z: fw[1], y: 0.36, ring: true });
          const fw2 = toW(a[0] + nx * 1.84 + dx / l * 0.45, a[1] + nz * 1.84 + dz / l * 0.45);
          flowerAnchors.push({ x: fw2[0], z: fw2[1], y: 0.36, ring: true });
        }
        const rpPts = [[5.6, -3.0], [6.33, -3.24], [8.05, -3.42], [9.82, -3.29], [11.84, -3.36], [13.87, -3.38], [15.2, -2.7]];
        const rpSm = sampleOpenCurve(rpPts, 6);
        for (let i = 1; i < rpSm.length - 2; i += 4) {
          const a = rpSm[i], b = rpSm[Math.min(rpSm.length - 1, i + 1)];
          const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
          let nx = -dz / l, nz = dx / l;
          if (nz > 0) { nx = -nx; nz = -nz; }
          const hx = a[0] + nx * 1.2, hz = a[1] + nz * 1.2;
          if (nearPath(hx, hz, 0.15)) continue;
          pushBox(M.hedge, 1.45, 0.42, 0.46, hx, 0.23, hz, { ry: Math.atan2(-dz, dx) + HALF_PI });
          const fw = toW(a[0] + nx * 1.7, a[1] + nz * 1.7);
          flowerAnchors.push({ x: fw[0], z: fw[1], y: 0.36, ring: true });
          flowerAnchors.push({ x: fw[0] + T.s * 0.4, z: fw[1] + T.c * 0.4, y: 0.36, ring: true });
        }
      }

      /* ---- 9. round flower beds ---- */
      for (const [bx, bz] of [[-7.2, 12.4], [15.6, 10.2], [-19.2, 9.6], [10.8, 2.0]]) {
        if (nearPath(bx, bz, 1.5)) continue;
        pushGeo(M.earth, new THREE.CircleGeometry(1.5, 22).rotateX(-HALF_PI), bx, 0.048, bz, { cast: false });
        pushGeo(M.cream, new THREE.RingGeometry(1.42, 1.62, 24).rotateX(-HALF_PI), bx, 0.052, bz, { cast: false });
        pushGeo(M.hedge, new THREE.SphereGeometry(0.42, 7, 5), bx, 0.42, bz);
        for (let k = 0; k < 14; k++) {
          const a = k * 0.4488 + bx, rad = 0.55 + (k % 3) * 0.28;
          const w = toW(bx + Math.cos(a) * rad, bz + Math.sin(a) * rad);
          flowerAnchors.push({ x: w[0], z: w[1], y: 0.4, ring: true });
        }
      }

      /* ---- 10. benches near the ring garden + inside the arch loop ---- */
      for (const a of [0.7, 2.4, 3.8, 5.2]) {
        const bx = RING[0] + Math.cos(a) * 5.15, bz = RING[1] + Math.sin(a) * 5.15;
        if (nearPath(bx, bz, 0.9)) continue;
        const bry = -(a + HALF_PI);
        pushBox(M.wood, 1.7, 0.14, 0.62, bx, 0.62, bz, { ry: bry });
        pushBox(M.dark, 1.4, 0.44, 0.14, bx, 0.32, bz, { ry: bry });
      }
      for (const [bx, bz, bry] of [[1.2, -12.6, 0.2], [5.6, -12.5, -0.25], [-1.6, -12.5, 0.7]]) {
        if (nearPath(bx, bz, 1.0)) continue;
        pushBox(M.wood, 1.6, 0.14, 0.58, bx, 0.62, bz, { ry: bry });
        pushBox(M.dark, 1.3, 0.42, 0.14, bx, 0.32, bz, { ry: bry });
      }

      /* ---- 11. royal palms along the top edge and entrance ---- */
      for (const [px, pz] of [[-20.2, 12.4], [-16.0, 13.5], [-9.4, 13.7], [-3.2, 13.4], [1.8, 13.8], [11.4, 13.6], [16.6, 13.2], [20.6, 11.4], [21.8, 6.0]]) {
        if (nearPath(px, pz, 0.9)) continue;
        const w = toW(px, pz);
        palmSpots.push({ x: w[0], z: w[1], h: rr(8.2, 10.2) });
      }

      /* ---- 12. dense perimeter tree belt + deliberate garden canopies ---- */
      const placed = [];
      const tryTree = (px, pz, th, tr, tone, variant, spacing, belt) => {
        if (px < -22.35 || px > 22.45 || pz < -14.7 || pz > 14.65) return false;
        /* belt trunks hug the lawn edge; feature canopies keep a wider berth from walks */
        if (nearPath(px, pz, belt ? 0.62 : tr * 0.42 + 0.3)) return false;
        if (nearPlaza(px, pz, tr * 0.18 + 0.2)) return false;
        if (Math.hypot(px - RING[0], pz - RING[1]) < 6.4) return false;
        if (Math.hypot(px + 11.55, pz + 9.15) < 5.2) return false;
        for (const q of PLANTERS) if (Math.hypot(px - q[0], pz - q[1]) < 1.9) return false;
        for (const q of palmSpots) {
          const l = GARDEN_FRAME.toLocal(q.x, q.z);
          if (Math.hypot(l[0] - px, l[1] - pz) < (belt ? 1.15 : 1.9)) return false;
        }
        for (const q of placed) if (Math.hypot(q[0] - px, q[1] - pz) < spacing) return false;
        placed.push([px, pz, belt ? 1 : 0]);
        const w = toW(px, pz);
        layoutTrees.push({ x: w[0], z: w[1], h: th, r: tr, tone: tone, variant: variant });
        return true;
      };
      const treeCand = [
        [-20.6, -10.2, 7.8, 3.9, 0, 0], [-20.8, 9.6, 7.4, 3.7, 1, 1], [20.2, -9.8, 8.0, 4.0, 2, 0], [20.6, 8.8, 7.6, 3.8, 3, 1],
        [-18.4, -12.0, 7.2, 3.6, 4, 1], [15.4, -9.9, 7.3, 3.6, 5, 0], [20.6, 0.8, 7.0, 3.6, 0, 0], [-19.6, -2.4, 7.2, 3.6, 1, 1],
        [-21.4, 3.0, 6.8, 3.5, 2, 0], [-6.4, 13.0, 6.9, 3.6, 3, 1], [4.9, 13.2, 6.7, 3.6, 4, 0], [13.8, 12.8, 6.5, 3.5, 5, 1],
        [21.4, 4.0, 6.6, 3.5, 0, 1], [-21.0, 13.2, 6.7, 3.5, 1, 0], [20.8, -13.0, 6.8, 3.5, 2, 1]
      ];
      for (const [px, pz, th, tr, tone, variant] of treeCand) tryTree(px, pz, th, tr, tone, variant, 4.4, false);
      /* perimeter belt: evenly spaced trees strolling the inside edge of the garden */
      {
        const xMin = -22.7 + 1.35, xMax = 22.7 - 1.2, zMin = -15.1 + 1.25, zMax = 15.05 - 1.3;
        const w = xMax - xMin, h = zMax - zMin, per = 2 * (w + h);
        const count = Math.round(per / 3.75);
        for (let i = 0; i < count; i++) {
          const t = (i + 0.35) / count * per;
          let x, z;
          if (t < w) { x = xMin + t; z = zMax; }
          else if (t < w + h) { x = xMax; z = zMax - (t - w); }
          else if (t < 2 * w + h) { x = xMax - (t - w - h); z = zMin; }
          else { x = xMin; z = zMin - (t - 2 * w - h); }
          x += rr(-0.32, 0.32); z += rr(-0.3, 0.3);
          tryTree(x, z, rr(6.0, 7.8), rr(3.1, 3.9), i % 6, i % 2, 3.7, true);
        }
        /* second partial row in the corners for a deep, continuous canopy belt */
        for (const [x, z] of [[-18.9, -12.1], [-19.0, 12.8], [19.2, 12.6], [19.4, -12.4], [-21.4, -4.6], [-21.3, 7.6], [21.0, 10.6], [20.8, -6.4], [-6.0, -13.5], [14.8, 13.4], [-10.2, 13.9], [13.5, -13.8], [1.0, 14.0]]) {
          tryTree(x + rr(-0.25, 0.25), z + rr(-0.25, 0.25), rr(6.2, 7.8), rr(3.0, 3.7), Math.floor(rnd() * 6), Math.floor(rnd() * 2), 3.5, true);
        }
      }

      /* ---- 13. extra flower drifts along the outer lawn edge ---- */
      for (let k = 0; k < 30; k++) {
        const a = k * 0.2094 + 0.3, px = Math.cos(a) * 21.2, pz = Math.sin(a) * 13.6;
        if (nearPath(px, pz, 0.5) || nearPlaza(px, pz, 0.4)) continue;
        const w = toW(px + rr(-0.3, 0.3), pz + rr(-0.3, 0.3));
        flowerAnchors.push({ x: w[0], z: w[1], y: 0.36, ring: true });
      }
    });
  })();

  /* ---------- PERIMETER WALL along the OSM boundary ----------
     Cream wall with a white coping, white pillars every ~9 units and a continuous
     clipped hedge running along the inside face (aerial / gate reference). */
  (function buildPerimeter() {
    const bp = P.boundary;
    function wallSeg(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
      if (len < 0.5) return;
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, ry = Math.atan2(-dz, dx);
      /* which side of the wall faces the campus interior (12, −16)? */
      const nx = -dz / len, nz = dx / len;
      const iz = (12 - cx) * nx + (-16 - cz) * nz >= 0 ? 1 : -1;
      withXform(cx, cz, ry, () => {
        pushBox(M.cream, len, 2.0, 0.34, 0, 1.0, 0);
        pushBox(M.white, len, 0.16, 0.46, 0, 2.08, 0);
        /* continuous inside hedge */
        pushBox(M.hedge, len, 0.92, 0.72, 0, 0.48, iz * 1.25);
        const n = Math.max(1, Math.round(len / 9));
        for (let i = 0; i <= n; i++) {
          const px = -len / 2 + (len * i) / n;
          if (i === n) continue;   /* the next segment starts with a pillar at this corner */
          pushBox(M.cream, 0.72, 0.34, 0.72, px, 0.17, 0);
          pushBox(M.white, 0.62, 2.3, 0.62, px, 1.15, 0);
          pushBox(M.white, 0.76, 0.14, 0.76, px, 2.36, 0);
        }
      });
    }
    for (let i = 0; i < bp.length; i++) {
      const a = bp[i], b = bp[(i + 1) % bp.length];
      /* the front edge D→E is the gate side: replaced by the gate walls below */
      if (i === 3) continue;
      if (i === 8) {
        /* west edge I→A: leave an access opening for the sports grounds */
        const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        const ux = dx / len, uz = dz / len;
        const t0 = 12, t1 = 24;
        wallSeg(a[0], a[1], a[0] + ux * t0, a[1] + uz * t0);
        wallSeg(a[0] + ux * t1, a[1] + uz * t1, b[0], b[1]);
        for (const t of [t0, t1]) {
          const px = a[0] + ux * t, pz = a[1] + uz * t;
          pushBox(M.cream, 0.96, 0.36, 0.96, px, 0.18, pz);
          pushBox(M.white, 0.86, 2.7, 0.86, px, 1.35, pz);
          pushBox(M.white, 1.04, 0.2, 1.04, px, 2.80, pz);
        }
        continue;
      }
      wallSeg(a[0], a[1], b[0], b[1]);
    }
    /* connect the wall ends to the gate walls */
    wallSeg(bp[3][0], bp[3][1], 22.36, 80.0);
    wallSeg(-22.36, 48.0, bp[4][0], bp[4][1]);
    /* hedges just inside stretches of the front/side boundary */
    pushBox(M.hedge, 1.1, 1.0, 32, 47.5, 0.5, -62.0, { ry: -0.807 });
    /* low hedges + planters along the entry footpaths */
    for (const lz of [-6.5, -12.5]) {
      withXform(0, 64, -0.622, () => {
        pushBox(M.hedge, 1.0, 0.65, 3.0, 6.6, 0.36, lz);
        pushBox(M.cream, 1.15, 0.26, 3.2, 6.6, 0.13, lz);
      });
    }
  })();

  /* ---------- STREET FURNITURE: lamps + directory board ---------- */
  (function buildStreetFurniture() {
    const lampPositions = [];
    /* white tapered pole on a dark base with twin swan-neck arms, cone shades and globes */
    function lamp(x, z, bannerSide, ry) {
      ry = ry || 0;
      withXform(x, z, ry, () => {
        pushBox(M.dark, 0.46, 0.34, 0.46, 0, 0.17, 0);
        pushGeo(M.white, new THREE.CylinderGeometry(0.09, 0.14, 6.1, 8), 0, 3.39, 0);
        for (const side of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 6.02, 0),
            new THREE.Vector3(side * 0.16, 6.32, 0),
            new THREE.Vector3(side * 0.5, 6.46, 0),
            new THREE.Vector3(side * 0.84, 6.42, 0),
            new THREE.Vector3(side * 1.02, 6.3, 0)
          ]);
          pushGeo(M.white, new THREE.TubeGeometry(curve, 8, 0.05, 5, false), 0, 0, 0);
          pushGeo(M.white, new THREE.ConeGeometry(0.3, 0.3, 10), side * 1.02, 6.44, 0);
          const gp = xfPoint(x, z, ry, side * 1.02, 0);
          lampPositions.push({ x: gp[0], y: 6.18, z: gp[1] });
        }
        if (bannerSide) {
          const bx = bannerSide * 0.26;
          pushBox(M.blue, 0.08, 2.0, 0.8, bx, 4.7, 0);
          pushBox(M.white, 0.09, 0.22, 0.8, bx + bannerSide * 0.01, 5.42, 0);
          pushBox(M.busYellow, 0.09, 0.2, 0.8, bx + bannerSide * 0.01, 4.0, 0);
        }
      });
    }
    /* lamps along the entry road, the loop and the main block approaches */
    for (const p of [[-4.7, -4.8], [5.6, -3.6], [5.6, -11.4], [-4.7, -15.0]]) {
      const w = xfPoint(0, 64, -0.622, p[0], p[1]);
      lamp(w[0], w[1], p[0] < 0 ? 1 : -1, -0.622);
    }
    for (const p of [[-9.5, 25.5], [8.6, 28.0], [-20.5, 18.5], [20.5, 14.0], [-17.5, -11.5], [17.0, -12.5], [35.0, -33.5], [26.0, -43.0], [43.0, -61.0], [-52.0, 19.0], [56.0, 20.0], [-36.0, -28.0]]) {
      lamp(p[0], p[1]);
    }
    /* white two-panel campus directory signpost right of the entry road */
    (function directoryBoard() {
      const px = 8.4, pz = 50.2, ry = -0.94;
      withXform(px, pz, ry, () => {
        pushBox(M.dark, 0.16, 4.5, 0.16, -0.9, 2.25, -0.03);
        pushBox(M.steel, 0.5, 0.14, 0.5, -0.9, 0.07, -0.03);
        pushBox(M.steel, 2.07, 2.49, 0.08, -1.03, 3.3, -0.06);
        pushBox(M.steel, 2.07, 1.44, 0.08, 2.12, 3.55, -0.06);
        addSign('dirL', 2.05, 2.47, -1.03, 3.3, 0.0, 0);
        addSign('dirR', 2.05, 1.42, 2.12, 3.55, 0.0, 0);
        addSign('dirL', 2.05, 2.47, -1.03, 3.3, -0.11, Math.PI);
      });
    })();
    const globeGeo = new THREE.SphereGeometry(0.24, 8, 6);
    instanced(globeGeo, M.lamp, lampPositions, null, false, false);
  })();

  /* =====================================================================
     LANDSCAPING — instanced rain trees, royal palms, flowers
     ===================================================================== */
  function pointInPoly(x, z, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
    }
    return inside;
  }
  function distSeg(px, pz, x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1;
    const l2 = dx * dx + dz * dz;
    let t = l2 ? ((px - x1) * dx + (pz - z1) * dz) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
  }
  function nearRoad(x, z, pad) {
    for (const r of ROAD_GEOM) {
      const hw = r.width / 2 + pad;
      for (let i = 0; i < r.pts.length - 1; i++) {
        if (distSeg(x, z, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]) < hw) return true;
      }
    }
    return false;
  }
  function blocked(x, z, pad) {
    pad = pad || 0;
    for (const e of EXCL) {
      const dx = x - e.cx, dz = z - e.cz;
      const lx = dx * e.c - dz * e.s, lz = dx * e.s + dz * e.c;
      if (Math.abs(lx) < e.hw + pad && Math.abs(lz) < e.hd + pad) return true;
    }
    return false;
  }
  /* keep the landmark camera sightlines clear of big tree canopies (height-aware when
     a canopy top is supplied: an elevated camera looking over a canopy is not blocked) */
  const VIEW_SEGMENTS = STOPS.map(s => [s.pos[0], s.pos[2], s.tgt[0], s.tgt[2], s.pos[1], s.tgt[1]]);
  VIEW_SEGMENTS.push([-10, 102, 2, 64, 9.5, 6.4], [12, 64, 2, 64, 6, 4], [6, 64, 0, 16, 6, 3]);
  function sightBlocked(x, z, r, topY) {
    const pad = (r || 4) * 0.8 + 2.1;
    for (const v of VIEW_SEGMENTS) {
      const dx = v[2] - v[0], dz = v[3] - v[1], l2 = dx * dx + dz * dz || 1;
      const tc = clamp(((x - v[0]) * dx + (z - v[1]) * dz) / l2, 0, 1);
      const d = Math.hypot(x - (v[0] + dx * tc), z - (v[1] + dz * tc));
      if (d >= pad) continue;
      if (topY !== undefined) {
        const rayY = v[4] + (v[5] - v[4]) * tc;
        if (rayY > topY + 0.6) continue;
      }
      return true;
    }
    return false;
  }
  /* gate + entry lanes */
  EXCL.push({ cx: 0, cz: 64, hw: 29.5, hd: 7, c: Math.cos(-0.622), s: Math.sin(-0.622) });

  const treeSpots = [];
  /* deliberate garden canopies collected while the garden was built */
  for (const t of layoutTrees) if (!sightBlocked(t.x, t.z, t.r, t.h + t.r * 1.25)) treeSpots.push(t);
  /* big rain trees lining the entry avenue (as in the tour's tree-lined drive) */
  (function avenueTrees() {
    for (const lz of [-4.2, -10.6, -17.0, -23.4]) {
      for (const lx of [-7.9, 7.9]) {
        const w = xfPoint(0, 64, -0.622, lx, lz);
        if (blocked(w[0], w[1], 1.8) || sightBlocked(w[0], w[1], 4.0)) continue;
        if (Math.hypot(w[0], w[1] - 64) < 9) continue;
        let ok = true;
        for (const t of treeSpots) { const dx = t.x - w[0], dz = t.z - w[1]; if (dx * dx + dz * dz < 30) { ok = false; break; } }
        if (!ok) continue;
        treeSpots.push({ x: w[0], z: w[1], h: rr(6.6, 8.2), r: rr(3.6, 4.5), tone: treeSpots.length % 6 });
      }
    }
  })();
  /* road-side rain trees along the outside approach road (kept clear of the gate view) */
  {
    const x1 = -4.35, z1 = 71.31, x2 = 42.99, z2 = 125.07;
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
    for (let t = 26; t < len; t += 11.5) {
      const px = x1 + ux * t, pz = z1 + uz * t;
      const rx = uz * 10.5, rz = -ux * 10.5;
      const tx = px + rx + rr(-1.2, 1.2), tz = pz + rz + rr(-1.2, 1.2);
      if (Math.hypot(tx, tz - 64) < 30 || blocked(tx, tz, 2.5) || sightBlocked(tx, tz, 4.0)) continue;
      treeSpots.push({ x: tx, z: tz, h: rr(5.8, 7.8), r: rr(3.2, 4.4), tone: Math.floor(rnd() * 6) });
    }
  }
  /* tree row just inside the campus boundary wall (frames the campus like the tour aerials) */
  (function boundaryTrees() {
    const bp = P.boundary;
    const cx = 12, cz = -16;
    for (let i = 0; i < bp.length; i++) {
      const a = bp[i], b = bp[(i + 1) % bp.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
      if (len < 12) continue;
      let nx = -dz / len, nz = dx / len;
      if ((cx - a[0]) * nx + (cz - a[1]) * nz < 0) { nx = -nx; nz = -nz; }
      const n = Math.max(1, Math.round(len / 11.5));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const off = rr(4.2, 6.4);
        const tx = a[0] + dx * t + nx * off, tz = a[1] + dz * t + nz * off;
        if (!pointInPoly(tx, tz, bp)) continue;
        if (Math.hypot(tx, tz - 64) < 22) continue;
        if (blocked(tx, tz, 3.0) || nearRoad(tx, tz, 3.2) || sightBlocked(tx, tz, 4.2)) continue;
        let ok = true;
        for (const t2 of treeSpots) { const ex = t2.x - tx, ez = t2.z - tz; if (ex * ex + ez * ez < 38) { ok = false; break; } }
        if (!ok) continue;
        treeSpots.push({ x: tx, z: tz, h: rr(6.2, 8.4), r: rr(3.6, 4.8), tone: Math.floor(rnd() * 6) });
      }
    }
  })();
  /* scattered campus trees + outer belt (kept lighter than the formal rows so the grounds stay readable) */
  let tries = 0;
  const innerTarget = treeSpots.length + 40;
  while (treeSpots.length < innerTarget && tries++ < 14000) {
    const x = rr(-66, 62), z = rr(-106, 86);
    if (!pointInPoly(x, z, P.boundary)) continue;
    if (blocked(x, z, 2.6) || nearRoad(x, z, 2.6) || sightBlocked(x, z, 3.6)) continue;
    let ok = true;
    for (const t of treeSpots) { const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < 44) { ok = false; break; } }
    if (!ok) continue;
    treeSpots.push({ x, z, h: rr(5.4, 8.0), r: rr(3.2, 4.4), tone: Math.floor(rnd() * 6) });
  }
  tries = 0;
  const outerTarget = treeSpots.length + 80;
  while (treeSpots.length < outerTarget && tries++ < 12000) {
    const x = rr(-100, 92), z = rr(-132, 122);
    if (pointInPoly(x, z, P.boundary)) continue;
    if (blocked(x, z, 3.0) || nearRoad(x, z, 2.8) || sightBlocked(x, z, 3.8)) continue;
    let ok = true;
    for (const t of treeSpots) { const dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz < 92) { ok = false; break; } }
    if (!ok) continue;
    treeSpots.push({ x, z, h: rr(5.2, 8.0), r: rr(3.2, 4.5), tone: Math.floor(rnd() * 6) });
  }
  /* deliberate shade trees near paths and lawns */
  for (const p of [[-22.5, 16.0, 7.4, 4.4], [17.2, 7.5, 6.9, 4.0], [-35.0, -29.5, 6.6, 3.9], [23.0, 47.0, 6.8, 4.0], [-55.0, 24.5, 7.0, 4.2], [47.0, 15.0, 6.7, 4.0], [-9.0, -16.5, 6.4, 3.5], [33.0, -22.0, 6.6, 3.7]]) {
    if (!blocked(p[0], p[1], 1.5) && !nearRoad(p[0], p[1], 1.6) && !sightBlocked(p[0], p[1], p[3])) {
      let clear = true;
      for (const t of treeSpots) { const dx = t.x - p[0], dz = t.z - p[1]; if (dx * dx + dz * dz < 24) { clear = false; break; } }
      if (clear) treeSpots.push({ x: p[0], z: p[1], h: p[2], r: p[3], tone: treeSpots.length % 6 });
    }
  }

  const leafPalette = ['#477f38', '#548d3f', '#3b7132', '#619846', '#35652d', '#6fa34e'];
  (function buildTrees() {
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 1, 6);
    /* organic multi-lobe rain-tree canopy: displaced 7×5 spheres (~56 tris per lobe) */
    function makeCanopy(lobes) {
      const parts = [];
      lobes.forEach((b, li) => {
        const g = new THREE.SphereGeometry(1, 7, 5);
        const pos = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          /* displacement keyed on direction so seams and poles stay watertight */
          const n1 = Math.sin(x * 3.1 + y * 2.3 + z * 1.7 + li * 1.3) * 0.5 + 0.5;
          const n2 = Math.sin(x * 5.7 - y * 4.1 + z * 3.3 + li * 2.1) * 0.5 + 0.5;
          const d = 0.9 + 0.16 * n1 + 0.1 * n2;
          pos.setXYZ(i, x * d * b[3] + b[0], y * d * 0.82 * b[3] + b[1], z * d * b[3] + b[2]);
          uv.setXY(i, uv.getX(i) * 1.8 + li * 0.37, uv.getY(i) * 1.4 + li * 0.23);
        }
        g.deleteAttribute('normal');
        parts.push(g);
      });
      const geo = mergeGeometries(parts, false);
      geo.computeVertexNormals();
      const cp = geo.attributes.position;
      const shade = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
        const clump = Math.sin(x * 4.1 + y * 3.3 - z * 2.7) * 0.5 + Math.sin(z * 5.3 + x * 2.2) * 0.5;
        const v = clamp(0.58 + (y + 0.95) * 0.24 + clump * 0.055 + (z + 0.8) * 0.03, 0.36, 1.0);
        shade[i * 3] = Math.min(1, v * (0.94 + (y + 1) * 0.03));
        shade[i * 3 + 1] = v;
        shade[i * 3 + 2] = v * 0.92;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      return geo;
    }
    const canopyA = makeCanopy([
      [0, 0.02, 0, 0.80], [0.64, -0.12, 0.18, 0.58], [-0.60, -0.08, -0.20, 0.56],
      [0.12, 0.40, -0.10, 0.52], [-0.18, -0.38, 0.38, 0.50], [0.30, -0.32, -0.42, 0.48],
      [-0.20, 0.22, 0.52, 0.44]
    ]);
    const canopyB = makeCanopy([
      [0, -0.02, 0, 0.74], [0.54, 0.22, -0.16, 0.56], [-0.56, 0.12, 0.22, 0.58],
      [0.16, -0.34, -0.30, 0.54], [-0.26, -0.30, 0.36, 0.50], [0.46, -0.20, 0.36, 0.46],
      [-0.44, 0.42, -0.36, 0.44]
    ]);
    const trunkT = [], canT = [[], []], cols = [[], []];
    treeSpots.forEach((t, i) => {
      trunkT.push({ x: t.x, y: t.h / 2, z: t.z, sx: 1, sy: t.h, sz: 1 });
      const v = t.variant !== undefined ? (t.variant & 1) : ((i + (rnd() < 0.5 ? 1 : 0)) & 1);
      const seed = rnd();
      canT[v].push({
        x: t.x + (seed - 0.5) * 0.2, y: t.h + t.r * 0.40, z: t.z + (rnd() - 0.5) * 0.2,
        sx: t.r * (0.94 + rnd() * 0.14), sy: t.r * (0.9 + rnd() * 0.16), sz: t.r * (0.94 + rnd() * 0.14), ry: rnd() * 6.28
      });
      cols[v].push(leafPalette[t.tone % leafPalette.length]);
    });
    instanced(trunkGeo, M.trunk, trunkT, null, true, false);
    if (canT[0].length) instanced(canopyA, M.leaf, canT[0], cols[0], true, false);
    if (canT[1].length) instanced(canopyB, M.leaf, canT[1], cols[1], true, false);
  })();

  /* royal palms: avenue, lawn grove, garden edges, block forecourts */
  (function placePalms() {
    for (const p of layoutPalms) palmSpots.push(p);
    /* entry avenue */
    for (const p of [[5.9, -4.4], [5.9, -8.2], [-6.3, -11.4], [-6.3, -15.0]]) {
      const w = xfPoint(0, 64, -0.622, p[0], p[1]);
      palmSpots.push({ x: w[0], z: w[1], h: rr(8.8, 10.4) });
    }
    /* dense royal-palm grove behind the I ❤ ACE letters */
    for (const p of [[-3.1, -2.35, 8.4], [-2.0, -2.55, 9.2], [-0.9, -2.3, 8.2], [0.2, -2.6, 9.4], [1.3, -2.35, 8.5], [2.4, -2.5, 9.1], [3.3, -2.3, 8.3]]) {
      const w = xfPoint(LOVE.x, LOVE.z, LOVE.ry, p[0], p[1]);
      palmSpots.push({ x: w[0], z: w[1], h: p[2] });
    }
    /* around the main blocks (local frame → world) */
    const addAt = (b, pts) => {
      for (const p of pts) {
        const w = xfPoint(b.c[0], b.c[1], b.ry, p[0], p[1]);
        if (!blocked(w[0], w[1], 0.5) && !nearRoad(w[0], w[1], 0.6)) palmSpots.push({ x: w[0], z: w[1], h: rr(8.4, 10.4) });
      }
    };
    addAt(B.mallikarjuna, [[-14.2, 10.4], [-9.8, 10.4], [9.8, 10.4], [14.2, 10.4], [17.0, 3.6], [-17.0, 3.6]]);
    addAt(B.sathyam, [[-14.2, 13.4], [2.4, 1.6], [-11.8, -12.2], [12.8, -12.0]]);
    addAt(B.block2, [[-12.4, 12.6], [12.2, 12.4], [-16.6, 4.8], [16.6, 4.6], [-11.2, -12.0], [11.4, -11.8]]);
    addAt(B.auditorium, [[-9.0, 6.4], [9.0, 6.2], [-6.8, -6.2], [6.8, -6.2]]);
    addAt(B.boyshostel, [[-5.4, 5.2], [5.4, 5.2], [5.8, -4.2]]);
    addAt(B.girlshostel, [[-5.4, 5.2], [5.4, 5.0], [-5.2, -4.8]]);
    addAt(B.externalResidential, [[-8.8, 9.2], [8.8, 9.0]]);
    addAt(B.parking, [[-17.6, 12.6], [17.6, 12.2], [17.4, -12.2]]);
    for (const p of [[-45.0, 25.5], [56.0, 46.0], [36.5, 43.0], [-56.5, 24.0], [42.0, -46.0], [-37.0, -63.0]]) {
      if (!blocked(p[0], p[1], 0.6) && !nearRoad(p[0], p[1], 0.8)) palmSpots.push({ x: p[0], z: p[1], h: rr(8.2, 10.2) });
    }
  })();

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
    /* low fan palms (ring around the circular garden): broad silvery-green fans */
    const fanParts = [];
    for (let k = 0; k < 11; k++) {
      const g = new THREE.ConeGeometry(0.36, 1.35, 4);
      g.scale(1, 1, 0.28);
      g.translate(0, 0.675, 0);
      g.rotateX(1.08 + (k % 2) * 0.24);
      g.rotateY(k * Math.PI * 2 / 11);
      fanParts.push(g);
    }
    const fanGeo = mergeGeometries(fanParts, false);
    const trunkT = [], crownT = [], colors = [], fanT = [], fanCols = [];
    const pcolors = ['#4a8a3c', '#569a45', '#3f7d35', '#67a74c'];
    const fcolors = ['#7f9f8a', '#8fae97', '#6f9580', '#9bb8a2', '#84a690'];
    for (const p of palmSpots) {
      trunkT.push({ x: p.x, y: p.h / 2, z: p.z, sx: 1, sy: p.h, sz: 1 });
      if (p.fan) {
        fanT.push({ x: p.x, y: p.h + 0.03, z: p.z, sx: rr(0.78, 0.95), sy: rr(0.74, 0.9), sz: rr(0.78, 0.95), ry: rnd() * 6.28 });
        fanCols.push(fcolors[Math.floor(rnd() * fcolors.length)]);
      } else {
        crownT.push({ x: p.x, y: p.h + 0.1, z: p.z, sx: rr(0.82, 1.04), sy: rr(0.82, 1.04), sz: rr(0.82, 1.04), ry: rnd() * 6.28 });
        colors.push(pcolors[Math.floor(rnd() * pcolors.length)]);
      }
    }
    instanced(trunkGeo, M.palmTrunk, trunkT, null, true, false);
    instanced(crownGeo, M.palmLeaf, crownT, colors, true, false);
    if (fanT.length) instanced(fanGeo, M.palmLeaf, fanT, fanCols, true, false);
  })();

  /* flower beds (instanced octahedra, one draw call) */
  (function buildFlowers() {
    const spots = [];
    const cols = ['#e0568a', '#f08a2e', '#f2c53d', '#e34b3e', '#f5f0e2', '#c94b9a'];
    const add = (x, z, y) => spots.push({ x: x + rr(-0.45, 0.45), z: z + rr(-0.6, 0.6), y: y === undefined ? 0.42 : y, c: cols[Math.floor(rnd() * cols.length)], s: rr(0.75, 1.25) });
    for (const f of flowerAnchors) {
      spots.push({ x: f.x, z: f.z, y: f.y || 0.38, c: cols[Math.floor(rnd() * cols.length)], s: f.ring ? rr(0.5, 0.8) : rr(0.42, 0.68) });
    }
    /* I ❤ ACE border */
    for (let lx = -4.1; lx <= 4.1; lx += 0.8) {
      for (const lz of [3.25, -3.05]) add(...xfPoint(LOVE.x, LOVE.z, LOVE.ry, lx + rr(-0.15, 0.15), lz), 0.36);
    }
    /* entry footpath beds */
    for (const p of [[-6.6, -2.6], [-6.6, -8.8], [-6.6, -13.0], [6.2, -12.4]]) {
      const w = xfPoint(0, 64, -0.622, p[0], p[1] + rr(-1.2, 1.2));
      add(w[0], w[1], 0.36);
    }
    /* Sathyam + Mallikarjuna forecourts */
    for (let x = -10.5; x <= 11.5; x += 1.4) {
      const w = xfPoint(B.sathyam.c[0], B.sathyam.c[1], B.sathyam.ry, x, 15.8);
      add(w[0], w[1], 0.36);
    }
    for (let x = -12.0; x <= 12.0; x += 1.5) {
      const w = xfPoint(B.mallikarjuna.c[0], B.mallikarjuna.c[1], B.mallikarjuna.ry, x, 12.0);
      add(w[0], w[1], 0.36);
    }
    for (let x = -10.0; x <= 10.0; x += 1.5) {
      const w = xfPoint(B.block2.c[0], B.block2.c[1], B.block2.ry, x, 14.2);
      add(w[0], w[1], 0.36);
    }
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
      /* skip labels hidden by the responsive CSS so they never count as visible */
      if (!l.el.offsetWidth) { l.el.style.visibility = 'hidden'; continue; }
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
      const minCy = sizeW < 620 ? 80 : 58;
      const cy = clamp(py, minCy, sizeH - 8);
      items.push({ l, cx, cy, minCy, d, half });
    }
    /* nearest labels win; on tight (mobile) stages a colliding label is nudged
       vertically to the closest free slot before it is culled, so the boot view
       still shows a useful set of landmark names without overlapping. */
    items.sort((a, b) => a.d - b.d);
    const placed = [];
    const nudge = sizeW < 620 ? [0, -20, 20, -40, 40, -60, 60] : [0, -22, 22];
    for (const it of items) {
      const h = (it.l.el.offsetHeight || 16) + 4;
      const x1 = it.cx - it.half * 0.82, x2 = it.cx + it.half * 0.82;
      let chosenY = -1;
      for (const off of nudge) {
        const cy = clamp(it.cy + off, it.minCy, sizeH - 6);
        const y1 = cy - h - 2, y2 = cy;
        let clash = false;
        for (const r of placed) {
          if (x1 < r.x2 + 2 && x2 > r.x1 - 2 && y1 < r.y2 && y2 > r.y1) { clash = true; break; }
        }
        if (!clash) {
          placed.push({ x1, x2, y1, y2 });
          chosenY = cy;
          break;
        }
      }
      if (chosenY < 0) { it.l.el.style.visibility = 'hidden'; continue; }
      it.l.el.style.visibility = 'visible';
      it.l.el.style.opacity = it.d > 290 ? '0.5' : '1';
      it.l.el.style.transform = 'translate3d(' + it.cx.toFixed(1) + 'px,' + chosenY.toFixed(1) + 'px,0) translate(-50%,-105%)';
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
      u.uContrast.value = 1.07; u.uSaturation.value = 1.08; u.uVignette.value = 0.18;
      u.uShadowTint.value.set(0.965, 0.985, 1.02);
      u.uHighlightTint.value.set(1.02, 1.01, 0.985);
      u.uLift.value.set(0.008, 0.009, 0.011);
    } else {
      u.uContrast.value = 1.09; u.uSaturation.value = 1.05; u.uVignette.value = 0.3;
      u.uShadowTint.value.set(0.91, 0.97, 1.09);
      u.uHighlightTint.value.set(1.04, 1.0, 0.94);
      u.uLift.value.set(0.006, 0.011, 0.02);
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
    const fogCol = night ? 0x0b1322 : 0xdce9f3;
    const fogNear = night ? 110 : 185, fogFar = night ? 390 : 480;
    for (const gm of GLASS_MATS) {
      gm.uniforms.fogColor.value.setHex(fogCol);
      gm.uniforms.fogNear.value = fogNear;
      gm.uniforms.fogFar.value = fogFar;
      gm.uniforms.uSky.value.setHex(night ? 0x263d5e : 0xd7ebfa);
    }
    if (night) {
      if (scene.fog) { scene.fog.color.setHex(fogCol); scene.fog.near = fogNear; scene.fog.far = fogFar; }
      skyUniforms.uNight.value = 1;
      hemi.color.setHex(0x5b78a8); hemi.groundColor.setHex(0x27344a); hemi.intensity = 1.02;
      sunLight.color.setHex(0xaec4f0); sunLight.intensity = 1.2;
      sunLight.position.set(62, 98, -48);
      fillLight.color.setHex(0xff9a5c); fillLight.intensity = 0.3;
      fillLight.position.set(-70, 42, 80);
      for (const m of FACADE_MATS) m.emissiveIntensity = 0.5;
      M.lamp.emissiveIntensity = 2.7;
      M.lamp.color.setHex(0xffe2a8);
      M.court.color.setHex(0x8a7f80);
      M.cloud.color.setHex(0x33415f); M.cloud.opacity = 0.32;
      M.star.opacity = 0.92; stars.visible = true;
      M.sun.opacity = 0; M.moon.opacity = 0.95;
      renderer.toneMappingExposure = 1.14;
    } else {
      if (scene.fog) { scene.fog.color.setHex(fogCol); scene.fog.near = fogNear; scene.fog.far = fogFar; }
      skyUniforms.uNight.value = 0;
      hemi.color.setHex(0xe4effc); hemi.groundColor.setHex(0xa5a48c); hemi.intensity = 1.0;
      sunLight.color.setHex(0xfff5e4); sunLight.intensity = 2.45;
      sunLight.position.set(-80, 110, 74);
      fillLight.color.setHex(0xbfd6ee); fillLight.intensity = 0.4;
      fillLight.position.set(90, 48, -50);
      for (const m of FACADE_MATS) m.emissiveIntensity = 0;
      M.lamp.emissiveIntensity = 0.25;
      M.lamp.color.setHex(0xfff0d0);
      M.court.color.setHex(0xffffff);
      M.cloud.color.setHex(0xffffff); M.cloud.opacity = 0.8;
      M.star.opacity = 0; stars.visible = false;
      M.sun.opacity = 0.95; M.moon.opacity = 0;
      renderer.toneMappingExposure = 1.05;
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
  controls.target.set(0, 6.8, 64);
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
  const OUTSIDE_POS = V3(-12, 10, 104);
  const OUTSIDE_TGT = V3(2, 6.5, 64);
  const ENTER_POS = new THREE.CatmullRomCurve3([
    V3(22, 10.5, 110), V3(10, 9.6, 93), V3(-4, 8.6, 72), V3(0, 6.4, 63.6),
    V3(5.8, 8, 56), V3(9.6, 10, 50.6), V3(4, 15, 29)
  ], false, 'catmullrom', 0.5);
  const ENTER_TGT = new THREE.CatmullRomCurve3([
    V3(0, 6.8, 64), V3(0, 7.6, 48), V3(0, 9.2, 20), V3(0, 10, -20)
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
    /* camera sits behind Academic Block 2 on the +x / −z side, looking down ~51°
       across the garden toward the gate (matches the official aerial orientation) */
    const target = V3(-4, 2, 6);
    const off = V3(58, 78, -22.6).multiplyScalar(1.6 * overviewScale());
    const endPos = target.clone().add(off);
    setStatus(reduced ? 'Complete overview · static frame' : 'Pulling back to the complete overview…');
    updateUI();
    startTween({
      posCurve: arcCurve(camera.position.clone(), endPos, 0.06),
      tgtCurve: new THREE.CatmullRomCurve3([controls.target.clone(), controls.target.clone().lerp(target, 0.5), target.clone()], false, 'catmullrom', 0.3),
      fovEnd: fovFit(44),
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
    updateLabels();
    /* keep the drifting clouds out of the high overview shots so they never blot out the campus */
    const showClouds = camera.position.y < 72;
    if (clouds.length && clouds[0].visible !== showClouds) for (const c of clouds) c.visible = showClouds;
    /* A frame that rebuilds the static shadow map also pays for that shadow pass;
       render it first, then measure a clean steady-state frame so getState() always
       reports the same ~71-call / ~111k-triangle budget (day or night). */
    const shadowDirty = renderer.shadowMap.needsUpdate === true;
    renderer.info.reset();
    if (composer) composer.render();
    else renderer.render(scene, camera);
    if (shadowDirty) {
      renderer.info.reset();
      if (composer) composer.render();
      else renderer.render(scene, camera);
    }
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  }
  function step(dt, tSec) {
    clock += dt;
    shaderTime.value += dt;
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
    }, { threshold: 0 });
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
  camera.fov = fovFit(50);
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
