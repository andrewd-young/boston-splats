import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { inside, surfaceTest } from "../src/generation/geography.ts";
import { map } from "./city.ts";

const road = surfaceTest(map.roads),
  cut = surfaceTest(map.excavations);
const controls = map.sites.filter(
  (s) => s.kind === "signal" || s.kind === "pedestrianSignal" || s.labels,
);
const gaps = [];
let wide = 0;
for (const [[x, z], [u, v]] of map.crosswalks) {
  const width = Math.hypot(u - x, v - z);
  if (width < 16 || map.floor((x + u) / 2, (z + v) / 2) === undefined) continue;
  wide++;
  if (
    !controls.some((s) => Math.min(Math.hypot(s.x - x, s.z - z), Math.hypot(s.x - u, s.z - v)) < 10)
  )
    gaps.push({ x: (x + u) / 2, z: (z + v) / 2, width });
}
// Measure open asphalt with concentric rings. Keep one peak per junction.
const peaks = [];
const [l, b, r, t] = map.profile.bounds;
for (let x = l; x <= r; x += 4)
  for (let z = b; z <= t; z += 4) {
    if (!road(x, z) || cut(x, z)) continue;
    let radius = 2;
    rings: for (; radius <= 40; radius += 2)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          u = x + radius * Math.cos(a),
          v = z + radius * Math.sin(a);
        if (!road(u, v) || cut(u, v)) break rings;
      }
    if (radius > 12 && map.floor(x, z) !== undefined) peaks.push({ x, z, radius: radius - 2 });
  }
const open: typeof peaks = [];
for (const p of peaks.sort((a, b) => b.radius - a.radius))
  if (!open.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 40)) open.push(p);

const roofs = map.roofs
  .filter((l) => !map.replaced(l))
  .map(({ id, ring, top }) => {
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x, z] = ring[i],
        [u, v] = ring[(i + 1) % ring.length];
      area += x * v - z * u;
    }
    return { id, x: ring[0][0], z: ring[0][1], area: Math.abs(area) / 2, top };
  })
  .filter(
    (p) =>
      p.area >= 1500 &&
      p.x >= l &&
      p.x <= r &&
      p.z >= b &&
      p.z <= t &&
      map.profile.walkable?.(p.x, p.z),
  )
  .sort((a, b) => b.area - a.area);
gaps.sort((a, b) => b.width - a.width);
// Survey samples are taken from the source polygons before any street
// fitting. A plausible substitute at the right height can still have the wrong ID.
const evidence: [string, number, number, number, number, string | null][] = readdirSync("data", {
  withFileTypes: true,
})
  .filter((dir) => dir.isDirectory() && readdirSync("data/" + dir.name).includes("frontage.json"))
  .flatMap((dir) =>
    readFileSync("data/" + dir.name + "/survey.txt", "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line)),
  );
const discrepancies = [];
for (const [id, x, z, height, area, name] of evidence) {
  const roof = map.roofs.filter((l) => inside(x, z, l.ring)).sort((a, b) => b.top - a.top)[0];
  if (roof?.id === id && (!height || Math.abs(roof.top - height) < 2)) continue;
  const actual = roof?.top ?? 0;
  discrepancies.push({
    id,
    x,
    z,
    name,
    area,
    height,
    actual,
    found: roof?.id ?? null,
    impact: area * Math.max(1, Math.abs(height - actual)),
  });
}
discrepancies.sort((a, b) => b.impact - a.impact);

// Measure wall-to-asphalt setbacks, not accessible width. Take the worst
// midpoint per building and ignore tiny returns and elevated sections.
const tight = new Map<string, { id: string; x: number; z: number; clearance: number }>();
for (const { a, b, id, base, street, rear } of map.facades) {
  if (!street || base || rear) continue;
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = Math.hypot(dx, dz);
  if (len < 3) continue;
  const x = (a[0] + b[0]) / 2,
    z = (a[1] + b[1]) / 2;
  for (let d = 0; d < 1.75; d += 0.25) {
    if (!road(x + (dz * d) / len, z - (dx * d) / len)) continue;
    if ((tight.get(id)?.clearance ?? Infinity) > d) tight.set(id, { id, x, z, clearance: d });
    break;
  }
}
const pinches = [...tight.values()].sort((a, b) => a.clearance - b.clearance);
const elevations = new Map<string, number>();
for (const { elevation } of map.facades)
  if (elevation?.first === 0)
    elevations.set(elevation.form, (elevations.get(elevation.form) ?? 0) + 1);
const summary = {
  elevationRuns: Object.fromEntries(elevations),
  amenities: Object.fromEntries(
    [
      "bus",
      "shelter",
      "subway",
      "cycle",
      "board",
      "dumpster",
      "cabinet",
      "pedestrianSignal",
      "warning",
      "car",
    ].map((k) => [k, map.sites.filter((s) => s.kind === k).length]),
  ),
  loadingDoors: map.facades.filter((w) => w.loadingBay !== undefined).length,
  parkingSignsOnLamps: map.sites.filter((s) => s.parkingYaw !== undefined).length,
  surveyedParts: evidence.length,
  footprintOrHeightFlags: discrepancies.length,
  narrowFrontages: pinches.length,
  wide,
  withoutNearbyControl: gaps.length,
  openAsphalt: open.length,
  largeRoofprints: roofs.length,
};
console.log(summary, open.slice(0, 3));
mkdirSync("target/survey", { recursive: true });
writeFileSync(
  "target/survey/audit.json",
  JSON.stringify(
    { summary, discrepancies, pinches, gaps, open, roofs },
    (_, v) => (typeof v === "number" ? +v.toFixed(2) : v),
    2,
  ),
);
