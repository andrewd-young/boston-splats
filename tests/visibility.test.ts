import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { groundCells } from "../src/terrain/groundCells.ts";
import { reflectionBounds } from "../src/terrain/reflectionBounds.ts";

test("ground cells share vertices and keep each face and long crossing intact", () => {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [-2, 0, -5, 2, 0, -5, 1, 1, -6, 600, 0, -5, 603, 0, -5, 601, 1, -6],
      3,
    ),
  );
  geo.setIndex([0, 1, 2, 3, 4, 5, 1, 3, 4, 2, 1, 0]);
  geo.computeVertexNormals();
  const source = new T.Mesh(geo);
  source.castShadow = source.receiveShadow = true;
  const group = groundCells(source);
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  const f = new T.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  assert.equal(group.children.length, 3);
  const submitted = [];
  for (const m of group.children) {
    assert.ok(m instanceof T.Mesh);
    assert.ok(m.castShadow && m.receiveShadow);
    assert.equal(m.geometry.attributes, geo.attributes);
    const indices = Array.from(m.geometry.index.array as Uint32Array);
    if (m.intersectsFrustum(f)) submitted.push(...indices);
    for (const id of indices)
      assert.ok(
        m.geometry.boundingBox.containsPoint(
          new T.Vector3().fromBufferAttribute(geo.attributes.position, id),
        ),
      );
  }
  assert.deepEqual(submitted, [0, 1, 2, 2, 1, 0, 1, 3, 4]);
  assert.equal(
    group.children.reduce((n, m) => n + (m as T.Mesh).geometry.index!.count, 0),
    geo.index!.count,
  );
});

test("the cropped mirror reverses X and admits reflected objects outside the direct view", () => {
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  camera.position.y = 2;
  camera.updateMatrixWorld();
  const plane = new T.PlaneGeometry(1, 1).translate(4, 10, 0);
  const target = new T.WebGLRenderTarget(896, 512);
  const bounds = reflectionBounds(plane, 0, new T.Vector4(1, 0, 0, 4));
  const region = bounds(camera, target, 1080);
  assert.ok(region && target.scissorTest);
  assert.ok(target.scissor.x + target.scissor.z < 448);
  assert.ok(region.containsPoint(new T.Vector3(4, 0, -10)));
  assert.ok(!region.containsPoint(new T.Vector3(-4, 0, -10)));
  // A reflected ray can reach farther than the ordinary camera far plane.
  assert.ok(region.containsPoint(new T.Vector3(80, 38, -200)));
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  assert.equal(bounds(camera, target, 1080), false);
  assert.equal(target.scissorTest, false);
});

test("a shoreline crossing the near plane keeps the visible water even when all corners are outside", () => {
  const camera = new T.PerspectiveCamera(59, 16 / 9, 0.18, 1300);
  camera.position.y = 1.8;
  camera.updateMatrixWorld();
  const bounds = reflectionBounds(new T.PlaneGeometry(200, 100), 0, new T.Vector4(1, 0, 5, 10));
  const target = new T.WebGLRenderTarget(896, 512);
  assert.notEqual(bounds(camera, target, 1080), false);
  assert.equal(target.scissor.x, 0);
  assert.equal(target.scissor.z, 896);
  assert.equal(target.scissor.y, 0);
  camera.setViewOffset(1920, 1080, 0, 0, 960, 1080);
  assert.equal(bounds(camera, target, 1080), null);
  assert.equal(target.scissorTest, false);
});

test("reflection padding covers peak exposed ripples and resets for a full view", () => {
  const camera = new T.PerspectiveCamera(60, 16 / 9, 0.18, 1300);
  camera.position.set(0, 2, 0);
  camera.updateMatrixWorld();
  const water = new T.PlaneGeometry(100, 100);
  const target = new T.WebGLRenderTarget(896, 512);
  const bounds = reflectionBounds(water, 0, new T.Vector4(1, 0, 50, 100));
  const region = bounds(camera, target, 1080);
  assert.ok(region && target.scissorTest);
  const horizon = new T.Vector3(0, 0, -50).project(camera);
  const extreme = Math.hypot(1.97, 0.53) * 0.14 * 1.47;
  const upper = (0.5 + 0.5 * horizon.y + 0.47 * extreme) * target.height;
  assert.ok(target.scissor.y + target.scissor.w >= upper + 1);
  camera.rotation.x = -Math.PI / 2;
  camera.updateMatrixWorld();
  assert.equal(bounds(camera, target, 1080), null);
  assert.equal(target.scissorTest, false);
});
