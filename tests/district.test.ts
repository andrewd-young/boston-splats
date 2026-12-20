import { backBay } from "../src/travel.ts";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { SPLAT_BYTES, generateWorld } from "../src/world.ts";

const bytes = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const { map, edges, points, lamps, incident } = await generateWorld(new Uint8Array(bytes), true);
if (!map) throw Error("Missing district");
const { ranges, deck, detail, plan } = map;

test("the complete district has ordered buffer ranges and fits the memory guardrail", () => {
  assert.equal(ranges.length, 1025);
  assert.equal(ranges[0], 0);
  assert.ok(ranges.every((end, i) => i === 0 || ranges[i - 1] <= end));
  assert.ok(ranges[1024] > 1_000_000 && ranges[1024] < points.length / SPLAT_BYTES);
  assert.ok(points.buffer.byteLength <= 128 * 1024 ** 2);
  assert.equal(incident.length, points.length / SPLAT_BYTES);
  assert.ok(incident.some((v) => v > 0));
  assert.equal(lamps.length, 2048 * 2048 * 2);
});

test("Dartmouth leads from Boylston across Storrow to the lagoon and the Charles", () => {
  const at = (x: number, z: number, channel: number) =>
    edges[4 * (Math.floor((x + 672) * 2) + 2048 * Math.floor((z + 672) * 2)) + channel] > 127;
  for (const x of [-33, -81, -129, -149, -197, -244]) assert.ok(at(x, -20, 0));
  assert.ok(at(-143, -42, 1) && !at(-139, -42, 1));
  assert.ok(at(-18.5, 29, 2));
  assert.ok(at(-310, -88, 2) && !at(-324, -88, 2) && at(-380, -88, 2));
  assert.equal(deck(-277.63, -16.04), 0);
  assert.ok(deck(-277.7, -5) > 1.8);
  assert.ok(deck(-286, 5) > 3.5 && deck(-295.3, -17.15) < 0.1);
  assert.ok(deck(-310, -87.26) > 0 && deck(-349, -88) > 0);
  assert.ok(deck(-378, -472) > 4 && deck(-378, -455) < 0);
});

test("all detailed tiles reuse one allocation and regenerate deterministically", () => {
  const first = detail(22 * 32 + 21).slice();
  assert.ok(first.byteLength > 0);
  let total = 0;
  for (let i = 0; i < 1024; i++) {
    const tile = detail(i);
    assert.equal(tile.buffer, points.buffer);
    assert.equal(tile.byteLength % SPLAT_BYTES, 0);
    total += tile.byteLength / SPLAT_BYTES;
  }
  assert.ok(total > points.byteLength / SPLAT_BYTES);
  assert.deepEqual(detail(22 * 32 + 21), first);
  assert.equal(detail(1024).length, 0);
});

test("roof obstacles leave the Dartmouth route and every preset accessible", () => {
  const at = (x: number, z: number) => plan[Math.floor(x + 672) + 1024 * Math.floor(z + 672)];
  assert.equal(plan.length, 1024 ** 2);
  for (let x = 0; x >= -277; x--) assert.ok(at(x, -20) < 5);
  assert.ok(at(-10, -47) >= 5);
  for (const [, x, z] of backBay) {
    assert.ok(at(x, z) < 5 && deck(x, z) >= 0);
  }
});
