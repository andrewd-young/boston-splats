import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { generateWorld } from "../src/world.ts";
import { partition, drawVisible } from "../src/visibility.ts";
import { Timeline } from "../src/timeline.ts";

const wasm = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const { points } = await generateWorld(new Uint8Array(wasm));
const groups = partition(points);
const camera = { x: 0, z: -19, yaw: 0, pitch: 0.175 };

test("Copley fits the WebAssembly memory budget", () => {
  assert.ok(points.byteLength / 24 > 1_000_000);
  assert.ok(points.buffer.byteLength < 45 * 1024 ** 2);
});

for (const year of [1895, 2025]) {
  test(`initial view culls hidden splats in ${year}`, () => {
    let submitted = 0;
    drawVisible(groups, camera, 1440 / 900, new Timeline(year), (first, length) => {
      assert.ok(first >= 0 && first + length <= points.byteLength / 24);
      submitted += length;
    });
    assert.ok(submitted > 100_000 && submitted < points.byteLength / 24);
  });
}
