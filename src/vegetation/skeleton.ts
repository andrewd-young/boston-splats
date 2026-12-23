import { treeHabit } from "../generation/trees.ts";
import * as T from "three";
import { random, xyz, type Site } from "../generation/geography.ts";
export const limbs = 12;
// Both levels start from exactly the same trunk and branch tips. Keep
// structural randomness independent of how many leaves a shoot carries.
export function skeleton(site: Site, level: number) {
  const { x, z, radius, garden, lawn, crownSpace } = site;
  const rand = random(x + "," + z);
  const habit = site.habit ?? treeHabit(site);
  const fastigiate = habit === "fastigiate";
  const broad = habit === "round" || habit === "vase";
  const width = fastigiate ? 0.43 : habit === "column" ? 0.71 : 1;
  const traits = fastigiate ? undefined : site.species;
  const spread = fastigiate
    ? Math.min(5.5, radius * (1.42 + rand() * 0.29))
    : radius *
      (traits?.spread ?? 1) *
      (garden ? 1.16 : lawn ? 1.47 + rand() * 0.62 : (broad ? 1.59 : 1.31) + rand() * 0.45);
  const height =
    spread *
    (traits?.height ?? 1) *
    (fastigiate ? 2.26 : habit === "column" ? 1.32 : habit === "vase" ? 0.96 : broad ? 0.84 : 1.14);
  const root = new T.Vector3(...xyz(x, site.level ?? level, z));
  const fork = root
    .clone()
    .add(
      new T.Vector3(
        (rand() - 0.5) * 0.67,
        (garden ? 1.15 : 2.15) + (traits?.lift ?? 0) + rand() * 0.7,
        (rand() - 0.5) * 0.67,
      ),
    );
  const tips = Array.from({ length: limbs }, (_, i) => {
    const angle = i * 2.4 + rand() * 0.99;
    const t = i / (limbs - 1);
    // Vase branches flare above a clear bole. Columnar crowns taper around a leader.
    const outline = fastigiate
      ? 0.14 + 0.045 * Math.sin(t * 4) - 0.105 * t ** 5
      : habit === "vase"
        ? 0.36 + 0.58 * Math.sin(t * 2.58)
        : habit === "column"
          ? 0.51 - 0.35 * t ** 3
          : Math.sqrt(1 - (i / limbs) ** 2) * 0.79;
    const desired = spread * (outline + (fastigiate ? 0.05 : 0.18) * rand());
    const space = crownSpace?.[Math.round((angle * 8) / Math.PI) % 16] ?? Infinity;
    const reach = Math.min(desired, Math.max(0.35, space - spread * 0.44));
    return fork
      .clone()
      .add(
        new T.Vector3(
          Math.cos(angle) * reach,
          height *
            (fastigiate
              ? 0.13 + 0.86 * t + rand() * 0.055
              : (lawn ? 0.29 : 0.46) + i * 0.084 + rand() * 0.31),
          Math.sin(angle) * reach,
        ),
      );
  });
  return { height, root, fork, spread, tips, rand, habit, width };
}
