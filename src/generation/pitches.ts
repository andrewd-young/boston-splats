import type { Point } from "./geography.ts";

export const hoopPost = 14.7;
export type Track = { lanes: number; outer: Point[] };
export function pitch(
  id: string,
  sport: string,
  [a, b, c, ...infield]: Point[],
  track?: Track,
  enclosure: "closed" | "open" | "sideline" = "closed",
  ripple = false,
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
  const edges = enclosure === "closed" ? ring.length : enclosure === "sideline" ? 1 : 0;
  for (let i = 1; i <= edges; i++) {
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
    if (
      enclosure === "closed" &&
      d > (sport === "basketball" ? 16 : 35) &&
      Math.abs(ux * dx + uz * dz) > 0.85
    ) {
      run(0, d / 2 - 1.6);
      run(d / 2 + 1.6, d);
    } else run(0, d);
  }
  const count = sport !== "basketball" ? 0 : width > 26 ? 2 : 1;
  const courts = Array.from({ length: count }, (_, i) => {
    const offset = width * ((i + 0.5) / count - 0.5);
    const x = center[0] + dz * offset,
      z = center[1] - dx * offset;
    const scale = Math.min(1, (length - 0.32) / 30, (width / count - 0.25) / 17);
    return { x, z, scale };
  });
  function fence(x: number, z: number) {
    if (Math.abs(x - center[0]) > length || Math.abs(z - center[1]) > length) return false;
    for (const court of courts) {
      const u = x - court.x,
        v = z - court.z;
      if (
        Math.abs(u * dz - v * dx) < 0.14 &&
        Math.abs(Math.abs(u * dx + v * dz) - hoopPost * court.scale) < 0.14
      )
        return true;
    }
    for (const { a, ux, uz, length } of runs) {
      const s = (x - a[0]) * ux + (z - a[1]) * uz;
      if (s > -0.12 && s < length + 0.12 && Math.abs((z - a[1]) * ux - (x - a[0]) * uz) < 0.14)
        return true;
    }
    return false;
  }
  return {
    id,
    sport,
    ripple,
    courts,
    ring,
    infield,
    track,
    center,
    length,
    width,
    dx,
    dz,
    local,
    runs,
    fence,
  };
}
export type Pitch = ReturnType<typeof pitch>;
