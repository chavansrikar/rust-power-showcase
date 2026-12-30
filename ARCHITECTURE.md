# Architecture — RustRush (Rust Power Showcase)

A zero-dependency Rust project that ships as **one native binary** and **one
WebAssembly module**. This file is the map a human developer needs to extend it.

## Repository map

```
Cargo.toml                  native binary crate (rustrush)
src/
  main.rs                   entry: parse args -> dispatch Command enum -> exit code
  cli.rs                    hand-rolled arg parsing into typed enums
  walker.rs                 recursive file collection (skips hidden dirs)
  search.rs                 per-file text search (+ highlight, count mode)
  stats.rs                  codebase statistics (collect() shared CLI+web)
  dupes.rs                  duplicate finder (size buckets -> FNV-1a hash)
  bench.rs                  synthetic corpus benchmark (1 thread vs all cores)
  games.rs                  NATIVE server games: grid snake / guess / reaction
  serve.rs                  std-only HTTP server + JSON APIs + game sessions
  util.rs                   parallel_map (scoped threads), fnv1a64, HumanSize, json_escape
  error.rs                  RushError enum -> exit codes 0/1/2
tests/cli.rs                integration tests driving the compiled binary
wasm-snake/                 WebAssembly crate (cdylib, panic=abort, LTO)
  src/lib.rs                core browser-side Rust engines + exports (see below)
  src/ml.rs                 ML Lab engines (regression, classification, k-means, ridge, MLP, NB, anomaly, chooser)
  src/cn/                   CN Lab engines: mod.rs (shared ABI), basics, link, errors, arq, network, transport
  tests-node/               Node tests for the WASM ABI (run from repo root; incl. test-ml.mjs + test-cn-*.mjs)
docs/                       deployed static site (Vercel root + GitHub Pages)
  index.html                single HTML shell: metadata, 10 views, header/footer
  rust-snake.wasm           compiled Rust/WASM engines loaded by the page
  stuffing.py               Python reference for all 6 stuffing schemes (embedded in lab)
  og.svg / og.png           1200x630 Open Graph share card
  assets/css/site.css       legacy base styles
  assets/css/redesign.css   2.0 theme: warm paper light + night blueprint
  assets/css/ml.css         ML Lab scoped styles (light + night, mobile-first)
  assets/css/cn.css         CN Lab scoped styles (light + night, mobile-first)
  assets/js/app.js          router (10 views), theme toggle, lab tabs, legacy demos, studio, shared RustWasm loader
  assets/js/learn.js        Rust course, ownership state machine, quiz
  assets/js/ml-lab.js       ML Lab UI (9 tabs: Start Here + 8 simulations, 30 tasks, window.MLLab)
  assets/js/cn-lab.js       CN Lab shell (dashboard, module tabs, quiz, progress, player helper, window.CNLab)
  assets/js/cn-basics.js    CN modules 1–2 (fundamentals, data transmission)
  assets/js/cn-osi-link.js  CN modules 3–4 (OSI/encapsulation, framing/data link)
  assets/js/cn-errors.js    CN module 5 (error detection/correction)
  assets/js/cn-control.js   CN module 6 (ARQ flow/error control)
  assets/js/cn-network.js   CN module 7 (IPv4, subnetting, routing, LPM, NAT)
  assets/js/cn-transport.js CN module 8 (TCP/UDP, congestion, sockets, DNS, HTTP, HTTPS)
  assets/js/motion-layer.js Motion 15 reveals/counters/filter + confetti
  assets/js/network-sim.js  Live packet journey simulator (Systems view)
  assets/js/three-reactor.js Ferris Reactor hero scene (Three.js 0.187)
  assets/js/three-ownership.js lazy 3D ownership visualizer
  assets/js/three-campus.js lazy stylized ACE Ghatkesar 3D campus (Three.js 0.187,
                            GLSL sky/glass shaders, OSM-footprint prisms)
  assets/js/campus-plan.js  GENERATED OSM-derived scene plan (do not hand-edit)
  assets/js/vendor/         Lenis 1.3.32 + GSAP 3.15.0 (minified, licenses + README)
  assets/img/ferris-logo*   Ferris crab vector + 1024/180/32 PNGs
scripts/
  demo.sh                   guided tour of the native CLI
  verify.sh                 full verification: fmt + cargo tests + Node ABI tests
  campus_plan/              campus.osm extract + build_campus_plan.py generator (+ README/requirements)
.github/
  FUNDING.yml               GitHub Sponsors config
  workflows/ci.yml          CI: verify.sh + JS/Python syntax + Stuffing parity + stop IDs
  ISSUE_TEMPLATE/, PULL_REQUEST_TEMPLATE.md
LICENSE / CONTRIBUTING.md / CODE_OF_CONDUCT.md / SECURITY.md / .editorconfig
vercel.json                 Vercel outputs docs/   (GitHub Pages serves docs/ too)
```

## Runtime architecture (browser)

Frontend modules are plain ES modules / IIFEs loaded from `docs/index.html`:

- `app.js` — legacy app + hash router (`showView`). 10 routes: `#/home`,
  `#/learn`, `#/lab`, `#/ml`, `#/cn`, `#/systems`, `#/studio`, `#/code`,
  `#/why`, `#/docs` (keyboard `1-8` switch views, `9` = ML Lab, `0` = Net Lab).
  Also owns the shared memoized `window.RustWasm.load()` singleton used by the
  legacy tools and the ML/CN labs. On view change it dispatches
  `rustrush:view` `{detail:{name}}`; non-route fragments (e.g. `#ownershipLab`)
  infer their parent view. Theme toggle `applyTheme(night)` toggles
  `body.night`, persists `rust-theme` in localStorage, dispatches
  `rustrush:theme`. Also hosts the 3D Maze UI
  (character picker persisted in `rust-maze-avatar`, DPR-aware tactical map,
  BFS route hint, HUD/telemetry around `wasm.maze_step`, timer started on first
  input, immersive body-portal mode, in-view animated character overlay canvas
  matching the selected avatar, rAF gated on win/pause/tab/view/document
  visibility; exposes `window.RustMaze`) and the adaptive cursor halo
  described below.
- `learn.js` — 6-chapter course, ownership state machine, quiz. Emits
  `rustrush:ownership`; exposes `window.RustLearn.ownershipState()`.
- `ml-lab.js` — ML Lab inside `#view-ml` / `#mlApp`. Nine tabs in
  basics-to-advanced order: **Start Here** (default guide: plain-English
  intro, learning loop, level key, 4-stage roadmap with clickable topic cards,
  8-term glossary, tips) followed by eight simulations (fit, classify,
  cluster, spam, overfit, neural, anomaly, choose; each with a level badge,
  three-row plain-English box, a “Real-world example (simulated)” card from
  `RW_EXAMPLES`/`rwCard()` with simulated data chips, four worked steps, a
  result and a `[data-rw-run]` stepper handled by the delegated `#mlApp`
  listener, explanation card and previous/next topic navigation) calling the
  `ml_*` WASM exports through `window.RustWasm.load()`.
  30 tasks persist under localStorage `rust-ml-tasks-v1`; exposes
  `window.MLLab` (`ready`, `tabs`, `activeTab`, `isReady`, `setTab`,
  `getState`, `taskResults`, `resetTasks`, `getWasm`). Canvas charts and
  decision boundaries redraw on tab/view/theme changes, render their final
  state under `prefers-reduced-motion`, and stop rAF off-view; WASM failure
  shows `#ml-boot-error` without breaking the shell.
- `cn-lab.js` — CN Lab shell inside `#view-cn` / `#cnApp`. Dashboard,
  eight module tabs, task list, quiz rendering, progress + experiments in
  localStorage `rust-cn-progress-v1`, shared step-player helper
  (`play/pause/prev/next/end/speed`, jumps to the end under reduced motion),
  memory helpers (`putText`, `out`, etc.) and the `window.CNLab` QA API.
  The six module scripts (`cn-basics.js` → `cn-transport.js`) call
  `CN.register(moduleId, …)` with `build`, `redraw` and `reset`; each module
  registers one `ctx.onRedraw` callback. 44 tasks + 35 quiz questions total.
  WASM failure shows `#cn-boot-error`. No runtime network calls.
- `three-reactor.js` — Home hero Three.js scene. Sculpted procedural Ferris
  crab (organic carapace, clearcoat PBR shell, hinged pincers, 4 leg pairs,
  eyestalks, antennae) on a pedestal with orbit rings and studio lights +
  PMREM `RoomEnvironment`. Waits for `rustrush:view` = home if not the initial
  view before importing Three. Exposes `window.RustReactor.state()`.
- `three-ownership.js` — lazy Three.js ownership scene loaded only when Learn
  opens. Exposes `window.RustOwnershipScene.status()` / `.apply()`.
- `three-campus.js` — lazy stylized 3D ACE Engineering College, Ghatkesar
  campus + Student Complete Guide on Home (`#campus`). The 12-stop guide
  (`STOPS`, shared by chips, cards, detail panel, viewpoints, labels and API)
  and its UI are built synchronously before any 3D work, so the guide still
  works when Three.js/WebGL fails; the module then waits for the Home view +
  an `IntersectionObserver` hit near the stage before importing Three.js,
  `OrbitControls`, `BufferGeometryUtils` and the post-processing addons. Builds
  the scene from frame-by-frame study of the official campus tour and the
  generated OpenStreetMap plan (`campus-plan.js` from
  `scripts/campus_plan/build_campus_plan.py`, © OpenStreetMap contributors,
  ODbL; no map tiles or runtime network requests). Footprint polygons drive
  the real geometry — Academic Block 2 is extruded from its 12-point OSM
  polygon via `pushPolyPrism` as notched twin wings around an open courtyard,
  and OSM roads are rebuilt as continuous mitered ribbons (track ways dropped,
  loop road nudged to clear the garden) with raised kerbs, junction/dead-end
  pads, solid edge lines and dashed centre paint; the central garden is traced
  from the tour's aerial frames and fitted inside the surveyed OSM garden
  polygon. The model is still procedural and stylized:
  terracotta/peach gate walls with Telugu lettering, bronze crest and “ACE
  Engineering College · UGC AUTONOMOUS” + white slab canopy + brick pillars +
  white slatted gates; palm-lined avenue with white directory board; bright
  white I ❤ ACE lawn + royal-palm grove; formal central garden with a salmon
  meander walk, spine/branches, circular loop around a white-flowered bed,
  pink-paver ring garden with white petal swirls and a fan-palm ring, 13 round
  planter discs, white-edged brick plazas, compressed arch-shaped loop,
  lower-right brick plaza + spur, round flower beds, benches, border
  hedges/flowers and a perimeter tree belt; rebuilt parking yard (light stone
  surface, white kerbs/bay lines, three planted centre islands with hedge +
  small tree, refined cars with glasshouses/bumpers/hubcaps); sports zone (blue/
  coral/yellow basketball court behind a chain-link fence, red-earth cricket
  strip with grey matting pitch and practice nets, sand volleyball court, green
  badminton court with net, long-jump pit + clay runway, open gym + parallel
  bars, green cricket/football fields); canteen with blue awnings, kiosks and
  outdoor seating; bus bay with yellow buses and white service van; Block 1
  “Mallikarjuna” (white/grey, peach stair tower, ACADEMIC BLOCK portico);
  Block 2 cream courtyard U-block; Block 3 Labs with Microsoft Innovation
  Center plaque; Sathyam Block · Central Library (SATHYAM tower, terracotta
  library/incubation/exam-cell panels, rooftop solar); Ramaiah Auditorium
  (cream/mustard, white fins, medallions, curved roof); Subhash Boys Hostel +
  Mess (4 storeys; plain white mess hall with steel dining tables), Subham
  Girls Hostel (5 storeys) and a cream residential block (plain cream walls,
  paired windows under floor slab bands, mustard full-height entrance portals
  with dark glazing strips, white roof tanks + stair-heads); cream perimeter
  wall with white coping, white pillars and a continuous inside hedge; twin
  swan-neck street lamps; semi-rural patchwork fields outside the walls;
  tree-lined boundary row and avenue canopies keeping landmark sightlines
  clear (`sightBlocked(x,z,r,topY)` is height-aware); 153 instanced trees in
  two organic 7-lobe canopy variants (dapple foliage map, vertex shading,
  natural green palette) + 45 palms, flowers and lamp globes, clouds hidden in
  high overview shots, sun/moon and stars; clean daylight palette (blue sky
  dome `0x2b73c9 → 0x8fc4ee → 0xdce9f3`, pale horizon fog 185–480, neutral
  sun/fill/hemisphere lights, desaturated brick/terracotta/peach/cream/maroon
  materials, fresher emerald grass/lawn/field textures). **Shaders:** a procedural GLSL sky dome (`skyShaderMat`, shared
  `skyUniforms`/`shaderTime`: day/night linear-space gradients, slow fbm wisps,
  sun halo, twinkling stars, moon glow) replaces the old sky textures; a
  fresnel reflective glass `ShaderMaterial` (`makeGlassMat` for
  glassTeal/glassDark: sky reflection, sun glint, diagonal sheen, mullion grid,
  per-pane warm night lights, manual fog) is shared by towers and windows;
  `GLASS_MATS` keeps glass fog/sky uniforms synced with `scene.fog` in
  `applyTheme()`; `shaderTime.value` advances only with active campus frames
  and `skyUniforms.uNight` follows `rustrush:theme`. Static geometry is merged
  per material (58 batches via a shadow-flag policy that folds lamps/lights,
  trim and ground beds into shared buckets), all signage is packed on one
  2048×1280 canvas atlas (1 batch), ground and facade materials are baked into
  512 px tiling canvas textures with grain, blotches, stains and
  red-brick/terracotta block fields, tree canopies carry dapple foliage maps
  and baked vertex shading, and vegetation is instanced (153 trees, 45 palms
  including the fan-palm ring, flowers, lamp globes); 69 draw calls at boot and
  ~71 draw calls / ~111k triangles in the complete overview at desktop.
  Rendering uses ACES filmic tone mapping plus an
  `EffectComposer` chain (`RenderPass → OutputPass → ShaderPass(GradeShader)`)
  with a custom HalfFloat MSAA target (4× desktop / 0 mobile) for neutral day
  grading and a lifted blue-hour night split-tone, contrast, saturation, lift
  and vignette. **GSAP** (vendored) adds a small
  guide-card entrance stagger (IntersectionObserver-triggered once) and a
  detail-panel cross-fade via a guarded `gsapFromTo` helper with
  `clearProps:'all'`, skipped under reduced motion. Wires camera modes (Enter
  campus glide, Complete overview auto-orbit framed from behind Block 2 across
  the garden toward the gate, 12 stop viewpoints), drag/pinch/
  keyboard orbit, nearest-first decluttered projected labels (vertical nudging
  on narrow stages, CSS-hidden labels skipped), day/night themes via
  `rustrush:theme`, reduced-motion snaps/static frames, WebGL fallback (the
  card says “3D campus needs WebGL”; status reads “3D unavailable”) and
  rAF gating (runs only during tweens, auto-orbit, drag inertia or cloud
  drift). Shadow map renders once per theme; DPR caps 1.6 desktop / 1.35
  mobile with adaptive downscale. Explicitly a stylized illustration, not an
  official map. Exposes `window.RustCampus`
  (`enter/overview/showView/selectStop/nextStop/prevStop/startTour/stopTour/setOrbit/setLabels/stops/getState`).
  Guide copy/STOPS uses the tour’s own signage names (Sathyam Block, Mallikarjuna,
  Ramaiah Auditorium, Subhash Boys Hostel, Subham Girls Hostel, MIC); the
  sources note credits YouTube tour videos and OpenStreetMap contributors (ODbL).
- `motion-layer.js` — Motion 15 scroll reveals (`Motion.inView` is a
  function), counters, capability filter (`[data-filter]` only), rust-ramp
  confetti.
- **Lenis smooth scroll** — `docs/assets/js/vendor/lenis.min.js` exposes the
  global `Lenis` constructor. `app.js` initialises it lazily in
  `initLenisSmoothScroll()` (`window.RustLenis`) unless
  `prefers-reduced-motion: reduce` is set, with `allowNestedScroll: true` so
  terminal/code/guide panes keep native scrolling and native touch scrolling
  on mobile. The Lenis rAF is driven by GSAP's ticker when available (or a
  local rAF fallback), and `showView` routes anchor/top scrolls through
  `window.RustLenis.scrollTo` with the old `scrollIntoView` path as fallback.
  A reduced-motion media-query listener destroys/creates the instance at
  runtime. CSS base rules live at the end of `redesign.css`.
- `network-sim.js` — IIFE for the Systems → Live packet journey simulator.
  `buildTopology(kind, opts)` builds `home`, `mobile`, `enterprise`,
  `satellite` presets plus seeded `random` (5–8 nodes) and `custom` (4–9
  nodes, 2–60 ms/link, 100/1000/10000 Mbps) topologies.
  `buildSimulation({payload, proto, scenario, topology})` runs a deterministic
  discrete-event queue (TCP handshake/data/ACK/RTO retransmit or UDP
  datagrams; link/node/queue legs). Every packet also gets 7 encapsulation legs
  L7→L1 at the sender and 7 decapsulation legs L1→L7 at the final destination.
  Playback interpolates `state.t` from rAF with `sim.simMsPerSec` clamped to
  60–240 simulated ms per real second to suit path length. Renders topology/
  links/capsules/drop bursts on `#netCanvas` (DPR-scaled; vertical top→bottom
  chain with compact labels and 2-column controls under 560 px), updates DOM
  metrics, event log, the 7-step OSI ladder (`#netOsi*`), and the full
  `l7..l1` inspector. Exposes `window.RustNetwork = { show, hide, send, reset,
  setTopology, getState }`; `getState()` includes `topology`, `osi`, and
  per-packet `encapLayers` / `decapLayers` / `linkHops`. `app.js`'s `.sysBtn`
  handler toggles the panel and calls show/hide; the rAF loop stops when
  paused, done, hidden, off-view or off-panel, and reduced motion jumps to the
  completed state. Night palette is read from CSS variables and refreshed via a
  `body` class MutationObserver. Explicitly labelled a simplified teaching
  model (no real packets sent).
- Cursor halo (`#cursorRing`): 16 px adaptive ring follows fine pointers on a
  light spring, grows gently over interactive targets, fades out over text
  fields, gives a tactile press, hides on coarse pointers/reduced motion, and
  stops its rAF loop when settled or hidden.
- Third-party ESM via import map: Three.js 0.187.0 (jsDelivr), Motion 15.0.3,
  canvas-confetti 1.9.4; legacy anime.js 3.2.2 micro-interactions.
- Home dashboard (`redesign.css` ~1282-1440, `motion-layer.js`): `.dash-strip` inside `.hero` (DOM order copy → dashboard → reactor on mobile), KPI tiles + ticker with pause button, `data-anim-idle`/`body[data-doc-hidden]` pause rules, reduced-motion static list. `#view-home` is pre-marked `.active` and a tiny pre-paint script sets `body[data-view]` + `html.rr-route-pending` on deep links so Home never flashes before deferred JS boots.

Performance/thermal policy: ambient 3D runs at 24 fps on <700 px viewports and
30 fps above; DPR capped at 1 (mobile) / 1.5 (desktop); MSAA only >=700 px;
adaptive DPR drop below 20 fps; loops stop when stage not intersecting, view
inactive, document hidden, reduced-motion, or WebGL context lost; reduced
motion renders one static frame; stages use `contain: layout paint` and no
backdrop blur; motes scale with `hardwareConcurrency`. ML/CN lab animation
loops run only while their view/tab is visible and the document is not
hidden; under reduced motion ML charts draw a final static frame and CN step
players jump straight to the end. Both labs make zero runtime network calls —
all simulation code lives in `docs/rust-snake.wasm`. Core motion uses a
single rust-orange hue ramp (#FF5A1F/#FF8A4F/#FFC29E/#C2410C/#7A2A0C) plus
ink/chrome — no teal/violet/blue/pink in 3D/motion. The packet-journey rAF loop
runs only while `state === 'playing'` and the panel + Systems view + document
are visible; reduced motion skips it entirely. The maze loop stops on win,
pause, hidden tab/view/document and off-panel; the cursor halo loop stops once
the spring settles and never starts for touch/reduced motion. The campus
module stops its rAF loop when the camera settles after a tween/drag, when
overview orbit is paused, when the stage leaves the viewport, the Home view is
inactive or the tab is hidden; reduced motion snaps instantly and draws static
frames only.

See `PROJECT.md` for the complete feature + QA documentation.

```
docs/rust-snake.wasm       (wasm-snake/src/lib.rs)
  └─ loadWasm()  (memoized promise — exactly ONE instance, see gotcha below)
       └─ docs/rust-snake.wasm  (wasm-snake/src/lib.rs)
            ├─ snake_new / snake_move / snake_set_angle / snake_step  (smooth sim)
            ├─ maze_new / maze_step / maze_render(base)                (raycaster → IMG_BUF; exit reachability unit-tested)
            ├─ mandel_new / mandel_render / mandel_zoom_at             (fractal → IMG_BUF)
            ├─ nbody_new / nbody_step / nbody_spawn                    (gravity → STATE_BUF)
            ├─ boids_new / boids_step / boids_mouse                    (flock → STATE_BUF)
            ├─ sort_u32 (bench buffer) · fnv1a32_buf · analyze_text
            ├─ stuff_encode / stuff_decode / stuff_bench               (stuffing lab)
            ├─ json_tool · csv_tool · b64_encode / b64_decode          (tools lab)
            ├─ image_filter · rle_encode / rle_decode                  (media lab)
            ├─ ml_lin_init / ml_lin_step / ml_lin_manual              (ML fit a line)
            ├─ ml_cls_init / ml_cls_log_step / ml_cls_knn / ml_cls_tree (ML classify)
            ├─ ml_km_init / ml_km_step / ml_km_elbow                   (ML cluster)
            ├─ ml_poly_fit · ml_nn_init / ml_nn_train                  (ML overfit, neural)
            ├─ ml_nb_train / ml_nb_predict                            (ML spam)
            ├─ ml_anom_new / ml_anom_eval · ml_choose                 (ML anomaly, chooser)
            ├─ cn_topo_path · cn_base_convert · cn_ascii_bits          (CN basics/transmission)
            ├─ cn_tx_calc · cn_duplex_sim · cn_encap                   (CN transmission/OSI)
            ├─ cn_charcount · cn_bitstuff · cn_bitdestuff · cn_byte_stuff · cn_byte_destuff
            ├─ cn_hdlc_frame · cn_hdlc_parse · cn_ppp_frame · cn_mac_parse
            ├─ cn_parity_encode · cn_parity_check · cn_checksum · cn_crc
            ├─ cn_hamming_encode · cn_hamming_decode · cn_error_compare
            ├─ cn_arq_sim                                              (CN ARQ)
            ├─ cn_ipv4 · cn_subnet · cn_subnet_split · cn_route · cn_lpm
            ├─ cn_nat_reset · cn_nat_out · cn_nat_in                   (CN network layer)
            ├─ cn_tcp_handshake · cn_tcp_close · cn_tcp_congestion
            ├─ cn_dns_resolve · cn_http · cn_socket_sim                (CN transport/application)
            └─ state_ptr/state_len · img_buf_ptr · text_buf_ptr · bench_ptr
               · stuff_in_ptr / stuff_out_ptr / stuff_dec_ptr
               · ml_in_ptr / ml_text_ptr / ml_out_ptr / ml_out_len
               · cn_in_ptr (16384 f32) / cn_text_ptr (128 KiB) / cn_bytes_ptr (4 KiB)
               · cn_out_ptr / cn_out_len
```

**Shared-buffer rule:** `STATE_BUF` is one 16 KB buffer reused by every engine
that publishes JSON state. Always `readState()` *immediately* after the step
call that published it, in the same synchronous JS block — never across an
`await`. Pixel buffers (`IMG_BUF`, `RLE_BUF`, `TEXT_BUF`, `BENCH_BUF`) are
separate statics; JS copies out of them synchronously in the same task. ML and
CN each have their own input/output buffers (`ml_*` and `cn_*` above); their
JSON output is read via `*_out_ptr()` / `*_out_len()` (or the `ml_out` / `cn_out`
helpers) immediately after each call, and CN functions return
`{"ok":false,"error":"…"}` on bad input rather than trapping.

**Singleton rule:** `loadWasm()` must return the memoized promise. Two
concurrent calls once created two module instances and the flock was created
in an orphaned instance (the live loop stepped an empty one). Don't refactor
this away.

## Native binary

`src/main.rs` dispatches a `Command` enum (`cli.rs`). Heavy work goes through
`util::parallel_map`: generic over item/closure, scoped threads borrowing the
input slice, dynamic work-stealing via `AtomicUsize`. `serve.rs` is a
hand-rolled HTTP/1.1 server (thread per connection) whose game sessions live
in `AppState` mutex maps. The native snake is grid-stepped (`games.rs`); the
browser snake is the smooth simulation (`wasm-snake`) — same game concept,
two implementations, both tested.

## How to add a Rust tool (the standard recipe)

1. **Rust:** add a section to `wasm-snake/src/lib.rs` — pure `fn` core +
   `#[no_mangle] pub extern "C"` exports + a `#[cfg(test)]` unit test.
2. **Build:** `(cd wasm-snake && cargo test && cargo build --release --target wasm32-unknown-unknown)`
   then copy `target/wasm32-unknown-unknown/release/rustrush_wasm.wasm` to `docs/`.
3. **Node test:** add `wasm-snake/tests-node/test-<name>.mjs` exercising the
   exported ABI (paths are repo-root-relative).
4. **UI:** add a Lab tab button (`data-labtab="<name>"`) + panel
   (`id="lab-<name>"`) in `docs/index.html`. Gate any rAF loop on
   `panel.classList.contains('active')` so hidden panels cost ~0 CPU.
5. **Ship as one batch commit** (engine + UI + tests together), push, then
   `vercel deploy --prod` from the repo root.

## How to add a native feature

Mirror it in `src/`: handler in the owning module, route/arg in
`cli.rs`/`serve.rs`, unit test in-module, integration test in `tests/cli.rs`.
Shared logic used by both CLI and web belongs in a `collect()`-style core
function (see `stats::collect`, `dupes::find`) with thin CLI/web adapters.

## Verify everything

```bash
./scripts/verify.sh   # cargo fmt check + both cargo test suites + all Node ABI tests
```

Node tests must run **from the repo root** (they read `docs/...` relatively).

## Deployment

- **Vercel (primary):** `vercel deploy --prod` from repo root (`vercel.json` → `docs/`).
- **GitHub Pages:** automatic from `main:/docs` on every push.
- **Local native:** `cargo run --release -- serve --port 8080`.

## Commit conventions

Batches, not fragments: one commit = one complete feature (engine + UI +
tests), verified before committing. Fix commits name the root cause.
