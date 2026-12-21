import assert from "node:assert/strict";
import { test } from "node:test";
import type { MultiPolygon } from "polygon-clipping";
import { district } from "../src/generation/district.ts";
import { contains, surfaceTest } from "../src/generation/geography.ts";
import { ground } from "../src/terrain/ground.ts";

test("an inland district needs no waterfront, grid, lawn or local fixture defaults", () => {
  const map = district(
    { blocks: "", lots: "", streets: "path 2000 100 2004 100 2004 120 2000 120", fixtures: "" },
    {
      name: "Test",
      start: { x: 2002, z: 108, yaw: 0, pitch: 0 },
      bounds: [1995, 95, 2010, 125],
      extent: [1990, 90, 2015, 130],
      labels: [],
      frontage: { bricks: [0x775544], bayWidth: 3, stoneBayWidth: 4, floorHeight: 3 },
    },
  );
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
