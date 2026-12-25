import { sunFollower, shadowSize } from "../src/render/sun.ts";
import { lighting } from "../src/render/lighting.ts";
import type { Site, Wall } from "../src/generation/geography.ts";
import { gridSize, skylight, planeSize, encodeProbes } from "../src/render/skylight.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { Batch, finish, frame, limitToRange } from "../src/render/geometry.ts";
import { Instances, shadowLayer, updateModel } from "../src/render/model.ts";
import { carPose, parkedCar } from "../src/streets/parking.ts";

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

test("all four tire contacts follow uphill, downhill and side slopes without stretching", () => {
  const height = (x: number, z: number) => 12 + 0.19 * x - 0.084 * z;
  for (const angle of [0, 0.63, Math.PI, Math.PI + 0.63]) {
    const pose = carPose(11, -18, angle, height);
    assert.ok(Math.abs(pose.determinant() - 1) < 1e-8);
    for (const u of [-0.8, 0.8])
      for (const v of [-1.4, 1.4]) {
        const p = new T.Vector3(u, 0, v).applyMatrix4(pose);
        assert.ok(Math.abs(p.y - height(p.x, -p.z)) < 1e-8);
      }
  }
});

test("parked cars keep their pose and shadow through distance changes", () => {
  const models = new Instances(),
    group = new T.Group();
  parkedCar(models, { kind: "car", x: 12, z: 25, radius: 0 }, () => -0.1);
  models.attach(group, new T.MeshStandardMaterial());
  const car = group.children[0] as T.InstancedMesh,
    caster = car.children[0] as T.InstancedMesh;
  const close = car.geometry;
  assert.equal(car.castShadow, false);
  assert.equal(car.children.length, 1);
  assert.ok(
    caster.castShadow && caster.layers.isEnabled(shadowLayer) && !caster.layers.isEnabled(0),
  );
  assert.equal(caster.instanceMatrix, car.instanceMatrix);
  // Without a slope offset, raking sun scallops the doors with their own shadow.
  assert.ok(caster.customDepthMaterial?.polygonOffset);
  assert.ok(caster.customDepthMaterial.polygonOffsetFactor > 0);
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
  for (let x = 0; x < 100; x++) parkedCar(models, { kind: "car", x, z: 1, radius: 0 }, () => 0);
  models.attach(group, new T.MeshStandardMaterial());
  assert.equal(group.children.length, 5);
  for (const child of group.children) {
    const mesh = child as T.InstancedMesh;
    const close = mesh.geometry;
    let mirrorWidth = 0;
    for (const distance of [10, 50]) {
      updateModel(mesh, distance);
      const g = mesh.geometry;
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.attributes.normal.array.every(Number.isFinite));
      assert.ok(g.index!.count / 3 < (g === close ? 19500 : 4100));
      g.computeBoundingBox();
      const bounds = g.boundingBox!;
      const width = bounds.max.x - bounds.min.x;
      if (g === close) mirrorWidth = width;
      else assert.ok(Math.abs(mirrorWidth - width) < 0.04);
      assert.ok(Math.abs(bounds.min.y) < 0.001);
      assert.ok(bounds.max.y > 1.4 && bounds.max.y < 1.8);
      assert.ok(bounds.max.z - bounds.min.z < 5.1);
    }
  }
});

test("car glass is a separate outward shell around an open cabin", () => {
  const models = new Instances(),
    group = new T.Group(),
    material = new T.MeshStandardMaterial(),
    glazing = new T.MeshBasicMaterial();
  for (let x = 0; x < 100; x++) parkedCar(models, { kind: "car", x, z: 1, radius: 0 }, () => 0);
  models.attach(group, material, material, glazing);
  const ray = new T.Raycaster();
  material.side = T.DoubleSide;
  for (const child of group.children) {
    const car = child as T.InstancedMesh,
      shell = car.children.find((c) => (c as T.Mesh).material === glazing) as T.InstancedMesh;
    assert.equal(shell.instanceMatrix, car.instanceMatrix);
    assert.equal(shell.castShadow, false);
    const { position, normal } = shell.geometry.attributes,
      index = shell.geometry.index!;
    const [a, b, c, n] = Array.from({ length: 4 }, () => new T.Vector3());
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i));
      b.fromBufferAttribute(position, index.getX(i + 1)).sub(a);
      c.fromBufferAttribute(position, index.getX(i + 2)).sub(a);
      assert.ok(b.cross(c).dot(n.fromBufferAttribute(normal, index.getX(i))) >= 0);
    }
    // Look level through the front side windows, just above the door. Neither
    // the body nor the trim may seal the openings, near or far.
    shell.geometry.computeBoundingBox();
    const sill = shell.geometry.boundingBox!.min.y;
    for (const distance of [10, 50]) {
      updateModel(car, distance);
      const body = new T.Mesh(car.geometry, material);
      ray.set(new T.Vector3(3, sill + 0.24, 0.28), new T.Vector3(-1, 0, 0));
      const hits = ray.intersectObject(body);
      assert.ok(hits.every(({ point }) => Math.abs(point.x) < 0.6));
      ray.set(new T.Vector3(3, sill + 0.24, 0.28), new T.Vector3(-1, 0, 0));
      assert.equal(ray.intersectObject(new T.Mesh(shell.geometry, glazing)).length, 1);
    }
  }
});

test("street probes respect wall direction, height, materials and world position on reload", () => {
  const field = new Float32Array(2 * planeSize);
  const wall: Wall = {
    id: "test",
    kind: "brick",
    a: [-12, 0],
    b: [12, 0],
    base: 0,
    top: 16,
    street: true,
  };
  function sample(walls: Wall[], x = 0, z = 0) {
    const [left, bottom] = skylight(walls, [{ kind: "tree", x: 1, z: -5, radius: 3 }], x, z, field);
    const k = 4 * (((-5 - bottom - 1) / 2) * gridSize + (1 - left - 1) / 2);
    return Array.from(field.slice(k, k + 4));
  }
  const front = sample([wall]);
  assert.ok(front[0] > 0.25 && front[1] === front[0]);
  assert.equal(front[2], 1);
  assert.ok(Math.abs(front[3] - 0.4) < 0.001);
  assert.deepEqual(sample([wall], 17, -23), front);
  assert.deepEqual(
    sample([
      { ...wall, b: [0, 0] },
      { ...wall, a: [0, 0] },
    ]),
    front,
  );
  assert.equal(sample([{ ...wall, kind: "stone" }])[1], 0);
  assert.ok(sample([{ ...wall, top: 2 }])[0] < front[0]);
  assert.equal(sample([{ ...wall, a: wall.b, b: wall.a }])[0], 0);
  assert.deepEqual(sample([]), [0, 0, 1, 0]);
});

test("walking across capture and tile boundaries keeps static sun shadows on whole texels", () => {
  const sun = new T.DirectionalLight(),
    follow = sunFollower(sun);
  for (const minutes of [425, 765, 1015, 1130]) {
    const [dx, dy, dz] = lighting(minutes).sunDirection;
    const dir = new T.Vector3(dx, dy, -dz);
    function texels(x: number, z: number) {
      follow(dir, x, z);
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      return new T.Vector3(-167, 3, 103).applyMatrix4(sun.shadow.matrix).multiplyScalar(shadowSize);
    }
    const origin = texels(-167.2, -103);
    assert.equal(follow(dir, -167.2, -103), false);
    for (let i = 1; i <= 270; i++) {
      const delta = texels(-167.2 + i * 0.037, -103 + i * 0.133).sub(origin);
      for (const value of [delta.x, delta.y])
        assert.ok(Math.abs(value - 4 * Math.round(value / 4)) < 1e-7);
    }
  }
});

test("sill shelter survives static batching without changing finish IDs or exposed faces", () => {
  assert.ok(Math.max(...Object.values(finish)) < 64);
  const b = new Batch(),
    wall = frame(b, [0, 0], [3, 0], true);
  wall.face(1, 2, 0, 0.9, 0, 0xffffff, finish.brick, true);
  wall.box(0.9, 2.1, 0.9, 1, -0.2, 0.16, 0xffffff, finish.granite);
  const color = b.mesh(new T.MeshStandardMaterial()).geometry.attributes.color.array;
  const packed = Array.from(color).filter((_, i) => i % 4 === 3);
  assert.deepEqual(
    packed.slice(0, 4).map((v) => v % 64),
    Array(4).fill(finish.brick),
  );
  assert.deepEqual(
    packed.slice(0, 4).map((v) => v >> 6),
    [0, 0, 3, 3],
  );
  assert.deepEqual(
    packed.slice(4).map((v) => v % 64),
    Array(24).fill(finish.granite),
  );
  assert.deepEqual(
    packed.slice(20, 24).map((v) => v >> 6),
    [3, 3, 1, 1],
  );
});

test("directional probes preserve opposing walls, crown clearance and cumulative transmission", () => {
  const field = new Float32Array(planeSize * 2),
    bytes = new Uint8Array(field.length);
  const north: Wall = {
    id: "A",
    a: [-11, 5],
    b: [13, 5],
    base: 0,
    top: 12,
    street: true,
    kind: "brick",
  };
  const south: Wall = { ...north, id: "B", a: [13, -3], b: [-11, -3] };
  const tree = { kind: "tree", x: 5, z: 1, radius: 4 };
  function sample(walls: Wall[], sites: Site[], x = 0, z = 0) {
    const [left, bottom] = skylight(walls, sites, x, z, field);
    encodeProbes(field, bytes);
    const k = 4 * ((-bottom / 2) * gridSize - left / 2);
    return {
      total: bytes[k],
      crown: bytes[k + 2],
      moment: Array.from(bytes.subarray(k + planeSize, k + planeSize + 4)),
    };
  }
  const a = sample([north], [tree]);
  assert.ok(a.moment[1] > 128 && a.moment[2] > 128);
  assert.equal(a.moment[0], 128);
  assert.equal(a.moment[3], 128);
  assert.deepEqual(sample([north], [tree], -27, 18), a);
  const both = sample([north, south], [tree, tree]);
  assert.ok(both.total > a.total && both.crown > a.crown && both.crown < 2 * a.crown);
  assert.equal(both.moment[1], 128);
  assert.ok(sample([south], []).moment[1] < 128);
  const crownSpace = Array(16).fill(Infinity);
  crownSpace[8] = 1;
  assert.equal(sample([], [{ ...tree, crownSpace }]).crown, 0);
  assert.deepEqual(sample([], []).moment, [128, 128, 128, 128]);
});

test("vegetation stays visible through the fade and respects the drawing camera", () => {
  const eye = new T.Vector3(0, 1, 0);
  const box = new T.Box3(new T.Vector3(-5, 8, -25), new T.Vector3(5, 12, -15));
  const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 1);
  const frustum = new T.Frustum().setFromProjectionMatrix(
    new T.OrthographicCamera(-20, 20, 20, -20, 0.1, 30).projectionMatrix,
  );
  limitToRange(mesh, box, eye, 15);
  assert.equal(mesh.intersectsFrustum(frustum), false);
  eye.z = -0.01;
  assert.equal(mesh.intersectsFrustum(frustum), true);
  frustum.planes[0].setComponents(1, 0, 0, -10);
  assert.equal(mesh.intersectsFrustum(frustum), false);
});

test("short steps reuse solid shadows until cumulative motion or sunlight changes", () => {
  const follow = sunFollower(new T.DirectionalLight());
  const dir = new T.Vector3(1, 1, 0).normalize();
  assert.equal(follow(dir, 0, 0), true);
  assert.equal(follow(dir, 0.5, 0.5), false);
  assert.equal(follow(dir, 0.8, 0.8), true);
  assert.equal(follow(dir.set(0, 1, 1).normalize(), 0.8, 0.8), true);
});

test("road paint follows the stripe length and shares UVs at adjoining ends", () => {
  const b = new Batch();
  for (const x of [0, 4])
    b.quad([x, 0, 0], [x + 4, 0, 0], [x + 4, 0, 0.2], [x, 0, 0.2], 0xffffff, finish.roadPaint);
  assert.equal(b.courses[3], b.courses[12]);
  assert.equal(b.courses[3] - b.courses[0], 1);
  b.quad([0, 0, 0], [0.2, 0, 0], [0.2, 0, 4], [0, 0, 4], 0xffffff, finish.roadPaint);
  assert.equal(b.courses[27] - b.courses[24], 1);
  assert.ok(b.courses.every(Number.isFinite));
});

test("sliding sky probes match a full bake across turns, reversals and jumps", () => {
  const walls: Wall[] = [
    { id: "wall", kind: "brick", street: true, a: [-120, -9], b: [180, 17], top: 16, base: 0 },
  ];
  const sites: Site[] = [-92, -15, 17, 108].map((x) => ({ kind: "tree", x, z: 5, radius: 5 }));
  const full = new Float32Array(2 * planeSize);
  let previous;
  for (const [x, z] of [
    [0, 0],
    [30, -2],
    [10, 20],
    [10, -10],
    [-22, -10],
    [-22, -10],
    [200, 0],
    [40, 60],
    [0, 0],
  ]) {
    const field = new Float32Array(full.length);
    const [left, bottom] = skylight(walls, sites, x, z, field, previous);
    skylight(walls, sites, x, z, full);
    assert.deepEqual(field, full);
    previous = { field, left, bottom };
  }
});

test("siding and painted wood wrap onto box returns and the back face", () => {
  for (const kind of [
    finish.clapboard,
    finish.vinyl,
    finish.panel,
    finish.shakes,
    finish.paintedWood,
  ]) {
    const batch = new Batch();
    frame(batch, [0, 0], [5, 0]).box(0, 4, 0, 3, -1, 0, 0xffffff, kind);
    assert.deepEqual(
      batch.courses.filter((_, i) => i % 3 === 2),
      Array(24).fill(kind),
    );
  }
});
