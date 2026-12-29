# Boston Unbuilt at 1080p

## Local volumetric sunlight

The [fog pass](src/render/presentation.ts) adds three daylight draws and two 320 × 180 RGBA16F targets at 1920 × 1080. Together these take 921,600 bytes (0.88 MiB excluding driver overhead). The same pair is reused across map jumps. No extra depth buffer, history, scene render or shadow draw is required. The display pass uses four depth-weighted taps. Night uses analytic haze and leaves the targets available for morning. Resolution, 4× MSAA, vegetation, weather detail, reflections and surface shadows were held fixed.

### Matched fog walks

Chrome 159.0.8154.113 on Apple M2 with ANGLE Metal. The [routes below](#reproduction-notes) used seed 617, coverage 0.35 and the same fixed 1/30 s movement step as the culling study. Each route ran with analytic haze, local fog twice, then analytic haze. Each trial warmed 25 frames before 121 forward steps. Each column compares 242 whole-frame GPU queries or 240 animation intervals per setting. The switch was injected in a local Vite build. The weather clock kept advancing between trials. The final twilight color adjustment came after these measurements and affects neither the afternoon light nor the night fallback.

| View          | Median GPU ms |    GPU p95 ms | Median frame ms | Frame p95 ms |      Over 33 ms |  Median draws |    Mean FPS |
| ------------- | ------------: | ------------: | --------------: | -----------: | --------------: | ------------: | ----------: |
| Newbury day   | 30.61 → 31.68 | 33.67 → 34.36 |     33.3 → 33.3 |  50.0 → 50.0 |  97.9% → 100.0% |     672 → 688 | 28.2 → 27.2 |
| Esplanade     | 11.42 → 10.77 | 14.92 → 14.38 |     16.7 → 16.7 |  16.8 → 16.7 |     0.0% → 0.0% |     239 → 242 | 60.0 → 60.0 |
| Kelleher      | 33.62 → 34.34 | 35.89 → 37.52 |     33.4 → 33.4 |  50.1 → 50.1 | 100.0% → 100.0% | 1,107 → 1,135 | 24.9 → 24.2 |
| Newbury night | 34.60 → 35.41 | 36.95 → 42.48 |     33.4 → 33.4 |  50.1 → 50.1 | 100.0% → 100.0% |     656 → 669 | 24.5 → 24.3 |

The frame p95 gate held on these approaches. The provisional **1 ms GPU target remains marginal**. The median increased by 1.07 ms on Newbury and 0.72 ms at Kelleher. Neither night trial rendered fog, yet their medians differed by 0.81 ms. Treat the apparent improvement on the river as variation. The first approach can still be filling tiles, so total draw counts vary beyond the three fullscreen draws. With fog, the ten streaming frames on Newbury reached 34.97 ms GPU p95 and the eight at Kelleher reached 47.23 ms. The short walks did not catch a cube refresh. Water mirrors remained active at the bank and Kelleher.

### Sampling tradeoff

The initial 12 samples at half width and height cost about 5 ms for the march and two filters alone in frozen Newbury replays. Five samples at one sixth of each dimension brought that to 0.92 ms on Newbury, 0.90 ms at the river and 1.00 ms at Kelleher. Replaying just the display pass with the filtered texture added roughly 0.12–0.17 ms. Each measurement used six batches of 16 draws after warmup, with a separate timer query per batch. Repeating the complete resolve-to-display sequence gave larger deltas of 2.7–3.3 ms, including repeated target transitions. These isolated tests are sensitive to batching and load. Use the alternating whole-frame results for walking performance.

### Production and image checks for fog

Three separate 30-second production Newbury walks varied from 11.69 to 22.46 FPS before the change and 13.19 to 20.44 FPS afterward. The latter overlapped project checks. A further production walk after the tests completed recorded 539 intervals, 17.94 FPS, 50.0 ms median and 83.3 ms p95 under continuing heavy system load. These runs confirm the build works but cannot establish a production performance delta. A full three-run, 30-second comparison at every site remains unverified.

Each image pair used the same resolved frame, exposure and depth. Mean absolute differences per 8-bit channel were 0.43 on Newbury, 0.13 at the bank, 0.34 at Kelleher and 0.27 on Mission Hill. At 19:30 the Mall reached 2.64 and the waterfront 0.91. The 22:00 pair was identical. One outlier at Kelleher changed by 116 red levels at pixel (1423, 248). Its cause is unresolved. The short sideways comparisons showed no persistent bright bands at the Mall trunks or the waterline.

## Implemented ground and reflection culling

[Ground cells](src/terrain/groundCells.ts) divide the original triangle list into 422 regions of 192 m. Each camera tests actual vertex bounds, including features crossing the region edge. Vertices, shading attributes and normals are shared. The new packed index storage totals 19.5 MiB, the same as the original 32-bit index. Both arrays exist briefly during loading. The partition took about 123–146 ms at startup in the comparison builds. The renderer keeps the existing render target sizes and count.

[Water bounds](src/terrain/reflectionBounds.ts) clip the water triangles to the view and reserve space for the strongest ripple displacement and filtering. [The river renderer](src/terrain/river.ts) restricts the mirror's draw area and excludes meshes outside its reflected rays. The ordinary oblique clip plane still handles depth. Wide views can use the full 896 × 512 texture. Reflections remain live.

### Matched walks at 1920 × 1080

Each arrow goes from the original renderer to both optimizations enabled. Chrome 159 on Apple M2 with ANGLE Metal ran four trials per approach in original, optimized, optimized, original order. Each trial warmed 25 frames at the starting pose, then held forward for 121 frames at a fixed 1/30 s simulation step. Per version and site there were 242 whole-frame GPU queries and 240 animation intervals. FPS is 1000 divided by mean interval. The camera step is fixed while browser scheduling and cache state vary. Short runs measure the approaches, including the stop at the river edge.

| View          | Median GPU ms |    GPU p95 ms |    Mean FPS | Frame p95 ms | Median callback ms |
| ------------- | ------------: | ------------: | ----------: | -----------: | -----------------: |
| Newbury day   | 33.49 → 31.85 | 38.81 → 35.53 | 25.9 → 27.2 |  50.0 → 50.0 |          7.0 → 6.7 |
| Esplanade     |  12.99 → 8.89 | 16.26 → 14.28 | 60.0 → 60.0 |  16.8 → 16.7 |          3.3 → 3.2 |
| Kelleher      | 39.99 → 33.59 | 44.98 → 38.15 | 21.4 → 24.6 |  50.1 → 50.1 |          6.8 → 7.6 |
| Newbury night | 36.60 → 34.78 | 39.77 → 38.29 | 23.7 → 25.0 |  50.1 → 50.0 |          5.2 → 5.2 |

| View          | Median draws | Median total triangles | Median mirror triangles | Median solid shadow triangles on refresh |
| ------------- | -----------: | ---------------------: | ----------------------: | ---------------------------------------: |
| Newbury day   |    644 → 685 |        4.52 M → 3.00 M |                       — |                          3.50 M → 1.81 M |
| Esplanade     |    111 → 239 |        4.50 M → 1.15 M |         1.99 M → 0.33 M |                          2.75 M → 1.07 M |
| Kelleher      |  979 → 1,131 |       12.67 M → 9.09 M |         5.96 M → 3.35 M |                          3.23 M → 1.54 M |
| Newbury night |    627 → 669 |        4.07 M → 2.55 M |                       — |                                        — |

The biggest gain was 6.4 ms at Kelleher. There the mirror crop alone eliminated another 1.7–1.8 million submitted triangles at the three sampled poses after ground culling. The riverbank already ran at the 60 Hz limit. Smaller batches increased draw counts, and Kelleher's median CPU callback grew by 0.8 ms. Dense views still have roughly 50 ms p95 frame intervals. Investigate street shading and streaming spikes before budgeting for fog.

### Image checks

The comparison replayed the same camera and weather with the original mesh, ground cells alone and both changes. It refreshed the solid shadow map and six reflection probe faces for each variant and cleared the mirror texture to magenta before drawing. A skipped region sampled by mistake would show up in the final color. Each route was sampled at the start and after 25 and 50 forward steps. The seven routes include the four above, a second Esplanade angle, the Muddy River footbridge and a Mission Hill sidewalk.

The mirror optimization matched the ground-only RGB result at all 21 sampled poses. Comparing both changes against the original, the largest difference was 76 of 2,073,600 pixels in the angled waterfront view. At that pose, 22 pixels differed by more than two levels, with a peak of 11 on a 0–255 channel. The ground changes which primitives share a draw, and triangles in different cells can change relative order. Exact equality across all frames is unverified. No quality setting, lighting sample count, mesh density or reflection rate changed.

### Production follow-up

Repeating the three 30-second Newbury runs in the regular build raised pooled FPS from **25.87 to 27.74** (+7.2%). The approach ends at the same parked car. The earlier baseline and new runs were recorded separately, so the alternating trials above give a stronger control for system load. Occasional stalls remain, including a 100 ms interval in the first follow-up run.

| Run | Intervals | Mean FPS | Median ms | p95 ms | p99 ms | Worst ms | Over 33 ms |
| --- | --------: | -------: | --------: | -----: | -----: | -------: | ---------: |
| 1   |       838 |    27.90 |      33.3 |   50.0 |   50.1 |    100.0 |      98.0% |
| 2   |       834 |    27.77 |      33.3 |   50.0 |   66.6 |     83.4 |      98.7% |
| 3   |       827 |    27.54 |      33.3 |   50.0 |   50.1 |     66.8 |      98.8% |

## Walking up to open houses

Measured December 29, 2026 on the M2 MacBook Air in Chrome at 1440 × 810, on Mission Hill streets. Machine load varied between runs, so compare these loosely.

| Walk                                 | Houses open when passed | Frames over 100 ms | Slowest frame |
| ------------------------------------ | ----------------------: | -----------------: | ------------: |
| 4 m/s, before, dense routes          |                 0 of 10 |                 75 |        417 ms |
| 4 m/s, after, first route only       |                  8 of 8 |                  0 |         67 ms |
| Running, after, production, profiled |             not counted |                  0 |         45 ms |

On the same dense routes under heavy load, the new code opened 9 of 9 houses with 11 to 12 frames over 100 ms, but some opened late. Light solves took 0.6 to 2.6 s and finished 35 to 40 m ahead of the walker. Opening the audio device on the first keypress can still stall one frame for about half a second.

## Earlier optimization recommendations

1. **Reduce hidden street shading.** Profile smaller spatial batches for the largest [tile meshes](src/render/tiles.ts) and front-to-back sorting within opaque groups. Measure the trade between fragment savings and draw calls. Preserve [surface shading](src/render/material.ts), alpha-tested vegetation and glass ordering. A depth prepass would also duplicate vertex work, so benchmark it separately.
2. **Smooth movement spikes.** [Grass](src/vegetation/grass.ts) can construct a whole incoming row of patches on a cell crossing. Prepare the next edge incrementally and reuse buffers. Preserve seeds, overlap, footstep motion and ownership on turns. Check [tile generation](src/render/tiles.ts) for individual operations exceeding its 2 ms yield budget.
3. **Re-measure before adding fog.** Keep MSAA, resolution, foliage density, cloud detail, shadow quality and reflection refresh rate fixed. Test the original approaches, a continuous walk past the parked car, a moving shoreline and a second dense street. Check final color, depth, contact shadows, water edges and motion across tile boundaries. Report p95 alongside median GPU time. At 30 FPS the frame budget is 33.3 ms, and at 60 FPS it is 16.7 ms. The dense views have little room for the planned 1 ms fog pass.

## Original production frame pacing

Chrome 159.0.8154.113, Apple M2, ANGLE Metal, 1920 × 1080 drawing buffer at device scale 1. The original production build uses 4× MSAA and a half-float HDR scene target. Each run opened a fresh page, warmed 48 frames after loading, then held forward for 30 seconds at the default Newbury spawn at 16:55. The approach ends at a parked car, so it includes stationary rendering. These are animation-frame intervals in headless Chrome. The compositor and a real monitor can affect presentation.

| Run | Intervals | Mean FPS | Median ms | p95 ms | p99 ms | Worst ms | Over 33 ms |
| --- | --------: | -------: | --------: | -----: | -----: | -------: | ---------: |
| 1   |       780 |    25.96 |      33.4 |   50.1 |   66.6 |     83.4 |      99.5% |
| 2   |       768 |    25.57 |      33.4 |   50.1 |   66.6 |     66.7 |       100% |
| 3   |       783 |    26.09 |      33.4 |   50.1 |   66.6 |     66.7 |      99.6% |

All baseline results here were collected after the other game session was paused or closed. Earlier trials were excluded. The 33 ms threshold counts a normal 33.3 ms interval. For pacing, watch p95 and the proportion crossing the next refresh boundary.

## Where the frame goes

A separate instrumented production bundle replayed four approaches at a fixed 1/30 s simulation step. One WebGL2 elapsed-time query covered the whole frame for 115 frames per approach. CPU figures measure wall time inside the animation callback including driver submission. CPU and GPU overlap. Draws and triangles include secondary cameras and postprocessing. Values are medians unless marked p95.

| View                  | GPU ms | GPU p95 | Callback ms | Callback p95 | Draws | Triangles |
| --------------------- | -----: | ------: | ----------: | -----------: | ----: | --------: |
| Newbury 16:55         |   33.5 |    36.8 |         7.1 |         13.0 |   639 |    4.49 M |
| Esplanade reeds 16:55 |   12.3 |    18.9 |         2.5 |          4.0 |   111 |    4.50 M |
| Kelleher roses 16:55  |   39.7 |    43.6 |         7.2 |         13.3 |   971 |   12.64 M |
| Newbury 22:00         |   36.4 |    39.7 |         5.8 |         12.1 |   624 |    4.04 M |

The Esplanade reaches the bank after 2.9 m. The other three short samples cover about 14–15 m. Similar triangle totals at the bank and Newbury have very different costs. The bank submits a large fraction of its geometry outside the camera or behind nearer surfaces. Shading, coverage and scene content matter.

### Pass frequency and spikes

A second 245-frame trace per approach covered 8.17 simulated seconds. Counts below are frames with actual draws. The mirror is the planar water camera. The probe is the separate six-face environment capture for street reflections.

| Site          | Main view triangles | Mirror frames | Mirror triangles per view | Canopy frames | Solid shadow refreshes | Cloud strips | Probe faces | Exposure readings |
| ------------- | ------------------: | ------------: | ------------------------: | ------------: | ---------------------: | -----------: | ----------: | ----------------: |
| Newbury       |              4.20 M |             0 |                         — |           245 |                     30 |          159 |           6 |                29 |
| Esplanade     |              1.99 M |           245 |                    1.99 M |           245 |                      2 |          158 |           6 |                13 |
| Kelleher      |              5.85 M |           245 |                    6.04 M |           245 |                     41 |          151 |          12 |                34 |
| Newbury night |              4.20 M |             0 |                         — |             0 |                      0 |          157 |           6 |                33 |

- On Newbury, whole-frame GPU time rose from 33.1 ms on quiet frames to 35.6 ms on frames drawing solid shadows. At Kelleher those figures were 39.5 and 41.8 ms. Quiet frames exclude probe draws, solid shadows and tile updates of at least 1 ms. This comparison includes changes in position and workload.
- Movement, wind, audio and lights each stayed below 0.7 ms at p95 in the short runs. The longer traces caught occasional grass patch updates of 20.4 ms on Newbury and 29.6 ms at Kelleher. Tile work peaked at 18.4 ms on daytime Newbury and 21.0 ms at night. These are callback timings and can include scheduling or driver stalls.
- Solar projection and atmospheric tables update when the sun or coverage changes. The timed walks held both constant. Startup, jumps, clock changes, shader compilation and the full cloud reset are outside these steady-state measurements.

## Isolated GPU experiments

The short pass timers on this GPU overlapped. On daytime Newbury, adding them gave 81.7 ms at the median while whole-frame queries measured 33.5 ms. For that reason the frequency trace above is used for counts, and the following costs come from separate frozen-view replays. Each batch finished before the next query. These estimates include submission effects and cannot be added to predict FPS.

| Fixed view    | Scene with MSAA and mirror | Resolve and ambient occlusion | Display | Canopy coverage | Cloud strip | Meter |
| ------------- | -------------------------: | ----------------------------: | ------: | --------------: | ----------: | ----: |
| Newbury       |                      29.03 |                          3.03 |    0.72 |            1.76 |        0.42 |  0.18 |
| Esplanade     |                      12.42 |                          2.57 |    0.93 |            1.70 |        0.95 |  0.22 |
| Kelleher      |                      38.44 |                          2.26 |    0.39 |            1.26 |        0.33 |  0.04 |
| Newbury night |                      27.34 |                          2.26 |    0.39 |               — |        0.46 |  0.04 |

Times are median milliseconds per invocation. The scene uses 10 batches of three draws. The smaller passes use five batches of 10 draws each, or 60 for the meter. Display had occasional outliers up to 9 ms per draw in a batch. Night bloom extraction measured 0.26 ms and the replayed vertical blur 0.11 ms. The live path blurs in two directions. The frozen resolve has different history and motion from a walk. Clock-dependent cloud strips and metering run intermittently.

### What drives scene cost

The table gives the median change in scene GPU time when skipping groups of draws from the main camera. Each row uses six paired batches per group with alternating order. Positive values are time saved by the diagnostic. Removing objects also exposes the surfaces behind them. Small negative values reflect noise or extra shading. These are sensitivity tests, and the omitted objects must remain visible in production.

| Fixed view    | Static street and tile batches | Ground and detail | Tree shoots and fans | Beds and blades |
| ------------- | -----------------------------: | ----------------: | -------------------: | --------------: |
| Newbury       |                          10.04 |              8.69 |                 3.70 |            0.49 |
| Esplanade     |                          −0.23 |              3.82 |                −0.25 |            0.19 |
| Kelleher      |                          −0.50 |              9.23 |                 2.01 |            2.23 |
| Newbury night |                          11.23 |              6.14 |                 3.27 |           −0.25 |

Groups follow material bindings. The static group includes buildings, props and any details promoted to the opaque material. Ground includes the district mesh and terrain using the detail material. The tree test retains distant cards and the separate canopy coverage map. Secondary cameras still render the scene.

### Water visibility

The [waterfront visibility rule](src/neighborhoods/profile.ts) admits both test locations. [Water](src/terrain/river.ts) then renders a second scene at 896 × 512. Freezing just the reflection texture at fixed cameras saved a paired median **10.22 ms at Kelleher** and **4.57 ms on the Esplanade**. Those are upper bounds on the potential benefit of avoiding the mirror render in these views. Motion needs fresh reflections.

At both sites, 130 of 130 water draws passed a WebGL2 occlusion query during forward movement. Removing water altogether changed 784 of 2,073,600 HDR pixels at the garden start and 852,626 at the riverbank. A hard geographic cutoff would lose visible water. A conservative mirror frustum should include all potentially sampled reflected geometry, with a margin for the [wind-driven UV offset](src/shaders/river.glsl), filtering and screen edges. Keep the current mirror projection and full refresh rate. Fall back to the full view wherever bounds are uncertain.

### Ground culling and image checks

Both prototypes used the existing attributes and indices. Triangles were assigned by centroid to 160 m cells. Bounds covered every vertex of the assigned triangles, including those crossing cell boundaries. The first prototype drew visible cells individually. A second preserved original triangle order with a precomputed index list per frozen camera. The second omits the cost of constructing and uploading changing index lists. It tests the benefit of reduced submission, with no claim of that speedup in motion.

| View          | Scene triangles before → culled | Additional cell draws | Cell saving ms | Ordered saving ms | Final pixels changed | Pixels changing by more than 2 levels | Peak channel difference |
| ------------- | ------------------------------: | --------------------: | -------------: | ----------------: | -------------------: | ------------------------------------: | ----------------------: |
| Newbury       |                 4.06 M → 2.51 M |                    41 |           2.05 |              0.97 |                  168 |                                    10 |                       7 |
| Esplanade     |                 4.57 M → 1.21 M |                   153 |           3.46 |              3.56 |                    0 |                                     0 |                       0 |
| Kelleher      |                11.85 M → 9.99 M |                   213 |           2.88 |              1.97 |                   54 |                                     1 |                       3 |
| Newbury night |                 4.06 M → 2.51 M |                    41 |           1.65 |              0.82 |                   83 |                                     3 |                       4 |

Savings are paired medians over 10 cell or 12 ordered batches of three scene renders, alternating order. These counts include the water mirror when active. The first prototype changed 639, 12, 1,087 and 14 raw HDR pixels respectively. The final three columns are a separate ordered test after resolve and tone mapping. Each pixel was compared across all RGB channels on a 0–255 scale. Repeating the original draw changed zero final pixels at all sites. The largest discrepancy affected 0.0081% of the image. The cause of the remaining differences is unconfirmed. Check for edge shimmer and depth ties before shipping.

## Reproduction notes

Use the working tree containing weather phases 1, 1.5 and 2 and its matching compiled paving. The profile uses the default weather seed 617 and coverage 0.35. Start times are local simulation minutes. Coordinates use the project's map axes and radians. The paired tests freeze weather, camera and lighting within each comparison. Elapsed weather time differs across sessions.

| Site      |         x |          z |   Yaw | Pitch |           Clock |
| --------- | --------: | ---------: | ----: | ----: | --------------: |
| Newbury   |    −168.2 |       −103 | 0.018 |  0.09 | 16:55 and 22:00 |
| Esplanade | −667.1644 | −1121.5674 |   3.9 | −0.22 |           16:55 |
| Kelleher  |       314 |    −1710.3 |   1.9 | −0.32 |           16:55 |

The instrumentation used local Vite build transforms, Playwright and WebGL2 disjoint timer queries. No public profiling controls or runtime code changes were added. The production baseline used the regular build with no instrumentation. The comparison bundle used the same compiled paving, assets and shader settings. Frame intervals come from requestAnimationFrame timestamps, GPU times from EXT_disjoint_timer_query_webgl2, and submitted counts from Three.js renderer statistics. Disjoint query runs abort. Percentiles use nearest rank. Treat savings below 1 ms cautiously. All comparisons are specific to this hardware and these scenes.
