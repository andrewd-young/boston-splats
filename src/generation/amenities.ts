import { baysFor } from "./forecourt.ts";
import type { FrontageStyle } from "./neighborhood.ts";
import { seed, indexSite, tileKey, tileSize, type Site, type Wall } from "./geography.ts";

// Inferred street furniture gives way to a surveyed stop, dock or entrance.
const movable = new Set(["car", "globe", "lamp", "rack", "bin", "bench", "planter"]);
const yields = ({ kind, mapped, treeRun }: Site) =>
  !mapped && (movable.has(kind) || (kind === "tree" && treeRun !== undefined));

// Local +Z faces the street. Store half extents with each assembly so
// placement, contact shadows and the walker agree even across tile edges.
export function amenities(
  sites: Site[],
  walls: Wall[],
  rows: string[][],
  defaults: FrontageStyle,
  // Surveyed fixtures may stand on a mapped plaza or walk with room to pass.
  clear: (x: number, z: number, crowded?: boolean) => boolean,
  road: (x: number, z: number) => boolean,
) {
  const cells = new Map<string, Site[]>();
  for (const s of sites) indexSite(cells, s);
  function inside(s: Site, x: number, z: number, margin: number) {
    const [w, h] = s.footprint!,
      a = s.angle!,
      c = Math.cos(a),
      d = Math.sin(a);
    return (
      Math.abs((x - s.x) * c + (z - s.z) * d) < w + margin &&
      Math.abs((x - s.x) * d - (z - s.z) * c) < h + margin
    );
  }
  function fit(
    kind: string,
    x: number,
    z: number,
    angle: number,
    w: number,
    h: number,
    walk: number,
    variant = 0,
    surveyed = false,
    crowded = false,
  ) {
    const c = Math.cos(angle),
      d = Math.sin(angle);
    const site: Site = { kind, x, z, angle, radius: 0, footprint: [w, h], variant };
    if (surveyed) site.mapped = true;
    const displaced = new Set<Site>();
    for (const i of [-tileSize, 0, tileSize])
      for (const j of [-tileSize, 0, tileSize]) {
        for (const other of cells.get(tileKey(x + i, z + j)) ?? []) {
          if (
            kind === "board" &&
            other.kind === "board" &&
            Math.hypot(x - other.x, z - other.z) < 4
          )
            return false;
          const margin = other.footprint
            ? Math.hypot(...other.footprint) + 0.25
            : other.kind === "tree"
              ? crowded
                ? 0.6
                : 1
              : other.kind === "car"
                ? 1.15
                : other.kind === "border"
                  ? other.radius
                  : 0.58;
          if (!inside(site, other.x, other.z, margin)) continue;
          if (!crowded || !yields(other)) return false;
          displaced.add(other);
        }
      }
    const n = Math.ceil(w * 3),
      m = Math.ceil((2 * h + Math.abs(walk)) * 1.6);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const u = w * ((2 * i) / n - 1),
          v = -h + Math.min(0, walk) + ((2 * h + Math.abs(walk)) * j) / m;
        if (!clear(x + c * u + d * v, z + d * u - c * v, crowded)) return false;
      }
    if (displaced.size) {
      for (const list of [sites, ...cells.values()])
        for (let i = list.length - 1; i >= 0; i--) if (displaced.has(list[i])) list.splice(i, 1);
    }
    sites.push(site);
    indexSite(cells, site);
    return true;
  }
  // Search along the nominated curb only. Do not migrate a stop across the road.
  for (const [record, kind, a, b, yaw, id] of rows) {
    if (record !== "amenity") continue;
    const angle = +yaw,
      c = Math.cos(angle),
      d = Math.sin(angle);
    const [w, h] =
      kind === "cycle"
        ? [3.85, 1]
        : kind === "subway"
          ? [2.45, 1.25]
          : kind === "shelter"
            ? [2, 0.78]
            : [0.24, 0.21];
    // Look for open pavement first. On a crowded walk, stand closer to trees,
    // move inferred furniture, and let a dock sit behind the tree row.
    search: for (let i = 0; i <= 32; i++)
      for (const crowded of [false, true]) {
        const reach = h + (crowded && kind === "cycle" ? 2.4 : 1.4);
        for (const offset of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2]) {
          const shift = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
          const x = +a + c * shift + d * offset,
            z = +b + d * shift - c * offset;
          if (!road(x + d * reach, z - c * reach)) continue;
          if (fit(kind, x, z, angle, w, h, crowded ? -1.2 : -1.5, +id, true, crowded)) break search;
        }
      }
  }
  for (const { kind, x, z, angle = 0 } of sites) {
    if (kind !== "signal" && kind !== "junction") continue;
    const a =
      kind === "signal" ? Math.PI - angle : Math.cos(angle) > 0 ? Math.PI / 2 : -Math.PI / 2;
    const c = Math.cos(a),
      d = Math.sin(a);
    for (const u of [1.65, -1.65, 2.4, -2.4]) {
      const p = x + c * u,
        q = z + d * u;
      if (road(p + d * 1.6, q - c * 1.6) && fit("cabinet", p, q, a, 0.45, 0.32, -1.45)) break;
    }
  }
  for (const wall of walls) {
    const {
      shop,
      rear,
      base,
      tight,
      a: [x, z],
      b,
      id,
    } = wall;
    if (base || tight || (!shop && !rear)) continue;
    if (
      wall.store?.form === "office" ||
      wall.store?.form === "vacant" ||
      wall.store?.form === "market"
    )
      continue;
    const length = Math.hypot(b[0] - x, b[1] - z);
    const n = seed("furniture:" + id + ":" + wall.a.join());
    if (length < 4) continue;
    const a = Math.atan2(b[1] - z, b[0] - x),
      c = Math.cos(a),
      d = Math.sin(a);
    const { entry, bays } = baysFor(wall, wall.style ?? defaults, length);
    // Reserve the full middle bay for roll-up doors before considering bins.
    if (
      rear &&
      !shop &&
      wall.kind === "brick" &&
      length / bays >= 2.97 &&
      wall.top > 4 &&
      bays >= 3 &&
      n % 4 === 1
    ) {
      const bay = Math.floor(bays / 2),
        mid = ((bay + 0.5) * length) / bays;
      if (
        [-1.5, 0, 1.5].every((u) =>
          [0.25, 1.3, 2.6].every((v) =>
            clear(x + c * (mid + u) + d * v, z + d * (mid + u) - c * v),
          ),
        )
      )
        wall.loadingBay = bay;
    }
    if (n % 10 > (shop ? 6 : 2)) continue;
    for (const u of [shop ? 0.53 : 1.65, length - (shop ? 0.53 : 1.65)]) {
      const bay = Math.floor((u * bays) / length);
      if (
        wall.loadingBay !== undefined &&
        Math.abs(u - ((wall.loadingBay + 0.5) * length) / bays) < 3.2
      )
        continue;
      if (
        (bay === entry || (shop?.independentEntry && bay === bays - 1)) &&
        Math.abs(u - ((bay + 0.5) * length) / bays) < (shop ? 1.11 : 2.25)
      )
        continue;
      const v = shop ? 1.12 : 1.03;
      if (
        fit(
          shop ? "board" : "dumpster",
          x + c * u + d * v,
          z + d * u - c * v,
          a,
          shop ? 0.33 : 1.38,
          shop ? 0.35 : 0.7,
          1.5,
          shop?.format || shop?.cafe ? 0 : n % 3,
        )
      )
        break;
    }
  }
}
