# Boston Unbuilt

Build an explorable, photorealistic Boston that holds up at walking height. Keep the viewer alone. Finish the requested milestone before expanding the map. Judge the result from the sidewalk, across the street and in motion.

## Start with the place

Do not use a headless browser for maps or Street View. It does not work reliably. Open maps and Street View in the in-app side browser with visible: true so the user can see them.

Read the relevant data/SOURCES.md section and the code that produces the affected view. For a visual change, find a real reference for the location or a close Boston equivalent. Identify what makes it recognizable. Look at proportions, ground contact, materials, light, wear and the spacing of ordinary objects. Pick a view that exposes the problem.

Trace the live path from map input through generation, tile ownership and GPU submission to the displayed frame. Follow the current checkout when older notes disagree. For a regression, inspect the last useful revision before replacing working ideas.

## Assets and references

Generate the city layout, assembly, distribution and variation from geographic inputs, reusable parts and stable seeds. Choose the best source for each part. Use procedural geometry for forms that must fit a site. Source or adapt an existing asset when it gives a better result for the effort.

- Any suitable provider is welcome. Poly Haven and ambientCG are examples. Textures, decals, atlases, HDRIs, lighting profiles, meshes, vegetation, scans and Gaussian splat assets are all eligible. Keep the city editable and walkable. A complete downloaded district or a background photograph cannot stand in for the simulation.
- Prefer assets with clear reuse rights. Check the individual asset's terms for modification and distribution in this project, including exposure of files in a browser build. CC0 is convenient. Other compatible licenses are welcome. Respect the user's existing permissions. If rights are unclear, choose another source or generate the part.
- Record source URL, creator, license, required credits and meaningful conversions in data/SOURCES.md. Preserve notices and provide visible attribution where required. Apply the same care to borrowed code and geographic data.
- Keep runtime assets local. Include only useful maps, meshes and resolutions. Normalize units, axes, pivots, material channels and scale on import. Check baked lighting against the scene. Reuse shared resources. Avoid hotlinks, unused asset collections and repeated downloads.

## Improve the whole city

When a screenshot reveals a gap, trace it to the shared rule that produced it. Check a second street with a similar layout. Fix recurring problems in the compiler, placement or material system and keep local dimensions, names and exceptions in neighborhood data. Reserve one-off geometry for distinctive landmarks. Verify a different neighborhood still works and add a regression check for reusable behavior.

Keep new landmark IDs, names, source building IDs, placements and site dimensions in `data/<neighborhood>/landmarks.json`. Reference existing surveys for measured values. Keep geometry and walking support in TypeScript. Check the registered landmarks against the neighborhood catalog.

## How the city fits together

- **Geography** uses local meters, stable feature IDs and a shared grade. Distinguish mapped facts from inferred details. Neighborhood data supplies defaults. Street direction, frontage, slope and clearances decide the fit. Keep neighborhood names and landmark exceptions out of shared rendering code.
- **Generation** owns placement and relationships. Seed features independently so changing foliage leaves doors and rooflines untouched. Place drains in gutters, align benches with paths and views, and keep entrances clear. Preserve identity through tile reloads and changes of detail.
- **Rendering** uses strict TypeScript and Three.js. Choose geometry for silhouette and parallax, filtered materials for fine relief, and oriented Gaussians where overlapping detail improves the view. Keep a common scale, light, depth and wind field. A feature's representation may change with distance. Its location and character should hold.
- **Walking** follows the visible support surface. Distinguish bridges, paths underneath and water. Derive roots, foundations, contact shadows and collisions from the same local surface.

## Problems worth catching

| Symptom                             | Check first                                                                                                                                                                                            |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A block or park feels empty         | Follow a known fixture through import, placement rejection, tile bounds, draw counts and visibility. Restore the lost rule before increasing density.                                                  |
| Dry ground shines like plastic      | Inspect roughness channels, metalness, normal orientation, environment strength and color conversion. Decode color textures as sRGB and treat masks as data. Tone map and encode the final image once. |
| A detailed surface still looks flat | View it at a grazing angle. Give curbs, sills, steps and edges real depth where they affect the outline or shadow. Check contact in shade.                                                             |
| Foliage looks dotted or disappears  | Isolate its contribution at the same camera. Inspect projected size, overlap, opacity, sorting, depth and exposure. Keep roots anchored and gaps between branches.                                     |
| Water looks pasted on               | Walk sideways past a bank. Check shoreline elevation, reflected geometry, light direction, ripples and contact at pilings.                                                                             |
| Detail pops or crawls while walking | Check world-space anchoring, mip filtering, stable subsets, tile ownership and transitions before adding more samples.                                                                                 |

## Keep the app small

Maintain one active rendering path. Keep HTML and CSS minimal, controls unobtrusive and shader stages easy to find. Keep temporary inspection tools out of the public UI. Prefer direct changes near the owner of the behavior. Remove replaced code, stale dependencies and obsolete build steps. Preserve user work, source data and unrelated features.

Keep generation, per-object allocation and unused passes out of the frame loop. Batch repeated forms when helpful. Release tile-owned GPU resources on eviction without disposing shared resources still in use.

## Review before committing

Before each code commit, use `code-simplifier` and `js-perf-notes` together once. Start the three `code-simplifier` reviewers, Reuse, Quality and Efficiency, as parallel subagents. Efficiency also applies `js-perf-notes`. Make the fixes in this session and reuse the findings through later checks. Otherwise use these skills only when requested. If your harness does not discover them automatically, read both `~/.agents/skills/code-simplifier/SKILL.md` and `~/.agents/skills/js-perf-notes/SKILL.md` and resolve their references relative to each skill directory.

Review the files going into the commit, including older code around the affected paths. Look for existing helpers, repeated work and avoidable allocations. Measure performance changes on representative inputs. Keep fixes related to the task and flag significant unrelated issues briefly. Skip generated files and broad repository sweeps.

## Keep the README short

The README tells a newcomer how to run the site, use it and find their way around the code. Most changes need no README edit. Update it only when one of these changes:

- setup, commands, ports, requirements or hosting
- controls, the walkable area or a major limitation
- top-level folders, or the steps for adding a neighborhood or rebuilding data
- a credit that must be visible

Edit the existing line or table row in place and remove what it replaces. Do not append a section for each feature. Keep the file under about 100 lines. If an addition would exceed that, cut something or put it elsewhere:

| Detail                                           | Where it belongs                            |
| ------------------------------------------------ | ------------------------------------------- |
| How a feature, shader or algorithm works         | The code, with a short comment if needed    |
| Fixture syntax and profile options               | Beside the parser or type that defines them |
| Data sources, licenses, import and rebuild steps | data/SOURCES.md                             |
| Performance measurements                         | PERFORMANCE_1080P.md                        |
| What changed and why                             | The commit message                          |

Leave out walking tours, tuning values, test counts and progress notes. Run any command you add or change and check that links resolve.

## Verify in proportion to the change

Use hot reload and focused checks during development. After a meaningful visual pass, inspect an actual frame and walk through the affected area. For a tradeoff, hold camera, seed, lighting and resolution steady. Correct visible regressions before moving on. No screenshot quota or benchmark after each tweak.

For a rendering milestone, run relevant project checks, smoke-test the production build and take a short representative frame-pacing sample when available. Profile further when evidence warrants it. For documentation-only changes, verify the instructions and links you changed.

Keep setup instructions current. Report the result, evidence and most important remaining limitation briefly. Distinguish observed behavior from assumptions. Keep generated builds out of version control. Do not commit, push or publish unless asked.
