import { motion } from "../src/viewer/motion.ts";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { profile } from "../src/neighborhoods/back-bay/profile.ts";
import { drawPath } from "../src/terrain/pathMesh.ts";
import { district } from "../src/generation/district.ts";
import { contains, grade, tileKey, xyz, seed } from "../src/generation/geography.ts";
import { frame, Batch, finish } from "../src/render/geometry.ts";
const { start } = profile;
const read = (name: string) => readFileSync("data/" + name + ".txt", "utf8");
const map = district(
  {
    blocks: read("blocks"),
    lots: read("lots") + "\n" + read("back-bay/air-rights"),
    core: read("square-ids"),
    trees: read("trees"),
    streets: read("district"),
    skyline: read("cambridge"),
    fixtures: read("back-bay/fixtures"),
    river: read("waterfront"),
  },
  profile,
);
test("positive map z is forward, with right-facing returns and shared grade", () => {
  assert.deepEqual(xyz(-2, 1.8, 100), [-2, 1.8 + grade(-2, 100), -100]);
  assert.notEqual(grade(-500, 150), grade(150, 150));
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
  assert.equal(ids.size, 1682);
  assert.ok(!ids.has("B112253")); // Entire roof lies inside the road mask.
  const entries = map.walls.filter((w) => w.entry);
  assert.ok(entries.length > 0);
  assert.equal(new Set(entries.map((w) => seed(w.id))).size, entries.length);
});
test("mapped decks follow their profiles in both directions", () => {
  for (const { a, b, start, end, dock } of map.spans) {
    for (const reverse of [true, false]) {
      let level = reverse ? end : start;
      const count = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.15);
      for (let i = 0; i <= count; i++) {
        const t = reverse ? 1 - i / count : i / count;
        const x = a[0] + t * (b[0] - a[0]),
          z = a[1] + t * (b[1] - a[1]);
        const y = map.floor(x, z, level);
        assert.ok(
          y !== undefined &&
            Math.abs(y + (dock ? grade(x, z) : 0) - (start + t * (end - start))) < 0.002,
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
  assert.ok(Math.abs(map.floor(-692, -176)! + grade(-692, -176) + 0.09) < 1e-6);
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
        y = b.positions[i + 1] - grade(x, edge);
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
  const planters = map.landmarks.flatMap((l) => l.sites ?? []).filter((s) => s.kind === "planter");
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
    // Entrance planters stand on the pavement. Check the entire raised
    // container clears the building and the curb. Park fixtures face a walk.
    if (kind === "planter" && planters.some((s) => s.x === x && s.z === z)) {
      for (const dx of [-0.69, 0, 0.69])
        for (const dz of [-0.69, 0, 0.69])
          assert.equal(map.floor(x + dx, z + dz), 0, "planter at " + [x, z]);
      continue;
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

test("Landmarks own their selected footprints and retain walkable approaches", () => {
  assert.equal(map.landmarks.length, profile.landmarks!.length);
  assert.ok(map.walls.some((w) => map.replaced(w)));
  assert.ok(!map.facades.some((w) => map.replaced(w)));
  for (const place of map.landmarks) {
    assert.deepEqual(
      place.lots,
      map.roofs.filter(
        (r) => place.replace?.includes(r.id) && r.top > (place.replaceAbove ?? -Infinity),
      ),
    );
    const b = new Batch();
    place.asset(b, { anchor: place.anchor, lots: place.lots, water: map.water });
    assert.ok(b.indices.length > 0 && b.positions.every(Number.isFinite), place.name);
  }
  assert.ok(contains(map.paving.pavers, -9, 8));
  assert.equal(map.floor(-9, 8), 0);
  assert.equal(map.floor(0, 75), undefined);
  assert.equal(map.floor(-23, 2), undefined);
  assert.equal(map.floor(-12, -64.2), 0.15);
  assert.equal(map.floor(-12, -68.8), 1.2);
  assert.ok(
    !map.sites.some((s) => s.kind === "tree" && s.x > -11 && s.x < 5 && s.z > 0 && s.z < 66),
  );
});

test("crossing cross sections meet and walking matches both halves of each bend", () => {
  for (const [i, s] of map.spans.entries()) {
    const { a, b, na, nb, width, start, end } = s;
    if (s.distance) {
      const prev = map.spans[i - 1];
      assert.deepEqual([a, na, width, start], [prev.b, prev.nb, prev.width, prev.end]);
    }
    assert.ok(width > 1.2 && Math.abs(end - start) < s.length * 0.18);
    for (const side of [-width, width]) {
      const u = a[0] + side * na[0],
        v = a[1] + side * na[1];
      const x = b[0] + side * nb[0],
        z = b[1] + side * nb[1];
      // Centroids of the two triangles on this side of the centre seam.
      for (const [px, pz, t] of [
        [u, v, 1 / 3],
        [b[0], b[1], 2 / 3],
      ]) {
        const y = map.floor((a[0] + px + x) / 3, (a[1] + pz + z) / 3, start + (end - start) * t);
        assert.ok(
          y !== undefined &&
            Math.abs(
              y +
                (s.dock ? grade((a[0] + px + x) / 3, (a[1] + pz + z) / 3) : 0) -
                (start + (end - start) * t),
            ) < 1e-6,
          [a, b, side, y].join(),
        );
      }
    }
  }
  const gap = map.spans.find((s) => s.opening)!;
  assert.ok(Math.abs(gap.length - 3.2) < 1e-6);
  for (let z = -943; z < -939; z += 0.1) assert.equal(map.floor(-627.49, z, 7), 7);
});

test("park bins keep their distance across adjacent waterfront paths", () => {
  const bins = map.sites.filter(
    (s) => s.kind === "bin" && s.x >= -790 && s.x <= -585 && s.z >= -1210 && s.z <= 510,
  );
  assert.ok(bins.length > 0);
  for (const a of bins)
    for (const b of bins) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 115);
});

test("Copley spillway impacts stay in the pool and the Boylston sidewalk stays open", () => {
  const terrace = map.landmarks.find((l) => l.cascade)!;
  const {
    origin: [x, z],
    count,
    reach,
    spacing,
  } = terrace.cascade!;
  const b = new Batch();
  terrace.asset(b, { anchor: terrace.anchor, lots: terrace.lots, water: map.water });
  const levels = new Set<number>();
  for (let i = 0; i < b.positions.length; i += 3)
    if (b.courses[i + 2] === finish.pool) levels.add(b.positions[i + 1]);
  assert.equal(levels.size, 1);
  for (let i = 0; i < count; i++) {
    const along = z + i * spacing;
    assert.ok(contains(map.water, x + reach, along));
    assert.equal(map.floor(x + reach, along), undefined);
  }
  for (const [x, z] of [
    [-53, -116],
    [-53, -104],
  ])
    assert.equal(map.floor(x, z), 0);
  const lights = map.sites.filter(
    (s) => s.kind === "globe" && s.x >= -42 && s.x <= 16 && s.z >= -60 && s.z <= 70,
  );
  assert.equal(lights.length, 20);
  for (const l of lights) assert.equal(map.floor(l.x, l.z), 0);
});

test("the tower shares its parcel and the bridge retains its deck", () => {
  const tower = map.landmarks.find((l) => l.id === "prudential-tower")!;
  assert.deepEqual(
    tower.lots.map((l) => l.top).sort((a, b) => a - b),
    [207.3, 223],
  );
  assert.ok(map.facades.some((w) => w.id === "B014343" && w.top < 200));
  const spans = map.spans.filter((s) => s.customPiers);
  assert.equal(
    spans.reduce((sum, s) => sum + s.length, 0),
    585,
  );
  assert.ok(spans.some((s) => s.opening));
  assert.equal(map.floor(-923, -952), 7);
});

test("the concert lawn leads up twelve steps to the open stage", () => {
  const [x, z] = map.landmarks.find((l) => l.id === "hatch-shell")!.anchor;
  assert.equal(map.allowParkTree(x + 24, z - 16), false);
  const floor = (d: number) => map.floor(x + Math.sqrt(1 - 0.56 ** 2) * d, z - 0.56 * d);
  for (let i = 0; i < 12; i++) {
    const y = floor(9.7 - i * 0.44);
    assert.ok(y !== undefined && Math.abs(y - (i + 1) * 0.16) < 0.001);
  }
  assert.equal(floor(0), 1.92);
  assert.equal(floor(-16), undefined);
});

test("Prudential podium storefronts stop below the towers and keep both entrances accessible", () => {
  const mall = map.landmarks.find((l) => l.id === "prudential-center")!;
  assert.equal(map.floor(-48.4, -507), undefined);
  assert.equal(map.floor(269, -553.5), undefined);
  const batch = new Batch(),
    panes = new Batch();
  mall.asset(batch, { anchor: mall.anchor, lots: mall.lots, water: map.water, panes });
  assert.ok(panes.positions.length > 0 && panes.positions.every(Number.isFinite));
  for (const x of [-50.45, 268.54]) {
    assert.ok(panes.positions.some((value, i) => i % 3 === 0 && Math.abs(x - value) < 0.001));
  }
  assert.ok(
    !map.sites.some((s) => s.kind === "tree" && s.x > -59 && s.x < -50 && s.z > -513 && s.z < -504),
  );
  const podium = mall.podium!;
  const walls = map.facades.filter((w) => w.id === "B014343");
  assert.ok(walls.some((w) => w.top < 30) && walls.some((w) => w.top > 100));
  for (const w of walls) assert.equal(w.style?.draw === podium.draw, w.top < 30);
  for (const [x, z] of [
    [-52, -507],
    [272, -551],
  ]) {
    assert.equal(map.floor(x, z), 0);
  }
});

test("grade separation keeps the two deck walks clear of the lower highway", () => {
  for (let z = -805; z >= -850; z--) {
    assert.ok(contains(map.roads, -68, z));
    for (const x of [-79.5, -78, -58.5, -57]) {
      assert.ok(!contains(map.roads, x, z));
      assert.equal(map.floor(x, z), 0);
    }
  }
  for (const [x, z] of [
    [-90, -882],
    [-49, -830],
    [-100, -1000],
    [-154, -991],
  ]) {
    assert.ok(!contains(map.roads, x, z));
    assert.equal(map.floor(x, z), undefined);
  }
  for (let x = -110; x <= -86; x++) {
    assert.ok(contains(map.roads, x, -952));
    assert.equal(map.floor(x, -940), 0);
    assert.equal(map.floor(x, -964), 0);
  }
});

test("highway ramps retain full width and crossings preserve both levels", () => {
  for (const x of [-575, -570, -566]) assert.ok(map.floor(x, 62)! < -3.9);
  assert.equal(map.floor(-280, -952, 0), -0.14);
  assert.equal(map.floor(-280, -952, -5.54), -5.54);
  assert.equal(map.floor(-488, -1195, 0), -0.14);
  assert.equal(map.floor(-488, -1195, 7), 7);
  assert.ok(contains(map.excavations, 51, -96));
  assert.ok(map.floor(51, -96)! < -0.8);
  assert.equal(map.floor(351, 396), undefined);
  assert.equal(map.floor(340, 341.8), 0);
  assert.equal(map.floor(360, 335), -0.14);
});

test("Esplanade asphalt rises above grade while dirt and gravel stay flush", () => {
  for (const [surface, x, z] of [
    ["asphalt", -676.65, 77.32],
    ["packed", -686.36, -167.57],
    ["gravel", -618.71, 378.55],
    ["blocks", -608.24, -601.78],
  ] as const) {
    assert.ok(contains(map.paths, x, z), surface);
    assert.ok(contains(map.walkMaterials[surface], x, z), surface);
    assert.equal(map.pavement.elevation(x, z) > 0, surface === "asphalt", surface);
  }
});

test("informal river tread varies in width and keeps a continuous walking strip", () => {
  const widths = [];
  for (let z = -185; z <= -160; z++) {
    const center = -686.26 - 0.0384 * (z + 170);
    let width = 0;
    for (const side of [-1, 1]) {
      let d = 0;
      while (d < 2 && contains(map.paths, center + side * d, z)) d += 0.05;
      assert.ok(d > 0.68);
      width += d;
    }
    widths.push(width);
  }
  assert.ok(Math.max(...widths) - Math.min(...widths) > 0.35);
});

test("all three float centres are reachable on foot from the bank", () => {
  const docks = map.spans.filter((s) => s.dock);
  assert.equal(docks.length, 9);
  for (let i = 0; i < docks.length; i += 3) {
    const [landing, walk, platform] = docks.slice(i, i + 3);
    assert.ok(landing.landing && walk.width < platform.width);
    const x = (platform.a[0] + platform.b[0]) / 2,
      z = (platform.a[1] + platform.b[1]) / 2;
    const distance = Math.hypot(x - landing.a[0], z - landing.a[1]);
    const dx = (x - landing.a[0]) / distance,
      dz = (z - landing.a[1]) / distance;
    const { arrive, body, advance } = motion(map);
    const sx = landing.a[0] - dx * 0.5,
      sz = landing.a[1] - dz * 0.5;
    arrive(sx, sz, map.floor(sx, sz)!);
    for (let step = 0; step < Math.round((distance + 0.5) * 15) + 5; step++) {
      advance(1 / 60, dx, dz, false);
      if (step > 14) assert.ok(map.terrain.density(body.x, body.z) <= 0.065);
    }
    assert.ok(Math.hypot(body.x - x, body.z - z) < 0.35, [x, z, body.x, body.z].join());
  }
});

test("lagoon overlooks follow the curved bank on foot and in the paving", () => {
  for (const [x, z] of [
    [-618.28, -46.69],
    [-618.37, -609.59],
  ]) {
    assert.ok(contains(map.walkMaterials.blocks, x - 0.35, z - 0.35));
    assert.equal(map.floor(x - 0.35, z - 0.35), 0);
    assert.ok(contains(map.water, x - 1.35, z - 1.35));
    assert.equal(map.floor(x - 1.35, z - 1.35), undefined);
  }
});
