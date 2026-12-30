import assert from "node:assert/strict";
import { test } from "node:test";
import landmarks from "../data/mission-hill/landmarks.json" with { type: "json" };
import { contains, type Point } from "../src/generation/geography.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { map } from "./city.ts";

const park = landmarks.missionPark;
function at(u: number, v: number): Point {
  const [x, z] = park.origin,
    [a, b] = park.axis;
  return [x + a * u + b * v, z + b * u - a * v];
}

test("Mission Park keeps the measured steps and residential walls at both distances", () => {
  const expected = [
    [11.7, 16.9, 22.3, 27.8, 22.3],
    [79.4, 81.7, 77],
    [22.3, 35.8, 41.4, 35.6, 27.6],
  ];
  for (const [i, t] of Object.values(park.towers).entries()) {
    assert.equal(t.sections.length, t.floors.length);
    const ids = t.sections.map((oid, j) => (j ? t.building + "-" + oid : t.building));
    assert.deepEqual(
      ids.map((id) => map.roofs.find((l) => l.id === id)?.top),
      expected[i],
    );
    for (const id of ids) {
      const walls = map.facades.filter((w) => w.id === id);
      assert.ok(walls.length && walls.every((w) => w.kind === "custom" && !w.shop), id);
      for (const near of [false, true]) {
        const b = new Batch();
        for (const wall of walls) wall.style!.draw!(b, wall, near);
        assert.ok(b.positions.every(Number.isFinite), id);
        assert.ok(
          b.courses.some((k, i) => i % 3 === 2 && k === finish.room),
          id,
        );
      }
    }
  }
  // The projecting south wing was missing, leaving the street corner empty.
  assert.equal(map.walkFloor(...at(95, 17)), undefined);
  assert.notEqual(map.walkFloor(...at(95, 9)), undefined);
});

test("the Mission Park fence blocks the rail runs but leaves paths and drives open", () => {
  // The surveyed trees line the east side of the approach, outside the path.
  for (const [x, z] of [
    [783.62, -3137.13],
    [778.43, -3114.56],
    [782.43, -3115.62],
    [764.79, -3109.54],
    [758.16, -3105.57],
    [793.41, -3121.44],
  ])
    assert.ok(
      map.sites.some((site) => site.kind === "tree" && site.x === x && site.z === z),
      [x, z].join(),
    );
  for (const run of [...park.fences, ...park.walls.map((w) => w.points)]) {
    for (let i = 1; i < run.length; i++) {
      const [a, b] = run[i - 1],
        [x, z] = run[i];
      assert.equal(map.walkFloor(...at((a + x) / 2, (b + z) / 2)), undefined);
    }
  }
  for (const {
    start: [u, v],
    end,
  } of park.paths) {
    for (let s = v + 1; s < end[1] - 1; s += 1) {
      const p = at(u, s);
      assert.ok(contains(map.walkways, ...p) || map.onRoad(...p), p.join());
      assert.notEqual(map.walkFloor(...p), undefined, p.join());
    }
  }
  for (let v = 1; v <= 23; v++) {
    const p = at(75 + v * 0.09, v);
    assert.ok(map.onRoad(...p), p.join());
    assert.notEqual(map.walkFloor(...p), undefined);
  }
  for (const [u, v] of park.drive.slice(1, -1)) {
    const p = at(u, v);
    assert.ok(map.onParking(...p) || contains(map.walkways, ...p), p.join());
    assert.notEqual(map.walkFloor(...p), undefined);
  }
});
