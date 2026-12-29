import { inside, type Point } from "../generation/geography.ts";
import { ceilingLamps, type Lamp } from "./lamps.ts";
import {
  doorHead,
  openingsAlong,
  stairOver,
  within,
  type Opening,
  type Plan,
  type Shell,
  type Spot,
  type Stair,
} from "./plan.ts";

// Solve indoor light on a coarse grid. Radiance crosses the grid along fixed
// directions, passes through windows, doorways and the stairwell, and leaves
// each solid face again with part of its light. Every source keeps its own
// result, so a new time of day only mixes them.
const target = 0.25,
  rows = 12,
  directions = 48,
  bounces = 4,
  glass = 0.7;
// Walls closer than this share a cell boundary. It stays below half a wall's
// thickness, so each wall face still reads the cells on its own side.
const merge = 0.05;
const albedo = { wall: 0.72, floor: 0.27, ceiling: 0.8 };
// Four sides of the house, then the evening lamps and the ones lit all day.
export const daylightChannels = 4,
  channels = 6;
// Each channel stores fluence, then net flow across, back and up.
export const terms = 4;

// Marks from here on lie outside the rooms. indoor.glsl repeats this number.
export const outside = 128;

export type LightField = {
  size: [number, number, number];
  // Cell boundaries across, back and up. They follow the walls and slabs.
  edges: [number[], number[], number[]];
  // One bit for each face that a wall or slab closes: lower and upper, by axis.
  closed: Uint8Array;
  // Fluence and net flow for each cell and channel. Half floats, because every
  // house near the walker keeps some ten megabytes of them.
  direct: Float16Array;
  bounced: Float16Array;
  // Outward direction of each side in interior coordinates and its open sky.
  sides: { out: Spot; sky: number }[];
  // What a polished surface can mirror. Each window lists its lower corners.
  windows: { a: Spot; b: Spot; low: number; high: number; side: number }[];
  // The part of a room nearest each of its lamps, or a whole dark room, as the
  // first and last cells of that room across, back and up.
  zones: { lamp?: Lamp; first: number[]; last: number[] }[];
  // For each cell, what a reflection finds there: its zone, or `outside` plus
  // the window it leaves through. Both count from one.
  marks: Uint8Array;
};
// A shell without its functions, so a worker can receive it.
export type SentShell = {
  shell: Omit<Shell, "point" | "local">;
  // Map positions of the interior origin and of one meter across and back.
  axes: [Point, Point, Point];
};
// Everything the planner and solver need.
export type HouseJob = SentShell & {
  // Tangent of the elevation that hides the sky, for each opening and bearing.
  skylines: Float32Array[];
  // Known from an earlier plan. See deckerPlan.
  wingShut?: boolean;
};
const bearings = 16;

// Functions cannot be sent to a worker.
export function sendShell(source: Shell): SentShell {
  const { point } = source;
  const shell: Omit<Shell, "point" | "local"> & Partial<Shell> = { ...source };
  delete shell.point;
  delete shell.local;
  return { shell, axes: [point([0, 0]), point([1, 0]), point([0, 1])] };
}
export function houseJob(
  source: Shell,
  blocked: (x: number, z: number) => boolean | undefined,
): HouseJob {
  const { local, rear } = source,
    sent = sendShell(source),
    { shell } = sent;
  // Neighbors in these rows match this house's height closely enough.
  const top = shell.floors * shell.storey;
  // The house's own porch hangs below the sky its upper windows see.
  const hides = (x: number, z: number) => {
    if (!blocked(x, z)) return false;
    const [s, t] = local(x, z),
      pad = 0.25;
    return !(
      rear &&
      s > rear.left - pad &&
      s < rear.right + pad &&
      t > rear.front &&
      t < rear.back + pad
    );
  };
  // Distance to whatever hides the sky at each bearing. Stacked windows share it.
  const around = new Map<string, number[]>();
  const skylines = shell.openings.map(({ a, b, low, high }) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const out = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
    const x = (a[0] + b[0]) / 2 + out[0] * 0.4,
      z = (a[1] + b[1]) / 2 + out[1] * 0.4,
      rise = Math.max(0, top - (low + high) / 2);
    const key = `${x},${z}`;
    let hidden = around.get(key);
    if (!hidden) {
      hidden = Array.from({ length: bearings }, (_, i) => {
        const angle = (i * 2 * Math.PI) / bearings,
          dx = Math.cos(angle),
          dz = Math.sin(angle);
        for (let d = 0.4; d < 30; d *= 1.15) if (hides(x + dx * d, z + dz * d)) return d;
        return Infinity;
      });
      around.set(key, hidden);
    }
    return Float32Array.from(hidden, (d) => (d < Infinity ? rise / d : 0.1));
  });
  return { ...sent, skylines };
}
export function reviveShell({ shell, axes }: SentShell): Shell {
  const [[ox, oz], [sx, sz], [tx, tz]] = axes;
  return {
    ...shell,
    point: ([s, t]) => [ox + s * (sx - ox) + t * (tx - ox), oz + s * (sz - oz) + t * (tz - oz)],
    local: (x, z) => [
      (x - ox) * (sx - ox) + (z - oz) * (sz - oz),
      (x - ox) * (tx - ox) + (z - oz) * (tz - oz),
    ],
  };
}

const sides: Spot[] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

// Divide a span into cells near the target size, with a boundary at each wall.
function divide(from: number, to: number, walls: number[]) {
  const stops = [from];
  for (const w of [...walls].sort((a, b) => a - b)) {
    if (w > stops.at(-1)! + merge && w < to - merge) stops.push(w);
  }
  stops.push(to);
  const edges = [from - target];
  for (let i = 1; i < stops.length; i++) {
    const span = stops[i] - stops[i - 1],
      n = Math.max(1, Math.round(span / target));
    for (let k = 0; k < n; k++) edges.push(stops[i - 1] + (span * k) / n);
  }
  edges.push(to, to + target);
  return edges;
}

export function bakeLight(plan: Plan, { axes, skylines }: HouseJob): LightField {
  const [[ox, oz], [sx, sz], [tx, tz]] = axes,
    { shell } = plan;
  const { envelope, levels } = plan;
  const { storey } = shell,
    floors = levels.length;
  const ss = envelope.map((p) => p[0]),
    ts = envelope.map((p) => p[1]);
  const [s0, s1, t0, t1] = [Math.min(...ss), Math.max(...ss), Math.min(...ts), Math.max(...ts)];
  // One empty cell surrounds the rooms, so the outer walls are ordinary faces.
  const lines = levels.flatMap((l) => l.partitions);
  const edges: LightField["edges"] = [
    divide(s0, s1, [...ss, ...lines.flatMap(({ a, b }) => (a[0] === b[0] ? [a[0]] : []))]),
    divide(t0, t1, [
      ...levels.flatMap((l) => l.envelope.map((p) => p[1])),
      ...lines.flatMap(({ a, b }) => (a[1] === b[1] ? [a[1]] : [])),
    ]),
    Array.from({ length: floors * rows + 1 }, (_, k) => (k * storey) / rows),
  ];
  const centers = edges.map((e) => e.slice(1).map((v, i) => (v + e[i]) / 2)),
    widths = edges.map((e) => e.slice(1).map((v, i) => v - e[i]));
  const size = centers.map((c) => c.length) as [number, number, number];
  const [ns, nt, ny] = size;
  const count = ns * nt * ny,
    stride = [1, ns, ns * nt];
  const at = (i: number, j: number, k: number) => i + ns * (j + nt * k);
  const room = new Uint8Array(count);
  for (let j = 0; j < nt; j++)
    for (let i = 0; i < ns; i++) {
      levels.forEach(({ envelope }, floor) => {
        const open = +inside(centers[0][i], centers[1][j], envelope as Point[]);
        for (let k = floor * rows; k < (floor + 1) * rows; k++) room[at(i, j, k)] = open;
      });
    }

  // Windows, with the outer door leaves and their small panes treated as solid.
  const windows: (LightField["windows"][number] & {
    opening: Opening;
    radiance: Float32Array;
  })[] = [];
  // Floors with the same outline share their walls.
  const outlines = [...new Set(levels.map((l) => l.envelope))];
  const wallsOf = (outline: Spot[]) =>
    outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const x = (b[0] - a[0]) / length,
        y = (b[1] - a[1]) / length;
      const out: Spot = [y, -x];
      const holes = openingsAlong(shell, a, b)
        .filter((o) => !o.door && levels[Math.floor(o.low / storey)]?.envelope === outline)
        .map((o) => {
          let side = 0;
          sides.forEach((n, k) => {
            if (n[0] * out[0] + n[1] * out[1] > sides[side][0] * out[0] + sides[side][1] * out[1])
              side = k;
          });
          const along = (u: number): Spot => [a[0] + x * u, a[1] + y * u];
          windows.push({
            opening: o,
            side,
            radiance: new Float32Array(directions),
            a: along(o.left),
            b: along(o.right),
            low: o.low,
            high: o.high,
          });
          return { left: o.left, right: o.right, low: o.low, high: o.high, id: windows.length };
        });
      return { a, x, y, length, out, holes };
    });
  const walls = new Map(outlines.map((outline) => [outline, wallsOf(outline)]));

  // Quadrature over the sphere. Light travels along each direction.
  const rays = Array.from({ length: directions }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / directions,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963 + 0.41;
    return [r * Math.cos(a), r * Math.sin(a), y];
  });
  const sky = [0, 0, 0, 0],
    tally = [0, 0, 0, 0];
  for (const { opening, side, radiance } of windows) {
    // Projection copies an opening, so match it by its fixed corner.
    const skyline =
      skylines[shell.openings.findIndex((o) => o.a === opening.a && o.low === opening.low)];
    rays.forEach(([s, t, y], i) => {
      const flat = Math.hypot(s, t);
      // Look back along the ray, out of the window.
      const dx = (-s * (sx - ox) - t * (tx - ox)) / flat,
        dz = (-s * (sz - oz) - t * (tz - oz)) / flat;
      const facing = -s * sides[side][0] - t * sides[side][1];
      if (facing <= 0) {
        radiance[i] = 0.18;
        return;
      }
      const bearing = (Math.atan2(dz, dx) / (2 * Math.PI) + 1) * bearings;
      const clear = y < 0 && -y / flat > skyline[Math.round(bearing) % bearings];
      radiance[i] = clear ? 1 : 0.2;
      if (y < 0) {
        sky[side] += clear ? facing : 0;
        tally[side] += facing;
      }
    });
  }

  // Fraction of each lower face that light can cross, and the window it uses.
  const pass = [0, 1, 2].map(() => new Float32Array(count).fill(1));
  const window = [0, 1].map(() => new Uint8Array(count));
  const taps = [-1 / 3, 0, 1 / 3];
  function flight(
    { well, gap, turn, steps, tread, rise }: Stair,
    s: number,
    t: number,
    floor: number,
  ) {
    const base = floor * storey;
    if (t >= turn) return base + (steps / 2) * rise;
    const climb = ((t - well.front) / tread + 0.5) * rise;
    if (s <= gap[0]) return base + climb;
    if (s >= gap[1]) return base + storey - climb;
  }
  for (let k = 0; k < ny; k++) {
    const floor = Math.floor(k / rows),
      y = centers[2][k],
      { partitions } = levels[floor];
    for (let j = 0; j < nt; j++)
      for (let i = 0; i < ns; i++) {
        const c = at(i, j, k),
          s = centers[0][i],
          t = centers[1][j];
        for (const axis of [0, 1]) {
          if (!(axis ? j : i)) continue;
          const prior = room[c - stride[axis]];
          if (!prior && !room[c]) continue;
          const fs = axis ? s : edges[0][i],
            ft = axis ? edges[1][j] : t;
          const crossed =
            prior === room[c]
              ? partitions.filter(({ a, b }) => {
                  const line = axis ? a[1] : a[0];
                  return (a[0] === b[0]) !== !!axis && Math.abs(line - (axis ? ft : fs)) <= merge;
                })
              : undefined;
          if (crossed && !crossed.length) continue;
          let open = 0;
          for (const du of taps)
            for (const dy of taps) {
              const ps = axis ? fs + du * widths[0][i] : fs,
                pt = axis ? ft : ft + du * widths[1][j],
                py = y + dy * widths[2][k];
              if (!crossed) {
                // An outer wall opens only through a window in the nearest side.
                let best = Infinity,
                  id = 0;
                for (const w of walls.get(levels[floor].envelope)!) {
                  const u = (ps - w.a[0]) * w.x + (pt - w.a[1]) * w.y,
                    v = Math.max(0, Math.min(w.length, u));
                  const d = Math.hypot(ps - w.a[0] - w.x * v, pt - w.a[1] - w.y * v);
                  // Skip walls that the face meets edge on.
                  if (Math.abs(axis ? w.out[1] : w.out[0]) < 0.05 || d >= best) continue;
                  best = d;
                  id =
                    w.holes.find((h) => u > h.left && u < h.right && py > h.low && py < h.high)
                      ?.id ?? 0;
                }
                if (id) {
                  open += glass / 9;
                  window[axis][c] = id;
                }
                continue;
              }
              const solid = crossed.some(({ a, b, doors }) => {
                const u = axis ? ps - a[0] : pt - a[1];
                if (u < 0 || u > (axis ? b[0] - a[0] : b[1] - a[1])) return false;
                const height = py - floor * storey;
                return !doors.some((d) => height < doorHead && Math.abs(u - d.at) < d.width / 2);
              });
              if (!solid) open += 1 / 9;
            }
          pass[axis][c] = open;
        }
        const level = k % rows === 0;
        if (level || stairOver(plan, floor, s, t)) {
          let open = 0;
          for (const ds of taps)
            for (const dt of taps) {
              const ps = s + ds * widths[0][i],
                pt = t + dt * widths[1][j];
              const shaft = stairOver(plan, floor, ps, pt);
              if (level && (!k || !shaft)) continue;
              let blocked = false;
              for (let f = 0; shaft && f < shaft.top; f++) {
                const height = flight(shaft, ps, pt, f);
                blocked ||= height !== undefined && Math.round(height / (storey / rows)) === k;
              }
              if (!blocked) open += 1 / 9;
            }
          pass[2][c] = open;
        }
      }
  }

  // Fewer than three open taps of nine close a face. A doorway that fills only
  // part of one still lets light through.
  const openFace = 0.3;
  // Outer walls stay unmarked because the border cells repeat the rooms.
  const closed = new Uint8Array(count);
  for (let c = 0; c < count; c++)
    for (let axis = 0; axis < 3; axis++) {
      const upper = c + stride[axis];
      if (upper >= count || !room[c] || !room[upper] || pass[axis][upper] >= openFace) continue;
      closed[c] |= 2 << (axis * 2);
      closed[upper] |= 1 << (axis * 2);
    }

  const width = channels * terms;
  const direct = new Float32Array(count * width),
    bounced = new Float32Array(count * width);
  let previous = new Float32Array(count * width),
    next = new Float32Array(count * width);

  // Position in cells. Cells differ little in size, so a straight line stays
  // close to straight here.
  function place(v: number, axis: number) {
    const e = edges[axis];
    let i = 1;
    while (i < e.length - 1 && e[i] < v) i++;
    return i - 1 + (v - e[i - 1]) / (e[i] - e[i - 1]);
  }
  // Lamps reach each cell in a straight line. This walk visits every cell near
  // every lamp, so it uses plain numbers instead of vectors.
  const range = 6.5,
    [passS, passT, passY] = pass,
    layer = stride[2];
  const lamps = ceilingLamps(plan).filter(({ lit }) => lit);
  for (const { spot, y, daytime } of lamps) {
    const source = [spot[0], spot[1], y - 0.12];
    const low = source.map((v, a) => Math.max(0, Math.floor(place(v - range, a)))),
      high = source.map((v, a) => Math.min(size[a] - 1, Math.floor(place(v + range, a))));
    const [ps, pt, py] = source.map((v, a) => place(v, a));
    const [i0, j0, k0] = [ps, pt, py].map(Math.floor);
    const channel = (daylightChannels + +daytime) * terms;
    for (let k = low[2]; k <= high[2]; k++)
      for (let j = low[1]; j <= high[1]; j++)
        for (let i = low[0]; i <= high[0]; i++) {
          const c = at(i, j, k);
          if (!room[c]) continue;
          const ds = centers[0][i] - source[0],
            dt = centers[1][j] - source[1],
            dy = centers[2][k] - source[2];
          const square = Math.max(0.12, ds * ds + dt * dt + dy * dy);
          if (square > range * range) continue;
          // Cross one face at a time, always the nearest one ahead.
          const qs = i + 0.5 - ps,
            qt = j + 0.5 - pt,
            qy = k + 0.5 - py;
          const us = 1 / Math.max(1e-9, Math.abs(qs)),
            ut = 1 / Math.max(1e-9, Math.abs(qt)),
            uy = 1 / Math.max(1e-9, Math.abs(qy));
          let rs = (qs > 0 ? i0 + 1 - ps : ps - i0) * us,
            rt = (qt > 0 ? j0 + 1 - pt : pt - j0) * ut,
            ry = (qy > 0 ? k0 + 1 - py : py - k0) * uy;
          let is = i0,
            it = j0,
            iy = k0,
            here = at(i0, j0, k0),
            open = 1;
          while (here !== c && open >= 0.01) {
            if (rs < rt && rs < ry) {
              if (is === i) break;
              open *= passS[qs > 0 ? here + 1 : here];
              const step = qs > 0 ? 1 : -1;
              is += step;
              here += step;
              rs += us;
            } else if (rt < ry) {
              if (it === j) break;
              open *= passT[qt > 0 ? here + ns : here];
              const step = qt > 0 ? 1 : -1;
              it += step;
              here += step * ns;
              rt += ut;
            } else {
              if (iy === k) break;
              open *= passY[qy > 0 ? here + layer : here];
              const step = qy > 0 ? 1 : -1;
              iy += step;
              here += step * layer;
              ry += uy;
            }
          }
          if (open < 0.01) continue;
          const fade = 1 - (square / (range * range)) ** 2,
            flux = (open * fade) / square,
            along = flux / Math.sqrt(square),
            o = c * width + channel;
          direct[o] += flux;
          direct[o + 1] += along * ds;
          direct[o + 2] += along * dt;
          direct[o + 3] += along * dy;
        }
  }

  const marks = new Uint8Array(count);
  const zones = levels.flatMap(({ rooms }, floor) =>
    rooms.flatMap((r) => {
      const own = lamps.filter(
        ({ spot, y }) => Math.floor(y / storey) === floor && within(r, ...spot),
      );
      return (own.length ? own : [undefined]).map((lamp) => ({
        room: r,
        lamp,
        first: [ns, nt, floor * rows],
        last: [0, 0, (floor + 1) * rows - 1],
      }));
    }),
  );
  // The nearest item in reach, counted from one.
  function nearest<T>(items: T[], reach: number, distance: (item: T) => number) {
    let found = 0;
    items.forEach((item, i) => {
      const d = distance(item);
      if (d >= reach) return;
      reach = d;
      found = i + 1;
    });
    return found;
  }
  for (let j = 0; j < nt; j++)
    for (let i = 0; i < ns; i++) {
      const s = centers[0][i],
        t = centers[1][j];
      if (!room[at(i, j, 0)]) {
        for (let k = 0; k < ny; k++) {
          const y = centers[2][k];
          // Soft reflections spread past the frame, so nearby wall counts too.
          marks[at(i, j, k)] =
            outside +
            nearest(windows, 0.7, ({ a, b, low, high }) => {
              const [x, z] = [b[0] - a[0], b[1] - a[1]];
              const u = ((s - a[0]) * x + (t - a[1]) * z) / (x * x + z * z),
                v = Math.max(0, Math.min(1, u));
              return Math.hypot(s - a[0] - x * v, t - a[1] - z * v, Math.max(0, low - y, y - high));
            });
        }
        continue;
      }
      levels.forEach(({ rooms }, floor) => {
        const n = rooms.findIndex((r) => within(r, s, t));
        if (n < 0) return;
        const own = zones.flatMap((z, i) => (z.room === rooms[n] ? [i] : []));
        const near = nearest(own, Infinity, (z) => {
          const spot = zones[z].lamp?.spot;
          return spot ? Math.hypot(spot[0] - s, spot[1] - t) : 0;
        });
        const mark = own[near - 1] + 1;
        for (let k = 0; k < rows; k++) marks[at(i, j, floor * rows + k)] = mark;
        for (const z of own) {
          const { first, last } = zones[z];
          [i, j].forEach((v, a) => {
            first[a] = Math.min(first[a], v);
            last[a] = Math.max(last[a], v);
          });
        }
      });
    }

  const weight = (4 * Math.PI) / directions;
  // Light leaving each face of a cell, the same in every direction. Faces go by
  // axis, first the upper one, then the lower.
  const glow = new Float32Array(count * 6 * channels);
  function reflect() {
    for (let c = 0; c < count; c++) {
      if (!room[c]) continue;
      for (let axis = 0; axis < 3; axis++)
        for (let up = 0; up < 2; up++) {
          const edge = axis === 2 && (up ? c < layer : c >= count - layer);
          const open = edge ? 0 : pass[axis][up ? c : c + stride[axis]];
          if (open >= 1) continue;
          const back = axis < 2 ? albedo.wall : up ? albedo.floor : albedo.ceiling;
          const lost = ((1 - open) * back) / Math.PI,
            sign = up ? 0.5 : -0.5,
            g = (c * 6 + axis * 2 + up) * channels;
          for (let h = 0; h < channels; h++) {
            const o = c * width + h * terms;
            glow[g + h] = lost * Math.max(0, previous[o] * 0.25 - sign * previous[o + 1 + axis]);
          }
        }
    }
  }
  // Directions with the same signs cross the grid from the same corner. One pass
  // carries them all, so each cell loads its faces and stores its totals once.
  const octants = Array.from({ length: 8 }, (_, corner) =>
    rays.flatMap(([s, t, y], r) => (+(s > 0) + 2 * +(t > 0) + 4 * +(y > 0) === corner ? [r] : [])),
  ).map((own) => {
    const n = own.length,
      [rs, rt, ry] = [0, 1, 2].map((axis) => Float64Array.from(own, (r) => rays[r][axis]));
    // How much of the light in a cell arrives through its face on each axis.
    const shares = new Float64Array(ns * nt * n * 3);
    for (let j = 0, o = 0; j < nt; j++)
      for (let i = 0; i < ns; i++)
        for (let d = 0; d < n; d++, o += 3) {
          const ms = Math.abs(rs[d]) / widths[0][i],
            mt = Math.abs(rt[d]) / widths[1][j],
            my = Math.abs(ry[d]) / widths[2][0],
            total = ms + mt + my;
          shares[o] = ms / total;
          shares[o + 1] = mt / total;
          shares[o + 2] = my / total;
        }
    return { own, n, rs, rt, ry, shares };
  });
  function sweep({ own, n, rs, rt, ry, shares }: (typeof octants)[number], first: boolean) {
    const fs = rs[0] > 0,
      ft = rt[0] > 0,
      fy = ry[0] > 0;
    // Offsets from a cell to its upstream neighbor, shared face and glow.
    const us = fs ? -1 : 1,
      ut = ft ? -ns : ns;
    const faceS = fs ? 0 : 1,
      faceT = ft ? 0 : ns,
      faceY = fy ? 0 : layer;
    const gs = +fs * channels,
      gt = (2 + +ft) * channels,
      gy = (4 + +fy) * channels;
    // Light on its way through this layer and the one before it.
    const lanes = channels * n;
    let here = new Float32Array(layer * lanes),
      before = new Float32Array(layer * lanes);
    // A window shines from the empty cell outside it.
    function shine(cell: number, id: number, on: boolean) {
      const { side, radiance } = windows[id - 1];
      for (let d = 0; d < n; d++) here[cell * lanes + side * n + d] = on ? radiance[own[d]] : 0;
    }
    for (let kk = 0; kk < ny; kk++) {
      const k = fy ? kk : ny - 1 - kk;
      [here, before] = [before, here];
      here.fill(0);
      for (let jj = 1; jj < nt - 1; jj++) {
        const j = ft ? jj : nt - 1 - jj;
        for (let ii = 1; ii < ns - 1; ii++) {
          const i = fs ? ii : ns - 1 - ii,
            m = i + ns * j,
            c = m + layer * k;
          if (!room[c]) continue;
          // Cells outside the rooms hold no light, so they need no test.
          const openS = passS[c + faceS],
            openT = passT[c + faceT],
            openY = kk ? passY[c + faceY] : 0;
          const litS = first && openS > 0 && !room[c + us],
            litT = first && openT > 0 && !room[c + ut];
          if (litS) shine(m + us, window[0][c + faceS], true);
          if (litT) shine(m + ut, window[1][c + faceT], true);
          for (let h = 0; h < channels; h++) {
            const p = m * lanes + h * n,
              ps = p + us * lanes,
              pt = p + ut * lanes,
              g = c * 6 * channels + h;
            const glowS = glow[g + gs],
              glowT = glow[g + gt],
              glowY = glow[g + gy];
            let sum = 0,
              sumS = 0,
              sumT = 0,
              sumY = 0;
            for (let d = 0, w = m * n * 3; d < n; d++, w += 3) {
              const light =
                shares[w] * (openS * here[ps + d] + glowS) +
                shares[w + 1] * (openT * here[pt + d] + glowT) +
                shares[w + 2] * (openY * before[p + d] + glowY);
              here[p + d] = light;
              sum += light;
              sumS += light * rs[d];
              sumT += light * rt[d];
              sumY += light * ry[d];
            }
            const q = c * width + h * terms;
            next[q] += sum * weight;
            next[q + 1] += sumS * weight;
            next[q + 2] += sumT * weight;
            next[q + 3] += sumY * weight;
          }
          if (litS) shine(m + us, window[0][c + faceS], false);
          if (litT) shine(m + ut, window[1][c + faceT], false);
        }
      }
    }
  }
  for (let bounce = 0; bounce <= bounces; bounce++) {
    next.fill(0);
    if (bounce) reflect();
    for (const octant of octants) sweep(octant, !bounce);
    if (bounce) for (let i = 0; i < next.length; i++) bounced[i] += next[i];
    else {
      for (let i = 0; i < next.length; i++) direct[i] += next[i];
      next.set(direct);
    }
    [previous, next] = [next, previous];
  }
  return {
    size,
    edges,
    closed,
    direct: new Float16Array(direct),
    bounced: new Float16Array(bounced),
    windows: windows.map(({ a, b, low, high, side }) => ({ a, b, low, high, side })),
    zones: zones.map(({ lamp, first, last }) => ({ lamp, first, last })),
    marks,
    sides: sides.map((out, i) => ({ out, sky: tally[i] ? sky[i] / tally[i] : 0 })),
  };
}
