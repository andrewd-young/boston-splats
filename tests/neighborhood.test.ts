import type { Neighborhood, Landmark } from "../src/generation/neighborhood.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { MultiPolygon } from "polygon-clipping";
import { district } from "../src/generation/district.ts";
import { contains, grade, surfaceTest } from "../src/generation/geography.ts";
import { finish } from "../src/render/geometry.ts";
import { planPaving } from "../src/terrain/paving.ts";
import { ground } from "../src/terrain/ground.ts";

test("an inland district needs no waterfront, grid, lawn or local fixture defaults", () => {
  const data = {
    blocks: "",
    lots: "",
    streets: "path 2000 100 2004 100 2004 120 2000 120",
    fixtures: "",
  };
  const map = district(data, {
    name: "Test",
    start: { x: 2002, z: 108, yaw: 0, pitch: 0 },
    bounds: [1995, 95, 2010, 125],
    extent: [1990, 90, 2015, 130],
    labels: [],
    frontage: { bricks: [0x775544], bayWidth: 3, stoneBayWidth: 4, floorHeight: 3 },
  });
  const surveyed = district(
    { ...data, sidewalks: "swSlab 1998 98 2006 98 2006 103 1998 103" },
    map.profile,
  );
  const baked = JSON.parse(JSON.stringify(planPaving(surveyed)));
  const production = district(data, map.profile, baked.trails);
  assert.equal(production.floor(2002, 101), 0);
  assert.ok(production.floor(2002, 108)! > 0);
  assert.deepEqual(ground(production, baked).batch, ground(surveyed).batch);
  assert.equal(map.floor(0, 0), undefined);
  assert.equal(map.floor(1998, 108), 0);
  assert.ok(map.floor(2002, 108)! > 0);
  assert.equal(map.reflectiveWater.length, 0);
  assert.equal(map.sites.length, 0);
  const { batch, details } = ground(map);
  assert.ok(batch.positions.length > 0 && batch.positions.every(Number.isFinite));
  assert.ok(
    [...details.values()].some((t) => Math.abs(t.x - 2002) < 48 && Math.abs(t.z - 108) < 48),
  );
});

test("indexed surface checks preserve holes, overlapping polygons and exact edges", () => {
  const polygons: MultiPolygon = [
    [
      [
        [-10, -16],
        [10, -16],
        [10, 16],
        [-10, 16],
      ],
      [
        [-4, -8],
        [4, -8],
        [4, 8],
        [-4, 8],
      ],
    ],
    [
      [
        [0, 0],
        [12, -12],
        [12, 12],
        [0, 0],
      ],
    ],
  ];
  const hit = surfaceTest(polygons);
  for (let x = -13; x <= 13; x += 0.5)
    for (let z = -17; z <= 17; z += 0.5)
      assert.equal(hit(x, z), contains(polygons, x, z), [x, z].join());
});

test("sections resolve frontage and paving independently and reject stale landmark assignments", () => {
  const area: MultiPolygon = [
    [
      [
        [0, 0],
        [8, 0],
        [8, 8],
        [0, 8],
      ],
    ],
  ];
  const data = {
    blocks: "brick house 10 0 1 1 1 6 1",
    lots: "house 10 1 1 6 1 6 2 1 2",
    streets: "",
    fixtures: "",
  };
  const profile: Neighborhood = {
    name: "Sample",
    start: { x: 0, z: 0, yaw: 0, pitch: 0 },
    bounds: [-10, -10, 10, 10],
    extent: [-10, -10, 10, 10],
    labels: [],
    frontage: { bricks: [0x987654], bayWidth: 3, stoneBayWidth: 4, floorHeight: 3 },
    sections: [
      { id: "walk", area, paving: "brick", frontage: { bayWidth: 2 } },
      { id: "court", area, paving: "pavers" },
    ],
  };
  const map = district(data, profile);
  assert.equal(map.facades[0].style?.bayWidth, 2);
  assert.equal(map.facades[0].style?.floorHeight, 3);
  assert.equal(profile.frontage.bayWidth, 3);
  assert.ok(!contains(map.paving.brick, 3, 4) && contains(map.paving.pavers, 3, 4));
  const landing = { ...map, corners: [[0, 4] as [number, number]], ramp: () => -0.08 };
  const { batch } = ground(landing);
  const baked = JSON.parse(JSON.stringify(planPaving(landing)));
  assert.deepEqual(ground(landing, baked).batch, batch);
  baked.depths.push(0);
  assert.throws(() => ground(landing, baked), /Paving plan/);
  const materials = new Set<number>();
  for (let i = 0; i < batch.positions.length; i += 3) {
    if (
      Math.abs(batch.positions[i + 1] - grade(batch.positions[i], -batch.positions[i + 2]) + 0.08) >
      0.001
    )
      continue;
    const kind = batch.courses[i + 2];
    materials.add(kind);
    if (batch.positions[i] !== 0)
      assert.equal(kind, batch.positions[i] > 0 ? finish.pavers : finish.concrete);
  }
  assert.deepEqual(materials, new Set([finish.pavers, finish.concrete]));
  const spec: Landmark = {
    id: "hall",
    name: "Hall",
    anchor: [2, 2],
    replace: ["house"],
    asset: () => {},
  };
  const build = (...landmarks: Landmark[]) => district(data, { ...profile, landmarks });
  assert.throws(() => build({ ...spec, replace: ["missing"] }), /footprint/);
  assert.throws(() => build(spec, { ...spec, id: "other" }), /conflicting/);
  assert.throws(() => build({ ...spec, id: "walk" }), /duplicate/);
  assert.throws(() => build({ ...spec, anchor: [Infinity, 0] }), /anchor/);
  assert.throws(
    () => district(data, { ...profile, sections: [{ id: "bad", area: { plazaAt: [1, 2] } }] }),
    /Unresolved/,
  );
});

test("mapped pedestrian surfaces replace court finishes without stacking triangles", () => {
  const area: MultiPolygon = [
    [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    ],
  ];
  const map = district(
    {
      fixtures: "",
      blocks: "",
      lots: "",
      streets: [
        "walkway 0 0 10 0 10 10 0 10",
        "walkAsphalt 0 0 4 0 4 10 0 10",
        "cutwalkAsphalt 1 1 3 1 3 3 1 3",
        "walkConcrete 4 0 7 0 7 10 4 10",
        "walkBlocks 7 0 10 0 10 6 7 6",
        "walkGravel 7 6 10 6 10 9 7 9",
        "walkPacked 7 9 10 9 10 10 7 10",
      ].join("\n"),
    },
    {
      name: "Campus",
      start: { x: 1, z: 5, yaw: 0, pitch: 0 },
      bounds: [0, 0, 10, 10],
      extent: [0, 0, 10, 10],
      labels: [],
      frontage: { bricks: [0x987654], bayWidth: 3, stoneBayWidth: 4, floorHeight: 3 },
      sections: [{ id: "quad", area, paving: "brick" }],
    },
  );
  const { batch } = ground(map);
  const areas = new Map<number, number>();
  const { positions: p, indices, courses } = batch;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3).map((v) => v * 3);
    const kind = courses[a + 2];
    if (kind === finish.path) assert.equal(courses[a], 1);
    const size =
      Math.abs((p[a] - p[b]) * (p[a + 2] - p[c + 2]) - (p[a] - p[c]) * (p[a + 2] - p[b + 2])) / 2;
    if (size) areas.set(kind, (areas.get(kind) ?? 0) + size);
  }
  assert.deepEqual(
    areas,
    new Map([
      [finish.path, 36],
      [finish.concrete, 30],
      [finish.paving, 18],
      [finish.gravel, 9],
      [finish.packed, 3],
      [finish.pavers, 4],
    ]),
  );
});
