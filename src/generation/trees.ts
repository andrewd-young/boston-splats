import { deck, random, type Site, type Span, type Wall } from "./geography.ts";

export type Habit = "round" | "oval" | "vase" | "column" | "fastigiate";
export type TreeMix = {
  street: readonly [Habit, ...Habit[]];
  lawn: readonly [Habit, ...Habit[]];
  courtSpacing?: number;
};
// Relative crown spread, vertical reach, foliage fill and fork lift in metres.
// Both draw distances consume the same inventory traits and branch skeleton.
export type Species = {
  habit: Habit;
  spread: number;
  height: number;
  fill: number;
  lift: number;
  warmth: number;
};
function form(
  habit: Habit,
  spread: number,
  height: number,
  fill: number,
  lift: number,
  warmth: number,
): Species {
  return { habit, spread, height, fill, lift, warmth };
}
const species: Record<string, Species> = {
  locust: form("round", 1.03, 0.95, 0.82, 0.32, 1.14),
  elm: form("vase", 1.06, 1.1, 0.94, 0.78, 0.73),
  zelkova: form("vase", 0.94, 1, 1, 0.2, 0.62),
  oak: form("round", 1.08, 1.02, 1.03, 0.08, 0.53),
  linden: form("oval", 1, 0.94, 1.05, -0.11, 0.88),
  maple: form("round", 0.94, 1.07, 1.04, 0, 0.67),
  ginkgo: form("column", 0.95, 1.06, 0.91, 0.18, 1.1),
  pear: form("column", 0.91, 0.87, 1.06, -0.14, 0.55),
  sweetgum: form("oval", 0.92, 1.1, 1, 0.2, 0.73),
  plane: form("round", 1.07, 1.1, 0.98, 0.55, 0.91),
  ash: form("oval", 1, 1, 0.91, 0.27, 0.68),
};
export function inventoryTrees(sites: Site[], records: string[][]) {
  const trees = new Map<string, Site>();
  for (const site of sites)
    if (site.kind === "tree" && !site.garden) trees.set(site.x + "," + site.z, site);
  const vacant = new Set<Site>();
  for (const [kind, x, z, name, diameter] of records) {
    if (kind !== "tree") continue;
    const tree = trees.get(+x + "," + +z);
    if (!tree) continue;
    if (name === "empty") {
      vacant.add(tree);
      continue;
    }
    tree.species = species[name];
    tree.mapped = true;
    // DBH is a diameter in inches. Bound unreliable measurements and saplings.
    if (+diameter > 0) tree.trunkRadius = Math.max(0.065, Math.min(0.54, +diameter * 0.0127));
  }
  return vacant;
}
type MixAt = (x: number, z: number) => TreeMix | undefined;
type Check = (x: number, z: number) => boolean | undefined;

// A sheltered walk needs a clear route behind the pit and an uninterrupted
// approach at each doorway. Use actual wall segments, including rear faces.
export function courtyardTrees(
  walls: Wall[],
  mixAt: MixAt,
  clear: Check,
  place: (s: Site, spacing: number) => boolean,
) {
  for (const { a, b, id, entry, base } of walls) {
    if (base || entry) continue;
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2;
    const spacing = mixAt(x, z)?.courtSpacing;
    if (!spacing) continue;
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    if (length < 6) continue;
    const nx = dz / length,
      nz = -dx / length;
    const u = x + nx * 3.6,
      v = z + nz * 3.6;
    if (!mixAt(u, v)?.courtSpacing || !clear(u, v)) continue;
    if (![1.25, 2.6, 4.6, 6.4, 8].every((d) => clear(x + nx * d, z + nz * d))) continue;
    const rand = random("court tree:" + id + ":" + a.join(","));
    place(
      { kind: "tree", x: u, z: v, angle: Math.atan2(-nx, -nz), radius: 2.05 + rand() * 0.7 },
      spacing,
    );
  }
}

// Resolve once at compilation. A run shares its silhouette, while each site
// retains its own dimensions, branches, leaf variation and motion.
export function treeHabit(s: Site, mix?: TreeMix, underDeck = false): Habit {
  if (s.garden) return "round";
  const id = s.x + "," + s.z;
  if (!underDeck && s.radius >= 2) {
    if (s.stripWidth !== undefined && s.stripWidth < 3) return "fastigiate";
    if (s.species) return s.species.habit;
    if (mix) {
      const choices = s.lawn ? mix.lawn : mix.street;
      const row = s.treeRun;
      if (row !== undefined)
        return choices[((row % choices.length) + choices.length) % choices.length];
      return choices[Math.floor(random("mix:" + id)() * choices.length)];
    }
    if (!s.lawn) {
      const tight = s.crownSpace?.some((d) => d < 3.6);
      if (random("upright:" + id)() < (tight ? 0.23 : 0.045)) return "fastigiate";
    }
  }
  const p = random("habit:" + id)();
  return p < 0.43 ? "round" : p < 0.64 ? "oval" : p < 0.84 ? "vase" : "column";
}

export function planTrees(sites: Site[], spans: Span[], blocked: Check, mixAt: MixAt) {
  // Both render distances share the same clearance around walls and
  // elevated paths. Avoid tracing rays for distant lawn trees.
  const raised = spans.filter((s) => Math.max(s.start, s.end) > 1);
  for (const s of sites)
    if (s.kind === "tree") {
      const reach = s.radius * 2.7;
      const nearby = raised.filter(
        (r) =>
          s.x + reach >= r.minX &&
          s.x - reach <= r.maxX &&
          s.z + reach >= r.minZ &&
          s.z - reach <= r.maxZ,
      );
      const mix = mixAt(s.x, s.z);
      if (!s.lawn || nearby.length || mix)
        s.crownSpace = Array.from({ length: 16 }, (_, i) => {
          const a = (i * Math.PI) / 8;
          const dx = Math.cos(a),
            dz = -Math.sin(a);
          for (let d = 0.6; d <= s.radius * 2.7; d += 0.6) {
            const x = s.x + dx * d,
              z = s.z + dz * d;
            if (blocked(x, z)) return d;
            if (nearby.length && deck(nearby, x, z) !== undefined) return Math.max(0, d - 0.85);
          }
          return Infinity;
        });
      s.habit = treeHabit(s, mix, nearby.length > 0);
    }
}

export function trunkRadius(site: Site) {
  return (
    site.trunkRadius ??
    ((site.habit ?? treeHabit(site)) === "fastigiate" ? 0.73 : 1) *
      site.radius *
      (site.lawn ? 0.081 : site.garden ? 0.049 : 0.069)
  );
}
