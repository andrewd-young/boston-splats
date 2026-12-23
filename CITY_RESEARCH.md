# Boston at walking height

A companion to [the visual plan](VISUAL_PLAN.md). This is a research note. No external assets, code or datasets have been added to the viewer.

**Can someone familiar with Boston recognize an ordinary block with the signs hidden, turn a corner and find the entrance they expected?** That is a useful milestone before expanding the map or adding moving people and cars.

## What to keep and where to intervene

The saved survey frames already distinguish Newbury's shops, Marlborough's stoops, Hemenway's deep bays and the wider intersection on Mass Ave. What stands out to me is the evenness _within_ a view. Look at the long uninterrupted pavement beside the Mass Ave windows, the succession of similar dark panes on Hemenway and the repetition of tree openings on Marlborough. These observations come from earlier captures in target/survey. Recheck them against the current build before editing.

There are three different scales of regularity. Keep them separate.

- **A block shares a history.** The [Back Bay Architectural Commission](https://content.boston.gov/sites/default/files/file/2025/01/Back%20Bay%20UDATED%20Guidelines%20for%20the%20Residential%20District_tcm3-13458.pdf) describes how common setbacks, cornices and projecting bays unify a street. Group contiguous, compatible buildings by frontage direction, era, height and use. Let them share a cornice datum and bay proportions. Stop at a gap, corner, later insertion or real change in height.
- **A building has an identity.** A converted house can keep the same roof and upper windows as its neighbors while gaining a basement shop, a second stair and a patched entrance. A purpose-built apartment block can have one recessed shared lobby across many bays. Choose the entrance and vertical divisions once per building. Carry them around the corner and through changes of detail.
- **A repair has a cause.** A widened door interrupts the plinth and leaves an infill strip. A replacement sidewalk panel terminates at a joint. A downspout suggests runoff, dark mortar and a splash zone. Generate those related details together. Keep large areas quiet.

The current [elevation planner](src/generation/architecture.ts) already joins compatible fragments within one ID. Some facade choices then depend on a hash of that ID. The [frontage builder](src/buildings/frontage.ts) uses a neighborhood probability for mansards. These are good fallbacks. The highest leverage change is to supply evidence before those decisions.

## What the public records actually contain

I sampled the City of Boston's [sidewalk polygons](https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/0), [ramps](https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/3), [streetlights](https://gisportal.boston.gov/arcgis/rest/services/Infrastructure/OpenData/MapServer/11) and [FY25 assessment parcel join](https://gisportal.boston.gov/arcgis/rest/services/Assessing/ASG_PROPERTY_ASSESSMENT_PARCEL_JOIN_FY25/FeatureServer/0). These are small intersecting samples, not a citywide coverage estimate.

| Sample          | Sidewalks | Ramps | Light records | Assessment rows | Distinct parcel shapes | Shapes with roof evidence |
| --------------- | --------: | ----: | ------------: | --------------: | ---------------------: | ------------------------: |
| Back Bay        |        45 |    45 |           123 |             770 |                    131 |                        59 |
| East Fenway     |        44 |    28 |           147 |             364 |                     96 |                        35 |
| Copley vicinity |        44 |    71 |           135 |             387 |                     43 |                         8 |

The Back Bay sample contained 400 assessment rows marked mansard. Grouping identical geometry left just 32 shapes with that label. In the Fenway sample all 35 shapes with a known roof were flat. **Do not use raw record frequencies as building probabilities.** Condo units repeat the same land. Even after grouping, a parcel can contain several buildings or only part of one. A roof label may describe the main building alone.

Of 133 sidewalk polygons, 128 reported vertical granite curbs and 28 had space-only material fields. Many inspection timestamps were from 2014–15. Use these records to identify likely edges and exceptions. Check units, code meanings, recent reconstruction and lateral offsets before driving geometry. Counts alone say nothing about alignment.

<details>
<summary>Reproduce the sample</summary>

Append /query to each linked service layer. Use geometryType=esriGeometryEnvelope, inSR=4326, spatialRel=esriSpatialRelIntersects and f=json. Set geometry to west, south, east, north in table order.

```text
-71.082,42.349,-71.079,42.352
-71.088,42.342,-71.085,42.345
-71.078,42.348,-71.075,42.351
```

Request material, swk_width, curb_type and new_insp_d for sidewalks, ramp_id for ramps and objectid for lights. For assessments request YR_BUILT, LU, EXT_FNISHED and ROOF_STRUCTURE with returnGeometry=true, outSR=26986 and geometryPrecision=2. Normalize field name case. Group identical returned geometry JSON within each box, count each non-null roof label once per group and check exceededTransferLimit. No sample hit the limit. Ring ordering can still split equivalent shapes. For production, check parcel identifiers, normalize rings and inspect ambiguous overlaps. Never ship personal assessment fields.

</details>

## Make the smallest useful structural change

1. **During compilation**, join the existing roof and street IDs to candidate parcels and street edges in local metres. Keep source, date, match method, conflicting values and rejection reason in an offline audit. Start with roof form alone. Reject ambiguous matches and any mismatch with a verified landmark. Show the runner-up match so bad joins are easy to spot.
2. **During district generation**, pass only accepted optional values through the existing [district reader](src/generation/district.ts). Resolve each field separately. Keep explicit local corrections first, then reliable observations, then compatible neighbors, then the existing seeded default. Missing evidence must reproduce the previous result. A known flat roof must survive as an explicit value.
3. **Before splitting work across tiles**, decide the roof, floor bands, primary entrance and approach in the existing frontage plan. Extend it one decision at a time. [Street placement](src/generation/streets.ts) already uses facing shops. Let it also reserve the actual approach polygon before parking, tree pits and equipment. Use the same reservation for walking tests and eventually as a trip destination.
4. **At render time**, keep the [tile owner](src/render/tiles.ts), shared materials, near and far batches and [distance transition](src/render/lod.ts). Both builders read the same decisions. Preserve the roof silhouette, opening location and major recesses at distance. Spend close geometry on thin highlights and parallax at sill noses, granite returns, door reveals and tread edges. Use a narrow chamfer on exposed edges in the existing batch. Check grazing light before adding more triangles.

A developer-only lookup by building or street ID in the existing audit should answer which evidence won, where the door landed, why a fixture was rejected and which tile owns it. This is more useful for correcting repeated mistakes than another public control.

## Open projects worth studying

| Reference                                                                                                                                                                                                                                                 | Technique to try here                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [A/B Street map model](https://a-b-street.github.io/docs/tech/map/details.html) and [osm2streets](https://github.com/a-b-street/osm2streets)                                                                                                              | Model a building's connection to the sidewalk and the crossing between two sidewalk ends. Check that a path stays on the right level and avoids barriers. Use Boston's mapped ramps to test inferred corners. A complete traffic simulator can wait. |
| [Streets GL](https://github.com/StrandedKitty/streets-gl) and [OSM2World object viewer](https://www.osm2world.org/docs/mapping/)                                                                                                                          | Study how building parts survive procedural generation. Preview one difficult OSM object with changed tags to separate missing input from a bad interpretation. Check upper wings and courtyards before selecting a single clipped exterior.         |
| [Müller et al., Procedural Modeling of Buildings](https://www.peterwonka.net/Publications/pdfs/2006.SG.Mueller.ProceduralModelingOfBuildings.final.pdf#page=1) and [an open grammar implementation](https://github.com/santipaprika/procedural-buildings) | Split mass into base, repeated floors and crown, then bays and openings. Test clearance against neighboring geometry. Implement a few typed functions in the existing planner. A grammar language would add little at this scale.                    |
| [NASA 3D Tiles Renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS)                                                                                                                                                                                 | Study byte limits and graceful fallback to coarse detail. If streaming hitches show up, prioritize projected silhouette error and visible entrances within the current tile system.                                                                  |
| [Takram clouds](https://github.com/takram-design-engineering/three-geospatial/blob/main/packages/clouds/README.md)                                                                                                                                        | Study how cloud cover influences direct light. Start with a slow, broad change in sunlight consistent with the visible sky, water and reflection updates. Test for stale bright reflections before considering volumetric clouds.                    |

## Other investments in order

**Ground shape.** The shared [grade](src/generation/geography.ts) depends only on one axis and clamps to ±0.36 m. Park relief and decks add local variation. Compare the [MassGIS lidar terrain](https://www.mass.gov/info-details/massgis-data-lidar-terrain-data) with the [Boston 3D model](https://www.bostonplans.org/3d-data-maps/3d-smart-model/3d-data-download) and [15 cm aerial imagery](https://www.mass.gov/info-details/massgis-data-2023-aerial-imagery). Start with a diagnostic profile across a sloping street and a bridge approach. Confirm datums, acquisition dates and units. Fit smooth longitudinal grades tied at intersections, then crossfall and gutter profiles. Keep decks separate from bare earth. Migrate walking, foundations, roots, shadows and geometry together. A raw elevation texture under existing flat lots would open gaps.

**Street life without actors.** Give a shop one persistent state that controls blinds, display lighting, hours sign and interior depth. Give apartments a few related rooms per floor. Keep them stable across reloads. Add optional sound after a user gesture with one [Three.js listener](https://threejs.org/docs/pages/AudioListener.html) and a small pool of [positional sources](https://threejs.org/docs/pages/PositionalAudio.html). Test the transition from broad avenue noise to a sheltered alley with a localized exhaust fan and footsteps changing from brick to stone. Use building occlusion and distance. Avoid loops implying a visible crowd or passing train.

**Canopy and light.** Compare existing tree positions with canopy gaps in overhead imagery. Preserve individual trunks, asymmetric crowns reaching toward light and groups sharing shelter. Judge the changing pools of shade on a moving walk. The existing skylight grid and shared wind are good places to connect these effects. Keep distant motion subtle.

Treat external material as research until individual reuse and browser distribution terms have been checked. Record adopted inputs and conversions in [the source ledger](data/SOURCES.md).

## First experiment and stopping rule

Use [the existing survey](tests/views.json) to compare Marlborough with Hemenway. Pick one continuous run on each and manually label roof silhouettes, bay projections and entrance positions from independent references before inspecting generated choices. Include a corner, a missing record and a multi-unit parcel. Use Newbury as a holdout. Keep the camera, season, time, seed and resolution fixed.

- Run the parcel join in audit mode. Report correct, incorrect, ambiguous and unmatched choices against those labels. Compare with the existing seed. If it does not improve the result, leave geometry alone and investigate the join.
- Enable only verified roof changes first. Check across the street, at an oblique angle and walking through the detail transition in both directions. Assert identical choices after tile reload and unchanged output for missing evidence.
- Next test a single complete route from a shop threshold past a tree pit to a ramp and across the street. Check clear width, support height and whether the opposite landing actually connects. Repeat on a divided avenue.
- Compare production frame times at the median and 95th percentile, worst tile arrival, draw calls and resident geometry. Count the entire frame across passes using [Three.js renderer statistics](https://threejs.org/docs/pages/WebGLRenderer) with manual resets. Keep an improvement only if the route reads better in motion without a repeatable pacing regression.
