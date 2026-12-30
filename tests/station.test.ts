import assert from "node:assert/strict";
import { test } from "node:test";
import { Batch, frame } from "../src/render/geometry.ts";
import { map } from "./city.ts";

test("Tremont canopy leaves the aisles open and blocks the store and pump islands", () => {
  const station = map.landmarks.find((l) => l.id === "tremont-fuel")!;
  const lot = station.lots[0];
  assert.ok(map.replaced(lot));
  assert.ok(!map.facades.some((w) => w.id === lot.id));
  const batch = new Batch();
  station.asset(batch, { anchor: station.anchor, lots: station.lots, water: map.water });
  assert.ok(batch.positions.length && batch.positions.every(Number.isFinite));
  const { at } = frame(batch, lot.ring[1], lot.ring[2]);
  function floor(u: number, d: number) {
    const [x, , z] = at(u, 0, d);
    return map.walkFloor(x, -z, 0, 0.24);
  }
  for (const u of [11, 21]) {
    for (let d = 1; d >= -10; d -= 0.25) assert.equal(floor(u, d), 0, [u, d].join());
    assert.equal(floor(u, -12), undefined);
  }
  for (const u of [6, 16, 26]) assert.equal(floor(u, -5), undefined);
  assert.equal(floor(33.35, -1.3), undefined);
});

test("the recessed garage entry stops at the shutter", () => {
  const wall = map.facades.find((w) => w.id === "B030883" && w.a[0] === 905.64)!;
  const { at } = frame(new Batch(), wall.a, wall.b);
  for (const depth of [1, 3, 6]) {
    const [x, , z] = at(4.5, 0, -depth);
    assert.equal(map.walkFloor(x, -z), depth < 4 ? 0 : undefined);
  }
});

test("the mixed-use corner owns its shop wing without apartment stairs in the storefront", () => {
  const pub = map.landmarks.find((l) => l.id === "puddingstone")!;
  const lot = pub.lots[0];
  assert.ok(map.replaced(lot) && !map.houses.has(lot));
  const batch = new Batch();
  pub.asset(batch, { anchor: pub.anchor, lots: pub.lots, water: map.water });
  assert.ok(batch.positions.length && batch.positions.every(Number.isFinite));
  const { at } = frame(batch, lot.ring[0], lot.ring[1]);
  for (const u of [-3.5, 1.2, 9.2]) {
    const [x, , z] = at(u, 0, -1);
    assert.equal(map.walkFloor(x, -z), undefined);
    const [a, , b] = at(u, 0, 1.2);
    assert.notEqual(map.walkFloor(a, -b), undefined);
  }
});
