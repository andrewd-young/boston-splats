import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { FACADE, SPLAT_BYTES, generateWorld } from "../src/world.ts";
import { FACADE_RANGE, partition, drawVisible } from "../src/visibility.ts";

const wasm = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const { points, incident, lamps } = await generateWorld(new Uint8Array(wasm));
const groups = partition(points);
const views = {
  square: { x: 0, z: -19, yaw: 0, pitch: 0.175 },
  fountain: { x: -31, z: 45, pitch: -0.08, yaw: -0.54 },
  street: { x: -66, z: -40, yaw: -0.19, pitch: 0.1 },
};

test("Copley fits the WebAssembly memory budget", () => {
  assert.ok(points.byteLength / SPLAT_BYTES > 1_000_000);
  assert.ok(points.buffer.byteLength <= 128 * 1024 ** 2);
});

test("lamp bake supplies both terrain and individual surface samples", () => {
  assert.equal(incident.length, points.length / SPLAT_BYTES);
  assert.equal(lamps.length, 2048 * 2048 * 2);
  const receivers = new Set<number>();
  for (let i = 0; i < incident.length; i++) {
    if (incident[i]) receivers.add(points[i * SPLAT_BYTES + 23] & ~FACADE);
  }
  for (const kind of [1, 2, 4]) assert.ok(receivers.has(kind));
});

for (const [name, camera] of Object.entries(views)) {
  for (const assembling of [true, false]) {
    test(`${name} view culls hidden splats (assembling = ${assembling})`, () => {
      let submitted = 0;
      drawVisible(groups, camera, 1440 / 900, assembling, (first, length) => {
        assert.ok(first >= 0 && first + length <= points.byteLength / SPLAT_BYTES);
        submitted += length;
      });
      assert.ok(submitted > 100_000 && submitted < points.byteLength / SPLAT_BYTES);
    });
  }
}
test("surface normals survive the Rust to WebGL vertex layout", () => {
  const bytes = new Int8Array(points.buffer, points.byteOffset, points.byteLength);
  const categories = new Set<number>();
  let maxError = 0;
  for (let i = 20; i < bytes.length; i += SPLAT_BYTES) {
    const type = bytes[i + 3] & ~FACADE;
    if (bytes[i + 3] & FACADE) assert.ok(type === 1 || type === 3);
    categories.add(type);
    if (type === 0) continue;
    const squared = bytes[i] ** 2 + bytes[i + 1] ** 2 + bytes[i + 2] ** 2;
    maxError = Math.max(maxError, Math.abs(squared / 127 ** 2 - 1));
  }
  assert.deepEqual(categories, new Set([0, 1, 2, 3, 4, 5, 6, 7]));
  assert.ok(maxError < 0.015);
});

test("only lawn batches follow the lighting pass cutoff", () => {
  const first = groups.findIndex((group) => group.lawn);
  assert.ok(first > 0);
  assert.ok(groups.slice(first).every((group) => group.lawn));
});

test("only nearby wall batches split, with no skipped or duplicated ranges", () => {
  const sample = new Uint8Array(SPLAT_BYTES);
  sample[23] = FACADE | 1;
  const [wall] = partition(sample);
  const batches = [false, true, true, false].map((facade, i) => ({
    ...wall,
    facade,
    i,
    end: i + 1,
    y: 1.8,
    z: 40,
  }));
  function draws(z: number) {
    const calls: number[][] = [];
    drawVisible(batches, { x: 0, z, yaw: 0, pitch: 0 }, 1, false, (...args) => calls.push(args));
    return calls;
  }
  assert.deepEqual(draws(40 - FACADE_RANGE - 1), [[0, 4, 1]]);
  assert.deepEqual(draws(40 - FACADE_RANGE + 1), [
    [0, 1, 1],
    [1, 2, 9],
    [3, 1, 1],
  ]);
  // A long wall starts refining when its nearest end comes within range.
  batches[1].halfZ = 2;
  assert.deepEqual(draws(40 - FACADE_RANGE - 1), [
    [0, 1, 1],
    [1, 1, 9],
    [2, 2, 1],
  ]);
});
