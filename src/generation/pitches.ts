import type { Point } from "./geography.ts";

export type Track = { lanes: number; outer: Point[] };
export function pitch(
  id: string,
  sport: string,
  [a, b, c, ...infield]: Point[],
  track?: Track,
  fenced = true,
) {
  const ring = track?.outer ?? infield;
  if (track && (infield.length !== ring.length || track.lanes < 1))
    throw Error("Invalid running track " + id);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    width = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length;
  const center: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
  const local = (x: number, z: number): Point => [
    ((x - center[0]) * dx + (z - center[1]) * dz) / length,
    ((z - center[1]) * dx - (x - center[0]) * dz) / width,
  ];
  // Keep a clear gate on long sidelines. Use exactly the same spans for
  // walking and rendering, including short returns on irregular pitches.
  const runs: { a: Point; b: Point; length: number; ux: number; uz: number }[] = [];
  for (let i = 1; fenced && i <= ring.length; i++) {
    const [x, z] = ring[i - 1],
      [u, v] = ring[i % ring.length];
    const d = Math.hypot(u - x, v - z);
    if (d < 0.1) continue;
    const ux = (u - x) / d,
      uz = (v - z) / d;
    const run = (l: number, r: number) =>
      runs.push({
        a: [x + l * ux, z + l * uz],
        b: [x + r * ux, z + r * uz],
        length: r - l,
        ux,
        uz,
      });
    if (d > (sport === "basketball" ? 16 : 35) && Math.abs(ux * dx + uz * dz) > 0.85) {
      run(0, d / 2 - 1.6);
      run(d / 2 + 1.6, d);
    } else run(0, d);
  }
  function fence(x: number, z: number) {
    if (Math.abs(x - center[0]) > length || Math.abs(z - center[1]) > length) return false;
    for (const { a, ux, uz, length } of runs) {
      const s = (x - a[0]) * ux + (z - a[1]) * uz;
      if (s > -0.12 && s < length + 0.12 && Math.abs((z - a[1]) * ux - (x - a[0]) * uz) < 0.14)
        return true;
    }
    return false;
  }
  return { id, sport, ring, infield, track, center, length, width, dx, dz, local, runs, fence };
}
export type Pitch = ReturnType<typeof pitch>;
