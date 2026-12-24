import { test } from "node:test";
import assert from "node:assert/strict";
import { Group, InstancedMesh, Matrix4, MeshStandardMaterial } from "three";
import { climbers, understory } from "../src/vegetation/garden.ts";
import { Instances } from "../src/render/model.ts";
import { Batch } from "../src/render/geometry.ts";
import { relief } from "../src/terrain/relief.ts";
import { bank } from "../src/terrain/bank.ts";
import { grade, type Point, type Site } from "../src/generation/geography.ts";

function rectangle(x: number, z: number, w: number, h: number): Point[] {
  return [
    [x, z],
    [x + w, z],
    [x + w, z + h],
    [x, z + h],
    [x, z],
  ];
}
function sample(terrain: ReturnType<typeof relief>) {
  const models = new Instances();
  understory(models, new Batch(), terrain, 16, 16);
  const group = new Group();
  models.attach(group, new MeshStandardMaterial());
  const roots: Point[] = [];
  let triangles = 0;
  for (const plant of group.children) {
    assert.ok(plant instanceof InstancedMesh);
    triangles += (plant.count * plant.geometry.index!.count) / 3;
    assert.ok(plant.geometry.attributes.position.array.every(Number.isFinite));
    const matrix = new Matrix4();
    for (let i = 0; i < plant.count; i++) {
      plant.getMatrixAt(i, matrix);
      const [x, y, z] = matrix.elements.slice(12);
      assert.ok(Math.abs(y - grade(x, -z) - terrain.elevation(x, -z) + 0.018) < 0.001);
      roots.push([x, -z]);
    }
  }
  return { roots, forms: group.children.length, triangles };
}
test("woodland colonies reproduce across reloads and keep a path through the canopy open", () => {
  const forest = [[rectangle(0, 0, 32, 32), rectangle(14, 0, 4, 32)]];
  const field = relief(forest, [], [], [], [], 0.5, [], [], forest);
  const a = sample(field);
  assert.deepEqual(a, sample(field));
  assert.ok(a.forms >= 9 && a.roots.length > 1400);
  assert.ok(a.triangles / a.roots.length < 60);
  for (const [x, z] of a.roots) assert.ok(field.woodland(x, z) && (x < 14 || x >= 18));
});
test("shoreline vegetation stays on the planted side and tapers into maintained grass", () => {
  const lawn = [[rectangle(0, 0, 32, 32)]];
  const water = [[rectangle(0, -8, 32, 8)]];
  const field = relief(lawn, [], [], [], water, 0.9);
  const { roots, forms } = sample(field);
  assert.ok(roots.length > 12 && forms >= 4);
  for (const [x, z] of roots) assert.ok(z >= 0 && field.shoreline(x, z) > 0.03);
  assert.equal(sample(relief(lawn, [], [], [], [], 0.9)).roots.length, 0);
  assert.ok(sample(relief(lawn, [], [], [], [], 0.22)).roots.length > 0);
});
test("adjacent bank shelves meet from crest to toe and rocks repeat on reload", () => {
  const fringe: Site[] = [];
  const shell = new Batch(),
    details = new Batch();
  bank(
    shell,
    rectangle(1, 1, 6, 5),
    -0.54,
    (_, __, draw) => {
      const a = new Batch(),
        b = new Batch();
      draw(a);
      draw(b);
      assert.deepEqual(a.positions, b.positions);
      draw(details);
    },
    () => 1,
    fringe,
  );
  assert.ok(fringe.length > 0);
  for (const plant of fringe)
    assert.ok(plant.level! < 0 && plant.level! + grade(plant.x, plant.z) > -0.7);
  const bare: Site[] = [];
  bank(
    new Batch(),
    rectangle(1, 1, 6, 5),
    -0.54,
    () => {},
    () => 0,
    bare,
  );
  assert.equal(bare.length, 0);
  const p = shell.positions;
  // Both spans now reference the very same three vertices, including the closing seam.
  assert.equal(shell.indices.length, (p.length / 9) * 12);
  for (let i = 0; i < p.length; i += 9) {
    const next = ((i + 9) % p.length) / 3;
    const start = (i / 9) * 12;
    assert.deepEqual(
      [1, 2, 8].map((k) => shell.indices[start + k]),
      [next, next + 1, next + 2],
    );
    assert.equal(p[i + 1], grade(p[i], -p[i + 2]));
    assert.ok(p[i + 7] < -0.54);
  }
  assert.ok(details.positions.length > 0 && details.positions.every(Number.isFinite));
});

test("shade changes the planted margin without raising the bank", () => {
  const grass = [[rectangle(0, 0, 32, 32)]],
    water = [[rectangle(0, -8, 32, 8)]];
  const sunny = relief(grass, [], [], [], water);
  const shaded = relief(
    grass,
    [{ kind: "tree", lawn: true, radius: 4, x: 12, z: 1 }],
    [],
    [],
    water,
  );
  assert.ok(!sunny.woodland(14, 1) && shaded.woodland(14, 1));
  assert.equal(shaded.elevation(14, 1), sunny.elevation(14, 1));
  assert.ok(!shaded.woodland(12, -1) && !shaded.woodland(21, 1));
});
test("vines stay on the trellis between gate openings", () => {
  const models = new Instances();
  climbers(models, (u, y, d) => [u, y, d], 1, 4, 0, 1.6, true);
  const group = new Group();
  models.attach(group, new MeshStandardMaterial());
  assert.ok(group.children.length);
  const matrix = new Matrix4();
  for (const plant of group.children) {
    assert.ok(plant instanceof InstancedMesh);
    for (let i = 0; i < plant.count; i++) {
      plant.getMatrixAt(i, matrix);
      const x = matrix.elements[12];
      assert.ok(x > 1 && x < 4);
    }
  }
});
