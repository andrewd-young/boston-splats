import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { profile } from "../src/neighborhoods/back-bay/profile.ts";
import { drawPath } from "../src/terrain/pathMesh.ts";
import { district } from "../src/generation/district.ts";
import { contains, grade, tileKey, xyz, seed } from "../src/generation/geography.ts";
import { frame, Batch } from "../src/render/geometry.ts";
const { start } = profile;
const read = (name: string) => readFileSync("data/" + name + ".txt", "utf8");
const map = district(
  {
    blocks: read("blocks"),
    lots: read("lots"),
    core: read("square-ids"),
    trees: read("trees"),
    streets: read("district"),
    skyline: read("cambridge"),
    fixtures: read("fixtures"),
    river: read("waterfront"),
  },
  profile,
);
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
  assert.equal(map.floor(-631, -952, 0), map.pavement.elevation(-631, -952));
  assert.equal(map.floor(-631, -952, 7), 7);
});
test("map arrivals use the deck while walkers under it follow the path", () => {
  assert.equal(map.floor(-631, -952), 7);
  assert.equal(map.floor(-631, -952, 0), map.pavement.elevation(-631, -952));
  assert.equal(map.floor(-950, -115), undefined);
  assert.equal(map.floor(start.x, start.z), 0);
});

test("paths, inferred fixtures and named crossings survive compilation", () => {
  for (const kind of [
    "rack",
    "bench",
    "boat",
    "bin",
    "junction",
    "car",
    "meter",
    "hydrant",
    "fence",
    "reeds",
  ]) {
    assert.ok(
      map.sites.some((s) => s.kind === kind),
      kind,
    );
  }
  assert.ok(map.paths.length > 0);
  assert.ok(map.roadLevel(-165) < map.roadLevel(-161));
  assert.ok(map.floor(-168, -50)! < -0.09);
  assert.equal(map.floor(-692, -176), 0.16);
  const approach = map.floor(-635, -175)!;
  assert.ok(approach > 0 && approach < 0.1 && approach === map.pavement.elevation(-635, -175));
  for (const site of map.sites.filter((s) => s.kind === "rack"))
    assert.equal(map.ramp(site.x, site.z), 0);
});

test("walking, grass and the Mall mesh use the same raised surface", () => {
  const { terrain } = map;
  const x = -287,
    z = -535;
  const a = terrain.elevation(x, z),
    b = terrain.elevation(x + 0.5, z),
    c = terrain.elevation(x, z + 0.5);
  assert.ok(a > 0);
  assert.equal(map.floor(x, z), a);
  assert.ok(
    Math.abs(terrain.elevation(x + 0.125, z + 0.125) - (0.5 * a + 0.25 * b + 0.25 * c)) < 1e-6,
  );
  assert.equal(terrain.elevation(-278, z), 0);
  assert.equal(terrain.density(-278, z), 0);
});

test("Copley lawns supply planting and seating without obstructing paths", () => {
  const square = map.sites.filter((s) => s.x > -54 && s.x < 23 && s.z > -29 && s.z < 129);
  for (const kind of ["tree", "bench", "planter"]) {
    const group = square.filter((s) => s.kind === kind);
    assert.ok(group.length > 0, kind);
    for (const { x, z } of group) {
      assert.ok(contains(map.grass, x, z) && !contains(map.paths, x, z));
      assert.ok(map.floor(x, z)! >= 0);
    }
  }
});

test("cross streets and alley parking follow the road, and cable spans terminate on poles", () => {
  const alley = map.sites.filter((s) => Math.abs(s.x + 348) < 9 && s.z > -220 && s.z < -50);
  const cross = map.sites.filter((s) => Math.abs(s.z + 230) < 6 && s.x > -484 && s.x < -310);
  for (const block of [alley, cross]) {
    const cars = block.filter((s) => s.kind === "car");
    assert.ok(cars.some((s) => Math.abs(Math.sin(s.angle!)) > 0.95));
    for (const { x, z, angle = 0 } of cars) {
      const c = Math.cos(angle),
        s = Math.sin(angle);
      for (const u of [-0.99, 0.99])
        for (const v of [-2.4, 2.4])
          assert.ok(map.floor(x + c * u + s * v, z + s * u - c * v)! < -0.1);
    }
  }
  const poles = new Set(
    map.sites.filter((s) => s.kind === "pole").map((s) => [s.x, s.z].join(",")),
  );
  assert.ok(map.cables.some((c) => !c.drop));
  for (const { a, b, drop } of map.cables) {
    assert.ok(poles.has(a.join(",")));
    if (!drop) assert.ok(poles.has(b.join(",")));
  }
  assert.ok(map.walls.some((w) => w.rear));
  assert.ok(map.walls.every((w) => !w.rear || !w.entry));
});

test("Esplanade pavement meets the soil and shares walking height across tile seams", () => {
  const edge = -763;
  const seam = (z: number) => {
    const b = new Batch();
    drawPath(map.pavement, b, -635, z);
    const heights = new Map<number, number>();
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i],
        y = b.positions[i + 1] - grade(edge);
      if (b.positions[i + 2] !== -edge || Math.abs(x + 612.3) > 2.25) continue;
      assert.ok(Math.abs(map.floor(x, edge)! - y) < 0.0001);
      heights.set(x, y);
    }
    return heights;
  };
  const a = seam(edge - 32);
  assert.deepEqual(a, seam(edge));
  assert.ok(Math.min(...a.values()) < 0.001 && Math.max(...a.values()) > 0.04);
});

test("path boundaries retain mapped full widths through compilation", () => {
  for (const [x, z, width] of [
    [-279.3, -165, 7.6],
    [-612.3, -763, 4],
    [-618.05, -763, 2.46],
  ]) {
    for (const side of [-1, 1]) {
      assert.ok(contains(map.paths, x + side * (width / 2 - 0.06), z));
      assert.ok(!contains(map.paths, x + side * (width / 2 + 0.06), z));
    }
  }
});
test("street props stay off park paths and seating faces a walk or plaza with a clear view", () => {
  for (const { kind, x, z, angle = 0 } of map.sites) {
    if (
      [
        "tree",
        "globe",
        "lamp",
        "bench",
        "planter",
        "bin",
        "pole",
        "hydrant",
        "meter",
        "post",
        "rack",
        "junction",
      ].includes(kind)
    ) {
      assert.ok(
        !contains(map.paths, x, z) && !contains(map.roads, x, z) && !contains(map.water, x, z),
        kind + " at " + [x, z],
      );
    }
    if (kind !== "bench" && kind !== "planter") continue;
    assert.ok(contains(map.grass, x, z));
    const u = x + 2 * Math.cos(angle),
      v = z - 2 * Math.sin(angle);
    assert.ok(contains(map.paths, u, v) || contains(map.plazas, u, v));
    for (let d = 1; d <= 8; d++) {
      const a = x + d * Math.cos(angle),
        b = z - d * Math.sin(angle);
      assert.ok(!contains(map.roads, a, b));
      assert.ok(contains(map.water, a, b) || map.floor(a, b) !== undefined);
    }
  }
});
