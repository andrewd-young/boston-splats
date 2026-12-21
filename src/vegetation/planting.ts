import { type Site, random, xyz } from "../generation/geography.ts";
import { frame, finish, type Batch } from "../render/geometry.ts";
import type { District } from "../generation/district.ts";

// Keep the inventory point fixed. Trim the inferred pit back from every
// curb segment that passes through its footprint.
export function pit(x: number, z: number, roads: District["roads"]) {
  let l = -0.76,
    r = 0.76,
    b = -0.76,
    t = 0.76;
  for (const polygon of roads)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        const [a, c] = ring[i - 1],
          [u, v] = ring[i];
        if (
          Math.min(a, u) > x + 1 ||
          Math.max(a, u) < x - 1 ||
          Math.min(c, v) > z + 1 ||
          Math.max(c, v) < z - 1
        )
          continue;
        const dx = u - a,
          dz = v - c;
        if (Math.abs(dz) > Math.abs(dx)) {
          const low = Math.max(b, Math.min(c, v) - z),
            high = Math.min(t, Math.max(c, v) - z);
          if (low > high) continue;
          const offset = (h: number) => a - x + ((z + h - c) * dx) / dz;
          if (offset(0) > 0) r = Math.min(r, Math.min(offset(low), offset(high)) - 0.21);
          else l = Math.max(l, Math.max(offset(low), offset(high)) + 0.21);
        } else if (dx) {
          const low = Math.max(l, Math.min(a, u) - x),
            high = Math.min(r, Math.max(a, u) - x);
          if (low > high) continue;
          const offset = (h: number) => c - z + ((x + h - a) * dz) / dx;
          if (offset(0) > 0) t = Math.min(t, Math.min(offset(low), offset(high)) - 0.21);
          else b = Math.max(b, Math.max(offset(low), offset(high)) + 0.21);
        }
      }
  return { l, r, b, t };
}
export function plantBed(batch: Batch, site: Site, map: District) {
  const { x, z } = site,
    rand = random("bed" + x + "," + z);
  const raised = site.kind === "planter";
  const { l, r, b, t } = raised ? { l: -0.69, r: 0.69, b: -0.69, t: 0.69 } : pit(x, z, map.roads);
  const y = raised ? 0.47 : 0;
  if (l > -0.14 || r < 0.14 || b > -0.14 || t < 0.14 || map.ramp(x, z) < 0) return;
  const { box } = frame(batch, [x, z], [x + 1, z]);
  if (raised) {
    box(l + 0.07, r - 0.07, -0.08, 0.46, -t + 0.07, -b - 0.07, 0x796f61, finish.stone);
    box(l + 0.03, r - 0.03, 0.035, 0.12, -t + 0.03, -b - 0.03, 0x514e45);
  }
  box(l, r, raised ? 0.42 : -0.18, y + 0.043, -t, -b, 0x9b9183, 13);
  box(l + 0.075, r - 0.075, y + 0.04, y + 0.052, -t + 0.075, -b - 0.075, 0x59361e, finish.soil);
  for (let i = 0; i < 25; i++) {
    const u = l + 0.13 + rand() * (r - l - 0.26),
      v = b + 0.13 + rand() * (t - b - 0.26);
    if (Math.hypot(u, v) < site.radius * 0.064) continue;
    const height = 0.13 + rand() * 0.19;
    for (let j = 0; j < 13; j++) {
      const a = j * 2.4 + rand(),
        h = height * (0.56 + 0.5 * rand()),
        reach = 0.08 + rand() * 0.18;
      const color = [0x54742c, 0x719337, 0x385721, 0x466628][Math.floor(rand() * 4)];
      function point(k: number, s: number) {
        const w = 0.038 * Math.sin(Math.PI * k) * s;
        return xyz(
          x + u + Math.sin(a) * k * reach + w * Math.cos(a),
          y + 0.05 + h * (2.9 * k - 2.16 * k * k) - Math.abs(w) * 0.47,
          z + v + Math.cos(a) * k * reach - w * Math.sin(a),
        );
      }
      for (let k = 0; k < 4; k++)
        for (const s of [-1, 1]) {
          const m = k / 4,
            n = m + 0.25;
          batch.quad(
            point(m, 0),
            point(n, 0),
            point(n, s),
            point(m, s),
            s > 0 ? color : color - 0x080705,
          );
        }
    }
  }
  return { l, r, b, t };
}
