import { finish, frame, type Batch } from "../render/geometry.ts";
import { random, type Point } from "../generation/geography.ts";

// A crossing runs curb to curb. Each corner samples the same road crown
// as the asphalt below it, including on angled streets.
export function crosswalk(
  batch: Batch,
  from: Point,
  to: Point,
  onRoad: (x: number, z: number) => boolean,
  roadLevel: (x: number) => number,
  approach = false,
) {
  const { at, length } = frame(batch, from, to);
  const rand = random("crosswalk:" + from.join(",") + ":" + to.join(","));
  function paint(t: number, d: number) {
    const side = (d + 1.48) / 2.96;
    const l = start + (end - start) * t;
    const r = farStart + (farEnd - farStart) * t;
    const u = l + (r - l) * side;
    const p = at(u, 0.004, d);
    p[1] += roadLevel(p[0]);
    return p;
  }

  function stripe(l: number, r: number, front: number, back: number, color: number) {
    const a = paint(l, front),
      b = paint(r, front),
      c = paint(r, back),
      d = paint(l, back);
    if ([a, b, c, d].every(([x, , z]) => onRoad(x, -z)))
      batch.quad(a, b, c, d, color, finish.roadPaint);
  }
  // Sample both sides independently so a diagonal crossing meets the
  // curb at both corners. Stop bars retain their exact surveyed span.
  function limit(start: number, sign: number, d: number) {
    if (approach) return start;
    function inside(u: number) {
      const [x, , z] = at(u, 0, d);
      return onRoad(x, -z);
    }
    let low = -Math.min(length / 2, 3),
      high = 3;
    if (!inside(start + sign * low) || inside(start + sign * high)) return start;
    for (let i = 0; i < 8; i++) {
      const mid = (low + high) / 2;
      if (inside(start + sign * mid)) low = mid;
      else high = mid;
    }
    return start + sign * (low - 0.09);
  }
  const start = limit(0, -1, -1.48),
    end = limit(length, 1, -1.48),
    farStart = limit(0, -1, 1.48),
    farEnd = limit(length, 1, 1.48);
  if (approach) {
    stripe(0, 1, 0.23, -0.23, 0xdad6ca);
    return;
  }
  const span = (end - start + farEnd - farStart) / 2;
  const count = Math.round(span / 0.89);
  if (count < 2 || Math.min(end - start, farEnd - farStart) < 1) return;
  const pitch = 1 / (count - 0.5);
  for (let i = 0; i < count; i++) {
    const u = i * pitch;
    stripe(u, u + pitch * 0.5, 1.28, -1.28, rand() > 0.3 ? 0xcac7ba : 0xb1ad9f);
  }
  // Short equal sections follow the road crown without a tiny tail piece.
  const pieces = Math.ceil(span / 1.5);
  for (let i = 0; i < pieces; i++)
    for (const d of [-1.48, 1.28]) stripe(i / pieces, (i + 1) / pieces, d + 0.2, d, 0xcac7ba);
}
