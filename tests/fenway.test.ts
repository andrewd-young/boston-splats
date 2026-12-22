import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { profile } from "../src/neighborhoods/fenway/profile.ts";
import { district } from "../src/generation/district.ts";
import { contains } from "../src/generation/geography.ts";
import { Batch, finish } from "../src/render/geometry.ts";

const read = (...names: string[]) =>
  names.map((name) => readFileSync("data/" + name + ".txt", "utf8")).join("\n");
const map = district(
  {
    blocks: read("blocks", "fenway/blocks"),
    lots: read("lots", "fenway/lots"),
    streets: read("district", "fenway/streets"),
    fixtures: read("back-bay/fixtures", "fenway/plaza"),
    trees: read("trees"),
    core: read("square-ids"),
    skyline: read("cambridge"),
    river: read("waterfront"),
  },
  profile,
);
test("Mass Ave sidewalks, campus streets and the shared map seam remain open", () => {
  for (const z of [-963, -940])
    for (let x = -65; x < 398; x += 0.5) assert.notEqual(map.floor(x, z), undefined);
  for (const [x, z] of [
    [637, -1463],
    [556, -1463],
    [347, -1324],
    [292, -1290],
    [220, -1247],
    [242, -1260],
  ]) {
    assert.ok(contains(map.roads, x, z), [x, z].join());
    assert.notEqual(map.floor(x, z), undefined);
  }
  assert.equal(map.floor(-100, -1490), undefined);
  assert.ok(map.facades.some((w) => !w.shop && w.kind === "commercial"));
  assert.ok(map.facades.some((w) => w.kind === "stone" && w.id.startsWith("F")));
  const lots = map.roofs.filter((l) => l.id.startsWith("F"));
  assert.ok(lots.length > 250);
  assert.equal(new Set(lots.map((l) => l.id)).size, lots.length);
  for (const lot of lots)
    for (const [x, z] of lot.ring) assert.ok(!contains(map.roads, x, z), lot.id);
});
test("the plaza replaces surveyed roofs, keeps a level pool and leaves both walks open", () => {
  const place = map.landmarks.find((l) => l.id === "christian-science-plaza")!;
  assert.equal(new Set(place.lots.map((l) => l.id)).size, 5);
  assert.ok(!map.facades.some((w) => place.replace?.includes(w.id)));
  const b = new Batch();
  place.asset(b, { anchor: place.anchor, lots: place.lots, water: map.water });
  assert.ok(b.positions.every(Number.isFinite));
  const surface = new Set<number>();
  for (let i = 2; i < b.courses.length; i += 3)
    if (b.courses[i] === finish.pool) surface.add(b.positions[i - 1]);
  assert.equal(surface.size, 1);
  for (let u = 1; u < 193; u += 0.5) {
    const x = 378 - 0.47515 * u,
      z = -835 + 0.8799 * u;
    assert.equal(map.floor(x, z), undefined);
    for (const side of [-18, 18])
      assert.notEqual(map.floor(x + 0.8799 * side, z + 0.47515 * side), undefined);
  }
});

test("the median reserves both tracks, opens the crossings and ramps to each platform", () => {
  const rail = map.landmarks.find((l) => l.transit)!;
  const { a, b, cut } = rail.transit!;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / length,
    dz = (b[1] - a[1]) / length;
  const at = (u: number, d: number): [number, number] => [
    a[0] + dx * u + dz * d,
    a[1] + dz * u - dx * d,
  ];
  assert.ok(contains([cut], ...at(45, 0)));
  for (const u of [20, 120, 220, 280, 355]) assert.equal(map.floor(...at(u, 0)), undefined);
  for (const u of [158, 317])
    for (let d = -10; d < 10; d += 0.25) assert.equal(map.floor(...at(u, d)), -0.14);
  for (const side of [-1, 1]) {
    let previous = -0.14;
    for (let u = 166; u <= 309; u += 0.25) {
      const h = map.floor(...at(u, 5 * side));
      assert.ok(h !== undefined && Math.abs(h - previous) < 0.022);
      previous = h;
    }
    assert.equal(map.floor(...at(210, side * 5)), 0.25);
  }
  const batch = new Batch();
  rail.asset(batch, { anchor: rail.anchor, lots: [], water: [] });
  assert.ok(batch.positions.every(Number.isFinite));
  assert.ok(batch.positions.some((y, i) => i % 3 === 1 && y < -5));
  assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.chrome));
});
test("Mass Ave never requests boutique assets or sign blades", () => {
  const front = map.facades.filter((w) => w.style?.facade === "commercial" && w.street);
  assert.ok(front.filter((w) => w.kind === "commercial").length > 40);
  assert.ok(front.every((w) => !w.shop));
});
