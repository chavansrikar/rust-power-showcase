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

A static, mobile-first single-page experience (`docs/index.html`) with eight
hash-routed views. No framework, no build step for the frontend; it deploys as
static files. Real Rust logic runs in the browser through
`docs/rust-snake.wasm` (built from `wasm-snake/`).

### Views

| Route | View | What it does |
|---|---|---|
| `#/home` | **Home** | Hero with the live Three.js **Ferris Reactor** (sculpted crab on an obsidian turntable) and an animated **KPI dashboard strip** in the hero (4 live tiles + pausable highlights ticker), capability cards with category filters, stats, guided tour path (XP, levels). |
| `#/learn` | **Learn Rust** | Six-chapter interactive course (ownership, borrowing, mutability, lifetimes, thread safety), live 3D ownership engine, borrow-checker state machine, quiz with explanations, progress tracking. |
| `#/lab` | **Live Lab** | Real Rust/WASM demos: playable Snake (smooth simulation), raycaster Maze, Mandelbrot explorer, N-body gravity, boids flocking, polyglot comparison, Rust-vs-JS sorting/image-filter races, step-by-step Stuffing Lab (HDLC/CAN bit, DLE character, PPP byte, SLIP, COBS + Rust-vs-JS race + embedded Python core), text analyzer, JSON/Base64/CSV tools, upload → encode/decode media lab, squishy ASCII physics. |
| `#/systems` | **Systems** | Interactive cloud / request-lifecycle explorer (CDN → edge → origin), a **Live packet journey** simulator (7 nodes / 6 links, TCP or UDP, clean / loss / congested scenarios, real-time canvas animation with L1–L7 packet inspector + event log), and real-world heavy-job case studies (rav1e, Discord, ripgrep, Cloudflare, Firefox). |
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
| Lazy scene boot | Ownership module defers Three.js import until Learn opens; reactor defers when the initial view isn't Home. |
| Lazy lab boot | Stuffing Lab and Fractal (Mandelbrot) only initialize when their tab first opens; Studio renders only once its view is active; hidden lab loops (Snake, Maze, N-body, Floyd–Steinberg/ASCII) start/stop on view, tab, visibility and intersection changes. Cursor halo stops its rAF loop when settled. Network simulator animates only while playing, the Systems view + panel are visible, and the document is not hidden; reduced motion skips playback straight to the final revealed state. |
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
- **Maze** — raycaster rendered to pixel buffer (`maze_*`).
- **Mandelbrot** — fractal explorer (`mandel_*`).
- **N-body** gravity (`nbody_*`), **Boids** flocking (`boids_*`, also the hero count "Rust boids / frame").
- **Benchmarks** — `sort_u32`, `fnv1a32_buf`, `analyze_text`.
- **Stuffing Lab** — `stuff_encode(mode, len)`, `stuff_decode(mode, len)`, `stuff_bench(mode, len, rounds)` over `STUFF_IN` / `STUFF_OUT` / `STUFF_DEC` buffers (`stuff_in_ptr`, `stuff_out_ptr`, `stuff_dec_ptr`); modes 1–6 = HDLC bit, CAN bit, DLE character, PPP byte, SLIP, COBS. The embedded Python reference lives in `docs/stuffing.py` (`python3 docs/stuffing.py --test|--bench`, not executed in-browser).
- **Tools** — `json_tool`, `csv_tool`, `b64_encode`, `b64_decode`.
- **Media** — `image_filter`, `rle_encode`, `rle_decode`.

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
  frames.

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
- **Live packet journey** (Systems → 🛰️ Live packet journey): deterministic discrete-event network simulator with a 7-node / 6-link topology (laptop → Wi-Fi AP → home router/NAT → ISP metro → backbone → edge/LB → app server; latencies 5/4/8/18/2/2 ms, model RTT ≈ 92 ms). TCP flow: SYN → SYN-ACK → ACK → MSS 1460 B data segments → cumulative ACKs → 200 OK → final ACK; loss scenario drops one segment on metro fibre and recovers via RTO retransmit (oldest unacked segment, RTO ≈ 96 ms); congested scenario adds queue dwell on metro fibre. UDP flow: no handshake/ACK/retransmit, 1200 B datagrams; single-datagram loss ends “Message lost — UDP does not retransmit”, partial multi-datagram loss returns 400 Incomplete. Payload capped at 4 units (5840 B TCP / 4800 B UDP), “Long payload” preset fills 4950 chars → 4 segments. Canvas draws nodes, links, latency/bandwidth chips, packet capsules on forward/reverse lanes, queue badges, drop bursts and selected-packet outline, responsive to serpentine 2-row layout under 700 px (tiny layout at 320 px). Panels: honest model note, controls (payload, TCP/UDP, scenario, 0.5×/1×/2×, pause/resume, reset, long preset), HUD clock/status + progress, legend, 5 live metric tiles, clickable event log, and L7/L4/L3/L2/L1 packet inspector that follows the latest event (Follow live resumes) with hop-specific NAT/header/frame/physical details. Auto-pauses when leaving the view or hiding the tab; reduced motion shows the completed state without rAF. Verified by a 52-check Playwright QA (TCP clean/pause/resume/reset, loss + RETX, congestion, UDP clean/loss/partial, long & capped payloads, inspector/layer details, view switch pause/resume, reduced motion, mobile 375/320 no overflow; 0 console errors).
- Theme: fresh load light → toggle night → toggle light, persisted.
- Logo crab asset loads; `rust-snake.wasm` and `og.png` present.
- Idle: reactor stopped off Home; ownership deferred at boot and stopped off
  Learn; ownership ready on Learn.
- `node --check` clean for every JS module; duplicate-ID and asset-reference
  checks in CI/QA scripts.

---

## 8. Repository map

```
Cargo.toml / Cargo.lock      native Rust crate (rustrush CLI + server)
src/                         CLI, parallel search/stats/dupes/bench, server, games
tests/cli.rs                 end-to-end binary tests
wasm-snake/                  Rust → WebAssembly crate (browser engines)
docs/                        deployed static site (Vercel root)
  index.html                 single HTML shell, metadata, 8 views, header/footer
  rust-snake.wasm            compiled Rust WASM engines
  og.svg / og.png            1200×630 share card
  assets/css/site.css        legacy base styles
  assets/css/redesign.css    2.0 "forge" theme (light + night blueprint)
  assets/js/app.js           router, theme toggle, lab tabs, legacy demos, studio
  assets/js/learn.js         course, ownership state machine, quiz
  assets/js/motion-layer.js  Motion 15 reveals/counters/filter/confetti
  assets/js/network-sim.js   Live packet journey simulator (canvas + inspector)
  assets/js/three-reactor.js Ferris Reactor hero (Three.js 0.187)
  assets/js/three-ownership.js lazy 3D ownership engine
  assets/img/ferris-logo*    Ferris crab vector + 1024/180/32 PNGs
scripts/                     demo.sh, verify.sh
.github/FUNDING.yml          GitHub Sponsors config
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

- **2.0 Redesign (this batch):** mobile-first forge theme (light + night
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
