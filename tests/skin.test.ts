import type { MultiPolygon } from "polygon-clipping";
import { test } from "node:test";
import assert from "node:assert/strict";
import { grade } from "../src/generation/geography.ts";
import { relief } from "../src/terrain/relief.ts";
import { groundSkin, samples, stride } from "../src/terrain/skin.ts";

const lawn: MultiPolygon = [
  [
    [
      [-8, 0],
      [8, 0],
      [8, 8],
      [-8, 8],
      [-8, 0],
    ],
  ],
];
const water: MultiPolygon = [
  [
    [
      [-10, 0],
      [10, 0],
      [10, -4],
      [-10, -4],
      [-10, 0],
    ],
  ],
];
const field = relief(lawn, [], [], [], water);
test("grass thins along the whole bank and recovers inland", () => {
  const dry = relief(lawn, [], []);
  assert.equal(field.shoreline(0, 0), 1);
  assert.ok(field.density(0, 1) < dry.density(0, 1));
  assert.equal(field.density(0, 4), dry.density(0, 4));
  assert.equal(field.elevation(0, 0), 0);
});
test("stone classes respect cleared patches, grade and deterministic tile ownership", () => {
  const mask = new Uint8ClampedArray(samples * samples * 4);
  assert.equal(groundSkin(field, -8, 0, mask).length, 0);
  mask.fill(255);
  const rocks = groundSkin(field, -8, 0, mask);
  assert.ok(rocks.length > 0);
  groundSkin(field, 0, 0, mask);
  assert.deepEqual(rocks, groundSkin(field, -8, 0, mask));
  let bank = 0,
    inland = 0;
  for (let i = 0; i < rocks.length; i += stride) {
    const x = rocks[i],
      z = -rocks[i + 2];
    assert.ok(x >= -8 && x < 0 && z >= 0 && z < 8);
    assert.ok(
      Math.abs(rocks[i + 1] + 0.18 * rocks[i + 5] - grade(z) - field.elevation(x, z)) < 1e-5,
    );
    if (z < 2) bank++;
    if (z > 6) inland++;
  }
  assert.ok(bank > inland);
});
