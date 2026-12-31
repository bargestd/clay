#!/bin/sh
# the replay for a page, into target/web
cd "$(dirname "$0")/.." && cargo build --release --target wasm32-unknown-unknown --lib -p clay-replay "$@" && wasm-bindgen --target web --out-dir target/web target/wasm32-unknown-unknown/release/clay_replay.wasm
