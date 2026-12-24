## Summary

<!-- What does this PR change and why? Link related issues: Fixes #123 -->

## Type of change

- [ ] Bug fix
- [ ] New feature / campus detail
- [ ] Documentation / contributor tooling
- [ ] Refactor / performance

## How was this tested?

<!-- Commands run and/or browsers/devices checked -->

- [ ] `./scripts/verify.sh` passes (or N/A — Rust/WASM untouched)
- [ ] `node --check` on touched JS files
- [ ] Campus: boot + 12 stops + overview + tests; desktop + 320/375 px, 0 console errors (if 3D changed)
- [ ] Reduced-motion guard and WebGL fallback still work (if motion/3D changed)
- [ ] `STUFF_PY` / `docs/stuffing.py` parity intact (if Stuffing Lab touched)

## Checklist

- [ ] Changes are focused and match existing style/structure
- [ ] The 12 campus stop IDs are unchanged (`gate`, `iloveace`, `sports`, `canteen`, `library`, `block1`, `block2`, `block3`, `auditorium`, `boyshostel`, `girlshostel`, `busbay`)
- [ ] Honest labels preserved (stylized campus / not an official map; simulated terminal where applicable)
- [ ] 3D budget respected: `drawCalls` 11–75, `triangles` 10,001–130,000, boot labels ≥ 6 (if campus changed)
- [ ] No secrets, `.env*`, or copyrighted reference frames committed
- [ ] New third-party code vendored with version + license in `docs/assets/js/vendor/README.md`
- [ ] Docs/README updated when behaviour or structure changes

## Screenshots / notes (optional)
