# Contributing to RustRush 🦀

Thanks for wanting to improve RustRush! Issues, docs fixes, small UI polish and
well-scoped PRs are all welcome. Please keep changes focused and honest — the
project deliberately labels simulated features and stylized visuals.

## Quick start (no build step for the site)

```bash
git clone https://github.com/chavansrikar/rust-power-showcase.git
cd rust-power-showcase
python3 -m http.server 8099 --directory docs
# open http://localhost:8099/
```

The live site is served from `docs/` (Vercel outputs `docs/`; GitHub Pages can
serve the same folder). The native Rust CLI and the WASM crate live alongside it:

```bash
cargo test                     # 42 native tests (33 unit + 9 CLI integration)
(cd wasm-snake && cargo test)  # 69 WASM-crate tests on the host
./scripts/verify.sh            # fmt + both cargo suites + all Node WASM ABI tests (ML + CN included)
```

## Project layout

| Path | What lives there |
| --- | --- |
| `docs/index.html` | The single-page app shell (10 views, meta tags, campus section) |
| `docs/assets/js/app.js` | Router, theme, lab tools, Legos, OSI/Stuffing/Maze glue, Lenis init, shared `RustWasm.load()` |
| `docs/assets/js/ml-lab.js` | ML Lab UI — 9 tabs (Start Here guide + 8 simulations in basics→advanced order), 30 tasks, `window.MLLab` (calls `ml_*` WASM exports) |
| `docs/assets/js/cn-lab.js` | CN Lab shell — dashboard, tabs, quiz, progress, step player, `window.CNLab` |
| `docs/assets/js/cn-{basics,osi-link,errors,control,network,transport}.js` | CN Lab's 8 modules (real `cn_*` WASM calls) |
| `docs/assets/css/ml.css`, `docs/assets/css/cn.css` | Scoped lab styles (light + night, mobile-first) |
| `docs/assets/js/three-campus.js` | Lazy Three.js ACE Ghatkesar campus, GLSL sky/glass shaders, 12-stop guide |
| `docs/assets/js/campus-plan.js` | Generated OSM-derived footprint plan (do not edit by hand) |
| `docs/assets/js/vendor/` | Vendored Lenis + GSAP with licenses — see its README |
| `scripts/campus_plan/` | OSM extract + Python generator for `campus-plan.js` |
| `wasm-snake/` | Real Rust → WebAssembly demos, Node ABI tests; `src/ml.rs` + `src/cn/` are the ML/CN engines |
| `src/` | Pure-std native Rust `rustrush` CLI/server |
| `ARCHITECTURE.md`, `PROJECT.md` | Module map and full feature/QA reference |

## Ground rules

- **Keep it dependency-light.** The native crate has zero external crates; the
  frontend has no bundler. Don't add a runtime CDN/library without a strong
  reason — if you vendor a library, add it under `docs/assets/js/vendor/` with
  its version, license file and a note in that folder's `README.md`.
- **Preserve honesty labels.** The campus is a *stylized illustration, not an
  official map*; the terminal/cloud harness is simulated; guide information
  says to confirm current details with the college. Don't remove these.
- **Reduced motion & fallbacks.** New motion must respect
  `prefers-reduced-motion: reduce`, and the campus guide must keep working when
  WebGL/Three.js is unavailable. Don't remove the WebGL fallback card.
- **Preserve the 12 stop IDs** in `STOPS`: `gate`, `iloveace`, `sports`,
  `canteen`, `library`, `block1`, `block2`, `block3`, `auditorium`,
  `boyshostel`, `girlshostel`, `busbay`. Chips, labels, guide cards and
  `window.RustCampus` all share that data.
- **Keep the Stuffing Lab in sync.** `docs/stuffing.py` must stay byte-identical
  to the `STUFF_PY` template string in `docs/assets/js/app.js`. Run
  `node wasm-snake/tests-node/test-stuffing.mjs` after touching either.
- **Budget for the 3D campus.** Boot-time QA expects `drawCalls` in 11–75,
  `triangles` in 10,001–130,000 and at least 6 visible projected labels at
  desktop boot. Merge static geometry per material and instance repeated
  vegetation rather than adding many meshes.
- **No secrets or uploads.** This is a static site with no backend; never commit
  tokens, `.env*`, or personal data. Reference material from the campus tour
  and OpenStreetMap is credited (YouTube + OSM contributors, ODbL) in the
  sources panel and docs — don't commit copyrighted video frames or imagery.
- **Labs stay offline and real.** ML Lab and CN Lab make zero runtime network
  calls; every calculation/simulation runs in `docs/rust-snake.wasm`
  (`wasm-snake/src/ml.rs`, `wasm-snake/src/cn/`). Don't replace engine calls
  with JavaScript fakes or add CDN fetches to lab code. Add new Rust exports +
  a Node ABI test (`wasm-snake/tests-node/test-*.mjs`) when adding engine
  features.
- **Keep lab progress + QA hooks stable.** ML Lab persists 30 tasks under
  `rust-ml-tasks-v1` and exposes `window.MLLab`; CN Lab persists 44 tasks +
  35 quiz answers under `rust-cn-progress-v1` and exposes `window.CNLab`.
  Task IDs are referenced by the UI and QA — don't rename them silently. Tasks
  must only complete from user actions (`fromUser`-gated initial builds must
  never auto-tick), and quiz completion must not invent undeclared task keys.
- **Keep the ML Lab a plain-English path.** Tab order is `start` (Start Here
  guide, default, 0 tasks) then the 8 simulations from basics to advanced
  (`fit`, `classify`, `cluster`, `spam`, `overfit`, `neural`, `anomaly`,
  `choose`), each with a level badge, the 3-row `.ml-simple` box, an “The idea
  in plain words” card and prev/next topic navigation. Put accessible wording
  in the simple boxes and task labels; keep maths/engine detail in the
  explanation cards. Every tab (all 9, including Start Here) must also keep a
  `.ml-rw` “Real-world example (simulated)” card from `RW_EXAMPLES`/`rwCard()`
  with a concrete scenario, simulated data chips, four numbered steps and an
  outcome; the `[data-rw-run]` button steps through them in order and finishes
  instantly under reduced motion. Roadmap cards and nav buttons use
  `data-goto` so the delegated handler in `ml-lab.js` switches tabs and scrolls.
- **CN ABI + module rules.** CN exports share `cn_in_ptr` (16384 f32),
  `cn_text_ptr` (128 KiB UTF-8), `cn_bytes_ptr` (4 KiB) and JSON output via
  `cn_out_ptr`/`cn_out_len`; errors are `{"ok":false,"error":"…"}`. Each CN
  module script calls `CN.register(id, …)` and registers exactly ONE
  `ctx.onRedraw` callback; wrap `ctx.playerUI()` in a `div` before calling
  `ctx.player(root, …)`.
- **Lab fallbacks + mobile.** ML/CN canvases must render under
  `prefers-reduced-motion: reduce` (static final frame; CN players jump to the
  end), both labs must show a clear error banner (`#ml-boot-error`,
  `#cn-boot-error`) when WASM fails without breaking the shell, and every lab
  tab must have zero horizontal overflow at 320 px, 375 px and desktop.

## Campus data pipeline (optional)

The scene uses `docs/assets/js/campus-plan.js`, generated from the bundled
OpenStreetMap extract:

```bash
python3 -m pip install -r scripts/campus_plan/requirements.txt
python3 scripts/campus_plan/build_campus_plan.py
```

Edit `scripts/campus_plan/build_campus_plan.py` (or the OSM extract) rather than
hand-editing the generated JS. See `scripts/campus_plan/README.md` for details.

## Before opening a PR

Run the checks that apply to your change:

```bash
./scripts/verify.sh                                   # fmt + 42 native + 69 WASM-crate tests + all Node ABI tests
node --check docs/assets/js/app.js                    # syntax check each JS file you touch
node --check docs/assets/js/three-campus.js
node --check docs/assets/js/ml-lab.js                 # ML Lab
node --check docs/assets/js/cn-lab.js                 # CN Lab shell + cn-*.js modules
node wasm-snake/tests-node/test-stuffing.mjs          # only if touching Stuffing Lab
node wasm-snake/tests-node/test-ml.mjs                # only if touching ML engine
node wasm-snake/tests-node/test-cn-basics.mjs         # only if touching CN engines (one per cn-* group)
```

For ML Lab / CN Lab changes, smoke-test in a browser at desktop + 320/375 px:
complete the affected task/quiz through real clicks, reload to confirm
localStorage persistence, check a canvas is non-blank, enable reduced motion
(static canvas / player jumps to end), and block `rust-snake.wasm` to confirm
the boot error banner appears with no uncaught page errors.

For visual campus changes, include a screenshot or short description and check
desktop + mobile widths (320 px and 375 px) with 0 console errors. Confirm:
- Enter campus, Complete overview + orbit, all 12 stops, labels toggle, day/night
  and reduced-motion static frames still work.
- No horizontal overflow at 320 px / 375 px.
- `STUFF_PY` / `docs/stuffing.py` parity and the 7-layer OSI / maze / cursor
  halo features are untouched unless your PR targets them.

## Pull request process

1. Fork the repo and create a topic branch from `main`.
2. Keep commits reasonably small and write clear messages ("fix:", "docs:",
   "feat:"). One feature or fix per PR is ideal.
3. Fill in the PR template, link related issues, and describe how you tested.
4. A maintainer will review; CI must pass. By contributing you agree your work
   is licensed under the repo's MIT License.
