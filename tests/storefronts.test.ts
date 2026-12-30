import survey from "../data/mission-hill/storefronts.json" with { type: "json" };
import landmarks from "../data/mission-hill/landmarks.json" with { type: "json" };
import { Batch } from "../src/render/geometry.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { profile } from "../src/neighborhoods/profile.ts";
import { map } from "./city.ts";

test("surveyed bays resolve once on their building and leave other walls free of shops", () => {
  for (const [id, bays] of Object.entries(profile.storefronts!)) {
    const walls = map.facades.filter((w) => w.id === id);
    assert.ok(walls.length, id);
    const shops = walls.filter((w) => w.shop);
    assert.equal(shops.length, bays.length, id);
    for (const { at, design, panel } of bays) {
      const matches = shops.filter(
        (w) => Math.hypot((w.a[0] + w.b[0]) / 2 - at[0], (w.a[1] + w.b[1]) / 2 - at[1]) < 0.5,
      );
      assert.equal(matches.length, 1, id);
      const [w] = matches;
      assert.deepEqual(w.store, design, id);
      assert.equal(w.panel, panel, id);
      if (panel !== undefined) assert.ok(profile.panels![panel]?.[0], id);
    }
  }
});

test("Tremont homes, offices and vacant storefronts do not receive restaurant signs", () => {
  const fronts = (id: string) => map.facades.filter((w) => w.id === id && w.shop);
  const names = (id: string) =>
    fronts(id).flatMap((w) => (w.panel === undefined ? [] : [profile.panels![w.panel][0]]));
  for (const id of ["B030469", "B030742", "B030513", "B030842"])
    assert.equal(fronts(id).length, 0, id);
  assert.deepEqual(names("B030843"), []);
  assert.equal(fronts("B030843").filter((w) => w.store?.form === "vacant").length, 2);
  assert.deepEqual(names("B030470").sort(), ["1457", "Needham Bank"]);
  assert.deepEqual(names("B032570"), ["TRANSIT POLICE"]);
  // The street falls along the building, so individual walls have different heights.
  const roof = map.roofs.find((lot) => lot.id === "B032570")!;
  assert.equal(roof.top, 5.3);
  for (const w of fronts("B032570"))
    assert.ok(Math.abs(w.top + w.datum! - roof.top - roof.datum!) < 1e-5);
  assert.ok(map.facades.some((w) => w.id === "B032570-rear" && w.top > 11));
  assert.deepEqual(names("B031265"), ["HILLSIDE MARKET"]);
  assert.deepEqual(names("B030796"), ["BOARDWALK PROPERTIES"]);
  assert.deepEqual(names("B030478"), ["Crispy Dough Pizzeria"]);
  assert.deepEqual(names("B029963"), ["NACHLO"]);
});

test("Huntington separates dining, apartment entrances and clinical glazing", () => {
  for (const id of ["B030578", "B030579"]) {
    const wall = map.facades.find((w) => w.id === id && w.shop)!;
    assert.ok(wall.oriel && wall.store?.awning, id);
  }
  const corner = map.facades.filter((w) => w.id === "B031085" && w.shop);
  assert.equal(corner.length, 2);
  assert.ok(corner.every((w) => w.store?.form === "diner"));
  assert.deepEqual(
    corner.flatMap((w) => (w.panel === undefined ? [] : [profile.panels![w.panel][0]])),
    ["Mama’s Place"],
  );
  const office = map.facades.find((w) => w.id === "B031107" && w.shop)!;
  assert.equal(office.store?.form, "office");
  assert.equal(office.panel, undefined);
  const clinic = map.facades.filter((w) => w.id === survey.clinic.building);
  assert.ok(clinic.length);
  for (const near of [true, false]) {
    const batch = new Batch();
    for (const wall of clinic) {
      assert.equal(wall.kind, "custom");
      assert.ok(!wall.shop);
      wall.style!.draw!(batch, wall, near);
    }
    let lettering = 0;
    for (let i = 2; i < batch.courses.length; i += 3) if (batch.courses[i] === 14) lettering++;
    assert.equal(lettering, 4);
    assert.ok(batch.positions.every(Number.isFinite));
  }
});

test("the Huntington parklet occupies parking space and keeps a sidewalk route", () => {
  const { origin, end, tables, shades } = landmarks.parklet;
  assert.equal(tables.length, shades.length);
  const dx = end[0] - origin[0],
    dz = end[1] - origin[1],
    length = Math.hypot(dx, dz);
  for (const u of tables) {
    const x = origin[0] + (dx * u) / length,
      z = origin[1] + (dz * u) / length;
    assert.ok(map.onRoad(x, z));
    assert.equal(map.walkFloor(x, z, 0), undefined);
    assert.ok(!map.sites.some((s) => s.kind === "car" && Math.hypot(x - s.x, z - s.z) < 3.3));
    const sx = x + (dz * 2) / length,
      sz = z - (dx * 2) / length;
    assert.ok(!map.onRoad(sx, sz) && map.walkFloor(sx, sz, 0) !== undefined);
  }
});
