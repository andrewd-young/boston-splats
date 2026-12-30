import { xyz, type Point, type Span } from "../generation/geography.ts";
import { finish, type Batch } from "../render/geometry.ts";

type Position = (along: number, across: number) => ReturnType<typeof xyz>;
type SymbolName = "L" | "R" | "A" | "B" | "T" | "bike" | "bus" | "only" | "lane";
const cells = { L: 0, R: 0, A: 1, B: 1, T: 2, bike: 3, bus: 4, only: 5, lane: 6 };
export function stencil(
  batch: Batch,
  at: Position,
  name: SymbolName,
  width: number,
  length: number,
  bus = false,
) {
  const w = width / 2,
    l = length / 2,
    cell = cells[name];
  const flip = name === "R" || name === "B";
  const x = cell % 4,
    y = Math.floor(cell / 4);
  const base = batch.courses.length;
  batch.quad(
    at(-l, -w),
    at(-l, w),
    at(l, w),
    at(l, -w),
    0xece7d9,
    bus ? finish.busSymbol : finish.roadSymbol,
  );
  for (let i = 0; i < 4; i++) {
    batch.courses[base + i * 3] = (x + Number((i === 1 || i === 2) !== flip)) / 4;
    batch.courses[base + i * 3 + 1] = 1 - (y + Number(i < 2)) / 2;
  }
}

// Positive offsets are to the right of the SAM centreline. Negative edge
// allowances include parking. With a travel direction, the innermost
// 1.55 m of that space is a bike lane. Positive allowances are bike-only.
export function lanePlan(rows: string[][]) {
  const reserved = new Set<string>();
  const runs = rows.map(
    ([, id, , , , w, f, b, l, r, ld, rd, busF, busB, forward, backward, ...coords]) => {
      if (+l >= 0) reserved.add(id + ":-1");
      if (+r >= 0) reserved.add(id + ":1");
      const path: Point[] = [];
      for (let i = 0; i < coords.length; i += 2) path.push([+coords[i], +coords[i + 1]]);
      return {
        width: +w,
        f: +f,
        b: +b,
        left: +l,
        right: +r,
        ld: +ld,
        rd: +rd,
        busF: +busF,
        busB: +busB,
        forward,
        backward,
        path,
      };
    },
  );
  return { runs, reserved };
}

function section(width: number, left: number, right: number, f: number, b: number) {
  const lo = -width + Math.abs(left),
    hi = width - Math.abs(right),
    step = (hi - lo) / (f + b);
  return { lo, hi, step, center: lo + b * step };
}

// A bridge and a street can end at different survey stations. Join only
// aligned two-way approaches and carry their lane split up the ramp.
export function joinApproaches(
  spans: Span[],
  runs: ReturnType<typeof lanePlan>["runs"],
  level: (x: number) => number,
) {
  for (const s of spans) {
    if (s.width <= 5) continue;
    for (const end of [false, true]) {
      if (end ? !s.last || s.end !== 0 : s.distance !== 0 || s.start !== 0) continue;
      const [x, z] = end ? s.b : s.a;
      const [nx, nz] = end ? s.nb : s.na;
      for (const { path, width, left, right, b, f } of runs) {
        if (!f || !b) continue;
        for (const i of [0, path.length - 1]) {
          if (Math.hypot(path[i][0] - x, path[i][1] - z) > 4) continue;
          const [u, v] = path[i ? i - 1 : 1];
          const along = (v - z) * nx - (u - x) * nz;
          if ((end ? along : -along) <= 0.96 * Math.hypot(u - x, v - z)) continue;
          const split = section(width, left, right, f, b).center;
          const offset = (i ? -1 : 1) * Math.sign(along) * split;
          if (Math.abs(offset) + 0.35 > s.width - 2.8) continue;
          path[i] = [x, z];
          if (end) {
            s.end = level(x);
            s.dividerEnd = offset;
          } else {
            s.start = level(x);
            s.dividerStart = offset;
          }
        }
      }
    }
  }
}

export function laneMarkings(
  batch: Batch,
  runs: ReturnType<typeof lanePlan>["runs"],
  onRoad: (x: number, z: number) => boolean,
  level: (x: number) => number,
) {
  for (const { width, f, b, left, right, ld, rd, busF, busB, forward, backward, path } of runs) {
    const { lo, hi, step, center } = section(width, left, right, f, b);
    let distance = 0;
    const stations = path.map(([x, z], i) => {
      const [u, v] = path[i + 1] ?? path[i];
      const length = Math.hypot(u - x, v - z);
      const station = {
        x,
        z,
        start: distance,
        length,
        dx: length ? (u - x) / length : 0,
        dz: length ? (v - z) / length : 0,
      };
      distance += length;
      return station;
    });
    // Bisect adjacent tangents to join stripes even through angled bends.
    const edges = stations.map(({ x, z }, i) => {
      const a = stations[Math.max(i - 1, 0)],
        c = stations[Math.min(i, stations.length - 2)];
      const scale = 1 / Math.max(0.8, 1 + a.dx * c.dx + a.dz * c.dz);
      return { x, z, nx: (a.dz + c.dz) * scale, nz: -(a.dx + c.dx) * scale };
    });
    function stripe(offset: number, color: number, dashed = false) {
      const l = offset - 0.062,
        r = offset + 0.062;
      for (let i = 0; i < stations.length - 1; i++) {
        const { start, length } = stations[i];
        const a = edges[i],
          c = edges[i + 1];
        function at(s: number, d: number) {
          const t = (s - start) / length;
          const x = a.x + d * a.nx + (c.x - a.x + d * (c.nx - a.nx)) * t;
          const z = a.z + d * a.nz + (c.z - a.z + d * (c.nz - a.nz)) * t;
          return xyz(x, level(x) + 0.004, z);
        }
        // A straight six-metre stripe can cut through the grade between
        // terrain samples. Subdivide only where the road bends vertically.
        function paint(
          from: number,
          to: number,
          p: ReturnType<typeof xyz>,
          q: ReturnType<typeof xyz>,
          s: ReturnType<typeof xyz>,
          t: ReturnType<typeof xyz>,
        ) {
          if (to - from > 0.25) {
            const mid = (from + to) / 2;
            const left = at(mid, l),
              right = at(mid, r);
            if (
              Math.abs(left[1] - (p[1] + t[1]) / 2) > 0.002 ||
              Math.abs(right[1] - (q[1] + s[1]) / 2) > 0.002
            ) {
              paint(from, mid, p, q, right, left);
              paint(mid, to, left, right, s, t);
              return;
            }
          }
          batch.quad(p, q, s, t, color, finish.roadPaint);
        }
        for (let u = start; u < start + length;) {
          const phase = u % 9;
          const end = Math.min(start + length, u + (dashed ? (phase < 3 ? 3 : 9) - phase : 6));
          if ((!dashed || phase < 3) && end - u > 0.01) {
            const p = at(u, l),
              q = at(u, r),
              s = at(end, r),
              t = at(end, l);
            if ([p, q, s, t].every(([x, , z]) => onRoad(x, -z))) paint(u, end, p, q, s, t);
          }
          u = end;
        }
      }
    }
    const white = 0xdedbce;
    if (f && b) for (const sign of [-1, 1]) stripe(center + sign * 0.145, 0xe9b840);
    for (let i = 1; i < f + b; i++) if (i !== b) stripe(lo + i * step, white, true);
    function symbol(u: number, d: number, sign: number, name: SymbolName, w: number, h: number) {
      const segment = stations.find((s) => s.start <= u && s.start + s.length >= u);
      if (!segment) return;
      const { x, z, dx, dz, start } = segment;
      const at: Position = (a, c) => {
        const s = u - start + sign * a,
          offset = d + sign * c;
        const px = x + dx * s + dz * offset,
          pz = z + dz * s - dx * offset;
        return xyz(px, level(px) + 0.004, pz);
      };
      for (const a of [-h / 2, h / 2])
        for (const c of [-w / 2, w / 2]) {
          const [px, , pz] = at(a, c);
          if (!onRoad(px, -pz)) return;
        }
      stencil(batch, at, name, w, h);
    }
    for (const sign of [-1, 1]) {
      const edge = sign > 0 ? right : left;
      const travel = sign > 0 ? rd : ld;
      if (travel) {
        const inner = width - Math.abs(edge);
        const cycleWidth = edge < 0 ? 1.55 : edge;
        stripe(sign * inner, white);
        if (edge < 0) stripe(sign * (inner + cycleWidth), white);
        if (edge >= 2) stripe(sign * (width - edge + 0.32), white);
        const d = sign * (inner + cycleWidth * (edge < 0 ? 0.5 : 0.57));
        for (let u = 10; u < distance - 4; u += 54) {
          const s = travel < 0 ? distance - u : u;
          symbol(s, d, travel < 0 ? -1 : 1, "bike", 0.89, 1.85);
          if (travel !== 2) symbol(s + travel * 2.25, d, travel, "T", 0.59, 1.75);
        }
      }
      const bus = sign > 0 ? busF : busB;
      if (bus && distance > 20) {
        const d = sign > 0 ? hi - step / 2 : lo + step / 2;
        for (let u = 8; u < distance - 10; u += 52) {
          const s = sign > 0 ? u : distance - u;
          symbol(s, d, sign, "bus", 1.7, 2.6);
          symbol(s + 4 * sign, d, sign, "lane", 1.9, 2.6);
        }
      }
      const codes = sign > 0 ? forward : backward;
      if (distance < 16) continue;
      for (let i = 0; i < codes.length; i++) {
        const code = codes[i];
        if (code === "-" || (bus && i === codes.length - 1)) continue;
        const d = center + sign * (i + 0.5) * step;
        const s = sign > 0 ? distance - 9 : 9;
        symbol(s, d, sign, code as SymbolName, code === "T" ? 0.85 : 1.7, 4.3);
        if ((code === "L" || code === "R") && distance > 25)
          symbol(s - 6 * sign, d, sign, "only", 1.8, 2.8);
      }
    }
  }
}
