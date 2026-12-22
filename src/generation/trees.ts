import { deck, random, type Site, type Span, type Wall } from "./geography.ts";

export type Habit = "round" | "oval" | "vase" | "column" | "fastigiate";
export type TreeMix = {
  street: readonly [Habit, ...Habit[]];
  lawn: readonly [Habit, ...Habit[]];
  courtSpacing?: number;
};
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
