import type * as T from "three";
import type { Site } from "../generation/geography.ts";

type Check = (x: number, z: number) => boolean | undefined;

// Limbs stop short of nearby walls. Keep the twigs and leaves at their ends
// out of the rooms behind those walls too. Trees with open ground are untouched.
export function pruning({ x, z, crownSpace }: Site, blocked: Check) {
  const hemmed = crownSpace?.some(Number.isFinite);
  const touches = (p: T.Vector3, reach: number) => {
    if (blocked(p.x, -p.z)) return true;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      if (blocked(p.x + reach * Math.cos(a), -p.z + reach * Math.sin(a))) return true;
    }
    return false;
  };
  return {
    // Draw a point back toward the trunk until its leaves clear the wall.
    inset(p: T.Vector3, reach: number) {
      if (!hemmed) return p;
      const dx = x - p.x,
        dz = -z - p.z,
        steps = Math.ceil(Math.hypot(dx, dz) / 0.25);
      for (let i = 0; i < steps && touches(p, reach); i++) {
        p.x += dx / steps;
        p.z += dz / steps;
      }
      return p;
    },
    // Turn a shoot that grows into the wall back toward the light.
    turn(from: T.Vector3, axis: T.Vector3, length: number) {
      if (!hemmed || !blocked(from.x + axis.x * length, -from.z - axis.z * length)) return axis;
      axis.x *= -1;
      axis.z *= -1;
      return axis;
    },
  };
}
