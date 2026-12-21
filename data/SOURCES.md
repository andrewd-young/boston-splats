# Copley field notes

Origin 42.34965 N, 71.07660 W. East and north offsets in metres use 82390 and 111100 metres per degree. Local x = .342 east − .9397 north, z = .9397 east + .342 north. These are approximate street-aligned coordinates.

- [City roofprints](https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15) queried within (-71.0805,42.3475,-71.072,42.3515). Largest polygon per BLD_ID, simplified at 0.7 m. ID, height and ground elevation in metres, then x z outline pairs. Roof outlines approximate footprints. Only a subset of the city is modeled.
- [BPRD Trees](https://data.boston.gov/dataset/bprd-trees) ID, x, z and reported diameter. The inventory is a modern proxy, not a dated census for 2025.
- [Park plan, page 1](https://www.boston.gov/sites/default/files/file/2024/12/Copley%20Square%20Park%20-%20December%202024%20Update.docx.pdf). Lawn, raised grove, fountain and paths are hand-simplified from the drawing. Interior trees inferred. [Completion report](https://www.boston.gov/news/city-boston-celebrates-completion-improvements-copley-square-park).

Facade finishes, street details and tree sizes are illustrative.

## District compiler

[The map compiler](../scripts/district.py) reads these local snapshots. To regenerate, install Shapely 2 in a Python 3 environment, then run `python3 scripts/district.py /path/to/snapshots` from the repository root. The offline viewer needs only the compiled files. Updating snapshots can change identifiers, counts and geometry. Inspect the paths and recalibrate neighbourhood-specific parameters when changing the query.

- `bb-roofs-0.json` and `bb-roofs-2000.json` are pages of the [City roofprints query](https://gis.bostonplans.org/hosting/rest/services/Boston_Building_Roofprints/FeatureServer/15/query?where=Neighborhood%3D%27Back%20Bay%27&outFields=BLD_ID,Bld_Height_Ft,Name&orderByFields=OBJECTID&resultOffset=0&outSR=4326&geometryPrecision=6&f=json), with resultOffset set to the filename number. The compiler takes the first exterior ring per record, repairs it, simplifies at 0.84 metres and drops fragments below 4 m². The input has 2,411 records and 1,682 IDs. [lots.txt](lots.txt) retains 2,409 outlines including the church. [blocks.txt](blocks.txt) stores exposed wall sections for 1,663 IDs. The other 19 use their lot edges directly in the viewer. They are selected by [square-ids.txt](square-ids.txt) from the foreground bounds in [back-bay.json](back-bay.json). Heights are reported feet converted to metres, with a 12 m fallback for missing or very low heights.
- `bb-sam.json` is [Boston SAM street segments](https://data.boston.gov/dataset/boston-street-segments-sam-system) in GeoJSON. `bbtrees.csv` is the [BPRD tree inventory](https://data.boston.gov/dataset/bprd-trees). Filtered street trees, lamp sites and bike racks share the wall file. [district.txt](district.txt) uses buffered road centrelines, inferred Mall geometry and the original park plan. Road and tree overlap tests are approximate.
- [waterfront.txt](waterfront.txt) and [cambridge.txt](cambridge.txt) are derived from **© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Inputs are [bbw.osm](https://api.openstreetmap.org/api/0.6/map?bbox=-71.095,42.351,-71.081,42.36), [bbe.osm](https://api.openstreetmap.org/api/0.6/map?bbox=-71.081,42.351,-71.067,42.361), [bbm.osm](https://api.openstreetmap.org/api/0.6/map?bbox=-71.095,42.360,-71.081,42.3665) and [bbr.osm](https://api.openstreetmap.org/api/0.6/relation/4129875/full). The compiler joins the Charles River Basin boundary and islands, adds Storrow Lagoon, buffers paths and selects footbridge routes. Fiedler uses its main span and omits overlapping loops. Cambridge includes 60 larger closed building ways, using tagged heights or an assumed 3.8 metres per level and five levels where absent.
- [fixtures.txt](fixtures.txt) records inferred bridge and dock dimensions, boat moorings, planted strips, groves, seats and intersection signals. Span rows contain half-width, start and end height, then x/z pairs. The Harvard Bridge alignment approximates the Massachusetts Avenue crossing. See the [Esplanade park map](https://esplanade.org/the-esplanade/map-directions/) for context.

### Streets and alleys

SAM segment IDs, class codes, direction and centerlines drive the [street compiler](../scripts/district.py). The [district configuration](back-bay.json) treats A73 as service access, with an inferred 4.7 m travel lane. It selects ordinary curb candidates by road class, width and elevation. The compiler checks proposed spaces and sidewalk depths against adjacent roads, trees and building outlines. Inferred parking aprons join the road polygons. The viewer samples occupancy and furniture from stable segment, side and slot IDs.

Alleys in the supplied Boston reference informed the setbacks, utility spans and exterior stair design. All parking, widths, sidewalk joints, service connections, pole locations and escape placements are illustrative. They do not describe parking regulations or surveyed utility routes.

### Urban parks

The compiler reads all `*.osm` snapshots in the input directory. This build uses the waterfront extracts above and [the Copley area extract](https://api.openstreetmap.org/api/0.6/map?bbox=-71.0805,42.3475,-71.072,42.3515) saved as `park-source.osm`. The derived portions of [district.txt](district.txt) are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).

For another park inside the district, include an OSM XML extract covering its complete ways and multipolygon members when regenerating. The compiler reads park, common, garden and grass tags, removes mapped hard surfaces and buffers footways using tagged widths or the district defaults. Unclassified park interiors are inferred grass. The optional park plan refines lawn, path, deck and fountain shapes inside its footprint. Urban and waterfront paths share a width reader. Closed pedestrian areas retain their outlines. Centerlines use the full OSM width in metres or twice the configured half-width when no usable width is tagged. The Mall uses mapped walks and a 7.6 m continuation across extract gaps, inferred from nearby ways such as [806672143](https://www.openstreetmap.org/way/806672143). The waterfront uses a separate shore layer for bank planting. Public park, common and recreation ground boundaries, the planned square and the Mall corridor qualify for park furniture. Ordinary grass and unclassified sidewalk space do not. The renderer places additional trees, benches and planters procedurally. Their locations are illustrative.

## Local surface maps

These tileable materials are CC0 under the [Poly Haven license](https://polyhaven.com/en/license) and [ambientCG license](https://docs.ambientcg.com/license/). Each set in `public/materials/` uses the provider's 1K JPG color, OpenGL normal and roughness maps. The color WebP is sRGB. The linear `-nr.webp` packs normal X and Y in red and green and roughness in blue. The shader uses the XY components as tangent slopes and normalizes after scaling. No models or environment captures are imported.

| Source                                                         | Coverage and use                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [asphalt_01](https://polyhaven.com/a/asphalt_01)               | 2.08 m road repeat, 1.52 m park paths, smaller aggregate as paving and curb grain |
| [concrete_pavement](https://polyhaven.com/a/concrete_pavement) | 1.8 m source, scaled to 3.4 m for wider sidewalk panels and bridge decks          |
| [brick_wall_02](https://polyhaven.com/a/brick_wall_02)         | 2 m source, 1.56 m facade repeat to fit roughly 24 brick courses                  |
| [weathered_planks](https://polyhaven.com/a/weathered_planks)   | 2 m along and across timber dock boards                                           |
| [Grass001](https://ambientcg.com/view?id=Grass001)             | 2 m inferred lawn repeat beneath instanced grass                                  |
