# RustRush 🦀

> **🌐 Live:** [Vercel — RustRush 2.0](https://rust-power-showcase.vercel.app) · [GitHub repo](https://github.com/chavansrikar/rust-power-showcase) · [GitHub Pages](https://chavansrikar.github.io/rust-power-showcase/) · **Docs:** [PROJECT.md](PROJECT.md) (complete feature + QA guide) · [ARCHITECTURE.md](ARCHITECTURE.md) (module map)

**RustRush 2.0** is a free and open-source (**MIT**) mobile-first Rust learning showcase on a warm paper-light theme with an optional deep-navy night blueprint:

- **Learn Rust** — a six-chapter interactive course: ownership, borrowing, mutability, lifetimes, thread safety, plus a live borrow-checker playground, 3D ownership engine and quiz.
- **Ferris Reactor + live dashboard (Home)** — a real-time Three.js hero scene with a sculpted, PBR-lit Ferris crab (glossy clearcoat shell, hinged pincers, four pairs of jointed legs, eyestalks, antennae) on an obsidian turntable with studio lighting, PMREM reflections, drag-to-orbit, and Ignite/Pause. In the hero sits an animated KPI dashboard strip — four live tiles (WASM size, reactor equalizer + sparkline, Learn Rust ring, Live Lab) plus a scrolling highlights ticker with a pause/play button — with staggered entrance motion, count-ups, off-screen/tab-hidden pause and reduced-motion fallbacks.
- **Live Lab** — real Rust compiled to WebAssembly (`wasm-snake/` → `docs/rust-snake.wasm`): playable smooth Snake, a raycaster **Maze** with four selectable characters (the chosen character also appears as an animated in-view overlay matching the avatar), a top-down tactical map (walls, exit, trail, BFS route hint), live Rust frame telemetry (480 rays/frame) and a reachable exit, Mandelbrot, N-body gravity, 260 Rust boids flocking, Rust-vs-JS sorting & image-filter races with checksum proofs, a step-by-step **Stuffing Lab** (HDLC bit, CAN bit, DLE character, PPP byte, SLIP, COBS simulation + Rust-vs-JS race + embedded Python core in `docs/stuffing.py`), text analyzer, JSON/Base64/CSV tools, upload→encode/decode media lab, and a polyglot comparison. The cloud-harness editor and terminal are honestly labelled as simulated.
- **ML Lab** — nine-tab interactive machine-learning workbench organised as a plain-English basics-to-advanced path, powered by real Rust/WASM engines (`ml_*` in `docs/rust-snake.wasm`). **Tab 1 · Start Here** is the default: a non-technical guide with a 3-row “in simple words / how it works / try this first” box, a 4-step learning loop, a level key, a 4-stage roadmap linking all 8 simulations in order, an 8-term glossary and “good to know” tips. Then eight hands-on simulations, each with a level badge (Beginner → Intermediate → Advanced → Capstone), plain-English explanation boxes, a “Real-world example (simulated)” card (concrete scenario, simulated data chips, four worked steps and an outcome, with a “Simulate this example” button that walks the steps in order), a “The idea in plain words” card, a “Your tasks” card and Previous/Next topic buttons. The real-world example cards walk through bakery demand forecasting, flat pricing from floor area, micro-loan approval, supermarket shopper segments, phishing-email filtering, courier delivery-time estimation, postcode sorting, card-fraud alerts and clinic X-ray triage. Simulations cover: fit a line with manual sliders or gradient descent (learning rate, divergence, outliers, MSE/R²), classify with logistic regression, k-NN or a CART decision tree, cluster with k-means++/elbow and add clusters live, explore overfitting and ridge regularisation with train/test curves, train a 2-H-1 MLP with Adam on XOR/circles/moons, run a Naive Bayes spam classifier with an editable corpus, threshold anomaly/fraud scoring (precision/recall), and pick an algorithm through a use-case wizard + atlas. **30 tasks** persist under localStorage `rust-ml-tasks-v1`; exposes `window.MLLab`; step tables, decision boundaries and charts are drawn on canvas with reduced-motion and WASM-failure fallbacks and no horizontal overflow at 320/375 px.
- **Computer Networks Lab** — eight progressive modules with interactive simulations, step-by-step execution (play/pause/prev/next/end/speed), parameter controls, experiments/challenges, knowledge checks and localStorage progress: (1) network fundamentals — devices, topologies, LAN/WAN, link-failure path debugging; (2) data transmission — bases, UTF-8 bits/parity, bandwidth vs latency, delay/BDP, simplex/half/full-duplex; (3) OSI/TCP-IP layers and encapsulation; (4) framing & data link — character count, bit/byte stuffing, HDLC/PPP frames, MAC decoding; (5) error detection/correction — parity, checksum, CRC polynomial division, Hamming SEC, head-to-head comparison; (6) flow/error control — Stop-and-Wait, Go-Back-N, Selective Repeat ARQ with window/timeout/drop-token experiments; (7) network layer — IPv4 header, subnet calculator/splitter, distance-vector and link-state routing under link failures, longest-prefix match, NAT/NAPT gateway; (8) transport/application — TCP handshake/teardown, Reno/Tahoe congestion control, TCP vs UDP socket simulation, DNS resolution, HTTP request/response parsing, HTTPS eavesdropper basics. **44 tasks + 35 quiz questions** persist under localStorage `rust-cn-progress-v1`; all simulations call 42 real `cn_*` Rust/WASM exports with a shared memory ABI; exposes `window.CNLab`. Every module covers concepts, real-world uses, interactive canvas diagrams, experiments and assessments; reduced motion jumps players to the end, WASM failure shows a clear error banner, and the mobile layout has no horizontal overflow at 320/375 px.
- **ACE Engineering College, Ghatkesar — stylized 3D campus & Student Complete Guide (Home)** — a lazy-loaded Three.js 0.187 scene rebuilt from the official campus tour (YouTube sources linked in the guide) and grounded in OpenStreetMap footprints via the bundled `scripts/campus_plan/` generator (`© OpenStreetMap contributors, ODbL`; no map tiles or runtime network calls): press **Enter campus** to glide in past the terracotta/peach gate walls (Telugu lettering, crest, “ACE Engineering College · UGC AUTONOMOUS”), white slab canopy and slatted gates, down a tree-lined palm avenue with its directory board and bright white I ❤ ACE lawn, past the sports zone (blue basketball court, red-earth cricket strip with grey matting, sand volleyball, green badminton, long-jump pit, open gym, green cricket & football fields), the canteen terrace and yellow-bus bay, to Sathyam Block (Central Library / Incubation / Exam Cell, red-brick piers, reflective glass), Mallikarjuna (white + red-brick piers, peach stair tower), **Block 2 extruded from its real 12-point OSM footprint as notched twin wings around an open courtyard**, Block 3 Labs & MIC, Ramaiah Auditorium, Subhash Boys Hostel & Mess, five-storey Subham Girls Hostel and a cream residential block with plain facades, paired windows under floor bands, mustard entrance portals, white roof tanks and stair-heads — wrapped around a formal central garden traced from the tour’s aerial frames and fitted inside the surveyed OSM garden polygon (salmon meander walk, 13 round planter discs, white-flowered bed inside a fan-palm ring, pink-paver ring garden with white petals, white-edged brick plazas, compressed arch-shaped loop, lower-right brick plaza + spur and a perimeter tree belt), rebuilt OSM roads as continuous mitered ribbons with raised kerbs, junction pads and lane paint, a rebuilt parking yard with light stone surface, white kerbs/bay lines, three planted centre islands and refined cars, a cream perimeter wall with white pillars and inside hedge, twin swan-neck lamps, and outer semi-rural fields. Modern rendering: a **clean daylight palette** (blue sky dome fading to pale `0xdce9f3` horizon fog, neutral sun/fill/hemisphere light, desaturated brick/terracotta/peach/cream facades, fresher emerald grass/lawn/field textures, muted paths/roads/earth), hand-written **GLSL shaders** for the procedural sky dome (day/night gradients, drifting fbm wisps, sun halo, stars, moon glow) and fresnel reflective glass with mullion grid + warm night cells (glass fog/sky uniforms synced to day/night), ACES filmic tone mapping + clean/split-tone EffectComposer grade pass, baked 512 px facade textures, instanced vegetation (153 organically lobed trees in two instanced canopy variants with dapple foliage + vertex shading, 45 palms including the fan-palm ring, flowers, lamp globes), projected HTML labels with nearest-first overlap culling and vertical nudging on narrow screens, day/night themes, reduced-motion static frames and WebGL fallback (the fallback card says “3D campus needs WebGL” and the status reads “3D unavailable”, while the guide keeps working). **Lenis** (vendored, MIT) adds reduced-motion-safe smooth scrolling with native nested panes, and **GSAP** (vendored) drives guide-card intro stagger and detail-panel transitions; both are optional/guarded. The **Student Complete Guide** covers 12 stops with cards, detail panel (What it is / For students / Good to know / Nearby / Show in 3D), prev/next guided tour and source links — built before 3D loads and still working if WebGL fails; exposes `window.RustCampus`. Mobile-first controls: a two-column mode grid with 44 px targets, 38 px viewpoint chips, 42 px tour buttons, touch-friendly guide cards, nudge-placed labels and no horizontal overflow at 320/375 px. Efficiency: static geometry merged per material (58 batches), all signage on one canvas atlas (1 batch), 69 draw calls at boot and ~71 draw calls / ~111k triangles in the complete overview at desktop (inside the 75-call / 130k-triangle budget), static shadow map, DPR caps and adaptive downscale. Explicitly labelled a **stylized illustration** — not a surveyed map or official publication.
- **Systems, Studio, Code, Why Rust, Docs** — cloud request-lifecycle explorer with a **Live packet journey** simulator (watch one message get encapsulated L7→L1 at the sender, cross a network you pick — home Wi-Fi, 5G mobile, enterprise, satellite, seeded random or custom 4–9 nodes / 2–60 ms links — then decapsulate L1→L7 at the final destination; TCP handshake/data/ACKs, UDP datagrams, loss + retransmit, congestion queues, a full 7-row OSI packet inspector, 7-step OSI ladder and live event log; slowed-down teaching model, no real packets sent) + real-world Rust case studies, customizable ASCII Motion Studio, mini Rust interpreter harness, capability deep-dives, and copyable assets.
- **Monochrome motion** — all core 3D/motion uses one rust-orange hue ramp + ink/chrome; **performance/thermal policy** caps ambient 3D at 24 fps mobile / 30 fps desktop, DPR 1/1.5, stops loops off-screen/inactive/hidden, and lazily boots scenes; the cursor is a minimal adaptive halo that stops animating when idle.
- **Ferris brand** — vector crab logo (`docs/assets/img/ferris-logo.svg` + 1024/180/32 PNGs) and regenerated 1200×630 OG card.
- **Sponsor/founder:** Chavan Srikar (`chavansrikar`) — B.Tech 2nd year, Diploma in AIML, chavansrikar@gmail.com · [Sponsor hardware](https://github.com/sponsors/chavansrikar).

No install, no uploads, works on mobile 320–1280 with graceful fallbacks if JS, WebGL or CDNs fail.

---

The repo also ships a blazing-fast parallel code search & codebase analyzer — **written in pure Rust, standard library only. Zero external crates.** One 674K binary, no dependencies, builds offline anywhere. It exists to show the power of the Rust language:
C-like speed, memory safety guaranteed by the compiler, and fearless concurrency.

```
$ rustrush bench
RustRush benchmark — corpus: 200 files x 2000 lines = 400000 lines (26.70 MiB) in 46.9ms
THREADS         MATCHES         TIME    SPEEDUP
1                   600       20.5ms          —
12                  600        6.0ms       3.4x
Corpus cleaned up. Same code, same work — only threads differ.
```

## Run it

Rust not installed yet? One command (from [rustup.rs](https://rustup.rs)):

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
export PATH="$HOME/.cargo/bin:$PATH"
```

Then:

```bash
cargo build --release          # LTO + opt-level 3, see Cargo.toml
./target/release/rustrush --help
./scripts/demo.sh              # full guided tour (builds + runs everything)
cargo test                     # 42 tests: 33 unit + 9 end-to-end binary tests
```

## Commands

| Command | What it does |
|---|---|
| `rustrush search <PATTERN> [PATH]` | Parallel recursive search, `path:line:text` output. Flags: `-i` ignore-case, `--count`, `--ext rs`, `--threads N`. Exit 0 if found, 1 if not (like `grep`). |
| `rustrush stats [PATH]` | Files / lines / words / total size, per-extension breakdown, largest files. |
| `rustrush dupes [PATH]` | Duplicate finder: group by size (metadata only), then FNV-1a hash the candidates. Reports reclaimable space. |
| `rustrush bench` | Generates a synthetic corpus in a temp dir, cleans it up, and benchmarks 1 thread vs all cores. `--files N --lines N` to tune. |
| `rustrush serve` | Showcase web app at `http://127.0.0.1:8080` — hand-rolled std-only HTTP server with guide tabs, animated ASCII art, `GET /api/stats|search|dupes|health` JSON APIs, and server-authoritative games (Snake, guessing, reaction timer in `src/games.rs`; the browser only renders). `--port`, `--host`, `--path` flags. |

Examples:

```bash
rustrush search "TODO" src -i --ext rs
rustrush stats .
rustrush dupes ~/Documents
rustrush bench --threads 8
rustrush serve --port 8080 --path .   # showcase UI + games at http://127.0.0.1:8080
```

## The power of Rust, mapped to this codebase

| Rust concept | Where | Why it matters |
|---|---|---|
| **Scoped threads** (`std::thread::scope`) | `src/util.rs` `parallel_map` | Workers *borrow* the file list and pattern — no `Arc<Mutex<…>>` plumbing, no clones, and the compiler proves it's race-free. |
| **Generics** | `parallel_map<T, F, R>` | One executor serves search, stats, dupes hashing, and bench — monomorphized to zero-cost concrete code per call site. |
| **Dynamic work-stealing** | `AtomicUsize` counter in `parallel_map` | Fast workers grab the next file; no straggler chunk. No locks on the hot path. |
| **Enums + exhaustive `match`** | `Command` in `src/cli.rs` | Adding a subcommand without handling it is a *compile error*, not a runtime bug. |
| **`Result` + `?`, typed errors** | `src/error.rs` | A custom error enum implementing `Display` + `std::error::Error`; usage errors exit 2, I/O errors exit 1. No exceptions, no nulls. |
| **Traits** | `HumanSize` for `u64` in `src/util.rs` | `26_700_000u64.human()` → `"25.47 MiB"`, used across all subcommands. |
| **Iterators / zero-cost abstractions** | `search.rs`, `stats.rs` | `.lines().filter().map().collect()` compiles to the same tight loop as hand-written C. |
| **Ownership & borrowing** | everywhere | No garbage collector, no `unsafe` blocks in 1,100+ lines — yet threads share data safely. |
| **Release profile** | `Cargo.toml` | `opt-level = 3`, `lto = true`, `codegen-units = 1`: cross-crate inlining for maximum speed, still only 674K. |
| **Testing built in** | `tests/cli.rs` via `CARGO_BIN_EXE_*` | Integration tests run the real binary and assert stdout + exit codes. `cargo test` just works. |

## Architecture

```
src/                       native crate (rustrush CLI + std-only HTTP server)
  main.rs      entry point: parse -> dispatch on Command enum -> exit code
  cli.rs       hand-rolled argument parsing into typed enums (no crates)
  walker.rs    recursive file collection (explicit stack, sorted, skips hidden dirs)
  search.rs    per-file search + highlighting + count mode
  stats.rs     per-file stats + extension aggregation + largest files
  dupes.rs     size buckets -> parallel FNV-1a hashing -> duplicate groups
  bench.rs     synthetic corpus generation + 1-thread vs N-thread timing
  serve.rs     std-only HTTP/1.1 server + JSON APIs over the same cores; game sessions
  games.rs     server-authoritative Snake / guessing / reaction games (+ xorshift PRNG)
  showcase.html animated tabbed showcase page served by serve.rs (include_str!)
  util.rs      parallel_map (the generics/scoped-thread executor), fnv1a64, HumanSize
  error.rs     RushError enum, exit-code mapping
tests/cli.rs   end-to-end tests driving the compiled binary
```

## Honest limitations

Substring search only (no regex crate — that's the point of std-only),
in-memory results per file, Unix-oriented paths. It demonstrates the
language; ripgrep's author shows the same ideas taken much further.

## License

RustRush is free and open-source software released under the
[MIT License](LICENSE) © 2026 Chavan Srikar. You may use, copy, modify, merge,
publish, distribute, sublicense and sell copies of it, provided the copyright
and permission notice are kept. The software comes with no warranty.

Third-party components keep their own licenses:
- `docs/assets/js/vendor/lenis.min.js` — MIT, see `docs/assets/js/vendor/LICENSE-lenis.txt`
- `docs/assets/js/vendor/gsap.min.js` — GreenSock Standard License, https://gsap.com/standard-license
- OpenStreetMap data extract `scripts/campus_plan/campus.osm` — © OpenStreetMap contributors, ODbL 1.0

## About the author

**Chavan Srikar** — B.Tech second-year student, recently completed a Diploma
in AIML (Artificial Intelligence & Machine Learning). He builds with Rust to
learn how fast, safe software really works; this showcase is one of those
experiments, built and shipped during his college years.

- GitHub: [@chavansrikar](https://github.com/chavansrikar)
- Email: chavansrikar@gmail.com

## Contribute & open source

RustRush is **MIT-licensed** and open to issues, docs fixes and focused PRs.
Start with [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, project layout,
the campus QA budget, reduced-motion/fallback rules and the OSM pipeline
([scripts/campus_plan/README.md](scripts/campus_plan/README.md)); see also
[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
GitHub issue/PR templates and a CI workflow (`./scripts/verify.sh`, JS/Python
syntax checks, Stuffing Lab parity) live in `.github/`. Vendor libraries and
their licenses are documented in
[docs/assets/js/vendor/README.md](docs/assets/js/vendor/README.md).

```bash
python3 -m http.server 8099 --directory docs   # preview the static site locally
./scripts/verify.sh                            # fmt + 42 native tests + 69 WASM-crate tests + Node ABI tests (ML/CN included)
```

## Sponsor this work

Sponsorship helps buy hardware — a better laptop for heavier Rust
experiments, embedded boards, and the tools to keep building in public.
Every contribution goes directly into faster experiments and more
open-source Rust tools. **I'm open to any kind of sponsorship** — monthly,
one-time, hardware, cloud/dev-tool credits, or brand partnerships.

**[💛 Sponsor on GitHub](https://github.com/sponsors/chavansrikar)** · **[Full sponsorship details & hardware wishlist → SPONSOR.md](SPONSOR.md)**
