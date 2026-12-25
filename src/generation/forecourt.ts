import {
  seed,
  indexSite,
  tileKey,
  tileSize,
  type Point,
  type Site,
  type Wall,
} from "./geography.ts";
import type { FrontageStyle } from "./neighborhood.ts";
import type { Polygon } from "polygon-clipping";

export function floorCount(w: Wall, style: FrontageStyle) {
  const levels = w.identity?.levels,
    h = w.top - w.base;
  if (levels && !w.base && h / levels >= 2.6 && h / levels <= 5.5) return levels;
  return Math.max(1, Math.round(h / style.floorHeight));
}

// Storeys a slope uncovers below the main floor. The first needs enough height
// for its window sills to clear the ground.
export function exposedStoreys(drop: number, storey: number, first: number) {
  return Math.max(0, Math.floor((drop - first) / storey) + 1);
}

// The same bay divisions drive the facade, its entry clearance and walking.
export function baysFor(w: Wall, style: FrontageStyle, length: number) {
  const target =
    w.kind === "stone" ? style.stoneBayWidth : style.bayWidth + (seed(w.id) % 5) * 0.16;
  const bays = Math.max(
    w.shop?.format === "dining" && length >= 2.85 ? 2 : 1,
    Math.round(length / target),
  );
  const entry = w.entry
    ? w.entryAt !== undefined
      ? Math.min(bays - 1, Math.floor(w.entryAt * bays))
      : seed(w.id) % 2
        ? 0
        : bays - 1
    : w.shop?.independentEntry
      ? bays - 1
      : -1;
  return { bays, entry };
}
export const landing = 0.96,
  tread = 0.29,
  terraceSteps = 4,
  rise = 0.16,
  steps = 6;
export const run = landing + (steps - 1) * tread;
export function stairHeight(d: number) {
  return -rise * Math.min(steps, Math.max(0, Math.ceil((run - d) / tread)));
}

export const highSteps = 9,
  stoopRun = landing + (highSteps - 1) * tread;
export const bevel = (l: number, r: number) => Math.min(0.84, (r - l) * 0.19);
export type Court = {
  tall?: boolean;
  style?: "garden" | "brasserie" | "terrace" | "cafe";
  gateLeft?: boolean;
  kind: "display" | "patio" | "bed" | "stairs" | "stoop";
  l: number;
  r: number;
  back: number;
  front: number;
  fenced: boolean;
};
// Wide terraces have a side aisle. Short frontages reserve a landing
// in front of the tables. The same opening drives paving, rail and walking.
export function patioPlan(c: Court) {
  const { l, r, back, front, gateLeft, style } = c;
  const floor = style === "terrace" ? -0.53 : style === "garden" ? 0.19 : 0.048;
  const aisle = r - l >= 3.14;
  const opening = Math.min(1.04, r - l - 0.22);
  const start = gateLeft ? l + 0.1 : r - 0.1 - opening,
    end = start + opening;
  const left = aisle && gateLeft ? end + 0.12 : l,
    right = aisle && !gateLeft ? start - 0.12 : r;
  const stop = aisle ? back + 0.11 : front - (floor < 0 ? 1.4 : r - l < 1.86 ? 0.74 : 0.78);
  const height = (depth: number) =>
    floor < 0
      ? (floor * Math.min(terraceSteps, 1 + Math.floor(Math.max(0, depth) / tread))) / terraceSteps
      : floor;
  return { floor, start, end, left, right, stop, aisle, height };
}
type Level = (x: number, z: number) => number | undefined;
export function forecourts(
  walls: Wall[],
  sites: Site[],
  defaults: FrontageStyle,
  clear: (x: number, z: number) => boolean,
) {
  const holes: Polygon[] = [];
  const occupied = new Map<string, Level[]>();
  const fixtures = new Map<string, Site[]>();
  for (const s of sites) indexSite(fixtures, s);
  function level(x: number, z: number) {
    for (const zone of occupied.get(tileKey(x, z)) ?? []) {
      const y = zone(x, z);
      if (y !== 0) return y;
    }
    return 0;
  }
  // Reserve explicitly mapped outdoor seating before inferred gardens and shops.
  const priority = (w: Wall) => (w.shop?.outdoor === "yes" ? 0 : w.shop?.outdoor === "-" ? 1 : 2);
  for (const w of walls.slice().sort((a, b) => priority(a) - priority(b))) {
    const style = w.style ?? defaults;
    const rules = style.courts;
    if (!rules) continue;
    const walk = rules.walk;
    if (w.base || !w.street || w.rear || (!w.shop && w.kind !== "brick") || w.top < 3) continue;
    const [x, z] = w.a,
      length = Math.hypot(w.b[0] - x, w.b[1] - z);
    if (length < 2.35 || length > 23) continue;
    const dx = (w.b[0] - x) / length,
      dz = (w.b[1] - z) / length;
    const point = (u: number, d: number): Point => [x + dx * u + dz * d, z + dz * u - dx * d];
    const { bays, entry } = baysFor(w, style, length);
    const width = length / bays;
    const key = w.id + ":" + w.a.join(",");
    const draw = (name: string) => seed(name + key) / 2 ** 32;
    const nearby: Site[] = [];
    const mid = point(length / 2, 1.5);
    const reach = Math.ceil((length / 2 + 6) / tileSize);
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++)
        nearby.push(...(fixtures.get(tileKey(mid[0] + i * tileSize, mid[1] + j * tileSize)) ?? []));
    function fit(c: Court) {
      const { l, r, front, back, kind } = c;
      if (r - l < 1.25) return false;
      // Reserve a through walk beyond the outer edge. Sample sloping returns too.
      const end = front + walk;
      const intervals = Math.ceil((r - l) / 1.15);
      for (let i = 0; i <= intervals; i++) {
        const u = l + ((r - l) * i) / intervals;
        for (let j = 0; j <= 4; j++) {
          const p = point(u, 0.12 + ((end - 0.12) * j) / 4);
          if (!clear(...p) || level(...p) !== 0) return false;
        }
      }
      for (const s of nearby) {
        const u = (s.x - x) * dx + (s.z - z) * dz,
          d = (s.x - x) * dz - (s.z - z) * dx;
        const margin = s.kind === "tree" ? 1.02 : s.kind === "car" ? 0 : 0.57;
        if (u > l - margin && u < r + margin && d > back - margin && d < front + margin)
          return false;
      }
      const ring = [
        point(l, back),
        point(l, front),
        point(r, front),
        point(r, back),
        point(l, back),
      ];
      if (kind === "stairs" || c.style === "terrace") holes.push([ring]);
      (w.courts ??= []).push(c);
      const patio = kind === "patio" ? patioPlan(c) : undefined;
      const zone: Level = (a, b) => {
        const u = (a - x) * dx + (b - z) * dz,
          d = (a - x) * dz - (b - z) * dx;
        if (u < l || u > r || d < back || d > front) return 0;
        if (kind === "display")
          return d > 0.08 + ((front - 0.08) * Math.min(u - l, r - u)) / bevel(l, r) ? 0 : undefined;
        if (patio) {
          if (u < patio.start + 0.045 || u > patio.end - 0.045 || d < patio.stop) return undefined;
          return patio.height(front - d);
        }
        if (kind === "bed" || u < l + 0.31 || u > r - 0.31) return undefined;
        if (kind === "stoop") return rise * Math.min(highSteps, Math.ceil((stoopRun - d) / tread));
        return stairHeight(d);
      };
      const xs = ring.map((p) => p[0]),
        zs = ring.map((p) => p[1]);
      for (let a = Math.min(...xs); a <= Math.max(...xs) + tileSize; a += tileSize)
        for (let b = Math.min(...zs); b <= Math.max(...zs) + tileSize; b += tileSize) {
          const k = tileKey(a, b);
          if (!occupied.has(k)) occupied.set(k, []);
          occupied.get(k)!.push(zone);
        }
      return true;
    }
    if (w.shop?.merchandise) continue;
    const dining = w.shop?.format === "dining";
    const preferred = w.shop?.outdoor ? style.patioStyle : undefined;
    const descend = preferred
      ? preferred === "terrace"
      : draw("areaway") < (dining ? 0.45 : rules.dropChance);
    if (w.shop && entry >= 0 && width > 2.45 && descend) {
      const m = (entry + 0.5) * width;
      fit({ kind: "stairs", l: m - 1.02, r: m + 1.02, back: -0.47, front: run, fenced: true });
    }
    if (
      !w.shop &&
      entry >= 0 &&
      width >= 2.55 &&
      w.top / floorCount(w, style) >= 3.88 &&
      draw("stoop") < (rules.highStoopChance ?? 0)
    ) {
      const m = (entry + 0.5) * width;
      fit({ kind: "stoop", l: m - 1.13, r: m + 1.13, back: 0, front: stoopRun, fenced: true });
    }

    if (dining && w.shop?.outdoor !== "no" && entry >= 0) {
      const stairs = w.courts?.some((c) => c.kind === "stairs");
      const theme = draw("patio");
      const center = (entry + 0.5) * width,
        gap = stairs ? 1.16 : Math.min(0.96, width / 2 + 0.06);
      const sides = [
        [0.18, center - gap],
        [center + gap, length - 0.18],
      ].sort(([a, b], [c, d]) => d - c - (b - a));
      // Rotate a single two-top on narrow returns. Try the full fence line
      // first, then pull it away from a tree or the neighboring steps.
      const roomy =
        preferred === "brasserie"
          ? "brasserie"
          : theme < 0.48
            ? "garden"
            : theme < 0.83
              ? "brasserie"
              : "cafe";
      placement: for (const [l, r] of sides) {
        if (r - l < 1.22) continue;
        const gateLeft = l > center;
        for (const front of [4.65, 3.85, 3.15, 2.52, 2.05, 1.72]) {
          for (const trim of [0, 0.42, 0.84, 1.26]) {
            const span = r - l - trim;
            const narrow = span < 1.86;
            if (span < 1.22 || (narrow && front < 2.52)) break;
            const style = narrow || front < 2.52 ? "cafe" : stairs ? "terrace" : roomy;
            if (
              fit({
                kind: "patio",
                style,
                l: gateLeft ? l : l + trim,
                r: gateLeft ? r - trim : r,
                front,
                back: 0.12,
                fenced: true,
                gateLeft,
              })
            )
              break placement;
          }
        }
      }
      const patio = w.courts?.find((c) => c.kind === "patio");
      if (patio && w.shop) {
        if (patio.style === "garden" || patio.style === "terrace") w.shop.depth = 0;
        if (patio.style === "brasserie" && !w.tight) {
          w.shop.depth = Math.min(2.45, patio.front - 0.18);
          w.shop.blade = false;
          w.shop.striped = false;
        }
        continue;
      }
    }
    // Full-width beds would block a mapped central door.
    if (entry > 0 && entry < bays - 1) continue;
    const l = entry === 0 ? width + 0.18 : 0.28,
      r = entry === bays - 1 ? length - width - 0.18 : length - 0.28;
    if (
      !dining &&
      w.shop &&
      r - l > 2.1 &&
      w.top >= 7 &&
      draw("project") < (style.displayBayChance ?? 0)
    ) {
      const tall = w.top > 10 && draw("tier") < 0.76;
      if (
        fit({
          kind: "display",
          l,
          r,
          back: 0,
          front: 0.86 + draw("depth") * 0.56,
          tall,
          fenced: false,
        })
      )
        continue;
    }
    if (draw("garden") >= rules.bedChance) continue;
    const raised = w.courts?.some((c) => c.kind === "stoop");
    const fenced = draw("iron") < rules.fenceChance;
    for (const depth of w.shop
      ? [rules.depth, 0.82]
      : [rules.gardenDepth, Math.min(rules.gardenDepth, 3), rules.depth, 0.82]) {
      // Leave a light well and a maintenance strip at exposed basement windows.
      const back = raised && depth >= 2 ? 0.86 : 0.2;
      if (!fit({ kind: "bed", l, r, back, front: 0.2 + depth, fenced })) continue;
      if (depth >= 2.7 && r - l > 3.8 && draw("sapling") < rules.treeChance) {
        const [a, b] = point((l + r) / 2, depth - 0.38);
        if (nearby.every((s) => s.kind !== "tree" || (s.x - a) ** 2 + (s.z - b) ** 2 > 25)) {
          const tree = { kind: "tree", x: a, z: b, radius: 1.56, garden: true };
          sites.push(tree);
          indexSite(fixtures, tree);
        }
      }
      break;
    }
  }
  return { holes, level };
}
