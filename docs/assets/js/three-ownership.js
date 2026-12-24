/* RustRush 2.0 — Ownership Engine (Three.js 0.187)
   Monochrome motion ONLY: warm ink / chrome neutrals plus the rust-orange ramp
   (#FF5A1F, #FF8A4F, #FFC29E, #7A2A0C). No teal, violet, blue, pink or rainbow.

   HOW RUST OWNERSHIP MAPS TO THE 3D SCENE
   ----------------------------------------
   - Two memory pedestals (a at x=-1.7, b at x=+1.7) are the two stack slots.
   - The glowing icosahedron above a pedestal is the heap value (a `String`).
   - Exactly one glowing value exists: Rust gives every value a single owner.
   - `let b = a` (step "move"): the value hops in an arc from a to b and the
     old slot dims. Using `a` afterwards would be a compile error (use after move).
   - Shared borrows (`&a`): thin pale orbit rings around the value; each active
     reader is a small token sphere orbiting in the same plane. Many readers
     may coexist and none of them can mutate the value.
   - Mutable borrow (`&mut a`): one deeper-rust (#7A2A0C) ring orbits the value
     to mark exclusive write access. The UI never lets it coexist with readers.
   - Conflict (step "conflict" / state.error): the borrow checker rejects the
     access. The value shakes and a wireframe shield flashes for ~700ms — the
     compiler blocking an unsafe alias (shared + mutable at the same time).
   - Drop (step "drop" / state.dropped): the owner left scope. The value shrinks,
     sinks into its pedestal, spins down and fades — deterministic cleanup with
     no garbage collector. A ring wave marks the freed slot.
   - Reset / borrowing released: rings and tokens fade out smoothly.
*/
(async () => {
  'use strict';
  const stage = document.getElementById('ownershipStage');
  const canvas = document.getElementById('ownershipCanvas');
  const fallback = document.getElementById('ownershipFallback');
  if (!stage || !canvas) return;

  /* The Learn tab is hidden on first load. Do not spend CPU, network or GPU
     memory building a scene nobody can see: wait until the user opens Learn. */
  let viewActive = !document.body.dataset.view || document.body.dataset.view === 'learn';
  if (!viewActive) {
    await new Promise(resolve => {
      const onView = e => {
        if (e.detail && e.detail.name === 'learn') {
          window.removeEventListener('rustrush:view', onView);
          viewActive = true;
          resolve();
        }
      };
      window.addEventListener('rustrush:view', onView);
    });
  }

  /* ---------- loop / failure state ---------- */
  let running = false;
  let raf = 0;
  let lost = false;
  let shieldTimer = 0;
  let lastDraw = 0;
  let frameMs = 1000 / (window.innerWidth < 700 ? 24 : 30);
  let dprCap = window.innerWidth < 700 ? 1 : 1.5;

  const fail = why => {
    lost = true;
    if (running) {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (shieldTimer) {
      clearTimeout(shieldTimer);
      shieldTimer = 0;
    }
    stage.classList.add('no-webgl');
    if (fallback) fallback.hidden = false;
    console.warn('[ownership]', why);
  };

  let THREE;
  try {
    THREE = await import('three');
  } catch (err) {
    fail('Three.js could not load');
    return;
  }

  let renderer;
  /* Preflight WebGL2 before constructing Three's renderer so an unavailable
     context falls back quietly instead of logging Three.js console errors. */
  let glContext = null;
  try {
    glContext = canvas.getContext('webgl2', {
      antialias: window.innerWidth >= 700,
      alpha: true,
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
      antialias: window.innerWidth >= 700,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    fail('WebGL is unavailable');
    return;
  }

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    fail('WebGL context lost');
  });

  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  /* ---------- palette: warm neutrals + one rust-orange ramp ---------- */
  const C = {
    ink: 0x241813,
    inkDeep: 0x140b08,
    steel: 0x5d4a3f,
    steelDim: 0x3a2a22,
    chrome: 0x9b8577,
    chromeDim: 0x6f5b4e,
    rustDeep: 0x7a2a0c,
    ember: 0xff5a1f,
    glow: 0xff8a4f,
    pale: 0xffc29e
  };
  const cLabelIdle = new THREE.Color(0x8f7b6d);
  const cLabelActive = new THREE.Color(C.pale);
  const cRimIdle = new THREE.Color(C.chromeDim);
  const cRimActive = new THREE.Color(C.ember);

  /* ---------- renderer-independent constants ---------- */
  const SLOT_X = { a: -1.7, b: 1.7 };
  const HOVER_Y = 0.96;
  const MAX_TOKENS = 6;              // visual pool; the UI only reaches 2 readers
  const SHIELD_MS = 700;             // conflict shield flash duration
  const CONFLICT_SEC = SHIELD_MS / 1000;
  const HOP_DUR = 0.62;
  const DROP_WAVE_DUR = 0.75;

  /* ---------- state ---------- */
  let current = { owner: 'a', shared: 0, mutable: false, dropped: false, error: false };
  let lastSlot = 'a';
  let dropAnchorX = SLOT_X.a;

  function normalizeState(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    const owner = s.owner === 'a' || s.owner === 'b' ? s.owner : null;
    const n = Number(s.shared);
    return {
      owner,
      shared: Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0,
      mutable: !!s.mutable,
      dropped: !!s.dropped,
      error: !!s.error
    };
  }

  /* Same priority learn.js uses when it chooses the event step. */
  function inferStep(prev, next) {
    if (next.error) return 'conflict';
    if (next.dropped) return 'drop';
    if (next.owner && next.owner !== prev.owner) return 'move';
    if (next.mutable) return 'mut';
    if (next.shared) return 'borrow';
    return 'own';
  }

  /* ---------- scene, camera, environment ---------- */
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x160d09, 0.032);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.set(0, 1.9, 7.6);
  camera.lookAt(0, 0.42, 0);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xffe1c4, 0x140805, 0.6);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xfff0e0, 2.3);
  keyLight.position.set(3, 5, 6);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(C.ember, 18, 16, 2);
  rimLight.position.set(-3.4, 1.8, -2.4);
  scene.add(rimLight);

  /* Soft studio reflections for the chrome/ink metals. Non-fatal: lights alone
     still carry the scene if the addon cannot be fetched. */
  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch (_) { /* lights still carry the scene */ }

  /* ---------- helpers: canvas textures, damping ---------- */
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  function makeLabelTexture(char) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(255,255,255,0.78)';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(64, 64, 51, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.font = '700 66px ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(char, 64, 67);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  function makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,194,158,0.95)');
      grad.addColorStop(0.32, 'rgba(255,138,79,0.42)');
      grad.addColorStop(0.7, 'rgba(255,90,31,0.12)');
      grad.addColorStop(1, 'rgba(255,90,31,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /* ---------- shared materials ---------- */
  const bodyMat = new THREE.MeshStandardMaterial({ color: C.ink, metalness: 0.85, roughness: 0.34 });
  const plateMat = new THREE.MeshStandardMaterial({ color: C.steel, metalness: 0.92, roughness: 0.28 });
  const footMat = new THREE.MeshBasicMaterial({ color: 0x8a6a55, transparent: true, opacity: 0.32, depthWrite: false });

  /* ---------- floor grid (warm, subtle depth cue) ---------- */
  const grid = new THREE.GridHelper(14, 28, 0x5a2a16, 0x241410);
  grid.position.y = -1.0;
  grid.material.transparent = true;
  grid.material.opacity = 0.26;
  scene.add(grid);

  /* ---------- pedestals: the two memory slots ---------- */
  const pedestalGeo = new THREE.CylinderGeometry(0.72, 0.86, 0.34, 40);
  const plateGeo = new THREE.CylinderGeometry(0.6, 0.66, 0.06, 40);
  const rimGeo = new THREE.TorusGeometry(0.69, 0.026, 8, 72);
  const glowDiscGeo = new THREE.CircleGeometry(0.54, 36);
  const footGeo = new THREE.TorusGeometry(0.94, 0.009, 6, 72);

  function makePedestal(key) {
    const x = SLOT_X[key];
    const group = new THREE.Group();
    group.position.x = x;

    const body = new THREE.Mesh(pedestalGeo, bodyMat);
    body.position.y = -0.8;
    group.add(body);

    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = -0.6;
    group.add(plate);

    const rimMat = new THREE.MeshStandardMaterial({
      color: C.chromeDim, emissive: C.ember, emissiveIntensity: 0.06,
      metalness: 0.8, roughness: 0.3
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.6;
    group.add(rim);

    const glowMat = new THREE.MeshBasicMaterial({
      color: C.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const glow = new THREE.Mesh(glowDiscGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.565;
    glow.visible = false;
    group.add(glow);

    const foot = new THREE.Mesh(footGeo, footMat);
    foot.rotation.x = Math.PI / 2;
    foot.position.y = -0.975;
    group.add(foot);

    /* Canvas-generated sprite label ("a" / "b"), tinted to the ramp. */
    const labelMat = new THREE.SpriteMaterial({
      map: makeLabelTexture(key), transparent: true, depthWrite: false,
      color: cLabelIdle.clone(), opacity: 0.62
    });
    const label = new THREE.Sprite(labelMat);
    label.position.set(0, -0.8, 1.04);
    label.scale.set(0.54, 0.54, 1);
    group.add(label);

    scene.add(group);
    return { group, rimMat, glow, glowMat, labelMat };
  }

  const slotA = makePedestal('a');
  const slotB = makePedestal('b');

  /* ---------- rig: follows the active owner's pedestal ---------- */
  const rig = new THREE.Group();
  rig.position.set(SLOT_X.a, HOVER_Y, 0);
  scene.add(rig);

  /* ---------- the owned value: glowing icosahedron + glow + light ---------- */
  const value = new THREE.Group();
  rig.add(value);

  const coreMat = new THREE.MeshStandardMaterial({
    color: C.ember, emissive: C.ember, emissiveIntensity: 0.95,
    metalness: 0.5, roughness: 0.22, flatShading: true, transparent: true, opacity: 1
  });
  const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), coreMat);
  value.add(coreMesh);

  const shellMat = new THREE.MeshBasicMaterial({
    color: C.pale, wireframe: true, transparent: true, opacity: 0.3, depthWrite: false
  });
  const shellMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.57, 1), shellMat);
  value.add(shellMesh);

  const glowMat = new THREE.SpriteMaterial({
    map: makeGlowTexture(), transparent: true, opacity: 0.48,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.scale.set(2.2, 2.2, 1);
  glowSprite.position.z = -0.15;
  value.add(glowSprite);

  const valueLight = new THREE.PointLight(C.glow, 5.2, 5.5, 2);
  valueLight.position.set(0, 0.15, 0.45);
  value.add(valueLight);

  /* ---------- borrow visuals ----------
     Shared borrow: pale thin rings + one orbiting token sphere per reader.
     Mutable borrow: exactly one deeper-rust (#7A2A0C) ring, orbiting the other way. */
  const sharedTilt = new THREE.Group();
  sharedTilt.rotation.set(1.08, 0.32, 0.08);
  rig.add(sharedTilt);
  const sharedSpin = new THREE.Group();
  sharedTilt.add(sharedSpin);

  const sharedRingMat1 = new THREE.MeshBasicMaterial({ color: C.pale, transparent: true, opacity: 0, depthWrite: false });
  const sharedRingMat2 = new THREE.MeshBasicMaterial({ color: C.chrome, transparent: true, opacity: 0, depthWrite: false });
  const sharedRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.011, 6, 80), sharedRingMat1);
  sharedRing1.rotation.x = Math.PI / 2;
  sharedRing1.visible = false;
  sharedSpin.add(sharedRing1);
  const sharedRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.009, 6, 80), sharedRingMat2);
  sharedRing2.rotation.x = Math.PI / 2;
  sharedRing2.visible = false;
  sharedSpin.add(sharedRing2);

  const tokenGeo = new THREE.SphereGeometry(0.082, 14, 10);
  const tokenMat = new THREE.MeshStandardMaterial({
    color: C.pale, emissive: C.glow, emissiveIntensity: 0.45, metalness: 0.45, roughness: 0.26
  });
  const tokens = [];
  for (let i = 0; i < MAX_TOKENS; i++) {
    const tok = new THREE.Mesh(tokenGeo, tokenMat);
    tok.visible = false;
    sharedSpin.add(tok);
    tokens.push(tok);
  }

  const mutTilt = new THREE.Group();
  mutTilt.rotation.set(0.82, -0.48, -0.3);
  rig.add(mutTilt);
  const mutSpin = new THREE.Group();
  mutTilt.add(mutSpin);
  const mutMat = new THREE.MeshStandardMaterial({
    color: C.rustDeep, emissive: C.ember, emissiveIntensity: 0.5,
    metalness: 0.65, roughness: 0.3, transparent: true, opacity: 0, depthWrite: false
  });
  const mutRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.03, 8, 96), mutMat);
  mutRing.rotation.x = Math.PI / 2;
  mutRing.visible = false;
  mutSpin.add(mutRing);

  /* ---------- wireframe shield: conflict flash ---------- */
  const shieldMat = new THREE.MeshBasicMaterial({
    color: C.glow, wireframe: true, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), shieldMat);
  shield.visible = false;
  shield.renderOrder = 6;
  rig.add(shield);

  /* ---------- drop wave ring (marks the freed slot) ---------- */
  const dropWaveMat = new THREE.MeshBasicMaterial({
    color: C.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide
  });
  const dropWaveMesh = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 40), dropWaveMat);
  dropWaveMesh.rotation.x = -Math.PI / 2;
  dropWaveMesh.position.set(SLOT_X.a, -0.555, 0);
  dropWaveMesh.visible = false;
  scene.add(dropWaveMesh);

  /* ---------- animation bookkeeping ---------- */
  let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let night = document.body.classList.contains('night');
  let visible = true;
  let clock = 0;
  let last = 0;
  let dropProg = 0;        // 0 = present, 1 = fully dropped/hidden
  let conflictT = 0;       // seconds remaining on the shield/shake flash
  let shieldStatic = false; // reduced-motion: shield held for 700ms, single frames
  let sharedMix1 = 0, sharedMix2 = 0, mutMix = 0, visA = 0, visB = 0;
  const tokenMix = new Array(MAX_TOKENS).fill(0);
  const hop = { active: false, t: 0, dur: HOP_DUR, fromX: SLOT_X.a, toX: SLOT_X.a };
  const dropWave = { active: false, p: 1, x: SLOT_X.a };

  /* ---------- theme: warm fog / environment intensity, day vs night ---------- */
  const THEME = {
    night: { fog: 0x0a0706, density: 0.048, env: 0.34, hemi: 0.42, key: 1.9, rim: 13, exposure: 1.0, grid: 0.2 },
    day: { fog: 0x160d09, density: 0.03, env: 0.56, hemi: 0.62, key: 2.35, rim: 18, exposure: 1.1, grid: 0.3 }
  };
  let booted = false;

  function applyTheme(isNight) {
    night = !!isNight;
    const t = night ? THEME.night : THEME.day;
    scene.fog.color.setHex(t.fog);
    scene.fog.density = t.density;
    scene.environmentIntensity = t.env;
    hemi.intensity = t.hemi;
    keyLight.intensity = t.key;
    rimLight.intensity = t.rim;
    renderer.toneMappingExposure = t.exposure;
    grid.material.opacity = t.grid;
    if (booted && !running && visible && !document.hidden) renderOnce();
  }

  /* ---------- pedestal paint ---------- */
  function paintSlot(slot, k) {
    slot.rimMat.color.copy(cRimIdle).lerp(cRimActive, k);
    slot.rimMat.emissiveIntensity = 0.06 + k * (0.95 + 0.12 * Math.sin(clock * 2.4));
    slot.glowMat.opacity = k * (0.26 + 0.05 * Math.sin(clock * 2.0));
    slot.glow.visible = k > 0.012;
    slot.labelMat.color.copy(cLabelIdle).lerp(cLabelActive, k);
    slot.labelMat.opacity = 0.6 + 0.4 * k;
  }

  /* ---------- one frame of animation (snap=true applies state instantly) ---------- */
  function updateScene(dt, snap) {
    if (!snap) clock += dt;
    const s = current;
    const hasValue = !s.dropped && (s.owner === 'a' || s.owner === 'b');
    const owner = hasValue ? s.owner : null;
    const targetX = hasValue ? SLOT_X[owner] : dropAnchorX;
    const drift = (a, b, k) => (snap ? b : damp(a, b, k, dt));

    if (!snap && conflictT > 0) conflictT = Math.max(0, conflictT - dt);

    /* Move: hop in a small arc from slot a to slot b. Otherwise damp (lerp). */
    let lift = 0;
    if (!snap && hop.active) {
      hop.t += dt;
      const k = Math.min(1, hop.t / hop.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      rig.position.x = hop.fromX + (hop.toX - hop.fromX) * e;
      lift = Math.sin(Math.PI * k) * 0.6;
      if (k >= 1) {
        hop.active = false;
        rig.position.x = hop.toX;
      }
    } else {
      if (snap) {
        hop.active = false;
        rig.position.x = targetX;
      } else {
        rig.position.x = damp(rig.position.x, targetX, 7, dt);
      }
    }
    rig.position.y = HOVER_Y + (snap ? 0 : Math.sin(clock * 1.55) * 0.065 + lift);
    rig.position.z = 0;

    /* Drop: progress 0→1 shrinks, sinks, spins down and fades the value. */
    dropProg = drift(dropProg, hasValue ? 0 : 1, hasValue ? 7.5 : 5.2);
    if (hasValue && (snap || dropProg < 0.004)) dropProg = 0;
    if (!hasValue && (snap || dropProg > 0.994)) dropProg = 1;

    /* Conflict timers. In reduced-motion snap mode a static shield is shown. */
    const shielding = !snap && conflictT > 0;
    const frac = shielding ? 1 - conflictT / CONFLICT_SEC : 1;
    const shake = shielding ? Math.max(0, conflictT / CONFLICT_SEC) : 0;

    /* Active owner pedestal / label highlight. */
    visA = drift(visA, hasValue && owner === 'a' ? 1 : 0, 8);
    visB = drift(visB, hasValue && owner === 'b' ? 1 : 0, 8);
    paintSlot(slotA, visA);
    paintSlot(slotB, visB);

    /* Value: spin, breathe, shake on conflict, dissolve on drop. */
    value.visible = dropProg < 0.999;
    value.scale.setScalar(Math.max(0.001, 1 - dropProg * 0.95));
    value.position.set(shielding ? Math.sin(clock * 56) * 0.085 * shake : 0, -dropProg * 1.0, 0);
    value.rotation.z = shielding ? Math.sin(clock * 44) * 0.14 * shake : 0;
    coreMesh.rotation.set(Math.sin(clock * 0.7) * 0.2, clock * 0.55 + dropProg * 13, 0);
    shellMesh.rotation.set(clock * 0.24, -clock * 0.78 - dropProg * 9, clock * 0.16);
    coreMat.opacity = 1 - dropProg;
    coreMat.emissiveIntensity = 0.92 + Math.sin(clock * 2.3) * 0.12 + shake * 0.55;
    shellMat.opacity = 0.3 * (1 - dropProg);
    glowMat.opacity = (0.46 + Math.sin(clock * 2.0) * 0.07 + shake * 0.3) * (1 - dropProg);
    const gs = 2.2 + Math.sin(clock * 1.9) * 0.12 + shake * 0.55;
    glowSprite.scale.set(gs, gs, 1);
    valueLight.intensity = (5.2 + Math.sin(clock * 2.5) * 1.3 + shake * 6) * (1 - dropProg);

    /* Shield flash (~700ms) or static shield under reduced motion. */
    if (shielding) {
      shield.visible = true;
      const pop = 1 - Math.pow(1 - Math.min(1, frac * 1.7), 3);
      shield.scale.setScalar(0.84 + pop * 0.32);
      shield.rotation.y += dt * 2.6;
      const flick = Math.sin(frac * Math.PI * 7);
      shieldMat.opacity = (1 - frac) * (0.58 + 0.38 * flick * flick);
    } else if (snap && shieldStatic) {
      shield.visible = true;
      shield.scale.setScalar(1.02);
      shieldMat.opacity = 0.72;
    } else {
      shield.visible = false;
      shieldMat.opacity = 0;
    }

    /* Drop wave ring. */
    if (snap) dropWave.active = false;
    if (dropWave.active) {
      dropWave.p += dt / DROP_WAVE_DUR;
      if (dropWave.p >= 1) {
        dropWave.p = 1;
        dropWave.active = false;
      }
    }
    dropWaveMesh.visible = dropWave.active;
    if (dropWave.active) {
      dropWaveMesh.position.x = dropWave.x;
      dropWaveMesh.scale.setScalar(0.7 + dropWave.p * 1.9);
      dropWaveMat.opacity = (1 - dropWave.p) * 0.62;
    } else {
      dropWaveMat.opacity = 0;
    }

    /* Borrow orbit rings + reader tokens + exclusive mutable ring. */
    const canBorrow = hasValue;
    sharedMix1 = drift(sharedMix1, canBorrow && s.shared >= 1 ? 1 : 0, 9);
    sharedMix2 = drift(sharedMix2, canBorrow && s.shared >= 2 ? 1 : 0, 9);
    mutMix = drift(mutMix, canBorrow && s.mutable ? 1 : 0, 9);
    if (!snap) {
      sharedSpin.rotation.y += dt * 0.85;
      mutSpin.rotation.y -= dt * 0.55;
    }
    sharedRing1.visible = sharedMix1 > 0.012;
    sharedRing1.scale.setScalar(0.82 + 0.18 * sharedMix1);
    sharedRingMat1.opacity = 0.55 * sharedMix1;
    sharedRing2.visible = sharedMix2 > 0.012;
    sharedRing2.scale.setScalar(0.82 + 0.18 * sharedMix2);
    sharedRingMat2.opacity = 0.4 * sharedMix2;

    const shown = Math.max(1, Math.min(MAX_TOKENS, s.shared));
    for (let i = 0; i < MAX_TOKENS; i++) {
      tokenMix[i] = drift(tokenMix[i], canBorrow && i < s.shared ? 1 : 0, 10);
      const m = tokenMix[i];
      const tok = tokens[i];
      tok.visible = m > 0.015;
      tok.scale.setScalar(Math.max(0.001, m));
      const a = (i / shown) * Math.PI * 2;
      tok.position.set(Math.cos(a) * 0.82, 0, Math.sin(a) * 0.82);
      tok.rotation.y = clock * 1.4;
    }

    mutRing.visible = mutMix > 0.012;
    mutRing.scale.setScalar(0.84 + 0.16 * mutMix);
    mutMat.opacity = 0.92 * mutMix;
    mutMat.emissiveIntensity = 0.42 + 0.16 * Math.sin(clock * 3.0);
  }

  function snapInstant() {
    updateScene(0, true);
  }

  function renderOnce() {
    if (lost) return;
    renderer.render(scene, camera);
  }

  /* ---------- loop control: pause off-screen / hidden / reduced / lost ---------- */
  function shouldRun() {
    return !reduced && visible && viewActive && !document.hidden && !lost;
  }

  function syncLoop() {
    const should = shouldRun();
    if (should && !running) {
      running = true;
      last = performance.now();
      lastDraw = last - frameMs;
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - lastDraw < frameMs) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)) || 0.016;
    last = now;
    lastDraw = now;
    updateScene(dt, false);
    renderOnce();
  }

  /* ---------- applying ownership state ---------- */
  function clearShieldTimer() {
    if (shieldTimer) {
      clearTimeout(shieldTimer);
      shieldTimer = 0;
    }
  }

  function applyState(raw, step, initial) {
    const next = normalizeState(raw);
    if (lost) {
      current = next;
      return { ...current };
    }
    const prev = current;
    const inferred = step || inferStep(prev, next);
    const validOwner = next.owner === 'a' || next.owner === 'b' ? next.owner : null;
    const hadValue = !prev.dropped && (prev.owner === 'a' || prev.owner === 'b');
    const hasValue = !next.dropped && validOwner !== null;
    const ownerChanged = hasValue && validOwner !== prev.owner;
    const moving = !initial && hasValue && (inferred === 'move' || (ownerChanged && hadValue));
    const conflict = !initial && (inferred === 'conflict' || next.error);
    const losingValue = !initial && hadValue && !hasValue;

    if (initial) {
      if (validOwner) lastSlot = validOwner;
      if (!hasValue) dropAnchorX = SLOT_X[lastSlot];
    } else {
      if (losingValue) {
        /* Value was dropped (or vanished): anchor it where it currently is. */
        hop.active = false;
        dropAnchorX = rig.position.x;
        if (!reduced) {
          dropWave.active = true;
          dropWave.p = 0;
          dropWave.x = dropAnchorX;
        }
      }
      if (validOwner) lastSlot = validOwner;
    }

    current = next;

    /* Move: start the hop arc from the current visual position. */
    if (!initial && moving && !reduced) {
      const tx = SLOT_X[validOwner];
      if (Math.abs(tx - rig.position.x) > 0.06 || hop.active) {
        hop.active = true;
        hop.t = 0;
        hop.fromX = rig.position.x;
        hop.toX = tx;
      }
    }
    if (!hasValue) hop.active = false;

    /* Conflict: flash shield + shake for ~700ms (or one held frame if reduced). */
    if (conflict) {
      if (reduced) {
        shieldStatic = true;
        clearShieldTimer();
        shieldTimer = setTimeout(() => {
          shieldTimer = 0;
          shieldStatic = false;
          if (lost || !reduced) return;
          snapInstant();
          renderOnce();
        }, SHIELD_MS);
      } else {
        shieldStatic = false;
        clearShieldTimer();
        conflictT = CONFLICT_SEC;
      }
    } else if (!initial && !next.error) {
      conflictT = 0;
      shieldStatic = false;
      clearShieldTimer();
    }

    if (reduced || initial) {
      snapInstant();
      renderOnce();
    }
    syncLoop();
    return { ...current };
  }

  /* ---------- sizing (DPR capped at 1.5; keep both slots in view) ---------- */
  function size() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    dprCap = w < 700 ? 1 : 1.5;
    frameMs = 1000 / (w < 700 ? 24 : 30);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const fit = Math.max(1, 1.28 / camera.aspect);
    camera.position.set(0, 1.9, 7.6 * fit);
    camera.lookAt(0, 0.42, 0);
    camera.updateProjectionMatrix();
  }

  /* ---------- reduced motion changes live ---------- */
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  function onReduceChange(e) {
    reduced = !!e.matches;
    if (reduced) {
      hop.active = false;
      conflictT = 0;
      shieldStatic = false;
      clearShieldTimer();
      dropWave.active = false;
      snapInstant();
      renderOnce();
    } else {
      shieldStatic = false;
      clearShieldTimer();
    }
    syncLoop();
  }
  if (reduceQuery.addEventListener) reduceQuery.addEventListener('change', onReduceChange);
  else if (reduceQuery.addListener) reduceQuery.addListener(onReduceChange);

  /* ---------- external events ---------- */
  window.addEventListener('rustrush:ownership', e => {
    const d = e && e.detail ? e.detail : {};
    applyState(d.state, d.step, false);
  });

  window.addEventListener('rustrush:theme', e => {
    applyTheme(!!(e && e.detail && e.detail.night));
  });

  /* ---------- pause when off-screen or tab hidden ---------- */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      const entry = entries[0];
      visible = !!(entry && entry.isIntersecting);
      syncLoop();
    }, { rootMargin: '80px', threshold: 0.01 }).observe(stage);
  }
  document.addEventListener('visibilitychange', () => {
    syncLoop();
    if (!document.hidden && reduced && booted) renderOnce();
  });
  window.addEventListener('rustrush:view', e => {
    viewActive = !e.detail || e.detail.name === 'learn';
    syncLoop();
  });

  /* ---------- resize ---------- */
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      size();
      if (!running) renderOnce();
    }).observe(stage);
  } else {
    window.addEventListener('resize', () => {
      size();
      if (!running) renderOnce();
    });
  }

  /* ---------- boot ---------- */
  applyTheme(night);
  size();

  let bootState = { owner: 'a', shared: 0, mutable: false, dropped: false, error: false };
  try {
    if (window.RustLearn && typeof window.RustLearn.ownershipState === 'function') {
      bootState = window.RustLearn.ownershipState() || bootState;
    }
  } catch (_) { /* default state matches learn.js initial state */ }

  applyState(bootState, null, true);
  booted = true;
  renderOnce();
  syncLoop();

  window.RustOwnershipScene = {
    ready: true,
    state: () => ({ ...current }),
    status: () => ({ running, visible, viewActive, reduced, lost }),
    apply: (state, step) => applyState(state, step, false)
  };
})();
