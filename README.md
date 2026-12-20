# Boston Unbuilt

Open **Boston Unbuilt.html** in a WebGL 2 browser. No server or installation needed. Drag to look, use WASD to walk and R to reset the camera. Space plays or pauses. Select a date or drag the slider.

This is a stylized spatial sketch, with approximate dates and invented geometry. Press 1 for 1895 and 2 for 2025. See [map sources and limitations](data/SOURCES.md). The 1969 switch is a simplification that replaces the old road layout with the modern plan. It does not reconstruct the intervening plaza designs. Elevation uses an estimated linear slope. The camera stays at eye level above water in the early period. Transition intervals are artistic.

Rust generates a deterministic cloud once. WebGL 2 renders depth-tested Gaussian point sprites, with approximate transparency and time-dependent displacement. The ground and sky are procedural fragment shaders. This is not a trained photogrammetric reconstruction.

## Rebuild

With Rust and Python 3 installed, run `rustup target add wasm32-unknown-unknown`, then `./build.sh`. Edit `src/lib.rs` for scene generation and `src/view.html` for shaders and controls.

H toggles the interface. Move the pointer to the bottom of the screen to reveal the timeline. The historic diagonal road is approximated. Temporal and camera culling skips inactive groups of 2,048 vertices. Packed vertices use 24 bytes each. The terrain uses a continuous relief mesh with splat details. Tree shadows are approximations.

## Asset direction

Use archival photos and measured plans to define interchangeable pieces in metres. Pilot a documented window bay in Bob, export GLB, and compare it at street level against photographs. Use Blender for detailed sculpting where useful. Keep stable IDs, evidence links, dimensions, materials and dates separate from geometry. Store each module once. Assemble repeated bays by transform, preserve important landmarks individually and derive multiple surface-sampling densities offline. Use one shared material and transition shader across dates. This asset importer is future work.

Run `node tests/timeline.cjs` from the project root to check paused dates and reversals. The year selects which features exist. The transition finishes in 1.05 seconds of real time.

## Checks

Run `cargo test`, `python3 tests/maps.py`, `node tests/timeline.cjs` and `node tests/budget.cjs`. The budget test uses the embedded WebAssembly and the initial camera at 1440 × 900. It reports submitted point counts and WebAssembly linear memory, excluding textures, browser and GPU allocations.
