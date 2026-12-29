import * as T from "three";
import { xyz, type Point } from "../generation/geography.ts";
// Vegetation is batched in world space. Match the shader's horizontal
// fade from the walker even when a reflection camera draws the batch.
export function limitToRange(mesh: T.InstancedMesh, box: T.Box3, eye: T.Vector3, range: number) {
  mesh.boundingBox = box;
  mesh.boundingSphere = box.getBoundingSphere(new T.Sphere());
  mesh.intersectsFrustum = (frustum) => {
    if (!frustum.intersectsBox(box)) return false;
    const dx = Math.max(box.min.x - eye.x, eye.x - box.max.x, 0);
    const dz = Math.max(box.min.z - eye.z, eye.z - box.max.z, 0);
    return dx * dx + dz * dz < range * range;
  };
}

export type Vector = [number, number, number];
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
  membrane: 12,
  edging: 13,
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
  ballast: 38,
  coloredAsphalt: 39,
  autoPaint: 40,
  redBrick: 41,
  wornBrick: 42,
  room: 43,
  rail: 44,
  railHead: 45,
  bandedBrick: 46,
  roadPaint: 47,
  roadSymbol: 48,
  busSymbol: 49,
  soccer: 50,
  football: 51,
  tactile: 52,
  soccerSoftball: 53,
  granulatedRubber: 54,
  gravel: 55,
  clapboard: 57,
  shakes: 58,
  vinyl: 59,
  panel: 60,
  paintedWood: 61,
  lattice: 62,
  conglomerate: 63,
  packed: 56,
};
const srgb = Uint8Array.from({ length: 65536 }, (_, i) => {
  const c = i / 65535;
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
});
// Direction of the eaves in world space and the sine of the slope. Roof scans
// run along the eaves and up the slope in metres, whichever way a roof faces.
function incline(a: Vector, b: Vector, c: Vector, d: Vector) {
  let best = [1, 0, 0],
    size = 0;
  // One side of a triangular face has no length.
  for (const [p, q, r] of [
    [a, b, c],
    [a, c, d],
  ]) {
    const [x, y, z] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
      [X, Y, Z] = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [y * Z - z * Y, z * X - x * Z, x * Y - y * X],
      area = Math.hypot(...n),
      level = Math.hypot(n[0], n[2]);
    if (area <= size) continue;
    size = area;
    // A flat sheet follows its first edge.
    const length = Math.hypot(x, z) || 1;
    best =
      level / area > 0.02
        ? [-n[2] / level, n[0] / level, level / area]
        : [x / length, z / length, 0];
  }
  return best;
}
// Two high bits of the static finish byte carry vertex shelter. The
// fragment shader applies it only to diffuse light arriving from the sky.
type Shelter = readonly [number, number, number, number];
const leftReturn = [2, 0, 0, 2] as const,
  rightReturn = [0, 2, 2, 0] as const,
  underside = [3, 3, 1, 1] as const,
  topReturn = [0, 0, 1, 1] as const;
const belowLedge = [0, 0, 3, 3] as const;
export class Batch {
  private readonly tint = new T.Color();
  positions: number[] = [];
  colors: number[] = [];
  courses: number[] = [];
  indices: number[] = [];
  vertex(p: Vector, color: T.Color, u: number, v: number, kind: number) {
    this.positions.push(p[0], p[1], p[2]);
    this.colors.push(color.r, color.g, color.b);
    this.courses.push(u, v, kind);
  }
  quad(
    a: Vector,
    b: Vector,
    c: Vector,
    d: Vector,
    tint: number,
    kind = 0,
    u = 0,
    width = 1,
    shelter?: Shelter,
  ) {
    const i = this.positions.length / 3,
      col = this.tint.setHex(tint);
    if (kind === finish.roadPaint) {
      // Rotate the UV frame for transverse bars. Project along the long
      // edge so adjacent pieces of one stripe share a continuous mask.
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) < Math.hypot(d[0] - a[0], d[2] - a[2]))
        [a, b, c, d] = [b, c, d, a];
      const dx = b[0] - a[0],
        dz = b[2] - a[2];
      const length = Math.hypot(dx, dz);
      if (!length) return;
      width = length / 4;
      u = (a[0] * (dx + dz * 0.37) + a[2] * (dz - dx * 0.37)) / (length * 4);
      this.vertex(a, col, u, 0, kind);
      this.vertex(b, col, u + width, 0, kind);
      this.vertex(c, col, u + width, 1, kind);
      this.vertex(d, col, u, 1, kind);
    } else if (kind === finish.shingle || kind === finish.membrane) {
      const [ex, ez, slope] = incline(a, b, c, d);
      for (const p of [a, b, c, d])
        this.vertex(
          p,
          col,
          p[0] * ex + p[2] * ez,
          slope > 0.02 ? p[1] / slope : p[0] * ez - p[2] * ex,
          kind,
        );
    } else {
      this.vertex(a, col, u, a[1], kind);
      this.vertex(b, col, u + width, b[1], kind);
      this.vertex(c, col, u + width, c[1], kind);
      this.vertex(d, col, u, d[1], kind);
    }
    if (shelter) {
      for (let j = 0; j < 4; j++) this.courses[(i + j) * 3 + 2] += 64 * shelter[j];
    }
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  cap(rings: Point[][], y: number, tint: number, kind = 0, datum?: number) {
    const [outer, ...holes] = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)));
    const i = this.positions.length / 3,
      col = this.tint.setHex(tint);
    const faces = T.ShapeUtils.triangulateShape(outer, holes);
    for (const ring of [outer, ...holes])
      for (const p of ring)
        this.vertex(
          datum === undefined ? xyz(p.x, y, p.y) : [p.x, datum + y, -p.y],
          col,
          p.x,
          p.y,
          kind,
        );
    for (const [a, b, c] of faces) this.indices.push(i + a, i + b, i + c);
  }
  // A smooth surface over a grid of points. Its vertices are shared, so the
  // normals blend across each bend.
  sheet(
    grid: Vector[][],
    uv: (row: number, column: number) => readonly [number, number],
    tint: number,
    kind: number,
  ) {
    const i = this.positions.length / 3,
      col = this.tint.setHex(tint),
      width = grid[0].length;
    grid.forEach((points, row) =>
      points.forEach((p, column) => {
        const [u, v] = uv(row, column);
        this.vertex(p, col, u, v, kind);
      }),
    );
    for (let row = 0; row < grid.length - 1; row++)
      for (let c = 0; c < width - 1; c++) {
        const a = i + row * width + c,
          b = a + width;
        this.indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
  }
  clear() {
    this.positions.length = 0;
    this.courses.length = 0;
    this.colors.length = 0;
    this.indices.length = 0;
  }
  mesh(material: T.Material) {
    return assemble(this.pack(), material);
  }
  // Typed arrays that a worker can hand over without copying them.
  pack(): Packed {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    // Keep positions and texture coordinates at full precision. A byte per
    // sRGB channel round-trips authored hex colours, including dark trim.
    const count = this.positions.length / 3,
      colors = new Uint8Array(count * 4),
      uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++)
        colors[4 * i + k] = srgb[Math.round(this.colors[3 * i + k] * 65535)];
      colors[4 * i + 3] = this.courses[3 * i + 2];
      uv[2 * i] = this.courses[3 * i];
      uv[2 * i + 1] = this.courses[3 * i + 1];
    }
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const source = geo.attributes.normal.array;
    const normals = new Int16Array(source.length);
    for (let i = 0; i < normals.length; i++) normals[i] = Math.round(source[i] * 32767);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    return {
      bounds: new Float32Array([...min.toArray(), ...max.toArray()]),
      position: geo.attributes.position.array as Float32Array<ArrayBuffer>,
      course: uv,
      color: colors,
      normal: normals,
      index: geo.index!.array as Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    };
  }
}
export type Packed = {
  // Lowest corner, then the highest.
  bounds: Float32Array<ArrayBuffer>;
  position: Float32Array<ArrayBuffer>;
  course: Float32Array<ArrayBuffer>;
  color: Uint8Array<ArrayBuffer>;
  normal: Int16Array<ArrayBuffer>;
  index: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>;
};
export function assemble(
  { bounds, position, course, color, normal, index }: Packed,
  material: T.Material,
) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(position, 3));
  geo.setAttribute("course", new T.BufferAttribute(course, 2));
  geo.setAttribute("color", new T.BufferAttribute(color, 4, true));
  geo.setAttribute("normal", new T.BufferAttribute(normal, 3, true));
  geo.setIndex(new T.BufferAttribute(index, 1));
  const mesh = new T.Mesh(geo, material);
  // Batches bake their vertices in world space. Test the actual slab,
  // especially for wide, nearly flat paths and tall narrow buildings.
  geo.boundingBox = new T.Box3(
    new T.Vector3().fromArray(bounds),
    new T.Vector3().fromArray(bounds, 3),
  );
  mesh.intersectsFrustum = (frustum) => frustum.intersectsBox(geo.boundingBox!);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
// Finishes from here on belong to rooms. See interiors/finishes.ts.
export const firstRoomFinish = 64;
export type Hole = { left: number; right: number; low: number; high: number };
// Cover one band of a wall in rectangles that leave its openings clear.
export function fillAround(
  length: number,
  low: number,
  high: number,
  holes: Hole[],
  draw: (piece: Hole) => void,
) {
  const cuts = [0, length, ...holes.flatMap((h) => [h.left, h.right])].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const left = cuts[i - 1],
      right = cuts[i],
      mid = (left + right) / 2;
    if (right - left < 0.001) continue;
    let y = low;
    for (const hole of holes
      .filter((h) => mid > h.left && mid < h.right && h.high > low && h.low < high)
      .sort((a, b) => a.low - b.low)) {
      if (hole.low > y) draw({ left, right, low: y, high: hole.low });
      y = Math.max(y, hole.high);
    }
    if (y < high) draw({ left, right, low: y, high });
  }
}
export type Span = { left: number; right: number };
// The same pieces, cut to the given stretches of the wall.
export function fillWithin(
  spans: Span[],
  length: number,
  low: number,
  high: number,
  holes: Hole[],
  draw: (piece: Hole) => void,
) {
  for (const span of spans)
    fillAround(length, low, high, holes, (piece) => {
      const [left, right] = [Math.max(span.left, piece.left), Math.min(span.right, piece.right)];
      if (right - left > 0.005) draw({ ...piece, left, right });
    });
}
// A hex color made lighter or darker.
export const shaded = (tint: number, amount: number) =>
  [16, 8, 0].reduce((c, s) => c | (Math.min(255, ((tint >> s) & 255) * amount) << s), 0);
// Banks of 256 painted rooms share the same pane-local UV space. A lit or dark home
// has the lamps of its real rooms, and the others pick at random. See roomLight in
// shaders/surface.glsl.
const roomBanks = { home: 256, office: 512, lit: 768, dark: 1024 };
// Lot rings run counterclockwise. Their outward normal in map space is (dz,-dx).
export function frame(
  batch: Batch,
  [x, z]: Point,
  [ex, ez]: Point,
  facade = false,
  datum?: number,
) {
  const length = Math.hypot(ex - x, ez - z),
    dx = (ex - x) / length,
    dz = (ez - z) / length;
  const at = (u: number, y: number, d: number): Vector => {
    const a = x + dx * u + dz * d,
      b = z + dz * u - dx * d;
    return datum === undefined ? xyz(a, y, b) : [a, datum + y, -b];
  };
  function face(
    l: number,
    r: number,
    b: number,
    t: number,
    d: number,
    color: number,
    kind = 0,
    sheltered = false,
  ) {
    batch.quad(
      at(l, b, d),
      at(r, b, d),
      at(r, t, d),
      at(l, t, d),
      color,
      kind,
      l,
      r - l,
      sheltered ? belowLedge : undefined,
    );
  }
  // Each opening has its own local coordinates. Encode the room variant in
  // the integer part of the horizontal coordinate without adding an attribute.
  function room(
    l: number,
    r: number,
    b: number,
    t: number,
    d: number,
    tint: number,
    variant: number,
    use?: keyof typeof roomBanks,
  ) {
    const start = batch.courses.length;
    face(l, r, b, t, d, tint, finish.room);
    const id = (variant & 255) + (use ? roomBanks[use] : 0);
    for (let i = 0; i < 4; i++) {
      batch.courses[start + i * 3] = id * 2 + (i === 1 || i === 2 ? 1 : 0);
      batch.courses[start + i * 3 + 1] = i < 2 ? 0 : 1;
    }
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
    const inset = facade && d - back > 0.06 && back <= 0.025;
    // Wrap masonry around reveals, retaining the metre scale at each corner.
    const brick =
      kind === finish.brick ||
      kind === finish.redBrick ||
      kind === finish.wornBrick ||
      kind === finish.bandedBrick;
    const stone = kind === finish.stone || kind === finish.litStone;
    const side =
      brick ||
      stone ||
      kind === finish.granite ||
      kind === finish.conglomerate ||
      (kind >= finish.clapboard && kind <= finish.paintedWood) ||
      kind === finish.wood ||
      kind === finish.metal ||
      kind === finish.litTrim ||
      kind === finish.concrete ||
      // Room finishes follow the street list and cover every face.
      kind >= firstRoomFinish
        ? kind
        : finish.plain;
    const cap = brick || stone ? finish.granite : kind;
    batch.quad(a, h, k, g, color, side, l - (d - back), d - back, inset ? leftReturn : undefined);
    batch.quad(i, e, f, j, color, side, r, d - back, inset ? rightReturn : undefined);
    const level = batch.courses.length;
    batch.quad(k, j, f, g, color, cap, 0, 1, inset ? topReturn : undefined);
    batch.quad(a, e, i, h, color, side ? cap : 0, 0, 1, inset ? underside : undefined);
    // Room finishes measure level faces in meters, with the grain along the longer side.
    if (kind >= firstRoomFinish)
      for (const [n, [u, v]] of [
        [l, d],
        [r, d],
        [r, back],
        [l, back],
        [l, back],
        [r, back],
        [r, d],
        [l, d],
      ].entries()) {
        const long = r - l > d - back;
        batch.courses[level + n * 3] = long ? u : v;
        batch.courses[level + n * 3 + 1] = long ? v : u;
      }
    batch.quad(e, a, g, f, color, side, -r, r - l);
  }
  return { at, face, box, room, length };
}
