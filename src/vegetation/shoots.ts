import { limbs } from "./skeleton.ts";

export const forks = 4,
  shootsPerFork = 6,
  shootsPerTree = limbs * forks * shootsPerFork;
// Metres over which distant shoots merge, the share left, and how many
// times shorter than that share each shrink is. leaf.glsl applies the same rule.
export const merge = [30, 62] as const,
  share = 0.5,
  shrink = 12;

// Spread neighbours apart, so any leading part still fills the crown. The
// stride is coprime with the count and near its golden section.
export function shootSlot(index: number) {
  return (index * 179) % shootsPerTree;
}
// No shoot on a tree this far away can have a visible slot past the result.
export function keptShoots(distance: number) {
  const t = Math.max(0, Math.min(1, (distance - merge[0]) / (merge[1] - merge[0])));
  const kept = 1 - (1 - share) * t * t * (3 - 2 * t);
  return Math.min(shootsPerTree, Math.ceil(shootsPerTree * kept * (1 + 1 / shrink)));
}
