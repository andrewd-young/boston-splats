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

test("four crown forms retain their branch tips on reload and respect directional clearance", () => {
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
  assert.deepEqual(habits, new Set(["round", "oval", "column", "vase"]));
});
