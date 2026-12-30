import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceTo, grade, inside, type Point } from "../src/generation/geography.ts";
import {
  areaOf,
  lotRoof,
  outlineRoof,
  outset,
  rooftopPlan,
  roofRectangle,
  roofRise,
} from "../src/buildings/roof.ts";
import { housePlan } from "../src/buildings/decker.ts";
import { onDeck, roofBuild } from "../src/interiors/plan.ts";
import { wallSurface } from "../src/buildings/frontage.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { map } from "./city.ts";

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

test("measured ridges and flat roofs share a datum with the rooms on a slope", () => {
  const lot = { id: "sample", ring, top: 11 };
  const home = { left: true, setback: 2, floors: 3, finish: "M", roof: "G" };
  const fallback = housePlan(lot, home);
  const corners = ring.map((p) => grade(...p)).sort((a, b) => a - b);
  const ground = (corners[1] + corners[2]) / 2;
  const eaves = fallback.shell()!.datum + 3 * 3.12;
  const slope = 35;
  for (const deep of [false, true]) {
    const peak = eaves + (5 + (deep ? 0.35 : 0.3)) * Math.tan((slope * Math.PI) / 180);
    const house = housePlan(lot, {
      ...home,
      leftWall: deep ? [6, 0, 6, 2, 18, 2] : undefined,
      roofSurvey: { height: peak - ground, slope },
    });
    assert.ok(Math.abs(house.eaves - eaves) < 1e-6);
    const batch = new Batch();
    house.draw(batch, false);
    const shingles = batch.positions.filter(
      (_, i) => i % 3 === 1 && batch.courses[i + 1] === finish.shingle,
    );
    assert.ok(Math.abs(Math.max(...shingles) - peak) < 1e-6);
    assert.ok(Math.abs(house.shell()!.storey - 3.12) < 1e-6);
  }
  const flat = housePlan(lot, {
    ...home,
    roof: "F",
    roofSurvey: { height: eaves + roofBuild - ground },
  });
  assert.ok(Math.abs(flat.eaves - eaves) < 1e-6);
  const rejected = housePlan(lot, { ...home, roofSurvey: { height: 35, slope } });
  assert.equal(rejected.eaves, fallback.eaves);
});

test("Mission Hill house records carry measured main roofs and retain the raised rear level", () => {
  const homes = map.profile.homes!;
  assert.equal(homes.B030557.roofSurvey?.height, 11.9);
  assert.equal(homes.B030584.roofSurvey?.slope, 43);
  assert.equal(homes.B031542.roofSurvey?.height, 14.4);
  assert.equal(homes.B031542.raised, 6.4);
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

test("the roof of a house with a deep return follows its walls and covers all of it", () => {
  const look = { slate: 1, trim: 2, wall: 3, siding: 4, accent: 5 };
  let checked = 0;
  for (const [{ id, ring }, house] of map.houses) {
    if (!house.deep) continue;
    const { roof } = map.profile.homes![id];
    checked++;
    const { body, plate } = house,
      [[ax, az], [bx, bz], [cx, cz]] = ring;
    const width = Math.hypot(bx - ax, bz - az),
      depth = Math.hypot(cx - bx, cz - bz);
    const behind = ([x, z]: Point) => ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / width;
    const front = behind(body[0]);
    const b = new Batch();
    house.draw(b, false);
    for (let i = 0; i < b.positions.length; i += 3) {
      const p: Point = [b.positions[i], -b.positions[i + 2]];
      // Porch roofs and decks stand in front of the house and behind it.
      if (b.positions[i + 1] < house.eaves - 0.2 || behind(p) < front + 0.6) continue;
      if (behind(p) > depth - 0.02) continue;
      assert.ok(
        inside(...p, body) || distanceTo(...p, body) < 0.6,
        `${id} has a roof over open ground at ${p.join()}`,
      );
    }
    if (roof === "F") continue;
    const cover = new Batch();
    outlineRoof(
      cover,
      { id, ring: plate, datum: 0 },
      [body.at(-1)!, body[0], depth - front],
      roof as "G",
      8,
      2.4,
      look,
      { wall: 3, material: 4 },
    );
    // Seen from above, the slopes fill the whole outline. They are drawn as triangles.
    let sum = 0;
    for (let i = 0; i < cover.positions.length; i += 12) {
      const [p, q, r, s] = [0, 3, 6, 9].map((k): Point => [
        cover.positions[i + k],
        -cover.positions[i + k + 2],
      ]);
      const kind = cover.courses[i + 2];
      if ((kind === finish.shingle || kind === finish.membrane) && r[0] === s[0] && r[1] === s[1])
        sum += areaOf([p, q, r]);
    }
    const eave = outset(plate, 0.35),
      whole = areaOf(eave);
    // The eave runs level across the front, its full depth ahead of the wall.
    for (const corner of [eave[0], eave.at(-1)!])
      assert.ok(Math.abs(behind(corner) - front + 0.35) < 0.01, `${id} has a crooked eave`);
    assert.ok(sum > 0.98 * whole && sum < 1.1 * whole, `${id}: ${sum} of ${whole}`);
  }
  assert.ok(checked > 150, `${checked} houses have a deep return`);
});

test("a pitched roof stops at a notch and its gable continues the wall", () => {
  // The front corner steps back, as it does on many brick houses on the hill.
  const notched: Point[] = [
    [1200, -3042],
    [1200, -3060],
    [1210, -3060],
    [1210, -3045],
    [1206, -3045],
    [1206, -3042],
  ];
  for (const shape of [notched, notched.toReversed()])
    for (const pitch of ["G", "H", "L"] as const) {
      const b = new Batch();
      lotRoof(b, { id: "lot", ring: shape, top: 10, datum: 0, roof: { pitch } });
      assert.ok([...b.positions, ...b.courses].every(Number.isFinite));
      assert.ok(peak(b) > 12.5, pitch);
      for (let i = 0; i < b.positions.length; i += 3) {
        const [x, , z] = b.positions.slice(i, i + 3);
        assert.ok(!(x > 1206.5 && -z > -3044.5), `${pitch} overhangs the notch at ${x}, ${-z}`);
      }
    }
  const wall = map.facades.find((w) => w.id === "B031191" && w.style)!;
  const { material } = wallSurface(wall, wall.style!);
  const b = new Batch();
  lotRoof(
    b,
    map.roofs.find((l) => l.id === "B031191")!,
  );
  const highest = Math.max(
    ...b.positions.filter((_, i) => i % 3 === 1 && b.courses[i + 1] === material),
  );
  assert.ok(highest > peak(b) - 1, "the gable is not the brick of the wall");
});
