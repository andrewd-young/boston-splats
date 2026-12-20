import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { test } from "node:test";
import { FACADE, SPLAT_BYTES, generateWorld } from "../src/world.ts";
import { FACADE_RANGE, partition, drawVisible } from "../src/visibility.ts";

const wasm = await readFile("target/wasm32-unknown-unknown/release/boston_unbuilt.wasm");
const { points, incident, lamps, squareMeshes } = await generateWorld(new Uint8Array(wasm));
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
    if (incident[i]) receivers.add(points[i * SPLAT_BYTES + 23] & 7);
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
    const type = bytes[i + 3] & 7;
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

test("Copley cars pair each replay body with a solid shell and retain splat wheels", () => {
  const cars = new Set<number>();
  for (const mesh of squareMeshes()) {
    const view = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
    let low = Infinity,
      high = -Infinity,
      glass = false;
    for (let i = 0; i < mesh.length; i += SPLAT_BYTES) {
      const finish = mesh[i + 23];
      if (finish !== 16 && finish !== 17) continue;
      const z = view.getFloat32(i + 8, true);
      low = Math.min(z, low);
      high = Math.max(z, high);
      glass ||= finish === 17;
      const normal = [20, 21, 22].map((k) => view.getInt8(i + k));
      assert.ok(Math.abs(Math.hypot(...normal) - 127) < 1);
    }
    if (!glass) continue;
    assert.ok(high - low > 4 && high - low < 4.7);
    cars.add(Math.round((low + high) / 2));
  }
  assert.deepEqual(cars, new Set([-28, -20, -4, 4, 29, 48]));
  const view = new DataView(points.buffer, points.byteOffset, points.byteLength);
  const glass = new Set<number>(),
    wheels = new Set<number>();
  for (let i = 0; i < points.length; i += SPLAT_BYTES) {
    if (Math.abs(view.getFloat32(i, true) + 59.35) > 1.1) continue;
    const z = view.getFloat32(i + 8, true);
    for (const center of cars) {
      if (Math.abs(center - z) > 2.34) continue;
      if (points[i + 23] === 21) glass.add(center);
      if (points[i + 23] === 0 && view.getUint32(i + 16) >>> 8 === 0x16171b) wheels.add(center);
    }
  }
  assert.deepEqual(glass, cars);
  assert.deepEqual(wheels, cars);
});

test("all twelve Copley benches have solid slats and tagged replay samples", () => {
  const wood = (bytes: Uint8Array, i: number) =>
    bytes[i + 16] === 0xa9 && bytes[i + 17] === 0x72 && bytes[i + 18] === 0x3f;
  let benches = 0;
  for (const mesh of squareMeshes()) {
    for (let i = 0; i < mesh.length; i += SPLAT_BYTES) {
      if (!wood(mesh, i)) continue;
      assert.equal(mesh[i + 23], 0);
      benches++;
      break;
    }
  }
  assert.equal(benches, 12);
  let replay = 0;
  for (let i = 0; i < points.length; i += SPLAT_BYTES) {
    if (!wood(points, i)) continue;
    assert.equal(points[i + 23], 17);
    replay++;
  }
  assert.ok(replay > 5000);
  assert.ok(points.buffer.byteLength <= 128 * 1024 ** 2);
});
