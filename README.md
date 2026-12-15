# RustRush 🦀

> **🌐 Live demos:** [Vercel — interactive Rust→WebAssembly game + lab](https://rust-power-showcase.vercel.app) · [GitHub Pages](https://chavansrikar.github.io/rust-power-showcase/) · The browser runs real Rust code (`wasm-snake/`, 145 KB WASM): a flocking-simulation hero (260 Rust boids) plus a smooth-simulation playable Snake in the Lab, a polyglot same-logic-in-5-languages lab, Rust-vs-JS sorting & image-filter races with checksum proofs, a text lab, real-life heavy-job showcases (rav1e, Discord, ripgrep…), an interactive cloud/LLM systems explorer, a mobile-first guided tour path, an editable cloud-harness editor whose ▶ Run executes your code in a mini Rust interpreter, an upload→encode/decode media lab, JSON/Base64/CSV tools in Rust, a copyable assets tab, and a customizable ASCII Motion Studio with a complete-body animated crab — all on a warm light theme, mobile-first with a gamified XP tour (Sprout → Rustacean levels, snake milestones, magnetic/spotlight/cursor-ring proximity motion) that pays out as you play, switch, run, race and learn — no install, no local files, no server.

A blazing-fast parallel code search & codebase analyzer — **written in pure Rust,
standard library only. Zero external crates.** One 674K binary, no dependencies,
builds offline anywhere. It exists to show the power of the Rust language:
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
src/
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
open-source Rust tools.

**[💛 Sponsor on GitHub](https://github.com/sponsors/chavansrikar)**
