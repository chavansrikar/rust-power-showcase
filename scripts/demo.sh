#!/usr/bin/env bash
# Build in release mode and run the full RustRush demo tour.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"

echo "== cargo build --release =="
cargo build --release 2>&1 | tail -3
BIN=./target/release/rustrush

echo
echo "== stats on this very codebase =="
$BIN stats src

echo
echo "== parallel search: where is parallel_map defined/used? =="
$BIN search "parallel_map" src

echo
echo "== duplicate hunt in src (none expected, exit 1 is correct) =="
$BIN dupes src || true

echo
echo "== benchmark: 1 thread vs all cores =="
$BIN bench

echo
echo "Done. Try:  $BIN search TODO . -i   |   $BIN stats . --ext rs"
