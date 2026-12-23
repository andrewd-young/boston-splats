import { Vector3 } from "three";
import { Batch } from "../src/render/geometry.ts";
import { trunkMesh } from "../src/vegetation/wood.ts";
import { courtyardTrees, treeHabit } from "../src/generation/trees.ts";
import { skeleton } from "../src/vegetation/skeleton.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { pit } from "../src/vegetation/planting.ts";

test("curbside beds leave the road and curb clear on both axes", () => {
  const roads: [number, number][][][] = [
    [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
        [0, 0],
      ],
    ],
  ];
  assert.ok(pit(-0.6, 3, roads).r < 0.4);
  assert.ok(pit(10.6, 4, roads).l > -0.4);
  assert.ok(pit(2, -0.6, roads).t < 0.4);
  assert.ok(pit(2, 10.6, roads).b > -0.4);
});

test("five crown forms retain their branch tips on reload and respect directional clearance", () => {
  const habits = new Set<string>();
  for (let x = 0; x < 100; x++) {
    const site = { kind: "tree" as const, x, z: 4, radius: 2, crownSpace: Array(16).fill(2) };
    const tree = skeleton(site, 0);
    habits.add(tree.habit);
    assert.deepEqual(tree.tips, skeleton(site, 0).tips);
    for (const tip of tree.tips)
      assert.ok(
        Math.hypot(tip.x - tree.fork.x, tip.z - tree.fork.z) <=
          Math.max(0.35, 2 - tree.spread * 0.44) + 1e-6,
      );
  }
  assert.deepEqual(habits, new Set(["round", "oval", "column", "vase", "fastigiate"]));
});

test("fastigiate trees taper above a clear trunk and keep their height on reload", () => {
  for (let x = 0; x < 24; x++) {
    const site = { kind: "tree", radius: 3, habit: "fastigiate" as const, x, z: 20 };
    const { tips, fork, habit } = skeleton(site, 0);
    assert.equal(habit, "fastigiate");
    assert.deepEqual(tips, skeleton(site, 0).tips);
    const reach = tips.map((t) => Math.hypot(t.x - fork.x, t.z - fork.z));
    assert.ok(tips.at(-1)!.y - fork.y > 8 * Math.max(...reach));
    assert.ok(reach.at(-1)! < reach[4] * 0.6);
    assert.ok(tips.every((t, i) => i === 0 || t.y > tips[i - 1].y));
  }
});

test("street runs share a form, while narrow strips, gardens and decks override the mix", () => {
  const mix = { street: ["fastigiate", "oval"], lawn: ["round"] } as const;
  const tree = { kind: "tree", x: 3, z: 4, radius: 3, treeRun: 0 };
  assert.equal(treeHabit(tree, mix), "fastigiate");
  assert.equal(treeHabit({ ...tree, x: 16 }, mix), "fastigiate");
  assert.equal(treeHabit({ ...tree, treeRun: -1 }, mix), "oval");
  assert.equal(treeHabit({ ...tree, lawn: true }, mix), "round");
  assert.equal(treeHabit({ ...tree, stripWidth: 2.6, lawn: true }, mix), "fastigiate");
  assert.equal(treeHabit({ ...tree, garden: true }, mix), "round");
  assert.notEqual(treeHabit(tree, mix, true), "fastigiate");
});

test("court trees leave entry walls and narrow passages open", () => {
  const mix = { street: ["oval"], lawn: ["vase"], courtSpacing: 9 } as const;
  const wall = {
    kind: "brick",
    id: "hall",
    street: false,
    top: 12,
    base: 0,
    a: [0, 0] as [number, number],
    b: [10, 0] as [number, number],
  };
  const positions: number[] = [];
  courtyardTrees(
    [wall, { ...wall, entry: true, a: [10, 0], b: [20, 0] }, { ...wall, a: [20, 0], b: [30, 0] }],
    () => mix,
    (x, z) => x < 20 || z > -6,
    ({ x }, spacing) => {
      assert.equal(spacing, 9);
      positions.push(x);
      return true;
    },
  );
  assert.deepEqual(positions, [5]);
});

test("bent trunks meet edge for edge at the knee and fork across diameter thresholds", () => {
  for (const radius of [0.065, 0.09, 0.12, 0.2, 0.54]) {
    const batch = new Batch();
    trunkMesh(
      batch,
      new Vector3(0, 0, 0),
      new Vector3(-0.1, 1, 0.15),
      new Vector3(-0.15, 2.6, 0.3),
      new Vector3(0.4, 6, 0.2),
      radius,
    );
    const vertices = batch.positions;
    const band = vertices.length / 3;
    assert.ok(band >= 5 * 12);
    for (let i = 0; i < vertices.length; i += 12) {
      const local = i % band;
      const next = i - local + ((local + 12) % band);
      const at = (k: number) => vertices.slice(k, k + 3);
      assert.deepEqual(at(i + 3), at(next));
      assert.deepEqual(at(i + 6), at(next + 9));
      if (i < 2 * band) {
        assert.deepEqual(at(i + 9), at(i + band));
        assert.deepEqual(at(i + 6), at(i + band + 3));
      }
    }
  }
});
