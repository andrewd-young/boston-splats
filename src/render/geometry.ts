import * as T from "three";
import { xyz, type Point } from "../generation/geography.ts";
type Vector = [number, number, number];
export const finish = {
  plain: 0,
  brick: 1,
  stone: 2,
  glass: 3,
  road: 4,
  paving: 5,
  grass: 6,
  path: 7,
  bark: 8,
  concrete: 9,
  timber: 10,
  metal: 11,
  soil: 15,
  paint: 16,
  window: 17,
  rubber: 18,
  chrome: 19,
  granite: 20,
  print: 21,
  plate: 25,
  enamel: 22,
  wood: 23,
  lens: 24,
  canvas: 26,
  display: 27,
  lettering: 28,
  pavers: 29,
  curtain: 30,
  pool: 31,
  shingle: 32,
  litStone: 33,
  leaded: 34,
  readingRoom: 35,
  litTrim: 36,
  illuminated: 37,
};
export class Batch {
  positions: number[] = [];
  colors: number[] = [];
  courses: number[] = [];
  indices: number[] = [];
  vertex(p: Vector, color: T.Color, u: number, v: number, kind: number) {
    this.positions.push(...p);
    this.colors.push(color.r, color.g, color.b);
    this.courses.push(u, v, kind);
  }
  quad(a: Vector, b: Vector, c: Vector, d: Vector, tint: number, kind = 0, u = 0, width = 1) {
    const i = this.positions.length / 3,
      col = new T.Color(tint);
    this.vertex(a, col, u, a[1], kind);
    this.vertex(b, col, u + width, b[1], kind);
    this.vertex(c, col, u + width, c[1], kind);
    this.vertex(d, col, u, d[1], kind);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  cap(rings: Point[][], y: number, tint: number, kind = 0) {
    const [outer, ...holes] = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
    const i = this.positions.length / 3,
      col = new T.Color(tint);
    const faces = T.ShapeUtils.triangulateShape(outer, holes);
    for (const ring of [outer, ...holes])
      for (const p of ring) this.vertex(xyz(p.x, y, p.y), col, p.x, p.y, kind);
    for (const [a, b, c] of faces) this.indices.push(i + a, i + b, i + c);
  }
  mesh(material: T.Material) {
    const geo = new T.BufferGeometry();
    for (const [key, values] of Object.entries({
      position: this.positions,
      color: this.colors,
      course: this.courses,
    }))
      geo.setAttribute(key, new T.Float32BufferAttribute(values, 3));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
// Lot rings run counterclockwise. Their outward normal in map space is (dz,-dx).
export function frame(batch: Batch, [x, z]: Point, [ex, ez]: Point) {
  const length = Math.hypot(ex - x, ez - z),
    dx = (ex - x) / length,
    dz = (ez - z) / length;
  const at = (u: number, y: number, d: number) => xyz(x + dx * u + dz * d, y, z + dz * u - dx * d);
  function face(l: number, r: number, b: number, t: number, d: number, color: number, kind = 0) {
    batch.quad(at(l, b, d), at(r, b, d), at(r, t, d), at(l, t, d), color, kind, l, r - l);
  }
  function box(
    l: number,
    r: number,
    b: number,
    t: number,
    back: number,
    d: number,
    color: number,
    kind = 0,
  ) {
    face(l, r, b, t, d, color, kind);
    const a = at(l, b, back),
      e = at(r, b, back),
      f = at(r, t, back),
      g = at(l, t, back);
    const h = at(l, b, d),
      i = at(r, b, d),
      j = at(r, t, d),
      k = at(l, t, d);
    batch.quad(a, h, k, g, color);
    batch.quad(i, e, f, j, color);
    batch.quad(k, j, f, g, color, kind);
    batch.quad(a, e, i, h, color);
    batch.quad(e, a, g, f, color);
  }
  return { at, face, box, length };
}
