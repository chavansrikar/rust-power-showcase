# RustRush 🦀

> **🌐 Live:** [Vercel — RustRush 2.0](https://rust-power-showcase.vercel.app) · [GitHub repo](https://github.com/chavansrikar/rust-power-showcase) · [GitHub Pages](https://chavansrikar.github.io/rust-power-showcase/) · **Docs:** [PROJECT.md](PROJECT.md) (complete feature + QA guide) · [ARCHITECTURE.md](ARCHITECTURE.md) (module map)

**RustRush 2.0** is a mobile-first Rust learning showcase on a warm paper-light theme with an optional deep-navy night blueprint:

- **Learn Rust** — a six-chapter interactive course: ownership, borrowing, mutability, lifetimes, thread safety, plus a live borrow-checker playground, 3D ownership engine and quiz.
- **Ferris Reactor + live dashboard (Home)** — a real-time Three.js hero scene with a sculpted, PBR-lit Ferris crab (glossy clearcoat shell, hinged pincers, four pairs of jointed legs, eyestalks, antennae) on an obsidian turntable with studio lighting, PMREM reflections, drag-to-orbit, and Ignite/Pause. In the hero sits an animated KPI dashboard strip — four live tiles (WASM size, reactor equalizer + sparkline, Learn Rust ring, Live Lab) plus a scrolling highlights ticker with a pause/play button — with staggered entrance motion, count-ups, off-screen/tab-hidden pause and reduced-motion fallbacks.
- **Live Lab** — real Rust compiled to WebAssembly (`wasm-snake/` → `docs/rust-snake.wasm`): playable smooth Snake, a raycaster **Maze** with four selectable characters (the chosen character also appears as an animated in-view overlay matching the avatar), a top-down tactical map (walls, exit, trail, BFS route hint), live Rust frame telemetry (480 rays/frame) and a reachable exit, Mandelbrot, N-body gravity, 260 Rust boids flocking, Rust-vs-JS sorting & image-filter races with checksum proofs, a step-by-step **Stuffing Lab** (HDLC bit, CAN bit, DLE character, PPP byte, SLIP, COBS simulation + Rust-vs-JS race + embedded Python core in `docs/stuffing.py`), text analyzer, JSON/Base64/CSV tools, upload→encode/decode media lab, and a polyglot comparison. The cloud-harness editor and terminal are honestly labelled as simulated.
- **ACE Engineering College, Ghatkesar — stylized 3D campus & Student Complete Guide (Home)** — a rebuilt, lazy-loaded Three.js 0.187 scene shaped by frame-by-frame study of the official campus tour (YouTube sources linked in the guide) and cross-checked against OpenStreetMap real-world context: press **Enter campus** to glide in past the asymmetric terracotta/peach gate walls (Telugu lettering, bronze crest, “ACE Engineering College · UGC AUTONOMOUS”), white slab canopy and slatted gate leaves, down the palm-lined avenue with its white directory board and chrome I ❤ ACE lawn, past the sports zone (blue basketball court, sand volleyball court, green badminton court, three cricket nets, long-jump pit, open gym), canteen with blue awnings and bus bay with yellow buses and a white service van, to Sathyam Block (Central Library, Incubation Centre, Exam Cell), Mallikarjuna academic block, Blocks 2 & 3 (Microsoft Innovation Center plaque), Ramaiah Auditorium, Subhash Boys Hostel & Mess and Subham Girls Hostel — linked by two circular palm-island gardens (the big east lawn with ring path, meandering paths and round planters, and the west ring garden) with semi-rural patchwork fields beyond the walls. Signage follows the tour’s own boards and directory; textures are richer 512 px procedural canvas surfaces with baked weathering. A **Student Complete Guide** covers all 12 stops with cards, a detail panel (What it is / For students / Good to know / Nearby / Show in 3D), prev/next guided tour and source links — built before 3D loads and still working if WebGL fails. Realistic color grading (ACES filmic tone mapping + EffectComposer split-tone / contrast / saturation / vignette pass), day/night themes, projected HTML labels with overlap culling, drag/pinch/keyboard orbit, reduced-motion static frames and a WebGL fallback; exposes `window.RustCampus`. Efficiency: static geometry merged per material (56 batches), all signage on one canvas atlas (1 batch), instanced trees / palms / flowers / lamps, ~68 draw calls and ~53k triangles at desktop, static shadow map, DPR caps and adaptive downscale. Explicitly labelled a **stylized illustration** — not a surveyed map or official publication.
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


## About the author

**Chavan Srikar** — B.Tech second-year student, recently completed a Diploma
in AIML (Artificial Intelligence & Machine Learning). He builds with Rust to
learn how fast, safe software really works; this showcase is one of those
experiments, built and shipped during his college years.

- GitHub: [@chavansrikar](https://github.com/chavansrikar)
- Email: chavansrikar@gmail.com

## Sponsor this work

Sponsorship helps buy hardware — a better laptop for heavier Rust
experiments, embedded boards, and the tools to keep building in public.
Every contribution goes directly into faster experiments and more
open-source Rust tools. **I'm open to any kind of sponsorship** — monthly,
one-time, hardware, cloud/dev-tool credits, or brand partnerships.

**[💛 Sponsor on GitHub](https://github.com/sponsors/chavansrikar)** · **[Full sponsorship details & hardware wishlist → SPONSOR.md](SPONSOR.md)**
