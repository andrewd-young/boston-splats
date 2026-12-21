import assert from "node:assert/strict";
import { test } from "node:test";
import { windField } from "../src/render/wind.ts";

test("gusts repeat deterministically and remain continuous across tile boundaries", () => {
  const n = 512;
  const field = windField(n);
  assert.deepEqual(field, windField(n));
  let short = 0,
    long = 0,
    seam = 0;
  for (let y = 0; y < n; y++) {
    const row = (x: number) => field[2 * (y * n + x)];
    short += Math.abs(row(1) - row(0));
    seam += Math.abs(row(n - 1) - row(0));
    long += Math.abs(row(n / 2) - row(0));
  }
  assert.ok(long > n * 10);
  assert.ok(short < long * 0.4 && seam < long * 0.4);
});
