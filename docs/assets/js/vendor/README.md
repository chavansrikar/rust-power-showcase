# Vendored libraries

Third-party browser libraries committed here so the site works from GitHub Pages /
Vercel without depending on a CDN at runtime. They are loaded with `defer` in
`docs/index.html` and every integration is guarded for reduced motion and for
the library being unavailable.

| File | Library | Version | License |
| --- | --- | --- | --- |
| `lenis.min.js` | [Lenis](https://github.com/darkroomengineering/lenis) | 1.3.32 | MIT — see `LICENSE-lenis.txt` |
| `gsap.min.js` | [GSAP](https://gsap.com/) (core only) | 3.15.0 | GreenSock Standard License — <https://gsap.com/standard-license> |

No files here are modified from their upstream npm distributions.

## How they are used

- **Lenis** (`window.Lenis`, initialised in `docs/assets/js/app.js`): website-wide
  smooth wheel scrolling, disabled automatically under
  `prefers-reduced-motion: reduce`. Nested scroll areas (terminal, guide list,
  code panes) keep native scrolling via `allowNestedScroll: true`. Programmatic
  navigation (`showView`) scrolls through `window.RustLenis` when present.
- **GSAP** (`window.gsap`, used in `docs/assets/js/three-campus.js`): small
  entrance stagger for the 12 campus guide cards and a short cross-fade when
  the guide detail panel changes stop. Animations are skipped entirely when
  reduced motion is requested, and use `clearProps: 'all'` so no inline
  transform/opacity is left behind.

The Three.js campus itself does not depend on GSAP's ticker for its WebGL loop;
the campus render loop remains gated by viewport visibility and idle state.
