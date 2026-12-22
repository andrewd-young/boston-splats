import { frame, type Batch } from "../render/geometry.ts";
import { random, type Point } from "../generation/geography.ts";

// A crossing runs curb to curb. Each corner samples the same road crown
// as the asphalt below it, including on angled streets.
export function crosswalk(
  batch: Batch,
  from: Point,
  to: Point,
  onRoad: (x: number, z: number) => boolean,
  roadLevel: (x: number) => number,
) {
  const { at, length } = frame(batch, from, to);
  const rand = random("crosswalk:" + from.join(",") + ":" + to.join(","));
  function paint(u: number, d: number) {
    const p = at(u, 0.007, d);
    p[1] += roadLevel(p[0]);
    return p;
  }
  const count = Math.floor(length / 0.89);
  const start = (length - (count - 1) * 0.89 - 0.42) / 2;
  for (let i = 0; i < count; i++) {
    const u = start + i * 0.89;
    const color = rand() > 0.3 ? 0xbfbbae : 0xaaa69a;
    const a = paint(u, 1.28),
      b = paint(u + 0.42, 1.28),
      c = paint(u + 0.42, -1.28),
      d = paint(u, -1.28);
    if ([a, b, c, d].every(([x, , z]) => onRoad(x, -z))) batch.quad(a, b, c, d, color);
  }
}
