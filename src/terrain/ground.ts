import { drawStair } from "./stairs.ts";
import { SurfaceBatch } from "./surfaceBatch.ts";
import { flat, flare } from "../generation/grid.ts";
import { drawPitch } from "./pitch.ts";
import { laneMarkings } from "../streets/lanes.ts";
import { crosswalk } from "../streets/crosswalk.ts";
import { drawCrossings } from "./crossings.ts";
import { bank } from "./bank.ts";
import { pebble } from "./grit.ts";
import { drawPath } from "./pathMesh.ts";
import { sidewalk, wires } from "../streets/service.ts";
import clip, { type MultiPolygon, type Polygon } from "polygon-clipping";
import { type Batch, finish, frame } from "../render/geometry.ts";
import type { District } from "../generation/district.ts";
import { surfaceTest, grade, random, type Site } from "../generation/geography.ts";

export function ground({
  courts,
  inventory,
  pitches,
  stairways,
  stairPads,
  turf,
  roads,
  excavations,
  passages,
  crosswalks,
  stops,
  laneRuns,
  sidewalks,
  cables,
  water,
  grass,
  terrain,
  pavement,
  trails: paths,
  publicParks,
  walkways,
  parking,
  walkMaterials,
  paving,
  profile,
  reflectiveWater,
  spans,
  avenues,
  crosses,
  corners,
  ramp,
  roadLevel,
}: District) {
  const batch = new SurfaceBatch();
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
    for (const rings of shape) batch.cap(rings, y, color, kind);
  }
  for (const rings of water)
    if (!reflectiveWater.includes(rings)) batch.cap(rings, -0.01, 0x455c59);
  for (const { height, ring } of passages) batch.cap([ring], height, 0x484741, finish.metal);
  surface(parking, 0, 0x615f5b, finish.road);
  const walk = clip.difference(
    strip(z, Z),
    parking,
    roads,
    water,
    grass,
    paths,
    turf,
    stairPads,
    ...excavations,
  );
  // Tagged paths take precedence over city sidewalk records and inferred
  // court patterns. A paving-stone tag describes the unit, not its colour.
  const { asphalt: mappedAsphalt, concrete: slab, blocks, gravel, packed } = walkMaterials;
  const tar = clip.difference(clip.intersection(walkways, mappedAsphalt), publicParks);
  const tagged = clip.union(tar, slab, blocks, walkMaterials.brick, gravel, packed);
  const clay = clip.union(walkMaterials.brick, clip.intersection(blocks, paving.brick));
  const stone = clip.difference(blocks, paving.brick);
  const paved = clip.difference(walkways, paving.pavers, publicParks);
  const pavers = clip.union(
    paving.pavers,
    clip.intersection(paved, paving.brick),
    inventory.blocks,
  );
  const brick = clip.difference(
    clip.union(clip.difference(clip.xor(paving.brick, paved), inventory.known), inventory.brick),
    pavers,
  );
  const bitumen = clip.difference(inventory.asphalt, pavers);
  const jointless = surfaceTest([
    ...brick,
    ...walkMaterials.brick,
    ...tar,
    ...blocks,
    ...gravel,
    ...packed,
  ]);
  // Split the paved mesh at the crown and landing breaks so interpolation
  // cannot carry a depressed corner across a full block.
  const inlays = profile.landmarks?.flatMap((l) => l.inlays ?? []) ?? [];
  const cuts = [
    x,
    X,
    ...avenues.flatMap(({ u, w }) => [u - w - 1, u - w, u, u + w, u + w + 1]),
  ].sort((a, b) => a - b);
  const pads = corners.map(([a, b]): Polygon => [
    [
      [a - flare, b - flare],
      [a + flare, b - flare],
      [a + flare, b + flare],
      [a - flare, b + flare],
    ],
  ]);
  function pavingCap(rings: Polygon, color: number, kind: number) {
    const first = batch.courses.length;
    batch.cap(rings, 0, color, kind);
    // The path shader expects distance from a soft shoulder. Hard-edged
    // pedestrian asphalt has no soil margin or raised park-path overlay.
    if (kind === finish.path)
      for (let i = first; i < batch.courses.length; i += 3) batch.courses[i] = 1;
  }
  function finishes(
    area: MultiPolygon,
    draw: (shape: MultiPolygon, color: number, kind: number) => void,
  ) {
    if (tagged.length) {
      draw(clip.intersection(area, gravel), 0xe1cfaf, finish.gravel);
      draw(clip.intersection(area, packed), 0xe1cfaf, finish.packed);
      draw(clip.intersection(area, tar), 0xffffff, finish.path);
      draw(clip.intersection(area, clay), 0xb06c51, finish.paving);
      draw(clip.intersection(area, stone), 0xc4beb6, finish.pavers);
      draw(clip.intersection(area, slab), 0xcabfb2, finish.concrete);
    }
    const fallback = (shape: MultiPolygon) =>
      tagged.length ? clip.difference(shape, tagged) : shape;
    draw(fallback(clip.intersection(area, brick)), 0xb06c51, finish.paving);
    draw(fallback(clip.intersection(area, pavers)), 0xc4beb6, finish.pavers);
    draw(fallback(clip.intersection(area, bitumen)), 0x63605b, finish.road);
    draw(fallback(clip.difference(area, brick, pavers, bitumen)), 0xcabfb2, finish.concrete);
  }
  if (inlays.length) surface(clip.intersection(walk, inlays), 0, 0xebdbc1, finish.concrete);
  finishes(clip.difference(walk, inlays, ...pads, ...courts.holes), (shape, color, kind) => {
    for (const rings of shape) pavingCap(rings, color, kind);
  });
  // Clip the inventory only once for all landings. The pads never overlap.
  const landings = corners.map((): { shape: Polygon; color: number; kind: number }[] => []);
  if (pads.length)
    finishes(clip.intersection(walk, pads), (parts, color, kind) => {
      for (const shape of parts) {
        const [u, v] = shape[0][0];
        const index = corners.findIndex(
          ([a, b]) => Math.abs(a - u) <= flare + 0.001 && Math.abs(b - v) <= flare + 0.001,
        );
        if (index >= 0) landings[index].push({ shape, color, kind });
      }
    });
  for (const [i, landing] of landings.entries()) {
    const [a, b] = corners[i];
    if (!landing.length) continue;
    const start = batch.positions.length;
    const steps = [-flare, -flat, 0, flat, flare];
    // Carry the crown breaks through the landing to keep its lip flush.
    const columns = steps
      .map((v) => a + v)
      .concat(cuts.filter((v) => Math.abs(v - a) < flare))
      .sort((a, b) => a - b);
    for (const { shape, color, kind } of landing) {
      for (let j = 1; j < columns.length; j++)
        for (let k = 1; k < steps.length; k++) {
          const l = columns[j - 1],
            r = columns[j],
            s = b + steps[k - 1],
            t = b + steps[k];
          for (const rings of clip.intersection(shape, [
            [
              [l, s],
              [r, s],
              [r, t],
              [l, t],
            ],
          ]))
            if (
              avenues.length &&
              Math.max(Math.abs(l - a), Math.abs(r - a), Math.abs(s - b), Math.abs(t - b)) <
                flat + 0.001
            )
              batch.cap(rings, 0, 0xbeb6a9, finish.concrete);
            else pavingCap(rings, color, kind);
        }
    }
    for (let j = start; j < batch.positions.length; j += 3)
      batch.positions[j + 1] += ramp(batch.positions[j], -batch.positions[j + 2]);
  }
  const asphalt = excavations.length ? clip.difference(roads, ...excavations) : roads;
  const firstRoad = batch.positions.length;
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1],
      r = cuts[i];
    surface(
      clip.intersection(asphalt, [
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

  for (const stair of stairways) drawStair(batch, stair, profile.stairSigns?.[stair.id]);
  for (const pitch of pitches) drawPitch(batch, pitch, detail);
  for (const cable of cables) {
    const { a, b } = cable;
    detail((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (batch) => wires(batch, cable));
  }
  for (const strip of sidewalks) {
    if (ramp(strip.x, strip.z)) continue;
    let depth = Math.min(strip.depth, 4.1);
    while (
      depth > 0.2 &&
      jointless(strip.x + Math.sin(strip.angle) * depth, strip.z - Math.cos(strip.angle) * depth)
    )
      depth -= 0.1;
    if (depth > 0.4) detail(strip.x, strip.z, (batch) => sidewalk(batch, { ...strip, depth }));
  }
  // The original polygon follows the surveyed grade. Only raised triangles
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
            b.positions.push(a, h + grade(a, c), -c);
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
  const fringe: Site[] = [];
  for (const rings of water)
    for (const ring of rings) {
      if (profile.waterfront && reflectiveWater.includes(rings)) {
        bank(batch, ring, profile.waterfront.level, detail, terrain.density, fringe);
        continue;
      }
      for (let i = 1; i < ring.length; i++) {
        const { at, length } = frame(batch, ring[i - 1], ring[i]);
        batch.quad(at(0, -1.2, 0), at(length, -1.2, 0), at(length, 0, 0), at(0, 0, 0), 0x514939);
      }
    }
  const onRoad = surfaceTest(roads);
  laneMarkings(batch, laneRuns, surfaceTest(asphalt), roadLevel);
  for (const place of profile.landmarks ?? []) place.road?.lanes(batch, onRoad, roadLevel);
  for (const [a, b] of stops) crosswalk(batch, a, b, onRoad, roadLevel, true);
  for (const [a, b] of crosswalks) crosswalk(batch, a, b, onRoad, roadLevel);
  for (const { u: a } of avenues)
    for (const { u: b, w: h } of crosses) {
      for (const sign of [-1, 1]) {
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

        // Miter the adjoining granite caps so the outside of a turn
        // doesn't expose a wedge of underlying pavement.
        const [ax, az] = ring[i - 1],
          [bx, bz] = ring[i];
        const dx = (bx - ax) / length,
          dz = (bz - az) / length;
        function miter(u: number, v: number) {
          const norm = Math.hypot(u, v) + dx * u + dz * v;
          return norm > 1e-5 ? Math.max(-1, Math.min(1, (dx * v - dz * u) / norm)) : 0;
        }
        const prev = ring[i === 1 ? ring.length - 2 : i - 2],
          next = ring[i === ring.length - 1 ? 1 : i + 1];
        const left = miter(ax - prev[0], az - prev[1]),
          right = miter(next[0] - bx, next[1] - bz);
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
            const first = batch.positions.length;
            const t = 0.013;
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
            if (k === 0 || k === n - 1) {
              const p = batch.positions;
              for (let j = first; j < p.length; j += 3) {
                const x = p[j] - ax,
                  z = -p[j + 2] - az,
                  along = x * dx + z * dz;
                const shift = along < 0.01 ? left : along > length - 0.01 ? right : 0;
                if (!shift) continue;
                const move = Math.max(
                  -length * 0.38,
                  Math.min(length * 0.38, shift * (x * dz - z * dx)),
                );
                const base = grade(p[j], -p[j + 2]);
                p[j] += dx * move;
                p[j + 2] -= dz * move;
                p[j + 1] += grade(p[j], -p[j + 2]) - base;
              }
            }
            // Slope the entire granite nosing through the flare, including
            // its bevel. Do not leave a step across the warning strip.
            if (cut)
              for (let k = first; k < batch.positions.length; k += 3) {
                const drop = ramp(batch.positions[k], -batch.positions[k + 2]);
                batch.positions[k + 1] += drop * 1.052;
              }
            const y = roadLevel(px);
            batch.quad(
              at(u, y + 0.006, -0.04),
              at(v, y + 0.006, -0.04),
              at(v, y + 0.005, -0.38),
              at(u, y + 0.005, -0.38),
              0x4d4945,
              13,
            );
            const sediment = random("gutter:" + px + "," + pz);
            const drain = !cut && length > 4 && rand() < 0.063;
            if (!cut && !drain && sediment() < 0.63) {
              const start = u + sediment() * (v - u);
              for (let i = 0; i < 18; i++) {
                const pos = start + 0.35 * (sediment() - 0.5);
                if (pos > u && pos < v)
                  pebble(batch, at(pos, y + 0.005, -0.054 - 0.29 * sediment() ** 2), sediment);
              }
            }
            if (drain) {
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
  const onPath = surfaceTest(paths);
  drawCrossings(batch, spans, (x, z) => !onRoad(x, z) && !onPath(x, z));
  return { batch, details, fringe };
}
