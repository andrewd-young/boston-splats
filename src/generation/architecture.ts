import { random, seed, type Wall } from "./geography.ts";
import type { FrontageStyle } from "./neighborhood.ts";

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
    if (!w.street || w.rear || w.base || (w.kind !== "brick" && w.kind !== "shop")) continue;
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
