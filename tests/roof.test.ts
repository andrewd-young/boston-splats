import assert from "node:assert/strict";
import { test } from "node:test";
import { inside, type Point } from "../src/generation/geography.ts";
import { lotRoof, rooftopPlan, roofRectangle, roofRise } from "../src/buildings/roof.ts";
import { housePlan } from "../src/buildings/decker.ts";
import { onDeck } from "../src/interiors/plan.ts";
import { Batch } from "../src/render/geometry.ts";

const ring: Point[] = [
  [1200, -3060],
  [1210, -3060],
  [1210, -3042],
  [1200, -3042],
];
const peak = (b: Batch) => Math.max(...b.positions.filter((_, i) => i % 3 === 1));

test("rooftop equipment stays on the roof, apart from its neighbors", () => {
  // An L-shaped roof has a corner that belongs to the building next door.
  const shape: Point[] = [
    [0, 0],
    [24, 0],
    [24, 10],
    [11, 10],
    [11, 26],
    [0, 26],
  ];
  const kinds = new Set<string>();
  for (let n = 0; n < 60; n++) {
    const { a, b, fixtures } = rooftopPlan("roof" + n, shape);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      dx = (b[0] - a[0]) / length,
      dz = (b[1] - a[1]) / length;
    fixtures.forEach((f, i) => {
      kinds.add(f.kind);
      for (const u of [f.u, f.u + f.w])
        for (const d of [f.d, f.d + f.deep])
          assert.ok(inside(a[0] + dx * u + dz * d, a[1] + dz * u - dx * d, shape), f.kind);
      for (const o of fixtures.slice(i + 1))
        assert.ok(
          f.u >= o.u + o.w || o.u >= f.u + f.w || f.d >= o.d + o.deep || o.d >= f.d + f.deep,
          f.kind + " meets " + o.kind,
        );
    });
  }
  assert.deepEqual([...kinds].sort(), ["bulkhead", "chimney", "condensers", "dish", "vent"]);
});

test("surveyed slopes rise above the eaves and flat roofs carry equipment", () => {
  const home = { left: true, setback: 2, floors: 3, finish: "M" };
  const heights = ["F", "G", "H", "L", "M"].map((roof) => {
    const b = new Batch();
    housePlan({ id: "sample", ring, top: 11 }, { ...home, roof }).draw(b, false);
    assert.ok([...b.positions, ...b.courses].every(Number.isFinite), roof);
    return peak(b);
  });
  assert.ok(heights[1] > heights[0] && heights[2] > heights[4]);
  for (let i = 0; i < 20; i++) assert.ok(roofRise("house" + i, "G", 10) >= 3.3);
});

test("a rectangular lot takes its surveyed hip and an irregular one stays flat", () => {
  const draw = (shape: Point[], pitch?: "H") => {
    const b = new Batch();
    lotRoof(b, { id: "lot", ring: shape, top: 10, datum: 0, roof: { pitch } });
    return peak(b);
  };
  assert.ok(roofRectangle(ring));
  assert.ok(draw(ring, "H") > 12.5);
  const corner: Point[] = [ring[0], ring[1], ring[2]];
  assert.equal(roofRectangle(corner), undefined);
  assert.equal(draw(corner, "H"), draw(corner));
});

test("nobody can stand beyond the cut corner of a deck", () => {
  const deck = { left: 0, right: 6, front: 10, back: 13, first: 0 };
  assert.ok(onDeck(deck, 5.9, 12.9));
  const cut = { ...deck, chamfer: { high: true, size: 1.2 } };
  assert.ok(!onDeck(cut, 5.9, 12.9) && onDeck(cut, 0.1, 12.9) && onDeck(cut, 5.9, 11.5));
});
