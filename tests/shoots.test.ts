import assert from "node:assert/strict";
import { test } from "node:test";
import {
  forks,
  keptShoots,
  merge,
  shootSlot,
  shootsPerFork,
  shootsPerTree,
} from "../src/vegetation/shoots.ts";

test("distant crowns drop shoots evenly instead of losing whole branches", () => {
  const order = Array.from({ length: shootsPerTree }, (_, i) => shootSlot(i));
  assert.equal(new Set(order).size, shootsPerTree);
  assert.equal(keptShoots(0), shootsPerTree);
  assert.equal(keptShoots(merge[0]), shootsPerTree);
  let previous = shootsPerTree;
  for (let d = 0; d < 100; d++) {
    const kept = keptShoots(d);
    assert.ok(kept <= previous);
    previous = kept;
  }
  assert.ok(previous > shootsPerTree / 2 && previous < shootsPerTree * 0.6);
  // Every fork keeps two to four of its six shoots at the far end.
  const perFork = new Map<number, number>();
  order.forEach((slot, i) => {
    const fork = Math.floor(i / shootsPerFork);
    if (slot < previous) perFork.set(fork, (perFork.get(fork) ?? 0) + 1);
  });
  assert.equal(perFork.size, shootsPerTree / shootsPerFork);
  assert.equal(perFork.size % forks, 0);
  for (const n of perFork.values()) assert.ok(n >= 2 && n <= 4);
});
