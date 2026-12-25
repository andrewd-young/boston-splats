import type { Polygon } from "polygon-clipping";
import type { Point, Site } from "./geography.ts";
import type { Check } from "./parks.ts";

// Shared corner landing and flared returns, in metres from its centre.
export const flat = 1.94,
  flare = 3.64,
  crossingOffset = 2.5;
// The ground a landing slopes, whatever its surface.
export const landingPads = (corners: Point[]) =>
  corners.map(([a, b]): Polygon => [
    [
      [a - flare, b - flare],
      [a + flare, b - flare],
      [a + flare, b + flare],
      [a - flare, b + flare],
    ],
  ]);

// Optional avenue/cross records describe an orthogonal street grid in local coordinates.
export function streetGrid(
  fixtureRows: string[][],
  sites: Site[],
  onRoad: Check,
  onSurface: Check,
  blocked: (x: number, z: number) => boolean | undefined,
  landings: [number, number, number][] = [],
) {
  const axes = fixtureRows.map(([type, u, w, name]) => ({ type, u: +u, w: +w, name }));
  const avenues = axes.filter((a) => a.type === "avenue"),
    crosses = axes.filter((a) => a.type === "cross");
  const corners: Point[] = [];
  const panels: Site[] = [];
  function panel(px: number, pz: number, angle: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (const u of [-0.86, 0, 0.86]) {
      const a = px + c * u,
        b = pz + s * u;
      if (!onRoad(a + s * 0.62, b - c * 0.62)) return;
      for (const v of [-0.31, 0.31])
        if (onSurface(a + s * v, b - c * v) || blocked(a + s * v, b - c * v)) return;
    }
    panels.push({ kind: "warning", x: px, z: pz, angle, radius: 0 });
  }
  // Trace each crossing back to the actual road polygon. The surveyed
  // gutter can be several decimetres either side of the nominal width.
  for (const a of avenues)
    for (const b of crosses)
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          function edge(test: (u: number) => boolean) {
            let lo = -1.25,
              hi = 1.25;
            if (!test(lo) || test(hi)) return;
            for (let k = 0; k < 10; k++) {
              const mid = (lo + hi) / 2;
              if (test(mid)) lo = mid;
              else hi = mid;
            }
            return hi;
          }
          const X = a.u + i * a.w,
            Z = b.u + j * b.w;
          const dx = edge((u) => onRoad(X + i * u, Z + j * crossingOffset));
          const dz = edge((u) => onRoad(X + i * crossingOffset, Z + j * u));
          if (dx === undefined && dz === undefined) continue;
          const x = X + i * (dx ?? 0),
            z = Z + j * (dz ?? 0);
          corners.push([x + i * 1.6, z + j * 1.6]);
          if (dx !== undefined) panel(x + i * 0.48, z + j * crossingOffset, (-i * Math.PI) / 2);
          if (dz !== undefined) panel(x + i * crossingOffset, z + j * 0.48, j > 0 ? 0 : Math.PI);
        }
  // Surveyed crossing ends fill gaps outside the regular grid. Do not
  // overlap existing flares, planted sites or authored approaches.
  for (const [x, z, angle] of landings) {
    if (corners.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z)) < 2 * flare)) continue;
    if (sites.some((s) => Math.abs(s.x - x) < flare && Math.abs(s.z - z) < flare)) continue;
    const s = Math.sin(angle),
      c = Math.cos(angle);
    const forward = onRoad(x + s * 0.35, z - c * 0.35);
    if (forward === onRoad(x - s * 0.35, z + c * 0.35) || blocked(x, z)) continue;
    const sign = forward ? 1 : -1;
    panel(x - sign * s * 0.48, z + sign * c * 0.48, forward ? angle : angle + Math.PI);
    corners.push([x, z]);
  }
  // Keep survey order where flares overlap. Only nearby rows can affect the height.
  const rows = new Map<number, Point[]>();
  const row = (z: number) => Math.floor(z / 16);
  for (const corner of corners) {
    for (let i = row(corner[1] - flare); i <= row(corner[1] + flare); i++) {
      if (!rows.has(i)) rows.set(i, []);
      rows.get(i)!.push(corner);
    }
  }
  function ramp(x: number, z: number) {
    const nearby = rows.get(row(z));
    if (!nearby) return 0;
    for (const [a, b] of nearby) {
      const d = Math.max(Math.abs(x - a), Math.abs(z - b));
      if (d < flare) return roadLevel(x) * Math.min(1, (flare - d) / (flare - flat));
    }
    return 0;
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
          z = b.u + sz * (b.w + 5.8);
        if (
          ramp(x, z) < 0 ||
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
  for (const site of sites)
    if (
      (site.kind === "rack" || site.kind === "lamp" || site.kind === "globe") &&
      ramp(site.x, site.z) < 0
    ) {
      // Follow whichever curb remains beside the candidate. Both axes
      // are possible here, especially on a corner with a wide flare.
      search: for (const d of [3.4, 5, 7, 9, 11]) {
        for (const [u, v] of [
          [0, d],
          [0, -d],
          [d, 0],
          [-d, 0],
        ]) {
          const x = site.x + u,
            z = site.z + v;
          if (ramp(x, z) || blocked(x, z) || onSurface(x, z)) continue;
          if (![-2, 2].some((h) => (u ? onRoad(x, z + h) : onRoad(x + h, z)))) continue;
          if (sites.some((s) => Math.hypot(x - s.x, z - s.z) < (s.kind === "junction" ? 3 : 1.1)))
            continue;
          site.x = x;
          site.z = z;
          break search;
        }
      }
    }
  function roadLevel(x: number) {
    for (const a of avenues) {
      const d = Math.abs(x - a.u);
      if (d < a.w + 1) return -0.14 - 0.022 * Math.min(d / a.w, a.w + 1 - d);
    }
    return -0.14;
  }
  for (const panel of panels) {
    if (sites.some((s) => Math.hypot(s.x - panel.x, s.z - panel.z) < 1.1)) continue;
    panel.level = ramp(panel.x, panel.z);
    sites.push(panel);
  }
  return { avenues, crosses, corners, ramp, roadLevel };
}
