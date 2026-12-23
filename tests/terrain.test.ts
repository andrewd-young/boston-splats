import assert from "node:assert/strict";
import { test } from "node:test";
import { SurfaceBatch } from "../src/terrain/surfaceBatch.ts";
import { grade, heights, rows, width, left, bottom, step } from "../src/terrain/grade.ts";
import { sidewalkInventory } from "../src/generation/sidewalks.ts";
import { contains } from "../src/generation/geography.ts";

test("survey nodes and walking height match rendered triangle interiors on both grid axes", () => {
  assert.equal(heights.length, rows * width);
  for (let i = 0; i < heights.length; i++) {
    const x = left + (i % width) * step,
      z = bottom + Math.floor(i / width) * step;
    assert.equal(grade(x, z), heights[i]);
    assert.ok(Number.isFinite(heights[i]));
  }
  const b = new SurfaceBatch();
  b.cap(
    [
      [
        [278, -1754],
        [484, -1754],
        [484, -1482],
        [278, -1482],
      ],
    ],
    -0.14,
    0xffffff,
  );
  let area = 0;
  for (let i = 0; i < b.indices.length; i += 3) {
    const [a, c, d] = b.indices.slice(i, i + 3).map((j) => 3 * j);
    const p = b.positions;
    const x = (p[a] + p[c] + p[d]) / 3;
    const z = -(p[a + 2] + p[c + 2] + p[d + 2]) / 3;
    const y = (p[a + 1] + p[c + 1] + p[d + 1]) / 3;
    assert.ok(Math.abs(y - grade(x, z) + 0.14) < 1e-6);
    area +=
      Math.abs((p[c] - p[a]) * (p[d + 2] - p[a + 2]) - (p[d] - p[a]) * (p[c + 2] - p[a + 2])) / 2;
  }
  assert.ok(Math.abs(area - 206 * 272) < 1e-5);
});

test("sidewalk inventory leaves holes open, separates asphalt and keeps curb cuts independent", () => {
  const { brick, asphalt, known, cuts } = sidewalkInventory(
    [
      "swBrick 0 0 8 0 8 8 0 8",
      "swHole 2 2 4 2 4 4 2 4",
      "swAsphalt 7 0 10 0 10 8 7 8",
      "cutroad 5 0 7 0 7 1 5 1",
    ].map((line) => line.split(" ")),
  );
  assert.ok(!contains(known, 3, 3));
  assert.ok(contains(brick, 7.5, 1) && !contains(asphalt, 7.5, 1));
  assert.ok(contains(asphalt, 9, 1) && contains(cuts, 6, 0.5));
});
