import { drawPath } from "./pathMesh.ts";
import { sidewalk, wires } from "../streets/service.ts";
import clip, { type MultiPolygon, type Polygon } from "polygon-clipping";
import { Batch, finish, frame } from "../render/geometry.ts";
import type { District } from "../generation/district.ts";
import { contains, grade, random, type Point } from "../generation/geography.ts";

export function ground({
  roads,
  sidewalks,
  cables,
  water,
  grass,
  terrain,
  pavement,
  paths,
  profile,
  reflectiveWater,
  spans,
  avenues,
  crosses,
  corners,
  ramp,
  roadLevel,
}: District) {
  const batch = new Batch();
  const [x, z, X, Z] = profile.extent;
  const strip = (a: number, b: number): Polygon => [
    [
      [x, a],
      [X, a],
      [X, b],
      [x, b],
    ],
  ];
  function surface(shape: MultiPolygon, y: number, color: number, kind: number) {
    const breaks = [z, ...[-120, 120].filter((v) => v > z && v < Z), Z];
    for (let i = 1; i < breaks.length; i++)
      for (const rings of clip.intersection(shape, strip(breaks[i - 1], breaks[i])))
        batch.cap(rings, y, color, kind);
  }
  for (const rings of water)
    if (!reflectiveWater.includes(rings)) batch.cap(rings, -0.01, 0x455c59);
  const walk = clip.difference(strip(z, Z), roads, water, grass, paths);
  const brick = profile.brickPaving ?? [];
  // Split the paved mesh at the crown and landing breaks so interpolation
  // cannot carry a depressed corner across a full block.
  const pads = corners.map(([a, b]): Polygon => [
    [
      [a - 2.45, b - 2.45],
      [a + 2.45, b - 2.45],
      [a + 2.45, b + 2.45],
      [a - 2.45, b + 2.45],
    ],
  ]);
  const flat = clip.difference(walk, ...pads);
  surface(clip.intersection(flat, brick), 0, 0x996854, finish.paving);
  surface(clip.difference(flat, brick), 0, 0xcabfb2, finish.concrete);
  for (const [i, pad] of pads.entries()) {
    const [a, b] = corners[i],
      landing = clip.intersection(walk, pad);
    if (!landing.length) continue;
    const start = batch.positions.length;
    const steps = [-2.45, -1.2, 0, 1.2, 2.45];
    for (let j = 1; j < steps.length; j++)
      for (let k = 1; k < steps.length; k++) {
        const l = a + steps[j - 1],
          r = a + steps[j],
          s = b + steps[k - 1],
          t = b + steps[k];
        for (const rings of clip.intersection(landing, [
          [
            [l, s],
            [r, s],
            [r, t],
            [l, t],
          ],
        ]))
          batch.cap(rings, 0, 0xcab9a6, finish.concrete);
      }
    for (let j = start; j < batch.positions.length; j += 3)
      batch.positions[j + 1] += ramp(batch.positions[j], -batch.positions[j + 2]);
  }
  const cuts = [
    x,
    X,
    ...avenues.flatMap(({ u, w }) => [u - w - 1, u - w, u, u + w, u + w + 1]),
  ].sort((a, b) => a - b);
  const firstRoad = batch.positions.length;
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1],
      r = cuts[i];
    surface(
      clip.intersection(roads, [
        [
          [l, z],
          [r, z],
          [r, Z],
          [l, Z],
        ],
      ]),
      0,
      0x494849,
      finish.road,
    );
  }
  for (let j = firstRoad; j < batch.positions.length; j += 3)
    batch.positions[j + 1] += roadLevel(batch.positions[j]);
  surface(grass, 0, 0x738343, finish.grass);
  // Negative distance marks the footprint beneath the streamed pavement.
  const footprint = batch.courses.length;
  surface(paths, 0, 0xffffff, finish.path);
  for (let i = footprint; i < batch.courses.length; i += 3) batch.courses[i] = -1;
  const details = new Map<string, { x: number; z: number; draw: ((batch: Batch) => void)[] }>();
  function detail(x: number, z: number, draw: (batch: Batch) => void) {
    const a = Math.floor(x / 48),
      b = Math.floor(z / 48),
      key = a + "," + b;
    if (!details.has(key)) details.set(key, { x: 48 * a + 24, z: 48 * b + 24, draw: [] });
    details.get(key)!.draw.push(draw);
  }

  for (const cable of cables) {
    const { a, b } = cable;
    detail((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (batch) => wires(batch, cable));
  }
  for (const strip of sidewalks) {
    if (ramp(strip.x, strip.z) === 0) detail(strip.x, strip.z, (batch) => sidewalk(batch, strip));
  }
  // The original polygon fills the exact, flat edge. Only raised triangles
  // are emitted above it. Tile boundaries share the same field samples.
  const { left, lo, width, height, cell, elevation } = terrain;
  for (let x = left; x < left + width * cell; x += 32)
    for (let z = lo; z < lo + height * cell; z += 32) {
      detail(x + 16, z + 16, (b) => {
        drawPath(pavement, b, x, z);
        const n = 32 / cell + 1;
        const ids = new Int32Array(n * n).fill(-1);
        const vertex = (i: number, j: number, h: number) => {
          const k = j * n + i;
          if (ids[k] < 0) {
            ids[k] = b.positions.length / 3;
            const a = x + i * cell,
              c = z + j * cell;
            b.positions.push(a, h + grade(c), -c);
            b.colors.push(0.16, 0.21, 0.07);
            b.courses.push(a, c, finish.grass);
          }
          return ids[k];
        };
        for (let j = 0; j < n - 1; j++)
          for (let i = 0; i < n - 1; i++) {
            const a = x + i * cell,
              c = z + j * cell;
            const l = elevation(a, c),
              r = elevation(a + cell, c),
              u = elevation(a, c + cell),
              v = elevation(a + cell, c + cell);
            if (l || r || u)
              b.indices.push(vertex(i, j, l), vertex(i + 1, j, r), vertex(i, j + 1, u));
            if (r || u || v)
              b.indices.push(vertex(i + 1, j, r), vertex(i + 1, j + 1, v), vertex(i, j + 1, u));
          }
      });
    }
  for (const rings of water)
    for (const ring of rings)
      for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1],
          b = ring[i],
          { at, length } = frame(batch, a, b);
        batch.quad(at(0, -1.2, 0), at(length, -1.2, 0), at(length, 0, 0), at(0, 0, 0), 0x514939);
        if (!profile.waterfront || !reflectiveWater.includes(rings)) continue;
        const n = Math.ceil(length / 1.25);
        for (let k = 0; k < n; k++) {
          const u = (k * length) / n,
            v = ((k + 1) * length) / n;
          const h = profile.waterfront.level - grade(-at(u, 0, 0)[2]);
          const [x, , z] = at(u, 0, 0);
          detail(x, -z, (batch) => {
            const { box } = frame(batch, a, b);
            const rand = random(x + "," + z);
            const wall = Math.sin(a[1] * 0.08 + a[0]) > 0.4;
            box(
              u - 0.005,
              v + 0.005,
              h - 0.4,
              wall ? 0.085 : 0.008,
              -0.1,
              0.1,
              wall ? 0x817b6d : 0x574939,
              finish.stone,
            );
            if (!wall) {
              for (let j = 0; j < 3; j++) {
                const t = u + rand() * (v - u),
                  w = 0.14 + rand() * 0.33,
                  d = 0.16 + rand() * 0.26;
                const top = h + 0.1 + rand() * (-h + 0.025),
                  c = [0x574f43, 0x74695b, 0x8e816e][j];
                const p = (m: number, r: number, y: number) =>
                  at(t + w * r * Math.cos(m * 1.047), y, d * r * Math.sin(m * 1.047));
                for (let m = 0; m < 6; m++)
                  batch.quad(
                    p(m, 1, h - 0.12),
                    p(m + 1, 1, h - 0.12),
                    p(m + 1, 0.62, top),
                    p(m, 0.62, top),
                    c,
                  );
                for (let m = 0; m < 6; m++)
                  batch.quad(
                    p(m, 0.62, top),
                    p(m + 1, 0.62, top),
                    at(t + 0.05, top + 0.07, 0),
                    at(t + 0.05, top + 0.07, 0),
                    c,
                  );
              }
            }
          });
        }
      }
  const rand = random("streets");
  for (const { u: a, w } of avenues)
    for (const { u: b, w: h } of crosses) {
      for (const sign of [-1, 1]) {
        const u = +a + sign * (+w + 2.5),
          v = +b + sign * (+h + 2.5);
        const drain = frame(batch, [a, b + sign * (h + 8)], [a, b + sign * (h + 8) + 1]);
        for (let i = 0; i < 24; i++) {
          const point = (j: number, r: number) =>
            drain.at(r * Math.sin((j * Math.PI) / 12), -0.135, r * Math.cos((j * Math.PI) / 12));
          batch.quad(
            point(i, 0.34),
            point(i + 1, 0.34),
            point(i + 1, 0.295),
            point(i, 0.295),
            0x443c33,
          );
          batch.quad(
            point(i, 0.295),
            point(i + 1, 0.295),
            point(i, 0),
            point(i, 0),
            i % 2 ? 0x594f42 : 0x655949,
          );
        }
        for (const [from, to] of [
          [
            [u, +b - +h],
            [u, +b + +h],
          ],
          [
            [+a - +w, v],
            [+a + +w, v],
          ],
        ] as [Point, Point][]) {
          const { at, length } = frame(batch, from, to);
          for (let i = 0.3; i < length - 0.3; i += 0.89) {
            const p = at(i, 0, 0);
            if (contains(roads, p[0], -p[2]))
              batch.quad(
                at(i, -0.133, 1.28),
                at(i + 0.42, -0.133, 1.28),
                at(i + 0.42, -0.133, -1.28),
                at(i, -0.133, -1.28),
                rand() > 0.3 ? 0xb3aea0 : 0x9d9a8f,
              );
          }
        }
      }
    }
  for (const polygon of roads)
    for (const ring of polygon)
      for (let i = 1; i < ring.length; i++) {
        const { at, length } = frame(batch, ring[i - 1], ring[i]);
        const edge = (u: number) => {
          const [x, , z] = at(u, 0, 0);
          return ramp(x, -z);
        };

        const n = Math.ceil(length / 1.65);
        for (let k = 0; k < n; k++) {
          const u = (k * length) / n,
            v = ((k + 1) * length) / n;
          const [px, , pz] = at((u + v) * 0.5, 0, 0);
          const h = edge(u),
            j = edge(v);
          batch.quad(at(u, -0.18, 0), at(v, -0.18, 0), at(v, j, 0), at(u, h, 0), 0x9a9084);
          detail(px, -pz, (batch) => {
            const { box } = frame(batch, ring[i - 1], ring[i]);
            const rand = random(px + "," + pz);
            const cut = h < 0 || j < 0;
            const t = 0.013 + Math.min(h, j);
            const c = rand() > 0.4 ? 0xaaa59a : 0x998e82;
            box(u - 0.004, v + 0.004, -0.18, t - 0.018, -0.042, 0.19, c);
            box(u + 0.008, v - 0.008, t - 0.019, t, -0.026, 0.182, c, 13);
            batch.quad(
              at(u, t - 0.018, -0.042),
              at(v, t - 0.018, -0.042),
              at(v, t, -0.026),
              at(u, t, -0.026),
              c,
            );
            const y = roadLevel(px);
            batch.quad(
              at(u, y + 0.006, -0.04),
              at(v, y + 0.006, -0.04),
              at(v, y + 0.005, -0.38),
              at(u, y + 0.005, -0.38),
              0x4d4945,
              13,
            );
            if (!cut && length > 4 && rand() < 0.063) {
              box(u, u + 0.62, y, y + 0.009, -0.422, -0.06, 0x292723);
              for (let j = 0; j < 10; j++)
                box(
                  u + j * 0.062,
                  u + j * 0.062 + 0.023,
                  y + 0.009,
                  y + 0.014,
                  -0.415,
                  -0.066,
                  0x625950,
                );
            }
          });
        }
      }
  for (const [index, { a, b, width, start, end }] of spans.entries()) {
    const { at, length, box } = frame(batch, a, b);
    const level = (u: number) => start + ((end - start) * u) / length;
    const p = (u: number, h: number, d: number) => at(u, level(u) + h, d);
    function beam(l: number, r: number, d: number, w: number, h: number, t: number, c: number) {
      for (const s of [d - w, d + w]) batch.quad(p(l, h, s), p(r, h, s), p(r, t, s), p(l, t, s), c);
      for (const y of [h, t])
        batch.quad(
          p(l, y, d + w),
          p(r, y, d + w),
          p(r, y, d - w),
          p(l, y, d - w),
          c,
          w > 1 ? finish.concrete : finish.metal,
        );
    }
    const dock = start === 0.16 && end === 0.16;
    if (dock) {
      box(0, length, -0.05, 0.11, -width, width, 0x392c20);
      const n = Math.round(length / 0.164);
      for (let i = 0; i < n; i++) {
        const u = (length * i) / n,
          v = (length * (i + 1)) / n - 0.006;
        const col = [0xb49e85, 0xbda68e, 0xb5a692, 0x9e8d7c][Math.floor(rand() * 4)];
        box(u, v, 0.107, 0.155, -width, width, col);
        const first = batch.positions.length / 3;
        batch.quad(
          at(u, start, width),
          at(v, start, width),
          at(v, start, -width),
          at(u, start, -width),
          col,
          finish.timber,
        );
        for (let j = 0; j < 4; j++) {
          batch.courses[3 * (first + j)] = j === 1 || j === 2 ? v : u;
          batch.courses[3 * (first + j) + 1] = j < 2 ? 0 : width * 2;
        }
        for (const d of [width - 0.16, -width + 0.16])
          box(u + 0.068, u + 0.086, start, start + 0.004, d - 0.009, d + 0.009, 0x423931);
      }
    } else beam(-0.055, length + 0.055, 0, width, -0.26, 0, 0x958d80);
    for (const sign of [-1, 1]) {
      const d = sign * (width - 0.075);
      if (dock) {
        box(0, length, -0.23, 0.159, d - 0.085, d + 0.085, 0x74563c);
        for (let u = 2; u < length; u += 5) {
          box(u - 0.14, u + 0.14, -1.3, 0.38, d - 0.14, d + 0.14, 0x524332);
          box(u - 0.15, u + 0.15, 0.36, 0.408, d - 0.15, d + 0.15, 0x383937);
          box(u - 0.21, u + 0.21, 0.22, 0.26, d - 0.05, d + 0.05, 0xa69d8e);
        }
        continue;
      }
      const iron = 0x293933;
      // Miter returns where consecutive ramp segments turn at a landing.
      function join(other: Point | undefined, origin: Point) {
        if (!other) return 0;
        const dx = (b[0] - a[0]) / length,
          dz = (b[1] - a[1]) / length;
        const u = other[0] - origin[0],
          v = other[1] - origin[1];
        const along = (origin === a ? -1 : 1) * (dx * u + dz * v);
        return Math.max(
          -width,
          Math.min(width, (d * (dz * u - dx * v)) / Math.max(0.01, Math.hypot(u, v) + along)),
        );
      }
      const prev = spans[index - 1],
        next = spans[index + 1];
      const l = prev?.b[0] === a[0] && prev.b[1] === a[1] ? join(prev.a, a) : 0;
      const r = length - (next?.a[0] === b[0] && next.a[1] === b[1] ? join(next.b, b) : 0);
      if (r <= l) continue;
      beam(l, r, d, 0.061, 1.025, 1.11, iron);
      beam(l, r, d, 0.036, 0.14, 0.2, iron);
      const count = Math.ceil((r - l) / (width > 5 ? 1.5 : 0.162));
      for (let i = 0; i <= count; i++) {
        const u = l + ((r - l) * i) / count,
          rad = i % 12 ? 0.012 : 0.044;
        box(u - rad, u + rad, level(u), level(u) + 1.06, d - rad, d + rad, iron);
      }
      const spacing = width > 5 ? 34 : 12;
      for (let u = 3; u < length; u += spacing)
        if (level(u) > 0.3)
          box(
            u - 0.34,
            u + 0.34,
            -1.28,
            level(u) - 0.19,
            d * 0.76 - 0.29,
            d * 0.76 + 0.29,
            0x807868,
          );
    }
  }
  return { batch, details };
}
