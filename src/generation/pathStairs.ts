import { grade, type Point } from "./geography.ts";

// Sample along the walking direction. A contour path can cross a steep hillside
// without climbing it. Preserve gentler ramps at either end of a steep section.
export function pathStairs(
  id: string,
  a: Point,
  b: Point,
  radius: number,
  mapped: boolean | "divided",
  height = grade,
) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length;
  const point = (u: number): Point => [a[0] + dx * u, a[1] + dz * u];
  const n = mapped ? 1 : Math.max(1, Math.floor(length / 4));
  const step = length / n;
  const runs: { start: number; end: number; direction: number }[] = [];
  for (let i = 0; i < n; i++) {
    const rise = height(...point((i + 1) * step)) - height(...point(i * step));
    if (!mapped && (step < 4 || Math.abs(rise) < 0.18 * step)) continue;
    const direction = Math.sign(rise);
    const prior = runs.at(-1);
    if (prior && prior.end === i && prior.direction === direction) prior.end++;
    else runs.push({ start: i, end: i + 1, direction });
  }
  return runs.flatMap(({ start, end, direction }) => {
    // Leave turning room where two paths meet at an acute angle.
    const divided = mapped === "divided";
    const inset = divided ? 0.38 : Math.min(radius * 1.7, (end - start) * step * 0.22);
    const low = start * step + inset,
      high = end * step - inset;
    const origin = point(direction > 0 ? low : high),
      target = point(direction > 0 ? high : low);
    const span = high - low,
      ux = dx * direction,
      uz = dz * direction;
    const at = (u: number, d = 0): Point => [
      origin[0] + ux * u + uz * d,
      origin[1] + uz * u - ux * d,
    ];
    const level = (u: number) => height(...at(u)) + 0.055;
    if (level(span) - level(0) < 0.24) return [];
    const width = radius - 0.06;
    const clear = width - 0.15;
    // Reserve space inside the cutout so adjacent runs cannot claim the
    // same approach. The outside edge follows the cross slope of the path.
    function approach(edge: number, sign: number) {
      const columns = 2 * Math.ceil(clear / 0.18);
      const pitch = (2 * clear) / columns;
      const path = Array.from(
        { length: columns + 1 },
        (_, i) => height(...at(edge, i * pitch - clear)) + 0.014,
      );
      const spread = Math.max(...path) - Math.min(...path);
      const length = Math.min(span * 0.19, 1.7, 0.34 + spread * 1.45);
      const join = edge + sign * length;
      const y = level(edge + sign * length * 0.45);
      // Keep triangles short as the cross slope flattens into the tread.
      const rows = Math.ceil(length / 0.24);
      const sample = (i: number, j: number) => path[i] + (y - path[i]) * (j / rows);
      function surface(u: number, d: number) {
        const v = Math.max(0, Math.min(columns, (d + clear) / pitch));
        const w = Math.max(0, Math.min(rows, (rows * sign * (u - edge)) / length));
        const i = Math.min(columns - 1, Math.floor(v));
        const j = Math.min(rows - 1, Math.floor(w));
        // Interpolate on the same diagonal as Batch.quad.
        const x = v - i,
          z = w - j;
        return (
          sample(i, j) * (1 - Math.max(x, z)) +
          sample(i + 1, j + 1) * Math.min(x, z) +
          (x > z ? sample(i + 1, j) * (x - z) : sample(i, j + 1) * (z - x))
        );
      }
      return { edge, join, y, pitch, path, rows, sample, surface };
    }
    const lower = approach(0, 1),
      upper = approach(span, -1);
    const run = upper.join - lower.join;
    const count = divided ? 2 : Math.max(1, Math.round(run / 6));
    const flights: {
      first: number;
      last: number;
      bottom: number;
      top: number;
      steps: number;
      tread: number;
      rise: number;
    }[] = [];
    for (let i = 0; i < count; i++) {
      const l = lower.join + (i * run) / count,
        r = lower.join + ((i + 1) * run) / count;
      const bottom = i === 0 ? lower.y : level(l),
        top = i === count - 1 ? upper.y : level(r);
      const steps = Math.max(1, Math.ceil((top - bottom) / 0.17));
      const landing = Math.min(0.6, Math.max(0, (r - l - steps * 0.275) / 2));
      const first = l + (i ? landing : 0),
        last = r - (i === count - 1 ? 0 : landing);
      flights.push({
        first,
        last,
        bottom,
        top,
        steps,
        tread: (last - first) / steps,
        rise: (top - bottom) / steps,
      });
    }
    const ring = [at(0, -width), at(span, -width), at(span, width), at(0, width)];
    function support(x: number, z: number) {
      const u = (x - origin[0]) * ux + (z - origin[1]) * uz;
      const d = (x - origin[0]) * uz - (z - origin[1]) * ux;
      if (u < -1e-7 || u > span + 1e-7 || Math.abs(d) > width) return;
      if (divided && u >= lower.join && u <= upper.join && Math.abs(d) < 0.06) return null;
      if (Math.abs(d) > clear) return null;
      if (u <= lower.join) return lower.surface(u, d) - height(x, z);
      if (u >= upper.join) return upper.surface(u, d) - height(x, z);
      for (const f of flights)
        if (u <= f.last) {
          const k = Math.max(0, Math.round((u - f.first) / f.tread));
          return f.bottom + k * f.rise - height(x, z);
        }
    }
    return [{ id, divided, origin, target, at, width, span, ring, flights, lower, upper, support }];
  });
}
export type PathStair = ReturnType<typeof pathStairs>[number];
