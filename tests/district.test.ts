import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { district, start } from "../src/district.ts";
import { grade, tileKey, xyz, seed } from "../src/geography.ts";
import { frame, Batch } from "../src/geometry.ts";
const read = (name: string) => readFileSync("data/" + name + ".txt", "utf8");
const map = district({
  blocks: read("blocks"),
  lots: read("lots"),
  core: read("square-ids"),
  trees: read("trees"),
  streets: read("district"),
  skyline: read("cambridge"),
  fixtures: read("fixtures"),
  river: read("waterfront"),
});
test("positive map z is forward, with right-facing returns and shared grade", () => {
  assert.deepEqual(xyz(-2, 1.8, 100), [-2, 1.5, -100]);
  assert.equal(grade(150), -0.36);
  const { at } = frame(new Batch(), [0, 0], [0, 10]);
  assert.deepEqual(at(5, 0, 1), xyz(1, 0, 5));
  assert.equal(tileKey(-32, -96), "-1,-3");
  assert.equal(tileKey(-32.01, -96.01), "-2,-4");
});
test("Newbury sidewalk crosses the tile boundary and meets the road", () => {
  const { x, z } = start;
  assert.notEqual(tileKey(x, z), tileKey(x, z + 14));
  for (let d = 0; d < 14; d += 0.1) assert.equal(map.floor(x, z + d, 0), 0);
  assert.equal(map.floor(-161, z, 0), -0.14);
  assert.equal(map.floor(-724.5, -176, 0), undefined);
  assert.equal(map.floor(-20, -71, 0), undefined);
});
test("building identities and one entrance per selected building survive wall splitting", () => {
  const ids = new Set(map.walls.map((w) => w.id));
  assert.ok(ids.has("B014369"));
  assert.equal(ids.size, 1683);
  const entries = map.walls.filter((w) => w.entry);
  assert.ok(entries.length > 0);
  assert.equal(new Set(entries.map((w) => seed(w.id))).size, entries.length);
});
test("mapped decks follow their profiles in both directions", () => {
  for (const { a, b, start, end } of map.spans) {
    for (const reverse of [true, false]) {
      let level = reverse ? end : start;
      const count = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.15);
      for (let i = 0; i <= count; i++) {
        const t = reverse ? 1 - i / count : i / count;
        const x = a[0] + t * (b[0] - a[0]),
          z = a[1] + t * (b[1] - a[1]);
        const y = map.floor(x, z, level);
        assert.ok(
          y !== undefined && Math.abs(y - (start + t * (end - start))) < 0.002,
          `at ${x}, ${z} got ${y}`,
        );
        level = y;
      }
    }
  }
  assert.equal(map.floor(-631, -952, 0), 0);
  assert.equal(map.floor(-631, -952, 7), 7);
});
test("map arrivals use the deck while walkers under it stay at grade", () => {
  assert.equal(map.floor(-631, -952), 7);
  assert.equal(map.floor(-631, -952, 0), 0);
  assert.equal(map.floor(-950, -115), undefined);
  assert.equal(map.floor(start.x, start.z), 0);
});
