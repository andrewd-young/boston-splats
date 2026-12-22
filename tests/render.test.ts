import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { Batch, finish } from "../src/render/geometry.ts";
import { Instances, shadowLayer, updateModel } from "../src/render/model.ts";
import { parkedCar } from "../src/streets/parking.ts";

test("static vertices preserve sRGB, finish IDs, metre coordinates and normals after staging is released", () => {
  const b = new Batch();
  for (let i = 0; i < 256; i++) {
    b.quad(
      [i, 0, 0],
      [i + 1, 0, 0],
      [i + 1, 1, 0],
      [i, 1, 0],
      i * 0x010101,
      finish.illuminated,
      i + 0.125,
      1,
    );
  }
  const mesh = b.mesh(new T.MeshStandardMaterial({ vertexColors: true }));
  b.clear();
  const { color, course, position, normal } = mesh.geometry.attributes;
  for (let i = 0; i < 256; i++) {
    assert.deepEqual([...color.array.slice(16 * i, 16 * i + 4)], [i, i, i, finish.illuminated]);
    assert.equal(course.getX(4 * i), i + 0.125);
    assert.equal(position.getX(4 * i), i);
    assert.equal(normal.getZ(4 * i), 1);
  }
  assert.equal(mesh.geometry.index!.count, 256 * 6);
});

test("parked cars keep their pose and shadow through distance changes", () => {
  const models = new Instances(),
    group = new T.Group();
  parkedCar(models, { kind: "car", x: 12, z: 25, radius: 0 }, -0.1);
  models.attach(group, new T.MeshStandardMaterial());
  const car = group.children[0] as T.InstancedMesh,
    caster = car.children[0] as T.InstancedMesh;
  const close = car.geometry;
  assert.equal(car.castShadow, false);
  assert.ok(
    caster.castShadow && caster.layers.isEnabled(shadowLayer) && !caster.layers.isEnabled(0),
  );
  assert.equal(caster.instanceMatrix, car.instanceMatrix);
  assert.ok(caster.geometry.index!.count < close.index!.count / 2);
  updateModel(car, 40);
  assert.equal(car.geometry, caster.geometry);
  updateModel(car, 30);
  assert.equal(car.geometry, caster.geometry);
  updateModel(car, 15);
  assert.equal(car.geometry, close);
});

test("all five car bodies have finite bounds, grounded wheels and inexpensive shadow meshes", () => {
  const models = new Instances(),
    group = new T.Group();
  for (let x = 0; x < 100; x++) parkedCar(models, { kind: "car", x, z: 1, radius: 0 }, 0);
  models.attach(group, new T.MeshStandardMaterial());
  assert.equal(group.children.length, 5);
  for (const child of group.children) {
    const mesh = child as T.InstancedMesh;
    const close = mesh.geometry;
    for (const distance of [10, 50]) {
      updateModel(mesh, distance);
      const g = mesh.geometry;
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
      assert.ok(g.index!.count / 3 < (g === close ? 18000 : 3600));
      g.computeBoundingBox();
      const bounds = g.boundingBox!;
      assert.ok(Math.abs(bounds.min.y) < 0.001);
      assert.ok(bounds.max.y > 1.4 && bounds.max.y < 1.8);
      assert.ok(bounds.max.z - bounds.min.z < 5.1);
    }
  }
});
