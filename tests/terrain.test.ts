import { pathField } from "../src/terrain/path.ts";
import { pathStairs } from "../src/generation/pathStairs.ts";
import { housePlan } from "../src/buildings/decker.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { SurfaceBatch } from "../src/terrain/surfaceBatch.ts";
import { grade, heights, rows, width, left, bottom, step } from "../src/terrain/grade.ts";
import { sidewalkInventory } from "../src/generation/sidewalks.ts";
import { contains } from "../src/generation/geography.ts";
import { crossings } from "../src/generation/crossings.ts";
import { drawCrossings } from "../src/terrain/crossings.ts";

test("only the end cap faces outward at each end of a timber dock", () => {
  const batch = new Batch();
  const spans = crossings([{ a: [0, 0], b: [28, 0], width: 4, start: 0, end: 0, dock: true }]);
  drawCrossings(batch, spans, () => true);
  for (const x of [0, 28]) {
    let faces = 0;
    for (let i = 0; i < batch.positions.length; i += 12) {
      if ([0, 3, 6, 9].every((offset) => batch.positions[i + offset] === x)) faces++;
    }
    assert.equal(faces, 1);
  }
});

test("survey nodes and walking height match rendered triangle interiors on both grid axes", () => {
  assert.equal(heights.length, rows * width);
  for (let i = 0; i < heights.length; i++) {
    const x = left + (i % width) * step,
      z = bottom + Math.floor(i / width) * step;
    assert.equal(grade(x, z), heights[i]);
    assert.ok(Number.isFinite(heights[i]));
  }
  for (const [west, south, east, north] of [
    [278, -1754, 484, -1482],
    [1113, -3110, 1245, -2983],
    [510, -1801, 672, -1666],
  ]) {
    const b = new SurfaceBatch();
    b.cap(
      [
        [
          [west, south],
          [east, south],
          [east, north],
          [west, north],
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
    assert.ok(Math.abs(area - (east - west) * (north - south)) < 1e-5);
  }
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

test("wood houses keep level floors, climbable treads and stable window geometry on a grade", () => {
  const house = housePlan(
    {
      id: "sample",
      ring: [
        [1200, -3060],
        [1209, -3060],
        [1209, -3042],
        [1200, -3042],
      ],
      top: 11,
    },
    { left: true, setback: 2, floors: 3, finish: "F", roof: "G" },
  );
  const levels: number[] = [];
  for (let i = 0; i <= 32; i++) {
    const z = -3061.99 + i * 0.1;
    const h = house.support(1202.04, z);
    if (h === null || h === undefined) break;
    const y = h + grade(1202.04, z);
    if (levels.length) assert.ok(y >= levels.at(-1)! - 1e-6 && y - levels.at(-1)! <= 0.181);
    levels.push(y);
  }
  assert.ok(levels.at(-1)! - levels[0] > 0.5);
  const a = new Batch(),
    b = new Batch();
  house.draw(a, false);
  house.draw(b, false);
  assert.deepEqual(a.positions, b.positions);
  assert.ok(a.positions.every(Number.isFinite));
  const peak = Math.max(...a.positions.filter((_, i) => i % 3 === 1));
  assert.ok(peak > levels.at(-1)! + 9);
});

test("park stairs follow sustained longitudinal grade and preserve shallow approaches", () => {
  const incline = (x: number, z: number) => 0.19 * x + 0.02 * z;
  const run = pathStairs("test", [20, 0], [0, 0], 1.2, false, incline)[0];
  assert.ok(run.origin[0] < run.target[0]);
  assert.ok(run.flights.length >= 2);
  for (const f of run.flights) {
    assert.ok(f.rise > 0 && f.rise <= 0.17);
    for (let i = 0; i < f.steps; i++) {
      const [x, z] = run.at(f.first + i * f.tread);
      const h = run.support(x, z)! + incline(x, z);
      assert.ok(Math.abs(h - (f.bottom + i * f.rise)) < 0.001);
      assert.equal(run.support(...run.at(f.first + i * f.tread, run.width - 0.04)), null);
    }
  }
  assert.equal(pathStairs("cross", [0, 0], [0, 20], 1.2, false, incline).length, 0);
  assert.equal(pathStairs("short", [0, 0], [3, 0], 1.2, false, incline).length, 0);
  assert.equal(pathStairs("mapped", [0, 0], [3, 0], 1.2, true, incline).length, 1);
});

test("surveyed side returns carry the house finish and meet the rear corner", () => {
  const lot = {
    id: "side",
    ring: [
      [1200, -3060],
      [1209, -3060],
      [1209, -3042],
      [1200, -3042],
    ] as [number, number][],
    top: 11,
  };
  for (const [code, kind] of [
    ["W", finish.shakes],
    ["M", finish.vinyl],
    ["F", finish.clapboard],
    ["A", finish.panel],
  ] as const) {
    const house = housePlan(lot, {
      setback: 1.8,
      left: false,
      floors: 3,
      roof: "G",
      finish: code,
      leftWall: [4, 0.92, 9, 0.92, 10, 0],
      porch: "enclosed",
    });
    const shell = new Batch(),
      near = new Batch();
    assert.ok(house.footprint.some(([x, z]) => x === 1200.92 && z === -3056));
    house.draw(shell, false);
    house.draw(near, true);
    const points = new Set<string>();
    for (let i = 0; i < shell.positions.length; i += 3)
      if (shell.courses[i + 2] === kind)
        points.add(shell.positions[i] + "," + shell.positions[i + 2]);
    for (const corner of ["1200.92,3056", "1200.92,3051", "1200,3050", "1200,3042"])
      assert.ok(points.has(corner), corner);
    assert.ok(near.courses.some((value, i) => i % 3 === 2 && value === finish.paintedWood));
    assert.ok(near.positions.every(Number.isFinite));
  }
});

test("stair approaches follow the cross slope and level out at both flights", () => {
  const slope = (x: number, z: number) => 0.25 * x + 0.45 * z;
  const [stair] = pathStairs("bank", [0, 0], [12, 0], 1.2, false, slope);
  for (const pad of [stair.lower, stair.upper]) {
    for (const d of [-0.95, 0, 0.95]) {
      const [x, z] = stair.at(pad.edge, d);
      assert.ok(Math.abs(stair.support(x, z)!) < 0.02);
      const [a, b] = stair.at(pad.join, d);
      assert.ok(Math.abs(stair.support(a, b)! + slope(a, b) - pad.y) < 1e-6);
    }
  }
});

test("gable follows the upper wall and each projecting bay has a separate roof", () => {
  for (const porch of ["single", "recessed", "paired", "open"]) {
    const house = housePlan(
      {
        id: "sample",
        ring: [
          [1200, -3060],
          [1212, -3060],
          [1212, -3042],
          [1200, -3042],
        ],
        top: 11,
      },
      { left: true, setback: 2, floors: 3, roof: "G", finish: "F", porch },
    );
    const shell = new Batch();
    house.draw(shell, false);
    const wall = -house.footprint[2][1];
    const main: number[] = [],
      caps: number[] = [];
    for (let i = 0; i < shell.positions.length; i += 3) {
      if (shell.courses[i + 2] !== finish.shingle) continue;
      const x = shell.positions[i],
        z = shell.positions[i + 2];
      if (x < 1200 || x > 1212) main.push(z);
      else if (z > wall + 0.9) caps.push(x);
    }
    assert.ok(Math.abs(Math.max(...main) - wall - 0.35) < 1e-6, porch);
    assert.ok(
      caps.some((x) => x > 1206),
      porch,
    );
    if (porch === "paired" || porch === "open")
      assert.ok(
        caps.some((x) => x < 1206),
        porch,
      );
  }
});

test("the same trail can meet concrete and grass along one edge", () => {
  const field = pathField(
    [
      [
        [
          [2, 2],
          [12, 2],
          [12, 6],
          [2, 6],
          [2, 2],
        ],
      ],
    ],
    (x, z) => x > 7 && z < 2,
  );
  let soil = false,
    hard = false;
  field.triangles(0, 0, (...points) => {
    for (const p of points) {
      if (p.z !== 2) continue;
      if (p.x > 8 && p.x < 11) soil ||= p.soft;
      if (p.x > 3 && p.x < 6) {
        assert.ok(!p.soft);
        assert.ok(Math.abs(p.d) < 1e-9);
        hard = true;
      }
    }
  });
  assert.ok(soil && hard);
});
