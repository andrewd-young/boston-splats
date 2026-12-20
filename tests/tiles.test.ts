import { test } from "node:test";
import assert from "node:assert/strict";
import { tileCache } from "../src/tiles.ts";
import { SPLAT_BYTES } from "../src/world.ts";

test("nearby tiles stay resident across the load boundary, retire together, and reload on return", () => {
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
  } as unknown as WebGL2RenderingContext;
  const tile = 21 * 32 + 21; // [0,32] on both axes
  const loads = new Uint16Array(1024);
  const draw = tileCache(
    gl,
    {
      ranges: new Uint32Array(1025),
      plan: new Uint8Array(),
      deck: () => 0,
      detail(k: number) {
        loads[k]++;
        return new Uint8Array(k === tile ? SPLAT_BYTES : 0);
      },
    },
    new Uint8Array(),
    () => {},
  );
  function visit(x: number, expected: number) {
    for (let i = 0; i < 32; i++) draw({ x, z: 16, yaw: 0, pitch: 0 }, 1, false);
    assert.equal(buffers.size, expected);
    assert.equal(arrays.size, expected);
  }
  visit(16, 1);
  visit(-45, 1);
  visit(16, 1);
  assert.equal(loads[tile], 1);
  visit(-54, 0);
  visit(16, 1);
  assert.equal(loads[tile], 2);
  assert.equal(loads[tile + 1], 1);
});
