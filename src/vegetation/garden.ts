import { BufferGeometry, Float32BufferAttribute, Color } from "three";
import type { FrontageStyle } from "../generation/neighborhood.ts";
import { random, tileSize, xyz } from "../generation/geography.ts";
import { noise, type relief } from "../terrain/relief.ts";
import { finish, type Batch } from "../render/geometry.ts";
import type { Instances, Point3 } from "../render/model.ts";

// The atlas holds a single leaf, two branching sprays and a sedge fan.
// Bend each along its length and fold across the midrib for side views.
function plant(id: string, blossom?: number) {
  const rand = random(blossom ? id + blossom : id);
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const tint = new Color();
  function vertex(x: number, y: number, z: number, u: number, v: number, light: number) {
    points.push(x, y, z);
    colors.push(tint.r * light, tint.g * light, tint.b * light);
    uv.push(u, v);
    return points.length / 3 - 1;
  }
  function spray(
    tile: number,
    x: number,
    y: number,
    z: number,
    a: number,
    reach: number,
    h: number,
    bow: number,
    width: number,
    value: number,
  ) {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const steps = tile === 0 ? (blossom ? 3 : 5) : 2;
    const twist = (rand() - 0.5) * 0.74;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        u = reach * t,
        b = y + h * t + bow * t * (1 - t);
      for (let s = -1; s <= 1; s++) {
        const w = s * width;
        const k = vertex(
          x + dx * u - dz * w,
          b + w * twist + Math.abs(w) * 0.28,
          z + dz * u + dx * w,
          tile === 3 ? 0.782 + s * 0.21 : ((tile % 2) + 0.5 + s * 0.49) / 2,
          (1 - Math.floor(tile / 2) + 0.01 + 0.98 * t) / 2,
          value * (0.42 + 0.64 * t) * (s === 0 ? 0.87 : 1),
        );
        if (j && s > -1) indices.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
  }
  const spire = id === "spire",
    hedge = id === "square";
  if (id === "fern") {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + rand() * 0.3,
        f = i / 12;
      tint.setHex(i % 3 === 0 ? 0xc6da87 : 0x9fc590);
      spray(
        2,
        0,
        0,
        0,
        a,
        0.22 + 0.51 * f,
        0.36 * (1 - f) + 0.09,
        0.62 + 0.29 * rand(),
        0.095 + 0.065 * rand(),
        1.56 - 0.38 * f,
      );
    }
  } else if (spire || hedge || id === "round") {
    const count = spire ? 86 : 46;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + rand() * 0.32,
        t = (i + 0.5) / count;
      const dx = Math.cos(a),
        dz = Math.sin(a);
      const radial = spire
        ? 0.46 * (1 - t) ** 0.55
        : hedge
          ? 0.31 / Math.max(Math.abs(dx), Math.abs(dz))
          : 0.41 * Math.sqrt(1 - t ** 3);
      const r = radial * (0.92 + 0.26 * rand());
      const top = (spire ? 1.66 : 0.53) * t + 0.075 * rand() + 0.07;
      const y = Math.max(0, top - (spire ? 0.46 : 0.31) - 0.1 * rand());
      tint.setHex(spire ? 0x9cd3bb : 0xbce0b4);
      spray(
        spire ? 2 : 1,
        dx * r * 0.31,
        y,
        dz * r * 0.31,
        a,
        r * 0.69,
        top - y,
        0.12,
        spire ? 0.2 : 0.183,
        (0.93 + t * 0.99) * (0.65 + rand() * 0.59),
      );
    }
  } else {
    const grass = id === "grass",
      bloom = id !== "hosta" && !grass;
    const count = grass ? 7 : blossom ? 18 : bloom ? 23 : 26;
    for (let i = 0; i < count; i++) {
      const f = i / count,
        a = i * 2.4 + 0.54 * rand();
      tint.setHex(grass ? 0xe1e3c0 : bloom ? 0x9eccaa : 0xb7ded2);
      const h = (grass ? 0.81 : bloom ? 0.55 : 0.43) * (1 - 0.87 * f) * (0.85 + 0.33 * rand());
      spray(
        grass ? 3 : 0,
        0,
        0,
        0,
        a,
        0.06 + 0.4 * f,
        h,
        0.13 + f * (grass ? 0.53 : 0.85),
        grass ? 0.235 : 0.09 + 0.06 * rand(),
        1.08 + rand() * 0.49,
      );
    }
    if (bloom) {
      const color = id === "blue" ? 0x9dacf5 : (blossom ?? 0xfff2d0);
      // Opaque patch of the atlas for flower stems and small cupped florets.
      const petal = (x: number, y: number, z: number, l: number) =>
        vertex(x, y, z, 544 / 1024, 1 - 556 / 1024, l);
      const stems = blossom ? 5 + Math.floor(4 * rand()) : 5;
      for (let j = 0; j < stems; j++) {
        const a = j * 2.4 + (blossom ? rand() * 0.8 : 0),
          r = blossom ? 0.33 * Math.sqrt(j / stems) : j * 0.061,
          x = r * Math.cos(a),
          z = r * Math.sin(a),
          y = blossom ? 0.51 + rand() * 0.34 - 0.35 * r : 0.63 - 0.039 * j + 0.09 * rand();
        tint.setHex(0x637338);
        const base = petal(-0.006, 0, 0, 0.4);
        petal(0.006, 0, 0, 0.4);
        petal(x + 0.005, y, z, 1);
        petal(x - 0.005, y, z, 1);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        if (blossom) {
          // Two sprays of leaflets per cane and a cupped spiral of petals.
          for (const side of [-1, 1]) {
            const fraction = side === 1 ? 0.48 : 0.73;
            spray(
              1,
              x * fraction,
              y * fraction,
              z * fraction,
              a + side * 1.1,
              0.16,
              0.09,
              0.05,
              0.095,
              1.3,
            );
          }
          tint.setHex(color);
          const size = 0.036 + rand() * 0.054,
            tilt = rand() * 0.58;
          for (let i = 0; i < 15; i++) {
            const t = a + i * 2.4,
              f = Math.sqrt((i + 1) / 15);
            function edge(angle: number, d: number, h: number, light: number) {
              const u = d * size * Math.cos(angle),
                v = d * size * Math.sin(angle);
              return petal(x + u, y + h * size + tilt * u, z + v, light);
            }
            const k = edge(t, 0, -0.42, 0.32);
            edge(t - 0.83, f, 0.38 - 0.3 * f, 0.78);
            edge(t - 0.32, f, 0.65 - 0.39 * f, 1.2);
            edge(t + 0.32, f, 0.68 - 0.39 * f, 1.35);
            edge(t + 0.83, f, 0.38 - 0.3 * f, 1);
            indices.push(k, k + 2, k + 1, k, k + 3, k + 2, k, k + 4, k + 3);
          }
          continue;
        }
        tint.setHex(color);
        for (let i = 0; i < 23; i++) {
          const v = (i + 0.5) / 17 - 0.36,
            u = Math.sqrt(1 - v * v),
            angle = i * 2.4;
          const px = x + 0.085 * u * Math.cos(angle),
            pz = z + 0.085 * u * Math.sin(angle),
            py = y + 0.09 * v;
          const light = 0.58 + 0.38 * v + 0.36 * rand();
          const k = petal(px, py, pz, light * 0.65);
          for (let m = 0; m < 4; m++) {
            const t = m * 1.571 + angle;
            petal(px + 0.033 * Math.cos(t), py + 0.032 * rand(), pz + 0.033 * Math.sin(t), light);
            indices.push(k, k + 1 + ((m + 1) % 4), k + 1 + m);
          }
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.userData.foliage = true;
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("position", new Float32BufferAttribute(points, 3));

  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const hosta = () => plant("hosta"),
  grass = () => plant("grass"),
  blue = () => plant("blue"),
  rose = () => plant("rose", 0xf092a6),
  cream = () => plant("cream");
const shrub = () => plant("round"),
  hedge = () => plant("square"),
  yew = () => plant("spire");
export const cultivars = [
  rose,
  ...[0xb31836, 0xffceb1, 0xf7b12e, 0xec4261, 0xfff5e5, 0xcb446c].map(
    (color) => () => plant("rose", color),
  ),
];
export const bankPlants = new Map([
  ["tuft", grass],
  ["rose", rose],
  ["yew", yew],
  ["shrub", shrub],
  ["hedge", hedge],
]);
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
  planting?: FrontageStyle["planting"],
) {
  const rand = random(key);
  const lowBorder = residential && front - back < 1;
  const mix = lowBorder ? [cream, hosta, rose] : mixes[Math.floor(rand() * mixes.length)];
  if (residential && front - back > 1.3) {
    const formal = rand() < (planting?.hedgeChance ?? 0.5);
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
      const spires = rand() < (planting?.spireChance ?? 0.4);
      for (let i = 0; i < count; i++) {
        const upright = spires && (i === 0 || i === count - 1);
        const u = l + ((r - l) * (i + 0.5)) / count;
        models.place(
          upright ? yew : shrub,
          at(u, soil, back + 0.68),
          rand() * 6.28,
          0xd1ecd8,
          upright ? [1.24, 0.95 + 0.42 * rand(), 1.24] : [1.62, 1.32 + 0.56 * rand(), 1.62],
        );
      }
      back += 0.94;
    }
  }

  const pitch = lowBorder ? 0.43 : trunk ? 0.49 : 0.59 + 0.21 * rand();
  const rows = Math.max(1, Math.round((front - back) / pitch));
  const cols = Math.max(1, Math.round((r - l) / pitch));
  const phase = rand() * 6.28;
  const vigor = 0.84 + 0.37 * rand();
  const tint = rand() < 0.5 ? 0xffefcd : 0xe3fffa;
  if (trunk && rand() < 0.21) return;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = l + ((i + 0.26 + rand() * 0.48) * (r - l)) / cols;
      const d = back + ((j + 0.35 + rand() * 0.3) * (front - back)) / rows;
      if (trunk && Math.hypot(u, d) < trunk + 0.055) continue;
      const wave = Math.sin(i * 1.16 + phase + j * 0.58);
      const edge = rows > 1 && j === rows - 1;
      const design = mix[wave > 0.52 ? 2 : edge || wave < -0.64 ? 1 : 0];
      const size = Math.min(
        (trunk ? 0.5 : design === grass ? 1.38 : 1.08) * vigor * (0.8 + rand() * 0.37),
        (r - l) * 1.25,
        (front - back) * (lowBorder ? 0.83 : 1.55),
      );
      const height =
        size * (lowBorder ? 0.5 : edge ? 0.77 : 1 + 0.16 * (rows - 1 - j)) * (0.88 + 0.26 * rand());
      models.place(design, at(u, soil, d), rand() * 6.28, tint, [size, height, size]);
    }
}

const fern = () => plant("fern");
const leafTints = [0x976331, 0x886042, 0xaf8047, 0x705339, 0x735833, 0x9b8a4b];

// Compile only the tile being loaded. The ground atlas owns the woodland
// edge, including holes for paved walks, courts and service access.
export function understory(
  models: Instances,
  batch: Batch,
  terrain: ReturnType<typeof relief>,
  cx: number,
  cz: number,
) {
  const jitter = random("understory:" + cx + "," + cz);
  const root = (x: number, z: number, h: number) => xyz(x, terrain.elevation(x, z) + h, z);
  const half = tileSize / 2;
  for (let i = -half; i < half; i += 2)
    for (let j = -half; j < half; j += 2) {
      const x = cx + i + 0.18 + 1.64 * jitter(),
        z = cz + j + 0.18 + 1.64 * jitter();
      if (!terrain.woodland(x, z)) continue;
      const rand = random("litter:" + (cx + i) + "," + (cz + j));
      const patch = noise(x * 0.21, z * 0.21);
      // Colonies share a dominant plant and taper to smaller shoots.
      const count = patch > 0.65 ? 9 : patch > 0.51 ? 4 : 0;
      const colony = rand();
      const reach = 0.52 + 0.52 * rand();
      for (let n = 0; n < count; n++) {
        const radius = Math.sqrt(n / count);
        const angle = n * 2.4 + colony * 6.28 + rand() * 0.5;
        const u = x + reach * radius * Math.cos(angle),
          v = z + reach * radius * Math.sin(angle);
        if (
          !terrain.woodland(u, v) ||
          !terrain.woodland(u - 0.37, v - 0.37) ||
          !terrain.woodland(u + 0.37, v + 0.37)
        )
          continue;
        const scale = (0.85 + 0.55 * rand()) * (1 - 0.58 * radius),
          kind = rand() < 0.78 ? colony : rand();
        models.place(
          kind < 0.64 ? fern : kind < 0.92 ? grass : hosta,
          root(u, v, -0.02),
          rand() * 6.28,
          rand() < 0.4 ? 0xd9dd91 : 0xe0faba,
          [scale, scale * (0.48 + rand() * 0.49), scale],
        );
      }
      // Raised folds catch grazing light above the photographed litter.
      for (let n = 0; n < 3; n++) {
        const u = x + rand() - 0.5,
          v = z + rand() - 0.5;
        if (!terrain.woodland(u, v)) continue;
        const a = rand() * 6.28,
          dx = Math.cos(a),
          dz = Math.sin(a);
        const p = (l: number, d: number, h: number) =>
          root(u + dx * l + dz * d, v + dz * l - dx * d, h);
        if (n === 0 && rand() < 0.28) {
          const len = 0.18 + rand() * 0.28;
          const end = p(len, 0, 0.021),
            base = p(-0.08, 0, 0.013);
          for (const side of [-1, 1]) {
            batch.quad(
              base,
              p(-0.08, 0.013 * side, 0.005),
              p(len, 0.006 * side, 0.009),
              end,
              0x604530,
              finish.bark,
            );
          }
        } else {
          const len = 0.035 + 0.044 * rand(),
            width = len * (0.38 + 0.3 * rand());
          const tint = leafTints[Math.floor(rand() * leafTints.length)];
          const base = p(-len, 0, 0.008),
            tip = p(len, 0, 0.015 + rand() * 0.025),
            rib = p(0, 0, 0.026);
          for (const side of [-1, 1])
            batch.quad(base, p(-len * 0.16, width * side, 0.009), tip, rib, tint);
        }
      }
    }
}
