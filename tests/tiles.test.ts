import { test } from "node:test";
import assert from "node:assert/strict";
import { coverage, tileCache } from "../src/tiles.ts";
import { SPLAT_BYTES } from "../src/world.ts";

test("nearby tiles stay resident across the load boundary, retire together, and reload on return", () => {
  let casters = 0;
  const buffers = new Set<object>(),
    arrays = new Set<object>();
  function allocate(pool: Set<object>) {
    const resource = {};
    pool.add(resource);
    return resource;
  }
  const gl = {
    createBuffer: () => allocate(buffers),
    createVertexArray: () => allocate(arrays),
    deleteBuffer: (b: object) => assert.ok(buffers.delete(b)),
    deleteVertexArray: (a: object) => assert.ok(arrays.delete(a)),
    bindVertexArray() {},
    bindBuffer() {},
    bufferData() {},
    drawArraysInstanced() {},
    drawArrays(_mode: number, _start: number, n: number) {
      casters += n;
    },
  } as unknown as WebGL2RenderingContext;
  const tile = 42 * 64 + 42; // [0,32] on both axes
  const loads = new Uint16Array(4096);
  const draw = tileCache(
    gl,
    {
      ranges: new Uint32Array(4097),
      plan: new Uint8Array(),
      deck: () => 0,
      detailMesh: () => new Uint8Array(3 * SPLAT_BYTES),
      detail(k: number) {
        loads[k]++;
        return new Uint8Array(k === tile ? SPLAT_BYTES : 0);
      },
    },
    new Uint8Array(),
    () => {},
    () => {},
  );
  function visit(x: number, expected: number) {
    for (let i = 0; i < 32; i++) draw({ x, z: 16, yaw: 0, pitch: 0 }, 1, 1);
    assert.equal(buffers.size, expected);
    assert.equal(arrays.size, expected);
  }
  assert.equal(draw.ready(16, 16), false);
  visit(16, 2);
  assert.equal(draw.ready(16, 16, true), true);
  assert.equal(casters, 1);
  draw.solidCasters(16, 16);
  assert.equal(casters, 4);
  assert.equal(draw.ready(640, 640), false);
  visit(-67, 2);
  visit(16, 2);
  assert.equal(loads[tile], 1);
  visit(-78, 0);
  visit(16, 2);
  assert.equal(loads[tile], 2);
  assert.equal(loads[tile + 1], 1);
});

test("tile transitions ease through both ranges before eviction", () => {
  for (const [start, end] of [
    [36, 60],
    [98, 154],
  ]) {
    assert.equal(coverage(start - 1, start, end), 1);
    assert.equal(coverage((start + end) / 2, start, end), 0.5);
    assert.equal(coverage(end + 1, start, end), 0);
  }
});

test("loaded street and close geometry partition coverage without a gap", () => {
  const tile = 42 * 64 + 42;
  const ranges = new Uint32Array(4097);
  ranges.fill(1, tile + 1);
  const intervals: number[][] = [];
  let current: number[] = [];
  const gl = {
    createBuffer: () => ({}),
    createVertexArray: () => ({}),
    bindVertexArray() {},
    bindBuffer() {},
    bufferData() {},
    drawArraysInstanced() {
      intervals.push(current);
    },
  } as unknown as WebGL2RenderingContext;
  const bytes = new Uint8Array(SPLAT_BYTES);
  const map = {
    ranges,
    plan: new Uint8Array(),
    deck: () => 0,
    detailMesh: () => new Uint8Array(3 * SPLAT_BYTES),
    detail: (k: number) => (k === tile ? bytes : new Uint8Array()),
  };
  const draw = tileCache(
    gl,
    map,
    bytes,
    () => {},
    (a, b, mesh) => {
      current = [a, b, mesh ?? 0];
    },
  );
  const camera = { x: -48, z: 0, yaw: Math.PI / 2, pitch: 0 };
  for (let i = 0; i < 36; i++) draw(camera, 1, 1, 0);
  intervals.length = 0;
  draw(camera, 1, 1, 300);
  assert.deepEqual(intervals, [
    [0.5, 1, 0],
    [0, 0.5, 0.5],
  ]);
});
