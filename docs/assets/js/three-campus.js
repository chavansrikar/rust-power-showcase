/* RustRush 2.0 — ACE Engineering College, Ghatkesar · Stylized 3D Campus (Three.js 0.187)
   ------------------------------------------------------------------------------------
   A hand-built, procedural Three.js model inspired by the ACE Engineering College
   campus at Ghatkesar. This is a STYLIZED visualization, not an official campus map
   or a surveyed scale model.

   What is in the scene
   - Outer approach road + main gate with an "ACE ENGINEERING COLLEGE" sign
   - Central avenue with median, planters, lamps and a fountain plaza + tricolour flag
   - Academic Block with portico, pediment and clock tower
   - Library & Admin block with glass rotunda, Auditorium with barrel-vault roof
   - Hostels, Canteen & Student Center, Sports Ground (track + pitch + floodlights)
   - Parking with buses/cars, perimeter wall, instanced trees, clouds, stars, sun/moon

   Camera modes
   - Enter campus: smooth Catmull-Rom glide from outside the gate, under the sign,
     down the avenue to the plaza facing the Academic Block and clock tower.
   - Complete overview: high pull-back that settles into a slow orbit of the whole campus.
   - Landmark viewpoints: Main Gate, Academic Block, Library, Auditorium, Sports, Hostels, Plaza.

   Performance / accessibility
   - The module waits until the Home view is active and the stage is near the viewport
     before importing Three.js or creating a WebGL context.
   - The rAF loop runs only during transitions, drag inertia or auto-orbit; once the
     camera settles the loop stops (single re-renders happen on resize/theme/drag).
   - Theme (day/night), reduced motion, visibility and view changes are observed live.
   - If Three.js or WebGL is unavailable a readable fallback card is shown and the rest
     of the site keeps working.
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
  const viewBtns = Array.from(document.querySelectorAll('[data-campus-view]'));

  const reduceQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let reduced = !!reduceQuery.matches;
  let lost = false;
  let running = false;
  let raf = 0;
  let lastTs = 0;
  let viewActive = !document.body.dataset.view || document.body.dataset.view === 'home';
  let stageNear = false;
  let booted = false;

  /* Minimal public stub so tests / other scripts can detect the module early. */
  window.RustCampus = {
    ready: false,
    enter() {}, overview() {}, showView() {}, setOrbit() {}, setLabels() {},
    getState() { return { ready: false, lost, reduced, viewActive, stageNear, booted: false }; }
  };

  const setStatus = text => { if (statusEl) statusEl.textContent = text; };
  const fail = why => {
    lost = true;
    stopLoop();
    stage.classList.add('no-webgl');
    if (fallback) fallback.hidden = false;
    if (loadingEl) loadingEl.hidden = true;
    if (enteringEl) enteringEl.hidden = true;
    setStatus('3D needs WebGL');
    console.warn('[campus]', why);
    window.RustCampus = {
      ready: false, lost: true,
      enter() {}, overview() {}, showView() {}, setOrbit() {}, setLabels() {},
      getState() { return { ready: false, lost: true, reduced, viewActive, stageNear, booted: false }; }
    };
  };

  /* Wait for the Home view, then wait until the stage approaches the viewport. */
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

  let THREE, OrbitControls, mergeGeometries;
  try {
    THREE = await import('three');
    ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
    ({ mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js'));
  } catch (err) {
    fail('Three.js could not load');
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: window.innerWidth >= 700,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    fail('WebGL is unavailable');
    return;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('WebGL context lost'); });

  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  let night = document.body.classList.contains('night');
  let autoOrbit = false;
  let labelsOn = true;
  let mode = 'outside';       // outside | enter | overview | viewpoint
  let activeView = '';
  let tween = null;
  let interacting = false;
  let clock = 0;

  /* ---------- tiny seeded RNG for repeatable trees / windows ---------- */
  let seed = 20260722;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  /* ---------- procedural canvas textures ---------- */
  function canvasTex(w, h, draw, repeatX, repeatY) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (g) draw(g, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1);
    if (repeatX || repeatY) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX || 1, repeatY || 1);
    }
    return tex;
  }
  function rrPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
  }

  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#86A65D'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = (x / 32) % 2 ? 'rgba(255,255,240,.055)' : 'rgba(30,50,20,.055)';
      g.fillRect(x, 0, 32, h);
    }
    for (let i = 0; i < 900; i++) {
      const x = rnd() * w, y = rnd() * h, r = 0.6 + rnd() * 1.8;
      g.fillStyle = rnd() > 0.5 ? 'rgba(215,235,160,.16)' : 'rgba(40,70,25,.14)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }, 22, 20);

  const paveTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#E7D6BC'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const ox = ((y / 32) % 2) ? 32 : 0;
        g.fillStyle = ((x + y) / 32) % 2 ? '#E1CEB1' : '#EBDCC5';
        g.fillRect(x + ox, y, 62, 30);
        g.fillStyle = 'rgba(170,130,90,.24)';
        g.fillRect(x + ox, y + 30, 62, 2);
        g.fillRect(x + ox + 62, y, 2, 32);
      }
    }
  }, 4, 12);

  const plazaTex = canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.fillStyle = '#E9DAC2'; g.fillRect(0, 0, w, h);
    for (let r = 250; r > 40; r -= 34) {
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = (Math.round(r / 34) % 2) ? '#E3D0B4' : '#EFE2CD';
      g.fill();
      g.strokeStyle = (r < 100) ? '#C25A3A' : 'rgba(160,120,82,.35)';
      g.lineWidth = (r < 100) ? 7 : 2.5;
      g.stroke();
    }
    g.strokeStyle = 'rgba(166,128,90,.3)'; g.lineWidth = 2;
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(ang) * 56, cy + Math.sin(ang) * 56);
      g.lineTo(cx + Math.cos(ang) * 250, cy + Math.sin(ang) * 250);
      g.stroke();
    }
    g.beginPath(); g.arc(cx, cy, 250, 0, Math.PI * 2);
    g.strokeStyle = '#C25A3A'; g.lineWidth = 8; g.stroke();
  });

  const roadTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#4A4F58'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.06)';
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    g.strokeStyle = '#F3E9D6'; g.lineWidth = 5; g.setLineDash([]);
    g.beginPath(); g.moveTo(14, 0); g.lineTo(14, h); g.stroke();
    g.beginPath(); g.moveTo(w - 14, 0); g.lineTo(w - 14, h); g.stroke();
    g.strokeStyle = '#F7D77A'; g.lineWidth = 3; g.setLineDash([]);
    g.beginPath(); g.moveTo(w / 2 - 6, 0); g.lineTo(w / 2 - 6, h); g.stroke();
    g.beginPath(); g.moveTo(w / 2 + 6, 0); g.lineTo(w / 2 + 6, h); g.stroke();
    g.strokeStyle = '#F6F1E6'; g.lineWidth = 5; g.setLineDash([34, 30]);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
  }, 1, 6);

  const signTex = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#FFF6E7'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#C2410C'; g.lineWidth = 12; g.strokeRect(8, 8, w - 16, h - 16);
    g.strokeStyle = '#14284B'; g.lineWidth = 3; g.strokeRect(26, 26, w - 52, h - 52);
    /* crest */
    g.beginPath(); g.arc(118, 128, 72, 0, Math.PI * 2); g.fillStyle = '#14284B'; g.fill();
    g.beginPath(); g.arc(118, 128, 62, 0, Math.PI * 2); g.strokeStyle = '#F6B26B'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#FFF6E7'; g.font = '900 46px Georgia, "Times New Roman", serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ACE', 118, 130);
    g.fillStyle = '#14284B'; g.font = '900 78px Arial, Helvetica, sans-serif';
    g.textAlign = 'left'; g.fillText('ACE ENGINEERING', 216, 106);
    g.fillStyle = '#C2410C'; g.fillText('COLLEGE', 216, 182);
    g.fillStyle = '#B45309'; g.font = '700 25px Arial, Helvetica, sans-serif';
    g.textAlign = 'right'; g.fillText('GHATKESAR  ·  HYDERABAD', w - 40, 222);
  });

  const clockTex = canvasTex(256, 256, (g, w, h) => {
    const cx = 128, cy = 128;
    g.fillStyle = '#FFF8EA'; g.beginPath(); g.arc(cx, cy, 122, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#B45309'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, 116, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#14284B'; g.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
      g.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
      g.stroke();
    }
    g.fillStyle = '#14284B'; g.font = '700 15px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ACE', cx, cy + 44);
    g.lineCap = 'round';
    g.strokeStyle = '#14284B'; g.lineWidth = 11;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - 32, cy - 40); g.stroke();
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 58, cy - 28); g.stroke();
    g.fillStyle = '#C2410C'; g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.fill();
  });

  const flagTex = canvasTex(512, 340, (g, w, h) => {
    g.fillStyle = '#FF9933'; g.fillRect(0, 0, w, h / 3);
    g.fillStyle = '#FFFFFF'; g.fillRect(0, h / 3, w, h / 3);
    g.fillStyle = '#138808'; g.fillRect(0, (2 * h) / 3, w, h / 3);
    const cx = w / 2, cy = h / 2, R = 44;
    g.strokeStyle = '#000080'; g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#000080'; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
    g.lineWidth = 2.4;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7);
      g.lineTo(cx + Math.cos(a) * (R - 2), cy + Math.sin(a) * (R - 2));
      g.stroke();
    }
  });

  const trackTex = canvasTex(1024, 700, (g, w, h) => {
    g.fillStyle = '#7BA85B'; g.fillRect(0, 0, w, h);
    const x0 = 32, y0 = 32, w0 = w - 64, h0 = h - 64, r0 = h0 / 2;
    g.fillStyle = '#C4613F';
    rrPath(g, x0, y0, w0, h0, r0); g.fill();
    g.fillStyle = '#7FB25F';
    rrPath(g, x0 + 96, y0 + 96, w0 - 192, h0 - 192, r0 - 96); g.fill();
    for (let k = 0; k <= 6; k++) {
      const off = k * 16;
      rrPath(g, x0 + off, y0 + off, w0 - off * 2, h0 - off * 2, Math.max(10, r0 - off));
      g.strokeStyle = k === 0 || k === 6 ? '#FFF4E4' : 'rgba(255,255,255,.66)';
      g.lineWidth = k === 0 || k === 6 ? 4 : 2.2;
      g.stroke();
    }
    /* football pitch markings */
    const fx = x0 + 108, fy = y0 + 108, fw = w0 - 216, fh = h0 - 216;
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4;
    g.strokeRect(fx, fy, fw, fh);
    g.beginPath(); g.moveTo(w / 2, fy); g.lineTo(w / 2, fy + fh); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 82, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 6, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill();
    g.strokeRect(fx, h / 2 - 92, 74, 184);
    g.strokeRect(fx + fw - 74, h / 2 - 92, 74, 184);
    g.strokeRect(fx, h / 2 - 44, 30, 88);
    g.strokeRect(fx + fw - 30, h / 2 - 44, 30, 88);
  });

  const plaqueTex = text => canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#14284B'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#E8B37B'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#FFF6E7';
    g.font = '800 54px Arial, Helvetica, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const size = text.length > 14 ? 40 : 54;
    g.font = '800 ' + size + 'px Arial, Helvetica, sans-serif';
    g.fillText(text, w / 2, h / 2 + 3);
  });

  /* ---------- palette + shared materials ---------- */
  const C = {
    cream: 0xF2E1C5,
    creamLight: 0xFBF0DD,
    creamShade: 0xDEC8A6,
    terra: 0xC25735,
    terraDark: 0x9C4127,
    roof: 0xB44A2C,
    stone: 0xCFC0A7,
    iron: 0x27303C,
    glass: 0x3D6587,
    wood: 0x5B3722,
    trunk: 0x6B4A2F,
    hedge: 0x3F6B33,
    water: 0x4CA6D8,
    asphalt: 0x4A4F58,
    lamp: 0xFFE9B0
  };
  const M = {
    cream: new THREE.MeshStandardMaterial({ color: C.cream, roughness: 0.88 }),
    creamLight: new THREE.MeshStandardMaterial({ color: C.creamLight, roughness: 0.84 }),
    creamShade: new THREE.MeshStandardMaterial({ color: C.creamShade, roughness: 0.9 }),
    terra: new THREE.MeshStandardMaterial({ color: C.terra, roughness: 0.78 }),
    terraDark: new THREE.MeshStandardMaterial({ color: C.terraDark, roughness: 0.8 }),
    roof: new THREE.MeshStandardMaterial({ color: C.roof, roughness: 0.66, metalness: 0.08 }),
    stone: new THREE.MeshStandardMaterial({ color: C.stone, roughness: 0.92 }),
    iron: new THREE.MeshStandardMaterial({ color: C.iron, roughness: 0.45, metalness: 0.55 }),
    wood: new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.8 }),
    hedge: new THREE.MeshStandardMaterial({ color: C.hedge, roughness: 0.95 }),
    trunk: new THREE.MeshStandardMaterial({ color: C.trunk, roughness: 0.95 }),
    asphalt: new THREE.MeshStandardMaterial({ color: C.asphalt, roughness: 0.92 }),
    water: new THREE.MeshStandardMaterial({ color: C.water, roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.86, emissive: 0x1B6A9C, emissiveIntensity: 0.15 }),
    glass: new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.18, metalness: 0.5, emissive: 0xFFC176, emissiveIntensity: 0.02 }),
    glassDark: new THREE.MeshStandardMaterial({ color: 0x21384F, roughness: 0.2, metalness: 0.5, emissive: 0xFFC176, emissiveIntensity: 0.02 }),
    lamp: new THREE.MeshStandardMaterial({ color: C.lamp, emissive: 0xFFD27A, emissiveIntensity: 0.25, roughness: 0.4 }),
    white: new THREE.MeshStandardMaterial({ color: 0xF7F3EA, roughness: 0.7 }),
    red: new THREE.MeshStandardMaterial({ color: 0xB93A2E, roughness: 0.7 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xE8A62E, roughness: 0.6 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xE2732F, roughness: 0.65 }),
    silver: new THREE.MeshStandardMaterial({ color: 0xB9C2CC, roughness: 0.35, metalness: 0.65 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x20262F, roughness: 0.7 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xBC6845, roughness: 0.42, metalness: 0.38 })
  };
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false });
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false });

  /* ---------- scene, camera, lights ---------- */
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xF2D9B8, 170, 430);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.5, 700);
  camera.position.set(0, 6.4, 126);
  camera.lookAt(0, 6, 62);
  scene.add(camera);

  const hemi = new THREE.HemisphereLight(0xD7ECFF, 0x8F805E, 1.0);
  scene.add(hemi);
  const sunLight = new THREE.DirectionalLight(0xFFF0D2, 2.7);
  sunLight.position.set(-70, 112, 72);
  sunLight.castShadow = true;
  sunLight.shadow.camera.left = -118;
  sunLight.shadow.camera.right = 118;
  sunLight.shadow.camera.top = 118;
  sunLight.shadow.camera.bottom = -118;
  sunLight.shadow.camera.near = 15;
  sunLight.shadow.camera.far = 330;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.55;
  scene.add(sunLight);
  scene.add(sunLight.target);
  const fillLight = new THREE.DirectionalLight(0xFFD9B8, 0.55);
  fillLight.position.set(90, 48, -50);
  scene.add(fillLight);

  /* ---------- helpers ---------- */
  const box = (w, h, d, mat, x, y, z, parent, opts) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts && opts.ry) m.rotation.y = opts.ry;
    if (opts && opts.rz) m.rotation.z = opts.rz;
    if (opts && opts.rx) m.rotation.x = opts.rx;
    m.castShadow = !(opts && opts.noCast);
    m.receiveShadow = !(opts && opts.noReceive);
    (parent || scene).add(m);
    return m;
  };
  const cyl = (rt, rb, h, mat, x, y, z, parent, seg, opts) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
    m.position.set(x, y, z);
    if (opts && opts.rx) m.rotation.x = opts.rx;
    if (opts && opts.rz) m.rotation.z = opts.rz;
    m.castShadow = !(opts && opts.noCast);
    m.receiveShadow = !(opts && opts.noReceive);
    (parent || scene).add(m);
    return m;
  };
  const instanced = (geo, mat, list, cast, receive) => {
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    const dummy = new THREE.Object3D();
    let hasColor = false;
    list.forEach((it, i) => {
      dummy.position.set(it.x, it.y, it.z);
      dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
      const s = it.s || 1;
      dummy.scale.set(it.sx || s, it.sy || s, it.sz || s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (it.color) { hasColor = true; inst.setColorAt(i, new THREE.Color(it.color)); }
    });
    inst.castShadow = !!cast;
    inst.receiveShadow = !!receive;
    if (hasColor && inst.instanceColor) inst.instanceColor.needsUpdate = true;
    scene.add(inst);
    return inst;
  };

  /* ---------- ground, approach road, campus sky ---------- */
  const outerGround = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({ color: 0xD3C29E, roughness: 1 })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.set(0, -0.12, -20);
  outerGround.receiveShadow = true;
  scene.add(outerGround);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(152, 142),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.98 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -3);
  ground.receiveShadow = true;
  scene.add(ground);

  /* approach road outside the gate (south, +z) */
  const approachRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(19, 128),
    new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95 })
  );
  approachRoad.rotation.x = -Math.PI / 2;
  approachRoad.position.set(0, 0.02, 128);
  approachRoad.receiveShadow = true;
  scene.add(approachRoad);
  /* cross road outside */
  const crossRoad = new THREE.Mesh(new THREE.PlaneGeometry(220, 10), M.asphalt);
  crossRoad.rotation.x = -Math.PI / 2;
  crossRoad.position.set(0, 0.018, 190);
  scene.add(crossRoad);

  /* avenue + plaza + connecting walkways */
  const avenue = new THREE.Mesh(
    new THREE.PlaneGeometry(15.5, 46),
    new THREE.MeshStandardMaterial({ map: paveTex, roughness: 0.92 })
  );
  avenue.rotation.x = -Math.PI / 2;
  avenue.position.set(0, 0.035, 41.5);
  avenue.receiveShadow = true;
  scene.add(avenue);
  box(2.2, 0.45, 34, M.stone, 0, 0.22, 41, scene, { noCast: true });
  box(1.7, 0.85, 32.4, M.hedge, 0, 0.78, 41);
  for (const sx of [-1, 1]) {
    box(1.9, 0.14, 46, M.creamLight, sx * 8.6, 0.08, 41.5, scene, { noCast: true });
  }

  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(14.2, 64),
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.9 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.045, 8);
  plaza.receiveShadow = true;
  scene.add(plaza);

  const walkMat = new THREE.MeshStandardMaterial({ map: paveTex.clone(), roughness: 0.93 });
  walkMat.map.repeat.set(2, 2);
  walkMat.map.needsUpdate = true;
  const walkway = (w, d, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), walkMat);
    m.rotation.x = -Math.PI / 2;
    if (ry) m.rotation.z = ry;
    m.position.set(x, 0.032, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  walkway(12, 17, 0, -14.5);          // plaza → Academic Block steps
  walkway(25, 4.2, -26.5, 6.5);       // plaza → Library
  walkway(34, 4.2, 19, -3);           // plaza → Auditorium (east)
  walkway(27, 4.2, -27.5, 18);        // plaza → Hostels
  walkway(21, 4.2, 22.5, 20.5);       // plaza → Sports Ground
  walkway(12, 4.2, -36, 30);          // Hostels internal path

  /* parking apron inside the gate (north-west of gate) */
  const parking = new THREE.Mesh(new THREE.PlaneGeometry(21, 14), M.asphalt);
  parking.rotation.x = -Math.PI / 2;
  parking.position.set(-27, 0.03, 53);
  parking.receiveShadow = true;
  scene.add(parking);
  for (let i = 0; i < 5; i++) {
    box(0.18, 0.02, 11.5, M.white, -35.5 + i * 4.1, 0.05, 53.6, scene, { noCast: true, noReceive: true });
  }

  /* ---------- perimeter wall with pillars ---------- */
  function wallRun(w, d, x, z, pillars) {
    box(w, 2.0, d, M.creamShade, x, 1.0, z);
    box(w + 0.24, 0.32, d + 0.24, M.terra, x, 2.08, z);
    if (pillars) {
      const len = Math.max(w, d);
      const n = Math.max(2, Math.round(len / 12));
      for (let i = 0; i <= n; i++) {
        const t = -len / 2 + (len / n) * i;
        const px = w > d ? x + t : x;
        const pz = w > d ? z : z + t;
        box(1.5, 2.8, 1.5, M.creamLight, px, 1.4, pz);
        box(1.8, 0.34, 1.8, M.terra, px, 2.88, pz);
      }
    }
  }
  wallRun(61, 1.1, -42.5, 64, true);   // front wall, left of gate (x -73..-12)
  wallRun(61, 1.1, 42.5, 64, true);    // front wall, right of gate
  wallRun(1.1, 136, -73, -4, true);    // west wall
  wallRun(1.1, 136, 73, -4, true);     // east wall
  wallRun(147, 1.1, 0, -72, true);     // north wall

  /* =====================================================================
     MAIN GATE · SIGN · GUARD HOUSE · OPEN IRON GATES
     ===================================================================== */
  (function buildGate() {
    const g = new THREE.Group();
    scene.add(g);
    for (const sx of [-1, 1]) {
      box(3.6, 12.2, 3.6, M.cream, sx * 11.6, 6.1, 64, g);
      box(4.4, 1.1, 4.4, M.creamShade, sx * 11.6, 0.55, 64, g);
      box(4.0, 0.5, 4.0, M.terra, sx * 11.6, 8.9, 64, g);
      box(4.0, 0.5, 4.0, M.terra, sx * 11.6, 12.15, 64, g);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.8, 4), M.terraDark);
      cap.position.set(sx * 11.6, 13.3, 64);
      cap.rotation.y = Math.PI / 4;
      cap.castShadow = true;
      g.add(cap);
      /* warm lantern on each pillar */
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), M.lamp);
      globe.position.set(sx * 11.6, 14.6, 64);
      g.add(globe);
    }
    box(25, 3.5, 1.2, M.cream, 0, 10.35, 64, g);
    box(25.6, 0.4, 1.5, M.terra, 0, 12.3, 64, g);
    box(25.6, 0.4, 1.5, M.terra, 0, 8.4, 64, g);
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(23.4, 2.85), signMat);
    signFront.position.set(0, 10.35, 64.62);
    g.add(signFront);
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(23.4, 2.85), signMat);
    signBack.position.set(0, 10.35, 63.38);
    signBack.rotation.y = Math.PI;
    g.add(signBack);

    /* opened iron gate leaves, swung inward along the walls */
    const leafDir = [[-10.2, 1, 1.2], [10.2, -1, -1.2]];
    for (const [hx, dir, rot] of leafDir) {
      const leaf = new THREE.Group();
      leaf.position.set(hx, 0, 62.3);
      leaf.rotation.y = rot;
      for (let i = 0; i < 10; i++) {
        box(0.12, 4.6, 0.1, M.iron, dir * (0.45 + i * 0.92), 2.75, 0, leaf, { noCast: true });
      }
      box(9.3, 0.16, 0.15, M.iron, dir * 4.6, 0.75, 0, leaf);
      box(9.3, 0.16, 0.15, M.iron, dir * 4.6, 3.1, 0, leaf);
      box(9.3, 0.18, 0.15, M.iron, dir * 4.6, 4.95, 0, leaf);
      g.add(leaf);
    }

    /* security cabin */
    box(7.4, 3.8, 5.2, M.cream, 17.4, 1.9, 57.6, g);
    box(8.0, 0.5, 5.8, M.creamShade, 17.4, 0.25, 57.6, g);
    box(7.8, 0.35, 5.6, M.terra, 17.4, 3.85, 57.6, g);
    const gRoof = new THREE.Mesh(new THREE.ConeGeometry(5.7, 2.3, 4), M.roof);
    gRoof.position.set(17.4, 5.15, 57.6);
    gRoof.rotation.y = Math.PI / 4;
    gRoof.castShadow = true;
    g.add(gRoof);
    const gWin = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), M.glassDark);
    gWin.position.set(13.68, 2.25, 57.6); gWin.rotation.y = -Math.PI / 2; g.add(gWin);
    box(0.12, 2.3, 1.1, M.wood, 15.6, 1.35, 60.24, g);
  })();

  /* =====================================================================
     AVENUE PLANTERS + MEDIAN FLOWERS
     ===================================================================== */
  (function buildAvenueGreens() {
    const planterPos = [];
    for (const sx of [-1, 1]) for (const z of [55, 47, 39, 31, 23]) planterPos.push({ x: sx * 11.4, y: 0.28, z });
    const planterGeo = new THREE.CylinderGeometry(1.12, 1.0, 0.56, 18);
    const soilGeo = new THREE.CylinderGeometry(0.94, 0.94, 0.08, 18);
    const pInst = new THREE.InstancedMesh(planterGeo, M.terra, planterPos.length);
    const sInst = new THREE.InstancedMesh(soilGeo, new THREE.MeshStandardMaterial({ color: 0x4A3729, roughness: 1 }), planterPos.length);
    const dummy = new THREE.Object3D();
    planterPos.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z); dummy.updateMatrix(); pInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, 0.59, p.z); dummy.updateMatrix(); sInst.setMatrixAt(i, dummy.matrix);
    });
    pInst.castShadow = true; pInst.receiveShadow = true;
    scene.add(pInst, sInst);
    /* flower bed on the median */
    const flowers = [];
    const cols = [0xFF8A4F, 0xFFD166, 0xFFF4E4, 0xF472B6, 0xFB923C];
    for (let z = 26; z <= 56; z += 1.35) {
      for (let k = 0; k < 2; k++) {
        flowers.push({ x: -0.45 + k * 0.9 + (rnd() - 0.5) * 0.25, y: 1.24 + rnd() * 0.1, z: z + (rnd() - 0.5) * 0.5, s: 0.75 + rnd() * 0.5, color: cols[Math.floor(rnd() * cols.length)] });
      }
    }
    instanced(new THREE.IcosahedronGeometry(0.26, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), flowers, false, false);
  })();

  /* =====================================================================
     PLAZA FOUNTAIN + FLAG POLE
     ===================================================================== */
  let fountainJets = null;
  let flagMesh = null, flagBase = null;
  (function buildFountain() {
    const fz = 8;
    cyl(4.7, 4.95, 0.9, M.creamShade, 0, 0.45, fz, scene, 40);
    cyl(4.25, 4.25, 0.12, M.water, 0, 0.94, fz, scene, 40, { noCast: true });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.22, 10, 52), M.creamLight);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.95, fz);
    rim.castShadow = true; rim.receiveShadow = true;
    scene.add(rim);
    cyl(1.0, 0.85, 1.75, M.cream, 0, 1.72, fz, scene, 20);
    cyl(2.05, 0.6, 0.48, M.creamLight, 0, 2.64, fz, scene, 24);
    cyl(1.68, 1.68, 0.1, M.water, 0, 2.9, fz, scene, 24, { noCast: true });
    const jetMat = new THREE.MeshBasicMaterial({ color: 0xE9F8FF, transparent: true, opacity: 0.6, depthWrite: false });
    fountainJets = new THREE.Group();
    const addJet = (x, z, h, r) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8, 1, true), jetMat);
      m.position.set(x, 2.98 + h / 2, fz + z);
      fountainJets.add(m);
    };
    addJet(0, 0, 4.7, 0.55);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      addJet(Math.cos(a) * 1.15, Math.sin(a) * 1.15, 2.2, 0.3);
    }
    scene.add(fountainJets);
    /* benches around the fountain */
    const benchSpots = [[-10.5, 2.2, Math.PI * 0.25], [10.5, 2.2, -Math.PI * 0.25], [-10.5, 13.8, Math.PI * 0.75], [10.5, 13.8, -Math.PI * 0.75]];
    for (const [bx, bz, rot] of benchSpots) {
      const b = new THREE.Group();
      b.position.set(bx, 0, bz); b.rotation.y = rot;
      box(3.2, 0.16, 0.7, M.wood, 0, 0.55, 0, b);
      box(3.2, 0.55, 0.14, M.wood, 0, 0.92, -0.32, b);
      box(0.14, 0.55, 0.6, M.iron, -1.25, 0.28, 0, b);
      box(0.14, 0.55, 0.6, M.iron, 1.25, 0.28, 0, b);
      b.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(b);
    }
  })();

  (function buildFlag() {
    const fx = -12.8, fz = 18.5;
    cyl(0.13, 0.18, 17, M.silver, fx, 8.5, fz, scene, 12);
    box(2.2, 0.5, 2.2, M.creamShade, fx, 0.25, fz, scene);
    box(1.2, 0.25, 1.2, M.stone, fx, 0.62, fz, scene);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), M.terra);
    finial.position.set(fx, 17.2, fz);
    scene.add(finial);
    const geo = new THREE.PlaneGeometry(4.4, 2.95, 18, 9);
    geo.translate(2.2, 0, 0);
    flagMesh = new THREE.Mesh(geo, flagMat);
    flagMesh.position.set(fx, 14.55, fz);
    flagMesh.rotation.y = -0.22;
    scene.add(flagMesh);
    flagBase = Float32Array.from(geo.attributes.position.array);
  })();

  function waveFlag(t) {
    if (!flagMesh || !flagBase) return;
    const pos = flagMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1];
      const k = Math.max(0, x) / 4.4;
      pos.setZ(i, Math.sin(x * 1.75 - t * 4.2) * 0.28 * k + Math.sin(x * 3.6 - t * 6.1 + y) * 0.065 * k);
    }
    pos.needsUpdate = true;
  }

  /* =====================================================================
     WINDOW INSTANCES (shared across buildings)
     ===================================================================== */
  const winList = [];
  const addWin = (x, y, z, ry, w, h, dark) => winList.push({ x, y, z, ry: ry || 0, sx: w || 2.2, sy: h || 2.0, dark: !!dark });

  /* =====================================================================
     ACADEMIC BLOCK + PORTICO + CLOCK TOWER  (north end of the avenue)
     ===================================================================== */
  (function buildAcademicBlock() {
    const g = new THREE.Group();
    scene.add(g);
    const zc = -38;
    /* wings */
    for (const sx of [-1, 1]) {
      box(28, 15, 16, M.cream, sx * 28, 7.5, zc, g);
      box(28.5, 0.45, 16.5, M.terra, sx * 28, 5.1, zc, g);
      box(28.5, 0.45, 16.5, M.terra, sx * 28, 10.1, zc, g);
      box(29, 0.6, 17, M.terra, sx * 28, 15.2, zc, g);
      /* south face windows: 3 floors × 4 */
      for (const fy of [3.1, 8.0, 12.6]) {
        for (const wx of [20.4, 25.8, 31.2, 35.6]) {
          addWin(sx * wx, fy, zc + 8.06, 0, 2.3, 2.1);
        }
      }
      /* outer side face windows */
      for (const fy of [3.1, 8.0, 12.6]) {
        for (const wz of [-44, -38, -32]) {
          addWin(sx * 42.06, fy, wz, sx * Math.PI / 2, 2.3, 2.1);
        }
      }
    }
    /* central block */
    box(28, 21, 20, M.creamLight, 0, 10.5, zc, g);
    box(28.6, 0.45, 20.6, M.terra, 0, 5.15, zc, g);
    box(28.6, 0.45, 20.6, M.terra, 0, 10.15, zc, g);
    box(28.6, 0.45, 20.6, M.terra, 0, 15.15, zc, g);
    box(29.2, 0.65, 21.2, M.terra, 0, 21.25, zc, g);
    /* vertical terracotta pilasters on the central facade */
    for (const sx of [-1, 1]) {
      box(0.7, 20, 0.55, M.terra, sx * 13.7, 10.5, zc + 10.25, g);
    }
    /* central windows above the portico + flanking lower ones */
    for (const fy of [13.7, 17.8]) {
      for (const wx of [-10.2, -5.1, 5.1, 10.2]) {
        addWin(wx, fy, zc + 10.08, 0, 2.4, 2.3);
      }
    }
    for (const wx of [-10.6, 10.6]) addWin(wx, 4.1, zc + 10.08, 0, 2.2, 2.4);
    /* central side faces upper windows */
    for (const sx of [-1, 1]) {
      for (const fy of [13.7, 17.8]) for (const wz of [-43, -33]) addWin(sx * 14.08, fy, wz, sx * Math.PI / 2, 2.2, 2.2);
    }
    /* plinth + entrance steps (toward the plaza, +z) */
    box(87, 1.2, 18.4, M.creamShade, 0, 0.6, zc - 0.2, g);
    box(22, 0.38, 1.6, M.stone, 0, 0.25, -25.4, g);
    box(21, 0.38, 1.5, M.stone, 0, 0.62, -26.4, g);
    box(20, 0.38, 1.4, M.creamLight, 0, 0.99, -27.3, g);
    /* portico columns + entablature + pediment */
    const colZ = -24.6;
    for (const cx of [-9.4, -5.65, -1.9, 1.9, 5.65, 9.4]) {
      cyl(0.62, 0.7, 8.2, M.creamLight, cx, 5.3, colZ, g, 14);
      box(1.7, 0.5, 1.7, M.creamShade, cx, 1.42, colZ, g);
      box(1.65, 0.45, 1.65, M.creamShade, cx, 9.35, colZ, g);
    }
    box(22.5, 1.65, 6.2, M.creamLight, 0, 10.38, -26.9, g);
    box(23.2, 0.36, 6.8, M.terra, 0, 11.3, -26.9, g);
    /* triangular pediment via extruded triangle */
    const tri = new THREE.Shape();
    tri.moveTo(-11.4, 0); tri.lineTo(11.4, 0); tri.lineTo(0, 3.0); tri.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(tri, { depth: 5.6, bevelEnabled: false });
    const ped = new THREE.Mesh(pedGeo, M.creamLight);
    ped.position.set(0, 11.48, -29.6);
    ped.castShadow = true; ped.receiveShadow = true;
    g.add(ped);
    const pedTrim = new THREE.Mesh(pedGeo, M.terra);
    pedTrim.scale.set(1.02, 1.02, 0.12);
    pedTrim.position.set(0, 11.44, -23.98);
    pedTrim.castShadow = true;
    g.add(pedTrim);
    const crestPlaque = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.15), new THREE.MeshBasicMaterial({ map: plaqueTex('ACE'), toneMapped: false }));
    crestPlaque.position.set(0, 12.35, -23.82);
    g.add(crestPlaque);
    /* main doors + fanlight */
    box(5.2, 5.4, 0.35, M.wood, 0, 4.1, -27.85, g);
    box(5.9, 0.5, 0.5, M.terraDark, 0, 6.95, -27.85, g);
    box(0.16, 5.0, 0.4, M.terraDark, 0, 4.1, -27.68, g);
    for (const hx of [-0.55, 0.55]) {
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0xE6B35A, metalness: 0.8, roughness: 0.3 }));
      handle.position.set(hx, 4.0, -27.6); g.add(handle);
    }
    const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.1), M.glassDark);
    doorGlass.position.set(0, 7.55, -27.8); g.add(doorGlass);

    /* clock tower */
    box(7.6, 8.4, 7.6, M.cream, 0, 25.1, zc + 1, g);
    box(8.3, 0.5, 8.3, M.terra, 0, 29.4, zc + 1, g);
    box(6.6, 5.8, 6.6, M.creamLight, 0, 32.5, zc + 1, g);
    box(7.1, 0.45, 7.1, M.terra, 0, 35.55, zc + 1, g);
    const clockGeo = new THREE.CircleGeometry(2.15, 36);
    const faces = [[0, 32.5, zc + 4.33, 0], [0, 32.5, zc - 2.33, Math.PI], [3.33, 32.5, zc + 1, Math.PI / 2], [-3.33, 32.5, zc + 1, -Math.PI / 2]];
    for (const [fx, fy, fz, ry] of faces) {
      const cm = new THREE.Mesh(clockGeo, clockMat);
      cm.position.set(fx, fy, fz);
      cm.rotation.y = ry;
      g.add(cm);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.17, 0.14, 8, 40), M.terraDark);
      ring.position.set(fx, fy, fz + (ry === 0 ? 0.06 : ry === Math.PI ? -0.06 : 0));
      ring.rotation.y = ry;
      g.add(ring);
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.9, 4.4, 4), M.roof);
    spire.position.set(0, 37.95, zc + 1);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    g.add(spire);
    cyl(0.1, 0.1, 2.3, M.silver, 0, 41.2, zc + 1, g, 8);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), M.terra);
    orb.position.set(0, 42.5, zc + 1);
    g.add(orb);

    /* clipped hedges + lawn frames on the forecourt */
    for (const sx of [-1, 1]) {
      box(24, 0.95, 1.2, M.hedge, sx * 22, 0.55, -22.6, g);
      box(2.2, 1.6, 2.2, M.hedge, sx * 11.4, 0.85, -21.8, g);
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.2), new THREE.MeshStandardMaterial({ color: 0x6C8F4A, roughness: 1 }));
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(sx * 22, 0.05, -24.2);
      bed.receiveShadow = true;
      g.add(bed);
    }
    /* plaque above the portico */
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.0), new THREE.MeshBasicMaterial({ map: plaqueTex('ACADEMIC BLOCK'), toneMapped: false }));
    plaque.position.set(0, 19.6, zc + 10.12);
    g.add(plaque);
  })();

  /* =====================================================================
     LIBRARY & ADMIN (west) — glass rotunda + solar roof
     ===================================================================== */
  (function buildLibrary() {
    const g = new THREE.Group();
    scene.add(g);
    const cx = -50, cz = -12;
    box(24, 12, 34, M.cream, cx, 6, cz, g);
    box(24.5, 0.45, 34.5, M.terra, cx, 5.95, cz, g);
    box(25, 0.65, 35, M.terra, cx, 12.15, cz, g);
    box(25.2, 0.8, 35.2, M.creamShade, cx, 0.4, cz, g);
    /* east facade (facing plaza) */
    for (const fy of [3.2, 8.4]) {
      for (const wz of [-26, -21.6, -17.2, -12.8, -8.4, -4]) addWin(-37.94, fy, wz, Math.PI / 2, 3.1, 2.6);
    }
    /* south facade */
    for (const fy of [3.2, 8.4]) {
      for (const wx of [-60, -55.5, -51, -46.5]) addWin(wx, fy, 5.06, 0, 2.6, 2.4);
    }
    /* glass rotunda at the corner near the plaza */
    const rx = -40, rz = 2, rr = 5.2;
    cyl(rr, rr, 12.4, M.glass, rx, 6.2, rz, g, 32, { noCast: true });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      box(0.22, 12.4, 0.28, M.creamLight, rx + Math.cos(a) * (rr + 0.05), 6.2, rz + Math.sin(a) * (rr + 0.05), g, { ry: -a });
    }
    for (const by of [4.7, 9.2]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr + 0.1, 0.16, 8, 36), M.creamLight);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(rx, by, rz);
      g.add(ring);
    }
    const dome = new THREE.Mesh(new THREE.SphereGeometry(rr + 0.25, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.copper);
    dome.position.set(rx, 12.4, rz);
    dome.scale.y = 0.6;
    dome.castShadow = true;
    g.add(dome);
    box(0.3, 3.6, 2.2, M.wood, rx + rr - 0.05, 2.2, rz, g);
    box(2.6, 0.3, 4.4, M.stone, rx + rr + 1.2, 0.15, rz, g);
    /* roof solar panels */
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1E3A5F, roughness: 0.22, metalness: 0.55 });
    const solar = [];
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      solar.push({ x: -58 + i * 4.4, y: 12.85, z: -22 + k * 5.2, rx: -0.32, sx: 3.2, sy: 0.12, sz: 2.2 });
    }
    instanced(new THREE.BoxGeometry(1, 1, 1), panelMat, solar, true, true);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.9), new THREE.MeshBasicMaterial({ map: plaqueTex('LIBRARY & ADMIN'), toneMapped: false }));
    plaque.position.set(-37.84, 10.85, -17);
    plaque.rotation.y = Math.PI / 2;
    g.add(plaque);
  })();

  /* =====================================================================
     AUDITORIUM (east) — barrel-vault roof + glass foyer + butterfly canopy
     ===================================================================== */
  (function buildAuditorium() {
    const g = new THREE.Group();
    scene.add(g);
    const cx = 50, cz = -14;
    box(26, 11, 26, M.cream, cx, 5.5, cz, g);
    box(26.5, 0.45, 26.5, M.terra, cx, 5.2, cz, g);
    box(27, 0.65, 27, M.terra, cx, 10.95, cz, g);
    /* barrel vault */
    const sh = new THREE.Shape();
    sh.moveTo(-13, 0);
    sh.absarc(0, 0, 13, Math.PI, 0, true);
    sh.lineTo(13, 0);
    sh.closePath();
    const vaultGeo = new THREE.ExtrudeGeometry(sh, { depth: 26.6, bevelEnabled: false });
    const vault = new THREE.Mesh(vaultGeo, M.roof);
    vault.position.set(cx, 11.15, -27.3);
    vault.scale.y = 0.55;
    vault.castShadow = true; vault.receiveShadow = true;
    g.add(vault);
    for (let i = 0; i < 7; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(13.18, 0.16, 6, 28, Math.PI), M.terraDark);
      rib.position.set(cx, 11.15, -26.5 + i * 4.15);
      rib.scale.y = 0.55;
      rib.castShadow = true;
      g.add(rib);
    }
    /* west glass foyer facing the plaza */
    for (const wz of [-22, -16.4, -10.8, -5.2]) addWin(36.94, 3.1, wz, -Math.PI / 2, 4.4, 4.4);
    /* south face (towards gate/avenue) narrow tall windows */
    for (const wx of [44, 50, 56]) addWin(wx, 3.9, -0.94, 0, 2.1, 4.8);
    /* butterfly entrance canopy */
    box(8.4, 0.26, 5.7, M.creamLight, 32.6, 8.25, -16.8, g, { rx: 0.17 });
    box(8.4, 0.26, 5.7, M.creamLight, 32.6, 8.25, -11.2, g, { rx: -0.17 });
    for (const pz of [-18.3, -9.7]) {
      cyl(0.28, 0.32, 7.9, M.cream, 29.4, 3.95, pz, g, 12);
    }
    box(9, 0.5, 12.4, M.stone, 32.6, 0.25, -14, g);
    box(1.2, 1.0, 10, M.stone, 35.4, 0.5, -14, g);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.1), new THREE.MeshBasicMaterial({ map: plaqueTex('AUDITORIUM'), toneMapped: false }));
    plaque.position.set(36.82, 10.05, -14);
    plaque.rotation.y = -Math.PI / 2;
    g.add(plaque);
  })();

  /* =====================================================================
     HOSTELS (south-west) — two 4-storey blocks with balconies
     ===================================================================== */
  (function buildHostels() {
    const g = new THREE.Group();
    scene.add(g);
    const balconies = [];
    const blocks = [{ z: 28, plaque: true }, { z: 45, plaque: false }];
    for (const b of blocks) {
      box(24, 14, 12, M.cream, -52, 7, b.z, g);
      box(24.5, 0.8, 12.5, M.creamShade, -52, 0.4, b.z, g);
      for (const by of [3.5, 7.0, 10.5]) box(24.4, 0.4, 12.4, M.terra, -52, by, b.z, g);
      box(25, 0.6, 13, M.terra, -52, 14.2, b.z, g);
      /* east face windows facing the avenue */
      for (const fy of [2.1, 5.5, 9.0, 12.2]) {
        for (const dz of [-3.9, -1.3, 1.3, 3.9]) addWin(-39.94, fy, b.z + dz, Math.PI / 2, 1.7, 1.6);
      }
      /* south face windows */
      for (const fy of [2.1, 5.5, 9.0, 12.2]) {
        for (const wx of [-61.5, -57.2, -52.9, -48.6, -44.3]) addWin(wx, fy, b.z + 6.06, 0, 2.0, 1.7);
      }
      /* balconies on the east face (facing avenue) */
      for (const by of [4.5, 8.0, 11.2]) {
        for (const bz of [b.z - 2.4, b.z + 2.4]) {
          balconies.push({ x: -39.3, y: by, z: bz, sx: 1.4, sy: 0.16, sz: 4.1 });
          balconies.push({ x: -38.62, y: by + 0.5, z: bz, sx: 0.12, sy: 0.85, sz: 4.1 });
        }
      }
      if (b.plaque) {
        const plaque = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.5), new THREE.MeshBasicMaterial({ map: plaqueTex('HOSTELS'), toneMapped: false }));
        plaque.position.set(-52, 13.1, b.z + 6.12);
        g.add(plaque);
      }
    }
    instanced(new THREE.BoxGeometry(1, 1, 1), M.creamShade, balconies.filter((_, i) => i % 2 === 0), true, true);
    instanced(new THREE.BoxGeometry(1, 1, 1), M.creamLight, balconies.filter((_, i) => i % 2 === 1), true, true);
    /* rooftop water tanks on block B */
    for (const tx of [-59, -55.8, -52.6]) {
      cyl(0.8, 0.8, 1.7, M.silver, tx, 15.3, 45, g, 16);
      box(1.9, 0.16, 1.9, M.iron, tx, 14.45, 45, g);
    }
    /* solar water heaters on block A roof */
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1E3A5F, roughness: 0.25, metalness: 0.5 });
    const heaters = [];
    for (let i = 0; i < 3; i++) heaters.push({ x: -60 + i * 3.2, y: 14.9, z: 27, rx: -0.5, sx: 2.4, sy: 0.12, sz: 3.4 });
    instanced(new THREE.BoxGeometry(1, 1, 1), panelMat, heaters, true, true);
    /* boundary hedge along the avenue side */
    box(1.2, 0.8, 30, M.hedge, -39.2, 0.5, 36.5, g);
  })();

  /* =====================================================================
     CANTEEN & STUDENT CENTER (west) + outdoor umbrellas
     ===================================================================== */
  (function buildCanteen() {
    const g = new THREE.Group();
    scene.add(g);
    box(16, 5.2, 10, M.cream, -58, 2.6, 15.5, g);
    box(17.2, 0.4, 11.2, M.roof, -58, 5.45, 15.5, g);
    box(16.4, 0.4, 10.4, M.terra, -58, 2.8, 15.5, g);
    box(16.6, 0.7, 10.6, M.creamShade, -58, 0.35, 15.5, g);
    for (const wz of [13.5, 17.5]) addWin(-49.94, 2.1, wz, Math.PI / 2, 2.8, 1.9);
    for (const wx of [-63.5, -59.5, -55.5, -51.5]) addWin(wx, 2.1, 20.56, 0, 2.5, 1.9);
    box(2.4, 0.16, 9.6, M.orange, -48.7, 3.7, 15.5, g, { rz: -0.24 });
    for (const tz of [12.4, 15.5, 18.6]) {
      cyl(0.95, 0.95, 0.18, M.creamLight, -46, 0.95, tz, g, 14);
      cyl(0.1, 0.1, 1.0, M.iron, -46, 0.5, tz, g, 8);
      const um = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.7, 12), M.orange);
      um.position.set(-46, 2.65, tz);
      um.castShadow = true;
      g.add(um);
      cyl(0.05, 0.05, 2.2, M.iron, -46, 1.55, tz, g, 8);
    }
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.2), new THREE.MeshBasicMaterial({ map: plaqueTex('CANTEEN'), toneMapped: false }));
    plaque.position.set(-58, 4.35, 20.62);
    g.add(plaque);
  })();

  /* =====================================================================
     SPORTS GROUND (south-east) — track + pitch, bleachers, floodlights
     ===================================================================== */
  (function buildSports() {
    const g = new THREE.Group();
    scene.add(g);
    const track = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 30),
      new THREE.MeshStandardMaterial({ map: trackTex, roughness: 0.94 })
    );
    track.rotation.x = -Math.PI / 2;
    track.position.set(48, 0.055, 38);
    track.receiveShadow = true;
    g.add(track);
    /* stepped bleachers on the west side */
    for (let i = 0; i < 4; i++) {
      const h = 0.5 + i * 0.55;
      const bx = 19.2 + i * 1.35;
      box(1.4, h, 22, M.creamShade, bx, h / 2, 38, g);
      box(1.4, 0.14, 22, M.terra, bx, h + 0.07, 38, g);
    }
    box(5.8, 0.25, 23.5, M.creamLight, 21.3, 2.72, 38, g);
    /* floodlight masts */
    const mastPos = [[27.5, 24.5], [68.5, 24.5], [27.5, 51.5], [68.5, 51.5]];
    for (const [mx, mz] of mastPos) {
      cyl(0.15, 0.24, 12, M.iron, mx, 6, mz, g, 8);
      const ang = Math.atan2(48 - mx, 38 - mz);
      const head = new THREE.Group();
      head.position.set(mx, 12.2, mz);
      head.rotation.y = ang;
      box(2.8, 0.95, 0.32, M.iron, 0, 0, 0, head);
      box(2.4, 0.62, 0.1, M.lamp, 0, 0, 0.2, head, { noCast: true });
      g.add(head);
    }
  })();

  /* =====================================================================
     PARKING VEHICLES — 2 buses + 2 cars
     ===================================================================== */
  (function buildVehicles() {
    const addBus = (x, z) => {
      const b = new THREE.Group();
      b.position.set(x, 0, z);
      box(2.35, 2.5, 8.8, M.yellow, 0, 1.85, 0, b);
      box(2.25, 0.22, 8.6, M.creamLight, 0, 3.18, 0, b);
      box(2.42, 0.35, 8.8, M.terraDark, 0, 0.95, 0, b);
      for (const sx of [-1, 1]) {
        box(0.06, 0.82, 7.2, M.glassDark, sx * 1.19, 2.45, -0.2, b, { noCast: true });
        for (const wz of [-2.7, 2.7]) {
          cyl(0.5, 0.5, 0.34, M.dark, sx * 1.06, 0.5, wz, b, 14, { rz: Math.PI / 2 });
        }
      }
      box(2.05, 1.0, 0.08, M.glassDark, 0, 2.35, 4.42, b, { noCast: true });
      box(2.05, 1.0, 0.08, M.glassDark, 0, 2.35, -4.42, b, { noCast: true });
      scene.add(b);
    };
    const addCar = (x, z, mat) => {
      const c = new THREE.Group();
      c.position.set(x, 0, z);
      box(1.9, 0.95, 4.2, mat, 0, 0.82, 0, c);
      box(1.72, 0.75, 2.2, M.glassDark, 0, 1.58, -0.15, c, { noCast: true });
      box(1.8, 0.12, 2.0, mat, 0, 1.98, -0.15, c);
      for (const sx of [-1, 1]) for (const wz of [-1.35, 1.35]) {
        cyl(0.34, 0.34, 0.26, M.dark, sx * 0.86, 0.36, wz, c, 12, { rz: Math.PI / 2 });
      }
      scene.add(c);
    };
    addBus(-33.45, 53);
    addBus(-29.35, 53);
    addCar(-25.25, 54.2, M.creamLight);
    addCar(-21.15, 54.2, M.red);
  })();

  /* =====================================================================
     TREES (instanced) — avenue, approach road, seeded campus planting
     ===================================================================== */
  let treeCount = 0;
  (function buildTrees() {
    const trees = [];
    const add = (x, z, s) => trees.push({ x, z, s: s || 1, rot: rnd() * Math.PI * 2, hue: rnd() });
    /* avenue trees in the planters */
    for (const sx of [-1, 1]) for (const z of [55, 47, 39, 31, 23]) add(sx * 11.4, z, 1.04);
    /* trees along the approach road */
    for (const sx of [-1, 1]) for (const z of [80, 94, 108, 122, 138, 154, 170]) add(sx * (13.5 + rnd() * 2.5), z, 0.95 + rnd() * 0.35);
    for (const sx of [-1, 1]) for (const z of [86, 102, 118, 134, 150, 166]) add(sx * (23 + rnd() * 8), z, 0.9 + rnd() * 0.4);
    const avoidRects = [
      [-47, -53, 47, -19],    // academic + forecourt
      [-16, 56, 16, 74],      // gate
      [-11, 18, 11, 64],      // avenue
      [-67, -32, -33, 8],     // library
      [29, -31, 67, 3],       // auditorium
      [16, 19, 73, 57],       // sports + bleachers
      [-67, 20, -37, 54],     // hostels
      [-40, 45, -13, 62],     // parking + vehicles
      [-68, 8, -47, 22],      // canteen
      [-17, 14, -8, 22],      // flag + path
      [-14, -18, 14, -6],     // academic walkway
      [-42, 4, -14, 9],       // library path
      [12, -6, 32, -1],       // auditorium path
      [-42, 16, -14, 21],     // hostels path
      [12, 18, 33, 23]        // sports path
    ];
    const blocked = (x, z) => {
      if (Math.hypot(x, z - 8) < 18.2) return true;
      for (const [x1, z1, x2, z2] of avoidRects) {
        if (x > x1 - 2.2 && x < x2 + 2.2 && z > z1 - 2.2 && z < z2 + 2.2) return true;
      }
      return false;
    };
    let tries = 0;
    while (trees.length < 78 && tries < 2600) {
      tries++;
      const x = -69 + rnd() * 138;
      const z = -68 + rnd() * 128;
      if (blocked(x, z)) continue;
      if (trees.some(t => Math.hypot(t.x - x, t.z - z) < 5.2)) continue;
      add(x, z, 0.82 + rnd() * 0.45);
    }
    treeCount = trees.length;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.4, 3.4, 6);
    trunkGeo.translate(0, 1.7, 0);
    const crownGeoA = new THREE.IcosahedronGeometry(2.5, 1);
    crownGeoA.translate(0, 4.9, 0);
    const crownGeoB = new THREE.IcosahedronGeometry(1.65, 1);
    crownGeoB.translate(0.5, 6.25, -0.3);
    const trunkList = trees.map(t => ({ x: t.x, y: 0, z: t.z, ry: t.rot, sx: t.s, sy: t.s, sz: t.s }));
    instanced(trunkGeo, M.trunk, trunkList, true, true);
    const greens = [0x4E7C3A, 0x5D8E44, 0x477236, 0x699A4C, 0x538240];
    const crownsA = trees.map(t => ({
      x: t.x, y: 0, z: t.z, ry: t.rot, sx: t.s * (0.92 + t.hue * 0.2), sy: t.s * (0.9 + (1 - t.hue) * 0.18), sz: t.s * (0.92 + t.hue * 0.2),
      color: t.hue > 0.93 ? 0xE07A3F : greens[Math.floor(t.hue * greens.length) % greens.length]
    }));
    const crownsB = crownsA.map(c => ({ ...c, sz: -c.sz }));
    instanced(crownGeoA, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), crownsA, true, true);
    instanced(crownGeoB, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), crownsB, true, true);
  })();

  /* =====================================================================
     STREET LAMPS (instanced poles + glowing globes)
     ===================================================================== */
  (function buildLamps() {
    const pos = [
      [0, 52], [0, 38], [0, 24],
      [-9.2, -0.2], [9.2, -0.2], [-9.2, 16.2], [9.2, 16.2],
      [-7.4, -14], [7.4, -14],
      [-17.5, 61], [-38, 18], [37.5, -7]
    ];
    instanced(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8).translate(0, 2.7, 0), M.iron, pos.map(([x, z]) => ({ x, y: 0, z })), true, false);
    instanced(new THREE.CylinderGeometry(0.24, 0.32, 0.5, 10).translate(0, 0.25, 0), M.iron, pos.map(([x, z]) => ({ x, y: 0, z })), false, false);
    instanced(new THREE.SphereGeometry(0.34, 14, 10), M.lamp, pos.map(([x, z]) => ({ x, y: 5.62, z })), false, false);
  })();

  /* build all collected window quads as one instanced mesh */
  const windowMesh = instanced(new THREE.PlaneGeometry(1, 1), M.glass, winList, false, false);

  /* =====================================================================
     CLOUDS, SUN / MOON, STARS
     ===================================================================== */
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false, fog: false });
  const clouds = [];
  let starField = null;
  (function buildSky() {
    const cloudGeo = new THREE.SphereGeometry(1, 10, 7);
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Group();
      const n = 3 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        const puff = new THREE.Mesh(cloudGeo, cloudMat);
        puff.position.set((k - (n - 1) / 2) * 7 + rnd() * 3, rnd() * 1.5, rnd() * 3);
        const s = 4 + rnd() * 4;
        puff.scale.set(s * (1 + rnd() * 0.6), s * 0.52, s * 0.7);
        c.add(puff);
      }
      c.position.set(-190 + rnd() * 380, 62 + rnd() * 28, -180 + rnd() * 260);
      c.userData.speed = 0.35 + rnd() * 0.55;
      scene.add(c);
      clouds.push(c);
    }
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 320; i++) {
      const a = rnd() * Math.PI * 2;
      const el = 0.12 + rnd() * 1.35;
      const r = 300;
      starPos.push(Math.cos(a) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(a) * Math.cos(el) * r);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xFFFFFF, size: 1.6, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
    starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);
  })();
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,250,225,1)');
      grad.addColorStop(0.22, 'rgba(255,238,180,.9)');
      grad.addColorStop(0.55, 'rgba(255,205,120,.28)');
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 }));
  sunSprite.position.set(-140, 108, -230);
  sunSprite.scale.set(78, 78, 1);
  scene.add(sunSprite);
  const moonTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    if (g) {
      const grad = g.createRadialGradient(60, 56, 4, 64, 64, 58);
      grad.addColorStop(0, '#FFFDF2'); grad.addColorStop(0.65, '#E8EDF7'); grad.addColorStop(0.86, 'rgba(210,225,250,.45)'); grad.addColorStop(1, 'rgba(190,210,250,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(160,175,200,.35)';
      g.beginPath(); g.arc(48, 48, 9, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(78, 68, 12, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(62, 86, 6, 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false, opacity: 0.95 }));
  moonSprite.position.set(120, 132, -210);
  moonSprite.scale.set(34, 34, 1);
  scene.add(moonSprite);

  /* =====================================================================
     STATIC BATCHING — merge per-material meshes to cut draw calls
     (animated flag, fountain jets, clouds, instances and sprites stay separate)
     ===================================================================== */
  function mergeStaticScene() {
    scene.updateMatrixWorld(true);
    const skipRoots = new Set([fountainJets, flagMesh, starField, windowMesh, sunSprite, moonSprite]);
    for (const c of clouds) skipRoots.add(c);
    const buckets = new Map();
    const originals = [];
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      for (let p = o; p; p = p.parent) { if (skipRoots.has(p)) return; }
      const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + '|' + (o.receiveShadow ? 1 : 0);
      let g;
      try { g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); }
      catch (_) { return; }
      g.applyMatrix4(o.matrixWorld);
      for (const name of Object.keys(g.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      }
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      g.morphAttributes = {};
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
      buckets.get(key).geos.push(g);
      originals.push(o);
    });
    let mergedCount = 0;
    for (const b of buckets.values()) {
      let merged = null;
      try { merged = b.geos.length > 1 ? mergeGeometries(b.geos, false) : b.geos[0]; }
      catch (err) { merged = null; }
      if (!merged) continue;
      const m = new THREE.Mesh(merged, b.mat);
      m.castShadow = b.cast;
      m.receiveShadow = b.receive;
      m.matrixAutoUpdate = false;
      scene.add(m);
      mergedCount++;
    }
    for (const o of originals) { if (o.parent) o.parent.remove(o); }
    return mergedCount;
  }
  const mergedBatches = mergeStaticScene();

  /* =====================================================================
     PART 4 — POSE CONFIGS, LANDMARK LABELS, THEME, TWEEN ENGINE, LOOP, API
     ===================================================================== */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const OUTSIDE_POS = V3(0, 8.4, 124);
  const OUTSIDE_TGT = V3(0, 5.2, 60);

  /* the "Enter campus" glide: approach road → under the sign → down the avenue → plaza */
  const ENTER_POS = new THREE.CatmullRomCurve3([
    V3(0, 8.6, 128), V3(0, 8.7, 106), V3(0, 8.0, 84), V3(0, 6.8, 67),
    V3(0, 6.7, 52), V3(0, 7.9, 42), V3(0, 10.6, 36)
  ], false, 'catmullrom', 0.5);
  const ENTER_TGT = new THREE.CatmullRomCurve3([
    V3(0, 5.8, 62), V3(0, 6.2, 56), V3(0, 7.4, 36), V3(0, 8.3, 4), V3(0, 8.4, -34)
  ], false, 'catmullrom', 0.5);
  const ENTER_FOV = 52;

  /* landmark viewpoints */
  const VIEWPOINTS = {
    gate:       { name: 'Main Gate',        pos: [7, 8.2, 98],    tgt: [0, 7.6, 63],     fov: 42 },
    plaza:      { name: 'Fountain Plaza',   pos: [13, 7.2, 27],   tgt: [0, 5.2, 2],      fov: 48 },
    academic:   { name: 'Academic Block',   pos: [0, 14, 8],      tgt: [0, 12, -38],     fov: 46 },
    library:    { name: 'Library & Admin',  pos: [6, 13, 22],     tgt: [-46, 7, -11],    fov: 46 },
    auditorium: { name: 'Auditorium',       pos: [4, 12, 14],     tgt: [48, 7, -15],     fov: 46 },
    sports:     { name: 'Sports Ground',    pos: [15, 16, 64],    tgt: [48, 3, 38],      fov: 50 },
    hostels:    { name: 'Hostels',          pos: [-14, 13, 55],   tgt: [-52, 7, 37],     fov: 48 },
    canteen:    { name: 'Canteen',          pos: [-34, 9, 38],    tgt: [-56, 3.5, 15.5], fov: 46 }
  };

  const LANDMARKS = [
    { id: 'gate',       name: 'Main Gate',                    x: 0,   y: 13.8, z: 64 },
    { id: 'plaza',      name: 'Fountain Plaza',               x: 0,   y: 5.6,  z: 8 },
    { id: 'academic',   name: 'Academic Block & Clock Tower', x: 0,   y: 43.8, z: -37 },
    { id: 'library',    name: 'Library & Admin',              x: -50, y: 17.8, z: -12 },
    { id: 'auditorium', name: 'Auditorium',                   x: 50,  y: 20.6, z: -14 },
    { id: 'sports',     name: 'Sports Ground',                x: 48,  y: 7.8,  z: 38 },
    { id: 'hostels',    name: 'Hostels',                      x: -52, y: 16.4, z: 36.5 },
    { id: 'canteen',    name: 'Canteen',                      x: -58, y: 7.4,  z: 15.5 }
  ];

  /* ---------- HTML landmark labels layered over the canvas ---------- */
  const labelEls = [];
  (function buildLabels() {
    if (!labelsLayer) return;
    for (const lm of LANDMARKS) {
      const el = document.createElement('span');
      el.className = 'campusLabel';
      el.dataset.landmark = lm.id;
      el.textContent = lm.name;
      labelsLayer.appendChild(el);
      labelEls.push({ el, x: lm.x, y: lm.y, z: lm.z });
    }
  })();
  const _proj = new THREE.Vector3();
  const _dist = new THREE.Vector3();
  let sizeW = 1, sizeH = 1;
  function updateLabels() {
    if (!labelsLayer) return;
    if (!labelsOn) { labelsLayer.hidden = true; return; }
    labelsLayer.hidden = false;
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
      l.el.style.visibility = 'visible';
      l.el.style.opacity = d > 250 ? '0.55' : '1';
      l.el.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) translate(-50%,-105%)';
    }
  }

  /* ---------- theme (day / night) ---------- */
  function applyTheme(isNight) {
    night = !!isNight;
    if (night) {
      scene.fog.color.setHex(0x0B1322);
      scene.fog.near = 120; scene.fog.far = 380;
      hemi.color.setHex(0x3A4D75); hemi.groundColor.setHex(0x141A26); hemi.intensity = 0.55;
      sunLight.color.setHex(0x9FB6E8); sunLight.intensity = 0.6;
      sunLight.position.set(62, 95, -46);
      fillLight.color.setHex(0xFF9A5C); fillLight.intensity = 0.22;
      fillLight.position.set(-70, 40, 80);
      M.lamp.emissiveIntensity = 2.4;
      M.lamp.color.setHex(0xFFE2A8);
      M.glass.emissiveIntensity = 1.05;
      M.glassDark.emissiveIntensity = 1.0;
      M.water.emissiveIntensity = 0.42;
      cloudMat.color.setHex(0x33415F); cloudMat.opacity = 0.34;
      if (starField) starField.material.opacity = 0.9;
      sunSprite.material.opacity = 0;
      moonSprite.material.opacity = 0.95;
      signMat.color.setHex(0xFFE9CF);
      clockMat.color.setHex(0xE9E2D6);
      renderer.toneMappingExposure = 1.0;
    } else {
      scene.fog.color.setHex(0xF2D9B8);
      scene.fog.near = 170; scene.fog.far = 430;
      hemi.color.setHex(0xD7ECFF); hemi.groundColor.setHex(0x8F805E); hemi.intensity = 1.0;
      sunLight.color.setHex(0xFFF0D2); sunLight.intensity = 2.7;
      sunLight.position.set(-70, 112, 72);
      fillLight.color.setHex(0xFFD9B8); fillLight.intensity = 0.55;
      fillLight.position.set(90, 48, -50);
      M.lamp.emissiveIntensity = 0.25;
      M.lamp.color.setHex(C.lamp);
      M.glass.emissiveIntensity = 0.02;
      M.glassDark.emissiveIntensity = 0.02;
      M.water.emissiveIntensity = 0.15;
      cloudMat.color.setHex(0xFFFFFF); cloudMat.opacity = 0.82;
      if (starField) starField.material.opacity = 0;
      sunSprite.material.opacity = 0.95;
      moonSprite.material.opacity = 0;
      signMat.color.setHex(0xFFFFFF);
      clockMat.color.setHex(0xFFFFFF);
      renderer.toneMappingExposure = 1.04;
    }
    if (booted) renderer.shadowMap.needsUpdate = true;
  }

  /* ---------- renderer sizing ---------- */
  function resize() {
    sizeW = Math.max(1, stage.clientWidth);
    sizeH = Math.max(1, stage.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, sizeW < 620 ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(sizeW, sizeH, false);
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

  /* ---------- orbit controls ---------- */
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.085;
  controls.enablePan = false;
  controls.minDistance = 9;
  controls.maxDistance = 430;
  controls.minPolarAngle = 0.2;
  controls.maxPolarAngle = Math.PI * 0.498;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.autoRotateSpeed = 0.55;
  controls.target.copy(OUTSIDE_TGT);
  canvas.style.touchAction = 'pan-y';
  canvas.tabIndex = 0;

  /* ---------- state helpers & UI ---------- */
  let orbitWanted = false;
  let settleLeft = 0;
  const enterBtnEl = enterBtn;
  function showEnterOverlay(on) {
    if (enteringEl) enteringEl.hidden = !on;
    if (on && enterBarEl) enterBarEl.style.transform = 'scaleX(0)';
  }
  function updateUI() {
    stage.dataset.mode = mode;
    if (enterBtnEl) {
      const on = mode === 'enter' || mode === 'entered';
      enterBtnEl.classList.toggle('active', on);
      enterBtnEl.setAttribute('aria-pressed', on ? 'true' : 'false');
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

  /* ---------- actions ---------- */
  function enterCampus() {
    if (!booted || lost || !controls) return;
    activeView = '';
    orbitWanted = false;
    mode = 'enter';
    setStatus('Entering campus — gliding under the main gate…');
    if (!reduced) showEnterOverlay(true);
    updateUI();
    startTween({
      posCurve: ENTER_POS,
      tgtCurve: ENTER_TGT,
      fovEnd: fovFit(ENTER_FOV),
      dur: 5.4,
      entering: true,
      onProgress(e) { if (enterBarEl) enterBarEl.style.transform = 'scaleX(' + e.toFixed(3) + ')'; },
      done() {
        showEnterOverlay(false);
        mode = 'entered';
        activeView = '';
        setStatus('In campus · on the avenue facing the Academic Block and clock tower');
        updateUI();
      }
    });
  }

  function overviewCampus(opts) {
    opts = opts || {};
    if (!booted || lost || !controls) return;
    activeView = '';
    mode = 'overview';
    orbitWanted = opts.orbit !== false && !reduced;
    const target = V3(0, 2.5, -4);
    const off = V3(90, 67.5, 108).multiplyScalar(overviewScale());
    const endPos = target.clone().add(off);
    setStatus(reduced ? 'Complete overview · static frame' : 'Pulling back to the complete overview…');
    updateUI();
    startTween({
      posCurve: arcCurve(camera.position.clone(), endPos, 0.06),
      tgtCurve: new THREE.CatmullRomCurve3([controls.target.clone(), controls.target.clone().lerp(target, 0.5), target.clone()], false, 'catmullrom', 0.3),
      fovEnd: fovFit(42),
      dur: reduced ? 0 : 2.1,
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
    activeView = id;
    mode = 'viewpoint';
    orbitWanted = false;
    autoOrbit = false;
    controls.autoRotate = false;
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
        setStatus(vp.name + ' viewpoint · drag to look around');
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
    renderer.render(scene, camera);
  }
  function step(dt, tSec) {
    clock += dt;
    waveFlag(tSec);
    for (const c of clouds) {
      c.position.x += c.userData.speed * dt * 1.6;
      if (c.position.x > 235) c.position.x = -235;
    }
    if (fountainJets) {
      const kids = fountainJets.children;
      for (let i = 0; i < kids.length; i++) {
        const k = 0.86 + Math.sin(tSec * 2.6 + i * 1.3) * 0.14;
        kids[i].scale.y = k;
      }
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
  function frame(ts) {
    raf = 0;
    if (!shouldRun()) { running = false; return; }
    const dt = Math.min(0.25, lastTs ? Math.max(0, (ts - lastTs) / 1000) : 0.016);
    lastTs = ts;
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
      if (tween) {
        stopLoop();
        finishTween();
        draw();
      } else {
        autoOrbit = false;
        orbitWanted = false;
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
    autoOrbit = false;
    orbitWanted = false;
    controls.autoRotate = false;
    settleLeft = 0;
    if (mode === 'overview' || mode === 'entered') { mode = 'explore'; activeView = ''; }
    setStatus('Exploring · drag to orbit, pinch or scroll to zoom');
    updateUI();
    ensureLoop();
  });
  controls.addEventListener('change', () => {
    if (!running && !raf) { updateLabels(); renderer.render(scene, camera); }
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
  for (const b of viewBtns) b.addEventListener('click', () => showView(b.dataset.campusView));
  if (labelsBtn) labelsBtn.addEventListener('click', () => setLabels());

  /* ---------- boot ---------- */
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
  waveFlag(0);
  applyTheme(night);
  mode = 'outside';
  activeView = '';
  setStatus('Outside the main gate · press “Enter campus” or drag to explore');
  updateUI();
  draw();
  /* the sun and geometry never move after theme setup, so reuse the shadow map */
  renderer.shadowMap.autoUpdate = false;
  window.RustCampus = {
    ready: true,
    enter: enterCampus,
    overview: overviewCampus,
    showView,
    setOrbit,
    setLabels,
    viewpoints: Object.keys(VIEWPOINTS),
    landmarks: LANDMARKS.map(l => l.name),
    getState() {
      return {
        ready: true,
        lost,
        reduced,
        night,
        mode,
        activeView,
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
        treeCount,
        mergedBatches,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
      };
    }
  };
})();
