import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { frontage } from "../src/buildings/frontage.ts";
import { inventoryTrees } from "../src/generation/trees.ts";
import { skeleton } from "../src/vegetation/skeleton.ts";
import { mappedFurniture } from "../src/generation/sites.ts";
import { baysFor, floorCount } from "../src/generation/forecourt.ts";
import { contains, grade, type Wall, type Site } from "../src/generation/geography.ts";
import { identifyBuildings } from "../src/generation/identity.ts";
import { Batch, finish } from "../src/render/geometry.ts";
import { Instances } from "../src/render/model.ts";
import { map } from "./city.ts";

function wall(id: string): Wall {
  return { id, kind: "brick", a: [0, 0], b: [10, 0], base: 0, top: 16, street: true };
}

test("parcel evidence stays with a whole building and leaves unknown and custom fronts alone", () => {
  const walls = [wall("a"), { ...wall("a"), rear: true }, wall("b"), wall("c")];
  walls[3].style = { ...map.profile.frontage, draw() {} };
  identifyBuildings(walls, "a F home early brick\nc M office later stone");
  assert.ok(walls[0].identity);
  assert.equal(walls[0].identity, walls[1].identity);
  assert.equal(walls[0].identity.mansard, false);
  assert.equal(walls[2].identity, undefined);
  assert.equal(walls[3].identity, undefined);
});

test("roof evidence wins over the local probability and room usage survives both detail levels", () => {
  function build(roof: string, chance: number, near: boolean, use: string) {
    const w = wall("house");
    identifyBuildings([w], "house " + roof + " " + use + " early brick");
    const b = new Batch();
    frontage(
      b,
      w,
      {
        ...map.profile.frontage,
        floorHeight: 4,
        rowhouse: { mansardChance: chance, copper: 0x48776a, stone: 0xa58269 },
      },
      near ? new Instances() : undefined,
    );
    const rooms = [];
    for (let i = 0; i < b.courses.length; i += 12) {
      if (b.courses[i + 2] !== finish.room) continue;
      rooms.push([
        b.courses[i],
        Math.round(1000 * (b.positions[i + 1] - grade(b.positions[i], -b.positions[i + 2]))),
      ]);
    }
    return rooms;
  }
  for (const use of ["home", "office"]) {
    const flat = build("F", 1, true, use);
    assert.ok(flat.length > 4);
    assert.ok(flat.every(([u]) => Math.floor(u / 512) === (use === "home" ? 1 : 2)));
    assert.deepEqual(flat, build("F", 0, false, use));
    assert.deepEqual(flat, build("-", 0, true, use));
    assert.notDeepEqual(flat, build("M", 0, true, use));
    assert.deepEqual(build("M", 0, true, use), build("-", 1, true, use));
  }
});

test("the combined city resolves identities across both districts", () => {
  const ids = new Set(map.facades.filter((w) => w.identity).map((w) => w.id));
  assert.ok(ids.size > 1500);
  for (const prefix of ["B", "NW", "Fens"])
    assert.ok(
      [...ids].some((id) => id.startsWith(prefix)),
      prefix,
    );
});

test("mapped door uses the same bay as the walk, with height and clearance fallbacks", () => {
  const style = { ...map.profile.frontage, bayWidth: 3, floorHeight: 4 };
  const w = wall("lot"),
    other = {
      ...wall("lot"),
      entry: true,
      a: [0, 8] as [number, number],
      b: [10, 8] as [number, number],
    };
  const records = [["building", "lot", "5", "141", "5", "0"]];
  identifyBuildings([w, other], "", records, () => true);
  assert.equal(w.identity?.number, 141);
  assert.equal(other.entry, false);
  assert.equal(w.entryAt, 0.5);
  assert.equal(baysFor(w, style, 10).entry, 1);
  assert.equal(floorCount(w, style), 5);
  assert.equal(floorCount({ ...w, top: 12 }, style), 3);
  const blocked = { ...wall("lot"), entry: true };
  identifyBuildings([blocked], "", records, () => false);
  assert.equal(blocked.entryAt, undefined);
  assert.equal(blocked.entry, true);
});

test("inventory distinguishes crown form, trunk diameter and vacant planting sites", () => {
  const site = (x: number): Site => ({ x, z: 1, kind: "tree", radius: 3 });
  const elm = site(0),
    pear = site(0),
    empty = site(1);
  const vacant = inventoryTrees(
    [elm, empty],
    [
      ["tree", "0", "1", "elm", "12"],
      ["tree", "1", "1", "empty", "0"],
    ],
  );
  inventoryTrees([pear], [["tree", "0", "1", "pear", "8"]]);
  assert.equal(vacant.has(empty), true);
  assert.equal(vacant.has(elm), false);
  assert.equal(elm.trunkRadius, 12 * 0.0127);
  assert.equal(skeleton(elm, 0).habit, "vase");
  assert.equal(skeleton(pear, 0).habit, "column");
  assert.ok(skeleton(elm, 0).fork.y > skeleton(pear, 0).fork.y);
  assert.equal(skeleton({ ...elm, stripWidth: 2 }, 0).habit, "fastigiate");
  assert.ok(map.sites.filter((s) => s.species).length > 1000);
});

test("mapped fixtures replace inferred sites and defer to authored ones", () => {
  const site = (kind: string, x: number, z: number): Site => ({ kind, x, z, radius: 0 });
  const authored = site("globe", 12, 1),
    lantern = site("lamp", 60, 1),
    tree = site("tree", 80, 2),
    distant = site("lamp", 100, 1);
  const sites = [authored, lantern, tree, distant];
  // A road runs along z < 0. Its mapped edge is approximate.
  const onRoad = (_: number, z: number) => z < 0;
  mappedFurniture(
    sites,
    [
      ["fixture", "12", "2", "globe"],
      ["fixture", "32", "1", "hydrant"],
      ["fixture", "32", "2", "hydrant"],
      ["fixture", "50", "-0.8", "rack"],
      ["fixture", "54", "-4", "bin"],
      ["fixture", "66", "1", "globe"],
      ["fixture", "80", "3", "bench"],
      ["fixture", "140", "90", "globe"],
    ],
    [],
    (x, z) => !onRoad(x, z),
    () => false,
    onRoad,
    () => false,
    new Set([lantern, tree, distant]),
    [],
  );
  assert.deepEqual(
    sites.map((s) => [s.kind, Math.round(s.x), s.surveyed ? "moved" : s.z]),
    [
      ["globe", 12, 1],
      ["lamp", 100, 1],
      ["hydrant", 32, 1],
      ["rack", 50, "moved"],
      ["lamp", 66, 1],
      ["bench", 80, 3],
      ["globe", 140, 90],
    ],
  );
  const rack = sites.find((s) => s.kind === "rack")!;
  assert.deepEqual(rack.surveyed, [50, -0.8]);
  assert.ok(rack.z >= 0.45 && rack.z < 0.8);
});

test("the city keeps most reachable survey fixtures close to their source", () => {
  const rows = readFileSync("data/details.txt", "utf8").split("\n");
  const surveyed = rows.map((r) => r.split(" ")).filter(([kind]) => kind === "fixture");
  const placed = map.sites.filter((s) => s.mapped && s.kind !== "tree");
  assert.ok(placed.length > surveyed.length / 2, placed.length + " of " + surveyed.length);
  for (const kind of ["bench", "bin", "globe", "hydrant", "rack"])
    assert.ok(placed.some((s) => s.kind === kind));
  for (const { x, z, kind, angle = 0, surveyed: from = [x, z] } of placed) {
    const at = [kind, x, z].join();
    assert.ok(Math.hypot(x - from[0], z - from[1]) < 1.6, at);
    assert.ok(!map.onRoad(x, z) && !map.inWater(x, z) && !map.blocked(x, z), at);
    if (kind !== "bench") continue;
    // A seat beside a walk never turns its back on it.
    const ahead = (d: number) =>
      map.onPath(x + d * Math.cos(angle), z - d * Math.sin(angle)) ||
      contains(map.plazas, x + d * Math.cos(angle), z - d * Math.sin(angle));
    const behind = map.floor(x - 1.55 * Math.cos(angle), z + 1.55 * Math.sin(angle));
    if (behind !== undefined && ahead(-1.55)) assert.ok([1.55, 2.25, 3.5, 5, 7].some(ahead), at);
  }
  const cars = map.sites.filter((s) => s.kind === "car");
  for (const { kind, x, z } of placed)
    if (kind === "hydrant") assert.ok(cars.every((c) => Math.hypot(c.x - x, c.z - z) > 5));
});

test("Commonwealth Avenue keeps its surveyed curbs on both sides of the Mall", () => {
  // Median curb positions from the City of Boston curb lines.
  for (const [middle, inner, outer] of [
    [-258.5, -263.8, -253.2],
    [-299.3, -304.6, -294],
  ]) {
    const edge = (z: number, step: number) => {
      let x = middle;
      while (map.onRoad(x, z) && Math.abs(x - middle) < 9) x += step;
      return x;
    };
    const near: number[] = [],
      far: number[] = [];
    for (let z = -900; z < 480; z += 8) {
      const [a, b] = [edge(z, -0.1), edge(z, 0.1)];
      // Skip the junctions, where the cross street carries on.
      if (middle - a >= 9 || b - middle >= 9) continue;
      near.push(a);
      far.push(b);
    }
    const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
    assert.ok(near.length > 100);
    assert.ok(Math.abs(median(near) - inner) < 0.3, String(median(near)));
    assert.ok(Math.abs(median(far) - outer) < 0.3, String(median(far)));
  }
});
