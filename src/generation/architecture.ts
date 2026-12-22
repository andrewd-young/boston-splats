import { random, seed, type Wall } from "./geography.ts";
import type { FrontageStyle, Neighborhood } from "./neighborhood.ts";

export type Shop = {
  tenant: number;
  independentEntry: boolean;
  depth: number;
  blade: boolean;
  striped: boolean;
};

// Sample outward in map space. A narrow return or an adjacent footprint
// can obstruct one end even when the midpoint has a deep sidewalk.
export function planFrontages(
  walls: Wall[],
  style: FrontageStyle,
  fixtures: string[][],
  clear: (x: number, z: number) => boolean,
) {
  const [, awnings, signs] = fixtures.find(([kind]) => kind === "retail") ?? [];
  for (const w of walls) {
    if (w.base || (!w.street && !w.rear)) continue;
    const [x, z] = w.a,
      dx = w.b[0] - x,
      dz = w.b[1] - z,
      length = Math.hypot(dx, dz);
    const fits = (depth: number) => {
      for (let i = 0; i <= 4; i++) {
        const u = 0.32 + ((length - 0.64) * i) / 4;
        for (let j = 1; j <= 3; j++) {
          const d = (depth * j) / 3;
          if (!clear(x + (dx * u + dz * d) / length, z + (dz * u - dx * d) / length)) return false;
        }
      }
      return true;
    };
    // Standard stoops project 2.2 m, fire escape landings 1.4 m.
    if (w.rear || w.entry) w.tight = !fits(w.rear ? 1.5 : 2.35);
    if (
      w.rear ||
      (w.kind !== "brick" && w.kind !== "shop" && !(w.kind === "commercial" && w.style?.apartment))
    )
      continue;
    if (
      length > 6 &&
      w.top >= 7 &&
      w.top <= 25 &&
      random("oriel:" + w.id)() < ((w.style ?? style).orielChance ?? 0) &&
      fits(0.85)
    )
      w.oriel = true;
    if (w.kind !== "shop" || length < 1.65 || w.top < 2.4) continue;
    const id = w.id + ":" + w.a.join(",");
    const draw = (key: string) => seed(key + id) / 2 ** 32;
    const depth = 1.08 + 0.48 * draw("depth");
    w.shop = {
      tenant: seed("tenant:" + id),
      independentEntry: !w.entry && length > 6 && fits(1.2),
      depth: length > 3 && draw("awning") < Number(awnings) && fits(depth + 0.3) ? depth : 0,
      blade: length > 6 && draw("blade") < Number(signs) && fits(1.5),
      striped: draw("stripe") < 0.26,
    };
  }
}

// Bind unique names once, before tile splitting. Allocate the other signs
// in stable spatial order and prefer the least repeated category nearby.
export function assignSigns(walls: Wall[], signs: Neighborhood["shopSigns"]) {
  if (!signs) return;
  const fronts = walls
    .filter((w) => w.kind === "commercial")
    .map((w) => ({
      w,
      x: (w.a[0] + w.b[0]) / 2,
      z: (w.a[1] + w.b[1]) / 2,
    }))
    .sort((a, b) => a.x - b.x || a.z - b.z);
  for (const {
    at: [x, z],
    panel,
  } of signs.addresses) {
    let best = 16,
      match: Wall | undefined;
    for (const f of fronts) {
      const distance = Math.hypot(f.x - x, f.z - z);
      if (distance < best && f.w.panel === undefined) {
        match = f.w;
        best = distance;
      }
    }
    if (match) match.panel = panel;
  }
  for (const { w, x, z } of fronts) {
    if (w.panel !== undefined || Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]) < 5) continue;
    // Leave space for glazed lobbies along continuous podium storefronts.
    const spacing = w.style?.signSpacing;
    if (
      spacing &&
      fronts.some((f) => f.w.panel !== undefined && Math.hypot(f.x - x, f.z - z) < spacing)
    )
      continue;
    const nearby = fronts.filter((f) => Math.hypot(f.x - x, f.z - z) < 32);
    const options = signs.generic.filter((p) => !nearby.some((f) => f.w.panel === p));
    if (options.length) w.panel = options[seed("fascia:" + w.id + w.a.join()) % options.length];
  }
}
