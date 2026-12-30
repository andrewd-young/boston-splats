import { readFileSync } from "node:fs";
import { skeleton } from "../src/vegetation/skeleton.ts";
import { patioPlan } from "../src/generation/forecourt.ts";
import { hasClearance } from "../src/viewer/motion.ts";
import { bodyRadius } from "../src/generation/contacts.ts";
import { cafeBlade } from "../src/buildings/commercial.ts";
import { destinations } from "../src/viewer/search.ts";
import { ground } from "../src/terrain/ground.ts";
import { drawPitch } from "../src/terrain/pitch.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { MultiPolygon, Polygon } from "polygon-clipping";
import clip from "../src/generation/clip.ts";
import { profile } from "../src/neighborhoods/profile.ts";
import { contains, grade, surfaceTest } from "../src/generation/geography.ts";
import { tactile } from "../src/streets/tactile.ts";
import { Batch, finish, frame } from "../src/render/geometry.ts";
import { map } from "./city.ts";
import avenue from "../data/huntington.json" with { type: "json" };
import quad from "../data/fenway/quad.json" with { type: "json" };
import type { Point, Site } from "../src/generation/geography.ts";
import { populateStreets } from "../src/generation/streets.ts";

test("projected venue entrances have a clear approach in the assembled city", () => {
  for (const venue of profile.venues!) {
    const spans = map.facades.flatMap((w) =>
      (w.venues ?? []).filter((s) => s.venue === venue).map((s) => ({ w, door: s.door })),
    );
    const name = profile.panels![venue.panel][0];
    assert.equal(spans.length, venue.at.length, name);
    for (const [x, z] of venue.at) {
      assert.ok(
        spans.some(({ w, door }) => {
          const dx = w.b[0] - w.a[0],
            dz = w.b[1] - w.a[1],
            length = Math.hypot(dx, dz);
          const a = w.a[0] + (dx * door) / length,
            b = w.a[1] + (dz * door) / length;
          if (Math.hypot(x - a, z - b) > 0.1) return false;
          for (const d of [0.5, 1, 1.5]) {
            const u = a + (dz * d) / length,
              v = b - (dx * d) / length;
            const y = map.walkFloor(u, v, 0, bodyRadius);
            if (y === undefined || !hasClearance(map, u, v, y)) return false;
          }
          return true;
        }),
        name + " at " + [x, z],
      );
    }
  }
});

const survey: [
  id: string,
  x: number,
  z: number,
  height: number,
  area: number,
  name: string | null,
][] = readFileSync("data/fenway/survey.txt", "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));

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
  assert.notEqual(map.floor(-100, -1490), undefined);
  assert.equal(map.floor(-300, -1490), undefined);
  assert.ok(map.facades.some((w) => !w.shop && w.kind === "commercial"));
  const surveyed = new Set(survey.map(([id]) => id));
  assert.ok(map.facades.some((w) => w.kind === "stone" && surveyed.has(w.id)));
});
test("every East Fenway building comes from a survey and open ground stays open", () => {
  // City roofs are B. OSM ways are N or NW and relations NR.
  const lots = readFileSync("data/fenway/lots.txt", "utf8").trim().split("\n");
  assert.deepEqual(
    lots.filter((l) => !/^(B\d+|N[WR]?\d+|church-park-(garage|apartments)) /.test(l)),
    [],
  );
  assert.ok(survey.length > 400);
  // Authored landmarks and street clearance displace a few. The rest stand on their own ground.
  const roofs = new Map<string, typeof map.roofs>();
  for (const l of map.roofs) roofs.set(l.id, [...(roofs.get(l.id) ?? []), l]);
  const missing = survey.filter(
    ([id, x, z]) => !roofs.get(id)?.some((l) => contains([[l.ring]], x, z)),
  );
  assert.ok(missing.length < survey.length * 0.02, JSON.stringify(missing));
  for (const [id] of survey)
    for (const l of roofs.get(id) ?? [])
      for (const [x, z] of l.ring) assert.ok(!contains(map.roads, x, z), id);
  // The lot behind Saint Stephen Street, a Fens lawn and a traffic island.
  for (const [x, z] of [
    [477, -1299],
    [470, -1315],
    [-102, -1232],
    [-13, -1214],
  ])
    assert.ok(!map.roofs.some((l) => contains([[l.ring]], x, z)), [x, z].join());
  assert.ok(contains(map.parking, 477, -1299));
  assert.ok(!contains(map.grass, 477, -1299));
});
test("the mapped quad meets the entrance of each surveyed hall", () => {
  const place = map.landmarks.find((l) => l.id === "krentzman")!;
  assert.deepEqual(place.lots.map((l) => l.id).sort(), ["N29942264", "N29944923", "N88150272"]);
  assert.equal(quad.fronts.length, 3);
  assert.ok(contains(map.grass, ...place.anchor));
  for (const [[ax, az], [bx, bz]] of quad.fronts) {
    const has = (l: { ring: Point[] }) =>
      l.ring.some(([x, z], i) => {
        const [u, v] = l.ring[(i + 1) % l.ring.length];
        return Math.hypot(x - ax, z - az) < 0.02 && Math.hypot(u - bx, v - bz) < 0.02;
      });
    assert.ok(place.lots.some(has));
    // The landing is level with the door and the foot of the steps meets the walk.
    const n = Math.hypot(bx - ax, bz - az),
      out = (d: number): Point => [
        (ax + bx) / 2 + ((bz - az) / n) * d,
        (az + bz) / 2 - ((bx - ax) / n) * d,
      ];
    assert.ok(Math.abs(map.floor(...out(0.6))! - 1.05) < 0.01);
    assert.equal(map.floor(...out(4.2)), 0);
  }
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
  for (const u of [20, 120, 220, 270]) assert.equal(map.floor(...at(u, 0)), undefined);
  // OSM 1285054060 runs diagonally from Krentzman to Opera Place.
  // Both painted legs stop at the median and the path clears the sign.
  for (const leg of rail.crosswalks!)
    for (const [x, z] of leg) {
      const u = (x - a[0]) * dx + (z - a[1]) * dz,
        d = (x - a[0]) * dz - (z - a[1]) * dx;
      assert.ok(Math.abs(u - 161.2 - 0.49 * d) < 0.1 && Math.abs(d) > 5 && Math.abs(d) < 14);
    }
  for (let d = -20; d <= 17; d += 0.25)
    assert.notEqual(map.floor(...at(161.2 + 0.49 * d, d)), undefined);
  for (let d = -10; d < 10; d += 0.25) assert.equal(map.floor(...at(161.2, d)), -0.14);
  for (const side of [-1, 1]) {
    const walk = map.sites.filter(({ x, z }) => {
      const u = (x - a[0]) * dx + (z - a[1]) * dz;
      const d = side * ((x - a[0]) * dz - (z - a[1]) * dx);
      return u >= 166 && u <= 276 && d > 13.5 && d < 18;
    });
    const lamps = walk.filter((s) => s.kind === "globe");
    assert.ok(
      lamps.length >= 2 && lamps.every((s) => s.banner !== undefined && profile.panels?.[s.banner]),
    );
    // The street survey lists only three beside the campus.
    assert.ok(walk.filter((s) => s.kind === "tree" && (s.mapped || s.crown)).length >= 3);
    assert.ok(walk.some((s) => s.kind === "hydrant"));
    for (const { x, z } of walk) {
      assert.equal(map.floor(x, z), 0);
      assert.ok(!contains(map.paths, x, z));
      assert.ok(contains(map.paving.brick, x, z));
    }
    let previous = -0.14;
    for (let u = 165.5; u <= 276; u += 0.25) {
      const h = map.floor(...at(u, 5 * side));
      assert.ok(h !== undefined && Math.abs(h - previous) < 0.022);
      previous = h;
    }
    assert.equal(map.floor(...at(210, side * 5)), 0.25);
  }
  const batch = new Batch();
  rail.asset(batch, { anchor: rail.anchor, lots: [], water: [] });
  assert.ok(batch.positions.every(Number.isFinite));
  assert.ok(
    batch.positions.some(
      (y, i) => i % 3 === 1 && y - grade(batch.positions[i - 1], -batch.positions[i + 1]) < -5,
    ),
  );
  assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.railHead));
});
test("Mass Ave commercial fronts do not request boutique assets", () => {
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
  const medians = map.landmarks.filter((l) => l.road);
  assert.ok(medians.filter((l) => l.road!.sites.length).length >= 3);
  for (const l of medians) {
    const { sites } = l.road!;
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
  assert.ok(
    profile.routes!.some(
      (r) => r.underground && r.points.at(-1)!.join() === rail.transit!.a.join(),
    ),
  );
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
});

test("formal lawns preserve the plaza tree line and a clear quad sightline", () => {
  assert.ok(contains(map.grass, 310, -912));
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
    [0.98848, 0.15132, 28.4],
    [0.15132, -0.98848, 33.2],
    [-0.15132, 0.98848, 30.9],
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
    .map((w) => ({
      id: w.id,
      panel: w.panel,
      x: (w.a[0] + w.b[0]) / 2,
      z: (w.a[1] + w.b[1]) / 2,
    }));
  // One mapped tenant can span several pieces of its own street wall.
  const { addresses } = profile.shopSigns!;
  const spans = (panel?: number) =>
    addresses.filter((s) => s.panel === panel).length > 1 ||
    profile.venues!.some((v) => v.panel === panel && v.at.length > 1);
  const pho = signs.filter((s) => s.panel === 1);
  assert.equal(pho.length, 1);
  assert.ok(Math.hypot(pho[0].x - 106, pho[0].z + 965) < 16);
  for (const a of signs)
    for (const b of signs)
      if (a !== b && a.panel === b.panel && !(a.id === b.id && spans(a.panel)))
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 32);
  assert.ok(map.facades.some((w) => w.rear && w.a[1] < -1110 && w.a[0] > 100));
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
  // Surveyed walls now close every gap that held a panel, so exercise the rule on open ground.
  const panels = (blocked: boolean, onRoad: boolean) => {
    const sites: Site[] = [];
    const rows = Array.from({ length: 40 }, (_, i) => [
      "gapsite",
      "g" + i,
      "1",
      "0.5",
      `${i * 20}`,
      "0",
    ]);
    populateStreets(
      rows,
      sites,
      [],
      [],
      [-10, -10, 900, 10],
      () => false,
      () => onRoad,
      () => blocked,
    );
    return sites.filter((s) => s.kind === "stockade");
  };
  assert.ok(panels(false, false).length > 5);
  for (const { angle } of panels(false, false))
    assert.ok(Math.abs(Math.cos(angle! - Math.atan2(-Math.cos(0.5), -Math.sin(0.5))) - 1) < 1e-9);
  assert.equal(panels(true, false).length + panels(false, true).length, 0);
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
  // OSM 536526399 is a round-cornered deck. OSM 536526395 is an eleven-storey slab.
  assert.equal(market.lots[0].top, 14.2);
  assert.ok(market.lots[0].ring.length > 20);
  assert.equal(apartments.lots[0].top, 33);
  const reach = apartments.lots[0].ring.map(([x]) => x);
  assert.ok(Math.abs(Math.max(...reach) - Math.min(...reach) - 228) < 1);
  // Its shops and roof structures share one City parcel.
  const shops = new Batch();
  for (const w of map.facades.filter((w) => w.id === "B014532")) w.style!.draw!(shops, w, true);
  assert.ok(shops.positions.length && shops.positions.every(Number.isFinite));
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

test("campus piers wrap complete buildings while the opposite quad block retains apartments", () => {
  for (const id of ["N29871354", "B014699", "B014698", "B015022"]) {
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
  for (const id of ["B014700", "B014723", "B014722", "B014721"]) {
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

test("Huntington has a continuous paved walk behind the trees at Sweeney Field", () => {
  // Surveyed curb line through the bend along the bus lane.
  const curb = (z: number) => 707.85 - (z + 1800) * 0.187;
  for (let z = -1830; z <= -1762; z++) {
    assert.ok(contains(map.roads, curb(z) - 0.3, z));
    for (const d of [2, 3, 4]) {
      const x = curb(z) + d;
      assert.equal(map.floor(x, z), 0);
      assert.ok(!contains(map.turf, x, z) && !contains(map.grass, x, z));
    }
  }
  const trees = map.sites.filter(
    ({ kind, x, z }) =>
      kind === "tree" && z >= -1830 && z <= -1762 && Math.abs(x - curb(z) - 1) < 0.8,
  );
  assert.ok(trees.length >= 5);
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

test("Huntington sidewalks stay paved along both curbs through the rail district", () => {
  const road = surfaceTest(map.roads),
    grass = surfaceTest(map.grass);
  for (const [x, z, ex, ez, median] of [
    [418, -782, 552, -1037, 10],
    [553.7, -1040, 574.2, -1077.7, 3],
    [574.2, -1077.7, 600, -1150, 3],
    [600, -1150, 698, -1819, 10],
  ]) {
    const length = Math.hypot(ex - x, ez - z),
      dx = (ex - x) / length,
      dz = (ez - z) / length;
    for (const side of [-1, 1]) {
      let samples = 0;
      for (let u = 0; u < length; u += 2) {
        const at = (d: number): [number, number] => [
          x + dx * u + side * d * dz,
          z + dz * u - side * d * dx,
        ];
        // Start outside the planted median and skip open side streets.
        let d = median;
        if (!road(...at(d))) continue;
        while (d < 25 && road(...at(d))) d += 0.125;
        // At a pointed corner the outer sample is already across the side curb.
        if (d >= 25 || road(...at(d + 2))) continue;
        samples++;
        for (const offset of [0.45, 1.1, 1.8]) {
          const p = at(d + offset);
          assert.ok(map.floor(...p) !== undefined && !grass(...p) && !road(...p), p.join());
        }
      }
      assert.ok(samples > length * 0.34);
    }
  }
});

test("the two side crossings and diagonal rail walk connect at the museum junction", () => {
  for (const [x, z] of [
    // OSM 1285054055 and 1285054057.
    [651.2, -1618],
    [690, -1648.5],
  ]) {
    assert.ok(
      map.crosswalks.some(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) < 2),
    );
  }
  const rail = map.landmarks.find((l) => l.id === "huntington-3")!;
  assert.equal(rail.crosswalks!.length, 2);
  for (const [a, b] of rail.crosswalks!) {
    assert.ok(Math.hypot(b[0] - a[0], b[1] - a[1]) > 10);
    for (let i = 0; i <= 10; i++)
      assert.notEqual(
        map.floor(a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10),
        undefined,
      );
  }
});

test("the MFA replaces the surveyed shell with a walkable entrance and a clear axis", () => {
  const m = map.landmarks.find((l) => l.id === "mfa")!;
  assert.equal(m.lots[0].id, "NR63938");
  const b = new Batch();
  m.asset(b, { anchor: m.anchor, lots: m.lots, water: map.water });
  assert.ok(b.positions.length && b.positions.every(Number.isFinite));
  assert.ok(b.courses.some((v, i) => i % 3 === 2 && v === 14));
  let y = -0.14;
  for (let d = 46; d > 2.05; d -= 0.1) {
    const x = m.anchor[0] + Math.cos(0.132) * d,
      z = m.anchor[1] + Math.sin(0.132) * d;
    const level = map.floor(x, z);
    assert.ok(
      level !== undefined && level >= y && level - y <= 0.16 && !contains(map.grass, x, z),
      [x, z].join(),
    );
    y = level;
  }
  assert.equal(y, 1.05);
});

test("music shops join split fronts and low restaurant rows share one marquee per wall", () => {
  const wall = (panel: number) => map.facades.find((w) => w.panel === panel)!;
  const books = wall(23);
  assert.equal(books.store?.form, "tiles");
  assert.ok(books.a[1] - books.b[1] > 12);
  assert.ok(wall(22).b[1] > books.b[1] && wall(24).a[1] < books.a[1]);
  assert.equal(wall(1).store?.neighbor, 19);
  assert.deepEqual(
    [wall(1), wall(20)].map((w) => w.store?.billboard),
    [0, 1],
  );
});

test("Boylston bridge has one through lane plan with parking opposite the cycle track", () => {
  const runs = map.laneRuns.filter(
    ({ path }) =>
      path.some(([x, z]) => Math.abs(x + 68) < 1 && z < -775) &&
      path[0][1] > -825 &&
      path.at(-1)![1] < -825,
  );
  assert.equal(runs.length, 1);
  const [deck] = runs;
  assert.equal(deck.f, 2);
  assert.equal(deck.b, 2);
  assert.ok(deck.left > 0 && deck.right < 0);
  const cars = map.sites.filter(
    (s) => s.kind === "car" && s.z < -786 && s.z > -850 && Math.abs(s.x + 68) < 9,
  );
  assert.ok(cars.length > 0 && cars.every((s) => s.x < -74));
});

test("shared amenity footprints keep support, collision and curb direction consistent", () => {
  const groups = map.sites.filter((s) => s.footprint);
  for (const kind of ["subway", "cycle", "bus", "shelter", "board", "cabinet", "dumpster"])
    assert.ok(
      groups.some((s) => s.kind === kind),
      kind,
    );
  const { x, z } = profile.start;
  for (let d = 0; d < 14; d += 0.1)
    assert.equal(map.walkFloor(x + Math.tan(profile.start.yaw) * d, z + d, 0, 0.24), 0);
  assert.equal(map.walkFloor(-167.2, -97.27), undefined);
  assert.equal(map.floor(-167.2, -97.27), 0);
  const controls = map.sites.filter((s) => s.kind === "signal" || s.kind === "junction");
  for (const s of groups) {
    const [w, h] = s.footprint!,
      c = Math.cos(s.angle!),
      d = Math.sin(s.angle!);
    assert.equal(map.walkFloor(s.x, s.z), undefined);
    if (s.kind === "cabinet")
      assert.ok(controls.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 2.41));
    for (const u of [-0.95 * w, 0, 0.95 * w])
      for (const v of [-0.95 * h, 0, 0.95 * h]) {
        const a = s.x + c * u + d * v,
          b = s.z + d * u - c * v;
        assert.ok(!map.onRoad(a, b) && !map.ramp(a, b), [s.kind, a, b].join());
        assert.equal(map.walkFloor(a, b), undefined);
      }
    if (["subway", "cycle", "bus", "shelter"].includes(s.kind)) {
      // A dock can stand behind the street trees.
      const reach = [h + 1.4, h + (s.kind === "cycle" ? 2.4 : 1.4)];
      assert.ok(reach.some((r) => map.onRoad(s.x + d * r, s.z - c * r)));
      assert.equal(map.walkFloor(s.x - d * (h + 0.85), s.z + c * (h + 0.85)), 0);
    }
  }
});
test("warning panels follow the lowered landing and avoid lamp bases", () => {
  const lamps = map.sites.filter((s) => s.kind === "lamp" || s.kind === "globe");
  const pads = map.sites.filter((s) => s.kind === "warning");
  assert.ok(pads.length > 0);
  for (const { x, z, level, angle = 0 } of pads) {
    assert.equal(level, map.ramp(x, z));
    assert.equal(level, map.roadLevel(x));
    for (const u of [-0.86, 0, 0.86]) {
      const a = x + Math.cos(angle) * u,
        b = z + Math.sin(angle) * u;
      assert.ok(!map.onRoad(a, b));
      assert.ok(map.onRoad(a + Math.sin(angle) * 0.62, b - Math.cos(angle) * 0.62));
    }
    assert.ok(lamps.every((s) => Math.hypot(x - s.x, z - s.z) > 0.9));
  }
});

test("warning surfaces face the sky across the curb and both sloping platform edges", () => {
  for (const angle of [0, Math.PI / 2, -1.42, Math.PI]) {
    const b = new Batch();
    const { at } = frame(b, [0, 0], [Math.cos(angle), Math.sin(angle)]);
    tactile(b, (x, y, d) => at(x, y + x * 0.078, d), 0, 1.8, 3.89, 0.25, 0xf3b819);
    assert.equal(b.courses[3], 3);
    const p = b.positions;
    for (let i = 0; i < b.indices.length; i += 3) {
      const [a, c, d] = b.indices.slice(i, i + 3).map((j) => 3 * j);
      assert.ok((p[c + 2] - p[a + 2]) * (p[d] - p[a]) - (p[c] - p[a]) * (p[d + 2] - p[a + 2]) > 0);
    }
  }
});

test("fixtures leave sloped returns and dropped landings free", () => {
  for (const s of map.sites) {
    if (["lamp", "globe", "rack", "tree", "junction"].includes(s.kind))
      assert.equal(map.ramp(s.x, s.z), 0, [s.kind, s.x, s.z].join());
  }
});

test("Fens paths cross the Muddy River only on the two supported footbridges", () => {
  for (const [x, z, bank] of [
    [402, -1671, -1678],
    [414, -1867, -1860],
  ]) {
    assert.ok(contains(map.reflectiveWater, x, z));
    assert.equal(map.walkFloor(x, z), 0.14);
    assert.ok(contains(map.reflectiveWater, x, bank));
    assert.equal(map.walkFloor(x, bank), undefined);
  }
  for (const span of map.spans.filter((s) => s.a[1] < -1600 && s.a[0] > 390 && s.a[0] < 425)) {
    for (let i = 0; i <= 20; i++) {
      const x = span.a[0] + ((span.b[0] - span.a[0]) * i) / 20;
      const z = span.a[1] + ((span.b[1] - span.a[1]) * i) / 20;
      assert.notEqual(map.walkFloor(x, z), undefined);
    }
  }
  for (const [ring] of map.publicParks)
    if (ring[0][1] < -1200) for (const point of ring) assert.ok(profile.walkable!(...point));
});

test("garden entrances remain open between solid iron panels and raised flower beds", () => {
  for (let x = 294; x < 351; x += 0.25)
    assert.notEqual(map.walkFloor(x, -1709 - 0.05 * (x - 289)), undefined, String(x));
  for (const [x, z] of [
    [289, -1709],
    [386, -1679],
    [307, -1638],
    [305, -1720.88],
    [323, -1714],
  ])
    assert.equal(map.floor(x, z), undefined);
  assert.ok(map.sites.some((s) => s.kind === "rose" && s.x > 320 && s.level === 0.1));
  assert.ok(contains(map.walkways, 311, -1852));
  assert.equal(map.floor(311, -1852), 0);
  assert.ok(contains(map.turf, 348, -1952));
});

test("Clemente has an open three-lane track and continuous access to the stone seats", () => {
  const field = map.pitches.find((f) => f.id === "327880251")!;
  assert.equal(field.track?.lanes, 3);
  assert.equal(field.runs.length, 0);
  const batch = new Batch();
  drawPitch(batch, field, () => {});
  assert.equal(batch.courses[2], finish.soccerSoftball);
  assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.granulatedRubber));
  // Cross the straight from the turf to the back row at two different bays.
  for (const u of [30, 92]) {
    let previous = 0;
    for (let i = -80; i < 50; i++) {
      const d = i / 10;
      const level = map.walkFloor(
        286.04 + u * 0.4668 - d * 0.8844,
        -1925.34 - u * 0.8844 - d * 0.4668,
        previous,
      );
      assert.ok(level !== undefined && Math.abs(level - previous) < 0.55);
      previous = level;
    }
    assert.ok(previous > 1.5);
  }
  for (let i = 0; i < field.infield.length; i++) {
    const [a, b] = field.infield[i],
      [c, d] = field.ring[i];
    const x = (a + c) / 2,
      z = (b + d) / 2;
    assert.equal(map.walkFloor(x, z), 0);
    assert.ok(!contains([[field.infield]], x, z));
  }
});
test("the memorials clear the turf and the gatehouses replace only their surveyed shells", () => {
  for (const [x, z] of [
    [285, -1615],
    [273, -1631],
    [305, -1637],
  ]) {
    assert.ok(!contains(map.grass, x, z));
    assert.ok(contains(map.walkways, x, z));
  }
  for (const id of ["29619230", "29650820", "87484522"]) {
    const place = map.landmarks.find((l) => l.id === "lodge-" + id)!;
    assert.equal(place.lots.length, 1);
    assert.ok(map.replaced(place.lots[0]));
    assert.equal(map.floor(...place.anchor), undefined);
  }
  const roses = map.sites.filter((s) => s.kind === "rose");
  assert.ok(new Set(roses.map((s) => s.variant)).size >= 6);
  const plot = map.sites.find((s) => s.kind === "allotment")!;
  const gate = plot.x + 3 * Math.sign(plot.angle!);
  assert.notEqual(map.walkFloor(gate, plot.z), undefined);
  assert.equal(map.walkFloor(gate, plot.z + 1), undefined);
});

test("surveyed curb landings and science stairs meet the terrain without counting the rise twice", () => {
  const landed = map.corners.filter(([x, z]) =>
    map.inventory.landings.some(([u, v]) => x === u && z === v),
  );
  assert.ok(landed.length > 100);
  for (const [x, z] of landed) assert.equal(map.ramp(x, z), map.roadLevel(x));
  const foot = grade(971.43, -1289.8);
  const top = grade(964.05, -1300.5) + map.walkFloor(964.05, -1300.5, 3.47)!;
  assert.ok(Math.abs(top - foot - 3.47) < 0.01);
  assert.ok(foot - grade(297, -1634) > 1);
  assert.ok(map.spans.some((s) => s.screenTop));
});

test("the open bridge fork connects both lab doors, the stairs and the downhill ramp", () => {
  const angle = Math.atan2(-10.7, -7.38),
    c = Math.cos(angle),
    s = Math.sin(angle);
  function trace(path: number[][]) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [h, k] = path[i];
      const n = Math.ceil(Math.hypot(h - a, k - b) * 5);
      for (let j = 0; j <= n; j++) {
        const u = a + ((h - a) * j) / n,
          v = b + ((k - b) * j) / n;
        const x = 971.43 + c * u - s * v,
          z = -1289.8 + s * u + c * v;
        const y = map.walkFloor(x, z, 3.47);
        assert.ok(y !== undefined && Math.abs(y - 3.47) < 0.05, [u, v, x, z, y].join());
      }
    }
  }
  trace([
    [29, 1.8],
    [23, 0],
    [13, 0],
  ]);
  trace([
    [23, 0],
    [16, -7],
    [16, -14],
    [18, -19],
    [22, -25],
    [24, -31],
    [21, -38],
    [16, -42],
    [12, -42],
    [7.4, -40],
  ]);
  trace([
    [27.7, 2.21],
    [23, 6],
    [17.6, 10.8],
  ]);
  trace([
    [23, 6],
    [14, 6],
    [12.55, 6.25],
  ]);
  const ramp = map.spans.filter(
    (s) => !s.screened && s.a[0] > 969 && s.a[0] < 1032 && s.a[1] < -1289 && s.a[1] > -1305,
  );
  assert.ok(ramp.length > 5);
  let y = 3.47;
  for (const { a, b, length } of ramp) {
    const n = Math.ceil(length * 4);
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n,
        z = a[1] + ((b[1] - a[1]) * i) / n;
      const h = map.walkFloor(x, z, y);
      assert.ok(h !== undefined && Math.abs(h - y) < 0.05, [x, z, h, y].join());
      y = h;
    }
  }
  assert.equal(y, 0);
});

test("all five tracks follow the same smooth rail bed beneath the science crossing", () => {
  const cut = map.landmarks.find((l) => l.id === "ruggles-cut")!;
  const b = new Batch();
  cut.asset(b, { lots: [], anchor: cut.anchor, water: map.water });
  const stations = new Map<number, number>();
  for (let i = 0; i < b.positions.length; i += 3) {
    if (b.courses[i + 2] !== finish.railHead) continue;
    const x = b.positions[i],
      z = -b.positions[i + 2],
      y = b.positions[i + 1];
    const u = Math.round(((x - 750) * 240 - (z + 990) * 456) / Math.hypot(240, 456));
    assert.ok(y < grade(x, z) - 1);
    assert.ok(Math.abs((stations.get(u) ?? y) - y) < 0.001);
    stations.set(u, y);
  }
  assert.ok(stations.size > 20);
  const profile = [...stations.values()];
  for (let i = 1; i < profile.length; i++) assert.ok(Math.abs(profile[i] - profile[i - 1]) < 0.16);
});

test("Northeastern and Fens paths retain their mapped surfaces", () => {
  for (const [material, x, z] of [
    ["gravel", 325, -1710.8],
    ["gravel", 425.02, -1771.42],
    ["packed", 290.84, -1446.71],
    ["asphalt", 325.87, -1748.03],
    ["asphalt", -33.15, -1525.23],
    ["concrete", 203.84, -1509.11],
    ["asphalt", 931.65, -1531.24],
    ["asphalt", 863.23, -1671.73],
    ["asphalt", 877.09, -1422.99],
    ["concrete", 995.81, -1262.6],
    ["blocks", 814.11, -1632.28],
  ] as const) {
    assert.ok(contains(map.walkways, x, z));
    for (const [name, polygons] of Object.entries(map.walkMaterials)) {
      assert.equal(contains(polygons, x, z), name === material, [x, z, name].join());
    }
  }
});

test("park asphalt has a rolled shoulder while unbound paths and campus courts stay flush", () => {
  for (const [x, z] of [
    [325.87, -1748.03],
    [-33.15, -1525.23],
  ]) {
    const height = map.pavement.elevation(x, z);
    assert.ok(height > 0 && height < 0.1);
    assert.equal(map.floor(x, z, 0), height);
  }
  for (const [x, z] of [
    [425.02, -1771.42],
    [290.84, -1446.71],
    [931.65, -1531.24],
  ]) {
    assert.equal(map.pavement.elevation(x, z), 0);
  }
});

test("the E branch connects to Brigham Circle and the residential climb stays walkable", () => {
  const lines = map.landmarks.filter((l) => l.transit).map((l) => l.transit!);
  for (let i = 1; i < lines.length; i++) assert.deepEqual(lines[i].a, lines[i - 1].b);
  assert.deepEqual(lines.at(-1)?.b, [823.76, -2779.27]);
  for (const { a, b } of lines.slice(1)) {
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]));
    for (let i = 1; i < n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n,
        z = a[1] + ((b[1] - a[1]) * i) / n;
      for (const side of [-1, 1]) {
        const u = x + (side * 14 * (a[1] - b[1])) / n,
          v = z + (side * 14 * (b[0] - a[0])) / n;
        assert.notEqual(map.floor(u, v), undefined, [u, v].join());
      }
    }
  }
  for (const [x, z] of [
    [861, -2735],
    [957, -2634],
    [1046, -2548],
    [1219, -2753],
    [1251, -2776],
    [1142, -2918],
    [1199, -3061],
    [1447, -2781],
    [1575, -2636],
  ]) {
    assert.notEqual(map.floor(x, z), undefined, [x, z].join());
  }
  assert.ok(grade(1199, -3061) > grade(1575, -2636) + 20);
  assert.ok(map.houses.size > 450);
  for (const [lot] of map.houses) assert.equal(lot.ring.length, 4);
});

test("clipping joins a lawn corner that rests on the edge of a lot", () => {
  const lot: Polygon = [
    [
      [887.9, -2313.7],
      [888.35, -2314.15],
      [890.35, -2315.15],
      [892, -2310],
    ],
  ];
  const lawn: Polygon = [
    [
      [887.9, -2313.7],
      [888.35, -2314.15],
      [888.49, -2314.22],
      [889.3, -2315.15],
      [886, -2318],
    ],
  ];
  const area = (shape: MultiPolygon) =>
    shape.reduce(
      (sum, [ring]) =>
        sum +
        Math.abs(
          ring.reduce((n, [x, z], i) => n + x * ring.at(i - 1)![1] - z * ring.at(i - 1)![0], 0),
        ) /
          2,
      0,
    );
  const joined = clip.union(lot, lawn);
  assert.ok(Math.abs(area(joined) - area([lot]) - area([lawn])) < 0.01);
});

test("the joined street, lawn and park rings triangulate across district seams", () => {
  const { batch } = ground(map);
  assert.ok(batch.indices.length > 0);
  assert.ok(batch.positions.every(Number.isFinite));
  batch.clear();
});

test("museum and hospital parking keep cars and stalls on walkable asphalt", () => {
  const parking = surfaceTest(map.parking),
    grass = surfaceTest(map.grass);
  for (const [x, z] of [
    [544, -1901],
    [1133, -3076],
  ]) {
    assert.ok(parking(x, z));
    assert.equal(map.walkFloor(x, z), 0);
    assert.ok(
      map.sites.some((s) => s.kind === "car" && s.level === 0 && Math.hypot(s.x - x, s.z - z) < 16),
    );
  }
  for (const site of map.sites) {
    if (site.kind !== "stall" && !(site.kind === "car" && site.level === 0)) continue;
    assert.ok(parking(site.x, site.z) && !grass(site.x, site.z) && !map.onRoad(site.x, site.z));
  }
});

test("McLaughlin keeps a level gated court, a field and a wooded slope", () => {
  const field = map.pitches.find((p) => p.id === "417078947")!;
  assert.equal(field.sport, "basketball");
  assert.equal(map.walkFloor(...field.center), 0);
  assert.ok(field.runs.length > 4);
  for (const point of field.ring)
    assert.ok(Math.abs(grade(...point) - grade(...field.center)) < 0.015);
  assert.ok(map.pitches.some((p) => p.id === "417078964" && p.sport === "soccer"));
  for (const [x, z] of [
    [1508, -2886],
    [1030, -2746],
  ]) {
    assert.ok(contains(map.grass, x, z));
    assert.ok(
      map.sites.filter((s) => s.kind === "tree" && s.lawn && Math.hypot(s.x - x, s.z - z) < 32)
        .length > 10,
    );
  }
  assert.ok(map.sites.some((s) => s.kind === "carts"));
  const fence = map.sites.find((s) => s.kind === "yardFence")!;
  assert.equal(map.walkFloor(fence.x, fence.z), undefined);
});

test("lawns and furniture stay off every public stair", () => {
  const onStair = surfaceTest(map.stairPads);
  for (const s of map.stairways) {
    for (let u = 0.2; u < s.span; u += 0.4)
      for (const side of [-0.8, 0, 0.8])
        assert.ok(!map.onGrass(...s.at(u, side * s.width)), s.id + " " + u);
  }
  for (const s of map.sites)
    if (["bin", "bench", "tree", "shrub", "rack"].includes(s.kind))
      assert.ok(!onStair(s.x, s.z), s.kind + " " + s.x + "," + s.z);
});

test("a mapped lot keeps its paving where a footway runs into it", () => {
  // Behind the Tremont Street shops, off the end of way 972938463.
  assert.ok(map.onParking(975.6, -2742.6));
  // The sidewalk along the same lot has no street beside it.
  assert.ok(!map.onGrass(948, -2756.2) && !map.onParking(948, -2756.2));
});

test("curb landings lower the lawn and trail with the sidewalk", () => {
  const { batch } = ground(map);
  const nearby: number[][] = [];
  for (let i = 0; i < batch.indices.length; i += 3) {
    const face = [0, 1, 2].map((k) => 3 * batch.indices[i + k]);
    const [x, , z] = batch.positions.slice(face[0], face[0] + 3);
    if (Math.abs(x + 280) < 60 && Math.abs(z - 31) < 60) nearby.push(face);
  }
  // Top of the ground at a point, relative to the surveyed grade.
  const drawn = (x: number, z: number) => {
    let top = -Infinity;
    const p = batch.positions;
    for (const [a, b, c] of nearby) {
      const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]);
      if (Math.abs(d) < 1e-9) continue;
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (-z - p[c + 2])) / d,
        v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (-z - p[c + 2])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      top = Math.max(top, u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1]);
    }
    return top - grade(x, z);
  };
  // Commonwealth Avenue Mall at Dartmouth, either side of the sidewalk edge.
  let lowered = 0;
  for (let z = -34.4; z < -28; z += 0.4)
    for (const x of [-266.1, -265.9, -293.1, -293.3]) {
      if (map.onRoad(x, z)) continue;
      const level = map.ramp(x, z);
      if (level < -0.02) lowered++;
      assert.ok(Math.abs(drawn(x, z) - level) < 0.025, [x, z, drawn(x, z), level].join());
    }
  assert.ok(lowered > 12);
});

test("stair landings connect walkable paths, with railings on both sides", () => {
  const entrance = map.stairways.find((s) => s.id === "469231857")!;
  assert.ok(entrance.flights.length >= 3);
  assert.ok(map.stairways.some((s) => s.id === "972947321"));
  const wait = map.stairways.find((s) => s.id === "835332907")!;
  assert.equal(wait.flights.length, 2);
  const middle = wait.at(wait.span / 2);
  assert.ok(!map.onRoad(...middle));
  assert.equal(map.walkFloor(...middle), undefined);
  const paved = surfaceTest(map.trails);
  for (const s of [wait, entrance]) {
    for (const u of [-0.35, s.span + 0.35]) assert.ok(!paved(...s.at(u)), s.id);
  }
  for (const stair of map.stairways) {
    for (const edge of [0, stair.span]) {
      for (const side of [-1, 0, 1]) {
        const height = (u: number) => {
          const [x, z] = stair.at(u, side * (stair.width - 0.16));
          const floor = map.walkFloor(x, z);
          assert.ok(floor !== undefined, stair.id);
          return grade(x, z) + floor;
        };
        assert.ok(Math.abs(height(edge - 0.008) - height(edge + 0.008)) < 0.06, stair.id);
      }
    }
    let previous: number | undefined;
    for (let u = -0.1; u < stair.span + 0.1; u += 0.08) {
      const [x, z] = stair.at(u, stair.divided ? 0.8 : 0);
      const floor = map.walkFloor(x, z);
      assert.ok(floor !== undefined, stair.id);
      const y = grade(x, z) + floor;
      if (previous !== undefined) assert.ok(Math.abs(y - previous) < 0.21, stair.id);
      if (u > 0 && u < stair.span) assert.ok(!paved(x, z));
      previous = y;
    }
    for (const side of [-1, 1])
      assert.equal(
        map.walkFloor(...stair.at(stair.span / 2, side * (stair.width - 0.08))),
        undefined,
      );
  }
});

test("Huntington follows its surveyed curbs with platforms and crossings where they are mapped", () => {
  const road = surfaceTest(map.roads);
  const lines = map.landmarks.filter((l) => l.transit);
  const tables = avenue.sections as unknown as {
    start: [number, number];
    end: [number, number];
    curbs: [number, number, number][];
    platforms?: {
      side: number;
      range: [number, number];
      ends: [boolean, boolean];
      outer: number;
    }[];
  }[];
  assert.equal(tables.length, lines.length);
  let sampled = 0,
    met = 0;
  tables.forEach(({ start, end, curbs, platforms = [] }) => {
    const n = Math.hypot(end[0] - start[0], end[1] - start[1]),
      dx = (end[0] - start[0]) / n,
      dz = (end[1] - start[1]) / n;
    const at = (u: number, d: number): [number, number] => [
      start[0] + dx * u + dz * d,
      start[1] + dz * u - dx * d,
    ];
    for (const [u, left, right] of curbs)
      for (const [side, d] of [
        [-1, left],
        [1, right],
      ]) {
        sampled++;
        if (road(...at(u, side * (d - 0.4))) && !road(...at(u, side * (d + 0.4)))) met++;
      }
    for (const { side, range, ends, outer } of platforms) {
      const mid = (range[0] + range[1]) / 2,
        d = (side * (3.37 + outer)) / 2;
      assert.equal(map.floor(...at(mid, d)), 0.25);
      // Each ramp meets level paving or a crossing with no step or gap.
      for (const [on, u, way] of [
        [ends[0], range[0], -1],
        [ends[1], range[1], 1],
      ] as const)
        for (let k = 0; on && k < 3; k += 0.25) {
          const h = map.floor(...at(u + way * k, d));
          assert.ok(h !== undefined && h < 0.02, [u, k, side].join());
        }
    }
  });
  // Side streets open the curb at some samples.
  assert.ok(met / sampled > 0.8, `${met} of ${sampled}`);
  // Midpoints of the OSM platform outlines.
  for (const [name, z] of [
    ["Museum of Fine Arts", -1867],
    ["Longwood Medical Area", -2293],
    ["Brigham Circle", -2671],
  ] as const) {
    const stop = lines.find((l) => l.name === name)!.transit!.stop!;
    assert.ok(Math.abs(stop[1] - z) < 6, [name, ...stop].join());
  }
});

test("the red lane reaches Brigham Circle and the corridor bike path has no gap", () => {
  const lines = map.landmarks.filter((l) => l.transit);
  for (const name of ["Northeastern University", "Longwood Medical Area", "Brigham Circle"]) {
    const l = lines.find((l) => l.name === name)!;
    const batch = new Batch();
    l.road!.lanes(batch, map.onRoad, () => 0);
    assert.ok(
      batch.courses.some((v, i) => i % 3 === 2 && v === finish.coloredAsphalt),
      name,
    );
  }
  const grass = surfaceTest(map.grass),
    paved = surfaceTest([...map.paths, ...map.walkways]);
  // Pierre Lallement Bike Path in OSM, past Ruggles Station and the Mission Hill seam.
  const legs: [number, number][][] = [
    [
      [829.4, -952.5],
      [874.7, -929.5],
      [883.1, -932.4],
      [907.8, -980],
      [915.2, -996.7],
      [993.7, -1204.1],
      [1047.6, -1352.8],
    ],
    [
      [1117.3, -1495.2],
      [1105.5, -1514.2],
      [1101, -1535.6],
      [1103.4, -1562.9],
      [1110.6, -1585.7],
      [1110.1, -1609.5],
      [1119.9, -1630.7],
      [1133.6, -1649.5],
      [1160, -1676.3],
      [1176.4, -1700.6],
      [1185.4, -1724],
      [1206.8, -1802.1],
      [1234.2, -1852.4],
      [1261.6, -1912.5],
      [1301.6, -1968.3],
      [1335.2, -2035.5],
    ],
    [
      [1422.3, -2150.8],
      [1469.7, -2227.7],
      [1529.8, -2293.7],
      [1579.8, -2349.7],
      [1648, -2406.8],
    ],
  ];
  for (const path of legs)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i],
        n = Math.ceil(Math.hypot(u - x, v - z));
      for (let j = 0; j <= n; j++) {
        const p: [number, number] = [x + ((u - x) * j) / n, z + ((v - z) * j) / n];
        assert.notEqual(map.floor(...p), undefined, p.join());
        // Allow for the drawn half of the path beside the mapped line.
        assert.ok(!grass(...p) || [-1.5, -1, 1, 1.5].some((k) => paved(p[0] + k, p[1])), p.join());
      }
    }
});

test("Brigham Circle keeps its mapped crossings, refuge, signals, docks and stops", () => {
  const road = surfaceTest(map.roads);
  const near = (x: number, z: number, r: number) =>
    map.sites.filter((s) => Math.hypot(s.x - x, s.z - z) < r);
  assert.equal(near(825, -2775, 40).filter((s) => s.kind === "signal").length, 5);
  assert.ok(!road(839.3, -2758.3));
  for (const [x, z] of [
    [844.8, -2767.2],
    [838.3, -2750.7],
    [827.4, -2800.3],
    [848.3, -2786],
    [804.4, -2790.9],
  ])
    assert.ok(
      map.crosswalks.some(([a, b]) => Math.hypot((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) < 1),
      [x, z].join(),
    );
  for (const [kind, x, z] of [
    ["cycle", 798, -2744],
    ["cycle", 859, -2749],
    ["bus", 861, -2726],
    ["shelter", 809, -2598],
  ] as const) {
    const site = near(x, z, 12).find((s) => s.kind === kind)!;
    assert.ok(site?.mapped, [kind, x, z].join());
    assert.ok(!road(site.x, site.z));
  }
});

test("both pairs of overhead wires meet at the street transition and every bend", () => {
  const ids = [
    "huntington-" + (avenue.sections.length - 1),
    ...avenue.street.slice(1).map((_, i) => "street-track-" + i),
  ];
  const batches = ids.map((id) => {
    const place = map.landmarks.find((l) => l.id === id)!;
    const b = new Batch();
    place.asset(b, { anchor: place.anchor, lots: [], water: [] });
    return b;
  });
  for (const [i, [x, z]] of avenue.street.slice(0, -1).entries()) {
    for (const h of [5.13, 6]) {
      const ends = (b: Batch) => {
        const points = new Set<string>();
        for (let j = 0; j < b.positions.length; j += 3) {
          const u = b.positions[j],
            v = -b.positions[j + 2];
          if (
            Math.abs(Math.hypot(u - x, v - z) - 1.78) < 0.002 &&
            Math.abs(b.positions[j + 1] - grade(u, v) - h) < 0.001
          )
            points.add(u.toFixed(4) + "," + v.toFixed(4));
        }
        return points;
      };
      const incoming = ends(batches[i]);
      assert.equal(incoming.size, 2);
      assert.deepEqual(ends(batches[i + 1]), incoming);
    }
  }
});

test("street running rails stay on Huntington beyond the reservation", () => {
  const route = profile.routes!.find((r) => r.stops.some(([name]) => name === "Mission Park"))!;
  assert.deepEqual(route.points[0], map.landmarks.findLast((p) => p.transit)!.transit!.b);
  const road = surfaceTest(map.roads);
  for (let i = 1; i < route.points.length; i++) {
    const [x, z] = route.points[i - 1],
      [u, v] = route.points[i],
      n = Math.hypot(u - x, v - z);
    for (let j = 0; j < n; j++)
      for (const d of [-2.7, 2.7]) {
        const a = x + (j * (u - x) + d * (v - z)) / n,
          b = z + (j * (v - z) - d * (u - x)) / n;
        assert.ok(road(a, b), [a, b].join());
      }
  }
});

test("Judge has a continuous walk to Parker Hill and a gravel upper end", () => {
  const gravel = surfaceTest(map.walkMaterials.gravel);
  for (let j = 0; j <= 60; j++) {
    const x = 1350 + (j * 46) / 60,
      z = -2770 - (j * 38) / 60;
    assert.notEqual(map.walkFloor(x, z), undefined, [x, z].join());
    if (j >= 33 && j <= 54) assert.ok(gravel(x, z), [x, z].join());
  }
});

test("Mission Hill street elevations retain their entrances and walls at both distances", () => {
  assert.ok(map.sites.some((s) => s.kind === "signal" && s.x === 839.6 && s.z === -2757.6));
  const row = map.facades.filter((w) => w.id === "B030927");
  assert.equal(row.filter((w) => w.entry).length, 1);
  const front = map.facades.find((w) => w.id === "B030883" && w.street)!;
  for (const near of [false, true]) {
    const batch = new Batch();
    front.style!.draw!(batch, front, near);
    assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.redBrick));
    assert.ok(batch.courses.some((v, i) => i % 3 === 2 && v === finish.room));
  }
  const corner = map.roofs.find((l) => l.id === "B031020")!;
  const [a, b] = corner.ring;
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 22);
  assert.ok(map.houses.get(corner)!.support((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)! > 0);
});

test("Fitzgerald Park keeps the gateway and upper lawn clear between solid features", () => {
  const park = map.landmarks.find((l) => l.id === "fitzgerald")!;
  const [x, z] = park.anchor;
  for (let d = -7; d < 2; d += 0.2) {
    for (const u of [-1, 0, 1]) {
      const a = x - 0.674 * u + 0.739 * d,
        b = z + 0.739 * u + 0.674 * d;
      assert.ok(map.onPath(a, b));
      assert.notEqual(map.walkFloor(a, b, 0, 0.24), undefined);
    }
  }
  for (const u of [-2.39, 2.39, 5.5])
    assert.equal(map.floor(x - 0.674 * u, z + 0.739 * u), undefined);
  assert.ok(!map.sites.some((s) => s.kind === "tree" && Math.hypot(s.x - 1074, s.z + 2704) < 20));
  const rocks = map.sites.filter((s) => s.kind === "outcrop");
  assert.ok(rocks.length > 20);
  for (const s of rocks) {
    assert.ok(!map.onPath(s.x, s.z));
    assert.equal(map.walkFloor(s.x, s.z, 0, 0.24), undefined);
  }
  for (const s of park.sites!) assert.ok(!map.onPath(s.x, s.z), [s.kind, s.x, s.z].join());
});
test("Mission Church owns its roof and the three portal approaches follow the stone treads", () => {
  const place = map.landmarks.find((l) => l.id === "mission-church")!;
  assert.equal(place.lots.length, 1);
  assert.ok(map.replaced(place.lots[0]));
  const batch = new Batch();
  place.asset(batch, { anchor: place.anchor, lots: place.lots, water: map.water });
  assert.ok(batch.positions.every(Number.isFinite));
  const [x, z] = place.anchor;
  for (const u of [-4, 0, 4]) {
    let last = 0;
    for (let d = 12; d >= 0.85; d -= 0.05) {
      const a = x + (u + d) * Math.SQRT1_2,
        b = z + (u - d) * Math.SQRT1_2;
      const y = map.walkFloor(a, b, last, 0.24);
      assert.ok(y !== undefined && Math.abs(y - last) < 0.31, [u, d, y, last].join());
      last = y;
    }
    assert.ok(last > 1.4);
  }
  assert.equal(map.floor(x, z), undefined);
});

test("Mission Hill Playground has a level court with a ball screen and an open paved sideline", () => {
  const court = map.pitches.find((p) => p.id === "418998937")!;
  assert.equal(court.sport, "basketball");
  assert.equal(court.runs.length, 1);
  assert.equal(map.walkFloor(...court.center), 0);
  for (const p of court.ring) assert.equal(grade(...p), grade(...court.center));
  const [x, z] = court.center;
  for (const sign of [-1, 1]) {
    const d = sign * 14.7;
    assert.equal(map.walkFloor(x + court.dx * d, z + court.dz * d), undefined);
  }
  const offset = court.width / 2;
  assert.equal(map.floor(x - court.dz * offset, z + court.dx * offset), undefined);
  for (let i = 0; i < 23; i += 0.5) {
    const u = x + court.dz * i,
      v = z - court.dx * i;
    assert.notEqual(map.walkFloor(u, v), undefined);
    if (i > offset) assert.ok(contains(map.walkways, u, v));
  }
  assert.ok(map.pitches.some((p) => p.id === "418998938" && p.sport === "baseball"));
  assert.ok(map.sites.some((s) => s.kind === "bench" && Math.hypot(s.x - x, s.z - z) < 16));
  const b = new Batch();
  drawPitch(b, court, () => {});
  assert.ok(b.positions.every(Number.isFinite));
  assert.ok(b.positions.some((y, i) => i % 3 === 1 && y > grade(x, z) + 4));
});

test("Tremont shops stay on the retail frontage and indoor counters remain searchable", () => {
  const corner = map.facades.filter((w) => w.id === "B029963" && w.street);
  assert.equal(corner.filter((w) => w.shop).length, 1);
  assert.ok(corner.some((w) => !w.shop));
  const panel = profile.panels!.findIndex(([name]) => name.startsWith("DUNKIN"));
  assert.ok(panel >= 0);
  assert.equal(map.facades.filter((w) => w.shop?.panel === panel || w.panel === panel).length, 4);
  for (const w of map.facades.filter((w) => w.shop?.panel === panel || w.panel === panel))
    assert.ok(w.shop?.cafe || w.store?.form === "cafe", w.id);
  for (const id of ["B029963", "B029983"]) {
    const { a, b } = map.facades.find((w) => w.id === id && w.shop)!;
    for (let d = 1; d <= 5; d++)
      assert.ok(!map.onGrass((a[0] + b[0]) / 2 + d, (a[1] + b[1]) / 2 - d), id);
  }
  const search = destinations(profile.destinations!, "");
  const matches = search("Dunkin");
  assert.equal(matches.length, 11);
  assert.deepEqual(search("Dunkin’"), matches);
  for (const { x, z, yaw, name } of matches) {
    assert.ok(Number.isFinite(yaw), name);
    assert.ok(!map.onRoad(x, z) && map.walkFloor(x, z, undefined, 0.24) !== undefined, name);
  }
  for (const hall of ["Richards", "Hayden", "Shillman"])
    assert.ok(matches.some((m) => m.name.includes(hall)));
});

test("mapped Brigham Circle businesses replace ground-floor homes with named storefronts", () => {
  const signs = (id: string) =>
    map.facades
      .filter((w) => w.id === id && (w.shop || w.kind === "commercial"))
      .map((w) => profile.panels![w.panel!]?.[0]);
  for (const [id, name] of [
    ["B030578", "PENGUIN PIZZA"],
    ["B030579", "Laughing Monk"],
    ["B031090", "TBAAR"],
    ["B031091", "Dara’s Wine & Spirits"],
    ["B031092", "Montenegro Mexican Grill"],
  ])
    assert.deepEqual(signs(id), [name]);
  // A split single-storey wall belongs to one tenant.
  assert.deepEqual(signs("B031093"), Array(2).fill("FLAMES JAMAICAN RESTAURANT"));
  assert.equal(signs("B031089").length, 1);
  for (const name of ["BRIGHAM LIQUORS", "BRIGHAM CIRCLE CHINESE FOOD", "Solid Ground Cafe"])
    assert.ok(signs("B031094").includes(name), name);
  // The mapped shops keep their flats above and leave the next house alone.
  assert.ok(map.facades.some((w) => w.id === "B031092" && w.shop && w.top > 9));
  assert.ok(!map.facades.some((w) => w.id === "B031088" && w.shop));
});

test("projecting cafe lettering reads left to right on both approaches", () => {
  const b = new Batch();
  cafeBlade(b, frame(b, [0, 0], [1, 0]), 0, 0, 3);
  let faces = 0;
  for (let i = 0; i < b.courses.length; i += 12) {
    if (b.courses[i + 2] !== 14) continue;
    assert.ok(b.courses[i] < b.courses[i + 3]);
    assert.ok(b.positions[i] * (b.positions[i + 5] - b.positions[i + 2]) < 0);
    faces++;
  }
  assert.equal(faces, 2);
});

test("balcony timber has finite grain coordinates and some stacks retain paint", () => {
  let stained = 0,
    painted = 0;
  for (const house of map.houses.values()) {
    if (!house.balcony) continue;
    const b = new Batch();
    house.draw(b, true);
    assert.ok(b.courses.every(Number.isFinite));
    if (b.courses.some((v, i) => i % 3 === 2 && v === finish.timber)) stained++;
    else painted++;
    if (stained && painted) break;
  }
  assert.ok(stained && painted);
});

test("rear porches vary by site and reserve space behind the house", () => {
  const porches = [...map.houses.values()].flatMap((h) => (h.balcony ? [h.balcony] : []));
  assert.ok(porches.length > 100 && porches.length < map.houses.size);
  assert.ok(porches.some((p) => p.first === 1));
  for (const { ring } of porches) {
    const [a, , b] = ring;
    assert.ok(map.blocked((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
  }
  // Most yards take a deep deck across much of the house, some with a cut corner.
  const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
  assert.ok(middle(porches.map((p) => p.right - p.left)) > 4.6);
  assert.ok(middle(porches.map((p) => p.reach)) > 2.1);
  assert.ok(porches.some((p) => p.chamfer) && porches.some((p) => !p.covered));
});

test("open church grounds receive planting while the playing field stays clear", () => {
  const sites = (x: number, z: number) =>
    map.sites.filter((s) => s.x >= x && s.x < x + 40 && s.z >= z && s.z < z + 40);
  for (const patch of [sites(1010, -2450), sites(1130, -2370)]) {
    assert.ok(patch.some((s) => s.kind === "tree"));
  }
  assert.ok(sites(1010, -2450).some((s) => s.kind === "shrub"));
  // The aerial shows a tree row along the west edge, then open grass to the infield.
  assert.ok(sites(1040, -2410).some((s) => s.kind === "tree" && s.crown));
  const field = map.sites.filter((s) => s.x > 1074 && s.x < 1098 && s.z > -2410 && s.z < -2374);
  assert.equal(field.length, 0);
});

test("Parker Street garage supports one level field and a continuous climb through its gate", () => {
  const site = map.profile.landmarks!.find((l) => l.id === "sweeney-field")!;
  const [a, b, , c] = site.rooftopField!;
  const at = (u: number, d: number): [number, number] => [
    a[0] + u * (b[0] - a[0]) + d * (c[0] - a[0]),
    a[1] + u * (b[1] - a[1]) + d * (c[1] - a[1]),
  ];
  const height = (u: number, d: number) => {
    const p = at(u, d),
      y = map.walkFloor(...p);
    assert.ok(y !== undefined, p.join());
    return grade(...p) + y;
  };
  assert.ok(map.replaced(map.roofs.find((r) => r.id === "B029960")!));
  const top = height(0.5, 0.5);
  assert.ok(map.onTurf(...site.anchor));
  assert.ok(top - grade(...at(0.9, 0.5)) > 3);
  for (const u of [0.08, 0.5, 0.9])
    for (const d of [0.1, 0.5, 0.9]) assert.ok(Math.abs(height(u, d) - top) < 0.001);
  assert.equal(map.walkFloor(...at(0.5, 0.001)), undefined);
  let y = height(-0.041, 0.208);
  assert.ok(top - y > 1);
  for (let i = -40; i <= 40; i++) {
    const h = height(i / 1000, 0.208);
    assert.ok(Math.abs(h - y) < 0.2);
    y = h;
  }
  assert.equal(y, top);
});

test("Neighborhood counters and sit-down restaurants keep distinct displays and clear walks", () => {
  const counters = map.facades.filter((w) => w.shop?.format === "counter");
  assert.ok(counters.length > 20);
  assert.ok(
    counters.every(
      (w) =>
        profile.storefronts?.[w.id]?.some(
          (bay) => bay.design === w.store && bay.panel === w.panel,
        ) ||
        (w.panel !== undefined &&
          (w.style?.counterPanels?.includes(w.panel) ||
            w.venues?.some(({ venue }) => venue.panel === w.panel) ||
            profile.shopSigns!.addresses.some((s) => s.panel === w.panel))),
    ),
  );
  assert.ok(counters.some((w) => w.id === "B029963" && w.store?.form === "diner"));
  const dining = map.facades.filter((w) => w.shop?.format === "dining");
  assert.ok(dining.length > 10);
  assert.ok(dining.every((w) => !w.courts?.some((c) => c.kind === "display")));
  const patios = dining.filter((w) => w.courts?.some((c) => c.kind === "patio"));
  assert.ok(patios.length > 5);
  for (const w of patios) {
    const c = w.courts!.find((c) => c.kind === "patio")!;
    const dx = w.b[0] - w.a[0],
      dz = w.b[1] - w.a[1],
      length = Math.hypot(dx, dz);
    const { start, end, stop, left, right, floor } = patioPlan(c);
    const point = (u: number, d: number): [number, number] => [
      w.a[0] + (dx * u + dz * d) / length,
      w.a[1] + (dz * u - dx * d) / length,
    ];
    assert.equal(map.floor(...point((left + right) / 2, (c.back + stop) / 2)), undefined);
    assert.notEqual(map.floor(...point((c.l + c.r) / 2, c.front + 0.6)), undefined);
    // Start outside and follow the centre of every gate down to the landing.
    let y = 0;
    for (let d = c.front + 1; d > stop + bodyRadius; d -= 0.04) {
      const [x, z] = point((start + end) / 2, d);
      const level = map.walkFloor(x, z, y, bodyRadius);
      assert.ok(level !== undefined && hasClearance(map, x, z, level), w.id);
      assert.ok(Math.abs(level - y) < 0.21, w.id);
      y = level;
    }
    assert.equal(y, floor, w.id);
  }
});

test("Newbury destinations face distinct named canopies from clear sidewalks", () => {
  const find = destinations(profile.destinations!, "");
  for (const [name, kind] of [
    ["La Voile", "valance"],
    ["Newbury Guest House", "marquee"],
    ["Stephanie's", "awning"],
  ]) {
    const [place] = find(name);
    assert.ok(place && place.yaw !== undefined, name);
    const { x, z, yaw } = place;
    const y = map.walkFloor(x, z, undefined, bodyRadius);
    assert.ok(!map.onRoad(x, z) && y !== undefined && hasClearance(map, x, z, y), name);
    const matches = map.facades.filter((w) => w.shop?.canopy === kind);
    assert.equal(matches.length, 1);
    const { a, b, shop, courts } = matches[0];
    assert.ok(profile.panels![shop!.panel!]);
    assert.ok(Math.abs(Math.atan2((a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z) - yaw) < 0.01);
    if (kind !== "marquee")
      assert.ok(shop!.outdoor === "yes" && courts?.some((c) => c.kind === "patio"));
  }
});

test("Newbury shops and churches own their street views and keep clear search arrivals", () => {
  const labels = [...profile.destinations!, ...map.buildingLabels];
  const find = destinations(labels, "");
  for (const name of [
    "Trident Booksellers",
    "Newbury Comics",
    "Church of the Covenant",
    "Emmanuel Church",
  ]) {
    const matches = find(name);
    assert.equal(matches.length, 1, name);
    const { x, z, yaw } = matches[0];
    const y = map.walkFloor(x, z, undefined, bodyRadius);
    assert.ok(
      Number.isFinite(yaw) && !map.onRoad(x, z) && y !== undefined && hasClearance(map, x, z, y),
      name,
    );
  }
  for (const [id, merchandise] of [
    ["B017914", "books"],
    ["B017910", "records"],
  ]) {
    const walls = map.facades.filter((w) => w.id === id && w.shop?.merchandise === merchandise);
    assert.equal(walls.length, 1);
    const w = walls[0];
    assert.ok(
      w.entry && !w.courts?.length && w.shop?.panel !== undefined && profile.panels![w.shop.panel],
    );
  }
  for (const id of ["B016193", "B016127"]) assert.ok(!map.facades.some((w) => w.id === id));
  assert.equal(map.floor(-190, 322.5), undefined);
  assert.equal(map.floor(-190, 323.6), 0);
});

test("the reservation meets the street tracks without a fence, gap or stray island", () => {
  const { start, end } = avenue.sections.at(-1)!;
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const dx = (end[0] - start[0]) / length,
    dz = (end[1] - start[1]) / length;
  for (let u = -3; u <= 3; u += 0.1)
    for (let d = -4; d <= 4; d += 0.5)
      assert.notEqual(
        map.walkFloor(end[0] + dx * u + dz * d, end[1] + dz * u - dx * d, undefined, bodyRadius),
        undefined,
        `${u} ${d}`,
      );
  // Compare the last rail heads of one section with the first of the next.
  const heads = (id: string) => {
    const b = new Batch();
    map.landmarks.find((l) => l.id === id)!.asset!(b, {
      anchor: end as [number, number],
      lots: [],
      water: [],
    });
    const points: number[][] = [];
    for (let i = 0; i < b.positions.length; i += 3) {
      const [x, y, z] = b.positions.slice(i, i + 3);
      const along = (x - end[0]) * dx + (-z - end[1]) * dz;
      if (b.courses[i + 2] === finish.railHead && Math.abs(along) < 0.02) points.push([x, y, z]);
    }
    return points;
  };
  const before = heads("huntington-" + (avenue.sections.length - 1)),
    after = heads("street-track-0");
  assert.ok(before.length && after.length);
  for (const p of before)
    assert.ok(after.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.02));
  for (const [, ...holes] of map.roads)
    for (const ring of holes) {
      let area = 0;
      ring.forEach(([x, z], i) => (area += x * ring.at(i - 1)![1] - z * ring.at(i - 1)![0]));
      assert.ok(Math.abs(area) / 2 >= 4);
    }
});

test("shops on a slope open at their own pavement", () => {
  const shops = map.facades.filter(
    (w) => w.datum !== undefined && w.street && !w.base && (w.shop || w.kind === "commercial"),
  );
  assert.ok(shops.length > 60);
  for (const { id, a, b, datum, top } of shops) {
    const y = grade((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    assert.ok(Math.abs(datum! - y) < 0.3, `${id} ${datum! - y}`);
    assert.ok(top >= 3.19, id);
  }
  // Every threshold steps, but the roof they share stays level.
  const roofs = shops.filter((w) => w.id === "B031094").map((w) => w.datum! + w.top);
  assert.ok(Math.max(...roofs) - Math.min(...roofs) < 0.01);
  for (const { a, b } of shops.filter((w) => w.id === "B031094" && w.a[0] < 849)) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 1; d < 5; d++)
      assert.ok(
        !map.onGrass(
          (a[0] + b[0]) / 2 + (d * (b[1] - a[1])) / length,
          (a[1] + b[1]) / 2 - (d * (b[0] - a[0])) / length,
        ),
      );
  }
});

test("downhill house walls show a basement storey instead of bare foundation", () => {
  let walkouts = 0;
  for (const [{ ring, id }, plan] of map.houses) {
    const [front, , c, d] = ring;
    const u = (c[0] + d[0]) / 2,
      v = (c[1] + d[1]) / 2,
      y = grade(u, v);
    if (grade(...front) - Math.max(grade(...c), grade(...d)) < 3) continue;
    walkouts++;
    const b = new Batch();
    plan.draw(b, false);
    const reach = Math.hypot(c[0] - d[0], c[1] - d[1]) / 2;
    let rooms = 0;
    for (let i = 0; i < b.positions.length; i += 3) {
      const x = b.positions[i],
        z = -b.positions[i + 2];
      const off = Math.abs((x - u) * (d[1] - c[1]) - (z - v) * (d[0] - c[0])) / (2 * reach);
      if (off < 0.2 && b.courses[i + 2] === finish.room && b.positions[i + 1] < y + 1.6) rooms++;
    }
    assert.ok(rooms > 0, id);
  }
  assert.ok(walkouts > 5);
});

test("pavement meets both sides of the Huntington reservation without open shafts", () => {
  const excavated = surfaceTest(map.excavations);
  for (const [i, { start, end, curbs }] of avenue.sections.entries()) {
    // The portal incline is the only shaft along the avenue.
    if (!i) continue;
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const dx = (end[0] - start[0]) / length,
      dz = (end[1] - start[1]) / length;
    const limit = Math.min(...curbs.flatMap((row) => row.slice(1)));
    for (let u = 0.5; u < length; u += 1.5)
      for (const side of [-1, 1])
        for (let d = 4.55; d < limit; d += 0.1) {
          const x = start[0] + dx * u + dz * side * d,
            z = start[1] + dz * u - dx * side * d;
          assert.ok(!excavated(x, z), `${i} ${u} ${side * d}`);
        }
  }
});

test("front walls stay clear of neighbors and deep lots open to the street", () => {
  const homes = map.profile.homes!;
  let walls = 0;
  for (const [{ id, ring }] of map.houses) {
    const { setback, deep } = homes[id];
    if (deep || setback <= 1.55) continue;
    walls++;
    const [a, b] = ring,
      length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / length,
      dz = (b[1] - a[1]) / length;
    for (let u = 0.1; u < length; u += 0.4)
      assert.ok(!map.blocked(a[0] + dx * u + dz * setback, a[1] + dz * u - dx * setback), id);
  }
  assert.ok(walls > 100);
  const stone = map.sites.filter((s) => s.kind === "lotWall");
  assert.ok(stone.length > 40);
  for (const { x, z, angle = 0, radius } of stone) {
    const u = x + (Math.sin(angle) * radius) / 2,
      v = z + (Math.cos(angle) * radius) / 2;
    assert.ok(!map.onRoad(u, v));
    assert.equal(map.walkFloor(u, v), undefined);
  }
  // 17 Parker Hill Avenue sits behind the corner of its neighbor. Its door is on
  // the left, so the way out turns past that corner before it meets the street.
  const [{ ring }] = [...map.houses].find(([lot]) => lot.id === "B031542")!;
  const [a, b] = ring;
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]),
    clear = width - 2;
  const dx = (b[0] - a[0]) / width,
    dz = (b[1] - a[1]) / width;
  assert.ok(homes.B031542.left);
  const route: [number, number][] = [];
  for (let u = 2; u < clear; u += 0.25) route.push([u, 2.8]);
  for (let d = 2.8; d < 18; d += 0.25) route.push([clear, d]);
  for (const [u, d] of route) {
    const [x, z] = [a[0] + dx * u + dz * d, a[1] + dz * u - dx * d];
    const level = map.walkFloor(x, z);
    assert.ok(level !== undefined && !map.contact(x, z, level, bodyRadius), `${u}, ${d}`);
  }
});

test("worn yards spread past a drive while surveyed yards stay free of gravel", () => {
  const { gravel } = map.walkMaterials;
  const yard = (id: string) => {
    const { ring } = [...map.houses].find(([lot]) => lot.id === id)![0];
    const xs = ring.map((p) => p[0]),
      zs = ring.map((p) => p[1]);
    return [Math.min(...xs) - 9, Math.max(...xs) + 9, Math.min(...zs) - 14, Math.max(...zs) + 14];
  };
  const area = (shape: typeof gravel, id: string) => {
    const [l, r, b, t] = yard(id),
      on = surfaceTest(shape);
    let hits = 0;
    for (let x = l; x < r; x += 0.5) for (let z = b; z < t; z += 0.5) if (on(x, z)) hits++;
    return hits / 4;
  };
  // A 2.9 m strip over the same route would cover about 55 square metres.
  assert.ok(area(gravel, "B031542") > 80);
  for (const id of ["B031244", "B030710", "B031355"]) {
    assert.equal(area(gravel, id), 0, id);
    assert.ok(area(map.parking, id) > 8, id);
  }
  assert.equal(area(gravel, "B031237"), 0);
});

test("surveyed paving reaches lots across the hill and fills the lots behind houses", () => {
  const lawn = surfaceTest(map.grass);
  let drives = 0,
    walks = 0;
  const homes = [...map.houses].filter(([lot]) => lot.id.startsWith("B03"));
  for (const [{ ring }] of homes) {
    // Sample a metre outside every wall. Bare ground there is paved.
    let asphalt = 0,
      bare = 0;
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length],
        length = Math.hypot(u - x, v - z);
      for (let t = 0.5; t < length; t++)
        for (const side of [-1, 1]) {
          const a = x + ((u - x) * t + side * (v - z)) / length,
            b = z + ((v - z) * t - side * (u - x)) / length;
          if (contains([[ring]], a, b)) continue;
          if (map.onParking(a, b)) asphalt++;
          else if (!lawn(a, b)) bare++;
        }
    });
    if (asphalt > 5) drives++;
    if (bare > 5) walks++;
  }
  const share = `${drives} drives, ${walks} walks at ${homes.length} homes`;
  assert.ok(drives > homes.length * 0.35 && walks > homes.length * 0.6, share);
  // The lot behind 15 and 17 Parker Hill Avenue.
  const near = (kind: string) =>
    map.sites.filter((s) => s.kind === kind && Math.hypot(s.x - 853, s.z + 3256) < 16).length;
  assert.ok(near("stall") >= 10, `${near("stall")} stalls`);
  assert.ok(near("car") >= 5, `${near("car")} cars`);
});

test("lots off alleys and service roads are paved while plazas and sidewalks stay walkable", () => {
  const near = (kind: string, x: number, z: number, r: number) =>
    map.sites.filter((s) => s.kind === kind && Math.hypot(s.x - x, s.z - z) < r).length;
  // Mapped lots off Arlington Street and Ipswich Street.
  for (const [x, z] of [
    [248, 502],
    [-132, -1158],
  ]) {
    assert.ok(near("stall", x, z, 45) >= 8, `${x}, ${z}: ${near("stall", x, z, 45)} stalls`);
    assert.ok(near("car", x, z, 45) >= 4, `${x}, ${z}: ${near("car", x, z, 45)} cars`);
  }
  // Curb cars leave the entrance of each lot open.
  const mouths = readFileSync("data/lots-paving.txt", "utf8")
    .split("\n")
    .filter((s) => s.startsWith("mouth "));
  assert.ok(mouths.length > 100, `${mouths.length} entrances`);
  for (const row of mouths) {
    const [x, z, half] = row.split(" ").slice(1).map(Number);
    assert.equal(near("car", x, z, half + 1), 0, row);
  }
  // City sidewalks and front doors never fall inside a lot.
  for (const { a, b, entry, tight, rear } of map.walls) {
    if (!entry || tight || rear) continue;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
      x = (a[0] + b[0]) / 2 + (b[1] - a[1]) / length,
      z = (a[1] + b[1]) / 2 - (b[0] - a[0]) / length;
    if (x < 600 || z > -1780) assert.ok(!map.onParking(x, z), [x, z].join());
  }
  for (const [ring] of map.inventory.known) {
    const x = ring.reduce((n, p) => n + p[0], 0) / ring.length,
      z = ring.reduce((n, p) => n + p[1], 0) / ring.length;
    if (contains([[ring]], x, z)) assert.ok(!map.onParking(x, z), [x, z].join());
  }
  const plaza = map.landmarks.find((l) => l.id === "christian-science-plaza")!;
  assert.ok(!map.onParking(plaza.anchor![0], plaza.anchor![1]));
});

test("measured crowns fill yards and woodland without blocking walls, roads or play", () => {
  const measured = map.sites.filter((s) => s.kind === "tree" && s.crown);
  assert.ok(measured.length > 15000);
  assert.ok(measured.filter((s) => s.mapped).length > 1700);
  for (const { x, z, crown, mapped, designed } of measured) {
    assert.ok(!map.onRoad(x, z), [x, z].join());
    assert.ok(!map.blocked(x, z), [x, z].join());
    // Surveyed saplings keep their size. Smaller unsurveyed crowns become shrubs.
    assert.ok(crown!.height < 32 && crown!.radius >= (mapped || designed ? 0.5 : 0.9));
  }
  // Every neighborhood draws on the survey, and guesses stay outside its reach.
  for (const [x, z, r] of [
    [-278, -300, 150],
    [300, -930, 150],
    [100, -1500, 200],
    [500, -300, 200],
    [1330, -2690, 200],
  ]) {
    const near = map.sites.filter((s) => s.kind === "tree" && Math.hypot(s.x - x, s.z - z) < r);
    assert.ok(near.filter((s) => s.crown).length > 0.6 * near.length, [x, z].join());
    assert.ok(
      near.every((s) => s.crown || s.mapped || s.designed || s.garden),
      [x, z].join(),
    );
  }
  // No genus should dominate the way the old random scatter did.
  const forms = new Map<unknown, number>();
  for (const { species } of measured) forms.set(species, (forms.get(species) ?? 0) + 1);
  assert.ok(forms.size >= 14);
  assert.ok(Math.max(...forms.values()) < 0.3 * measured.length);
  // The open-grown elm beside 17 Parker Hill Avenue.
  const elm = measured.find((s) => Math.hypot(s.x - 858.2, s.z + 3222.3) < 3.5)!;
  assert.equal(elm.species!.habit, "vase");
  const { root, tips } = skeleton(elm, 0);
  // A street elm of this size is limbed up. This one branches low over the drive.
  const low = (points: typeof tips) => Math.min(...points.map((t) => t.y));
  assert.ok(low(tips) + 1 < low(skeleton({ ...elm, crown: undefined }, 0).tips));
  assert.ok(Math.abs(Math.max(...tips.map((t) => t.y)) - root.y - elm.crown!.height) < 3);
});

test("the finished city keeps the measured trees and an even woodland understory", () => {
  const rows = (path: string) =>
    readFileSync(new URL(path, import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.split(" "));
  const trees = new Set<string>();
  for (const s of map.sites) if (s.kind === "tree") trees.add(s.x + "," + s.z);
  for (const [path, limit] of [
    ["../data/mission-hill/blocks.txt", 12],
    ["../data/crowns.txt", 24],
  ] as const) {
    // A row with a crown size records a tree the survey measured.
    const measured = rows(path).filter((r) => r[0] === "tree" && r[4]);
    const lost = measured.filter(([, , x, z]) => !trees.has(+x + "," + +z));
    assert.ok(lost.length < limit, path + ": " + lost.length);
  }
  // Woods continue past the old hand-drawn outlines, below the hospital lot
  // and around the summit field, without shrubs packed into strips.
  const shrubs = map.sites.filter((s) => s.kind === "shrub");
  for (const [x, z] of [
    [1430, -2950],
    [1540, -2850],
    [1015, -2680],
  ]) {
    const near = shrubs.filter((s) => Math.hypot(s.x - x, s.z - z) < 22);
    assert.ok(near.length > 12 && near.length < 90, [x, z, near.length].join());
    const crowded = near.filter(
      (s) => near.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 2.6).length > 5,
    );
    assert.ok(crowded.length < 0.1 * near.length, [x, z, crowded.length].join());
  }
});
