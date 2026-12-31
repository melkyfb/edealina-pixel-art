#!/usr/bin/env bash
# Blood rules and all regression gates, then the complete playable PWA build.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p blood/out
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld}"
db="$(pwd)/blood/out/store"
(cd blood && blood --db "$db" test && blood --db "$db" check && blood --db "$db" lint)
python3 build.py "$@"
BLOOD_WORLD_FIXTURES="$(pwd)/blood/out/world-fixtures.json" cargo test --locked blood_world_reference_fixtures
BLOOD_FLIGHT_FIXTURES="$(pwd)/blood/out/flight-fixtures.json" cargo test --locked blood_flight_reference_fixtures
node --test blood/verify.cjs
node --test src/*.test.cjs
cargo test --locked
(cd server && npm test)
