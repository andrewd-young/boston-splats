import { atlasHeight, decalRows } from "./signs.ts";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { finish } from "./geometry.ts";

export const shadowLayer = 1;
export type Point3 = [number, number, number];
export const steel = 0xbfc0ba,
  rubber = 0x191a1b,
  iron = 0x303532;
// Model in metres, +Z facing out. Preserve smooth normals at curved surfaces
// and hard boundaries at joints. Bake each design once into a single mesh.
export class Model {
  private readonly distant: boolean;
  constructor(distant = false) {
    this.distant = distant;
  }
  private parts: T.BufferGeometry[] = [];
  add(
    g: T.BufferGeometry,
    tint: number,
    kind: number,
    at: Point3 = [0, 0, 0],
    rotation: Point3 = [0, 0, 0],
  ) {
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation))).translate(
      ...at,
    );
    const color = new T.Color(tint),
      n = g.attributes.position.count;
    const colors = new T.BufferAttribute(new Float32Array(n * 3), 3),
      course = new T.BufferAttribute(new Float32Array(n * 3), 3);
    for (let i = 0; i < n; i++) {
      colors.setXYZ(i, color.r, color.g, color.b);
      course.setXYZ(i, g.attributes.uv?.getX(i) ?? 0, g.attributes.uv?.getY(i) ?? 0, kind);
    }
    g.deleteAttribute("uv");
    g.setAttribute("color", colors);
    g.setAttribute("course", course);
    this.parts.push(g.index ? g : mergeVertices(g, 0.00001));
  }
  block(
    at: Point3,
    size: Point3,
    round: number,
    color: number,
    kind = finish.metal,
    rotation?: Point3,
  ) {
    this.add(
      round === 0 || (this.distant && round < 0.018)
        ? new T.BoxGeometry(...size)
        : new RoundedBoxGeometry(...size, !this.distant && round > 0.018 ? 3 : 1, round),
      color,
      kind,
      at,
      rotation,
    );
  }
  turn(
    at: Point3,
    profile: [number, number][],
    color: number,
    kind = finish.metal,
    rotation?: Point3,
    segments = 32,
  ) {
    this.add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        this.distant ? Math.min(segments, 20) : segments,
      ),
      color,
      kind,
      at,
      rotation,
    );
  }
  cylinder(
    at: Point3,
    r: number,
    length: number,
    color: number,
    rotation?: Point3,
    segments = 20,
    kind = finish.metal,
  ) {
    this.add(
      new T.CylinderGeometry(r, r, length, this.distant ? Math.min(segments, 10) : segments),
      color,
      kind,
      at,
      rotation,
    );
  }
  tube(points: Point3[], r: number, color: number, kind = finish.metal) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    this.add(
      new T.TubeGeometry(
        curve,
        points.length === 2 ? 1 : points.length * (this.distant ? 1 : 3),
        r,
        this.distant ? 5 : 10,
      ),
      color,
      kind,
    );
  }
  // Parametric patches share vertices so reflections flow across the surface.
  patch(
    cols: number,
    rows: number,
    point: (u: number, v: number) => Point3,
    color: number,
    kind: number,
  ) {
    if (this.distant) {
      cols = Math.ceil(cols / 2);
      rows = Math.ceil(rows / 2);
    }
    const g = new T.PlaneGeometry(1, 1, cols, rows);
    for (let i = 0; i < g.attributes.uv.count; i++) {
      g.attributes.position.setXYZ(i, ...point(g.attributes.uv.getX(i), g.attributes.uv.getY(i)));
    }
    g.computeVertexNormals();
    this.add(g, color, kind);
  }
  label(at: Point3, width: number, height: number, row: number, rotation?: Point3) {
    const g = new T.PlaneGeometry(width, height);
    const uv = g.attributes.uv;
    if (row !== 4)
      for (let i = 0; i < 4; i++)
        uv.setXY(
          i,
          uv.getX(i) * (decalRows.includes(row) ? 0.495 : 1),
          1 - ((row + 1 - uv.getY(i) * 0.996) * 256) / atlasHeight,
        );
    this.add(g, 0xffffff, row === 4 ? finish.plate : finish.print, at, rotation);
  }
  decal(at: Point3, width: number, height: number, id: number, rotation?: Point3) {
    const g = new T.PlaneGeometry(width, height),
      uv = g.attributes.uv;
    const y = decalRows[id >> 1] * 256 + (id % 2) * 128;
    for (let i = 0; i < 4; i++)
      uv.setXY(i, 0.505 + 0.49 * uv.getX(i), 1 - (y + 126 - 124 * uv.getY(i)) / atlasHeight);
    this.add(g, 0xffffff, 14, at, rotation);
  }
  build() {
    return mergeGeometries(this.parts);
  }
}

type Design = (() => T.BufferGeometry) & {
  distant?: () => T.BufferGeometry;
  glass?: () => T.BufferGeometry;
};
const library = new Map<Design, T.BufferGeometry>();
function shared(design: Design) {
  if (!library.has(design)) library.set(design, design());
  return library.get(design)!;
}
// Raking sun crosses many depth texels per 27 mm step along a flat panel. Push
// casters back in proportion to that slope so the filter clears their own skin.
const casterDepth = new T.MeshDepthMaterial({
  polygonOffset: true,
  polygonOffsetFactor: 3,
  polygonOffsetUnits: 1,
});
const variants = new WeakMap<T.InstancedMesh, [T.BufferGeometry, T.BufferGeometry]>();
export function updateModel(mesh: T.InstancedMesh, distance: number) {
  const pair = variants.get(mesh);
  if (!pair) return;
  const [close, distant] = pair;
  if (distance > 22) mesh.geometry = distant;
  else if (distance < 18) mesh.geometry = close;
}
export class Instances {
  private placements = new Map<Design, { matrix: T.Matrix4; color: number }[]>();
  place(design: Design, at: Point3, yaw: number, color = 0xffffff, scale: Point3 = [1, 1, 1]) {
    const matrix = new T.Matrix4()
      .makeRotationY(yaw)
      .scale(new T.Vector3(...scale))
      .setPosition(...at);
    this.placeMatrix(design, matrix, color);
  }
  placeMatrix(design: Design, matrix: T.Matrix4, color: number) {
    if (!this.placements.has(design)) this.placements.set(design, []);
    this.placements.get(design)!.push({ matrix, color });
  }
  attach(group: T.Object3D, material: T.Material, foliage = material, glazing?: T.Material) {
    for (const [design, poses] of this.placements) {
      const geometry = shared(design);
      const mesh = new T.InstancedMesh(
        geometry,
        geometry.userData.foliage ? foliage : material,
        poses.length,
      );
      if (design.distant) {
        const proxy = shared(design.distant);
        variants.set(mesh, [mesh.geometry, proxy]);
        // The 84 m shadow field samples at 27 mm. Reuse the same silhouette
        // in that pass even while the viewer sees the fully tessellated car.
        const caster = new T.InstancedMesh(proxy, material, poses.length);
        caster.instanceMatrix = mesh.instanceMatrix;
        caster.layers.set(shadowLayer);
        caster.castShadow = true;
        caster.customDepthMaterial = casterDepth;
        mesh.add(caster);
      }
      if (design.glass && glazing) {
        // Blend one shared shell over the opaque body and its interior. It
        // casts no shadow, so sunlight reaches the seats.
        const shell = new T.InstancedMesh(shared(design.glass), glazing, poses.length);
        shell.instanceMatrix = mesh.instanceMatrix;
        mesh.add(shell);
      }
      poses.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, new T.Color(color));
      });
      mesh.castShadow = !design.distant;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}
