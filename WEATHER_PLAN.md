# Weather, light and vegetation at walking height

**Next session — [3. Add local volumetric light](#3-add-local-volumetric-light).** Phases 1, 1.5, 2 and [2.5A–B](PERFORMANCE_1080P.md) are implemented. Begin with sunlight and use the existing analytic haze as the comparison. Check the provisional 1 ms GPU budget against the 1080p measurements. Dense views still have little headroom.

Start with a summer afternoon on the Esplanade. A cloud crosses the sun. The bright strip on the river narrows, the path cools in shade and a gust passes through the grass into the crowns. Back on Newbury, the same sky is visible in a shop window. This is the first release target. Keep the current map, solitary walk and manually selected time of day.

Build on Three.js and WebGL2. The cloud and fog work can use fragment shaders and render targets. A renderer migration would also touch every custom material, reflection and shadow pass. Revisit compute only if measurements identify a specific bottleneck. Treat rain, snow and Gaussian vegetation as separate decisions after the summer scene works.

## 0. Establish the comparison

Use the [existing survey cameras](tests/views.json) for street regressions. Add repeatable development captures for the following walks, recording position, heading, pitch, weather seed, elapsed simulation time and clock. Keep controls out of the public UI. Use the [Boston references](data/SOURCES.md) for street shade, the lagoon edge and planting density.

| Walk                                                          | What to look for                                                                                                                  |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Esplanade dock to lagoon path, 16:55                          | Pan from sky down to reflected sky. Follow a shadow across water and grass. Turn back across a patch boundary.                    |
| Newbury at Dartmouth, 16:55                                   | Walk from the shaded sidewalk across the street. Look past cornices and poles into the sun. Check glass and readable storefronts. |
| Commonwealth Avenue Mall, low sun, then 22:00                 | Walk through gaps in the canopy. Look for moving shafts, crisp trunks and stable lamps when the sun sets.                         |
| Fens near the Temple Bell, then Mission Hill at Sweeney Field | Check wet margins against clipped grass, sloping ground, the raised deck and stairs. Verify the same rules outside Back Bay.      |

Run clear, scattered and overcast with the same camera path. Include a stationary hold, a quick turn, a map jump, a resize and scrubbing through sunset and midnight. Capture baseline frames and timings before implementation.

**Provisional performance gate.** At 1920 × 1080 on a recorded browser and GPU, warm each route and repeat a 30-second walk three times. Compare median and p95 frame intervals, frames over 33 ms, draw calls, live target bytes and GPU pass times where timer queries work. Record streaming and reflection spikes separately. Initially allow 1.5 ms for clouds and their shadows, 1 ms for fog and 0.5 ms for added vegetation work per frame. These are design limits, not measured headroom. Keep a baseline 60 Hz route within 16.7 ms p95 where it already meets that target. On slower hardware cap p95 regression at 10%. Cut samples or update rate first. Skip an effect if it cannot fit. Check that repeated jumps settle at a stable memory footprint.

## 1. Give the scene one wind field

- In [main.ts](src/main.ts) advance one weather state before tile animation, grass, lights, crowns and reflections. Store a seed, simulation seconds, wind in local X/Z metres per second, accumulated displacement, coverage and haze density. Integrate velocity so a direction change cannot teleport clouds. Pause elapsed weather time with the map open. Keep solar time independent so the time slider changes lighting without reseeding the sky.
- Reuse [windField](src/render/wind.ts) as a shared, repeating, linearly filtered data texture. Add one GLSL helper for broad gusts at world coordinates plus finer turbulence. Grass and [river ripples](src/shaders/river.glsl) now sample that field. Preserve shoreline damping, blade root weights and the existing footstep response.
- [Tree animation](src/vegetation/trees.ts) uses each tree’s stable root. Use slow crown sway, smaller delayed twig motion and fast leaf flutter. Keep trunk bases fixed. Share deformation between [visible leaves and coverage](src/vegetation/leaves.ts), expand bounds for peak bend and attenuate fine motion with projected size. Leave distant silhouettes stable.
- Test the same world point on opposite sides of a tile boundary, after eviction and with reordered sites. In a frozen gust, compare the crown and its pavement shadow. In motion, a wave should reach neighboring plants in sequence. Let cloud altitude change drift speed independently of ground turbulence.

## 1.5. Extend gusts to gardens, riverbanks and woodland

Use the existing instanced foliage material and shared wind field. [Plant designs](src/vegetation/garden.ts) assign flexibility and delay by growth habit. Each stalk and its seed head or flowers share a phase. [Vertex deformation](src/shaders/garden.glsl) accounts for instance rotation and scale, adjusts normals, then leaves the existing footstep response in place. Keep clipped hedges restrained and reserve curved stalks for tall rushes. Fade leaf flutter over 15–35 m and whole-plant sway over 35–60 m.

For profiling, compare the same poses with the original and animated material. Alternate their order and time repeated plant draws with WebGL2 disjoint timer queries, discarding disjoint samples. Also walk the Kelleher beds, Esplanade reeds, McLaughlin woodland and Mission Hill hedges with matched movement steps. Report the median and p95 frame intervals alongside the shader results. The proposed 0.3 ms GPU allowance is a target. Include the geometry cost separately and keep the test harness out of the public scene.

## 2. Build clouds that change the light

### 2a. Establish the clear sky

The earlier sky extracted static clouds from a local panorama. The [current sky](src/shaders/sky.frag.glsl) uses [atmospheric scattering](src/render/atmosphere.ts) and [volumetric clouds](src/render/clouds.ts). Separate clear air, sun disk and cloud extinction first. Use [Bruneton and Neyret](https://onlinelibrary.wiley.com/doi/pdf/10.1111/j.1467-8659.2008.01245.x) for the scattering model and [Hillaire](https://onlinelibrary.wiley.com/doi/abs/10.1111/cgf.14050) for a compact lookup approach. Start with transmittance by altitude and zenith angle, then a sky-view texture updated when solar angle or air parameters change. Use the existing dusk and night palette through the transition. Derive the hemisphere terms in [lighting.ts](src/render/lighting.ts) from the same air model. Keep exposure fixed for comparison before re-enabling adaptation.

### 2b. Make a single moving summer cloud layer

Follow [Schneider and Vos](https://www.guerrilla-games.com/read/the-real-time-volumetric-cloudscapes-of-horizon-zero-dawn). Generate a seeded 2D coverage map and a small tileable 3D base noise volume once. Shape density with a vertical profile, then erode occupied regions with finer noise. Start with a base around 1.2 km and tops around 2.5 km as art parameters. Intersect rays with the layer independently of the city camera's far plane. Limit grazing paths and fade into distant air.

The renderer caches a 2048 × 512 hemisphere and uses 30 to 52 view samples, with four short sun samples only in occupied regions. Accumulate linear scattered light and Beer–Lambert transmission front to back. Stop when transmission is negligible. Combine as `cloudLight + transmission × clearSky`, including the sun disk exactly once. Check silver edges, darker bases, horizon seams and the absence of glowing clouds at night. Use [Nubis³](https://www.guerrilla-games.com/read/nubis-cubed) for later acceleration experiments. [Hart's sphere tracing](https://experts.illinois.edu/en/publications/sphere-tracing-a-geometric-method-for-the-antialiased-ray-tracing/) needs a conservative distance bound. Raw noise density cannot safely determine a skip distance.

### 2c. Connect the sky to the street

- Generate a low-resolution world-aligned solar transmission map from the same density and wind displacement. Project along the sun from each receiver's height, soften distant edges and fade near the horizon. Modulate direct sunlight on buildings, trees, grass, water highlights and fog. Reduce sharp shadows under heavy cover. Keep diffuse sky fill separate. Cloud movement must leave the static building shadow cache valid.
- Render a reusable directional sky texture before [reflections](src/render/reflections.ts). Sample it in the scene sky, water mirror and street cube without marching again per face. Freeze one sky snapshot across a six-face update. Add a rate-limited refresh for changing weather while stationary, since the cube also feeds the exposure meter. Check seams and brightness pumping. Keep the directional texture current on clock changes.
- Start spatially filtered. If sampling crawls, store cloud radiance, transmission and representative cloud distance for wind-aware reprojection. Reject invalid history on jumps, rapid lighting changes, resize and long stalls. Check [resolve](src/shaders/resolve.glsl) for double accumulation on sky pixels. Avoid using building depth to track clouds.

**Ship check.** A passing cloud dims the pavement and river highlight together while shaded brick stays readable. Compare against clear sky at identical exposure. Retire the panorama and update its [source entry](data/SOURCES.md) only after the low-cost sky works without it and all uses have been checked.

## 3. Add local volumetric light

Adapt [Nikita Krupitskas's walkthrough](https://gpu.krupitskas.com/volumetric-fog/) to the current depth convention. Start with sunlight alone. The intended everyday effect is slight depth separation across the street. Reserve obvious shafts for humid, backlit gaps.

1. In [presentation.ts](src/render/presentation.ts), use resolved scene depth after the main render. Run a separate reduced-resolution fullscreen march before the display pass. Reconstruct metric rays with the existing inverse projection. Stop at the nearest surface or the local fog limit. For sky rays integrate only the local segment.
2. Start with 12 jittered samples at half width and height. Integrate density, forward scattering, sky fill and sun visibility. Sample the existing directional shadow and canopy transmission at each point, then apply cloud transmission. The [shadow camera](src/render/sun.ts) spans 84 m across. Fade occlusion near its projected bounds and avoid extending shafts beyond valid coverage.
3. Store RGB in-scattering and scalar transmission. Apply separable depth-aware blur and bilateral upsampling against full-resolution depth. In [display.glsl](src/shaders/display.glsl) combine `fogLight + transmission × sceneColor` before exposure and tone mapping. Replace the overlapping analytic haze interval. Apply distant aerial perspective only beyond it, accounting for the air already included in the sky. Preserve the existing inexpensive haze when the pass is disabled.
4. Inspect poles, branches, roof edges and thin glass while strafing. Check for bright leaks, smeared silhouettes and grain while still. Verify zero density is an identity operation and that a wall blocks shafts. Add temporal filtering only if spatial filtering fails. Try a few nearby lamp volumes later, with explicit wall occlusion and a separate timing check.

## 4. Decide where Gaussian vegetation earns its cost

[Storm Meadow](https://www.reddit.com/r/threejs/comments/1yrjp7g/storm_meadow_an_interactive_3dgs_scene_i_built/) demonstrates procedural splats animated with shader modifiers. Its three million splats describe the entire scene. Size Boston's experiment by visible coverage and overdraw. Compare [Gaussian-Splat-Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite) against the improved mesh baseline in an isolated test before taking a dependency.

| Trial                | Generate from existing data                                                                                                                                          | Retain                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Fens meadow first    | Oriented, tapered clusters from the same accepted [grass patch](src/vegetation/grass.ts) roots, seed, ground height and mowing mask. Replace a middle-distance band. | Near blades, footstep bending, path exclusions and distant ground cover.                  |
| Mall crowns second   | Flattened ellipsoids along twig fans from the same [planned tree](src/generation/trees.ts). Replace a subset of interior leaf clusters at medium range.              | Branches, near folded leaves, sky gaps, existing crown shadow coverage and distant cards. |
| Airborne detail last | Sparse seeds from exposed meadow patches moving with the gust field.                                                                                                 | Clear sight lines and a strict projected-area cap. Skip if they read as noise.            |

Keep base transforms immutable. Deform centers and axes together on the GPU around anchored roots. Use stable ranked subsets and projected-size transitions with hysteresis. Avoid drawing two full layers. Grass buffers follow patch eviction. Tree buffers follow [tile disposal](src/render/tiles.ts). Share noise and materials across owners.

Test depth against fences, transparent windows and the river. Check sorting as the camera turns and overlapping clusters move. Compare premultiplied blending against the existing coverage approach, including how depth-based fog treats translucent edges. Measure sorting, uploads, fill cost and memory on a dense walk. **Accept grass and trees independently** only if they reduce shimmer or improve depth and motion at the same budget without darkening crowns or losing parallax. Keep the shared gust improvements even if both trials fail. Remove rejected prototypes.

## 5. Follow-up work driven by the captures

- If tree transitions dominate, compare [tree impostors](https://gpu.krupitskas.com/impostors/) against current distant cards using matching crown silhouettes. If hidden draws dominate, test [culling](https://gpu.krupitskas.com/culling/) by projected size and frustum before considering a depth pyramid. If grazing surfaces look flat, use [surface detail](https://gpu.krupitskas.com/surface-detail/) to compare filtered normals and parallax on paving against a geometry reference.
- For rain, link coverage, falling streaks, shelter under roofs and bridges, wet roughness and water impacts to one intensity. Verify dry interiors and gradual drying. For snow, first resolve winter foliage, accumulation on upward surfaces and walkable grade. Keep seasonal changes outside the summer release.

## Verification and handoff

Add deterministic tests for wind continuity, zero coverage, bounded transmission, history resets and stable placement across detail changes. Exercise float and fallback targets, shader compilation and resource cleanup. Run `npm run check`, `npm run test:shaders`, `npm run build`, `npm run size` and `npm run survey`. Smoke-test `npm run preview` on the recorded walks. Attach matching before/after frames, a short moving comparison and timing deltas for each accepted stage. Record source terms and conversions in [data/SOURCES.md](data/SOURCES.md) before distributing borrowed code or assets. Update the README as features ship.
