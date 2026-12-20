#!/bin/sh
# Prefer the developer's toolchain. A private install can live in .tools/rust.
set -eu
if ! command -v cargo >/dev/null 2>&1; then
  export PATH="$PWD/.tools/rust/bin:$PATH"
fi
exec cargo "$@"
