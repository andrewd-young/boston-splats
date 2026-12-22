import * as T from "three";
import { random, xyz, type Site } from "../generation/geography.ts";
export const limbs = 12;
// Both levels start from exactly the same trunk and branch tips. Keep
// structural randomness independent of how many leaves a shoot carries.
export function skeleton({ x, z, radius, lawn, garden, crownSpace }: Site, level: number) {
  const rand = random(x + "," + z);
  const form = random("habit:" + x + "," + z);
  const sample = form();
  const habit =
    garden || sample < 0.43 ? "round" : sample < 0.64 ? "oval" : sample < 0.84 ? "vase" : "column";
  const broad = habit === "round" || habit === "vase";
  const width = habit === "column" ? 0.71 : 1;
  const spread =
    radius * (garden ? 1.16 : lawn ? 1.47 + rand() * 0.62 : (broad ? 1.59 : 1.31) + rand() * 0.45);
  const height =
    spread * (habit === "column" ? 1.32 : habit === "vase" ? 0.96 : broad ? 0.84 : 1.14);
  const root = new T.Vector3(...xyz(x, level, z));
  const fork = root
    .clone()
    .add(
      new T.Vector3(
        (rand() - 0.5) * 0.67,
        (garden ? 1.15 : 2.15) + rand() * 0.7,
        (rand() - 0.5) * 0.67,
      ),
    );
  const tips = Array.from({ length: limbs }, (_, i) => {
    const angle = i * 2.4 + rand() * 0.99;
    const t = i / (limbs - 1);
    // Vase branches flare above a clear bole. Columnar crowns taper around a leader.
    const outline =
      habit === "vase"
        ? 0.36 + 0.58 * Math.sin(t * 2.58)
        : habit === "column"
          ? 0.51 - 0.35 * t ** 3
          : Math.sqrt(1 - (i / limbs) ** 2) * 0.79;
    const desired = spread * (outline + 0.18 * rand());
    const space = crownSpace?.[Math.round((angle * 8) / Math.PI) % 16] ?? Infinity;
    const reach = Math.min(desired, Math.max(0.35, space - spread * 0.44));
    return fork
      .clone()
      .add(
        new T.Vector3(
          Math.cos(angle) * reach,
          height * ((lawn ? 0.29 : 0.46) + i * 0.084 + rand() * 0.31),
          Math.sin(angle) * reach,
        ),
      );
  });
  return { root, fork, spread, tips, rand, habit, width };
}
