# Boston Unbuilt

Keep replies short. Lead with the result and call out meaningful limits.

## Drawing rules

The viewer is alone in present-day Boston. These rules apply in every neighbourhood. Back Bay is the first playable area. Keep local fixtures, planting, palette and street layout in map inputs or generation parameters. Make the place recognizable at walking height through its proportions, materials and light. Keep streets free of human figures. Use sparse white serif type and fine lines for controls.

- **Start with the map.** Work in local metres. Use the existing street, roof, planting and edge data. Take silhouette and proportion cues from Boston references. Document inferred placements and dimensions in the README.
- **Choose the representation by what the viewer sees.** Use continuous meshes for rigid surfaces and silhouettes as a starting point. Oriented splats suit foliage and other fine organic detail, and particles suit atmosphere and dissolution. Change the representation when a matched comparison shows materially better walking-height fidelity and acceptable frame pacing. Keep placement and geometry rules independent of the drawing method.
- **Keep one visual language across scales.** Share normals, materials, lighting and world-anchored grain across meshes and splats. Use filtered coverage for splats and filter subpixel surface detail. Preserve silhouettes and branch clusters through detail changes. Check posts, curbs and façades up close and against bright sky.
- **Connect objects to the ground.** Place the foot and contact shadow at the same world coordinates. Use the same grade and signed edges for geometry and shading. Check both sides of a curb. Avoid marks snapped to individual map cells.
- **Light the whole scene together.** Use the shared sun, sky, material response and reflection probes. Keep albedo independent of time. Give each lamp head one source (6). Its visible diffuser (7) can have many samples. Use the same sun exposure and bulb visibility rules for pavement, plants and solid objects. Cast shadows away from each light through actual geometry. Separate them from short contact darkening at the foot. Check the base at noon, sunset and night.
- **Share motion.** Anchor variation in world space with stable seeds. Advect one gust in world metres. Bend turf first, lag the canopy, increase ripple roughness downwind and carry the launch velocity into spray and impacts. Keep roots fixed. Preserve the Space dissolve, near-black midpoint and reassembly.
- **Author repeatable forms once and fit them to the map.** Use reusable mesh assets for fixed forms such as lamp heads and bases. Keep the editable source and reproducible export steps in the repo, and pack the assets into the offline build. GLB is the current interchange format. Use Rust for placement and geometry that follows local dimensions, grades and setbacks. Build related objects from shared local frames and profiles. Keep controls and WebGL setup in TypeScript and shader stages in GLSL.

## Verify changes

Run `npm run format` and `npm run check` before committing. Test public interfaces. Open the offline build and check the relevant presets (1–3), close-ups, time changes (T) and replay. Compare approaches at the same camera, time of day and resolution, both at walking height and from further away. Use motion to check changes in detail and shadows. Compare median and p95 frame intervals (F) and treat 128 MiB as a WebAssembly guardrail. Update these rules when a verified improvement establishes a better default.

Commit tested milestones locally with the regenerated HTML. Do not publish without explicit permission. See [rendering sources](README.md#rendering-sources) for technical and local references.
