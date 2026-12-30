# RustRush 2.0 — Complete Project Documentation

RustRush is a showcase that teaches Rust by letting you touch it. It combines a
warm, editorial **"forge"** interface, a visual Rust course, two real-time
Three.js scenes, and playable demos powered by **real Rust compiled to
WebAssembly** — wrapped around a pure-std native Rust CLI/server project.

| | |
|---|---|
| **Production site** | https://rust-power-showcase.vercel.app |
| **GitHub repo (public)** | https://github.com/chavansrikar/rust-power-showcase |
| **GitHub Pages mirror** | https://chavansrikar.github.io/rust-power-showcase/ |
| **Founder** | Chavan Srikar ([@chavansrikar](https://github.com/chavansrikar)) |
| **Contact** | chavansrikar@gmail.com |
| **Sponsor** | https://github.com/sponsors/chavansrikar |

---

## 1. What the site is

A static, mobile-first single-page experience (`docs/index.html`) with ten
hash-routed views. No framework, no build step for the frontend; it deploys as
static files. Real Rust logic runs in the browser through
`docs/rust-snake.wasm` (built from `wasm-snake/`).

### Views

| Route | View | What it does |
|---|---|---|
| `#/home` | **Home** | Hero with the live Three.js **Ferris Reactor** (sculpted crab on an obsidian turntable) and an animated **KPI dashboard strip** in the hero (4 live tiles + pausable highlights ticker), capability cards with category filters, a lazy **stylized 3D ACE Engineering College, Ghatkesar campus** rebuilt from the official campus tour and OpenStreetMap footprint polygons (`campus-plan.js`; notched twin-wing Block 2 prism, formal garden paths, sightline-aware tree belts) with GLSL sky/reflective-glass shaders and vendored Lenis + GSAP motion (enter-through-gate glide, complete overview orbit, 12 stops / Student Complete Guide with cards + detail + guided tour, color-graded render, labels, day/night, WebGL fallback), stats, guided tour path (XP, levels). |
| `#/learn` | **Learn Rust** | Six-chapter interactive course (ownership, borrowing, mutability, lifetimes, thread safety), live 3D ownership engine, borrow-checker state machine, quiz with explanations, progress tracking. |
| `#/lab` | **Live Lab** | Real Rust/WASM demos: playable Snake (smooth simulation), raycaster **Maze** (four characters, tactical map, live Rust frame telemetry, reachable exit), Mandelbrot explorer, N-body gravity, boids flocking, polyglot comparison, Rust-vs-JS sorting/image-filter races, step-by-step Stuffing Lab (HDLC/CAN bit, DLE character, PPP byte, SLIP, COBS + Rust-vs-JS race + embedded Python core), text analyzer, JSON/Base64/CSV tools, upload → encode/decode media lab, squishy ASCII physics. |
| `#/ml` | **ML Lab** | Nine-tab interactive machine-learning lab organised as a plain-English basics-to-advanced path, running real `ml_*` Rust/WASM engines. Tab 1 **Start Here** (default, 0 tasks) explains machine learning to non-technical readers: a 3-row simple/works/try box, 4-step learning loop, level key, 4-stage roadmap with 8 clickable topic cards, 8-term glossary, tips and a Start with Fit a Line button. Then 8 simulations with level badges (Beginner: fit/classify; Intermediate: cluster/spam/overfit; Advanced: neural/anomaly; Capstone: choose), a 3-row plain-English box, a “Real-world example (simulated)” card (scenario, simulated data chips, four worked steps and an outcome, plus a step-through “Simulate this example” button), “The idea in plain words” explanation card, “Your tasks” card and Previous/Next topic navigation: fit a line (manual sliders / gradient descent / learning-rate divergence / outliers), classify (logistic regression, k-NN, CART tree with decision boundary and metrics), cluster (k-means++ blobs, elbow curve, add clusters), spam (Naive Bayes corpus, retrain, custom message), overfit/ridge (polynomial degree + λ, train/test curves, sweep), neural network (2-H-1 MLP with Adam on XOR/circles/moons and boundary), anomaly/fraud scoring (precision/recall, streaming alerts), and an algorithm chooser + atlas. 30 tasks saved in localStorage `rust-ml-tasks-v1`; `window.MLLab`. |
| `#/cn` | **Computer Networks Lab** | Eight progressive modules (network fundamentals, data transmission, OSI/TCP-IP + encapsulation, framing/data link, error detection/correction, flow/error control ARQ, network layer IPv4/subnet/routing/LPM/NAT, transport/application TCP/UDP/congestion/DNS/HTTP/HTTPS) with concept explanations, real-world notes, interactive canvas diagrams, step-by-step players, parameter experiments/challenges, 44 tasks and 35 quiz questions. All results come from 42 `cn_*` Rust/WASM exports; progress saved in localStorage `rust-cn-progress-v1`; `window.CNLab`. |
| `#/systems` | **Systems** | Interactive cloud / request-lifecycle explorer (CDN → edge → origin), a **Live packet journey** simulator (selectable network — home Wi-Fi, 5G, enterprise, satellite, seeded random or custom 4–9 nodes; every packet encapsulated L7→L1 at the sender and decapsulated L1→L7 at the final destination; TCP/UDP, clean / loss / congested scenarios, real-time canvas animation with full 7-row OSI packet inspector, 7-step OSI ladder + live event log), and real-world heavy-job case studies (rav1e, Discord, ripgrep, Cloudflare, Firefox). |
| `#/studio` | **Studio** | Customizable ASCII Motion Studio with an animated crab built from glyphs; editable scene parameters. |
| `#/code` | **Code** | Cloud-harness code editor with a mini Rust interpreter whose ▶ Run executes your code locally. **Labelled as simulated.** |
| `#/why` | **Why Rust** | Capability deep-dives, heavy workloads, memory-safety and concurrency comparisons. |
| `#/docs` | **Docs** | Copyable project assets, quick reference cards, sponsor/founder section. |

Non-route fragments such as `#ownershipLab` infer their parent view (`learn`)
and survive page reloads.

---

## 2. Brand identity

- **Ferris crab mark** — hand-drawn vector source at
  `docs/assets/img/ferris-logo.svg`, rasterized to `ferris-logo-1024.png`
  (high-resolution master), `ferris-logo-180.png` (apple-touch) and
  `ferris-logo-32.png` (favicon fallback). Used in the header, footer and
  `<link rel="icon">`.
- **Share card** — `docs/og.svg` → `docs/og.png` (1200×630, RGB PNG) with the
  crab, rust-only accents and the "Learn the trust model. Play real Rust."
  message. Full Open Graph + Twitter `summary_large_image` metadata, canonical
  URL, theme-color.
- **Title/description** — "RustRush 🦀 — Learn Rust, Play Real WebAssembly".

### Visual system

- **Default theme:** warm paper light (`--rr-bg: #FFF7EE`).
- **Optional theme:** deep-navy **night blueprint** (`body.night`), toggled by
  the header moon/sun button, persisted in `localStorage` (`rust-theme`).
  Theme changes dispatch `rustrush:theme` so 3D scenes adjust environment and
  fog. Toggling was verified: fresh load light → click night → click light,
  persisted across reload.
- **Monochrome motion rule:** all core animations (3D scenes, legends, live
  indicators, confetti) stay inside a **single rust-orange hue ramp** —
  `#FF5A1F`, `#FF8A4F`, `#FFC29E`, `#C2410C`, `#7A2A0C` — plus neutral
  ink/chrome. No teal, violet, blue, pink or rainbow in motion layers or 3D
  stages.
- Typography: Sora (display), Inter (body), JetBrains Mono (code) via Google
  Fonts with system fallbacks.

---

## 3. Three.js scenes

Three.js **0.187.0** is loaded through an ES module import map from jsDelivr
(`three` + `three/addons/`), with `three.module.min.js` preloaded.

### 3.1 Ferris Reactor — `docs/assets/js/three-reactor.js`

The Home hero stage (`#reactorStage` / `#reactorCanvas`):

- **Sculpted procedural Ferris crab** — not a primitive orb:
  - Organic carapace: 64×40 sphere reshaped per-vertex into a wide, flattened,
    rear-tapered shell with brow lobes, recomputed vertex normals and a
    procedural speckle bump map.
  - Glossy PBR materials: `MeshPhysicalMaterial` clearcoat shell, claws and
    dark claw tips; standard PBR legs, pale joints, chrome/steel accents;
    glossy black `MeshPhysicalMaterial` eyes.
  - Anatomy: two eyestalks with obsidian eye beads, two antennae, mouth plates,
    two chelipeds (shoulder → elbow → forearm → palm) ending in **hinged
    pincers** (fixed lower finger + pivoting upper dactyl), and **four pairs of
    jointed walking legs** (hip → knee → ankle → pointed tip) resting on the
    turntable.
  - Obsidian **turntable pedestal** with glowing rust rim, soft radial contact
    shadow and faint floor grid.
  - Three thin **orbital rings** (independent of crab rotation), device-scaled
    motes (48–100 based on `hardwareConcurrency`), warm core glow sprite.
  - Studio lighting: hemisphere + warm key directional + rust point rim +
    fill directional, plus PMREM environment reflections from
    `three/addons/environments/RoomEnvironment.js`, ACES filmic tone mapping.
- **Interaction:** drag to orbit/tilt with inertia, **Ignite** burst (claw
  raise, pincer open, brighter seam/rings, motes expand, camera lift),
  **Pause/Resume**.
- **Resilience:** if Three.js or WebGL is unavailable, or the context is lost,
  the stage shows the readable fallback card (`#reactorFallback`); controls
  disable gracefully. With `prefers-reduced-motion`, a single static frame is
  rendered and the loop never starts.
- **Lazy/deferred:** if the initial route is not Home, the module waits for the
  `rustrush:view` `home` event before even importing Three.js.

### 3.2 Ownership Engine — `docs/assets/js/three-ownership.js`

Lazy-loaded only when the Learn view opens (`await import('three')` happens
after the `learn` view event). Visualizes Rust's ownership rules on two
pedestals `a` and `b`:

- **Value** — glowing faceted icosahedron (heap `String`) with wireframe shell.
- **Move** (`let b = a`) — the value arcs from pedestal `a` to `b`, old slot
  dims; a use-after-move would be a compile error.
- **Shared borrows** (`&a`) — pale orbiting rings and reader tokens; many may
  coexist, none may mutate.
- **Mutable borrow** (`&mut a`) — deeper-rust exclusive ring; the UI blocks
  combining it with readers.
- **Conflict** — shake + wireframe shield flash (~700 ms) when borrow rules are
  violated.
- **Drop** — value dissolves when released.
- Exposes `window.RustOwnershipScene.status()` (`running`, `visible`,
  `viewActive`, `reduced`, `lost`) and `.apply(state, step)`, with fallback and
  reduced-motion support. Synced from `learn.js`'s ownership state machine via
  `rustrush:ownership` events.

### 3.3 Motion layer — `docs/assets/js/motion-layer.js`

- **Motion 15.0.3** scroll reveals via `Motion.inView`, animated counters,
  capability filter (`[data-filter]` scoped so it never touches image-mode
  filters `[data-mode]`), hero micro-motion.
- **canvas-confetti 1.9.4** with a rust-orange monochrome palette for quiz and
  level-up moments.
- Home dashboard motion: `.dash-strip` entrance/count-ups plus ticker/equalizer/sheen/live-pill pause via `IntersectionObserver` (`data-anim-idle`) and `visibilitychange` (`body[data-doc-hidden]`); ticker has a keyboard pause/play button (WCAG 2.2.2); `prefers-reduced-motion` disables all landing motion and wraps the ticker as a static list.
- Legacy sections keep **anime.js 3.2.2** micro-interactions.

### 3.4 Learning engine — `docs/assets/js/learn.js`

- Six chapters with reading time, takeaways, code snippets and progress.
- Ownership playground state machine: `{ owner, shared, mutable, dropped,
  error }`; actions move / shared borrow / mutable borrow / conflict / drop /
  reset with a live compiler-style log and code line highlight.
- Initial log message is present on load; reset clears state correctly.
- Quiz with explanations and completion, awards XP via the tour system.
- Exposes `window.RustLearn.ownershipState()`.

---

## 4. Performance & thermal policy

The user reported high CPU temperatures, so the runtime is engineered to use
CPU/GPU only when needed and to stop when idle:

| Lever | Policy |
|---|---|
| Frame rate | Ambient 3D capped at **24 fps** below 700 px viewport width, **30 fps** at/above 700 px. |
| Pixel ratio | Renderer DPR capped at **1 on mobile**, **1.5 on desktop** (via `setPixelRatio`), recalculated on resize. |
| Antialiasing | MSAA only when viewport ≥ 700 px. |
| Adaptive quality | If measured FPS stays below 20, pixel ratio drops to 1 (desktop) before shedding frames. |
| Idle stop | Loops run only when the stage is **visible** (`IntersectionObserver`), the **view is active** (`rustrush:view`), the document is **not hidden**, not paused by the user, not reduced-motion, and the WebGL context is alive. |
| Lazy scene boot | Ownership module defers Three.js import until Learn opens; reactor defers when the initial view isn't Home; the ACE Ghatkesar campus module waits for the Home view **and** an `IntersectionObserver` hit near the stage, merges static meshes per material (58 batches via a shadow-flag policy that folds lamps/lights, trim and ground beds into shared buckets), merges all signage onto one canvas-atlas batch, instances trees / palms / flowers / lamp globes (153 trees in two organic 7-lobe canopy variants, 45 palms including the fan-palm ring; 69 draw calls at boot, ~71 draw calls and ~111k triangles in the complete overview at desktop), bakes facade and ground detail into 512 px tiling canvas textures, uses shared-uniform GLSL sky + reflective-glass shader materials (glass fog/sky kept in sync with day/night), renders the shadow map once per theme, caps DPR at 1.6 desktop / 1.35 mobile with adaptive downscale, and runs its rAF loop only during tweens, overview auto-orbit, drag inertia or cloud drift; color grading is a single `EffectComposer` pass. Page-level scroll smoothing (Lenis, reduced-motion guarded) and tiny guide transitions (GSAP) are vendored locally; neither drives the WebGL loop. |
| Lazy lab boot | Stuffing Lab and Fractal (Mandelbrot) only initialize when their tab first opens; Studio renders only once its view is active; hidden lab loops (Snake, Maze, N-body, Floyd–Steinberg/ASCII) start/stop on view, tab, visibility and intersection changes. Cursor halo stops its rAF loop when settled/hidden. The maze stops on win, pause, hidden tab/view/document and off-panel. Network simulator animates only while playing, the Systems view + panel are visible, and the document is not hidden; reduced motion skips playback straight to the final revealed state. |
| Initial load | Non-blocking Google Fonts (`preload` → stylesheet swap), deferred third-party CDN scripts, lazy Hidden-tab rendering (avoids ~80 ms Mandelbrot render at boot). |
| Geometry/particles | Static molded geometry, shared materials (limit `MeshPhysicalMaterial` to shell/claws/eyes/platform), mote count scales with CPU cores (48–100), reduced light count, no dynamic shadow maps (baked radial contact shadow), no `backdrop-filter` over animating canvases (`contain: layout paint` on stages). |
| Legacy loops | Lab/animation loops gate on `panel.active` so hidden panels cost ~0 CPU. |

Verified idle states in headless QA:

- Off Home: reactor `{running:false, visible:false, viewActive:false}`
- Off Learn: ownership `{running:false, visible:false, viewActive:false}`
- At boot on Home: ownership module `deferred` (not loaded)

Note: local headless QA runs on SwiftShader (software WebGL), so measured FPS
there (roughly 11–24) is not representative of real GPU hardware; the caps and
adaptive DPR are the guarantees.

---

## 5. Real Rust / WebAssembly

`docs/rust-snake.wasm` is built from the `wasm-snake/` crate (`cdylib`,
`panic=abort`, LTO) and exposes the browser engines:

- **Snake** — smooth simulation (`snake_new`, `snake_move`, `snake_set_angle`, `snake_step`).
- **Maze** — raycaster rendered to pixel buffer (`maze_*`), 480 rays × 320 rows per frame; the map has a Rust unit test (`maze_exit_is_reachable`) asserting the exit `E` is reachable.
- **Mandelbrot** — fractal explorer (`mandel_*`).
- **N-body** gravity (`nbody_*`), **Boids** flocking (`boids_*`, also the hero count "Rust boids / frame").
- **Benchmarks** — `sort_u32`, `fnv1a32_buf`, `analyze_text`.
- **Stuffing Lab** — `stuff_encode(mode, len)`, `stuff_decode(mode, len)`, `stuff_bench(mode, len, rounds)` over `STUFF_IN` / `STUFF_OUT` / `STUFF_DEC` buffers (`stuff_in_ptr`, `stuff_out_ptr`, `stuff_dec_ptr`); modes 1–6 = HDLC bit, CAN bit, DLE character, PPP byte, SLIP, COBS. The embedded Python reference lives in `docs/stuffing.py` (`python3 docs/stuffing.py --test|--bench`, not executed in-browser).
- **Tools** — `json_tool`, `csv_tool`, `b64_encode`, `b64_decode`.
- **Media** — `image_filter`, `rle_encode`, `rle_decode`.
- **ML Lab** — `ml_lin_init` / `ml_lin_step` / `ml_lin_manual` (linear regression + gradient descent), `ml_cls_init`, `ml_cls_log_step`, `ml_cls_knn`, `ml_cls_tree` (logistic regression, k-NN, CART), `ml_km_init` / `ml_km_step` / `ml_km_elbow` (k-means++), `ml_poly_fit` (ridge polynomial fit), `ml_nn_init` / `ml_nn_train` (2-H-1 MLP with Adam), `ml_nb_train` / `ml_nb_predict` (Naive Bayes), `ml_anom_new` / `ml_anom_eval` (anomaly/fraud scoring), `ml_choose` (algorithm chooser) over `ml_in_ptr` / `ml_text_ptr` / `ml_out_ptr` / `ml_out_len` and the shared canvas grid buffers.
- **Computer Networks Lab** — 42 exports prefixed `cn_*`: topology paths (`cn_topo_path`), base/text conversion (`cn_base_convert`, `cn_ascii_bits`), transmission timing and duplex (`cn_tx_calc`, `cn_duplex_sim`), encapsulation (`cn_encap`), framing (`cn_charcount`, `cn_bitstuff`, `cn_bitdestuff`, `cn_byte_stuff`, `cn_byte_destuff`, `cn_hdlc_frame`, `cn_hdlc_parse`, `cn_ppp_frame`, `cn_mac_parse`), error control (`cn_parity_encode`, `cn_parity_check`, `cn_checksum`, `cn_crc`, `cn_hamming_encode`, `cn_hamming_decode`, `cn_error_compare`), ARQ (`cn_arq_sim`), network layer (`cn_ipv4`, `cn_subnet`, `cn_subnet_split`, `cn_route`, `cn_lpm`, `cn_nat_reset`, `cn_nat_out`, `cn_nat_in`), and transport/application (`cn_tcp_handshake`, `cn_tcp_close`, `cn_tcp_congestion`, `cn_dns_resolve`, `cn_http`, `cn_socket_sim`). They use a shared memory ABI: `cn_in_ptr` (16384 f32), `cn_text_ptr` (128 KiB UTF-8), `cn_bytes_ptr` (4 KiB raw bytes), and JSON output via `cn_out_ptr` / `cn_out_len`; every function returns `{ok, ...}` JSON, with errors as `{ok:false,error}`.

Shared-buffer and singleton rules are documented in `ARCHITECTURE.md` (read
`STATE_BUF` synchronously; `loadWasm()` is a memoized promise).

**Honest labelling:** the terminal, cloud-harness code editor (mini Rust
interpreter) and editor preview are labelled as simulated; the Rust/WASM
engines above are real compiled Rust.

---

## 6. Accessibility & resilience

- Skip link, labelled form controls, `aria-pressed`/`aria-selected`/`aria-expanded`
  states, lab tabs use `role="tablist"` / `tab` / `tabpanel` with `hidden`.
- 3D canvases carry `role="img"` and accessible names; stage controls have
  visible text labels.
- Content remains usable if JS, WebGL, or third-party CDNs fail: fallback
  cards, `<noscript>` message, semantic HTML, content not gated behind motion.
- `prefers-reduced-motion` disables animation loops and renders static 3D
  frames; ML Lab charts render their final state and CN Lab step players jump to the last step immediately.
- ML Lab and CN Lab need no network calls: all engines are in `docs/rust-snake.wasm`. If WASM loading fails, `#ml-boot-error` / `#cn-boot-error` shows a clear error banner while the rest of the page stays usable. CN canvases redraw on tab/lab show; both labs are verified with 0 horizontal overflow at 320/375/1280 px.

---

## 7. QA checklist (verified)

Headless Chromium CDP runs against `python3 -m http.server 8099 --directory docs`:

- All 8 nav routes activate the right view; `#ownershipLab` deep link restores
  Learn.
- Learn: 6 chapters, chapter switching, ownership initial log, move, reset →
  shared borrow, mutable-while-shared conflict blocked, drop, 3D scene state
  sync, quiz completion.
- Home: animated KPI dashboard in hero (4 tiles, count-ups, pausable ticker, off-screen/tab-hidden pause), 10 capability cards, category filter (systems → 2 cards), confetti. `#view-home` ships `.view.active` so Home renders with JS disabled; other views need JS.
- Responsive: no horizontal overflow at 320 / 375 / 768 / 1280 on Home and
  Learn; footer full-bleed width matches viewport (1280 at 1280).
- **Stuffing Lab** (redesigned): 6 protocol cards (HDLC bit, CAN bit, DLE character, PPP byte, SLIP, COBS) with wire-rule mini diagrams and mode-specific accent colours; encode/decode segmented control; bit-pad editor for bit modes; presets + guaranteed-trigger random payload; wire monitor (5-cell run meter for bit modes, special-byte detector chips for byte modes); clickable wire-anatomy strip; token tapes with click/keyboard jump; event pills and per-step notes; timeline scrubber with event markers; keyboard shortcuts (←/→/Home/End/Space); ratio bars; upgraded Rust-vs-JS 64 KB race lanes (racing/winner states, crown); embedded copyable/downloadable Python core (`docs/stuffing.py`, not executed in-browser); live Rust-WASM = JS proof + FNV checksum. Per-step DOM updates only touch changed tokens/segments. ABI + Python parity covered by `wasm-snake/tests-node/test-stuffing.mjs`.
- **3D Maze** (Live Lab → 3D Maze): four selectable characters (Ferris, Bot, Fox, Penguin) persisted in `rust-maze-avatar`; 480×320 Rust/WASM raycaster with an **in-view animated character overlay** drawn above the 3D viewport in the selected avatar’s design (Ferris, Bot, Fox, Penguin — illustrated shapes, walk bob/stride/tail/antenna/sway/blink, lean into turns, soft shadow; reduced motion renders one static frame), plus a top-down tactical map (walls, start, exit, trail, BFS route hint, facing tick, avatar); HUD objective/time/steps/distance and live Rust·WASM telemetry (measured frame time + FPS around `maze_step`); timer starts on first move; keyboard WASD/arrows, drag-to-look, touch D-pad; immersive expand mode portals `#lab-maze` to `body` (Escape closes and restores it); win overlay on entering the exit with Play again; rAF stops on win/pause/tab/view/document hidden. Rust map fixed so the exit is reachable (`maze_exit_is_reachable` unit test). `window.RustMaze.getState().character` reports `{avatar, inView, drawn, canvasWidth, canvasHeight, viewWidth, viewHeight, moving, lean, walkPhase, reducedMotion}`. Verified by Playwright QA (movement/steps/trail/timer/telemetry, drag rotation, pause/resume rAF, immersive/Escape, tab/view rAF gating, restart + end-to-end BFS keyboard solve/win/play-again, reduced motion, mobile 375/320 touch pad + night map theme + no overflow; plus character overlay probes for all four avatars, walking, night, mobile and reduced-motion; 0 console errors).
- **ACE Engineering College, Ghatkesar — stylized 3D campus & Student Complete Guide** (Home → `#campus` / nav “Campus 3D”): lazy Three.js 0.187 module `three-campus.js` builds a procedural, stylized model grounded in the official campus tour (YouTube sources linked in the guide) and OpenStreetMap data via the generated `docs/assets/js/campus-plan.js` (`scripts/campus_plan/build_campus_plan.py` from the bundled `campus.osm`; © OpenStreetMap contributors, ODbL; no map tiles or runtime network calls). OSM footprint polygons drive real geometry: **Academic Block 2 is extruded from its 12-point OSM footprint** with `pushPolyPrism` as notched twin classroom wings joined by front/rear bars around an open courtyard lawn, terrace paths, hedges, benches and palms; OSM roads are rebuilt as continuous mitered ribbons (widths scaled to scene metres, track ways dropped, loop road nudged to clear the garden) with raised kerbs, junction/dead-end pads, solid edge lines and dashed centre paint; other blocks sit in their OSM site frames. Tour-shaped features: asymmetric terracotta/peach gate walls with Telugu lettering, security window, crest and “ACE Engineering College · UGC AUTONOMOUS”, white slab canopy with floodlights, red-brick pillars, white slatted gate leaves; tree- and palm-lined entry avenue with dashed centre line, red-brick footpaths, flower beds, blue banners, white two-panel directory board and twin swan-neck white lamps with globes; bright white “I ❤ ACE” letters on a dark rail with a dense royal-palm grove; formal central garden traced from the tour’s aerial frames and fitted inside the surveyed OSM garden polygon — salmon meander walk, spine and branches, circular loop around a white-flowered bed, pink-paver ring garden with white petal swirls and a fan-palm ring, 13 round planter discs, white-edged brick plazas, compressed arch-shaped loop, lower-right brick plaza + spur, round flower beds, benches, hedge/flower borders and a perimeter tree belt; rebuilt parking yard with light stone surface, white kerbs and bay lines, three planted centre islands (hedge + tree) and refined cars with glasshouses/bumpers/hubcaps; sports zone with blue/coral/yellow basketball court behind a chain-link fence, red-earth cricket strip with a grey matting pitch and practice nets near the gate, sand volleyball court, green badminton court with net, sand long-jump pit with clay runway, green/yellow open-gym bars and green cricket/football fields west of the wall; canteen terrace in Sathyam Block’s open notch with blue awnings, serving counter, outdoor tables/umbrellas and kiosks; bus bay with yellow college buses and a white service van; Academic Block 1 “Mallikarjuna” (white four-storey block with red-brick piers/spandrels, peach parapet and stair tower with “MALLIKARJUNA”, glass strips, “ACADEMIC BLOCK” portico, external stairs, roof AC units); Academic Block 3 Labs (cream block, blue window bands, Microsoft Innovation Center plaque); Sathyam Block · Central Library (white facade with red-brick/terracotta piers, terracotta panels lettered CENTRAL LIBRARY / INCUBATION CENTRE / EXAMINATION CELL, central SATHYAM tower, open courtyard, exterior steps, roof AC and solar array); Ramaiah Auditorium (cream/mustard facade, white fins, crest medallions, wooden doors, wide white-and-black steps, sweeping white curved roof); Subhash Boys Hostel + Mess (4 storeys) and Subham Girls Hostel (5 storeys) plus a cream residential block: plain cream facades with paired windows under floor slab bands, mustard full-height entrance portals with three dark glazing strips, white roof tanks and stair-heads, and a plain white mess hall with steel dining tables; cream perimeter wall along the OSM boundary with white coping, white pillars every ~9 units, an access opening on the west edge and a continuous inside hedge; semi-rural patchwork fields beyond, 153 instanced trees (two organic canopy variants built from seven displaced lobes, dapple foliage map, vertex shading and natural green palette) and 45 palms (royal palms + low fan-palm ring) placed with avenue/boundary rows, formal-garden anchors, a height-aware sightline filter (`sightBlocked(x,z,r,topY)`) that keeps landmark cameras clear, plus instanced flowers and lamp globes, 6 drifting clouds (hidden in high overview shots), sun/moon and stars. **Clean daylight palette:** blue sky dome (`0x2b73c9 → 0x8fc4ee → 0xdce9f3` horizon), pale horizon fog (`0xdce9f3`, 185–480), neutral sun/fill/hemisphere light, desaturated brick/terracotta/peach/cream/maroon materials and fresher emerald grass/lawn/field textures; `GLASS_MATS` keeps glass shader fog/sky uniforms synced with `scene.fog`; night grading is a lifted, readable blue-hour. **GLSL shaders:** a procedural sky dome (`skyShaderMat` with shared `skyUniforms`: day/night linear gradients, drifting fbm cloud wisps, sun halo, twinkling stars, moon glow; `skyUniforms.uNight` follows `rustrush:theme`) and a fresnel reflective glass ShaderMaterial (`makeGlassMat` for glassTeal/glassDark replacing emissive standard materials: sky reflection, sun glint, diagonal sheen, mullion grid, cell-hashed warm night lights, manual fog); `shaderTime` advances only while the campus loop runs. **Motion libraries:** Lenis 1.3.32 (MIT, `assets/js/vendor/lenis.min.js`) provides reduced-motion-safe page smooth scrolling with native nested panes and a `window.RustLenis` handle; GSAP 3.15.0 (`assets/js/vendor/gsap.min.js`) adds a reduced-motion-safe guide-card intro stagger and detail-panel cross-fade with `clearProps:'all'` (vendored with licenses in `docs/assets/js/vendor/README.md`). **Student Complete Guide** (built synchronously before the 3D import, so it works even when WebGL/Three fails): 12 shared-data stops in fixed tour order — Main Gate → I ❤ ACE Lawn → Sports & Games Zone → Canteen & Food Court → Central Library → Academic Block 1 · Mallikarjuna → Academic Block 2 → Academic Block 3 · Labs → Auditorium → Boys Hostel & Mess → Girls Hostel → Bus Bay & Transport — driving chips, cards, detail panel (What it is / For students / Good to know / Nearby chips / Show in 3D), progress readout, guided tour controls (Start/Stop, Prev, Next with wraparound) and projected labels; sources panel (YouTube tour videos + OSM/ODbL, including the `scripts/campus_plan/` generator) and an honest note that the model is a stylized illustration and timings/rules must be confirmed with the college. Modes: **Enter campus** glide; **Complete overview** pull-back behind Block 2 across the garden toward the gate (matching the aerial orientation) with slow auto-orbit (fits narrow screens); 12 viewpoint chips; drag/pinch/scroll orbit + keyboard arrow orbit. Rendering: ACES filmic tone mapping and an `EffectComposer` chain (`RenderPass → OutputPass → ShaderPass(GradeShader)`) with neutral day grading and a lifted blue-hour night split-tone, contrast, saturation, lift and vignette; clean daylight palette + day/night shader `uNight` via `rustrush:theme`; projected HTML landmark labels toggled on/off with nearest-first overlap culling and vertical nudging on narrow stages (responsive CSS-hidden labels skipped); reduced-motion instant snaps/static frames and orbit disabled; WebGL/Three failure shows the fallback card (“3D campus needs WebGL”, status “3D unavailable”) while the guide keeps working. Mobile-first controls: two-column mode grid with 44 px targets, 38 px viewpoint chips (36 px ≤520 px), 42 px tour buttons and 7.5 px labels ≤520 px. Performance: stage waits for Home + `IntersectionObserver`; geometry merged per material (58 batches with a shadow-flag policy that folds lamps/lights, trim and ground beds into shared buckets) + one 2048×1280 sign atlas batch; instanced vegetation; 69 draw calls at boot and ~71 draw calls / ~111k triangles in the complete overview at desktop; shadow map rendered once per theme; DPR caps 1.6 desktop / 1.35 mobile with adaptive downscale; rAF gated to tweens/auto-orbit/drag inertia/cloud drift and stops when settled/offscreen/view inactive/tab hidden. Verified QA: drawCalls 11–75 (>10 and ≤75), triangles 10,001–130,000, labels ≥ 6 at boot (9 desktop, 7 at 375/320 px), 12 stop IDs unchanged, 0 console errors, no overflow at 1440/375/320. API: `window.RustCampus = { ready, enter, overview, showView, selectStop, nextStop, prevStop, startTour, stopTour, setOrbit, setLabels, viewpoints, landmarks, stops, getState }`; `getState()` includes `activeStop`, `guideSelected`, `tourActive`, `stopCount`, `composer`, `grade`, `dpr`, `drawCalls`, `triangles`, `signBatches`, `palmCount`. Explicitly labelled stylized illustration / not an official map.
- **Cursor halo** (fine pointers only): minimal 16 px adaptive halo grows gently over interactive targets, fades over text fields, gives a tactile press, hides on coarse pointers/reduced motion, and stops its rAF loop when settled or hidden. States verified in the full QA run (interactive/plain/text/pressed; 0 console errors).
- **Live packet journey** (Systems → 🛰️ Live packet journey): dynamic topologies — home Wi-Fi preset (7 nodes / 6 links), 5G mobile, enterprise campus, satellite, seeded random (5–8 nodes) and custom (4–9 nodes, 2–60 ms per link, 100/1000/10000 Mbps) with a clear final destination labelled on the canvas and in the HUD. Every packet is encapsulated through all 7 OSI layers L7→L1 at the sender, crosses link/node/queue legs hop by hop, then decapsulates L1→L7 at the final destination. TCP flow: SYN → SYN-ACK → ACK → MSS 1460 B data segments → cumulative ACKs → 200 OK → final ACK; loss scenario drops a segment and recovers via RTO retransmit; congested scenario adds queue dwell. UDP flow: no handshake/ACK/retransmit, 1200 B datagrams, modelled loss endings. Payload capped at 4 units. Playback clock adapts to path length (`simMsPerSec` 60–240, shown in the HUD). Canvas draws nodes, links, latency/bandwidth chips, capsule stack, queue badges and drop bursts; under 560 px it switches to a vertical top→bottom chain with compact labels and a 2-column control grid. Panels: honest model note, controls (payload, TCP/UDP, scenario, 0.5×/1×/2×, pause/resume, reset, long preset, topology select, random generate, custom sliders), 7-step OSI ladder highlighting the active layer, full 7-row packet inspector (`l7..l1`; L5/L6 explicitly simplified), clickable event log and live metrics. `window.RustNetwork.setTopology(kind, opts)` and richer `getState()` (`topology`, `osi`, packet `encapLayers`/`decapLayers`/`linkHops`) exposed. Auto-pauses when leaving the view or hiding the tab; reduced motion shows the completed state without rAF. Verified by 94-check Playwright QA (all presets/random/custom, 7-layer encap/decap to final destination, TCP/UDP scenarios, inspector, pause/reset, view gating, reduced motion, mobile 375/320 vertical layout + custom sliders + no overflow; 0 console errors).
- Theme: fresh load light → toggle night → toggle light, persisted.
- Logo crab asset loads; `rust-snake.wasm` and `og.png` present.
- Idle: reactor stopped off Home; ownership deferred at boot and stopped off
  Learn; ownership ready on Learn.
- `node --check` clean for every JS module; duplicate-ID and asset-reference
  checks in CI/QA scripts.
- `./scripts/verify.sh` passes: 42 native tests + 69 WASM-crate tests + every Node ABI test (ML + all CN modules, plus legacy engines).
- ML Lab Playwright QA: default tab Start Here; basics→advanced tab order and numbered tabs 1–9; Start Here roadmap/steps/glossary and per-topic level badges, plain-English boxes, explanation cards, task counts and Prev/Next links verified; every one of the 9 tabs has a simulated real-world example card with 3+ data chips, 4 numbered steps and a result, the “Simulate this example” stepper highlights steps in order and finishes with all steps on + Replay (instant under reduced motion), no duplicate ids, 0 overflow at 1280/375/320 px; all 30 tasks completed through the UI (30/30 task rows marked done, persisted through reload), 0 console errors, 0 overflow across all 9 tabs at 375/320 px, all canvases drawn under reduced motion with instant fit/cluster/anomaly behaviour, WASM-failure fallback visible at 375 px with the shell intact.
- CN Lab Playwright QA (`/tmp/opencode/qa_cn.py`): all 44 tasks and 35 quiz answers completed through real UI clicks across 8 modules (initial state 0/44, so silent builds never auto-complete tasks); 8/8 modules show 100%; reload persistence restores 44/44 tasks + 35/35 quiz answers; every visible canvas is non-blank; 0 overflow at 1280/375/320 px; reduced-motion players jump to the end; WASM-failure fallback: `#cn-boot-error` visible with no uncaught errors; 0 console/page errors.

---

## 8. Repository map

```
Cargo.toml / Cargo.lock      native Rust crate (rustrush CLI + server)
src/                         CLI, parallel search/stats/dupes/bench, server, games
tests/cli.rs                 end-to-end binary tests
wasm-snake/                  Rust → WebAssembly crate (browser engines)
docs/                        deployed static site (Vercel root)
  index.html                 single HTML shell, metadata, 10 views, header/footer
  rust-snake.wasm            compiled Rust WASM engines (snake/maze/boids/ML/CN)
  og.svg / og.png            1200×630 share card
  assets/css/site.css        legacy base styles
  assets/css/redesign.css    2.0 "forge" theme (light + night blueprint)
  assets/js/app.js           router, theme toggle, lab tabs, legacy demos, studio
  assets/js/learn.js         course, ownership state machine, quiz
  assets/js/motion-layer.js  Motion 15 reveals/counters/filter/confetti
  assets/js/network-sim.js   Live packet journey simulator (canvas + inspector)
  assets/js/three-reactor.js Ferris Reactor hero (Three.js 0.187)
  assets/js/three-ownership.js lazy 3D ownership engine
  assets/js/three-campus.js  lazy stylized ACE Ghatkesar 3D campus (Three.js 0.187, GLSL shaders)
  assets/js/campus-plan.js   generated OSM-derived scene plan (do not hand-edit)
  assets/js/ml-lab.js        ML Lab shell/UI (9 tabs: Start Here + 8 simulations, 30 tasks, window.MLLab)
  assets/js/cn-lab.js        CN Lab shell/dashboard/player/quiz/WASM helpers (window.CNLab)
  assets/js/cn-{basics,osi-link,errors,control,network,transport}.js  CN Lab 8 modules
  assets/css/ml.css / cn.css scoped lab styles (light + night, mobile-first)
  assets/js/vendor/          Lenis 1.3.32 + GSAP 3.15.0 + licenses/README
  assets/img/ferris-logo*    Ferris crab vector + 1024/180/32 PNGs
scripts/                     demo.sh, verify.sh
  campus_plan/               campus.osm + build_campus_plan.py + README/requirements
.github/                     FUNDING.yml, workflows/ci.yml, issue/PR templates
LICENSE                      MIT (pure MIT text; third-party component licenses in README `## License` + vendor docs)
CONTRIBUTING.md              setup, rules, QA budget, PR checklist
CODE_OF_CONDUCT.md           Contributor Covenant 2.1
SECURITY.md                  private vulnerability reporting + scope
.editorconfig                editor defaults
vercel.json                  serves docs/
ARCHITECTURE.md              developer module map and rules
PROJECT.md                   this document
```

---

## 9. Release & deployment

```bash
# 1. Static checks
node --check docs/assets/js/*.js

# 2. Commit + push (GitHub Pages publishes docs/ from main)
git add -A && git commit -m "..." && git push origin main

# 3. Vercel production
timeout 300 vercel deploy --prod --yes

# 4. Verify live
curl -I https://rust-power-showcase.vercel.app/
curl -I https://rust-power-showcase.vercel.app/og.png
curl -I https://rust-power-showcase.vercel.app/assets/img/ferris-logo.svg
```

The local native `rustrush serve` on port 8080 is intentionally kept stopped.

---

## 10. Sponsor & founder

**Chavan Srikar** — B.Tech 2nd-year student, Diploma in AIML (Artificial
Intelligence & Machine Learning). Building Rust projects in public to learn how
fast, safe systems actually work.

- GitHub: [@chavansrikar](https://github.com/chavansrikar)
- Email: chavansrikar@gmail.com
- Sponsor hardware (better laptop, embedded boards, Rust experiments):
  https://github.com/sponsors/chavansrikar
  (also configured in `.github/FUNDING.yml` and the site footer/Why Rust CTA)

---

## 11. Change log (recent batches)

- **OSM road continuity, fitted garden, rebuilt parking, organic trees, clean daylight palette & pure MIT (this batch):** rebuilt the campus roads from OSM ways as continuous mitered ribbons with raised kerbs, junction/dead-end pads, solid edge lines and dashed centre paint (track ways dropped; the loop road follows the surveyed alignment) so no corridor gaps remain. Refit the central garden inside the surveyed OSM garden polygon with white edging on every walk, salmon meander walk, 13 planter discs, white-flowered fan-palm ring, pink-paver petal ring, compressed arch-shaped loop, lower-right brick plaza + spur to the loop road, left/right branch connections and a perimeter tree belt. Rebuilt the parking yard with a light stone surface, white kerbs and bay lines, three planted centre islands (hedge + small tree), refined cars (glasshouse/bumpers/lights/hubcaps) and empty bays. Replaced the tree system with two organic canopy variants (seven displaced lobes each, dapple foliage texture, vertex shading and natural green palette; 153 trees, 45 palms) and made `sightBlocked(x,z,r,topY)` height-aware. Applied a clean daylight palette (blue sky dome `0x2b73c9 → 0x8fc4ee → 0xdce9f3`, pale horizon fog 185–480, neutral lights, softer plaster, desaturated brick/terracotta/peach/cream/maroon, fresher emerald grass/lawn/field, muted paths/roads/earth), synced glass shader fog/sky uniforms via `GLASS_MATS`, neutralised day grading and lightened night to a readable blue-hour; added a shadow-flag policy that folds lamps/lights, trim and ground beds into shared buckets (58 merged batches + 1 sign atlas; 69 boot draw calls, 71 overview draw calls, 111,268 overview triangles, inside the 75-call / 130k-triangle budget). Mobile-first pass: 44 px mode buttons, 38/36 px viewpoint chips, 42 px tour buttons, vertical label nudging with CSS-hidden label skipping and 7–9 boot labels, 7.5 px labels ≤520 px, no horizontal overflow at 320/375/1440 px. Fallback status now reads “3D unavailable” with the “3D campus needs WebGL” card; source/header docs and QA scripts updated. Replaced `LICENSE` with pure ASCII MIT text so GitHub detects MIT, moved third-party license notes into README `## License`, and stated MIT/open-source status in the README intro. All 12 stop IDs, OSI simulator, 3D Maze, cursor halo and Stuffing Lab preserved (`STUFF_PY` byte-identical, 0 console errors).
- **Reference-accurate garden, hostels, wall & overview (previous batch):** re-traced the central garden from the official tour's aerial garden sequence onto the OSM garden frame: salmon-paver meander walk, spine and left branch to a brick plaza, circular loop around a white-flowered bed, pink-paver ring garden with cream rim, earth bed, four white petal swirls and a fan-palm ring, 13 round planter discs with shrub + sapling, three brick plazas with steps, right-hand walk + right-down branch + arch-shaped loop, hedge/flower borders, four round flower beds, benches, nine top-edge royal palms and filtered border/arch trees; added salmon paver and terracotta brick procedural textures, brighter leaf/palm palettes and a separate instanced fan-palm crown mesh. Rebuilt roads from OSM widths (×0.5) with lighter asphalt, solid edge lines and dashed centre paint, nudged the OSM loop road outward and made `nearRoad` use the actual road geometry. Rewrote hostels to plain cream facades with paired windows under floor bands (boys 4 storeys + white mess with steel tables, girls 5 storeys, cream external block), added mustard full-height entrance portals with dark glazing strips, white roof tanks and stair-heads. Replaced the perimeter wall with a cream wall, white coping, white pillars every ~9 units, west access opening and continuous inside hedge; rebuilt street lamps as white tapered poles on dark bases with twin swan-neck arms, cone shades and instanced globes; changed the I ❤ ACE letters to bright white and the near-gate cricket pitch to a grey roof-matting strip. Re-aimed the complete overview camera behind Block 2 across the garden toward the gate (fov 44, 1.6× distance, target −4,2,6) and updated guide copy/cameras (girls hostel, canteen, sports, hostels, I ❤ ACE). Efficiency: dropped the separate lane/slab materials (lane paint and slab trim share existing `M.white` batches), leaving 59 merged batches + 1 sign atlas, ~72 draw calls / ~99.7k triangles in the complete overview (≤75 / ≤130k). Docs/README/PROJECT/ARCHITECTURE and hero/aria copy updated (YouTube + OSM/ODbL sources only). All 12 stop IDs, OSI simulator, maze, cursor halo and Stuffing Lab preserved; 0 console errors.
- **OSM-footprint rebuild + shaders + Lenis/GSAP + open-source scaffolding (previous batch):** rebuilt campus structure on the generated OSM plan (`scripts/campus_plan/build_campus_plan.py` → `docs/assets/js/campus-plan.js`): Academic Block 2 is now extruded from its real 12-point polygon as notched twin wings around an open courtyard (terrace paths, hedges, benches, palms, rooftop AC/tank/hut), the central garden was rebuilt with a sampled meandering loop, circular palm-island plaza, radial/diagonal spokes, raised parterres and planters, and planting adds avenue/boundary tree rows, 5-sphere canopies, richer inner/outer belts (now 125 rain trees, 29 palms) plus a `sightBlocked` view-corridor filter. Facades shifted to white + red-brick/terracotta (Mallikarjuna, Sathyam/Central Library, hostels with real balconies/railings/stair bay, brick residential block). Added shared-uniform GLSL shaders: procedural sky dome (`skyShaderMat`) and fresnel reflective glass with mullion grid/night cells (`makeGlassMat`), driven by `shaderTime`/`skyUniforms.uNight`. Re-framed gate/outside, I ❤ ACE and overview cameras. Vendored Lenis 1.3.32 (MIT) and GSAP 3.15.0 with licenses/README; `app.js` initialises reduced-motion-safe Lenis (`window.RustLenis`, `allowNestedScroll`, GSAP ticker) and routes `showView` scrolling through it; `three-campus.js` adds guarded GSAP guide-card intro stagger and detail-panel transitions (`clearProps:'all'`). Boot stats: 67 draw calls, 84,378 triangles, 57 batches, 125 trees, 29 palms, 8 labels, 0 console errors. Added open-source scaffolding: MIT `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `.github/` issue/PR templates + CI workflow, `.editorconfig`, `scripts/campus_plan/README.md` + `requirements.txt`; refreshed README/PROJECT/ARCHITECTURE/index copy/header comments. All 12 stop IDs and other demos (OSI, maze, cursor halo, Stuffing Lab) preserved.
- **Tour-accurate, real-world-grounded ACE Ghatkesar campus + realism pass (earlier batch):** re-studied the official campus tour (`OakXwCxhMkQ`) frame-by-frame and cross-checked the footprint, facility list and surrounding roads against OpenStreetMap data (© OpenStreetMap contributors, ODbL; reference only — no map tiles or runtime network calls) to rebuild the model around the real campus: asymmetric terracotta/peach gate walls with Telugu lettering, bronze crest and “ACE Engineering College · UGC AUTONOMOUS”, white slab canopy and slatted gates; white two-panel directory board; chrome I ❤ ACE lawn with royal-palm grove; Sathyam Block (Central Library / Incubation Centre / Exam Cell) with SATHYAM tower and terracotta signage; Mallikarjuna block with peach stair tower and ACADEMIC BLOCK portico; Microsoft Innovation Center plaque and roof AC units on Block 3; cream/mustard Ramaiah Auditorium with white fins, crest medallions and curved roof; Subhash Boys Hostel & Mess and Subham Girls Hostel with solar panels; green badminton court with net, sand long-jump pit with clay runway, sand volleyball, blue/coral/yellow basketball court, cricket nets and open gym; bright-yellow buses and a white service van. Added the big east central garden (striped lawn, circular paver ring path around a raised palm island, meandering paver paths to the avenue/auditorium/sports branch, ten round raised planters with clipped shrubs and flowers, benches) and upgraded the west ring garden; added semi-rural patchwork fields beyond the walls and 81 rain trees / 58 palms with baked canopy shading; upgraded ground and all seven facade textures to 512 px procedural surfaces with grain, soft blotches, rain stains, brick/ashlar block fields and baked shading; clouds hidden in high overview shots; STOPS/guide copy, hero, aria-label and sources note (YouTube + OpenStreetMap/ODbL) updated. Performance stays inside budget: 56 merged material batches + one 2048×1280 sign atlas, ~68 draw calls and ~53k triangles at desktop. Verified with 76-check campus QA (desktop light/night, mobile 375/320, reduced motion, fallback), 12-stop screenshot probe and overview review; docs updated.
- **Student Complete Guide + color grading + efficiency pass (earlier batch):** reviewed public YouTube campus-tour videos frame-by-frame and rebuilt the procedural Three.js campus to match the real ACE Engineering College, Ghatkesar layout — ochre gate wall with blue crest, cream canopy, brick pillars and slatted red gates; palm-lined avenue with dashed centre line; I ❤ ACE lawn; painted basketball court, cricket nets and open gym; canteen with blue awnings, kiosks and outdoor seating; bus bay with yellow buses and blue truck; Block 1 “Mallikarjuna” (red brick + blue glass, external stairs, roof sign); Block 2 courtyard U-block; Block 3 Labs; Central Library; Auditorium with mustard slits and white curved roof; Boys Hostel + Mess and Girls Hostel; perimeter walls/hedges; 89 instanced trees, 43 palms, flowers and lamps. Added a 12-stop **Student Complete Guide** (cards, detail panel, nearby chips, Show in 3D, prev/next guided tour, research sources with YouTube links, honest confirm-with-college note) built before the 3D import so it survives WebGL/Three failure; added ACES filmic tone mapping + EffectComposer grade pass (split toning, contrast, saturation, lift, vignette) and day/night tuning; efficiency pass — static geometry merged into 41 material batches, all signage on one 2048×1024 canvas atlas (1 batch), instanced vegetation, baked facade textures, ~54 draw calls and ~45k triangles at desktop, static shadow map, custom HalfFloat MSAA target, DPR caps with adaptive downscale, decluttered projected labels; 76-check Playwright QA plus screenshot review; docs updated.
- **Network 7-layer OSI + dynamic topologies, Maze in-view character + initial ACE Ghatkesar 3D campus (previous batch):**
  rebuilt the packet-journey simulator around dynamic topologies (home, 5G,
  enterprise, satellite, seeded random, custom 4–9 nodes / 2–60 ms links /
  100·1000·10000 Mbps) and a real 7-layer path — every packet is encapsulated
  L7→L1 at the sender and decapsulated L1→L7 at the final destination with a
  full 7-row inspector, 7-step OSI ladder and path-adaptive playback clock;
  mobile layout now uses a vertical top→bottom chain and compact 2-column
  controls; 94-check QA. Upgraded the 3D Maze with four persisted characters,
  tactical map with BFS route hint/trail, HUD + live Rust·WASM frame telemetry
  around `maze_step`, timer on first input, immersive expand mode, win overlay
  and rAF gating (win/pause/tab/view/document); fixed the enclosed maze exit
  in `wasm-snake` and added `maze_exit_is_reachable` (WASM rebuilt); 49-check
  QA. Added an animated in-view character overlay to the 3D Maze that matches
  the selected avatar (all four characters, lean/walk phases, reduced-motion
  static frame). Added a lazy, procedural Three.js 3D campus of ACE Engineering
  College, Ghatkesar on Home: enter-through-gate glide, complete-overview
  auto-orbit, 8 landmark viewpoints, projected labels, day/night adaptation,
  WebGL fallback, batched static geometry, rAF stopped when settled and
  reduced-motion static frames — labelled a stylized illustration, not an
  official map. Kept the existing minimal adaptive halo cursor (the Ferris crab
  cursor experiment was removed).
- **2.0 Redesign:** mobile-first forge theme (light + night
  blueprint); eight views with router rework (deep-link parent inference,
  `#code` fix); Learn course + ownership 3D + quiz; Motion layer; capability
  filters; three.js Ferris Reactor (now a fully sculpted realistic Ferris crab
  on a turntable with PBR materials, hinged pincers, four leg pairs, studio
  lighting + PMREM environment); lazy-loaded ownership 3D; performance/thermal
  policy (24/30 fps caps, DPR 1/1.5, MSAA gating, idle stops, lazy boot);
  monochrome rust ramp across motion; vector Ferris crab logo + favicons + new
  OG card; footer restructure/full-bleed fix; a11y pass; honest simulated
  labels.
- **Live packet journey (Systems):** added a real-time network transfer simulator to the Systems view (`network-sim.js`, 7 nodes / 6 links, TCP + UDP, clean/loss/congested scenarios, slowed-down teaching model with 1 real second ≈ 60 simulated ms at 1×); canvas packet animation with forward/reverse lanes, queue badges, drop bursts, responsive serpentine layout for mobile; live event log, clickable packet selection with Follow live, hop-aware L1–L7 packet inspector (NAT rewrite, MAC frame, physical link), metrics, HUD/progress, pause/resume/reset, long-payload preset, honest model note; rAF loop gated to playing + visible Systems view + tab visible and skipped in reduced motion; 52-check Playwright QA at desktop + 375/320 px.
- **Stuffing Lab UI + cursor + speed pass:** redesigned Stuffing Lab workbench (protocol cards, bit pad, wire monitor, interactive wire anatomy, timeline with marks, event pills, clickable tokens, keyboard shortcuts, ratio bars, race winner states, Python editor frame); redesigned cursor from a 32 px lagging ring (≈53 px expanded) into a 16 px adaptive halo (≈28 px over interactive elements, hidden over text fields, tactile press, spring that stops its rAF loop when settled, off on touch/reduced motion), with gentler button proximity pull; performance pass: non-blocking fonts, deferred CDN scripts, lazy Stuffing/Mandelbrot/Studio boot, all canvas/ASCII/lab loops gated to visible+active views, and incremental per-step DOM updates for the Stuffing Lab.
- **Earlier:** red-orange theme batch, WebGL fallback guard + inline favicon,
  OG/Twitter cards, founder/sponsor + FUNDING, night button visibility, upload
  media lab, keyboard view shortcuts, monochrome ASCII studio renderer, mobile
  studio ordering.
