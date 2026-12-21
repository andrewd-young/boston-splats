# Boston Unbuilt

Explore Boston’s Back Bay and the Charles River Esplanade on foot in a browser. Start on Newbury Street near Dartmouth, cross the Commonwealth Avenue Mall, or jump straight to a dock overlooking the Charles. The light stays fixed on a late-summer afternoon.

Boston Unbuilt uses Three.js and WebGL2 to turn geographic records into a walkable city. Mapped streets, roof outlines and tree locations anchor the scene. Procedural rules fill in details such as window spacing, storefronts and park furniture.

## Run locally

Use Node.js 24 or newer, npm and a browser with WebGL2. The map integrity checks also require Python 3. The repository includes the compiled map records, so you can start without rebuilding the district.

```sh
npm ci
npm run dev
```

Open the local URL printed by the development server.

## Explore

| Control              | Action                           |
| -------------------- | -------------------------------- |
| **WASD**             | Move at 8 m/s                    |
| **Shift** + **WASD** | Move faster at 14 m/s            |
| **Drag**             | Look around                      |
| **M**                | Open or close the map            |
| **Click on the map** | Move to a street, path or bridge |
| **Escape**           | Close the map                    |
| **Reload the page**  | Return to Newbury Street         |

**Find the waterfront.** Open the map and look just left of the Esplanade label. Three straight docks extend upward from the long island. Click the path at the base of the middle dock, then drag left to face the Charles. The small bridge just below the dock on the map crosses the lagoon.

## Build and check

| Command                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run check`        | Check formatting, TypeScript, ESLint, walking geometry and map inputs |
| `npm run build`        | Create the production site in `dist/`, which Git ignores              |
| `npm run preview`      | Serve the production build locally after building                     |
| `npm run test:shaders` | Run the separate streetscape shader check described below             |

The production build includes the map, shaders, renderer, lamp kit and local materials. Once built, the site works without internet access when served over HTTP. Keep the local server running so the app can load assets as you move.

## What the map represents

The walkable district includes Back Bay, Copley Square, the Commonwealth Avenue Mall, and Esplanade paths and crossings. Across the river, simplified building shapes represent Cambridge.

- **Buildings.** City roof outlines approximate street-level footprints. Storefronts and window spacing are inferred. Copley landmarks and the Prudential Tower use the shared facade system.
- **Land and water.** The street grade, small variations in park elevation and water depth near the banks are estimates. The river surface is level.
- **Street and park details.** Cars, benches, boats, signs, street equipment, dock profiles and planting beyond the tree inventory are illustrative. Café seating and fountain effects are omitted.
- **Movement.** Collision checks account for buildings, water and changes in deck height. You can pass through small props and railings.
- **Rendering.** Glass reflects an approximate view of the surrounding block. Changes in detail can be visible along long streets.

## How the scene works

### Adding a neighborhood

Start with the [neighborhood contract](src/generation/neighborhood.ts). Put a profile and a local input module in `src/neighborhoods/<slug>/`. The [Back Bay profile](src/neighborhoods/back-bay/profile.ts) defines walking bounds, the larger ground extent, map labels, façade proportions, paving and waterfront rules. Its [input module](src/neighborhoods/back-bay/index.ts) binds compiled text and the lamp kit. Keep the profile independent of Vite so Node tests can supply their own records.

Select the neighborhood in [main.ts](src/main.ts). The viewer currently loads one district at a time. Keep new records in the shared meter frame and preserve feature IDs across boundaries. Supply `blocks`, `lots`, `streets` and `fixtures` as text. Omit unused optional layers. Only supply avenue and cross records for an orthogonal grid. The offline compiler still targets Back Bay.

- `generation/` reads records, tests surfaces and places features. Keep local names, coordinates and exceptions in neighborhood modules.
- `buildings/`, `streets/`, `terrain/` and `vegetation/` build reusable features. [Path sampling](src/terrain/path.ts) feeds walking and [path geometry](src/terrain/pathMesh.ts) from the same field.
- `render/` owns tile streaming, GPU resources and lighting. `shaders/` holds GLSL and `viewer/` handles walking and map interaction.

### Geography and walking

[Map inputs](src/neighborhoods/back-bay/index.ts) feed the [district reader](src/generation/district.ts). The offline map compiler separates public parks from other grass. It keeps mapped pedestrian areas and buffers path centerlines by half their tagged width, with defaults by route type where widths are missing. See [data/SOURCES.md](data/SOURCES.md) for coverage, source snapshots and regeneration instructions.

[Ground geometry](src/terrain/ground.ts) follows polygon unions and holes. Walking uses the same road, water and deck records. In parks, the [relief field](src/terrain/relief.ts) combines deterministic noise at several scales within mapped lawn boundaries. Samples spaced half a meter apart drive the surface mesh, walking elevation, ground cover and wear around roots. A [path field](src/terrain/path.ts) measures distance to the merged path boundaries. Nearby tiles use 20 cm samples to shape raised asphalt with a shallow crown and worn shoulders. Walking follows the same field. [Park placement](src/generation/parks.ts) checks the seating pad, walking approach and view toward a park path or plaza. Grass alone does not qualify a site for public furniture.

<details>
<summary>Coordinate conventions for contributors</summary>

[Coordinate conversion](src/generation/geography.ts) maps Boylston-aligned coordinates in meters to Three.js as `(x, elevation + grade(z), -z)`. At zero yaw the camera faces positive map z. Eye height is 1.8 m above the current walking surface.

Counterclockwise map triangles face up after conversion. For a directed lot edge, the outward normal points to the right along map `(dz, -dx)`. Indexed geometry derives its normals from this winding.

</details>

[Side streets](src/generation/streets.ts) use oriented curb slots and available setback depth from the offline compiler. Regular streets can receive parallel parking, sidewalk joints, trees and curb equipment. Service alleys can receive parking aprons, utility lines, bins and exterior stairs. Set road class and width defaults in [back-bay.json](data/back-bay.json) and occupancy in [fixtures.txt](data/fixtures.txt). Regenerate the geographic inputs after changing compiler rules.

### Buildings and level of detail

[Frontages](src/buildings/frontage.ts) use exposed wall intervals, building IDs and inferred bay spacing. [Tiles](src/render/tiles.ts) group walls by midpoint and objects by site position in 32 m cells. Nearby groups add window openings, solid trim and street furniture. [Complementary dither masks](src/shaders/lod.glsl) blend overlapping detail levels based on horizontal distance from the viewer.

[Architecture placement](src/generation/architecture.ts) checks exposed edges and samples the outward setback before adding upper bays, canopies or hanging signs. Set the probability of projecting bays in the neighborhood profile. The first two values of the optional `retail` fixture control awning and sign probability on qualifying shops. Café seating remains unused. Shop displays, transoms and doors are inferred. [Window displays](src/buildings/display.ts) use a stable seed per storefront and bay. They have physical depth and share the street reflection. Interiors are closed to walking.

Trees keep the same branch layout across detail levels. Leaf folds flatten before the index buffers change. At a distance, generated foliage cutouts replace leafy shoots.

### Light, reflections and foliage

Three.js manages the WebGL2 scene, camera, animation loop, shadow map, glass reflection cube and clipped river reflection. Lighting calculations use linear color. The display pass applies ACES tone mapping and sRGB encoding. The sun stays fixed while camera exposure adapts gradually to a small sample of the reflection cube.

[Gaussian-Splat-Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/main/docs/ProceduralSplats.md) renders prelit, oriented foliage splats using the opaque scene’s depth buffer. The [tree generator](src/vegetation/trees.ts) transfers fresh arrays to the library and releases splats when tiles leave the cache. Instanced leafy twigs appear in reflections and cast moving shadows. The visible and shadow passes share the same wind.

### Assets and materials

[Shared models](src/render/model.ts) bake curved profiles, swept rails, beveled parts and surface patches once per design. Tiles instance them with local transforms and finishes. Use meshes or licensed models for silhouettes, openings and cast shadows. Use oriented splats for overlapping organic detail such as [canopy fill](src/vegetation/trees.ts).

Before shipping a new asset family, inspect one example at arm’s length, from across the street and during a walk past it. Check the outline against a real reference, look for floating joints or missing contact shadows, and watch how highlights travel across materials. If a placeholder shape or abrupt detail change is still visible, revise the shared design before repeating it across the district.

The project generates the city layout, placement and variation from code and geographic data. It combines generated forms with reusable assets. Current examples include the lamp kit and locally bundled CC0 surface maps from Poly Haven and ambientCG. Timber textures load as you approach the waterfront. See [local surface maps](data/SOURCES.md#local-surface-maps) for sources and physical scale.

Contributors can use assets from any provider whose terms allow the intended use and distribution in the browser build. Keep runtime files local, record provenance and required credits in [data/SOURCES.md](data/SOURCES.md), and follow the [project conventions](AGENTS.md).

The app instances globe and lantern profiles from the bundled lamp kit. To rebuild the GLB with the [lamp authoring script](scripts/author-lamps.py), run the following from the repository root with Blender installed.

```sh
blender -b --factory-startup --python scripts/author-lamps.py
```

## Streetscape shader checks

After installing dependencies, run `npm run test:shaders` or choose **Tasks → Run Task → Check streetscape shaders** in VS Code. This separate check requires Chrome with WebGL2 and `glslangValidator` on your system path. Set `CHROME_PATH` or `GLSLANG_VALIDATOR` to override the executable locations.

The [test scene](tests/shader-scene.ts) renders a shadowed batch with the streetscape material, textures, fog and daylight. It checks compilation and linking for the linear reflection cube, ACES/sRGB display, sky and shadow depth programs. Surface finishes share programs through the `course` attribute.

**Scope.** WebGL2 failures fail the command. Offline validator findings are advisory. The check skips river, grass and splat rendering. It does not compare rendered pixels or test other browser drivers.

<details>
<summary>Shader captures, validator behavior and VS Code diagnostics</summary>

The [runner](tests/shaders.ts) saves assembled sources in `target/shaders/` and checks fragments with `glslangValidator --stdin -S frag --glsl-version 300es`. If glslang rejects the Three.js `average` helper, the runner retries with `-l -Daverage=three_average` for that invocation only.

After Three.js expands shader includes, the Problems panel maps diagnostics to [surface.glsl](src/shaders/surface.glsl) when the matching snippet occurs once and remains unchanged. Other physical line numbers point to the captured sources. Unrecognized logs, link errors and sources containing `#line` stay in the terminal.

The task runs independently of GLSL Lint settings. GLSL Lint 1.9.2 has no per-file exclusion, so you may see separate diagnostics from the extension.

</details>

## Data and credits

Waterfront and Cambridge data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [sources and import notes](data/SOURCES.md) for City of Boston roof outlines, street segments, trees and park references.

- [Boston Complete Streets](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=73) informed the streetlamp profiles.
- [Mote](https://github.com/3merillon/mote) informed the shared terrain field used for drawing, walking and planting.
- [GLSL Studies](https://github.com/gokayfem/glsl-studies), [Bob](https://github.com/Bndrwe/bob) and [Solar-System](https://github.com/3merillon/Solar-System) informed procedural materials and architecture.
- [Curl-Noise](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) and [GPU Gems vegetation animation](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) informed the wind field.
