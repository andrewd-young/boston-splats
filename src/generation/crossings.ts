import type { Point, Span } from "./geography.ts";

export type Run = {
  a: Point;
  b: Point;
  start: number;
  end: number;
  width: number;
  screened?: boolean;
  dock?: boolean;
  landing?: boolean;
};
type Section = { point: Point; y: number; normal: Point; opening?: number };
const length = ({ a, b }: Run) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function tangent(s: Run): Point {
  const d = length(s);
  if (!d) throw new Error("Zero length crossing");
  return [(s.b[0] - s.a[0]) / d, (s.b[1] - s.a[1]) / d];
}
function normal(s: Run): Point {
  const [x, z] = tangent(s);
  return [z, -x];
}

// A short access ramp can terminate at the side of a wider bridge.
// Snap its end to the fascia and interrupt both curb and railing there.
function junctions(rows: Run[]) {
  const gaps = new Map<Run, Section[]>();
  for (const road of rows) {
    if (road.width <= 5 || road.start !== road.end) continue;
    const [u, v] = tangent(road),
      n = normal(road);
    for (const ramp of rows) {
      if (ramp.width >= road.width || ramp.start !== road.start) continue;
      const [x, z] = [ramp.a[0] - road.a[0], ramp.a[1] - road.a[1]];
      const along = x * u + z * v,
        out = x * v - z * u,
        sign = Math.sign(out);
      if (
        along <= ramp.width ||
        along >= length(road) - ramp.width ||
        Math.abs(Math.abs(out) - road.width) > 0.6
      )
        continue;
      const [rx, rz] = tangent(ramp);
      if (sign * (rx * v - rz * u) < 0.99) continue;
      const center = (t: number): Point => [road.a[0] + u * t, road.a[1] + v * t];
      const [a, b] = center(along);
      ramp.a = [a + sign * road.width * v, b - sign * road.width * u];
      const list = gaps.get(road) ?? [];
      list.push(
        { point: center(along - ramp.width), y: road.start, normal: n, opening: sign },
        { point: center(along + ramp.width), y: road.start, normal: n },
      );
      gaps.set(
        road,
        list.sort((l, r) => (l.point[0] - r.point[0]) * u + (l.point[1] - r.point[1]) * v),
      );
    }
  }
  return gaps;
}

// Source rows are ordered centerlines. Keep a common cross section at each
// connection. Round tight returns before offsetting either side of the deck.
export function crossings(input: Run[], bendRadius = 3.3) {
  const rows = input.map((row) => ({ ...row }));
  const gaps = junctions(rows);
  const result: Span[] = [];
  for (let first = 0; first < rows.length;) {
    let last = first;
    while (last + 1 < rows.length) {
      const p = rows[last],
        q = rows[last + 1];
      if (
        p.dock !== q.dock ||
        p.landing !== q.landing ||
        p.screened !== q.screened ||
        p.width !== q.width ||
        p.end !== q.start ||
        p.b[0] !== q.a[0] ||
        p.b[1] !== q.a[1]
      )
        break;
      last++;
    }
    // Collapse a short terminal dogleg before offsetting. Its surveyed
    // endpoint stays fixed without pinching the entire crossing.
    if (last > first && length(rows[last]) < rows[last].width) {
      const prev = rows[last - 1],
        end = rows[last];
      rows.splice(last - 1, 2, { ...prev, b: end.b, end: end.end });
      last--;
    }
    const head = rows[first],
      tail = rows[last];
    let width = head.width;
    const sections: Section[] = [{ point: head.a, y: head.start, normal: normal(head) }];
    for (let j = first; j < last; j++) {
      const p = rows[j],
        q = rows[j + 1];
      sections.push(...(gaps.get(p) ?? []));
      const [x, z] = p.b,
        [u, v] = tangent(p),
        [a, b] = tangent(q);
      const angle = Math.atan2(u * b - v * a, u * a + v * b);
      if (Math.abs(angle) < 0.055) {
        const k = 1 + u * a + v * b;
        sections.push({ point: p.b, y: p.end, normal: [(v + b) / k, -(u + a) / k] });
        continue;
      }
      const half = Math.tan(Math.abs(angle) / 2);
      const trim = Math.min(
        (p.screened ? 13 : bendRadius) * half,
        length(p) * (j === first ? 0.87 : 0.49),
        length(q) * (j + 1 === last ? 0.87 : 0.49),
      );
      const radius = trim / half;
      // A tight switchback can have less than two nominal half-widths
      // between its parallel runs. Keep the inside rail from folding over.
      width = Math.min(width, radius - 0.09);
      if (width <= 0) throw new Error("Crossing turn too tight at " + p.b);
      const sign = Math.sign(angle);
      const cx = x - u * trim - sign * v * radius,
        cz = z - v * trim + sign * u * radius;
      const n = Math.ceil(Math.abs(angle) / 0.145);
      const entry = p.end - ((p.end - p.start) * trim) / length(p);
      const exit = q.start + ((q.end - q.start) * trim) / length(q);
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          theta = angle * t;
        const nx = v * Math.cos(theta) + u * Math.sin(theta),
          nz = v * Math.sin(theta) - u * Math.cos(theta);
        // Ease the gradient across the turn, keeping sharp landings level.
        const landing =
          length(p) < 3.5 && j > first
            ? (p.start + p.end) / 2
            : length(q) < 3.5 && j + 1 < last
              ? (q.start + q.end) / 2
              : p.end;
        const y =
          entry === exit && entry === p.end
            ? entry
            : Math.abs(angle) > 1
              ? landing
              : entry * (1 - t) ** 2 + 2 * t * (1 - t) * p.end + exit * t * t;
        sections.push({
          point: [cx + sign * radius * nx, cz + sign * radius * nz],
          normal: [nx, nz],
          y,
        });
      }
    }
    sections.push(...(gaps.get(tail) ?? []));
    sections.push({ point: tail.b, y: tail.end, normal: normal(tail) });
    // Ease low pedestrian spans into the path at both ends. Timber docks
    // have a free end over the water and retain their planked profile.
    if (head.start > 0 && head.start < 0.55 && !head.dock && head.start === tail.end) {
      for (const start of [true, false]) {
        const i = start ? 0 : sections.length - 1;
        const end = sections[i],
          next = sections[i + (start ? 1 : -1)];
        const [x, z] = end.point;
        const dx = next.point[0] - x,
          dz = next.point[1] - z;
        const t = Math.min(0.4, 3.6 / Math.hypot(dx, dz));
        sections.splice(start ? 1 : i, 0, { ...end, point: [x + dx * t, z + dz * t] });
        end.y = 0;
      }
    }
    const summit = head.screened ? Math.max(...sections.map((s) => s.y)) : undefined;
    let distance = 0;
    for (let i = 1; i < sections.length; i++) {
      const { point: a, y: start, normal: na } = sections[i - 1],
        { point: b, y: end, normal: nb } = sections[i];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const pad = width * 1.01;
      result.push({
        a,
        b,
        start,
        end,
        width,
        na,
        nb,
        distance,
        dock: head.dock,
        landing: head.landing,
        screened: head.screened,
        screenTop: start === summit && end === summit,
        treads:
          head.screened && start !== end ? Math.ceil(Math.abs(end - start) / 0.16) : undefined,
        opening: sections[i - 1].opening,
        length: d,
        last: i === sections.length - 1,
        minX: Math.min(a[0], b[0]) - pad,
        maxX: Math.max(a[0], b[0]) + pad,
        minZ: Math.min(a[1], b[1]) - pad,
        maxZ: Math.max(a[1], b[1]) + pad,
      });
      distance += d;
    }
    first = last + 1;
  }
  return result;
}
