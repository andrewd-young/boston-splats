import { baysFor } from "./forecourt.ts";
import { random, seed, type Wall } from "./geography.ts";
import type { FrontageStyle, Neighborhood } from "./neighborhood.ts";

export type Shop = {
  tenant: number;
  independentEntry: boolean;
  depth: number;
  blade: boolean;
  striped: boolean;
};

export type Elevation = {
  form: "sash" | "paired" | "arched" | "stone" | "loft";
  first: number;
  count: number;
};

export function continuesWall(a: Wall, b: Wall) {
  if (
    a.id !== b.id ||
    a.kind !== b.kind ||
    a.top !== b.top ||
    a.base !== b.base ||
    a.b[0] !== b.a[0] ||
    a.b[1] !== b.a[1]
  )
    return false;
  const dx = a.b[0] - a.a[0],
    dz = a.b[1] - a.a[1],
    u = b.b[0] - b.a[0],
    v = b.b[1] - b.a[1];
  return dx * u + dz * v > 0 && Math.abs(dx * v - dz * u) <= 0.04 * Math.hypot(dx + u, dz + v);
}

function facadeForm(w: Wall, span: number): Elevation["form"] {
  const identity = w.identity;
  if (identity?.finish === "stone") return "stone";
  if (identity?.row === "middle") return "sash";
  if (identity?.row === "end") return "paired";
  if (identity?.year && identity.year < 1900 && identity.finish === "masonry") return "arched";
  if (identity?.year && identity.year >= 2005 && identity.finish !== "brick") return "loft";
  if (identity?.mansard && span >= 21) return "sash";
  if (identity?.era === "later" && identity.use === "office") return "loft";
  if (identity?.era === "later" && identity.use === "home") return "paired";
  if ((w.kind === "shop" && span >= 21) || (w.kind === "commercial" && w.top > 26)) return "loft";
  const roll = seed("elevation:" + w.id) % 10;
  if (roll < 3) return "paired";
  if (roll < 5 && w.top < 26) return "arched";
  return roll < 7 ? "stone" : "sash";
}

// An imported wall can be split at a roof break or every few metres
// for streaming. Keep the upper-storey rhythm across shop boundaries.
function elevations(walls: Wall[], defaults: FrontageStyle) {
  for (let i = 0; i < walls.length;) {
    const a = walls[i++];
    if (
      !a.street ||
      a.rear ||
      a.base ||
      a.top < 6 ||
      !["brick", "shop", "commercial"].includes(a.kind)
    )
      continue;
    const start = i - 1;
    let span = Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
    while (i < walls.length) {
      const w = walls[i];
      if (!w.street || w.rear || !continuesWall(walls[i - 1], w)) break;
      span += Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      i++;
    }
    const form = facadeForm(a, span);
    let count = 0;
    for (let k = start; k < i; k++) {
      const w = walls[k];
      w.elevation = { form, first: count, count: 0 };
      count += baysFor(w, w.style ?? defaults, Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])).bays;
    }
    for (let k = start; k < i; k++) walls[k].elevation!.count = count;
  }
}

// Sample outward in map space. A narrow return or an adjacent footprint
// can obstruct one end even when the midpoint has a deep sidewalk.
export function planFrontages(
  walls: Wall[],
  style: FrontageStyle,
  fixtures: string[][],
  clear: (x: number, z: number) => boolean,
) {
  elevations(walls, style);
  // The atlas has four names per trade. Preserve the trade and change
  // only the name when the same sign would recur down the block.
  const tenants: Wall[][] = Array.from({ length: 16 }, () => []);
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
    // Reserve a 2.25 m sidewalk beyond the 2.2 m stoop. Rear landings project 1.4 m.
    if (w.rear || w.entry) w.tight = !fits(w.rear ? 1.5 : 4.45);
    if (
      w.rear ||
      (w.kind !== "brick" && w.kind !== "shop" && !(w.kind === "commercial" && w.style?.apartment))
    )
      continue;
    if (
      w.elevation?.form !== "loft" &&
      length > 6 &&
      w.top >= 7 &&
      w.top <= 25 &&
      random("oriel:" + w.id)() < ((w.style ?? style).orielChance ?? 0) &&
      fits(0.85)
    )
      w.oriel = true;
    // A parcel use alone cannot locate a storefront. Require a clear,
    // primary street frontage, leaving side walls and custom shops intact.
    const trade = w.identity?.trade;
    const store =
      trade &&
      w.kind === "brick" &&
      w.entry &&
      length >= 6 &&
      w.top >= 6 &&
      !w.tight &&
      !w.store &&
      (trade === "retail" || (w.elevation?.count ?? 0) >= 3);
    if ((!store && w.kind !== "shop") || length < 1.65 || w.top < 2.4) continue;
    const id = w.id + ":" + w.a.join(",");
    const draw = (key: string) => seed(key + id) / 2 ** 32;
    const depth = 1.08 + 0.48 * draw("depth");
    let tenant = seed("tenant:" + id);
    for (let i = 0; i < 3; i++) {
      if (!tenants[tenant % 16].some((other) => Math.hypot(other.a[0] - x, other.a[1] - z) < 36))
        break;
      tenant += 4;
    }
    tenants[tenant % 16].push(w);
    w.shop = {
      tenant,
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
    design,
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
    if (match) {
      match.panel = panel;
      match.store = design ?? signs.designs?.[panel];
    }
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
    if (options.length) {
      w.panel = options[seed("fascia:" + w.id + w.a.join()) % options.length];
      w.store = signs.designs?.[w.panel];
    }
  }
}
