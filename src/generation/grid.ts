import type { Point, Site } from "./geography.ts";
import type { Check } from "./parks.ts";

// Optional avenue/cross records describe an orthogonal street grid in local coordinates.
export function streetGrid(
  fixtureRows: string[][],
  sites: Site[],
  onRoad: Check,
  onSurface: Check,
  blocked: (x: number, z: number) => boolean | undefined,
) {
  const axes = fixtureRows.map(([type, u, w, name]) => ({ type, u: +u, w: +w, name }));
  const avenues = axes.filter((a) => a.type === "avenue"),
    crosses = axes.filter((a) => a.type === "cross");
  const corners: Point[] = [];
  for (const a of avenues)
    for (const b of crosses)
      for (const i of [-1, 1])
        for (const j of [-1, 1]) corners.push([a.u + i * (a.w + 1.65), b.u + j * (b.w + 1.65)]);
  function ramp(x: number, z: number) {
    for (const [a, b] of corners) {
      const d = Math.max(Math.abs(x - a), Math.abs(z - b));
      if (d < 2.45) return -0.127 * Math.min(1, (2.45 - d) / 1.25);
    }
    return 0;
  }
  for (const site of sites)
    if (site.kind === "rack" && ramp(site.x, site.z) < 0) {
      const dir = Math.sign(
        site.z -
          crosses.reduce((a, b) => (Math.abs(site.z - b.u) < Math.abs(site.z - a.u) ? b : a)).u,
      );
      for (const d of [5, 7, 9, 11]) {
        const z = site.z + dir * d;
        if (
          !blocked(site.x, z) &&
          !ramp(site.x, z) &&
          !onSurface(site.x, z) &&
          !sites.some((s) => Math.hypot(site.x - s.x, z - s.z) < 1.1)
        ) {
          site.z = z;
          break;
        }
      }
    }
  for (const [i, a] of avenues.entries())
    for (const [j, b] of crosses.entries()) {
      if (!onRoad(a.u, b.u)) continue;
      for (const [sx, sz] of [
        [-1, -1],
        [1, 1],
        [-1, 1],
        [1, -1],
      ]) {
        const x = a.u + sx * (a.w + 1),
          z = b.u + sz * (b.w + 4.35);
        if (
          blocked(x, z) ||
          onSurface(x, z) ||
          sites.some((s) => Math.hypot(x - s.x, z - s.z) < 1.12)
        )
          continue;
        sites.push({
          kind: "junction",
          labels: [i, avenues.length + j],
          x,
          z,
          radius: 0,
          angle: sx > 0 ? Math.PI : 0,
        });
        break;
      }
    }
  function roadLevel(x: number) {
    for (const a of avenues) {
      const d = Math.abs(x - a.u);
      if (d < a.w + 1) return -0.14 - 0.022 * Math.min(d / a.w, a.w + 1 - d);
    }
    return -0.14;
  }
  return { avenues, crosses, corners, ramp, roadLevel };
}
