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
cargo test                     # native CLI tests
(cd wasm-snake && cargo test)  # WASM crate tests on the host
./scripts/verify.sh            # fmt + all cargo tests + Node WASM ABI tests
```

## Project layout

| Path | What lives there |
| --- | --- |
| `docs/index.html` | The single-page app shell (8 views, meta tags, campus section) |
| `docs/assets/js/app.js` | Router, theme, lab tools, Legos, OSI/Stuffing/Maze glue, Lenis init |
| `docs/assets/js/three-campus.js` | Lazy Three.js ACE Ghatkesar campus, GLSL sky/glass shaders, 12-stop guide |
| `docs/assets/js/campus-plan.js` | Generated OSM-derived footprint plan (do not edit by hand) |
| `docs/assets/js/vendor/` | Vendored Lenis + GSAP with licenses — see its README |
| `scripts/campus_plan/` | OSM extract + Python generator for `campus-plan.js` |
| `wasm-snake/` | Real Rust → WebAssembly demos and Node ABI tests |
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
./scripts/verify.sh                                   # Rust + WASM ABI tests
node --check docs/assets/js/app.js                    # syntax check each JS file you touch
node --check docs/assets/js/three-campus.js
node wasm-snake/tests-node/test-stuffing.mjs          # only if touching Stuffing Lab
```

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
