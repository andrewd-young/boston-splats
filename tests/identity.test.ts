import assert from "node:assert/strict";
import { test } from "node:test";
import { frontage } from "../src/buildings/frontage.ts";
import { inventoryTrees } from "../src/generation/trees.ts";
import { skeleton } from "../src/vegetation/skeleton.ts";
import { mappedFurniture } from "../src/generation/sites.ts";
import { baysFor, floorCount } from "../src/generation/forecourt.ts";
import { grade, type Wall, type Site } from "../src/generation/geography.ts";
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

test("mapped fixtures keep their coordinates, reject duplicates and defer to authored sites", () => {
  const sites: Site[] = [{ kind: "lamp", x: 12, z: 1, radius: 0 }];
  const rows = [
    ["fixture", "12", "2", "globe"],
    ["fixture", "32", "1", "hydrant"],
    ["fixture", "32", "2", "hydrant"],
    ["fixture", "50", "1", "rack"],
  ];
  mappedFurniture(
    sites,
    rows,
    [],
    () => true,
    () => true,
    () => true,
    () => false,
    (x) => x === 50,
    [],
  );
  assert.deepEqual(
    sites.map((s) => [s.kind, s.x, s.z]),
    [
      ["lamp", 12, 1],
      ["hydrant", 32, 1],
    ],
  );
  assert.ok(sites[1].mapped);
  for (const kind of ["bench", "bin", "globe", "hydrant", "rack"])
    assert.ok(map.sites.some((s) => s.mapped && s.kind === kind));
});
