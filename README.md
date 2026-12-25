# Boston Unbuilt

Explore Boston’s Back Bay, East Fenway, the Back Bay Fens, Mission Hill and the Charles River Esplanade on foot in a browser. Start on Newbury Street near Dartmouth, cross the Commonwealth Avenue Mall, or jump straight to a dock overlooking the Charles. Start at 16:55 on a summer afternoon. Press **T** to change the time without moving.

Boston Unbuilt uses Three.js and WebGL2 to turn geographic records into a walkable city. Mapped streets, roof outlines and tree locations anchor the scene. Procedural rules fill in details such as window spacing, storefronts and park furniture.

## Run locally

Use Node.js 24 or newer, npm and a browser with WebGL2. The map integrity checks also require Python 3. The repository includes the compiled map records, so you can start without rebuilding the district.

```sh
npm ci
npm run dev
```

Open the local URL printed by the development server.

Click the scene or walk to start audio. Headphones make it easier to hear the direction of birds and nearby roads. The mute setting persists between visits.

Each foot samples the surface where it lands. Listen for the change from paving to grass, fallen leaves or gravel. Leaf litter follows the woodland ground cover and sounds softer along the water.

## Explore

| Control                            | Action                                                    |
| ---------------------------------- | --------------------------------------------------------- |
| **WASD**                           | Walk at 4 m/s                                             |
| **Shift** + **WASD**               | Run at 8 m/s                                              |
| **Click the scene**                | Hide the cursor and look with the mouse                   |
| **B**                              | Toggle sound (also available from the speaker button)     |
| **T**                              | Show or hide the 24-hour time slider                      |
| **[** / **]**                      | Step backward or forward 15 minutes, wrapping at midnight |
| **M**                              | Open or close the map                                     |
| **T** on the map                   | Toggle local Green and Orange Line routes                 |
| **Drag on the map**                | Pan without changing your walking position                |
| **Scroll** or **+ / -** on the map | Zoom at the pointer or map center                         |
| **0** on the map                   | Fit the district in the map                               |
| **Click on the map**               | Move to a street, path or bridge                          |
| **Escape**                         | Release the cursor or close the map or time control       |
| **Reload the page**                | Return to Newbury Street                                  |

Press **M** or select **Map** and type a place or address, such as **Copley Square**, **150 Newbury St** or **23 Hillside St**. Press Enter for the first match or choose a suggestion. Search for **Trident Booksellers**, **Newbury Comics**, **Emmanuel Church** or **Church of the Covenant** to visit the two ends of Newbury Street. Search for **Stephanie’s on Newbury**, **La Voile** or **Newbury Guest House** to face the entrance from the sidewalk. Search for **Dunkin** to see street shops and indoor counters, including those in Richards, Hayden and Shillman halls. Search runs locally. Coverage is partial and landings approximate. Pale blue-gray marks areas beyond the current walk. Use **T** outside the search field for transit. The clock opens a compact slider, and the controls follow the simulated daylight.

Walk into a parked car or bench at an angle to slide along it. Grass and garden plants bend as you pass and spring back. Enable reduced motion on your device to turn off the slight rise and fall of the camera.

**Explore East Fenway.** Press **M** and click the pale walk beside the long pool at **Science Plaza**. Follow the pool toward the dome, then cross Massachusetts Avenue to Westland Avenue. Hemenway Street continues past Gainsborough to Forsyth, near the Northeastern label.

**Explore Northeastern.** Zoom into the lower left of the map. Start in West Village, walk toward Snell Library and take the curved pedestrian bridge across the tracks. Follow the steel panels around ISEC or take the upper walk to EXP’s glass doors. The stairs beside the bridge and the long ramp along EXP lead down to the plaza. From Columbus Avenue, look back at the two buildings together.

**Use the T map.** Open **M**, then press **T** or select **T map**. Solid lines show open tracks and dashed lines show tunnels. Station markers take you to nearby walkable ground. The overlay covers selected local segments. The crosshair picks a location and changes to a hand while panning.

**Find the Green Line.** Zoom in near Northeastern and click the green stop marker to land beside the tracks. The E branch climbs from a portal into the Huntington Avenue median. Walk up either platform ramp or cross at Opera Place or Forsyth. There are no moving trains. The Commonwealth Avenue Mall stays clear of surface tracks.

**Walk Huntington.** From the Northeastern platforms, cross toward the brick walks of Krentzman Quad. Follow the shared red bus and bike lanes toward the tunnel mouth. Farther along, the middle lanes drop below Mass Ave at Symphony. Enter on a ramp to stay below the intersection. Selecting the intersection from the map lands you on the upper street.

**Walk the Back Bay Fens.** Press **M** and zoom in on the green area west of Hemenway Street. Start on the path by the Japanese Temple Bell, cross the Muddy River and look back at the bell from the bridge. Return to the park and follow the paths toward Veterans Memorial Park and the Kelleher Rose Garden. Look for the two stone gatehouses beside the river near the Shattuck Visitor Center. At opposite ends of the park, walk the fenced aisles of the Victory Gardens or follow the three running lanes past the stands at Clemente Field. See the [park sources and rebuild steps](data/SOURCES.md#back-bay-fens).

**Visit the Museum of Fine Arts.** Follow Huntington beyond the Northeastern platforms to the diagonal crossing at Forsyth Way and Parker Street. Follow the museum side of the avenue to the brick approach and climb the steps below the four columns.

**Climb Mission Hill.** Search for **Sweeney Field** to land on the turf over the Parker Street garage. The gate and stairs are at the uphill end. Follow Huntington past the MFA and Wentworth to Brigham Circle. Continue along the street-running Green Line past Fenwood Road to Mission Park, or cross to the striped awnings and stairs at One Brigham Circle. From Tremont, take Saint Alphonsus up to the long cream building at the bend in Calumet. Cross over to Hillside Street for the porch steps and head toward Parker Hill Avenue for the higher ridge. Follow Judge Street from Calumet to the gravel footway up to Parker Hill Avenue. Enter Kevin W. Fitzgerald Park through the stone gate on Saint Alphonsus Street. Follow the asphalt loop to the open lawn and the view of Mission Church, or descend past the quarry ledge toward Brigham Circle. On Tremont Street, climb the church steps to the three portals beneath the rose window. Follow the forked walk at Mission Hill Playground to the blue basketball court above the Smith Street ballfield. Continue past the fenced basketball courts and wooded slope at McLaughlin Playground. Look for the entrance arch opposite Bucknam Street on Fisher Avenue. The [stair planner](src/generation/pathStairs.ts) fits concrete flights and landings to mapped steps and steep Mission Hill park paths. At the uphill end of Wait Street, climb either side of the center handrail to Sachem Street. For a shortcut, press **M** and zoom into the lower left around **Mission Hill**. See the [Mission Hill sources and rebuild steps](data/SOURCES.md#mission-hill).

**Visit Prudential Center.** Follow Boylston Street west from Copley Square to the glass pavilion with the white canopy. The other entrance faces Huntington Avenue at Belvidere, near Christian Science Plaza. Both are exterior landmarks. The mall interior is closed to walking.

**Find the waterfront.** Open the map and look just left of the Esplanade label. Look for three broad floats parallel to shore, each reached by a narrow gangway. Click the path at the base of the middle dock, then click the scene and move the mouse left to face the Charles. The small bridge just below the dock on the map crosses the lagoon.

## Build and check

| Command                | Purpose                                                               |
| ---------------------- | --------------------------------------------------------------------- |
| `npm run check`        | Check formatting, TypeScript, ESLint, walking geometry and map inputs |
| `npm run build`        | Create the production site in `dist/`, which Git ignores              |
| `npm run preview`      | Serve the production build locally after building                     |
| `npm run test:shaders` | Run the separate streetscape shader check described below             |

The production build includes the map, shaders, renderer, lamp kit and local materials. Once built, the site works without internet access when served over HTTP. Keep the local server running so the app can load assets as you move.

### Static hosting

Use Node 24, `npm ci`, `npm run build`, then `npm run size` to estimate the production payload by file type. The size report applies gzip to text and counts images and models as stored. Serve `dist/` at the site root. [Vercel configuration](vercel.json) uses the [Vite preset](https://vercel.com/docs/frameworks/frontend/vite) and sets a one-year immutable browser cache only on Vite’s hashed `/assets/` files. Material scans in `assets/materials/` receive the same hashed URLs as other bundled assets. Keep the HTML and notices revalidatable. No Python, database, server functions or map API keys are needed for hosting.

The production build runs [the paving compiler](scripts/pave.ts) once. It writes full-precision surfaces and curb records to `target/` and Vite includes hashed copies in `dist/`. Development computes the same plan from the full survey on page load. Keep [the compiler inputs](scripts/city.ts) in sync with [the player layers](src/neighborhoods/index.ts) when adding a neighborhood.

For a preview, check the HTML, text layers, lamp model, materials, address file and licenses in the network panel. Verify compression and cache headers, reload with cache enabled, then search both sample addresses. See the [player audit](PLAYER.md) for local measurements and release priorities.

### Street comparisons and geographic audit

Run `npm run survey` with Chrome installed or set `CHROME_PATH` to a Chromium executable. Open `target/survey/index.html` for five 864 × 486 walking views at 16:55 with summer panorama links and fifteen detail views including Hillside Street, Parker Hill Avenue, elevated facade angles and both warning surfaces. Add `-- --walk` to save a short walk’s final frame as `approach.jpg`. The capture server adds camera controls only during this run. [View records](tests/views.json) store local metres, yaw in radians and the panorama selected by hand. The nearest-view link uses the camera bearing. Check the street name and date after Maps snaps to the road. Photos stay with the provider.

Run `node tests/survey.ts --mission --walk` for the [Mission Hill sample](tests/mission-views.json). Open `target/mission-survey/index.html` for 15 street angles, a sidewalk view, the McLaughlin entrance and a Newbury control. The walk ends in `approach.jpg`. The street sample freezes a seeded draw from SAM segments longer than 43 m on 13 selected streets, alternating views along, oblique to and across the road. The links request the nearest Street View at the recorded heading and pitch. Availability, camera height and capture year vary.

Run `npm run audit:city` alone to regenerate `target/survey/audit.json` without Chrome. It compares the highest roof over each northern Fenway survey sample with its source ID and height, flagging missing or different IDs and height errors of 2 m or more. It checks exposed street wall midpoints for asphalt within 1.75 m and keeps the tightest sample per building. These setbacks do not measure accessible walking width. It also ranks wide crossings lacking a signal within 10 m of either end by width, open asphalt by sampled radius and large roof parts outside landmark replacements by area. The road scan samples a 4 m grid and keeps local peaks at least 40 m apart. Coordinates mark crossing centres, asphalt samples or a roof corner. Inspect the candidates before editing. Medians, bridge decks and ordinary large buildings can all trigger flags.

### Building records, sidewalks and terrain

[Building identity](data/SOURCES.md#building-identity-and-terrain-checks) covers the offline refresh of the included FY25 records. Rebuild them after changing footprint IDs. Refresh the [tree and street inventory](data/SOURCES.md#inventory-details) after changing footprints or tree positions. The runtime uses local data only.

```sh
python3 -B scripts/identity.py
python3 -B scripts/details.py /path/to/snapshots
node tests/coverage.ts
```

The last command runs independently on the checked-in data and writes `target/coverage.json`. It compares candidate records with generated objects, including rejected planting sites and doors that could be aligned with a street wall. Counts describe generation. A close-up plaque still needs room beside a door, and a map label can be hidden by another label.

After changing district roads, campus infill, Fens or crossings, refresh [sidewalks and terrain](data/SOURCES.md#sidewalks-and-terrain) from the repository root with Shapely 2, NumPy and Pillow installed. The first run downloads public records into `target/`.

```sh
python3 -B scripts/sidewalks.py
python3 -B scripts/elevation.py
npx prettier --write data/grade.json data/fenway/rail-grade.json
```

For Northeastern, the infill pass preserves a single `walkway` footprint for planting and clearance. Its `walkAsphalt`, `walkConcrete` and `walkBlocks` records and matching hole rings specify the top finish. The ground builder cuts these areas out of the default paving. A brick section selects red units for mapped paving stones. Keep explicit surface changes in the map inputs so they survive neighborhood restyling.

The [sidewalk inventory](src/generation/sidewalks.ts) supplies paving boundaries, narrow curb corrections and candidate ramp landings. Streets retain their existing widths and finishes where the inventory is missing or conflicts with the road layout. [Grade](src/terrain/grade.ts) uses 32 m samples with an 8 m inset for the Mission Hill slopes. [Ground triangles](src/terrain/surfaceBatch.ts) split at grid edges and diagonals so walking and paving follow the same slopes. Curbs, park relief, highway cuts and raised decks add local detail.

## What the map represents

The walkable district includes East Fenway and the Northeastern campus through Ruggles and International Village, Back Bay, Copley Square, the Commonwealth Avenue Mall, and Esplanade paths and crossings. Across the river, simplified building shapes represent Cambridge.

- **Buildings.** City roof outlines approximate street-level footprints. East Fenway uses [City roof sections](data/SOURCES.md#east-fenway-and-christian-science-plaza) along Mass Ave and at Symphony. Other blocks combine inferred street frontage with OpenStreetMap outlines around West Village, Ruggles and Columbus Avenue. The [Fenway profile](src/neighborhoods/fenway/profile.ts) assigns masonry halls to whole footprints around Krentzman Quad and the residence halls. West Village has its own residence facades and passages. ISEC and EXP use custom geometry. Where parcel matches are strong, FY25 assessment records inform roof treatment, exterior finish, facade family and the rooms seen through windows. The campus boundary and building matches remain approximate. Storefronts, shop names and window spacing are inferred. Copley landmarks, the Prudential Tower and the two Prudential Center entrances use custom geometry registered in the [Back Bay profile](src/neighborhoods/back-bay/profile.ts).
- **Land and water.** Filtered USGS elevations drive the street grade across the playable map, including the Fens. Small variations in park elevation and water depth near the banks are estimates. The river surface is level.
- **Street and park details.** Cars, benches, boats, signs, street equipment, dock profiles and planting beyond the tree inventory are illustrative. Café seating and fountain effects are omitted.
- **Movement.** Collision checks account for buildings, water and changes in deck height. You can pass through small props and railings.
- **Rendering.** Glass reflects an approximate view of the surrounding block. Changes in detail can be visible along long streets.

## How the scene works

### Adding a neighborhood

Start with the [neighborhood contract](src/generation/neighborhood.ts). Put a profile and a local input module in `src/neighborhoods/<slug>/`. The [Back Bay profile](src/neighborhoods/back-bay/profile.ts) defines walking bounds, the larger ground extent, map labels, façade proportions, paving and waterfront rules. Its [input module](src/neighborhoods/back-bay/index.ts) binds compiled text and the lamp kit. Keep the profile independent of Vite so Node tests can supply their own records.

The [city input](src/neighborhoods/index.ts) joins the geographic records from each neighborhood. The [city profile](src/neighborhoods/profile.ts) assembles the walking boundary, labels, shared routes, sections and landmarks. The [East Fenway profile](src/neighborhoods/fenway/profile.ts) owns its area and complete frontage defaults. Inside that area, defaults reset the style before street-specific overrides apply. Back Bay supplies the original survey, including roads and roofs that extend across the seam. Keep new records in the shared meter frame and preserve feature IDs across boundaries. Supply `blocks`, `lots`, `streets` and `fixtures` as text. Omit unused optional layers. Only supply avenue and cross records for an orthogonal grid. Run the [infill compiler](scripts/infill.py) after the base district compiler to update East Fenway. Include the [campus snapshot](data/SOURCES.md#northeastern-campus) and regenerate crosswalks after infill.

- `generation/` reads records, tests surfaces and places features. Keep local names, coordinates and exceptions in neighborhood modules.
- `buildings/`, `streets/`, `terrain/` and `vegetation/` build reusable features. [Path sampling](src/terrain/path.ts) feeds walking and [path geometry](src/terrain/pathMesh.ts) from the same field.
- `render/` owns tile streaming, GPU resources and lighting. `shaders/` holds GLSL and `viewer/` handles walking and map interaction.

### Sections and landmarks

Keep hand-authored placement rows in `data/<slug>/fixtures.txt` and bind them in the neighborhood input module. Use typed [sections and landmarks](src/generation/neighborhood.ts) for local exceptions. [Back Bay](src/neighborhoods/back-bay/profile.ts) shows both. Give each place a stable ID unique within the profile.

- A section selects a multipolygon, the mapped plaza containing `plazaAt`, or all parts of specific buildings with `area: { ids: [...] }`. Override paving, frontage defaults at wall midpoints or inferred park trees. Later sections win for each supplied field. A supplied `courts` object replaces that group. Pavers also replace the raised path finish inside the section while retaining mapped pedestrian access for placement.
- A landmark names an asset builder and an anchor in local metres. List building IDs in `replace` to take over every roof part and facade for those buildings. Use `replaceAbove` to select only parts whose roof height exceeds a threshold within a shared ID. Leave `replace` empty for additions such as the Hatch Shell. A bridge can supply `replacesPiers` to retain the connected deck and walking surface. Set `viewDistance` in metres for landmarks visible beyond normal tile range. [Resolution](src/generation/places.ts) checks assignments during district generation. Roofprints still drive map outlines and collisions.
- The [Copley builders](src/neighborhoods/back-bay/copley/index.ts) write into the anchor tile’s static batch using local map coordinates and shared finishes. The builder receives the anchor, selected lots and water polygons. Keep it deterministic across unloads. Supply `support(x, z)` for changes outside buildings, returning metres above grade, `null` for an obstacle or `undefined` to keep the underlying surface.

The selected district’s larger text layers load in parallel as separate hashed files. The browser still needs all district layers to build the ground. Address lookup loads separately on first map open. Geometry loads and unloads with existing tiles. A new district can bind its own files without changing the tile renderer.

### Geography and walking

[Crossings](src/generation/crossings.ts) connect consecutive spans of matching width and elevation. Each record supplies a half-width, start and end heights and an ordered centreline. Bridges and ramps use offsets above grade. Stone landings (`landing`) and timber gangways and floats (`dock`) use world elevations so the boards stay level over uneven riverbed terrain. Height changes follow distance along the record. Keep connected endpoints identical. Shared cross sections drive both [bridge geometry](src/terrain/crossings.ts) and walking. The [bank](src/terrain/bank.ts) keeps the mapped boundary at grade and slopes into the river. The last value on a `parkedge` fixture sets minimum bin separation in metres across parallel paths.

[Map inputs](src/neighborhoods/fenway/index.ts) feed the [district reader](src/generation/district.ts). The offline map compiler separates public parks from other grass. It keeps mapped pedestrian areas and buffers path centerlines by half their tagged width, with defaults by route type where widths are missing. The Fens, Esplanade and Northeastern share [surface rules](scripts/district.py) for mapped walks. Park asphalt uses the same raised profile for walking and rendering. Raised paths stop at surveyed sidewalks and concrete stair landings. Only edges beside grass receive eroded shoulders. Gravel, packed soil and campus courts sit at grade. See [data/SOURCES.md](data/SOURCES.md) for coverage, source snapshots and regeneration instructions.

[Ground geometry](src/terrain/ground.ts) follows polygon unions and holes. Walking uses the same road, water and deck records. In parks, the [relief field](src/terrain/relief.ts) combines deterministic noise at several scales within mapped lawn boundaries. Samples spaced half a meter apart drive the surface mesh, walking elevation, ground cover and wear around roots. A [path field](src/terrain/path.ts) measures distance to the merged path boundaries. Nearby tiles use 20 cm samples to shape raised asphalt with a shallow crown and worn shoulders. Walking follows the same field. [Park placement](src/generation/parks.ts) checks the seating pad, walking approach and view toward a park path or plaza. Grass alone does not qualify a site for public furniture.

<details>
<summary>Coordinate conventions for contributors</summary>

[Coordinate conversion](src/generation/geography.ts) maps Boylston-aligned coordinates in meters to Three.js as `(x, elevation + grade(x, z), -z)`. At zero yaw the camera faces positive map z. Eye height is 1.8 m above the current walking surface.

Counterclockwise map triangles face up after conversion. For a directed lot edge, the outward normal points to the right along map `(dz, -dx)`. Indexed geometry derives its normals from this winding.

</details>

[Side streets](src/generation/streets.ts) use oriented curb slots and available setback depth from the offline compiler. Regular streets can receive parallel parking, sidewalk joints, trees and curb equipment. Service alleys can receive parking aprons, utility lines, bins and exterior stairs. Set road class and width defaults in [back-bay.json](data/back-bay.json) and occupancy in [fixtures.txt](data/back-bay/fixtures.txt). Regenerate the geographic inputs after changing compiler rules.

### Street frontage

The [frontage compiler](scripts/frontage.py) reads the target neighborhood’s `frontage.json`. Supply roof snapshot filenames in priority order, the SAM snapshot, local survey bounds and the prefix for replaceable inferred lots. The [Fenway example](data/fenway/frontage.json) runs from `scripts/infill.py`. The city audit discovers configured neighborhoods and reads each directory’s generated `survey.txt`.

[Street elevations](src/generation/architecture.ts) group consecutive collinear frontage pieces by building, base, height and use before tile assignment. The run chooses an upper window family and numbers bays continuously across separate shop tenancies. Broad retail runs can take loft windows. Other runs use sash, paired, stone-trimmed or arched windows. The profile still supplies the masonry palette, bay pitch, storey height and chances of a projection or mansard. Custom buildings keep their own builders. The survey counts eligible runs by family, including runs partially hidden by other geometry. These are inferred styles, not building identifications.

[Rowhouse details](src/buildings/rowhouse.ts) use the profile’s `rowhouse` palette and mansard probability. The building ID fixes the roof choice across tile loads. Roof slopes occupy the top storey within the existing height. [Precast apartments](src/buildings/precast.ts) use a long facade axis, floor count and two colors. Select specific buildings by ID for this builder. Use `signSpacing` in metres to leave gaps for unsigned lobbies. [Institutional masonry](src/buildings/institutional.ts) supports arched gallery windows and radial glazing bars. Place-specific choices live in neighborhood profiles.

The optional `frontage.courts` profile controls minimum clear walking width, shop bed depth, residential garden depth (metres) and the chances of beds, fencing, small garden trees and lower shop entries. [Forecourt placement](src/generation/forecourt.ts) shares the facade bay layout, excludes rear walls and checks the setback against existing sites. Lower entrances cut the paving and descend six 16 cm steps. On residential lots with enough clearance and headroom, `highStoopChance` selects a nine-step stoop. The [planting generator](src/vegetation/garden.ts) combines clipped hedging and evergreens with lower planting in deep gardens. Tree pits and shop borders share the same library with different spacing and height rules. Named sections define the brick walks, leaving concrete elsewhere. The `infill` fixture controls spacing, setback, crown radius and candidate probability for curb trees. An optional `avenueInfill` row overrides those values on slots aligned with configured avenue curbs.

Set `frontage.planting` with `hedgeChance` and `spireChance` for garden beds and public borders. Set `frontage.lanternChance` for residential wall lamps. Deep beds at high stoops leave clearance for basement windows. A border site’s `borderDepth` defaults to 2 metres. Borders under 1 metre deep use low flowering plants. [Garden assets](data/SOURCES.md#front-gardens-and-entry-details) share a cutout atlas and instanced geometry.

In Mission Hill, the [parcel compiler](scripts/hill_sites.py) estimates worn soil along foundations, in shrub beds and rear yards, with leaf cover under trees and along fence lines. The `yardSoil` and `litter` polygons thin grass on existing turf. Litter takes priority where they overlap. Wooded park banks use the same leaf layer. The [planting generator](src/vegetation/garden.ts) adds low plants, curled leaves and twigs when nearby tiles load.

The [shoreline pass](src/generation/shoreline.ts) rounds sharp river and lagoon bends before clipping paths and paving. Walking, water and the [stone shelves](src/terrain/bank.ts) use that same boundary. Reeds and sedges follow their slope where the bank meets planted ground. On land, the [planting generator](src/vegetation/garden.ts) places separate mixes on wet margins, lightly maintained grass and woodland litter. Near the water, tree crowns leave gaps in tall growth over moss and exposed roots. Garden vines follow wire panels and trellises. These colonies are inferred from terrain and cover. Their positions repeat when tiles reload.

Set `lawnCare` between 0 and 1 on a neighborhood or section to blend rough grass with short, dense lawn. The last matching section with a value wins. The [terrain field](src/terrain/relief.ts) keeps cover independent of fixture leveling, preserves root wear and reserves loose stones for shorelines. [Contact shading](src/render/contact.ts) follows lawn outlines, fences and planting walls onto the surrounding paving.

The [pitch compiler](scripts/pitches.py) runs during campus infill. It emits `turf` records for artificial soccer and American football pitches with a usable playing area. Each record holds the OSM ID, sport, optional `open` flag, three oriented playing corners and the site perimeter. At Clemente Field, `soccer_softball open` overlays two diamonds and leaves the perimeter clear. A preceding `track` record supplies the lane count and outer boundary. The [field planner](src/generation/pitches.ts) shares fence spans and gates with walking. The [renderer](src/terrain/pitch.ts) uses the fitted axes for goals and paint. Mesh wire streams with nearby ground. Other sports retain their existing ground treatment.

### Buildings and level of detail

[Frontages](src/buildings/frontage.ts) use exposed wall intervals, building IDs and inferred bay spacing. [Tiles](src/render/tiles.ts) group walls by midpoint and objects by site position in 32 m cells. Nearby groups add window openings, solid trim and street furniture. [Complementary dither masks](src/shaders/lod.glsl) blend opaque facades from 52 to 82 m based on horizontal distance. Transparent glazing fades continuously. Walking starts a new tile scan after 3 m. Scans yield between walls, trees and cells when the 2 ms budget runs out and finish synchronously near the culling limit. Map jumps load the entire view immediately.

[Architecture placement](src/generation/architecture.ts) checks exposed edges and samples the outward setback before adding upper bays, canopies or hanging signs. Set the probability of projecting bays in the neighborhood profile. The first two values of the optional `retail` fixture control awning and sign probability on qualifying shops. Back Bay [restaurant points](data/SOURCES.md#inventory-details) select nearby street fronts on the same roof. Newbury and Boylston use `restaurantChance` to fill gaps. [Patios](src/buildings/patio.ts) range from narrow two-seat cafés to awning-covered brasseries, raised hedge gardens and sunken terraces. They reserve the through walk and avoid entrances, fixtures and trees. A mapped `outdoor_seating=no` suppresses seating. Walk in through the open railings. Broad patios have a side aisle, narrow ones have a landing and lower terraces have stone treads. Tables and planters remain solid. Tremont’s `counterPanels` selects neighborhood food and market signs for mixed-use facades facing the corridor. The profile’s `displayBayChance` controls one- and two-story shop projections where the door and through walk fit. [Forecourts](src/generation/forecourt.ts) reserve their angled footprint for walking. Commercial sections can use `joinFronts` to reunite split roof edges and `shopSigns` to associate a design with a tenant or address. Shop displays, transoms and doors are inferred. [Window displays](src/buildings/display.ts) use a stable seed per storefront and bay. They have physical depth and share the street reflection. Interiors are closed to walking.

[Parked cars](src/streets/parking.ts) use five shared designs with independently seeded finishes. The [body outline](src/streets/body.ts) drives wheel openings, glass edges and ground shadows. The [cabin](src/streets/cabin.ts) fits seats, trim, dashboard and wheel inside that outline and darkens them toward the footwells. Glass is a separate instanced shell that blends tint and reflection over the interior and casts no shadow, so sunlight falls on the seats. Taller bodies and estates have darker rear glass. The simplified shadow mesh doubles as the distant model and keeps a coarse cabin.

[Street surfaces](src/shaders/surface.glsl) blend asphalt at two scales and vary the amount of exposed aggregate on worn concrete. World-space height gradients add bumps around repairs, cracks and uneven bricks. These affect shading only. Road geometry, tire placement and walking continue to use the district grade.

[Tree skeletons](src/vegetation/skeleton.ts) select round, oval, vase-shaped or columnar crowns. Trees keep the same crown outline and branch tips across detail levels. Overlapping curved leaf sprays fill the interior, with folded shoots on the outer limbs. Leaf folds flatten before the index buffers change. At a distance, generated foliage cutouts replace leafy shoots.

### Light, reflections and foliage

[Ground cells](src/terrain/groundCells.ts) share terrain attributes and retain the original normals. Each camera culls cells using the full bounds of the triangles assigned to them. [River reflections](src/terrain/reflectionBounds.ts) use the projected water footprint with padding for ripple distortion and texture filtering. Keep those bounds in sync with [the ripple shader](src/shaders/river.glsl). See the [1080p measurements](PERFORMANCE_1080P.md) for the performance and image comparisons.

Three.js manages the WebGL2 scene, camera, animation loop, shadow map, glass reflection cube and clipped river reflection. All views in a frame share the same directional shadow map. Lighting calculations use linear color. The [sky](src/shaders/sky.frag.glsl) combines molecular and aerosol scattering with a moving layer of summer clouds. Solar altitude drives the light color, sky gradient, haze, water highlights and dusk transition. The [resolve pass](src/shaders/resolve.glsl) filters edges and estimates occlusion from nearby depth samples after 4× MSAA. On floating-point targets, camera motion supplies new samples without jittering a stationary view. Two half-float buffers alternate linear color and view depth. Reprojection rejects disocclusions and clamps history to nearby colors. Resizing, jumps, lighting changes and long frames reset accumulation. The [display pass](src/shaders/display.glsl) adds haze and glow before ACES tone mapping and sRGB encoding. The main render target is capped at 2.1 million pixels to limit multisample memory use. The [exposure meter](src/shaders/meter.glsl) samples 48 directions from the reflection cube every 300 ms. The GPU blends readings between updates, avoiding a readback during the walk. At dusk, up to ten nearby lanterns and globes illuminate the scene with point lights. They fade toward the edge of the active group and cast no individual shadows. A local ground texture supplies broader pools of light. Bright sources contribute a soft glow after dark.

The [atmosphere](src/render/atmosphere.ts) integrates light through air at different altitudes and sun angles. The [cloud renderer](src/render/clouds.ts) marches through seeded 3D density between 1.2 and 2.5 km above the city. It updates the hemisphere in strips while the wind moves the current view. The sky, water mirror and street reflections share completed views. The [solar map](src/shaders/solar.frag.glsl) integrates the same density toward the sun. Its projection moves with the wind and accounts for the height of each receiving surface. Cloud shadows leave diffuse light and cached building shadows intact.

During daylight the [local fog pass](src/shaders/fog.frag.glsl) follows the first 40 m of each ray, stopping at the visible surface. Five staggered samples share the solid shadow map, moving crown coverage and cloud projection. A [two-pass filter](src/shaders/fogBlur.glsl) and depth-weighted upsampling keep light on its side of thin silhouettes. The display shader applies the remaining distant haze in linear light. Sky pixels receive only the change from blocked sunlight because the sky already contains air. Night and byte targets retain analytic haze. See the [1080p comparison](PERFORMANCE_1080P.md) for the sampling tradeoff.

[Street reflections](src/render/reflections.ts) use two 512 px cubemaps. The [packing pass](src/shaders/capture.glsl) stores inverse depth in alpha. [The lookup](src/shaders/probe.glsl) uses a broad mip of that depth to find where each reflected ray meets the street, so shopfronts, car panels and windows show parallax without another scene pass or texture sampler. Things hidden from the capture point, including the far side of a parked car, stay missing from reflections. After 30 m of travel or six seconds of simulation time the next six frames each render one face from a fixed origin. Windows keep sampling the completed map until the new mip chain is ready, then blend over 650 ms with separate parallax origins. Map jumps refresh all faces together. After a time adjustment settles, the probe updates one face per frame.

[Street lighting](src/render/skylight.ts) estimates blocked sky, brick bounce and canopy cover on a 2 m grid aligned to the city. It reuses overlapping probes and computes newly exposed rows and columns when the contact map refreshes. Two planes in one texture store the amount and average direction of nearby walls and foliage. The material uses the surface normal and sun direction to estimate warm reflected light from brick and cooler shade under trees. Crown coverage accumulates before conversion to transmission. The effect fades with distance, height and nightfall. The resolve pass compares two depths along each of eight directions for local contact shadows. See the [visual plan](VISUAL_PLAN.md) for future work.

The [sun camera](src/render/sun.ts) moves in whole shadow texels. The [street shadow filter](src/shaders/penumbra.glsl) probes the same depth texture 2.5 m and 8 m toward the sun. It widens the filter where those probes detect distant blockers. Window returns, sills and cornices carry a baked gradient that attenuates indirect light. Static vertices reserve six bits for the finish ID and two for this gradient. The contact map and sky grid fade with viewer distance so their boundaries stay out of sight during a refresh.

Try 19:50 from the Harvard Bridge looking west along the Charles, then 22:00 under the trees on Commonwealth Avenue. The clock stays at the selected time until adjusted or reloaded. It approximates a summer day without a calendar or weather feed.

Grass, garden plants, crowns and river ripples sample a [shared wind field](src/shaders/wind.glsl) in world space. A [seeded breeze](src/render/wind.ts) drifts across tile boundaries and pauses while the map is open. Grass tips lean first, ripples follow and each tree samples a smoother gust at its own root. The same motion drives twig fans and their shadows. Change the time of day without restarting the wind.

[Garden and bank vegetation](src/vegetation/garden.ts) stores bend, delay, flutter and phase in four bytes per shared vertex. [The garden shader](src/shaders/garden.glsl) samples gusts at the root. Tall rushes bend below the seed head. Flowers sway with their stems, while hedge leaves move only slightly. Fine motion fades from 15 to 35 m and broad sway from 35 to 60 m, measured from the walker even in reflections. The cached solid shadow map retains each plant’s resting shape.

The [tree planner](src/generation/trees.ts) chooses a crown form once per site for both detail levels and skylight. Neighborhood sections can supply a `treeMix` for streets and lawns. Successive street runs cycle through the listed forms. Optional `courtSpacing` in metres enables smaller trees on clear paved walks beside walls, away from entry segments and plazas. Narrow strips favor upright trees. The open center of Krentzman Quad stays clear.

The [tree generator](src/vegetation/trees.ts) combines folded leaves and curved twig fans. The [twig texture](src/vegetation/twig.ts) stores leaf brightness, two slopes and coverage in one mipmapped sample. Each folded blade filters sunlight more strongly along its central rib. Gaps expose the background and multisample coverage softens the edges. Both forms use [shadowed sunlight](src/shaders/transmission.glsl) for backlighting. The [canopy pass](src/render/crown.ts) accumulates continuous coverage from those same fans above four heights in one filtered texture. This lets the wind move shadows smoothly across the pavement. Buildings, trunks and other solid objects keep their own depth map, which refreshes when the sun moves, tiles stream, the reflection probe relocates or the walker moves a metre from the last shadow position.

### Assets and materials

[Shared models](src/render/model.ts) bake curved profiles, swept rails, beveled parts and surface patches once per design. Tiles instance them with local transforms and finishes. Use meshes or licensed models for silhouettes, openings and cast shadows.

Before shipping a new asset family, inspect one example at arm’s length, from across the street and during a walk past it. Check the outline against a real reference, look for floating joints or missing contact shadows, and watch how highlights travel across materials. If a placeholder shape or abrupt detail change is still visible, revise the shared design before repeating it across the district.

The project generates the city layout, placement and variation from code and geographic data. It combines generated forms with reusable assets. Current examples include the lamp kit and locally bundled CC0 surface maps from Poly Haven and ambientCG. Rail ties and dock boards share the timber maps loaded at startup. See [local surface maps](data/SOURCES.md#local-surface-maps) for sources and physical scale.

[Frontages](src/buildings/frontage.ts) choose brick by building ID at both detail levels. Projected bays use the length of each facet to continue the courses. The [surface shader](src/shaders/surface.glsl) reads color and packed OpenGL normals and roughness from matching layers in the [material loader](src/render/material.ts). Keep the layer order in sync. Mineral grain follows the dominant face of sills, risers and jambs. The shelter gradient under sills and cornices also controls runoff.

The [Back Bay profile](src/neighborhoods/back-bay/profile.ts) defines the Prudential Center podium parcels, height cutoffs, palette, portals and planting. The portal dimensions also set their walking boundaries. Repeated storefronts stream with the original façade tiles. The entrances share one landmark batch and a reflective glass layer. In [Fenway](src/neighborhoods/fenway/profile.ts), `wholeBuildings` selects all walls by the building ID of each roof whose mean vertex position falls in the section. The default section rule still uses wall midpoints.

Close brickwork uses a filtered displacement map for parallax. Ordinary recessed windows use a box viewed through the sash with curtains, shades and furnishings at different depths. These interiors are visual approximations. Projected bays and retail display windows have their own glazing.

Contributors can use assets from any provider whose terms allow the intended use and distribution in the browser build. Keep runtime files local, record provenance and required credits in [data/SOURCES.md](data/SOURCES.md), and follow the [project conventions](AGENTS.md).

The app instances globe and lantern profiles from the bundled lamp kit. To rebuild the GLB with the [lamp authoring script](scripts/author-lamps.py), run the following from the repository root with Blender installed.

```sh
blender -b --factory-startup --python scripts/author-lamps.py
```

## Streetscape shader checks

After installing dependencies, run `npm run test:shaders` or choose **Tasks → Run Task → Check streetscape shaders** in VS Code. This separate check requires Chrome with WebGL2 and `glslangValidator` on your system path. Set `CHROME_PATH` or `GLSLANG_VALIDATOR` to override the executable locations.

The [test scene](tests/shader-scene.ts) renders a shadowed batch with the streetscape material, textures, fog and daylight. It checks compilation and linking for the linear reflection cube, shop glass, depth-based occlusion, ACES/sRGB display, sky, night lighting, glow and shadow depth programs. Static batches pack sRGB and the finish ID into four bytes and keep metre coordinates in `course.xy`. The vertex shader restores linear color and the finish ID before interpolation. Instanced props supply linear color and use `course.z` for the finish ID.

**Scope.** WebGL2 failures fail the command. Offline validator findings are advisory. The check exercises grass program warmup and skips river rendering. A black wall checks zero density, shadowed scattering and the byte-target fallback by pixel readback. The check does not cover other browser drivers.

<details>
<summary>Shader captures, validator behavior and VS Code diagnostics</summary>

The [runner](tests/shaders.ts) saves assembled sources in `target/shaders/` and checks fragments with `glslangValidator --stdin -S frag --glsl-version 300es`. If glslang rejects the Three.js `average` helper, the runner retries with `-l -Daverage=three_average` for that invocation only.

After Three.js expands shader includes, the Problems panel maps diagnostics to [surface.glsl](src/shaders/surface.glsl) when the matching snippet occurs once and remains unchanged. Other physical line numbers point to the captured sources. Unrecognized logs, link errors and sources containing `#line` stay in the terminal.

The task runs independently of GLSL Lint settings. GLSL Lint 1.9.2 has no per-file exclusion, so you may see separate diagnostics from the extension.

</details>

### Streets over a highway

Use `gradeSeparations` in [the district configuration](data/back-bay.json) where paired bridge segments and a lower highway overlap. List the lower SAM IDs and cover bounds, then supply one axis per deck with the replaced IDs, half-width, lane layout and marked intervals in metres along the axis. The six lane values are forward and reverse counts, signed left and right edge widths (negative for parking), then cycle directions. Rebuild the district and lanes together. The [Boylston example](src/neighborhoods/back-bay/turnpike.ts) uses the same opening outline for the ground cut, retaining walls and walking boundary.

Run `python3 scripts/highways.py /path/to/source` with Shapely 2 and the district's `bb-sam.json`. [The audit](scripts/highways.py) groups nearby non-junction crossings with level or route evidence and writes `target/grade-audit.json`, ranked by crossing count with Street View links. A separate ramp list catches connectors that only meet at shared endpoints. A blank review list means each pair has a configured treatment on at least one side. It cannot detect missing centerlines or certify elevations. Run `npm run audit:city` to check remaining wide asphalt in the assembled map.

In [highways.json](data/back-bay/highways.json), assign buried routes, ramp classes and replacement axes before compiling streets and lanes. Widths are half-widths in metres. Positive descent runs down to the end of an axis, negative descent starts below grade. A bridge interval defines the covered part of a through ramp. After rebuilding streets and lots, rerun the audit with `--write` and format `data/back-bay/cuts.json` with Prettier. This fits open trenches around cross streets and foundations. Tunnel interiors beyond the modeled portals are omitted.

### Reusing divided streets

The [corridor builder](src/streets/corridor.ts) measures distances from a start point along each straight section of a mapped street. The neighborhood supplies the endpoints, crossing intervals, verge offsets and optional shared lane width and nominal curb distance in metres. Lane edges and sidewalk fixtures sample the road polygons independently on each side. Even without parking records, each uninterrupted run proposes lamps, planted pits and curb furniture. The street generator checks these against the existing inventory, walk clearance and crossings. The optional banner selects a single-letter panel from the neighborhood atlas. Use successive sections for bends or changes in layout. The [Fenway profile](src/neighborhoods/fenway/profile.ts) combines a boulevard, a two-level underpass and a [light rail reservation](src/streets/lightRail.ts). These share the ground mesh, planting inventory and walking surface. Subway paths are schematic map data. The rendered tracks supply their own surface path and stop.

## Data and credits

Waterfront and Cambridge data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [sources and import notes](data/SOURCES.md) for City of Boston roof outlines, street segments, trees and park references.

- [Boston Complete Streets](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=73) informed the streetlamp profiles.
- [LightweightVK Grass Field](https://github.com/corporateshark/lightweightvk_ai/blob/master/samples/001_GrassField.cpp) informed the shared atmospheric lighting and ground material blending.
- [Mote](https://github.com/3merillon/mote) provides the basis for [procedural ground detail](src/terrain/skin.ts). Three sizes of partially buried rocks stream with the grass in 8 m patches. [Smaller grains](src/shaders/skin.glsl) blend into the ground material as their screen coverage shrinks. Distance to mapped water thins grass and increases exposed gravel. Walking follows the shared relief beneath these details.
- [GLSL Studies](https://github.com/gokayfem/glsl-studies), [Bob](https://github.com/Bndrwe/bob) and [Solar-System](https://github.com/3merillon/Solar-System) informed procedural materials and architecture.
- [Curl-Noise](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) and [GPU Gems vegetation animation](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis) informed the wind field.

### Street and courtyard generation

After infill, run the [crosswalk compiler](scripts/crosswalks.py) with the same snapshot directory. The [shared planner](src/generation/crosswalks.ts) gives transit and authored crossings priority, then fills in grid and surveyed approaches. Parking checks the same spans used for road paint. Use `grass` for park infill and `lawn` for open turf. A `row x z endX endZ spacing radius` record adds trees along a segment where the ground permits. Landmark sites reuse the district's benches, planters and planted borders.

At Westland and Mass Ave, follow the concrete Church Park façade toward Edgerly Road. Look across the triangular park for the rounded Whole Foods garage. Follow Westland toward Hemenway for planted setbacks and projecting bays. Across Huntington at the Northeastern stop, walk around the entrance wall to reach the circular lawn and the three hall staircases.

### Lane layouts

[Lane records](data/lanes.txt) follow the same street centrelines as the road surface. OSM and MassDOT supply lane evidence where available. The compiler fits widths and curb uses, then clips markings around junctions. The viewer draws dashed dividers, double yellow lines, bicycle buffers and directional stencils and keeps reserved curbs clear of parked cars. Quiet residential streets can remain unmarked. The layout is approximate, especially on divided roads, at changes in lane count and where cycle tracks run separately. See [sources and regeneration](data/SOURCES.md#continuous-road-markings).

### Walking-scale equipment

[Grid corners](src/generation/grid.ts) trace both banks at the paint offsets and share a dropped landing with the walk mesh. Red warning panels and yellow platform edges use the same [tactile surface](src/streets/tactile.ts) in 60 cm modules. Their domes are filtered normal relief. Keep the top triangles facing upward so the sun shadow bias points away from the slab.

The [street planner](src/generation/streets.ts) samples facing storefronts and parking sides before distributing meters, racks and parking notices. The [amenity planner](src/generation/amenities.ts) fits larger groups after forecourts, using the entry bays, adjacent walls, curb direction and space for a through walk. The map and [walker](src/viewer/motion.ts) share a [spatial index](src/generation/contacts.ts) of solid props. It uses circles for posts and trunks and oriented boxes for cars, benches and larger assemblies. `floor` still reports pavement under freestanding equipment.

Use `amenity kind x z yaw variant` in neighborhood fixture data for a curbside anchor. Supported kinds are `cycle`, `subway`, `bus` and `shelter`. Yaw is in radians with zero facing decreasing map z and π/2 facing increasing x. Subway variants index the profile’s station names. Other anchors use zero. Check the counts in `npm run audit:city` because the planner skips sites without enough space. The [models](src/streets/amenities.ts) reuse tile instances, filtered sign art and reflective glazing. Bike frames and wheels have a cheaper distant mesh. No feed or network connection is needed.
