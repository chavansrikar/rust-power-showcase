# Security Policy

## Reporting a vulnerability

If you find a security issue in RustRush (for example an unsafe injection in a
browser tool, a dependency concern, or an accidental secret in the repo), please
report it **privately** to **chavansrikar@gmail.com** instead of opening a public
issue. Include:

- what the issue is and where (file / URL / commit),
- steps to reproduce or a proof of concept, and
- potential impact.

You can expect an acknowledgement within a few days. This is a small,
volunteer-maintained project, so please allow reasonable time for a fix and
coordinated disclosure.

## Scope

RustRush is a static educational showcase:

- **Frontend:** `docs/` is served as static files (no server-side code, no
  accounts, no uploads). User input in the lab tools and simulated terminal
  stays in the browser. Still, DOM XSS (e.g. unescaped user input written via
  `innerHTML`), dependency/URL-handling bugs and privacy leaks are in scope.
- **Native Rust CLI/server** (`src/`): path handling, the std-only HTTP server
  and API parsing. Run it only on trusted networks; it has no authentication.
- **WASM crate** (`wasm-snake/`): memory safety of the JS↔WASM ABI and Node
  tests.
- **Secrets:** `.env*` files and Vercel metadata are git-ignored. If you spot a
  committed credential, report it privately and rotate it.

## Out of scope

- Findings that only apply to deliberately simulated/insecure demo features
  clearly labelled as simulated on the page.
- Denial of service against the public static host itself.
- Missing HTTP security headers or TLS configuration on the hosting provider
  (report those upstream).
- The content accuracy of the stylized campus model (see the honest note on the
  site: it is an illustration, not an official map).

## Supported versions

Only the latest `main` branch (and the deployed site) receives fixes.
