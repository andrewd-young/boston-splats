import type { MultiPolygon, Polygon } from "polygon-clipping";
import clip from "../generation/clip.ts";
import type { District } from "../generation/district.ts";
import { finish } from "../render/geometry.ts";
import { surfaceTest } from "../generation/geography.ts";
import { flat, flare, landingPads } from "../generation/grid.ts";

type Layer = [color: number, kind: number, shape: MultiPolygon];
export type PavingPlan = ReturnType<typeof planPaving>;

// Preserve clipping order and double precision through the bake. Grade,
// vertex subdivision and normals still come from the same surface batch.
export function planPaving({
  profile,
  inventory,
  courts,
  roads,
  water,
  parking,
  grass,
  trails: paths,
  trailLandings,
  turf,
  stairPads,
  excavations,
  walkMaterials,
  walkways,
  publicParks,
  paving,
  avenues,
  corners,
  sidewalks,
  ramp,
}: District) {
  const [x, z, X, Z] = profile.extent;
  const strip = (a: number, b: number): Polygon => [
    [
      [x, a],
      [X, a],
      [X, b],
      [x, b],
    ],
  ];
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
  const pads = landingPads(corners);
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
    draw(fallback(clip.intersection(area, bitumen)), 0xffffff, finish.path);
    draw(fallback(clip.difference(area, brick, pavers, bitumen)), 0xcabfb2, finish.concrete);
  }

  const pavedAreas: Layer[] = [];
  if (inlays.length) pavedAreas.push([0xebdbc1, finish.concrete, clip.intersection(walk, inlays)]);
  finishes(clip.difference(walk, inlays, ...pads, ...courts.holes), (shape, color, kind) =>
    pavedAreas.push([color, kind, shape]),
  );
  const ramps: Layer[] = [];
  // Clip the inventory only once for all landings. The pads never overlap.
  const landings = corners.map((): { shape: Polygon; color: number; kind: number }[] => []);
  function land(parts: MultiPolygon, color: number, kind: number) {
    for (const shape of parts) {
      const [u, v] = shape[0][0];
      const index = corners.findIndex(
        ([a, b]) => Math.abs(a - u) <= flare + 0.001 && Math.abs(b - v) <= flare + 0.001,
      );
      if (index >= 0) landings[index].push({ shape, color, kind });
    }
  }
  // Lawns follow the slope beside the paving. Record only the ones a landing cuts.
  const lawnCuts: [index: number, rest: MultiPolygon][] = [];
  if (pads.length) {
    finishes(clip.difference(clip.intersection(walk, pads), trailLandings), land);
    land(trailLandings, 0xffffff, finish.path);
    for (const [i, lawn] of grass.entries()) {
      const xs = lawn[0].map((p) => p[0]),
        zs = lawn[0].map((p) => p[1]);
      const left = Math.min(...xs) - flare,
        right = Math.max(...xs) + flare,
        low = Math.min(...zs) - flare,
        high = Math.max(...zs) + flare;
      const near = pads.filter((_, j) => {
        const [a, b] = corners[j];
        return a > left && a < right && b > low && b < high;
      });
      if (!near.length) continue;
      const sloped = clip.intersection([lawn], near);
      if (!sloped.length) continue;
      land(sloped, 0x738343, finish.grass);
      lawnCuts.push([i, clip.difference([lawn], near)]);
    }
  }
  for (const [i, landing] of landings.entries()) {
    const [a, b] = corners[i];
    if (!landing.length) continue;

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
              kind !== finish.grass &&
              Math.max(Math.abs(l - a), Math.abs(r - a), Math.abs(s - b), Math.abs(t - b)) <
                flat + 0.001
            )
              ramps.push([0xbeb6a9, finish.concrete, [rings]]);
            else ramps.push([color, kind, [rings]]);
        }
    }
  }
  const asphalt = excavations.length ? clip.difference(roads, ...excavations) : roads;
  const strips: MultiPolygon = [];
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1],
      r = cuts[i];
    strips.push(
      ...clip.intersection(asphalt, [
        [
          [l, z],
          [r, z],
          [r, Z],
          [l, Z],
        ],
      ]),
    );
  }

  const depths = sidewalks.map((strip) => {
    if (ramp(strip.x, strip.z)) return 0;
    let depth = Math.min(strip.depth, 4.1);
    while (
      depth > 0.2 &&
      jointless(strip.x + Math.sin(strip.angle) * depth, strip.z - Math.cos(strip.angle) * depth)
    )
      depth -= 0.1;

    return depth;
  });
  return { pavedAreas, ramps, strips, depths, trails: paths, lawnCuts };
}
