import { drawPitch } from "../src/terrain/pitch.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { profile } from "../src/neighborhoods/profile.ts";
import { contains } from "../src/generation/geography.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { map } from "./city.ts";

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
  assert.equal(new Set(place.lots.map((l) => l.id)).size, 4);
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
  // OSM 1285054060 runs diagonally from Krentzman to Opera Place.
  // Both painted legs stop at the median and the path clears the sign.
  for (const d of [-19.5, -7.15, 7.15, 19.5]) {
    const [x, z] = at(160.4 + 0.34 * d, d);
    assert.ok(rail.crosswalks!.flat().some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.1));
  }
  for (let d = -27; d <= 21; d += 0.25)
    assert.notEqual(map.floor(...at(160.4 + 0.34 * d, d)), undefined);
  for (const u of [158, 317])
    for (let d = -10; d < 10; d += 0.25) assert.equal(map.floor(...at(u, d)), -0.14);
  for (const side of [-1, 1]) {
    const walk = map.sites.filter(({ x, z }) => {
      const u = (x - a[0]) * dx + (z - a[1]) * dz;
      const d = side * ((x - a[0]) * dz - (z - a[1]) * dx);
      return u >= 166 && u <= 309 && d > 17 && d < 22;
    });
    const lamps = walk.filter((s) => s.kind === "globe");
    assert.ok(
      lamps.length >= 4 && lamps.every((s) => s.banner !== undefined && profile.panels?.[s.banner]),
    );
    assert.ok(walk.filter((s) => s.kind === "tree").length >= 7);
    assert.ok(walk.some((s) => s.kind === "signal"));
    assert.ok(walk.some((s) => s.kind === "hydrant"));
    for (const { x, z } of walk) {
      assert.equal(map.floor(x, z), 0);
      assert.ok(!contains(map.paths, x, z));
      assert.ok(contains(map.paving.brick, x, z));
    }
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
  assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.railHead));
});
test("Mass Ave never requests boutique assets or sign blades", () => {
  const front = map.facades.filter((w) => w.style?.facade === "commercial" && w.street);
  assert.ok(front.filter((w) => w.kind === "commercial").length > 40);
  assert.ok(front.every((w) => !w.shop));
});

test("Symphony retains surveyed roof steps, distinct facades and a continuous sidewalk", () => {
  const heights = (id: string) =>
    map.roofs
      .filter((l) => l.id === id)
      .map((l) => l.top)
      .sort((a, b) => a - b);
  assert.deepEqual(heights("B014573"), [12.5, 13.9, 25]);
  assert.ok(Math.max(...heights("B015064")) > 110);
  assert.ok(map.facades.some((w) => w.id === "B015059" && w.base === 51.8 && w.top === 56.3));
  assert.ok(map.facades.some((w) => w.id === "B015064" && w.kind === "glass"));
  assert.ok(map.facades.some((w) => w.id === "B014401" && w.style?.draw));
  assert.ok(map.facades.some((w) => w.id === "B015058" && w.top > 50 && !w.style?.curtainAbove));
  for (let u = 0; u <= 20; u += 0.5)
    for (const d of [-0.6, 0, 0.6]) {
      const x = 450 + u * 0.465 + d * 0.885,
        z = -882 - u * 0.885 + d * 0.465;
      assert.equal(map.floor(x, z), 0, [x, z].join());
      assert.ok(!contains(map.roads, x, z));
    }
});
test("Symphony supports continuous travel below Mass Ave and across its deck", () => {
  const pass = map.landmarks.find((l) => l.id === "symphony-underpass")!;
  const length = Math.hypot(134, 255);
  const at = (u: number, d: number): [number, number] => [
    418 + (134 * u - 255 * d) / length,
    -782 - (255 * u + 134 * d) / length,
  ];
  for (const side of [-1, 1]) {
    let y = -0.14;
    for (let u = -1; u < length + 1; u += 0.25) {
      const next = map.floor(...at(u, side * 2.8), y);
      assert.ok(next !== undefined && Math.abs(next - y) < 0.02, String(u));
      if (u === 140) assert.ok(next < -5);
      y = next;
    }
  }
  for (let d = -15; d < 15; d += 0.25) assert.equal(map.floor(...at(140, d)), -0.14);
  for (const u of [127, 154]) {
    assert.equal(map.floor(...at(u, 0)), 0);
    assert.ok(!contains(map.roads, ...at(u, 0)));
    assert.ok(map.floor(...at(u, 2.8), -5)! < -5);
    for (const side of [-1, 1]) assert.equal(map.floor(...at(u, side * 12)), -0.14);
  }
  assert.equal(map.floor(...at(40, 6.1)), undefined);
  assert.equal(map.floor(...at(40, 0)), undefined);
  assert.ok(contains(map.excavations, ...at(40, 0)));
  assert.ok(!contains(map.excavations, ...at(140, 0)));
  const b = new Batch();
  pass.asset(b, { anchor: pass.anchor, lots: [], water: [] });
  assert.ok(b.positions.every(Number.isFinite));
});

test("planted reservations use the shared lawn and fixture data, with openings at intersections", () => {
  for (const l of map.landmarks.filter((l) => l.road)) {
    const { sites } = l.road!;
    assert.ok(sites.length);
    for (const { x, z, kind } of sites) {
      assert.ok(contains(map.grass, x, z), l.id);
      assert.ok(!contains(map.roads, x, z));
      assert.ok(
        map.sites.some((s) => s.x === x && s.z === z && s.kind === kind),
        l.id,
      );
    }
  }
  const rail = map.landmarks.find((l) => l.transit)!;
  assert.ok(profile.routes!.some((r) => r.underground && r.points.at(-1) === rail.transit!.a));
  const b = new Batch();
  rail.asset(b, { anchor: rail.anchor, lots: [], water: [] });
  for (const kind of [finish.ballast, finish.timber, finish.rail, finish.railHead, finish.rubber])
    assert.ok(b.courses.some((v, i) => i % 3 === 2 && v === kind));
  // The normal map needs a two-dimensional UV basis even on level ties.
  const uv = b.courses;
  for (let i = 0; i < b.indices.length; i += 3) {
    const a = b.indices[i] * 3,
      c = b.indices[i + 1] * 3,
      d = b.indices[i + 2] * 3;
    const kind = uv[a + 2];
    if (kind !== finish.timber && kind !== finish.rail && kind !== finish.railHead) continue;
    const area =
      (uv[c] - uv[a]) * (uv[d + 1] - uv[a + 1]) - (uv[d] - uv[a]) * (uv[c + 1] - uv[a + 1]);
    assert.ok(Math.abs(area) > 1e-6, "collapsed track texture");
  }
  const quad = map.landmarks.find((l) => l.id === "krentzman")!;
  assert.equal(quad.lots.length, 3);
  assert.notEqual(map.floor(...quad.anchor), undefined);
});

test("formal lawns preserve the plaza tree line and a clear quad sightline", () => {
  assert.ok(contains(map.grass, 310, -912));
  assert.ok(contains(map.grass, 240, -1150));
  for (let x = 231; x <= 381; x += 10) {
    assert.ok(map.sites.some((s) => s.kind === "tree" && s.lawn && s.x === x && s.z === -930));
    assert.notEqual(map.floor(x, -933), undefined);
  }
  assert.equal(map.floor(236, -932.15), undefined);
  const q = map.landmarks.find((l) => l.id === "krentzman")!;
  const [x, z] = q.anchor;
  const signBed = map.sites.find(
    (s) => s.kind === "border" && s.borderDepth && Math.hypot(s.x - x, s.z - z) < 32,
  )!;
  assert.ok(signBed);
  assert.equal(map.floor(signBed.x, signBed.z), undefined);
  assert.notEqual(map.floor(signBed.x - 0.99, signBed.z - 0.15), undefined);
  assert.ok(contains(map.grass, x, z));
  assert.ok(!map.sites.some((s) => s.kind === "tree" && Math.hypot(x - s.x, z - s.z) < 13));
  for (const [dx, dz, run] of [
    [0.98848, 0.15132, 32],
    [0.15132, -0.98848, 31],
    [-0.15132, 0.98848, 31],
  ]) {
    let previous = 0;
    for (let i = 4; i > 0.1; i -= 0.05) {
      const y = map.floor(x + dx * (run - i), z + dz * (run - i));
      assert.ok(y !== undefined && y >= previous && y - previous < 0.16);
      previous = y;
    }
    assert.equal(previous, 1.05);
  }
  for (const place of [q, map.landmarks.find((l) => l.id === "westland-market")!]) {
    const b = new Batch();
    place.asset(b, { anchor: place.anchor, lots: place.lots, water: map.water });
    assert.ok(b.positions.length && b.positions.every(Number.isFinite));
    assert.ok(b.courses.some((v, i) => i % 3 === 2 && v === 14));
  }
});

test("commercial signs are unique at an address and spaced along the block", () => {
  const signs = map.facades
    .filter((w) => w.panel !== undefined)
    .map((w) => ({ panel: w.panel, x: (w.a[0] + w.b[0]) / 2, z: (w.a[1] + w.b[1]) / 2 }));
  const pho = signs.filter((s) => s.panel === 1);
  assert.equal(pho.length, 1);
  assert.ok(Math.hypot(pho[0].x - 106, pho[0].z + 965) < 16);
  for (const a of signs)
    for (const b of signs)
      if (a !== b && a.panel === b.panel) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 32);
  assert.ok(map.facades.some((w) => w.rear && w.id.startsWith("F")));
  assert.ok(map.cables.some((c) => c.a[1] < -1100 && c.a[0] > 100));
});

test("crosswalks cover the grid and skew approaches while reserving parking clearance", () => {
  const cars = map.sites.filter((s) => s.kind === "car");
  for (const [x, z] of [
    [347, -1324],
    [-161, -41],
    [398, -949],
  ]) {
    assert.ok(
      map.crosswalks.some(
        ([a, b]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) < 15,
      ),
    );
  }
  for (const [[x, z], [u, v]] of map.crosswalks) {
    const dx = u - x,
      dz = v - z,
      length = Math.hypot(dx, dz);
    assert.ok(contains(map.roads, x + dx / 2, z + dz / 2));
    for (const car of cars) {
      const a = car.x - x,
        b = car.z - z;
      assert.ok(
        Math.abs(a * dz - b * dx) > 3.5 * length ||
          Math.abs((a * dx + b * dz) / length - length / 2) > length / 2 + 0.5,
      );
    }
  }
});

test("service partitions use lane coordinates and leave the travel lane accessible", () => {
  const fences = map.sites.filter((s) => s.kind === "stockade");
  assert.ok(fences.some((s) => s.x > 300 && s.z < -1200));
  for (const { x, z, angle } of fences) {
    assert.ok(Number.isFinite(angle));
    assert.ok(!contains(map.roads, x, z));
    assert.equal(map.floor(x, z), undefined);
  }
  assert.notEqual(map.floor(350.67, -1281.22), undefined);
});

test("Fenway resets neighborhood defaults and retains local overrides", () => {
  const residential = map.facades.find(
    (w) => w.a[0] > 180 && w.a[0] < 260 && w.a[1] < -1110 && w.style?.apartment,
  );
  assert.equal(residential?.style?.floorHeight, 3.55);
  assert.equal(residential?.style?.courts?.walk, 1.95);
  assert.equal(profile.frontage.courts?.walk, 2.2);
  assert.equal(map.facades.find((w) => w.style?.banner === 6)?.style?.floorHeight, 4.3);
});

test("the market faces Dickson Park across Edgerly and the apartment block faces Mass Ave", () => {
  const market = map.landmarks.find((p) => p.id === "westland-market")!;
  const apartments = map.landmarks.find((p) => p.id === "church-park")!;
  assert.ok(market.lots[0].ring.every(([x, z]) => x < 316 && z < -1028));
  assert.ok(apartments.lots[0].ring.every(([, z]) => z > -995));
  assert.ok(contains(map.roads, 338, -1022));
  assert.ok(contains(map.grass, 334, -1035));
  for (const p of [market, apartments, map.landmarks.find((p) => p.id === "dickson-park")!]) {
    const b = new Batch();
    p.asset(b, { anchor: p.anchor, lots: p.lots, water: map.water });
    assert.ok(b.positions.length && b.positions.every(Number.isFinite));
    const sign = b.courses.flatMap((v, i) => (i % 3 === 2 && v === 14 ? [i - 2] : []));
    assert.equal(sign.length, p === market ? 4 : 0);
    for (const i of sign) {
      assert.ok(Math.hypot(b.positions[i] - 307, b.positions[i + 2] - 1037) < 5);
    }
  }
});

test("campus piers wrap complete residence halls while the opposite quad block retains apartments", () => {
  for (const id of ["Fa556415860", "Fdb654f5710", "Fa2dd757232", "F0e722f1217", "F3ddbcb7643"]) {
    const walls = map.facades.filter((w) => w.id === id);
    const draw = walls[0]?.style?.draw;
    assert.ok(draw, id);
    assert.ok(walls.every((w) => w.style?.draw === draw && !w.shop && !w.oriel));
    for (const near of [false, true]) {
      const b = new Batch();
      for (const wall of walls) draw(b, wall, near);
      const materials = new Set(b.courses.filter((_, i) => i % 3 === 2).map((v) => v % 64));
      assert.ok(materials.has(finish.room) && !materials.has(finish.curtain), id);
      assert.ok(b.positions.every(Number.isFinite));
    }
  }
  for (const id of ["F346a78ca9c", "F8012bbb33e", "F5323b67af0", "Fc74f2ba9cb"]) {
    const row = map.facades.filter((w) => w.id === id);
    assert.ok(
      row.length && row.every((w) => !w.style?.draw && (w.kind === "stone" || w.style?.apartment)),
      id,
    );
  }
});

test("West Village and the labs continue past the former Fenway clip", () => {
  for (const [x, z] of [
    [790, -1463],
    [835, -1712],
    [729, -1597],
    [1035, -1264],
    [1150, -1465],
  ])
    assert.notEqual(map.floor(x, z), undefined, [x, z].join());
  for (const [id, skin] of [
    ["NW29621703", finish.bandedBrick],
    ["NW87905237", finish.stone],
  ] as const) {
    const walls = map.facades.filter((w) => w.id === id);
    assert.ok(walls.length > 0);
    for (const near of [true, false]) {
      const batch = new Batch();
      for (const w of walls) w.style!.draw!(batch, w, near);
      assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === skin));
      assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.room));
    }
  }
  for (const id of ["isec", "exp"]) {
    const place = map.landmarks.find((l) => l.id === id)!;
    assert.equal(place.lots.length, 1);
    assert.ok(!map.facades.some((w) => w.id === place.lots[0].id));
    const batch = new Batch();
    place.asset(batch, { lots: place.lots, anchor: place.anchor, water: map.water });
    assert.ok(batch.positions.every(Number.isFinite));
    assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.curtain));
  }
});

test("the ISEC bridge supports a continuous walk above the closed rail cut", () => {
  const crossing = map.spans.filter((s) => s.screened);
  assert.equal(crossing.filter((s) => s.treads).length, 4);
  let y = 0,
    high = 0;
  for (const { a, b, length } of crossing) {
    const steps = Math.ceil(length * 3);
    for (let i = 0; i <= steps; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / steps,
        z = a[1] + ((b[1] - a[1]) * i) / steps;
      const level = map.floor(x, z, y);
      assert.ok(level !== undefined && Math.abs(level - y) < 0.17, [x, z, level, y].join());
      y = level;
      high = Math.max(high, y);
    }
  }
  assert.ok(high > 3 && y < 0.02);
  assert.equal(map.floor(893, -1262), undefined);
});

test("both West Village A walks pass beneath the building and keep solid sides", () => {
  assert.equal(map.passages.length, 2);
  for (const [a, b] of [
    [
      [796.12, -1702.45],
      [757.92, -1700.01],
    ],
    [
      [825.4, -1733.95],
      [805.79, -1754.93],
    ],
  ]) {
    for (let i = 0; i <= 100; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / 100,
        z = a[1] + ((b[1] - a[1]) * i) / 100;
      assert.notEqual(map.floor(x, z), undefined, [x, z].join());
    }
  }
  assert.equal(map.floor(779, -1709), undefined);
});

test("Centennial lawn and the residential streets across Columbus survive import", () => {
  assert.ok(contains(map.grass, 917, -1553));
  for (const id of [
    "NW29714352",
    "NW406424205",
    "NW405512687",
    "NW29650867",
    "NW29739508",
    "NW405512918",
    "NW405513085",
    "NW665636671",
  ]) {
    const walls = map.facades.filter((w) => w.id === id);
    assert.ok(walls.length, id);
    assert.ok(
      walls.every((w) => Boolean(w.style?.draw) === (id === "NW665636671")),
      id,
    );
  }
});

test("public walks remain paved and clear between the halls", () => {
  for (const [x, z] of [
    [814.19, -1380.17],
    [835.94, -1712.79],
    [916.54, -1529.05],
    [803.91, -1336.43],
  ]) {
    assert.ok(contains(map.walkways, x, z), [x, z].join());
    assert.ok(!contains(map.grass, x, z));
    assert.notEqual(map.floor(x, z), undefined);
  }
  for (const kind of ["tree", "bench", "border"]) {
    const near = map.sites.filter(
      (s) => s.kind === kind && s.x > 785 && s.x < 840 && s.z > -1460 && s.z < -1290,
    );
    assert.ok(near.length, kind);
    assert.ok(
      near.every((s) => !contains(map.walkways, s.x, s.z)),
      kind,
    );
  }
});

test("the science bridge garden keeps raised roots on soil and seats around trees", () => {
  const place = map.landmarks.find((l) => l.id === "science-garden")!;
  const trees = map.sites.filter((s) => s.kind === "tree" && s.level !== undefined);
  assert.ok(trees.some((s) => s.level! > 3));
  assert.equal(trees.filter((s) => s.level === 0).length, 2);
  for (const t of trees) assert.equal(place.support!(t.x, t.z), null);
  const batch = new Batch();
  place.asset(batch, { lots: [], anchor: place.anchor, water: map.water });
  assert.ok(batch.positions.every(Number.isFinite));
  assert.ok(batch.courses.some((f, i) => i % 3 === 2 && f === finish.soil));
});

test("wide approaches in both neighborhoods face incoming traffic from clear curbs", () => {
  for (const x of [-401, 83]) {
    const mast = map.sites.find((s) => s.kind === "signal" && Math.hypot(s.x - x, s.z + 962) < 10);
    assert.ok(mast);
    assert.equal(map.floor(mast.x, mast.z), 0);
    assert.ok(Math.cos(mast.angle!) > 0.95);
    assert.ok(contains(map.roads, mast.x, mast.z + 3));
    assert.ok(map.stops.some(([a, b]) => Math.abs(b[0] - x + 3) < 0.3 && a[1] < b[1]));
  }
});

test("the slab uses grouped windows on long elevations and a narrow stair light at the ends", () => {
  const walls = map.facades.filter((w) => w.id === "B015058" && !w.base);
  const counts = new Set<number>();
  for (const w of walls) {
    const draw = w.style?.draw;
    assert.ok(draw);
    const windows = (near: boolean) => {
      const b = new Batch();
      draw(b, w, near);
      assert.ok(b.positions.every(Number.isFinite));
      return b.courses.filter((v, i) => i % 12 === 2 && v === finish.room).length;
    };
    const n = windows(false);
    assert.equal(n, windows(true));
    counts.add(n);
  }
  assert.ok(counts.has(13) && counts.has(26));
  assert.ok(walls.some((w) => w.panel !== undefined));
});

test("maintained turf, field gates and markings follow the imported pitch axes", () => {
  assert.ok(map.lawnCareAt(917, -1553) > map.lawnCareAt(-651, 94));
  for (const [id, sport] of [
    ["677129698", "soccer"],
    ["677129699", "american_football"],
    ["173544916", "soccer"],
  ]) {
    const field = map.pitches.find((p) => p.id === id)!;
    assert.equal(field.sport, sport);
    assert.ok(field.length > 90 && field.width > 45);
    assert.equal(map.floor(...field.center), 0);
    assert.ok(!contains(map.grass, ...field.center));
    assert.equal(map.terrain.density(...field.center), 0);
    assert.ok(!map.sites.some((s) => contains([[field.ring]], s.x, s.z)));
    const r = field.runs.find(
      (s, i) =>
        i > 0 && Math.hypot(s.a[0] - field.runs[i - 1].b[0], s.a[1] - field.runs[i - 1].b[1]) > 1,
    )!;
    assert.ok(r);
    assert.equal(map.floor(r.a[0] + r.ux, r.a[1] + r.uz), undefined);
    assert.equal(map.floor(r.a[0] - 1.6 * r.ux, r.a[1] - 1.6 * r.uz), 0);
    const batch = new Batch();
    drawPitch(batch, field, (_x, _z, draw) => draw(batch));
    assert.equal(batch.courses[2], sport === "soccer" ? finish.soccer : finish.football);
    assert.ok(batch.positions.every(Number.isFinite));
  }
});
