# Boston Unbuilt visual fidelity plan

> Implementation constraint added after the original proposal. Use original work or individually verified permissive licenses allowing commercial use, modification and redistribution. The resource list below records the proposal only. Preserve walking performance and compare matched views before adopting changes.

## 1. Global illumination and contact shadows

Visual impact: 10/10 · Engineering effort: High

This would be my highest priority. There is still too much uniformity in shaded areas, particularly underneath architectural features and along building foundations.

- Screen-space ambient occlusion using GTAO or a similarly efficient implementation.
- Approximate indirect lighting from nearby brick, pavement and foliage.
- Stronger occlusion beneath window ledges, cornices, vehicles and stoops.
- Soft contact shadows where objects meet the ground.
- Directional skylight occlusion based on surrounding building geometry.
- Variable shadow softness based on distance from the casting object.

The existing geographic data gives us an interesting opportunity to approximate indirect lighting offline or during tile generation.

I'd investigate Three.js GTAOPass, N8AO, and baked irradiance probes here.

## 2. Completely overhaul building materials

Visual impact: 10/10 · Engineering effort: Medium-high

The buildings occupy an enormous percentage of almost every frame. Improving them has a massive cumulative benefit.

Right now, many surfaces are too clean, consistent and evenly colored.

I'd build a layered material system that supports:

- Multiple authentic varieties of Boston red brick and brownstone.
- Recessed mortar with convincing depth at grazing angles.
- Individual brick color, roughness and irregularity.
- Water runoff beneath windows and rooflines.
- Efflorescence, mineral deposits and discoloration.
- Darkened foundations and splashback near sidewalks.
- Occasional replacement bricks and repaired masonry.
- Subtle differences in building maintenance and age.

We could use Poly Haven, ambientCG and procedural material masks, with stochastic texture sampling to eliminate obvious repetition.

Every building should have its own material history.

### Priorities from the Huntington Avenue sidewalk

1. Restore missing street edges first. The divided street generator now fits lighting, tree pits and furniture independently of parking. Check the station from both crossings and after dusk.
2. Give adjoining buildings distinct maintenance histories. Tie runoff to sill ends, coping joints and drains. Reserve chalky salts for damp mortar close to grade. Existing splashback, shelter shading and streaks cover only part of this.
3. Add a Boston brownstone scan with a fine sandstone grain and matching height and roughness. Current stone uses procedural joints over concrete grain. The three brick scans already carry color variation, roughness and close-range parallax. Repaired patches need to match the actual courses of each scan.
4. For the next street pass, prioritize pale granite curbs, segmented concrete, utility covers, worn paint and patched asphalt. Keep the platform warning strip separate from road paint. The tracks already use scanned ballast, timber and metal.

### Material coverage after the first masonry pass

Across the combined district’s 22,649 frontage segments, the share of triangle area using the plain finish fell from 36.4% to 4.6% at close range and from 16.4% to 11.4% at distance. The baseline is `4a82067`. To repeat the count, build each `map.facades` wall with `frontage` at each detail level. Sum triangle areas in the opaque batch where the first vertex’s packed finish modulo 64 is zero and divide by total triangle area. This includes concealed faces and excludes separate glass batches, instanced props, roofs and landmarks. A named finish may still be procedural.

| Surface              | Current treatment and remaining work                                                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Walls and trim       | Three brick scans, mineral grain, recessed stone joints and sill runoff. The plain backing on glass buildings and generic flat roof caps remain candidates for inspection.                                         |
| Windows and towers   | Reflections, procedural pane patterns and separate shop glazing. Check Facade018A/B against upper-floor spacing before using either. Keep modeled street-level openings.                                           |
| Sidewalks and plazas | PavingStones122 on brick walks. Panel concrete and large plaza pavers still share the slab scan. Check PavingStones126A against new construction. Locate matching streets before assigning PavingStones131 or 149. |
| Roads                | The asphalt scan, repairs and cracks already perturb normals. Compare Road015A/C by pavement age. Keep mapped marking geometry and test RoadLines019A/C and 020C for wear.                                         |
| Parks                | Grass, sand and leaf litter have normal maps. Compare Ground085 on exposed paths and Ground082S at tree bases. Bark still uses procedural color.                                                                   |
| Other finishes       | Painted wood, fabric, shingles, metal and rubber use procedural detail or reflections. Check painted storefront wood at arm’s length first. Signs and plates use an atlas.                                         |

See [local materials and reference photos](data/SOURCES.md#local-surface-maps) for imported assets and scales.

## 3. Realistic windows, interiors and reflections

Visual impact: 10/10 · Engineering effort: High

This is probably the most immediately recognizable weakness in the current architecture.

Windows provide an enormous amount of information about whether a building feels real.

- Interior mapping using room cubemaps or parallax-corrected room atlases.
- Curtains, blinds, furniture silhouettes and partially open windows.
- Different interior depths and layouts.
- Slightly imperfect glass normals.
- Reflections that account for the actual position of surrounding buildings.
- Different glazing types for historic residences, storefronts and modern towers.
- Detailed storefront interiors with real merchandise and shelving.

We can keep the viewer alone while still making the city feel inhabited.

I'd look into the interior mapping techniques used in open-world games, particularly rendering rooms behind thousands of windows without actually modeling every room.

## 4. Atmospheric rendering and photographic camera simulation

See the [weather, light and vegetation implementation plan](WEATHER_PLAN.md) for sequencing, performance limits and walking tests.

Visual impact: 9/10 · Engineering effort: Medium

The current scene still has a distinctly computer-generated clarity.

I'd push the rendering toward something that looks like footage from a real camera.

- Physically based atmospheric scattering.
- Distance-dependent aerial perspective.
- Subtle humidity and summer haze.
- More realistic cloud coverage and directional sky illumination.
- Improved exposure adaptation when walking between sunlight and shade.
- Filmic highlight roll-off.
- Very subtle lens distortion, bloom and sensor grain.
- Better temporal antialiasing to stabilize distant architectural details and foliage.

I would be particularly careful with postprocessing. Heavy bloom, chromatic aberration and artificial depth of field could easily make the project look worse.

The target should be a well-exposed photograph taken on a normal afternoon in Boston.

## 5. Street-level clutter and environmental storytelling

Visual impact: 9/10 · Engineering effort: Medium

Real streets are incredibly information-dense. Our streets still have stretches that feel freshly constructed and meticulously maintained.

I'd populate the world with hundreds of small, contextually placed details.

| Location              | Details                                                               |
| --------------------- | --------------------------------------------------------------------- |
| Sidewalks             | Fallen leaves, gum, cigarette butts, small cracks, discarded receipts |
| Curbs                 | Storm drains, accumulated dirt, weeds, chipped granite, sediment      |
| Roads                 | Manhole covers, utility markings, tar repairs, faded paint, tire wear |
| Residential entrances | Mailboxes, address plaques, intercoms, packages, flowerpots           |
| Commercial entrances  | Sandwich boards, menus, decals, delivery stickers, outdoor seating    |
| Alleys                | Dumpsters, recycling bins, exposed pipes, utility meters, conduits    |
| Buildings             | Security cameras, vents, downspouts, electrical boxes, AC units       |
| Street infrastructure | Sticker-covered poles, bollards, parking signs, newspaper boxes       |

This is an area where Gaussian splats could be particularly effective for irregular organic debris, accumulated leaves, dirt and small vegetation.

Most of these details should be instanced, decal-based or baked into existing material layers.

## 6. Ground geometry, curbs and surface transitions

Visual impact: 9/10 · Engineering effort: Medium-high

The pavement pass we just completed improved surface shading, but there is considerably more we can accomplish geometrically.

Real Boston sidewalks are wonderfully imperfect.

- Individually displaced concrete slabs.
- Uneven brick sidewalks with subtle settlement.
- Tree roots lifting adjacent pavement.
- Chipped and rounded granite curbs.
- Actual curb cuts and tactile warning surfaces.
- Asphalt sinking around utility covers.
- Sloped gutters and road crowns.
- Patched trenches from previous utility work.
- Grass and dirt growing into pavement boundaries.
- Small depressions capable of collecting rainwater.

I'd introduce a shared, deterministic surface-height field that feeds nearby geometry, shading, placement and walking elevation.

This would let us create genuinely uneven terrain while keeping objects grounded.

## 7. Botanical diversity and vegetation realism

Visual impact: 8.5/10 · Engineering effort: Medium-high

I would absolutely preserve the existing tree renderer. It's one of the most successful parts of the project.

The next step is to make the vegetation feel botanically diverse.

- Distinct London plane, honey locust, maple, elm, oak and ornamental tree families.
- Species-specific branching patterns and bark.
- Different leaf silhouettes, clusters and translucency.
- Light transmission through leaves.
- Younger trees with support stakes.
- Pruning around buildings, streetlights and overhead infrastructure.
- Dead branches, exposed roots and irregular canopy gaps.
- Ivy, climbing plants and vegetation growing through fences.
- More diverse residential gardens and understory vegetation.

I'd also investigate whether the existing Boston tree inventory contains usable species information that we're currently discarding during compilation.

There may be an opportunity to reproduce the actual botanical character of individual streets.

## 8. Architectural microgeometry and construction details

Visual impact: 9/10 · Engineering effort: High

A lot of the buildings have approximately correct large-scale geometry, but real buildings have many more layers of construction.

Particularly in Back Bay, I would focus on:

- Deeply recessed window openings.
- Double-hung sash windows with physically modeled frames.
- Stone lintels and keystones.
- Ornamental cornices and dentil molding.
- Brick arches above windows.
- Cast-iron railings with authentic patterns.
- Brownstone stair treads with worn edges.
- Basement light wells.
- Copper flashing and weathered roof trim.
- Detailed dormers, chimneys and rooftop mechanical equipment.
- Fire escapes and rear balconies.

I'd create a reusable architectural component library with multiple historical styles that the existing frontage generator can assemble.

This is also where I would selectively introduce SDF-based or offline-generated geometry for particularly intricate ornamental components.

## 9. A curated library of high-quality real-world assets

Visual impact: 8.5/10 · Engineering effort: Medium

We've been doing a tremendous amount of procedural modeling. I think we should become much more selective about which objects we build ourselves.

Some things are simply better suited to existing professionally modeled or scanned assets.

I'd investigate the following resources.

| Resource            | Potential applications                                  |
| ------------------- | ------------------------------------------------------- |
| Poly Haven          | Photogrammetry, materials, HDRIs, props                 |
| ambientCG           | PBR surfaces, imperfections, ground materials           |
| BlenderKit          | Architectural components and everyday objects           |
| Quaternius          | Optimized base meshes for further refinement            |
| OpenGameArt         | Reusable props and material resources                   |
| Gaussian-Splat-Lite | Organic details and scanned objects                     |
| Meshoptimizer       | Geometry compression, simplification and LOD generation |

Every asset would need individual licensing and performance review.

I'd build an offline import pipeline that handles mesh simplification, texture compression, material normalization, automatic LOD generation and instancing.

Cars, bicycles, motorcycles, fire hydrants, trash cans and outdoor furniture would all benefit.

## 10. Weather, moisture and environmental variation

Visual impact: 9/10 · Engineering effort: High

Once the underlying materials and lighting are convincing, weather could dramatically increase the project's visual ceiling.

Imagine walking down Commonwealth Avenue at 5:30 PM shortly after a summer thunderstorm.

- Damp asphalt with spatially varying roughness.
- Puddles reflecting buildings and trees.
- Wet brick and darkened brownstone.
- Water collecting in gutters.
- Rain streaks on glass.
- Wind moving through tree canopies at different intensities.
- Passing cloud shadows.
- Light mist and atmospheric scattering.

The current fixed summer setting is a good foundation. I'd get one completely convincing dry afternoon working before introducing weather presets.

## How I'd prioritize implementation

| Priority | System                                   | Visual impact | Runtime cost potential |
| -------- | ---------------------------------------- | ------------- | ---------------------- |
| 1        | Global illumination and occlusion        | 10/10         | Medium–high            |
| 2        | Building materials and weathering        | 10/10         | Low–medium             |
| 3        | Windows, interiors and reflections       | 10/10         | Medium                 |
| 4        | Atmospheric rendering and camera         | 9/10          | Medium                 |
| 5        | Street clutter and environmental details | 9/10          | Low                    |
| 6        | Ground geometry and transitions          | 9/10          | Low–medium             |
| 7        | Botanical diversity                      | 8.5/10        | Low–medium             |
| 8        | Architectural microgeometry              | 9/10          | Medium                 |
| 9        | High-quality asset library               | 8.5/10        | Variable               |
| 10       | Weather and moisture                     | 9/10          | Medium–high            |

These are my engineering estimates based on the existing renderer, rather than benchmarked costs.

## What I would do next

I'd organize the next development milestone around making one block of Newbury Street genuinely photorealistic, while implementing every improvement through shared systems that benefit the entire city.

I'd establish five permanent visual reference positions:

- Newbury Street at sidewalk height.
- A residential block of Commonwealth Avenue.
- A narrow Back Bay service alley.
- Hemenway Street in Fenway.
- The Esplanade overlooking the Charles.

For each position, we'd collect real photographic references and compare them against the simulation at consistent camera positions, lighting and focal lengths. We'd track frame times and GPU memory alongside visual improvements.

I'd then tackle the work in three passes.

### Pass 1 — Light and materials

Global illumination approximations, ambient occlusion, masonry, glass, reflections, atmospheric scattering and exposure.

### Pass 2 — Physical detail

Architectural components, pavement displacement, street furniture, clutter, vegetation and improved vehicle interiors.

### Pass 3 — Environmental realism

Weather, moisture, wind, cloud shadows, temporal stability and final photographic calibration.

I would hold off on any further geographic expansion during these passes.

I also wouldn't abandon Three.js, switch rendering engines or attempt to raymarch the entire city. The existing architecture gives us a good foundation for a hybrid renderer, and there is still an enormous amount of visual improvement available through better materials, lighting, geometry and asset selection.

My immediate recommendation is to start with a serious lighting, building material and window overhaul. Those three systems affect practically every pixel of the city, and I think they would produce the largest generational leap in realism since the Three.js migration.
