import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { populateStreets } from "../src/generation/streets.ts";
import type { Site } from "../src/generation/geography.ts";
import { crossings } from "../src/generation/crossings.ts";
import { drawCrossings } from "../src/terrain/crossings.ts";
import { joinApproaches, lanePlan, laneMarkings } from "../src/streets/lanes.ts";
import { crosswalk } from "../src/streets/crosswalk.ts";
import { Batch, finish } from "../src/render/geometry.ts";

function draw(rows: string[][]) {
  const b = new Batch();
  laneMarkings(
    b,
    lanePlan(rows).runs,
    () => true,
    () => -0.14,
  );
  return b;
}
test("compiled lane evidence fits the road and preserves directional tags", () => {
  const rows = readFileSync("data/lanes.txt", "utf8")
    .trim()
    .split("\n")
    .map((s) => s.split(" "));
  const sources = new Set<string>();
  for (const [, , source, osm, dot, width, f, b, l, r, ld, rd, , , turn, back, ...coords] of rows) {
    sources.add(source);
    if (source === "osm") assert.ok(+osm);
    if (source === "dot") assert.ok(+dot);
    assert.ok(2 * +width - Math.abs(+l) - Math.abs(+r) >= 2.6 * (+f + +b));
    assert.equal(+l > 0, !!+ld);
    assert.equal(+r > 0, !!+rd);
    assert.ok(turn === "-" || turn.length === +f);
    assert.ok(back === "-" || back.length === +b);
    assert.ok(coords.length >= 4 && coords.length % 2 === 0);
  }
  assert.deepEqual(sources, new Set(["osm", "dot", "fit"]));
  const batch = draw(rows);
  assert.ok(batch.positions.every(Number.isFinite) && batch.courses.every(Number.isFinite));
});
test("left bike lanes follow tagged travel and reserve only the occupied curb", () => {
  const row = "lane 34 osm 123 0 8 3 0 2 -2.2 1 0 0 0 - - 0 0 0 50".split(" ");
  const plan = lanePlan([row]);
  assert.deepEqual([...plan.reserved], ["34:-1"]);
  for (const dir of [1, -1]) {
    row[10] = String(dir);
    const b = draw([row]);
    const start = b.courses.findIndex((v, i) => i % 3 === 2 && v === finish.roadSymbol);
    assert.ok(start >= 2);
    assert.equal(Math.sign(b.positions[start] - b.positions[start + 6]), dir);
  }
});
test("dashed dividers keep phase around a bend", () => {
  const row = "lane 1 dot 0 1 5 2 0 0 0 0 0 0 0 - - 0 0 0 10 10 10".split(" ");
  const b = draw([row]);
  // [0,3], [9,10], [10,12], [18,20]
  assert.equal(b.indices.length, 24);
  assert.deepEqual(b.positions.slice(15, 18), b.positions.slice(24, 27));
  assert.ok(Math.abs(b.positions[30] - 2) < 0.1);
});
test("a short mapped crossing extends equally to both curbs", () => {
  const b = new Batch();
  crosswalk(
    b,
    [-4, 0],
    [4, 0],
    (x) => Math.abs(x) <= 5.5,
    () => -0.14,
  );
  const xs = b.positions.filter((_, i) => i % 3 === 0);
  assert.ok(Math.min(...xs) < -5.35 && Math.max(...xs) > 5.35);
  assert.ok(xs.every((x) => Math.abs(x) < 5.5));
});
test("both edges of an oblique crossing reach the curb", () => {
  const b = new Batch();
  crosswalk(
    b,
    [-5, 0],
    [5, 0],
    (x, z) => Math.abs(x - 0.35 * z) <= 5,
    () => -0.14,
  );
  for (const z of [-1.48, 1.48])
    for (const sign of [-1, 1])
      assert.ok(
        b.positions.some(
          (v, i) =>
            i % 3 === 0 &&
            Math.abs(b.positions[i + 2] + z) < 0.001 &&
            Math.abs(v - 0.35 * z - sign * 4.9) < 0.03,
        ),
      );
});

test("a two-way bridge picks up street grade and divider with upward-facing pavement", () => {
  const spans = crossings([{ a: [0, 0], b: [0, 80], width: 10.8, start: 0, end: 7 }]);
  const { runs } = lanePlan(["lane 1 osm 0 0 10 3 1 2 2 -1 1 0 0 - - 0 2 0 -36".split(" ")]);
  joinApproaches(spans, runs, () => -0.14);
  assert.deepEqual(runs[0].path[0], [0, 0]);
  assert.equal(spans[0].start, -0.14);
  assert.equal(spans[0].dividerStart, 4);
  const batch = new Batch();
  drawCrossings(batch, spans, () => false);
  const { positions: p, indices, courses } = batch;
  let faces = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = 3 * indices[i],
      b = 3 * indices[i + 1],
      c = 3 * indices[i + 2];
    if (courses[a + 2] !== finish.road) continue;
    assert.ok((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) > 0);
    faces++;
  }
  assert.equal(faces, 4);
});

test("bike space inside parking keeps the curb available and paint out of parked cars", () => {
  const row = "lane 1 fit 0 0 7 1 1 -3.8 2.1 -1 1 0 0 - - 0 0 0 50".split(" ");
  assert.deepEqual([...lanePlan([row]).reserved], ["1:1"]);
  const batch = draw([row]);
  const x = batch.positions.filter(
    (_, i) => i % 3 === 0 && batch.courses[i + 2] === finish.roadSymbol,
  );
  assert.ok(x.some((v) => v < 0) && x.some((v) => v > 0));
  assert.ok(x.every((v) => (v < 0 ? v >= -4.75 && v <= -3.2 : v >= 4.9 && v <= 7)));
});

test("centerlines follow a crest between paint vertices", () => {
  const row = "lane 1 fit 0 0 7 1 1 -2.1 -2.1 0 0 0 0 - - 0 0 6 0".split(" ");
  const batch = new Batch();
  const level = (x: number) => -0.03 * Math.abs(x - 3);
  laneMarkings(batch, lanePlan([row]).runs, () => true, level);
  assert.ok(batch.positions.some((v, i) => i % 3 === 0 && v === 3));
});

test("curb occupancy follows the segment side and respects reserved lanes", () => {
  const sites: Site[] = [];
  populateStreets(
    ["curb 12:-1:0 0 -1 0 0 6 0", "curb 12:1:0 0 1 0 0 -6 0", "curb 13:-1:0 0 -1 0 0 6 12"].map(
      (s) => s.split(" "),
    ),
    sites,
    ["parking 1 1.25 0", "curbFill 12 0 1", "curbFill 13 1 0"].map((s) => s.split(" ")),
    [],
    [-20, -20, 20, 20],
    () => false,
    () => true,
    () => false,
    undefined,
    new Set(["13:-1"]),
  );
  assert.deepEqual(
    sites.map((s) => [s.kind, s.x, s.z]),
    [["car", -4.75, 0]],
  );
});
