#!/bin/sh
set -eu
cd "$(dirname "$0")"
./cargo.sh build --release --target wasm32-unknown-unknown
node build.mjs
