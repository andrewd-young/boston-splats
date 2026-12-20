# Boston Unbuilt

Stand in Copley Square and switch between 1895 and 2025 without moving the camera. Look across the square toward Trinity Church, then watch the diagonal route of Huntington Avenue give way to the park.

Open **Boston Unbuilt.html** in a WebGL 2 browser. It contains the game, shaders, map inputs and WebAssembly. It runs offline. Edit the files in `src/` and `data/` and rebuild to change it.

| Control        | Action                                       |
| -------------- | -------------------------------------------- |
| 1 / 2          | Compare 1895 and 2025 from the same position |
| Drag / WASD    | Look around / walk                           |
| Space / slider | Play or pause / choose a year                |
| R / H          | Reset camera / toggle interface              |

## What comes from a map?

The renderer generates roughly 1.3 million surface samples at startup. The map files describe a much smaller set of outlines, lines and locations. The game does not read or classify a scanned atlas at runtime.

| Input                                   | What the generator does                                                                         | What is inferred                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [1895 frontage outlines](data/1895.txt) | Converts hand-traced Bromley atlas pixels into metres and walks each polygon edge               | Heights, windows, finishes and most event dates                   |
| [City roof outlines](data/roofs.txt)    | Uses the main roof polygon and height to extrude exterior walls                                 | Street-level footprints, articulation and use of glass or masonry |
| [Roads and planting](data/ground.txt)   | Fills the polygons in order, then computes distance to the edges for terrain relief and shading | Simplified shapes, surface materials and a gentle ground slope    |
| [Street trees](data/trees.txt)          | Uses tree locations and reported diameter to place seeded branching crowns                      | Tree age, summer colour, shape and additional trees in the park   |

The existing Trinity Church proxy is a hand-authored composition of arches, blocks and roofs in [lib.rs](src/lib.rs). The distant skyline and early marsh are illustrative. A few major buildings have explicit IDs, styles and dates. Most surroundings use shared rules. See [map sources, registration and limits](data/SOURCES.md) before treating any view as historical evidence.

## From a footprint to a street

1. **Register the layers.** The local origin is near the middle of the square. The long axis follows Boylston Street. On the normalized 1895 sheet, the pixel pair `(500, 400)` maps to the origin. Three pixels correspond to a metre.
2. **Build the street wall.** [Landscape generation](src/landscape.rs) finds the outward normal of each edge. [Frontage rules](src/frontage.rs) divide the edge into bays and floors, then move individual samples inward for glass and outward for sills, projecting bays and cornices. A stable location seed selects colour and spacing. Nearby street-facing walls get closer sample spacing.
3. **Use a few local cues.** The historical street alignment, the library facing the church and the modern glass tower carry the large-scale identity. At walking distance, red brick, stone bands, repeated bay widths and strong rooflines carry it. The [Back Bay Architectural Commission guidelines](https://documents.boston.gov/images_documents/Back%20Bay%20Guidelines%20for%20the%20Residential%20District_tcm3-13458.pdf) are useful context for this rhythm. The residential vocabulary is an approximation when applied to commercial blocks.
4. **Join the ground continuously.** [Edge fields](src/edges.rs) store the signed distance to grass, fountain and deck outlines. The vertex and fragment shaders sample the same field to place the granite lip and shade the turf. A continuous mesh avoids slicing round point sprites in half at the paving. Trees, lamps and buildings remain point-based.
5. **Change only what has a lifetime event.** The [timeline](src/timeline.ts) selects which features exist and lets animations finish in 1.05 seconds of real time, even when paused. The two map states share one pipeline. The 1969 switch substitutes the modern layout for the older road. The slider does not represent a separate survey for each year.

## Public space

The viewer is the only person in the scene. [Park details](src/park.rs) use
repeated wood slats, iron supports, layered shrubs and branching saplings
to give the square a human scale. The 2025 planting beds, seats, lights and
supplementary trees are illustrative placements inspired by a user-supplied
street photograph. The 1895 benches are also inferred. Neither arrangement
represents a survey. Both reference views use the same summer lighting.

The terrain fragment shader evaluates two scales of Gaussian marks directly
in ground coordinates. The marks stay attached to paving, grass and stone
as the camera moves. Filtering reduces shimmer at distance. They require
no extra stored points and cannot be sliced by the ground depth test.

## What kind of splatting is this?

A helpful search term is **procedural surfel rendering**. A surfel is a small sample of a surface. Here Rust assigns positions, colours, sizes, lifetimes and normals. WebGL projects points into elliptical footprints with Gaussian falloff. Shading comes from scene geometry, a sky model and light calculations. No photograph, camera texture or trained scene is required.

In [3D Gaussian Splatting for Real-Time Radiance Field Rendering](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/), photographs supervise optimization of a 3D scene. The model can store direction-dependent colour using spherical harmonics. Seeing photographic detail does not mean the viewer is projecting the original photos onto the scene each frame.

This game uses a simpler approximation. A depth test and alpha blending can leave hard edges and imperfect overlaps. Normals control ellipse orientation and foreshortening. There is no learned covariance, full visibility sort or reconstruction pass.

### Open-source inspirations

- [3merillon/Solar-System](https://github.com/3merillon/Solar-System) inspired the offline Rust/WebAssembly approach and the use of geographic data at different scales. Boston Unbuilt uses WebGL 2.
- [gokayfem/glsl-studies](https://github.com/gokayfem/glsl-studies) inspired the procedural materials and early shoreline experiments, especially the [tidal salt marsh](https://github.com/gokayfem/glsl-studies/blob/main/terrain/lib/08_tidal_marsh.glsl).
- [Bndrwe/bob](https://github.com/Bndrwe/bob) informed the idea of parameterized architectural parts. The current game generates facades directly in Rust. Bob is an authoring reference and is not required to build the game.

### Further reading

Start with [Surface Splatting](https://cgl.ethz.ch/research/past_projects/surfels/surfacesplatting/) for point samples and elliptical filtering. [Object Space EWA Surface Splatting](https://cgl.ethz.ch/Downloads/Publications/Papers/2002/p_Ren02.pdf) covers rendering those footprints in hardware. Useful searches include **point-based graphics**, **elliptical weighted average splatting**, **procedural facade grammars** and **signed distance fields for terrain materials**.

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

Temporal and camera culling skip inactive groups of 2,048 vertices. Each packed vertex uses 28 bytes including the normal and material tag.

## Shaders

Edit the sky, terrain, cloud and shadow programs in `src/shaders/*.vert.glsl` and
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
rays per occupied neighbourhood. Ground contact and canopy shade blend with the 1969 layout switch. An additional channel fades in the 2025 planting and furniture shadows with their geometry. This approximation
does not resolve interiors, overhangs, or individual construction dates.
