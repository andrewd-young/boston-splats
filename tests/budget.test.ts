import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { SPLAT_BYTES, generateWorld } from "../src/world.ts";
import { partition, drawVisible } from "../src/visibility.ts";
import { Timeline } from "../src/timeline.ts";

const wasm = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const { points } = await generateWorld(new Uint8Array(wasm));
const groups = partition(points);
const camera = { x: 0, z: -19, yaw: 0, pitch: 0.175 };

test("Copley fits the WebAssembly memory budget", () => {
  assert.ok(points.byteLength / SPLAT_BYTES > 1_000_000);
  assert.ok(points.buffer.byteLength < 45 * 1024 ** 2);
});

for (const year of [1895, 2025]) {
  test(`initial view culls hidden splats in ${year}`, () => {
    let submitted = 0;
    drawVisible(groups, camera, 1440 / 900, new Timeline(year), (first, length) => {
      assert.ok(first >= 0 && first + length <= points.byteLength / SPLAT_BYTES);
      submitted += length;
    });
    assert.ok(submitted > 100_000 && submitted < points.byteLength / SPLAT_BYTES);
  });
}

test("surface normals survive the Rust to WebGL vertex layout", () => {
  const bytes = new Int8Array(points.buffer, points.byteOffset, points.byteLength);
  const categories = new Set<number>();
  let maxError = 0;
  for (let i = 24; i < bytes.length; i += SPLAT_BYTES) {
    const type = bytes[i + 3];
    categories.add(type);
    if (type === 0) continue;
    const squared = bytes[i] ** 2 + bytes[i + 1] ** 2 + bytes[i + 2] ** 2;
    maxError = Math.max(maxError, Math.abs(squared / 127 ** 2 - 1));
  }
  assert.deepEqual(categories, new Set([0, 1, 2, 3]));
  assert.ok(maxError < 0.015);
});
