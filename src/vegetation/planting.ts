import { garden } from "./garden.ts";
import { Model, iron, type Instances } from "../render/model.ts";
import { random, xyz, type Site } from "../generation/geography.ts";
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
export function plantBed(batch: Batch, site: Site, map: District, models: Instances) {
  const { x, z } = site;
  const raised = site.kind === "planter";
  const { l, r, b, t } = raised ? { l: -0.69, r: 0.69, b: -0.69, t: 0.69 } : pit(x, z, map.roads);
  const y = raised ? 0.47 : 0;
  if (l > -0.14 || r < 0.14 || b > -0.14 || t < 0.14 || map.ramp(x, z) < 0) return;
  const { box, at } = frame(batch, [x, z], [x + 1, z]);
  if (raised) {
    box(l + 0.07, r - 0.07, -0.08, 0.46, -t + 0.07, -b - 0.07, 0x796f61, finish.stone);
    box(l + 0.03, r - 0.03, 0.035, 0.12, -t + 0.03, -b - 0.03, 0x514e45);
  }
  box(l, r, raised ? 0.42 : -0.18, y + 0.043, -t, -b, 0x9b9183, finish.edging);
  box(l + 0.075, r - 0.075, y + 0.04, y + 0.052, -t + 0.075, -b - 0.075, 0x59361e, finish.soil);
  if (!raised && Math.min(r - l, t - b) > 1.18 && random("guard:" + x + "," + z)() < 0.31)
    models.place(guard, xyz(x + (l + r) / 2, 0, z + (t + b) / 2), 0, 0xffffff, [
      (r - l) / 1.52,
      1,
      (t - b) / 1.52,
    ]);
  garden(
    models,
    at,
    "pit:" + x + "," + z,
    l,
    r,
    -t,
    -b,
    y + 0.052,
    raised ? 0 : site.radius * 0.092,
  );
  return { l, r, b, t };
}

// Scale only the horizontal spans to the clipped pit. The corner posts
// stay on the granite edging, clear of the trunk flare and gutter.
function guard() {
  const m = new Model(true);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      m.cylinder([s * 0.71, 0.307, t * 0.71], 0.024, 0.55, iron);
      m.cylinder([s * 0.71, 0.59, t * 0.71], 0.036, 0.04, iron);
    }
    for (const y of [0.137, 0.516]) {
      m.block([0, y, s * 0.71], [1.42, 0.035, 0.028], 0, iron);
      m.block([s * 0.71, y, 0], [0.028, 0.035, 1.42], 0, iron);
    }
    for (let i = -4; i <= 4; i++) {
      m.block([i * 0.143, 0.32, s * 0.71], [0.016, 0.388, 0.016], 0, iron);
      m.block([s * 0.71, 0.32, i * 0.143], [0.016, 0.388, 0.016], 0, iron);
    }
  }
  return m.build();
}
