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
