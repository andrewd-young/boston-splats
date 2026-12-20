# Boston Unbuilt

Open **Boston Unbuilt.html** in a WebGL 2 browser. No server or installation needed. Drag to look, use WASD to walk and R to reset the camera. Space plays or pauses. Select a date or drag the slider.

This is a stylized spatial sketch, with approximate dates and invented geometry. Press 1 for 1895 and 2 for 2025. See [map sources and limitations](data/SOURCES.md). The 1969 switch is a simplification that replaces the old road layout with the modern plan. It does not reconstruct the intervening plaza designs. Elevation uses an estimated linear slope. The camera stays at eye level above water in the early period. Transition intervals are artistic.

Rust generates a deterministic cloud once. WebGL 2 renders depth-tested Gaussian point sprites, with approximate transparency and time-dependent displacement. The ground and sky are procedural fragment shaders. This is not a trained photogrammetric reconstruction.

## Development

Use Node 24, Python 3 and stable Rust. Run `npm ci` once after cloning.
For a standard Rust installation run `rustup component add rustfmt clippy` and
`rustup target add wasm32-unknown-unknown`. The shell scripts also recognize a
standalone toolchain in `.tools/rust` when Cargo is absent from PATH.

- `npm run format` applies Prettier and rustfmt.
- `npm run check` checks formatting, strict TypeScript, ESLint and Clippy, then builds and tests.
- `npm run build` bundles the offline game. Edit the source files and commit the rebuilt HTML alongside them. Git hides the generated diff.
- `node --test tests/timeline.test.ts` runs only the timeline tests.

The template and styles are in `src/view.html`. Controls and WebGL setup live in
`src/main.ts`. Shaders, visibility, timeline and WebAssembly loading have separate modules.
Rust generates the geometry in `src/lib.rs` and `src/landscape.rs`.
The budget tests measure WebAssembly memory and submitted vertices at 1440 × 900.

H toggles the interface. Move the pointer to the bottom of the screen to reveal the timeline. The historic diagonal road is approximated. Temporal and camera culling skips inactive groups of 2,048 vertices. Packed vertices use 28 bytes each including signed normals and a material tag. The terrain uses a continuous relief mesh with splat details. Tree shadows are approximations.

## Asset direction

Use archival photos and measured plans to define interchangeable pieces in metres. Pilot a documented window bay in Bob, export GLB, and compare it at street level against photographs. Use Blender for detailed sculpting where useful. Keep stable IDs, evidence links, dimensions, materials and dates separate from geometry. Store each module once. Assemble repeated bays by transform, preserve important landmarks individually and derive multiple surface-sampling densities offline. Use one shared material and transition shader across dates. This asset importer is future work.

## Shaders

Edit the sky, terrain and cloud programs in `src/shaders/*.vert.glsl` and
`*.frag.glsl`. The renderer prepends `common.glsl` to each stage. The TypeScript
barrel only exports file contents. esbuild embeds them in the offline game.

`npm run format` formats GLSL too. `npm run lint:glsl` checks stage pairs, entry
points, syntax and scope using Shaderfrog. WebGL compiles and links the programs
when the game opens. Rebuild and open it to check GPU compatibility.

## Lighting

Rust packs a signed three-component normal and a surface tag into the last
four bytes of each splat. Walls and roofs use plane normals, leaves use
radial cluster normals, and small detail points retain round footprints.
The cloud shaders approximate the projected ellipse and limit compression
at grazing angles to keep neighboring samples connected.

The sun pass draws a 1536² depth texture (4.5 MiB). It uses the complete
scene so objects outside the camera can cast shadows. Walking reuses the
texture. Each lifetime event has four shadow transition steps and uses
undisplaced positions, so airborne particles do not make the light flicker.

Rust estimates ground-level ambient occlusion from eight short height-field
rays per occupied neighbourhood. Ground contact and canopy shade use the
two reference layouts and blend with the 1969 layout switch. This approximation
does not resolve interiors, overhangs, or individual construction dates.
