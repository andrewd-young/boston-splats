# Boston Unbuilt

Keep replies short. Lead with the result and call out meaningful limits.

## Drawing rules

The viewer is alone in present-day Boston. These rules apply in every neighbourhood. Back Bay is the first playable area. Keep local fixtures, planting, palette and street layout in map inputs or generation parameters. Make the place recognizable at walking height through its proportions, materials and light. Keep streets free of human figures. Use sparse white serif type and fine lines for controls.

- **Start with the map.** Work in local metres. Use the existing street, roof, planting and edge data. Take silhouette and proportion cues from Boston references. Document inferred placements and dimensions in the README.
- **Draw a surface in points.** Sample the actual profile with overlapping splats. Give each surface a normal, material tag and seeded colour. Check a post from arm’s length for stacked discs, holes and flat seams. Reserve round points for small details. Sweep tapered profiles for trunks, branches and poles. Vary fork heights and check the silhouette at one metre.
- **Keep one mark across scales.** Use the shared Gaussian footprint and filtered coverage. Preserve readable clusters at middle distance. Fade subpixel detail into the same underlying colour and grain. Inspect silhouettes against bright sky for jaggies and transparent rims.
- **Connect objects to the ground.** Place the foot and contact shadow at the same world coordinates. Use the same grade and signed edges for geometry and shading. Check both sides of a curb. Avoid marks snapped to individual map cells.
- **Light the whole scene together.** Use the shared sun, sky, material response and reflection probes. Keep albedo independent of time. Give each lamp head one source (6). Its visible diffuser (7) can have many samples. Use the same sun exposure and bulb visibility rules for pavement, plants and solid objects. Cast shadows away from each light through actual geometry. Separate them from short contact darkening at the foot. Check the base at noon, sunset and night.
- **Share motion.** Anchor variation in world space with stable seeds. Advect one gust in world metres. Bend turf first, lag the canopy, increase ripple roughness downwind and carry the launch velocity into spray and impacts. Keep roots fixed. Preserve the Space dissolve, near-black midpoint and reassembly.
- **Reuse the generator.** Build related objects from shared local frames and profiles. Put generation in Rust, controls and WebGL setup in TypeScript, and shader stages in GLSL. Edit source, then rebuild the offline HTML.

## Verify changes

Run `npm run format` and `npm run check` before committing. Test public interfaces. Open the offline build and check the relevant presets (1–3), close-ups, time changes (T) and replay. Compare median and p95 frame intervals (F) at the same view and resolution. Treat 128 MiB as a WebAssembly guardrail. Prioritize visible quality and measured frame pacing.

Commit tested milestones locally with the regenerated HTML. Do not publish without explicit permission. See [rendering sources](README.md#rendering-sources) for technical and local references.
