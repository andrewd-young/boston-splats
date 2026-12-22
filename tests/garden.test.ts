import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, InstancedMesh, MeshStandardMaterial } from "three";
import { garden } from "../src/vegetation/garden.ts";
import { Instances } from "../src/render/model.ts";
import { frame, Batch } from "../src/render/geometry.ts";

test("planting mixes vary between lots and reproduce on reload", () => {
  const { at } = frame(new Batch(), [0, 0], [6, 0]);
  function build(id: string) {
    const models = new Instances();
    garden(models, at, id, 0.2, 5.8, 0.2, 4.3, 0.25, 0, true);
    const group = new Group();
    models.attach(group, new MeshStandardMaterial());
    return group.children.map((m) => {
      assert.ok(m instanceof InstancedMesh);
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
      return [m.geometry.uuid, ...m.instanceMatrix.array];
    });
  }
  const a = build("11");
  assert.ok(a.length >= 3);
  assert.deepEqual(build("11"), a);
  assert.notDeepEqual(build("13"), a);
});
