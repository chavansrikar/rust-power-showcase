/* RustRush 2.0 — Ferris Reactor (Three.js 0.187)
   Monochrome motion: ink / warm chrome neutrals with a single rust-orange ramp.
   The mascot is a sculpted procedural Ferris crab on an obsidian turntable:
   glossy clearcoat carapace, jointed walking legs (4 pairs), hinged pincers,
   eyestalks, antennae, studio lighting + PMREM environment reflections.
   Progressive: if Three.js or WebGL is unavailable the stage falls back to a
   readable card and every other demo on the page keeps working. */
(async () => {
  'use strict';
  const stage = document.getElementById('reactorStage');
  const canvas = document.getElementById('reactorCanvas');
  if (!stage || !canvas) return;

  const fallback = document.getElementById('reactorFallback');
  const fpsEl = document.getElementById('reactorFps');
  const igniteBtn = document.getElementById('reactorIgnite');
  const pauseBtn = document.getElementById('reactorPause');
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reduceQuery.matches;
  let lost = false;

  /* Do not build WebGL on tabs where the hero cannot be seen. */
  let viewActive = !document.body.dataset.view || document.body.dataset.view === 'home';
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

  const fail = why => {
    stage.classList.add('no-webgl');
    if (fallback) fallback.hidden = false;
    if (fpsEl) fpsEl.textContent = 'THREE.JS · STATIC';
    if (pauseBtn) pauseBtn.disabled = true;
    console.warn('[reactor]', why);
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

  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x120a08, 0.045);
  const FOV = 38;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.set(0, 1.25, 8);
  camera.lookAt(0, -0.16, 0);
  let camDist = 7.6;

  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.85;
    pmrem.dispose();
  } catch (_) {
    /* Without an environment the lights still carry the scene. */
  }

  /* ---------- palette: one rust hue ramp + ink / warm chrome ---------- */
  const C = {
    ink: 0x221610,
    chrome: 0xc9bdb1,
    steel: 0x6b584c,
    rust: 0xc2410c,
    claw: 0xd14a14,
    leg: 0xb03c11,
    darkRust: 0x7a2a0c,
    joint: 0xd9bd9f,
    ember: 0xff5a1f,
    glow: 0xff8a4f,
    pale: 0xffc29e
  };

  /* ---------- procedural micro-textures (cheap, generated once) ---------- */
  function makeShellBump() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 256, 256);
    let seed = 1337;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 800; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const r = 0.8 + rnd() * 4.5;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.09)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 2);
    return t;
  }

  function makeShadowTex() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    g.addColorStop(0, 'rgba(0,0,0,.68)');
    g.addColorStop(0.5, 'rgba(0,0,0,.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const shellBump = makeShellBump();

  /* ---------- physically-based materials ---------- */
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: C.rust, roughness: 0.36, metalness: 0.3,
    clearcoat: 0.9, clearcoatRoughness: 0.18,
    bumpMap: shellBump, bumpScale: 0.022, envMapIntensity: 1.15
  });
  const clawMat = new THREE.MeshPhysicalMaterial({
    color: C.claw, roughness: 0.3, metalness: 0.25,
    clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.2
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: C.leg, roughness: 0.38, metalness: 0.3, envMapIntensity: 1.1
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: C.darkRust, roughness: 0.34, metalness: 0.35, envMapIntensity: 1.1
  });
  const jointMat = new THREE.MeshStandardMaterial({ color: C.joint, metalness: 0.5, roughness: 0.34 });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c0705, roughness: 0.05, metalness: 0.05,
    clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.7
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: C.chrome, metalness: 1, roughness: 0.18 });
  const steelMat = new THREE.MeshStandardMaterial({ color: C.steel, metalness: 0.9, roughness: 0.32 });
  const inkMat = new THREE.MeshStandardMaterial({ color: C.ink, metalness: 0.85, roughness: 0.3 });
  const platformMat = new THREE.MeshStandardMaterial({
    color: 0x150d09, metalness: 0.65, roughness: 0.42, envMapIntensity: 0.55
  });
  const ringDimMat = new THREE.MeshStandardMaterial({
    color: 0x7d6a5c, metalness: 0.85, roughness: 0.3,
    emissive: 0x2a150c, emissiveIntensity: 0.3
  });
  const seamMat = new THREE.MeshBasicMaterial({ color: C.glow, transparent: true, opacity: 0.85 });
  const ringGlowMat = new THREE.MeshStandardMaterial({
    color: 0x7a2a0c, emissive: C.ember, emissiveIntensity: 1.25,
    metalness: 0.4, roughness: 0.3
  });
  const ringSteelMat = new THREE.MeshStandardMaterial({
    color: 0xb9a796, metalness: 0.9, roughness: 0.25,
    emissive: 0x3a2418, emissiveIntensity: 0.4
  });

  /* ---------- geometry helpers ---------- */
  const UP = new THREE.Vector3(0, 1, 0);
  function addSegment(parent, a, b, r1, r2, mat, radial = 12) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, len, radial, 1), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    parent.add(mesh);
    return mesh;
  }
  function addCapsule(parent, a, b, radius, mat, radial = 14) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(0.01, dir.length() - radius * 0.5);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, len, 6, radial), mat);
    mesh.position.copy(a).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
    parent.add(mesh);
    return mesh;
  }
  function addSphere(parent, pos, r, mat, w = 18, h = 14) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, w, h), mat);
    mesh.position.copy(pos);
    parent.add(mesh);
    return mesh;
  }
  function fingerChain(parent, pts, radii, mat, tipMat) {
    for (let i = 0; i < pts.length - 1; i++) {
      const last = i === pts.length - 2;
      addSegment(parent, pts[i], pts[i + 1], radii[i], radii[i + 1], last ? tipMat : mat, 14);
      addSphere(parent, pts[i], radii[i] * 1.02, mat, 14, 10);
    }
    addSphere(parent, pts[pts.length - 1], radii[radii.length - 1] * 1.05, tipMat, 12, 8);
  }

  /* ================================================================
     SCENE ROOT — crab (drags/turns), orbit rig, motes, pedestal
     ================================================================ */
  const crab = new THREE.Group();
  crab.position.y = 0.02;
  scene.add(crab);

  /* ---------- carapace: wide organic shell, flatter underside ---------- */
  const shellGeo = new THREE.SphereGeometry(1, 64, 40);
  {
    const pos = shellGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const rear = Math.max(0, -z);
      const front = Math.max(0, z);
      const width = 1.46 * (1 - 0.17 * rear * rear - 0.05 * front * front * front * front);
      const depth = 1.12;
      const ny = y * (y > 0 ? 0.72 : 0.5);
      /* gentle brow lobes over the eyes */
      const brow = Math.exp(-Math.pow(Math.abs(x) - 0.26, 2) * 22) * Math.exp(-Math.pow(z - 0.72, 2) * 16) * Math.max(0, y) * 0.05;
      pos.setXYZ(i, x * width, ny + brow, z * depth);
    }
    shellGeo.computeVertexNormals();
  }
  const carapace = new THREE.Mesh(shellGeo, shellMat);
  carapace.position.y = 0.25;
  crab.add(carapace);

  /* glowing reactor seam around the shell rim */
  const seamRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.009, 8, 110), seamMat);
  seamRing.rotation.x = Math.PI / 2;
  seamRing.scale.set(1.43, 1.09, 1);
  seamRing.position.y = 0.15;
  crab.add(seamRing);

  /* ---------- mouthparts + antennae ---------- */
  [-1, 1].forEach(s => {
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), inkMat);
    plate.scale.set(0.85, 0.72, 0.42);
    plate.position.set(s * 0.12, 0.05, 1.0);
    plate.rotation.y = -s * 0.18;
    crab.add(plate);
  });
  const centrePlate = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), jointMat);
  centrePlate.scale.set(0.72, 0.6, 0.4);
  centrePlate.position.set(0, -0.02, 1.03);
  crab.add(centrePlate);

  const antennae = [];
  [-1, 1].forEach(s => {
    const g = new THREE.Group();
    g.position.set(s * 0.16, 0.2, 0.98);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(s * 0.04, 0.08, 0.12),
      new THREE.Vector3(s * 0.1, 0.2, 0.2),
      new THREE.Vector3(s * 0.18, 0.34, 0.24)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.014, 6, false), darkMat));
    addSphere(g, new THREE.Vector3(0, 0, 0), 0.04, jointMat, 10, 8);
    crab.add(g);
    antennae.push({ group: g, side: s });
  });

  /* ---------- eyestalks: glossy obsidian eyes on pale cups ---------- */
  const eyeGroup = new THREE.Group();
  [-1, 1].forEach(s => {
    const base = new THREE.Vector3(s * 0.33, 0.55, 0.78);
    const tip = new THREE.Vector3(s * 0.43, 0.86, 0.94);
    addSegment(eyeGroup, base, tip, 0.06, 0.044, legMat, 12);
    const bead = tip.clone().add(new THREE.Vector3(0, 0.07, 0.02));
    addSphere(eyeGroup, bead.clone().add(new THREE.Vector3(0, -0.045, 0)), 0.062, jointMat, 14, 10);
    addSphere(eyeGroup, bead, 0.108, eyeMat, 24, 18);
  });
  crab.add(eyeGroup);

  /* ---------- pincers: arm -> elbow -> forearm -> palm + hinged fingers ---------- */
  const claws = [];
  [-1, 1].forEach(s => {
    const shoulder = new THREE.Vector3(s * 0.82, 0.12, 0.8);
    const elbow = new THREE.Vector3(s * 1.3, 0.04, 1.16);
    const wrist = new THREE.Vector3(s * 1.52, 0.1, 1.66);
    addSphere(crab, shoulder, 0.18, jointMat, 20, 14);
    addCapsule(crab, shoulder, elbow, 0.165, clawMat, 18);
    addSphere(crab, elbow, 0.165, jointMat, 20, 14);
    addCapsule(crab, elbow, wrist, 0.18, clawMat, 18);
    addSphere(crab, wrist, 0.185, jointMat, 20, 14);

    const clawGroup = new THREE.Group();
    clawGroup.position.copy(wrist);
    const baseYaw = s * 0.34;
    const baseTilt = 0.1;
    clawGroup.rotation.set(baseTilt, baseYaw, 0);
    crab.add(clawGroup);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 22), clawMat);
    palm.scale.set(0.8, 0.68, 1.38);
    palm.position.set(0, 0.02, 0.3);
    clawGroup.add(palm);
    addSphere(clawGroup, new THREE.Vector3(0, 0, 0.06), 0.16, jointMat, 18, 12);

    /* fixed lower finger */
    fingerChain(clawGroup, [
      new THREE.Vector3(0, -0.1, 0.56),
      new THREE.Vector3(0, -0.13, 0.76),
      new THREE.Vector3(0, -0.11, 0.94),
      new THREE.Vector3(0, -0.04, 1.1)
    ], [0.115, 0.09, 0.06, 0.022], clawMat, darkMat);

    /* movable upper finger on its hinge */
    const dactyl = new THREE.Group();
    dactyl.position.set(0, 0.1, 0.5);
    clawGroup.add(dactyl);
    fingerChain(dactyl, [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.07, 0.22),
      new THREE.Vector3(0, 0.05, 0.43),
      new THREE.Vector3(0, -0.05, 0.62)
    ], [0.11, 0.085, 0.058, 0.022], clawMat, darkMat);
    addSphere(clawGroup, new THREE.Vector3(0, 0.09, 0.5), 0.1, jointMat, 16, 12);

    claws.push({ group: clawGroup, dactyl, side: s, baseYaw, baseTilt });
  });

  /* ---------- walking legs: 4 jointed pairs resting on the turntable ---------- */
  const legs = [];
  const legZ = [0.64, 0.22, -0.22, -0.64];
  const legSplay = [0.2, 0.07, -0.08, -0.24];
  [-1, 1].forEach(s => {
    legZ.forEach((z, i) => {
      const hip = new THREE.Vector3(s * 1.26, 0.06, z);
      const knee = new THREE.Vector3(s * 1.8, 0.3, z + legSplay[i] * 0.45);
      const ankle = new THREE.Vector3(s * 2.06, -0.44, z + legSplay[i]);
      const tip = new THREE.Vector3(s * 2.14, -1.13, z + legSplay[i] * 1.15);
      const legGroup = new THREE.Group();
      legGroup.position.copy(hip);
      crab.add(legGroup);
      const rel = v => v.clone().sub(hip);
      addSphere(legGroup, new THREE.Vector3(0, 0, 0), 0.13, jointMat, 16, 12);
      addCapsule(legGroup, rel(hip), rel(knee), 0.105, legMat, 14);
      addSphere(legGroup, rel(knee), 0.115, jointMat, 16, 12);
      addCapsule(legGroup, rel(knee), rel(ankle), 0.088, legMat, 14);
      addSphere(legGroup, rel(ankle), 0.092, darkMat, 14, 10);
      addSegment(legGroup, rel(ankle), rel(tip), 0.076, 0.015, darkMat, 12);
      addSphere(legGroup, rel(tip), 0.02, darkMat, 10, 8);
      legs.push({ group: legGroup, phase: i * 1.3 + (s > 0 ? 0.8 : 0), side: s });
    });
  });

  /* ---------- obsidian turntable pedestal + contact shadow ---------- */
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(2.32, 2.46, 0.16, 64), platformMat);
  platform.position.y = -1.22;
  scene.add(platform);

  const platformRim = new THREE.Mesh(new THREE.TorusGeometry(2.33, 0.016, 8, 120), ringGlowMat);
  platformRim.rotation.x = Math.PI / 2;
  platformRim.position.y = -1.138;
  scene.add(platformRim);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.2),
    new THREE.MeshBasicMaterial({ map: makeShadowTex(), transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.133, 0.05);
  scene.add(shadow);

  /* ---------- orbital reactor rings (separate from crab rotation) ---------- */
  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);
  const rings = [];
  [
    { r: 2.08, tilt: [1.25, 0.18, 0], mat: ringDimMat, speed: 0.26, tube: 0.007 },
    { r: 2.34, tilt: [0.52, 0.92, 0.4], mat: ringGlowMat, speed: -0.18, tube: 0.008 },
    { r: 2.55, tilt: [1.46, 0.08, 0.72], mat: ringDimMat, speed: 0.12, tube: 0.006 }
  ].forEach(cfg => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 8, 128), cfg.mat);
    ring.rotation.set(cfg.tilt[0], cfg.tilt[1], cfg.tilt[2]);
    orbitGroup.add(ring);
    rings.push({ mesh: ring, speed: cfg.speed });
  });

  /* ---------- orbiting motes: scale count to the device ---------- */
  const cores = navigator.hardwareConcurrency || 4;
  const COUNT = Math.max(48, Math.min(100, 36 + cores * 8));
  const positions = new Float32Array(COUNT * 3);
  const motes = [];
  for (let i = 0; i < COUNT; i++) {
    const radius = 2.25 + Math.random() * 1.65;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const x = radius * Math.sin(phi) * Math.cos(theta);
    const y = radius * Math.cos(phi) * 0.72 - 0.1;
    const z = radius * Math.sin(phi) * Math.sin(theta);
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    motes.push({ x, y, z, speed: 0.1 + Math.random() * 0.24, phase: Math.random() * 6.28 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: C.glow, size: 0.028, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  });
  const moteCloud = new THREE.Points(moteGeo, moteMat);
  scene.add(moteCloud);

  /* ---------- warm core glow behind the crab ---------- */
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const gctx = glowCanvas.getContext('2d');
  const grad = gctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,150,90,.85)');
  grad.addColorStop(0.35, 'rgba(255,90,31,.28)');
  grad.addColorStop(1, 'rgba(255,90,31,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: C.glow, transparent: true, opacity: 0.42,
    blending: THREE.AdditiveBlending, depthWrite: false
  }));
  glowSprite.scale.set(5.6, 5.6, 1);
  glowSprite.position.set(0, 0.1, -1.1);
  scene.add(glowSprite);

  /* floor grid below the pedestal */
  const grid = new THREE.GridHelper(20, 40, 0x6b2f16, 0x2a140d);
  grid.position.y = -1.36;
  grid.material.transparent = true;
  grid.material.opacity = 0.2;
  scene.add(grid);

  /* ---------- studio lighting ---------- */
  scene.add(new THREE.HemisphereLight(0xffe4cc, 0x1a0b06, 0.55));
  const key = new THREE.DirectionalLight(0xfff1e2, 3.1);
  key.position.set(3.5, 5, 6);
  scene.add(key);
  const rim = new THREE.PointLight(0xff5a1f, 44, 16, 2);
  rim.position.set(-3.2, 1.9, -3);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffd9bd, 0.55);
  fill.position.set(-4, 1.6, 4);
  scene.add(fill);

  /* ---------- interaction + loop ---------- */
  let running = false;
  let visible = true;
  let paused = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let burst = 0;
  let flash = 0;
  let yaw = 0;
  let pitch = 0;
  let targetYaw = 0;
  let targetPitch = 0;
  let spinVel = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let frames = 0;
  let fpsAt = 0;
  let lastDraw = 0;
  /* Ambient 3D does not need 60 fps. 24 fps on phones / 30 fps elsewhere
     roughly halves CPU+GPU work and heat with no visible loss for orbit motion. */
  let frameMs = 1000 / (window.innerWidth < 700 ? 24 : 30);
  let dprCap = window.innerWidth < 700 ? 1 : 1.5;
  let shedPixels = false;

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function size() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    /* Device class follows the viewport, not the stage width — desktop keeps
       30 fps / DPR 1.5 even though the hero canvas is only ~520 px wide. */
    const mobile = window.innerWidth < 700;
    frameMs = 1000 / (mobile ? 24 : 30);
    dprCap = (mobile || shedPixels) ? 1 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    /* Keep the full leg span + outer ring inside the frame on narrow phones. */
    const halfW = camera.aspect < 0.9 ? 3.35 : 3.1;
    camDist = Math.max(7.9, halfW / (Math.tan((FOV * Math.PI) / 360) * camera.aspect));
    camera.position.z = camDist;
    camera.updateProjectionMatrix();
  }

  function renderOnce() {
    renderer.render(scene, camera);
  }

  function update(dt, now) {
    clock += dt;
    burst = Math.max(0, burst - dt * 1.5);
    flash = Math.max(0, flash - dt * 2.4);
    spinVel *= 0.93;

    yaw += (targetYaw - yaw) * 0.09 + spinVel;
    pitch += (targetPitch - pitch) * 0.09;

    crab.rotation.y = yaw + clock * 0.16;
    crab.rotation.x = pitch + Math.sin(clock * 0.55) * 0.014;
    crab.position.y = 0.02 + Math.sin(clock * 1.1) * 0.02 + burst * 0.08;

    eyeGroup.rotation.y = Math.sin(clock * 0.7) * 0.06;
    eyeGroup.position.y = Math.sin(clock * 1.1 + 0.6) * 0.012;

    antennae.forEach(a => {
      a.group.rotation.x = Math.sin(clock * 2 + (a.side > 0 ? 0.6 : 0)) * 0.07 - burst * 0.14;
      a.group.rotation.z = Math.sin(clock * 1.7 + a.side) * 0.05;
    });

    claws.forEach(c => {
      c.group.rotation.x = c.baseTilt + Math.sin(clock * 1.1 + c.side) * 0.05 + burst * 0.24;
      c.group.rotation.y = c.baseYaw + Math.sin(clock * 0.8 + c.side * 1.3) * 0.04;
      c.dactyl.rotation.x = -0.12 + Math.sin(clock * 1.6 + c.side) * 0.06 - burst * 0.2;
    });

    legs.forEach(l => {
      l.group.rotation.z = Math.sin(clock * 1.2 + l.phase) * 0.028 * l.side;
      l.group.rotation.x = Math.sin(clock * 1.2 + l.phase + 1.2) * 0.02;
    });

    seamMat.color.setHex(burst > 0.02 || flash > 0.02 ? C.pale : C.glow);
    seamMat.opacity = 0.7 + Math.sin(clock * 1.8) * 0.12 + flash * 0.25;
    ringGlowMat.emissiveIntensity = 1.1 + Math.sin(clock * 2.1) * 0.2 + burst * 1.1;
    glowSprite.material.opacity = 0.38 + Math.sin(clock * 1.8) * 0.06 + flash * 0.4;
    const gs = 5.6 + Math.sin(clock * 1.8) * 0.16 + burst * 1.1;
    glowSprite.scale.set(gs, gs, 1);

    rings.forEach((r, i) => {
      r.mesh.rotation.z += r.speed * dt;
      r.mesh.rotation.y += r.speed * 0.35 * dt;
      const pulse = 1 + burst * 0.1 * (i + 1) * 0.4;
      r.mesh.scale.setScalar(pulse);
    });

    const expand = 1 + burst * 0.42;
    moteCloud.rotation.y = clock * 0.07;
    moteCloud.scale.setScalar(expand);
    moteMat.opacity = 0.5 + burst * 0.28;
    moteMat.size = 0.028 + burst * 0.012;

    camera.position.x = Math.sin(clock * 0.22) * 0.24;
    camera.position.y = 1.25 + Math.sin(clock * 0.3) * 0.05;
    camera.position.z = camDist;
    camera.lookAt(0, -0.16 + boostLook(), 0);

    renderer.render(scene, camera);

    frames++;
    if (fpsEl && now - fpsAt > 650) {
      const fps = Math.round((frames * 1000) / (now - fpsAt));
      fpsEl.textContent = `THREE.JS · 0.187 · ${fps} FPS`;
      /* If a low-power device is still struggling, shed pixels before frames. */
      if (fps > 0 && fps < 20 && dprCap > 1) {
        shedPixels = true;
        size();
      }
      frames = 0;
      fpsAt = now;
    }
  }

  /* subtle camera lift while igniting */
  function boostLook() {
    return burst * 0.06;
  }

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (now - lastDraw < frameMs) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    lastDraw = now;
    update(dt, now);
  }

  function syncLoop() {
    const should = visible && viewActive && !paused && !reduced && !document.hidden && !lost;
    if (should && !running) {
      running = true;
      last = performance.now();
      lastDraw = last - frameMs;
      frames = 0;
      fpsAt = last;
      raf = requestAnimationFrame(frame);
    } else if (!should && running) {
      running = false;
      cancelAnimationFrame(raf);
    }
  }

  function ignite() {
    burst = 1;
    flash = 1;
    spinVel += 0.045;
    if (reduced) {
      clock += 0.4;
      update(0.016, performance.now());
    }
  }

  function setPaused(next) {
    paused = next;
    if (pauseBtn) {
      pauseBtn.textContent = paused ? '▶ Resume' : '❚❚ Pause';
      pauseBtn.setAttribute('aria-pressed', String(paused));
    }
    syncLoop();
  }

  canvas.addEventListener('pointerdown', e => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    stage.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    targetYaw += dx * 0.006;
    targetPitch = clamp(targetPitch + dy * 0.004, -0.45, 0.5);
    spinVel = clamp(spinVel + dx * 0.0012, -0.08, 0.08);
  }, { passive: true });
  const endDrag = () => {
    dragging = false;
    stage.classList.remove('is-dragging');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { if (dragging) endDrag(); });

  if (igniteBtn) igniteBtn.addEventListener('click', ignite);
  if (pauseBtn) pauseBtn.addEventListener('click', () => setPaused(!paused));

  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lost = true;
    syncLoop();
    fail('WebGL context lost');
  });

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

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      syncLoop();
    }, { rootMargin: '120px' }).observe(stage);
  }

  document.addEventListener('visibilitychange', syncLoop);
  window.addEventListener('rustrush:view', e => {
    viewActive = !e.detail || e.detail.name === 'home';
    syncLoop();
  });

  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener('change', e => {
      reduced = e.matches;
      if (pauseBtn) pauseBtn.disabled = reduced;
      if (reduced) {
        syncLoop();
        renderOnce();
      } else {
        syncLoop();
      }
    });
  }

  window.addEventListener('rustrush:theme', e => {
    const night = !!(e.detail && e.detail.night);
    scene.environmentIntensity = night ? 0.68 : 0.85;
    scene.fog.color.setHex(night ? 0x08111f : 0x120a08);
    grid.material.opacity = night ? 0.15 : 0.2;
  });

  size();
  if (reduced) {
    if (fpsEl) fpsEl.textContent = 'THREE.JS · STATIC';
    if (pauseBtn) pauseBtn.disabled = true;
    renderOnce();
  } else {
    syncLoop();
  }

  window.RustReactor = {
    ready: true,
    ignite,
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    state: () => ({ paused, reduced, visible, viewActive, running, burst, yaw, pitch })
  };
})();
