import { test } from "node:test";
import assert from "node:assert/strict";
import type { MultiPolygon } from "polygon-clipping";
import { contains, type Site } from "../src/generation/geography.ts";
import { populateParks } from "../src/generation/parks.ts";

test("unnamed lawns seed trees and edge seating while respecting holes and exclusions", () => {
  const lawn: MultiPolygon = [
    [
      [
        [0, 0],
        [85, 0],
        [78, 86],
        [0, 70],
        [0, 0],
      ],
      [
        [30, 30],
        [30, 60],
        [65, 60],
        [65, 30],
        [30, 30],
      ],
    ],
  ];
  function generate(parks: MultiPolygon = lawn, accessible = true) {
    const existing: Site = { kind: "tree", x: 21, z: 18, radius: 3 };
    const sites = [existing];
    populateParks(
      lawn,
      sites,
      (x) => x > 9,
      (x, z) => accessible && !contains(lawn, x, z),
      parks,
    );
    return sites.slice(1);
  }
  for (const result of [generate([]), generate(lawn, false)])
    assert.ok(result.every((s) => s.kind === "tree"));
  const sites = generate();
  assert.deepEqual(generate(), sites);
  for (const kind of ["tree", "bench", "planter"]) assert.ok(sites.some((s) => s.kind === kind));
  for (const { x, z, kind } of sites) {
    assert.ok(x > 9 && contains(lawn, x, z));
    if (kind === "tree") assert.ok(Math.hypot(x - 21, z - 18) >= 7.8);
  }
});
