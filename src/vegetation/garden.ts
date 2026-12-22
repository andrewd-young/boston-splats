import { BufferGeometry, Float32BufferAttribute, Color } from "three";
import { random } from "../generation/geography.ts";
import type { Instances, Point3 } from "../render/model.ts";

// Small indexed meshes are shared across all tiles. The leaves bend out
// from the root, with a central fold and darker undersides near the soil.
function plant(id: string) {
  const rand = random(id);
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tint = new Color();
  function vertex(x: number, y: number, z: number, color: number, value: number) {
    points.push(x, y, z);
    colors.push(...tint.setHex(color).multiplyScalar(value).toArray());
    return points.length / 3 - 1;
  }
  function blade(
    a: number,
    reach: number,
    height: number,
    droop: number,
    width: number,
    color: number,
  ) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    for (let j = 0; j <= 3; j++) {
      const t = j / 3;
      const u = reach * t,
        h = height * t + droop * t * (1 - t);
      for (let side = -1; side <= 1; side++) {
        const w = width * side * Math.sin(t * Math.PI) ** 0.72;
        const k = vertex(
          u * dx - w * dz,
          h + Math.abs(w) * 0.38,
          u * dz + w * dx,
          color,
          (0.32 + 0.85 * t) * (side === 0 ? 0.78 : 1),
        );
        if (j && side > -1) indices.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
  }
  const grass = id === "grass",
    bloom = id === "blue" || id === "rose" || id === "cream";
  const palette = grass
    ? [0xc0b858, 0x849338, 0x9ca244]
    : bloom
      ? [0x366323, 0x426a25, 0x68913b]
      : [0x628552, 0x7b9949, 0x427239];
  const count = grass ? 34 : bloom ? 30 : 21;
  for (let i = 0; i < count; i++) {
    const f = i / count,
      a = i * 2.4 + rand() * 0.45;
    const reach = 0.1 + 0.32 * f + 0.04 * rand();
    const h = (grass ? 0.78 : bloom ? 0.55 : 0.39) * (1 - 0.88 * f) * (0.74 + 0.46 * rand());
    blade(a, reach, h, 0.15 + 0.64 * f, grass ? 0.012 : 0.055 + 0.047 * rand(), palette[i % 3]);
  }
  if (bloom) {
    const color = id === "blue" ? 0x989aff : id === "rose" ? 0xf88ba3 : 0xfff2cb;
    for (let j = 0; j < 6; j++) {
      const a = j * 2.4,
        r = j * 0.049,
        x = r * Math.cos(a),
        z = r * Math.sin(a),
        y = 0.59 - 0.038 * j + 0.07 * rand();
      blade(a, r, y, 0, 0.008, 0x647435);
      // A domed head of small florets held above the foliage.
      for (let i = 0; i < 28; i++) {
        const v = rand() * 1.45 - 0.45,
          u = Math.sqrt(1 - v * v),
          angle = i * 2.4;
        const px = x + 0.098 * u * Math.cos(angle),
          pz = z + 0.098 * u * Math.sin(angle),
          py = y + 0.094 * v;
        const light = 0.66 + 0.42 * v + 0.36 * rand();
        const k = vertex(px, py, pz, color, light * 0.7);
        for (let m = 0; m < 4; m++) {
          const t = m * 1.571 + angle;
          vertex(
            px + 0.036 * Math.cos(t),
            py + 0.03 * rand(),
            pz + 0.036 * Math.sin(t),
            color,
            light,
          );
          indices.push(k, k + 1 + ((m + 1) % 4), k + 1 + m);
        }
      }
    }
  }
  return geometry(points, colors, indices);
}
function geometry(points: number[], colors: number[], indices: number[]) {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setAttribute("course", new Float32BufferAttribute(new Float32Array(points.length), 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const hosta = () => plant("hosta"),
  grass = () => plant("grass"),
  blue = () => plant("blue"),
  rose = () => plant("rose"),
  cream = () => plant("cream");
// Pruning changes the envelope of both the outer leaves and their core.
const shrub = () => evergreen("round"),
  hedge = () => evergreen("square"),
  yew = () => evergreen("spire");
export const bankPlants = new Map([
  ["tuft", grass],
  ["yew", yew],
  ["shrub", shrub],
]);
function evergreen(shape: "round" | "square" | "spire") {
  const rand = random(shape),
    positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const color = new Color();
  function radius(h: number, a: number) {
    if (shape === "spire") return 0.44 * (1 - h) ** 0.68;
    if (shape === "square")
      return (
        (0.32 * Math.pow(1 - h ** 8, 0.125)) / Math.pow(Math.cos(a) ** 8 + Math.sin(a) ** 8, 0.125)
      );
    return 0.39 * Math.sqrt(1 - h * h);
  }
  for (let i = 0; i < (shape === "spire" ? 410 : 170); i++) {
    const a = i * 2.39996,
      h = rand(),
      r = radius(h, a) * (0.81 + 0.22 * rand());
    const x = r * Math.cos(a),
      z = r * Math.sin(a),
      y = 0.04 + (shape === "spire" ? 1.74 : 0.55) * h + 0.046 * rand();
    const angle = a + rand() * 2.4 - 1.2,
      dx = Math.cos(angle),
      dz = Math.sin(angle);

    color.setHex([0x607d32, 0x415c23, 0x809e36, 0x304c21][i % 4]).multiplyScalar(0.37 + 0.84 * h);
    const k = positions.length / 3;
    for (const [u, v, b] of [
      [-0.045, 0, -0.034],
      [0, 0.042, 0.005],
      [0.062, 0, 0.024],
      [0, -0.042, 0.005],
      [0.004, 0, 0.019],
    ]) {
      positions.push(x + dx * u - dz * v, y + b, z + dz * u + dx * v);
      colors.push(color.r, color.g, color.b);
    }
    for (let j = 0; j < 4; j++) indices.push(k + j, k + 4, k + ((j + 1) % 4));
  }

  // A dark interior holds the silhouette between individual sprays.
  const base = positions.length / 3;
  for (let j = 0; j <= 5; j++)
    for (let i = 0; i < 12; i++) {
      const t = (j * Math.PI) / 10,
        a = (i * Math.PI) / 6,
        r = radius(Math.sin(t), a) * (0.8 + 0.12 * rand());
      positions.push(
        r * Math.cos(a),
        0.012 + (shape === "spire" ? 1.7 : 0.55) * Math.sin(t),
        r * Math.sin(a),
      );
      colors.push(0.022, 0.049, 0.009);
      if (j) {
        const k = base + j * 12 + i,
          b = base + j * 12 + ((i + 1) % 12);
        indices.push(k - 12, k, b, b, b - 12, k - 12);
      }
    }
  return geometry(positions, colors, indices);
}

// Each address gets a coordinated mix. Repeat in drifts, with a shorter
// edge along the walk and taller specimens toward the building.
const mixes = [
  [shrub, hosta, blue],
  [cream, grass, hosta],
  [grass, hosta, grass],
  [shrub, shrub, cream],
  [rose, hosta, rose],
  [blue, cream, hosta],
  [hosta, grass, shrub],
  [shrub, rose, grass],
];
export function garden(
  models: Instances,
  at: (u: number, y: number, d: number) => Point3,
  key: string,
  l: number,
  r: number,
  back: number,
  front: number,
  soil: number,
  trunk = 0,
  residential = false,
) {
  const rand = random(key);
  const mix = mixes[Math.floor(rand() * mixes.length)];
  if (residential && front - back > 1.3) {
    const formal = rand() < 0.78;
    const a = at(l, 0, 0),
      b = at(r, 0, 0);
    const yaw = Math.atan2(a[2] - b[2], b[0] - a[0]);
    if (formal) {
      const count = Math.ceil((r - l - 0.22) / 0.57),
        step = (r - l - 0.22) / count;
      const h = 0.66 + rand() * 0.51;
      for (let i = 0; i < count; i++)
        models.place(hedge, at(l + 0.11 + step * (i + 0.5), soil, front - 0.42), yaw, 0xd5f6ca, [
          step / 0.55,
          h,
          0.95,
        ]);
      front -= 0.74;
    }
    if (front - back > 1.5) {
      const count = Math.max(1, Math.floor((r - l) / 1.5));
      const spires = rand() < 0.64;
      for (let i = 0; i < count; i++) {
        const upright = spires && (i === 0 || i === count - 1);
        const u = l + ((r - l) * (i + 0.5)) / count;
        models.place(
          upright ? yew : shrub,
          at(u, soil, back + 0.68),
          rand() * 6.28,
          0xd1ecd8,
          upright ? [1.24, 1.13 + 0.54 * rand(), 1.24] : [1.62, 1.72 + 0.65 * rand(), 1.62],
        );
      }
      back += 0.94;
    }
  }

  const pitch = trunk ? 0.49 : 0.59 + 0.21 * rand();
  const rows = Math.max(1, Math.round((front - back) / pitch));
  const cols = Math.max(1, Math.round((r - l) / pitch));
  const phase = rand() * 6.28;
  const vigor = 0.84 + 0.37 * rand();
  const tint = rand() < 0.5 ? 0xffefcd : 0xe3fffa;
  if (trunk && rand() < 0.21) return;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = l + ((i + 0.35 + rand() * 0.3) * (r - l)) / cols;
      const d = back + ((j + 0.35 + rand() * 0.3) * (front - back)) / rows;
      if (trunk && Math.hypot(u, d) < trunk + 0.055) continue;
      const wave = Math.sin(i * 1.16 + phase + j * 0.58);
      const edge = rows > 1 && j === rows - 1;
      const design = mix[wave > 0.52 ? 2 : edge || wave < -0.64 ? 1 : 0];
      const size = (trunk ? 0.5 : 0.97) * vigor * (0.79 + rand() * 0.34);
      const height = size * (edge ? 0.77 : 1 + 0.16 * (rows - 1 - j)) * (0.88 + 0.26 * rand());
      models.place(design, at(u, soil, d), rand() * 6.28, tint, [size, height, size]);
    }
}
