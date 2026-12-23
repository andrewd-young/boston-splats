import { random, type Site } from "../generation/geography.ts";
import { frame, finish, type Batch } from "../render/geometry.ts";

// Join irregular sections sharing the same fracture directions. Bury the
// lowest ring on the local grade and flatten the exposed crown.
export function outcrop(batch: Batch, site: Site) {
  const { x, z, angle = 0, radius: height, footprint } = site;
  if (!footprint) return;
  const [w, d] = footprint;
  const { at } = frame(batch, [x, z], [x + Math.cos(angle), z + Math.sin(angle)]);
  const r = random("ledge:" + x + "," + z);
  const sides = 9;
  const rim = Array.from({ length: sides }, (_, i) => {
    const a = ((i + r() * 0.54) * Math.PI * 2) / sides;
    const reach = 1 + r() * 0.22;
    return [w * reach * Math.cos(a), d * reach * Math.sin(a)];
  });
  const lean = (r() - 0.5) * 0.55;
  const color = [0x897e79, 0x948982, 0x776e70, 0x847777][Math.floor(r() * 4)];
  const ring = (y: number, scale: number) =>
    rim.map(([u, v]) => {
      const size = scale * (0.89 + r() * 0.22);
      return at(u * size + w * lean * y, (y + (r() - 0.5) * 0.18) * height, v * size);
    });
  let lower = ring(-0.39, 0.92);
  for (const upper of [ring(0.21, 1), ring(0.69, 0.83), ring(0.93, 0.5)]) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      batch.quad(lower[i], lower[j], upper[j], upper[i], color, finish.conglomerate);
    }
    lower = upper;
  }
  for (let i = 1; i < sides - 1; i++) {
    batch.quad(lower[0], lower[i], lower[i + 1], lower[0], color, finish.conglomerate);
  }
}
