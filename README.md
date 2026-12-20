# Boston Splats

Walk through a 1:1 interpretation of present-day Back Bay, from Copley Square to the Charles. Press **M** to find your position and choose a destination. Press **Space** to scatter and reassemble the scene.

Open [Boston Unbuilt.html](Boston%20Unbuilt.html) locally in a WebGL 2 browser. The file contains the game, shaders, map inputs and WebAssembly and runs offline.

| Control     | Action                                                                       |
| ----------- | ---------------------------------------------------------------------------- |
| 1 / 2 / 3   | Copley Square / Prudential skyline / Newbury Street                          |
| 4 / 5 / 6   | Commonwealth Avenue Mall / Marlborough Street / Dartmouth footbridge         |
| 7 / 8 / 9   | Charles River dock / Harvard Bridge / Esplanade lagoon                       |
| M           | Open or close the district map. Click a numbered stop or its name to travel. |
| C           | Reload between Back Bay and the original full-scale Copley study             |
| Y           | Toggle temporal anti-aliasing (on by default)                                |
| F           | Toggle frame timing                                                          |
| Drag / WASD | Look around / walk                                                           |
| T           | Show or hide the time slider                                                 |
| [ / ]       | Earlier / later in 15-minute steps                                           |
| Space       | Replay splat assembly                                                        |
| R / H       | Reset camera / toggle interface                                              |

## Back Bay district

The district uses Copley’s original street axes and scale. One map metre is one world metre, with the eye 1.8 m above grade. The main map includes the original park, Trinity and the surrounding foreground buildings. **C** or `#square` still opens the isolated study with its illustrative skyline.

Selecting a destination by map or number scatters the current scene and switches views in darkness before reassembly. During dispersal, the latest selection wins. In the full-scale study, **1–3** visit the square, Boylston and the fountain. From **1** in Back Bay, walk back to Dartmouth and turn left toward the river. At **6**, walk forward up the ramp, turn left over Storrow Drive, then left again to descend. Cross the lagoon to reach the outer path. **7** starts on a timber dock facing Cambridge.

- [Map inputs and import instructions](data/SOURCES.md#district-compiler) cover the 1,682 Back Bay building IDs, city streets, tree locations and the waterfront. The game includes data derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL.
- [The compiler](scripts/district.py) uses [neighbourhood inputs](data/back-bay.json), [fixtures](data/fixtures.txt) and [camera stops](data/views.json). Street widths are inferred at roughly 6–20 m. Frontage uses an 18 m outward test. A parallel line 2.5 cm outside each roof edge locates exact changes in neighbouring height. Exposed spans are divided into sections up to 12 m long. Setbacks, stoops, retail uses and parked cars remain estimates.
- [The generator](src/district.rs) uploads 4.30 million Copley samples, then reuses WebAssembly storage for the 3.55 million district samples and again for tile generation. Copy each result before requesting the next. The [terrain field](src/district_ground.rs) spans −1,344 to 704 m on each axis at 1 m spacing. The map and building collisions use 2 m cells. Copley retains its own half-metre ground field, lamp bake and close shadow map.
- [The cache](src/tiles.ts) preloads 32 m tiles. Complementary pixel masks blend skyline and street samples over 154–98 m and street and close samples over 60–36 m, measured from the nearest tile edge. New arrivals fade in over 280 ms. At walking distance, street-facing mapped brick, stone and shop walls under 33 m use continuous meshes. The meshes and Copley splats share bay, arch, sill and sash dimensions. Terrain rings share edges with the next coarser grid.
- River water sits at −0.42 m. The Storrow Drive footbridges rise up to 5.4 m, the main bridge reaches 7 m and three inferred timber docks sit 0.16 m above grade. The camera follows the deck and rejects large drops and open water. Small objects remain passable. Overhangs, underpasses and district fringes are approximate.
- The broad sun map and four reflection captures use static geometry. A 1536² depth map (4.5 MiB GPU) updates nearby sun shadows every 150 ms once tiles within 48 m are ready in daylight. The casters share the current wind with visible branches and leaves. Fine shadow coverage fades between 20 and 38 m. Broad occlusion remains at low sun angles, where buildings beyond the loaded tiles can cast long shadows. Streamed objects estimate fixed lamp illumination from the ground field. Transitions can show grain, particularly after a long jump. The Cambridge shore is scenery. Extending to another neighbourhood requires new source outlines, local parameters, lighting probes and bounds.

### Back Bay façades

The [frontage profile](src/frontage.rs) divides mapped wall spans into bays and storeys. [Close façade meshes](src/frontage/mesh.rs) follow its arches, projecting bays and cornices, with solid returns at the sills, jambs and window heads. Window glass sits 21 cm behind its surrounding wall. Sash and jambs project into that recess. The inferred brick course is 20.7 × 6.6 cm and the stone course is 62 × 28.5 cm. Both are shaded per pixel in [world metres](src/shaders/solid.frag.glsl), with filtered mortar and restrained pigment variation.

Street and skyline tiles retain the sampled elevation, including the profiles used during dissolution. Close meshes share the sun and lighting fields and cast into the near sun shadow map. The broader sun map, lamp bake and reflection captures use the sampled geometry. The original Copley walls, the Prudential Tower, and district walls without a close street-facing masonry profile still use samples.

### Prudential Tower

Preset **2** looks toward the [tower](src/district/prudential.rs). Only the 207.3 m shaft and 223 m setback of city roofprint B014343 use the custom façade. The adjacent buildings keep their own finishes. The 4.14 m floor spacing, projecting ribs, mechanical band and rooftop equipment are inferred from the [original construction description](https://www.southlandholdings.com/featured-projects/prudential-tower/) and [rooftop photograph](https://unsplash.com/photos/fzRZiCy2TnQ). The north and east signs follow the [observation deck renovation report](https://www.accessbriefing.com/news/project-report-topping-the-pru/8021490.article). The central tapered lattice reaches a [276.5 m antenna tip](https://skyscraperpage.com/b2188/boston/prudential-tower).

### Harvard Bridge switchback

From **8**, follow the left sidewalk toward Boston to the opening in the railing. Turn left onto the landing and follow the ramp down to the Esplanade. The three mapped runs in [the waterfront input](data/waterfront.txt) use an inferred 3.2 m width, a level turn 3.1 m above grade and a short added connection to the 7 m bridge deck. The main approach reaches full height at x = −625 m. The pale fascia, three rails and steel supports follow the supplied photographs. Walking follows the same flat turns and grades as the visible deck. A walker at ground level can pass beneath spans with at least 2.65 m of deck height over dry land.

### Street and park details

[Fixture records](data/fixtures.txt) describe this neighbourhood. Distances are in metres, angles in radians and probabilities range from zero to one. Change these records alongside the compiler’s street names, widths and retail bands when adapting a district. Placement is illustrative. The supplied street and Esplanade photographs informed proportions and planting density.

- [Street lighting](data/back-bay.json) uses staggered sites at roughly 20 m per sidewalk, 1.05 m behind the curb. The compiler shifts sites by up to 4 m to clear mapped trees, buildings and crossings and keeps posts at least 9 m apart. Lanterns stand on smaller streets and globe lights on major roads and along the Commonwealth Mall path at 17 m intervals where clear. These are inferred placements. The emitting centres are 4.04 and 4.70 m above grade at every detail level.
- [Parking and equipment](src/district/curb.rs) use the compiled car locations as anchors. Each anchor tests three spaces per side at a 6.32 m pitch with 53% occupancy before rejections. The street axis is shared by these parallel streets. Five cross sections check the 5.1 × 2 m parking envelope and a 1.6 m strip beyond the curb against the road and building fields. Cross streets, 5.25 m minimum centre spacing and explicit walking-start gaps constrain the result. Put gap records before parking. Equipment follows the local curb tangent near lamps. Tree pits are 1.28–1.86 m wide on paving. Parking signs are decorative. [Street blades](src/district/signs.rs) pair avenue and cross-street names at selected intersections of the local grid.
- [Shops](src/district/retail.rs) vary canopies, glazing, panels and projecting signs. The three retail probabilities control awnings, projecting signs and patios. Empty café sets require a 6 m clear setback and a frontage over 5.1 m. The generator reserves the far end for the door.
- [Mature trees](src/landscape.rs) share one tiered branch and leaf generator across the square, streets and parks. Streamed trees keep the same branch positions and twelve sprays per fork across distance changes. Close district trees use tapered mesh trunks and branches driven by the same scaffold as their Space replay splats. Mature trees also mesh the exposed roots. The fixed lower trunk and root vertices follow the local grade and signed ground edges. The upper wood bends in the advected gust, with a delayed flutter on the leaves. Individual tip leaders stay visible while the remaining dense leaf samples gradually thin and widen from 27 to 58 m. The [granite beds and saplings](src/park.rs) use the same profiles as the square’s 6 × 2 m beds. About two thirds of paved tree sites are candidates for a 1.38 m square bed where all four corners clear the curb, lawn and buildings. Beds at sites with a nominal radius up to 2.6 m use the smaller sapling. Other sites keep their mature trees, flush pits or iron guards. These choices are inferred.
- The canopy record scales crown spread and height independently. The infill record probes both curbs near parking anchors for additional planting, with an 8.2 m minimum distance from existing trunks, 1.55 m curb setback and 3.55 m nominal crown radius. Esplanade groves use jittered 12.5 m cells. The last grove parameter gives each tree a 32% chance of an adjacent shrub group before path and deck exclusions. Additional groups flank the ramp. Ground cover ranges from 13 to 46 cm in radius, with larger bushes and open branching sprays up to about 2.3 m tall. The riverbank descends over 1.07 m using signed water distance, with taller grass, clusters of shrubs and occasional flowers on the lawn side. [Park edges](src/district/parks.rs) search lawn beside paths for seats and beside water for shrubs. The last two parkedge fields set the search intervals. Fence records identify narrow strips along the road where ironwork follows the road edge in 3 m sections with gaps for bridges. These searches assume the local street and river axes.

### Furniture meshes

Close district tiles draw park benches, lamp-side bike racks, intersection blades, curb equipment and shop awnings and signs from the same local profiles used by their replay samples. Copley’s twelve fixed benches use the same profile. Bench slats span 2.3 m, racks are 64 cm across at the feet and 86 cm tall, and awnings project 1.1–1.78 m. These dimensions and shop treatments are inferred. Bench and rack contact marks follow their feet. Tile meshes share the signed ground profile, daylight shadows and replay coverage with the other close furniture.

[The lamp kit](assets/back-bay-lamps.glb) contains the framed lantern, globe and twin acorn. The cast profiles follow the silhouettes in the [Boston Complete Streets photographs](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=73). The 39 cm footing, bolts, mouldings and shallow shaft flutes are inferred. The terrain and lamp meshes use the same signed ground field. Each mesh's buried skirt reaches below grade, the socket meets the pavement, and the upper shaft keeps the mapped diffuser centre. Triangle depth casts the nearby sun shadow. The lamp bake keeps one emitting centre per head and supplies short contact darkening and the wider pool of light.

The Blender authoring script is [scripts/author-lamps.py](scripts/author-lamps.py). Run `blender -b --factory-startup --python scripts/author-lamps.py` to regenerate the GLB. Normal builds pack the named, Y-up metre-scale meshes with Python and bundle them in the offline HTML. Blender and [Bob](https://github.com/Bndrwe/bob) can both author GLB. The packer accepts triangulated meshes with applied transforms, normals and the three named finishes from this kit.

[Fences](src/district/parks.rs), [stoops](src/district/stoop.rs) and [bridge railings](src/district/ramp.rs) use solid cross sections fitted to their mapped spans and steps. The stair runs share the existing setback, 16 cm rise and landing dimensions, with a 22 mm projecting nosing. Railing height follows each bridge run through its level turns and the Harvard Bridge connection. Close sun captures use these meshes. Reflection captures, the broader lamp bake and the dissolve use sampled geometry.

### Brownstone entrances

[Entrance generation](src/district/stoop.rs) chooses at most one exposed brick section per district building ID. It favours wide ground-floor sections facing roads with lamps or parked cars. Three probes estimate the setback, reserving about 2 m at the curb and limiting the front garden to 4.8 m. These are illustrative locations inspired by [Marlborough Street](https://rs.locationshub.com/Home/LocationDetail?rsLocationId=065-10046232). The roof outlines do not identify individual doors, garden boundaries or every house in a connected row.

A stable wall seed picks the end bay, door, stone, planting and ironwork. Stairs are 1.58–1.91 m wide with 16 cm rises, 29 cm runs and a 93 cm landing. They have three to seven steps where space allows, fewer at shallow setbacks. Gardens occupy leftover spans over 88 cm wide. Fences stand 79 or 103 cm tall. Planters need another 55 cm of clearance. Street tiles keep the door, stair profile and hedge silhouettes. Close tiles use solid treads, risers, stone curbs and ironwork. These props remain passable. Stairs and cars darken the ground at their feet separately from their close sun shadows.

## Original Copley study

The following generation notes describe the full-scale square and the shared rendering methods.

The renderer generates roughly 4.7 million surface samples at startup. The map files describe a much smaller set of outlines, lines and locations. The game does not read or classify a scanned atlas at runtime.

| Input                                 | What the generator does                                                                         | What is inferred                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [City roof outlines](data/roofs.txt)  | Uses the main roof polygon and height to extrude exterior walls                                 | Street-level footprints, articulation and use of glass or masonry |
| [Roads and planting](data/ground.txt) | Fills the polygons in order, then computes distance to the edges for terrain relief and shading | Simplified shapes, surface materials and a gentle ground slope    |
| [Street trees](data/trees.txt)        | Uses tree locations and reported diameter to place seeded branching crowns                      | Tree age, summer colour, shape and additional trees in the park   |

The existing Trinity Church proxy is a hand-authored composition of arches, blocks and roofs in [lib.rs](src/lib.rs). The three entry arches have an inferred 1.28 m inner radius. The rose window is centred 17 m above grade with a 2.3 m radius and 22 cm recessed glazing. The distant skyline is illustrative. See [map sources and limits](data/SOURCES.md).

## From a footprint to a street

1. **Register the layers.** The local origin is near the middle of the square. The long axis follows Boylston Street.
2. **Build the street wall.** [Landscape generation](src/landscape.rs) finds the outward normal of each edge. [Frontage rules](src/frontage.rs) divide the edge into bays and floors, then move individual samples inward for glass and outward for sills, projecting bays and cornices. A stable location seed selects colour and spacing. Nearby masonry walls below 33 m use 22.5 cm splats when facing the square or a mapped road within 18 m. Short returns also check diagonally across the sidewalk. Shop fronts use 17 cm splats. Extra samples close the sides of projecting bays and the undersides of sills. Even subdivisions put a sample on each sash centre. Glazing sits 21 cm behind the wall face and continues under the sash. Ground-floor arch centres rise to 89% of the storey height.
3. **Use a few local cues.** The street grid, the library facing the church and the modern glass tower carry the large-scale identity. At walking distance, red brick, stone bands, repeated bay widths and strong rooflines carry it. The [Back Bay Architectural Commission guidelines](https://documents.boston.gov/images_documents/Back%20Bay%20Guidelines%20for%20the%20Residential%20District_tcm3-13458.pdf) are useful context for this rhythm. The residential vocabulary is an approximation when applied to commercial blocks.
4. **Draw continuous terrain.** [WebGL setup](src/terrain.ts) reuses one indexed triangle ring at seven scales and fills the centre once. The [vertex shader](src/shaders/terrain.vert.glsl) places the grid in local metres at 12.5 cm spacing near the viewer, doubling per ring to 8 m. The rings share a centre snapped to 4 m and matching boundary edges. The [fragment shader](src/shaders/terrain.frag.glsl) shades brick joints, asphalt grain, curbs and water per pixel using the same signed distances, light and assembly clock as the rest of the scene. The terrain uses no WebAssembly vertex storage. Vegetation, props and the distant building passes use splats.

The [point shader](src/shaders/cloud.vert.glsl) refines sampled façades from 32 m to 10 m. Eight samples spread around each original point on its tangent plane as the footprint shrinks. The CPU skips extra instances for distant batches. Shadows, reflections and the streetlight bake use the stable base geometry. Refinement adds surface samples without adding floors or windows.

## Public space

The viewer is the only person in the scene. [Park details](src/park.rs) use
repeated wood slats, iron supports, layered shrubs and branching saplings
to give the square a human scale. The planting beds, seats, lights and
supplementary trees are illustrative placements inspired by a user-supplied
street photograph.

[Street details](src/street.rs) follow the local street grid. The generator fits shop awnings to roof edges and sweeps two vehicle profiles along the curb. Bike stands, signals, parked cars and painted lanes are illustrative placements inspired by the supplied Back Bay photographs. The camera can pass through objects.

Architecture follows measured edges and repeating bays. Planting varies in the geometry itself. [Street trees](src/landscape.rs) grow longer lower branches and shorter upper forks. Shrubs and trees share groups of five or six leaves around each tip. Their local seed lets leaf density change without moving the next branch.

[Grass](src/grass.rs) grows in tufts of up to nine rounded splats. Signed distances keep the roots clear of granite, paving and water. The shader projects each blade from its root and bent centre. Tufts fade between 12 and 26 metres into a continuous surface with the same foliage tint.

## Shared motion and reflections

The [common shader](src/shaders/common.glsl) defines one clock, wind field and reflection lookup. Foliage bends more with height. Water slopes and airborne droplets respond to the same gusts. The three jets are illustrative. Their positions drive both the ballistic spray and the expanding wave packets, inspired by [GLSL Studies, Liquids 02](https://github.com/gokayfem/glsl-studies#liquid-behavior-and-water-surfaces). The spray uses Gaussian point sprites. The basin uses a level surface with animated normals, refracted floor patterns and soft highlights.

At startup and whenever the time changes, [reflection probes](src/probes.ts) capture splats around the fountain, Boylston, the square and the river. Water, vehicle glass and windows correct the viewing angle against a sphere around each capture, with illustrative radii of 58 m on land and 122 m at the river. The two central façade probes blend over 16 m. Distant receivers soften the capture and empty pixels reveal the live sky. Each capture stays fixed between time changes, and the sphere approximates the depth of the reflected scene.

A splat stores a normal and a material tag. It has no independent reflectivity slider. [The vertex shader](src/shaders/cloud.vert.glsl) reflects the viewing ray around that normal, then looks up the scene in the local probe. A Fresnel curve strengthens reflections at grazing angles. Building glass (3) uses a blurrier lookup than car glass (5). Tuning is artistic. Water computes its normal and reflection per pixel from the wave slopes.

[The wind generator](src/wind.ts) bakes a periodic field of eddies. A broad gust travels at 3 m/s over grass and water. In the canopy, smaller eddies vary with height and leaves lag by 0.18–0.46 seconds. Water roughness follows the gust, while rings spread separately from each jet. Their centres use the launch wind of a representative droplet. These speeds and delays are illustrative.

## What kind of splatting is this?

A helpful search term is **procedural surfel rendering**. A surfel is a small sample of a surface. Here Rust assigns positions, colours, sizes and normals. WebGL projects points into elliptical footprints with Gaussian falloff. As the short axis shrinks toward a pixel, the renderer widens the footprint and reduces per-point tint variation while retaining the material colour. Shading comes from scene geometry, a sky model and light calculations. No photograph, camera texture or trained scene is required.

In [3D Gaussian Splatting for Real-Time Radiance Field Rendering](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/), photographs supervise optimization of a 3D scene. The model can store direction-dependent colour using spherical harmonics. Seeing photographic detail does not mean the viewer is projecting the original photos onto the scene each frame.

This game uses a simpler approximation. The [shared Gaussian](src/shaders/common.glsl) shapes vegetation, architecture, paving marks and droplets. The opaque splats use a soft contour that widens for subpixel marks and alpha-to-coverage when multisampling is available. This lets the next leaf fill uncovered samples. The fallback uses a screen-space coverage threshold and can appear grainier. Spray blends without writing depth. When depth resolve is available, [temporal filtering](src/temporal.ts) reprojects the last frame using camera motion, rejecting depth mismatches and limiting colour to the current neighbourhood. Wind and spray have no individual motion vectors. Time changes, replay, camera cuts and resize invalidate history. The [final pass](src/shaders/resolve.frag.glsl) alternates two raw colour and depth pairs. A single blit captures both buffers, avoiding a second full-frame copy and mipmap generation. A gentle contrast curve replaces the soft glow. Space fades the sky and ground to near-black while the city disperses. Normals control ellipse orientation and foreshortening. There is no learned covariance, full visibility sort or reconstruction pass.

### Façade refinement trial

Keep the current batches. [Mote](https://github.com/3merillon/mote) inspired a test of finer spatial selection for the eight extra samples that open around each nearby wall point. Boston already narrows their footprints and slides them along the wall between 32 and 10 m. They inherit the parent's material, so splitting alone cannot recover missing window or stone detail.

In an offline copy of `276c4ef`, keep [visibility](src/visibility.ts) and point order intact. Within each potentially near batch of 2,048 points, bound consecutive groups of 256 using only façade positions. Request nine instances only where the eye is within 32 m of the 3D box. Otherwise request one. Merge adjacent equal counts. The normal shader already rejects the extra instances outside this radius.

Chrome on Apple M2, 960 × 540, 4× MSAA, temporal filtering on, 08:45. Two runs per version in baseline/trial/trial/baseline order. Each view warmed for 100 frames before 120 real callback intervals. Animation advanced at 60 steps/s. The walk held W from preset 3 and turned right 0.75 radians over two simulated seconds. Counts are mean extra vertex invocations submitted per frame, excluding parents. Times are the two runs' p95 intervals in ms.

| View       | Baseline children | Trial children | Baseline p95 |   Trial p95 |
| ---------- | ----------------: | -------------: | -----------: | ----------: |
| Copley     |            16,384 |              0 |  17.9 / 18.2 | 17.8 / 17.5 |
| Newbury    |           114,688 |         36,864 |  17.2 / 17.8 | 17.9 / 17.6 |
| Walk       |           140,629 |         49,801 |  17.2 / 17.5 | 18.0 / 17.8 |
| Prudential |           131,072 |         69,632 |  17.7 / 17.5 | 17.7 / 17.7 |

Medians were 16.7 ms except for one 16.6 ms Prudential trial. The refresh limit can hide GPU savings. The walk added three draws per frame on average. WebAssembly held at 125.94 MiB and GPU buffers were unchanged. After the last view the trial retained about 1 MiB more JS heap after collection. Preset captures matched. In a separate pass, all 386 framebuffer checksums matched through walking, time changes and replay. Existing shimmer and tile transitions were unchanged. Revisit if profiling shows vertex submission limits frame rate.

### Open-source inspirations

- [3merillon/Solar-System](https://github.com/3merillon/Solar-System) inspired the offline Rust/WebAssembly approach and the use of geographic data at different scales. Boston Splats uses WebGL 2.
- [gokayfem/glsl-studies](https://github.com/gokayfem/glsl-studies) inspired the procedural materials and early shoreline experiments, especially the [tidal salt marsh](https://github.com/gokayfem/glsl-studies/blob/main/terrain/lib/08_tidal_marsh.glsl).
- [Bndrwe/bob](https://github.com/Bndrwe/bob) informed the idea of parameterized architectural parts. The current game generates facades directly in Rust. Bob is an authoring reference and is not required to build the game.

### Rendering sources

See [AGENTS.md](AGENTS.md) for the project’s drawing rules and visual checks.

- [Boston Complete Streets, Sidewalks, Street Lights](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=77) describes standard fixtures and special lighting districts, including Back Bay. The three [lamp profiles](scripts/author-lamps.py) use the supplied photographs for the twin acorns, globe and framed lantern. Heights and locations are illustrative.
- [Zwicker et al., Surface Splatting](https://cgl.ethz.ch/Downloads/Publications/Papers/2001/p_Zwi01a.pdf) informs the use of overlapping, filtered elliptical surface samples. Our implementation approximates the footprints.
- [GPU Gems 3, Summed-Area Variance Shadow Maps](https://developer.nvidia.com/gpugems/gpugems3/part-ii-light-and-shadows/chapter-8-summed-area-variance-shadow-maps) discusses filtering depth comparisons. The sun uses percentage-closer filtering. The local lamps use a temporary depth map for each bulb.

- [Bridson, Hourihan and Nordenstam, Curl-Noise for Procedural Fluid Flow (SIGGRAPH 2007)](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) inspired the shared swirling velocity field.
- [GPU Gems 3, Vegetation Procedural Animation and Shading in Crysis](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) informed the split between broad canopy bending and finer leaf flutter.
- [GPU Gems, Rendering Countless Blades of Waving Grass](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-7-rendering-countless-blades-waving-grass) covers grouping and wind motion. Here each group consists of point samples.
- [Physically Based Rendering, Rough Dielectric BSDF](https://www.pbr-book.org/4ed/Reflection_Models/Rough_Dielectric_BSDF) gives the physical context for rough glass. This renderer approximates roughness with filtered environment captures.

### Further reading

Start with [Surface Splatting](https://cgl.ethz.ch/research/past_projects/surfels/surfacesplatting/) for point samples and elliptical filtering. [Object Space EWA Surface Splatting](https://cgl.ethz.ch/Downloads/Publications/Papers/2002/p_Ren02.pdf) covers rendering those footprints in hardware. Useful searches include **point-based graphics**, **elliptical weighted average splatting**, **procedural facade grammars** and **signed distance fields for terrain materials**.

## Development

Clone the repository with `git clone git@github.com:andrewd-young/boston-splats.git`.
Use Node 24, Python 3 and stable Rust. Run `npm ci` from the repository root.
For a standard Rust installation run `rustup component add rustfmt clippy` and
`rustup target add wasm32-unknown-unknown`. The shell scripts also recognize a
standalone toolchain in `.tools/rust` when Cargo is absent from PATH.

- `npm run format` applies Prettier and rustfmt.
- `npm run check` checks formatting, strict TypeScript, ESLint and Clippy, then builds and tests.
- `npm run build` bundles the offline game. Edit the source files and commit the rebuilt HTML alongside them. Git hides the generated diff.

The template and styles are in `src/view.html`. Controls and WebGL setup live in
`src/main.ts`. Shaders, visibility and WebAssembly loading have separate modules.
Rust generates the geometry in `src/lib.rs` and `src/landscape.rs`.
Use **F** at each preset to compare the same drawing resolution. The readout shows median and 95th percentile animation callback intervals in milliseconds over 120 frames. It includes browser scheduling and can be refresh-rate limited. It does not isolate GPU time. Changing views, resizing and hiding the tab reset the sample window.

The 128 MiB guardrail covers WebAssembly memory only. It excludes GPU allocations such as the four district reflection layers with mipmaps (about 21 MiB), shadow maps and streamed vertex buffers. Use frame pacing and visual comparisons to guide quality decisions.

Camera culling skip inactive groups of 2,048 vertices. Each packed vertex uses 24 bytes including the normal and material tag.

## Native renderer trial

Run the headless Rust wgpu trial on macOS Metal from the repository root.

```sh
./cargo.sh run --release --manifest-path trial/Cargo.toml -- --preset 3 --width 960 --height 540 --output newbury.png
```

Presets 1–3 match the offline game's view stops. Set local decimal time with `--hour`, walking speed in metres per second with `--speed`, and the sample count with `--frames` (120 by default). The PNG shows the last frame.

Foliage uses stable distance thinning, wider surviving splats, and filtered elliptical coverage. A broad gust leads delayed branch motion. Exponential height fog and degree-one spherical harmonics share the sky palette. [LightweightVK AI Samples’ GrassField](https://github.com/corporateshark/lightweightvk_ai) informed these adaptations.

The trial reuses the game's map and packed geometry. District trees within 42 m of the starting view use tapered, ten-sided mesh segments for trunks and branches. Geometry detail levels are fixed at scene creation. Copley point density is halved beyond 62 m and quartered beyond 140 m, with larger surviving splats. Native terrain uses a colored mesh and reflections use an analytic sky and ground. WebGL additionally uses signed-edge terrain shading, geometry shadows, local lamp lighting, district reflection captures, and Space replay. [Native scene generation](src/trial.rs)

Apple M2 results at 08:45 with 4× MSAA, eight warm-up frames and 120 measured frames.

| View             | Resolution  | Median (ms) | p95 (ms) |
| ---------------- | ----------- | ----------: | -------: |
| Copley           | 960 × 540   |       19.76 |    21.74 |
| Prudential       | 960 × 540   |        6.66 |     8.47 |
| Newbury          | 960 × 540   |       15.45 |    16.64 |
| Newbury at 2 m/s | 960 × 540   |       15.41 |    17.11 |
| Newbury          | 1920 × 1080 |       16.99 |    18.47 |

Native timings include submission and GPU completion. PNG readback and encoding occur after measurement. WebGL's **F** readout measures browser animation callback intervals and can be refresh-rate limited. The figures describe different workloads and timing boundaries.

## Shaders

Edit the sky, terrain, spray, probe, cloud and shadow programs in `src/shaders/*.vert.glsl` and
`*.frag.glsl`. The renderer prepends `common.glsl` to each stage. The TypeScript
barrel only exports file contents. esbuild embeds them in the offline game.

`npm run format` formats GLSL too. `npm run lint:glsl` checks stage pairs, entry
points, syntax and scope using Shaderfrog. WebGL compiles and links the programs
when the game opens. Rebuild and open it to check GPU compatibility.

## Lighting

Press **T** to scrub a full day. The [lighting model](src/lighting.ts) approximates a summer sun at Boston’s latitude with solar noon at 12:45. The palette supplies first-order spherical harmonics for directional skylight. The sky and aerial perspective share broad molecular and forward aerosol scattering terms. Haze integrates approximate exponential density along the sightline. Shadow direction and reflections share the same sun. The clock is illustrative and stays at the selected time while wind and water continue to move. At dusk, streetlights and selected windows glow.

At startup, [the lamp baker](src/lamp_field.rs) skips blocks of points outside each light’s reach and projects nearby casters onto a temporary downward depth map for each bulb (512² at Copley, 128² for the district’s coarser one-metre grid). Pavement and individual splats compare their distance to the first blocker on the same ray with nine filtered samples. Each source adds light according to angle and distance. The ground stores light and contact darkening in a 2048² RG texture. Objects and grass use one extra byte per splat, also read by reflection probes. The bake approximates the ground as flat before applying the common slope, skips low turf as a caster and ignores light above the bulb. Shadows stay fixed as leaves move. Windows are emissive only.

Rust packs a signed three-component normal and a surface tag into the last
four bytes of each splat. Walls and roofs use plane normals, leaves use
radial cluster normals, and small detail points retain round footprints.
The cloud shaders approximate the projected ellipse and limit compression
at grazing angles to keep neighboring samples connected.

The sun pass draws a depth texture up to 3072² (18 MiB) with a four-tap shadow filter. It includes off-camera objects and skips low turf so objects outside the camera can cast shadows. Walking reuses the broad texture and refreshes the near one. Both shadow and contact shading fade during the replay.

Rust estimates ground-level ambient occlusion from eight short height-field
rays per occupied neighbourhood.
