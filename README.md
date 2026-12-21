# Boston Unbuilt

Walk a procedurally rendered Back Bay in fixed summer morning light. The camera starts on the Newbury Street sidewalk near Dartmouth. Use **WASD** to move at 8 m/s, hold **Shift** for 14 m/s and drag to look. Press **M** to open the map and click a street, path or bridge to move there. Press **M** or **Escape** to close it. Reload to return to the start.

## Run

Use Node.js 24 or newer, npm and a WebGL2 browser. Python 3 runs the map integrity checks.

```sh
npm ci
npm run dev
```

`npm run check` checks formatting, TypeScript, ESLint, walking geometry and map inputs. `npm run build` produces an ignored `dist/` directory. Run `npm run preview` to serve it locally. The build includes the map, shaders, renderer, worker code and lamp kit. It runs offline over HTTP.

## World and renderer

- [Map inputs](src/backBay.ts) feed the [district reader](src/district.ts). The geographic compiler and its snapshot requirements are in [data/SOURCES.md](data/SOURCES.md). Normal development uses the checked-in records.
- The [coordinate conversion](src/geography.ts) takes Boylston-aligned map metres to Three.js as `(x, elevation + grade(z), -z)`. Positive map z faces forward at yaw zero. The eye is 1.8 m above the current surface. Counterclockwise map triangles face up after conversion. The right-hand side of a directed lot edge points outward along map `(dz, -dx)`. Indexed geometry supplies normals from that winding.
- [Ground](src/ground.ts) triangulates polygon unions and holes. The walking code uses the same road, water and deck records. [Frontages](src/frontage.ts) use exposed wall intervals, building IDs and inferred bay spacing. [Tiles](src/tiles.ts) own 32 m groups by wall midpoint or site position. Nearby groups get cut openings, solid trim and street furniture. Wider retention radii prevent churn at boundaries.
- Three.js owns the WebGL2 scene, camera, shadow map, local reflection cube and animation loop. Material colors are linear during lighting. The display pass uses ACES and sRGB. [Gaussian-Splat-Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/main/docs/ProceduralSplats.md) draws prelit, oriented foliage over opaque depth. [Trees](src/trees.ts) transfer fresh arrays to the library and dispose splats on eviction. A sparse sample of the canopy casts shade on a shadow-only layer.
- The [Blender lamp authoring script](scripts/author-lamps.py) can rebuild the existing GLB with `blender -b --factory-startup --python scripts/author-lamps.py`. The app instances the globe and lantern profiles. See [Boston Complete Streets](https://www.boston.gov/sites/default/files/file/2020/09/02%20CHAPTER%202%20-%20SIDEWALKS.pdf#page=73).

## Coverage and limits

The compiled district covers Back Bay, the Mall, Copley, Esplanade paths and crossings, with Cambridge massing across the river. City roofprints approximate footprints. The grade, shop treatments, cars and planting beyond inventory sites are illustrative. Copley landmarks and the Prudential use shared wall treatments. Waterfront furniture, boats, detailed signs, café seating and fountain effects are omitted. Collision covers buildings, water and deck height changes. Small props and railings are visual. Reflections approximate the surrounding block and omit translucent leaves. Canopy shadows are static. Detail changes can be visible down long streets.

Waterfront and Cambridge data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). See [sources and import notes](data/SOURCES.md) for City of Boston roofprints, street segments, trees and park references.

Procedural material and architectural references include [glsl-studies](https://github.com/gokayfem/glsl-studies), [Bob](https://github.com/Bndrwe/bob) and [Solar-System](https://github.com/3merillon/Solar-System). The wind field draws on [Curl-Noise](https://www.cs.ubc.ca/~rbridson/docs/bridson-siggraph2007-curlnoise.pdf) and [GPU Gems vegetation animation](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
