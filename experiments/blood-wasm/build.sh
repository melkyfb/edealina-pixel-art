#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out
# Use the compiler installed on the workstation, with a private experiment store.
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld}"
db="$(pwd)/out/blood-store"
(cd blood && blood --db "$db" test && blood --db "$db" check && blood --db "$db" lint &&
 blood --db "$db" build edealina.exp.drone_step --emit cdylib --target wasm32-unknown-unknown --opt z --lto full -o ../out/blood-drone.wasm)
rustc --crate-type=cdylib --edition=2021 --target wasm32-unknown-unknown -C opt-level=z -C lto=fat -C codegen-units=1 -C panic=abort -C strip=symbols -C target-feature=+simd128 -C link-arg=-zstack-size=1048576 rust.rs -o out/rust-drone.wasm
node run.cjs
python3 build_benchmark.py
