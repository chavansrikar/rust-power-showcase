#!/usr/bin/env bash
# Full verification: formatting, native tests, WASM ABI tests.
# Run from anywhere: ./scripts/verify.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"

echo "== cargo fmt --check (native) =="
cargo fmt --check
echo "== cargo fmt --check (wasm) =="
(cd wasm-snake && cargo fmt --check)
echo "== cargo test (native binary) =="
cargo test
echo "== cargo test (wasm crate, native target) =="
(cd wasm-snake && cargo test)
echo "== Node WASM ABI tests (from repo root) =="
for t in wasm-snake/tests-node/test-*.mjs; do
  echo "-- $t"
  node "$t"
done
echo "ALL VERIFIED ✓"
