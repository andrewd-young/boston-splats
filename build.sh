#!/bin/sh
set -eu
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
python3 - <<'PY'
from pathlib import Path
import base64
wasm=Path("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm").read_bytes()
Path("Boston Unbuilt.html").write_text(Path("src/view.html").read_text().replace("__WASM__",base64.b64encode(wasm).decode()))
PY
