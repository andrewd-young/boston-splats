import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { frontage } from "../src/buildings/frontage.ts";
import { assignVenues } from "../src/generation/architecture.ts";
import { grade, type Wall } from "../src/generation/geography.ts";
import type { FrontageStyle, Venue } from "../src/generation/neighborhood.ts";
import { profile } from "../src/neighborhoods/profile.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { sheetHeight, atlasHeight, panelUV } from "../src/render/signs.ts";
import { Instances } from "../src/render/model.ts";

const style: FrontageStyle = { bricks: [0x804239], bayWidth: 3, stoneBayWidth: 4, floorHeight: 4 };
const wall = (length: number): Wall =>
  ({
    id: "row",
    kind: "commercial",
    top: 12,
    base: 0,
    street: true,
    a: [0, 0],
    b: [length, 0],
  }) as Wall;
const venue = (x: number, panel: number, rest: Partial<Venue> = {}): Venue => ({
  at: [[x, 0.5]],
  panel,
  front: "pub",
  paint: 0x203040,
  ...rest,
});

test("bars share a long wall in door order without overlapping", () => {
  const w = wall(48);
  assignVenues([w], [venue(38, 3), venue(8, 1), venue(22, 2, { width: 6 })]);
  assert.deepEqual(
    w.venues!.map(({ l, r, venue }) => [venue.panel, l, r]),
    [
      [1, 0, 15],
      [2, 19, 25],
      [3, 30, 46],
    ],
  );
  const far = wall(20);
  assignVenues([far], [{ ...venue(8, 1), at: [[8, 9]] }]);
  assert.equal(far.venues, undefined, "a distant point must not claim a wall");
});

test("every bar front stays inside its wall and keeps its sign at both distances", () => {
  for (const front of ["pub", "rollup", "club"] as const)
    for (const length of [4.2, 11, 30]) {
      const w = wall(length);
      assignVenues([w], [venue(length / 2, 5, { front, awning: 0x992222, blade: true })]);
      for (const near of [undefined, new Instances()]) {
        const b = new Batch();
        frontage(b, w, style, near, near && new Batch());
        let signs = 0;
        for (let i = 0; i < b.positions.length; i += 3) {
          assert.ok(b.positions.slice(i, i + 3).every(Number.isFinite));
          assert.ok(
            b.positions[i] > -0.5 && b.positions[i] < length + 0.5,
            front + " leaves its wall",
          );
          if (b.courses[i + 2] === 14) signs++;
        }
        assert.ok(signs >= 4, front + " lost its sign");
      }
    }
});

test("a one-storey bar hangs its sign below the roof trim", () => {
  const w = { ...wall(11), top: 3.9 };
  assignVenues([w], [venue(5, 5)]);
  for (const near of [undefined, new Instances()]) {
    const b = new Batch();
    frontage(b, w, style, near, near && new Batch());
    let sign = -Infinity,
      roof = -Infinity;
    for (let i = 0; i < b.positions.length; i += 3) {
      roof = Math.max(roof, b.positions[i + 1]);
      if (b.courses[i + 2] === 14) sign = Math.max(sign, b.positions[i + 1]);
    }
    assert.ok(sign < roof - 0.6, `sign ${sign} meets the trim under ${roof}`);
  }
});

test("mapped bars and the ballpark own real walls, signs and sidewalks", () => {
  const panels = profile.panels!;
  assert.ok(profile.venues!.every(({ panel }) => panels[panel]));
  const names = profile.venues!.map(({ panel }) => panels[panel][0]);
  assert.equal(new Set(names).size, names.length);
  const lots = readFileSync("data/lansdowne/lots.txt", "utf8");
  const park = profile.landmarks!.find((l) => l.id === "fenway-park")!;
  for (const id of park.replace!) assert.ok(lots.includes(id));
  // The field is walkable, its walls are solid and all four bordering sidewalks are open.
  assert.equal(typeof park.support!(-250, -1722), "number");
  assert.equal(park.support!(-315, -1785), null);
  for (const [x, z] of [
    [-240, -1830],
    [-170, -1700],
    [-327, -1690],
    [-344, -1748],
  ])
    assert.equal(park.support!(x, z), undefined);
});

test("Fenway gates keep their mapped signs and clear thresholds", () => {
  const park = profile.landmarks!.find((l) => l.id === "fenway-park")!;
  const b = new Batch();
  park.asset(b, { anchor: park.anchor, lots: [], water: [] });
  const signs = new Batch();
  for (const [name, x, z] of [
    ["A", -271.7, -1827.2],
    ["B", -175, -1618.6],
    ["C", -296.6, -1635.5],
    ["D", -177.3, -1826.4],
    ["E", -334.6, -1741.2],
    ["K", -175, -1609.2],
  ] as const) {
    const panel = profile.panels!.findIndex((p) => p[0] === "GATE " + name);
    assert.ok(panel >= 0);
    signs.courses = Array(12).fill(0);
    panelUV(signs, panel);
    let found = false;
    for (let t = 0; t < b.indices.length; t += 3) {
      const i = b.indices[t] * 3;
      if (b.courses[i + 2] !== 14 && (b.courses[i + 2] & 63) !== finish.granite) continue;
      const ids = b.indices.slice(t, t + 3).map((j) => 3 * j);
      const xs = ids.map((j) => b.positions[j]);
      const zs = ids.map((j) => -b.positions[j + 2]);
      if (
        b.courses[i + 2] === 14 &&
        b.courses[i] === signs.courses[0] &&
        b.courses[i + 1] === signs.courses[1]
      ) {
        const distance = Math.hypot(
          (Math.min(...xs) + Math.max(...xs)) / 2 - x,
          (Math.min(...zs) + Math.max(...zs)) / 2 - z,
        );
        // C occupies the short return. E's mapped node sits inside the surveyed wall.
        assert.ok(distance < (name === "E" ? 0.8 : 0.5), name + " sign moved");
        found = true;
      }
      if (
        (name === "A" || name === "D") &&
        (b.courses[i + 2] & 63) === finish.granite &&
        Math.min(...xs) < x &&
        Math.max(...xs) > x &&
        Math.abs(zs[0] - z) < 0.5
      )
        assert.ok(
          xs.every((a, j) => b.positions[ids[j] + 1] - grade(a, zs[j]) < 0.2),
          name + " plinth crosses door",
        );
    }
    assert.ok(found, "Missing gate " + name);
  }
});

test("the surface shader scales signs by the sheet the canvas draws", () => {
  const glsl = readFileSync("src/shaders/surface.glsl", "utf8");
  assert.equal(glsl.split(`${atlasHeight}./${sheetHeight}.`).length, 3);
});
