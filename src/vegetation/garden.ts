import { Uint8BufferAttribute, BufferGeometry, Float32BufferAttribute, Color } from "three";
import type { FrontageStyle } from "../generation/neighborhood.ts";
import { random, tileSize, xyz, type Site } from "../generation/geography.ts";
import { noise, type relief } from "../terrain/relief.ts";
import { finish, type Batch } from "../render/geometry.ts";
import type { Instances, Point3 } from "../render/model.ts";

// Pixel bounds in garden.webp, measured from the top left. The broad
// spray crosses the halfway line above the sedge. Keep a transparent gutter.
const atlas = [
  [4, 4, 508, 508], // leaf
  [580, 32, 956, 566], // broad spray
  [56, 568, 456, 1024], // fern
  [616, 608, 984, 1020], // sedge
] as const;

// Bend each along its length and fold across the midrib for side views.
type WildForm = {
  tile: number;
  sprays: number;
  reach: number;
  height: number;
  bow: number;
  width: number;
  color: number;
  seedHead?: number;
  flowers?: number;
};
// Normalized bend, response delay and leaf flutter. The stem and all
// its attachments use the same lean, even on a long reed or a rose cane.
const windTraits: Record<string, [number, number, number]> = {
  rush: [1, 0.8, 0.48],
  bent: [0.84, 0.44, 0.63],
  grass: [0.83, 0.18, 0.76],
  sedge: [0.72, 0.32, 0.74],
  square: [0.07, 0.84, 0.24],
  round: [0.16, 0.75, 0.38],
  spire: [0.1, 1, 0.23],
  bramble: [0.14, 0.68, 0.4],
  sapling: [0.26, 0.83, 0.56],
  rose: [0.34, 0.56, 0.49],
};
function plant(id: string, blossom?: number, wild?: WildForm) {
  const rand = random(blossom ? id + blossom : id);
  const points: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const tint = new Color();
  const [flex, delay, flutter] =
    windTraits[id] ?? (wild?.flowers ? [0.56, 0.48, 0.54] : [0.36, 0.38, 0.86]);
  const motion: number[] = [];
  let stemPhase = 0;
  function vertex(
    x: number,
    y: number,
    z: number,
    u: number,
    v: number,
    light: number,
    tip = 0,
    phase = stemPhase,
    bend = 1,
  ) {
    motion.push(
      Math.round(flex * bend * 255),
      Math.round(delay * 255),
      Math.round(flutter * tip * 255),
      Math.round((phase - Math.floor(phase)) * 255),
    );
    points.push(x, y, z);
    colors.push(tint.r * light, tint.g * light, tint.b * light);
    uv.push(u, v);
    return points.length / 3 - 1;
  }
  // Opaque patch for stems, seeds and petals.
  const solid = (x: number, y: number, z: number, light: number, bend = 1) =>
    vertex(x, y, z, 544 / 1024, 1 - 556 / 1024, light, 0, stemPhase, bend);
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
    const [left, top, right, bottom] = atlas[tile];
    const steps = tile === 0 && !wild ? (blossom ? 3 : 5) : 2;
    const twist = (rand() - 0.5) * 0.74;
    const phase = a / (2 * Math.PI);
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
          (left + ((right - left) * (s + 1)) / 2) / 1024,
          1 - (bottom + (top - bottom) * t) / 1024,
          value * (0.42 + 0.64 * t) * (s === 0 ? 0.87 : 1),
          t * t * (s === 0 ? 0.68 : 1),
          blossom && y > 0 ? stemPhase : phase + s * 0.12,
          y > 0 ? 1 : 0.38 + 0.62 * t,
        );
        if (j && s > -1) indices.push(k - 4, k - 3, k, k - 4, k, k - 1);
      }
    }
  }
  const spire = id === "spire",
    hedge = id === "square";
  if (wild) {
    // Small companions use only a few folded sprays. Vary the leaf angle
    // from upright in the centre to arching outwards at the edge.
    tint.setHex(wild.color);
    for (let i = 0; i < wild.sprays; i++) {
      const f = (i + 0.5) / wild.sprays;
      spray(
        wild.tile,
        0,
        0,
        0,
        2.4 * i + rand() * 0.42,
        wild.reach * (0.15 + f),
        wild.height * (1 - 0.78 * f),
        wild.bow * f,
        wild.width * (0.8 + 0.4 * rand()),
        1.24 + 0.5 * rand(),
      );
    }
    if (wild.seedHead || wild.flowers) {
      // Reserve extra joints for tall rushes. Low meadow plants occur
      // by the thousands and can lean as a single stem.
      const joints = id === "rush" ? [0, 0.42, 0.82, 1.12] : [0, 1.12];
      for (let i = 0; i < 3; i++) {
        stemPhase = i * 0.38;
        const x = (rand() - 0.5) * 0.53,
          z = (rand() - 0.5) * 0.53,
          h = wild.height * (0.83 + 0.36 * rand());
        tint.setHex(0x787939);
        for (const axis of [0, 1]) {
          // Curve the lower stalk. The final segment and seed head
          // share a single lean so their edges stay in contact.
          for (const t of joints) {
            const k = points.length / 3;
            for (const sign of [-1, 1])
              solid(
                x * t + axis * 0.006 * sign,
                h * t,
                z * t + (1 - axis) * 0.006 * sign,
                0.58 + t * 0.58,
                Math.min(1, t / 0.82),
              );
            if (t > 0) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
          }
        }
        if (wild.seedHead) {
          tint.setHex(wild.seedHead);
          const base = solid(x * 0.94, h * 0.94, z * 0.94, 0.68);
          const tip = solid(x * 1.12, h * 1.12, z * 1.12, 1.24);
          for (let j = 0; j < 5; j++) {
            const a = (j * 2 * Math.PI) / 5;
            for (const t of [0.965, 1.095])
              solid(x * t + 0.014 * Math.sin(a), h * t, z * t + 0.014 * Math.cos(a), t);
            const l = base + 2 + j * 2,
              r = base + 2 + ((j + 1) % 5) * 2;
            indices.push(base, r, l, l, r, l + 1, l + 1, r, r + 1, l + 1, r + 1, tip);
          }
        }
        // A tapering spiral of cupped flowers catches the light on both sides.
        if (wild.flowers) {
          tint.setHex(wild.flowers);
          for (let j = 0; j < 15; j++) {
            const f = j / 15,
              t = 0.83 + 0.31 * f,
              a = j * 2.4 + i;
            const r = 0.052 - 0.032 * f;
            const k = points.length / 3;
            solid(x * t, h * t, z * t, 0.56);
            for (let m = 0; m < 4; m++) {
              const u = a + (m - 1.5) * 0.39;
              solid(
                x * t + r * Math.cos(u),
                h * t + r * (m === 1 || m === 2 ? 0.8 : 0.35),
                z * t + r * Math.sin(u),
                1 + rand() * 0.72,
              );
              if (m) indices.push(k, k + m, k + m + 1);
            }
          }
        }
      }
    }
  } else if (id === "fern") {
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
      const stems = blossom ? 5 + Math.floor(4 * rand()) : 5;
      for (let j = 0; j < stems; j++) {
        stemPhase = j * 0.38;
        const a = j * 2.4 + (blossom ? rand() * 0.8 : 0),
          r = blossom ? 0.33 * Math.sqrt(j / stems) : j * 0.061,
          x = r * Math.cos(a),
          z = r * Math.sin(a),
          y = blossom ? 0.51 + rand() * 0.34 - 0.35 * r : 0.63 - 0.039 * j + 0.09 * rand();
        tint.setHex(0x637338);
        const base = solid(-0.006, 0, 0, 0.4);
        solid(0.006, 0, 0, 0.4);
        solid(x + 0.005, y, z, 1);
        solid(x - 0.005, y, z, 1);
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
              return solid(x + u, y + h * size + tilt * u, z + v, light);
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
          const k = solid(px, py, pz, light * 0.65);
          for (let m = 0; m < 4; m++) {
            const t = m * 1.571 + angle;
            solid(px + 0.033 * Math.cos(t), py + 0.032 * rand(), pz + 0.033 * Math.sin(t), light);
            indices.push(k, k + 1 + ((m + 1) % 4), k + 1 + m);
          }
        }
      }
    }
  }
  const g = new BufferGeometry();
  g.userData.foliage = true;
  g.setAttribute("plantBend", new Uint8BufferAttribute(motion, 4, true));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("position", new Float32BufferAttribute(points, 3));

  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  // Three derives instance bounds from this shared local sphere.
  g.computeBoundingSphere();
  g.boundingSphere!.radius += 0.55 * flex + 0.1 * flutter;
  return g;
}
const hosta = () => plant("hosta"),
  grass = () => plant("grass"),
  blue = () => plant("blue"),
  rose = () => plant("rose", 0xf092a6),
  cream = () => plant("cream");
export const hedge = () => plant("square");
const shrub = () => plant("round"),
  yew = () => plant("spire");
export const cultivars = [
  rose,
  ...[0xb31836, 0xffceb1, 0xf7b12e, 0xec4261, 0xfff5e5, 0xcb446c].map(
    (color) => () => plant("rose", color),
  ),
];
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
  const mix = mixes[Math.floor(rand() * mixes.length)];
  const bloom = cultivars[Math.floor(rand() * cultivars.length)];
  if (residential && front - back > 1.3) {
    const formal = rand() < (planting?.hedgeChance ?? 0.26);
    const a = at(l, 0, 0),
      b = at(r, 0, 0);
    const yaw = Math.atan2(a[2] - b[2], b[0] - a[0]);
    if (formal) {
      const count = Math.ceil((r - l - 0.22) / 0.57),
        step = (r - l - 0.22) / count;
      const h = 0.58 + rand() * 0.46;
      const gap = count > 5 && rand() < 0.65 ? 1 + Math.floor(rand() * (count - 2)) : -1;
      for (let i = 0; i < count; i++) {
        if (i === gap) continue;
        models.place(
          hedge,
          at(l + 0.11 + step * (i + 0.5), soil, front - 0.39 - 0.07 * rand()),
          yaw,
          rand() < 0.5 ? 0xd5f6ca : 0xe2edc1,
          [step / 0.55, h * (0.87 + 0.23 * rand()), 0.82 + 0.18 * rand()],
        );
      }
      front -= 0.74;
    }
    if (front - back > 1.5) {
      const count = Math.max(1, Math.floor((r - l) / 1.5));
      const spires = rand() < (planting?.spireChance ?? 0.4);
      for (let i = 0; i < count; i++) {
        const upright = spires && (i === 0 || i === count - 1);
        const u = l + ((r - l) * (i + 0.38 + 0.24 * rand())) / count;
        const spread = 1.1 + 0.52 * rand();
        models.place(
          upright ? yew : rand() < 0.26 ? bloom : shrub,
          at(u, soil, back + 0.52 + 0.24 * rand()),
          rand() * 6.28,
          0xd1ecd8,
          upright ? [1.24, 0.95 + 0.42 * rand(), 1.24] : [spread, 1.02 + 0.84 * rand(), spread],
        );
      }
      back += 0.94;
    }
  }

  const pitch = lowBorder ? 0.43 : trunk ? 0.49 : 0.59 + 0.21 * rand();
  const rows = Math.max(1, Math.round((front - back) / pitch));
  const cols = Math.max(1, Math.round((r - l) / pitch));
  const phase = rand() * 6.28;
  const frequency = 0.52 + rand() * 0.94;
  const vigor = 0.84 + 0.37 * rand();
  const tint = rand() < 0.5 ? 0xffefcd : 0xe3fffa;
  if (trunk && rand() < 0.21) return;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const u = l + ((i + 0.26 + rand() * 0.48) * (r - l)) / cols;
      const d = back + ((j + 0.35 + rand() * 0.3) * (front - back)) / rows;
      if (trunk && Math.hypot(u, d) < trunk + 0.055) continue;
      const wave = Math.sin(i * frequency + phase + j * 0.58);
      if (cols > 4 && wave < -0.72 && rand() < 0.42) continue;
      const edge = rows > 1 && j === rows - 1;
      const design = mix[wave > 0.52 ? 2 : edge || wave < -0.64 ? 1 : 0];
      const size = Math.min(
        (trunk ? 0.5 : design === grass ? 1.38 : 1.08) * vigor * (0.8 + rand() * 0.37),
        (r - l) * 1.25,
        (front - back) * (lowBorder ? 0.83 : 1.55),
      );
      const height =
        size * (lowBorder ? 0.5 : edge ? 0.77 : 1 + 0.16 * (rows - 1 - j)) * (0.88 + 0.26 * rand());
      models.place(
        design === rose ? bloom : design,
        at(u, soil, d),
        rand() * 6.28,
        rand() < 0.3 ? 0xd4ebc0 : tint,
        [size, height, size * (0.8 + 0.28 * rand())],
      );
    }
}

const fern = () => plant("fern");
function wild(id: string, form: WildForm) {
  return () => plant(id, undefined, form);
}
const rush = wild("rush", {
  tile: 3,
  sprays: 5,
  reach: 0.33,
  height: 1.03,
  bow: 0.23,
  width: 0.19,
  color: 0xc7d99b,
  seedHead: 0x714427,
});
const bent = wild("bent", {
  tile: 3,
  sprays: 3,
  reach: 0.48,
  height: 0.58,
  bow: 0.68,
  width: 0.19,
  color: 0xede1a5,
  seedHead: 0xd3b46a,
});
const sedge = wild("sedge", {
  tile: 3,
  sprays: 4,
  reach: 0.56,
  height: 0.52,
  bow: 0.62,
  width: 0.26,
  color: 0xbad685,
});
const rosette = wild("rosette", {
  tile: 0,
  sprays: 6,
  reach: 0.43,
  height: 0.34,
  bow: 0.46,
  width: 0.13,
  color: 0x9fcfad,
});
const bramble = wild("bramble", {
  tile: 1,
  sprays: 5,
  reach: 0.57,
  height: 0.57,
  bow: 0.4,
  width: 0.24,
  color: 0x9dcc87,
});
const sapling = wild("sapling", {
  tile: 1,
  sprays: 4,
  reach: 0.29,
  height: 1.13,
  bow: 0.29,
  width: 0.21,
  color: 0xbce489,
});
const frond = wild("frond", {
  tile: 2,
  sprays: 4,
  reach: 0.52,
  height: 0.5,
  bow: 0.77,
  width: 0.13,
  color: 0x96d88b,
});
const runner = wild("runner", {
  tile: 1,
  sprays: 3,
  reach: 0.46,
  height: 0.18,
  bow: 0.32,
  width: 0.15,
  color: 0xd6e292,
});
export const bankPlants = new Map([
  ["tuft", grass],
  ["reeds", rush],
  ["sedge", sedge],
  ["rose", rose],
  ["yew", yew],
  ["shrub", shrub],
  ["hedge", hedge],
]);
const dock = wild("dock", {
  tile: 0,
  sprays: 5,
  reach: 0.23,
  height: 0.67,
  bow: 0.47,
  width: 0.09,
  color: 0xc1cf77,
});
const pickerel = wild("pickerel", {
  tile: 0,
  sprays: 6,
  reach: 0.37,
  height: 0.78,
  bow: 0.52,
  width: 0.095,
  color: 0x94c7b4,
  flowers: 0x9087ee,
});
const goldenrod = wild("goldenrod", {
  tile: 2,
  sprays: 4,
  reach: 0.32,
  height: 0.74,
  bow: 0.54,
  width: 0.11,
  color: 0xcde69f,
  flowers: 0xffca48,
});
const ironweed = wild("ironweed", {
  tile: 2,
  sprays: 6,
  reach: 0.39,
  height: 0.82,
  bow: 0.54,
  width: 0.12,
  color: 0x99cd87,
  flowers: 0xe254a9,
});
const woods = [fern, grass, frond, bramble, runner, sapling, rosette, sedge, bent, dock];
const margin = [rush, grass, rush, sedge, bramble, frond, bent, rosette, sapling, goldenrod];
const wetland = [sedge, grass, rush, pickerel, ironweed, bramble, dock, grass, bramble];
type Field = ReturnType<typeof relief>;

function space(field: Field, u: number, v: number) {
  return (
    field.density(u, v) >= 0.065 &&
    field.density(u - 0.52, v) > 0 &&
    field.density(u + 0.52, v) > 0 &&
    field.density(u, v - 0.52) > 0 &&
    field.density(u, v + 0.52) > 0
  );
}

// The compiler samples bank plantings at regular intervals.
// Follow the local shore tangent, varying the length and depth of each drift.
export function plantSite(models: Instances, field: Field, site: Site) {
  const { kind, x, z, radius } = site;
  const design = kind === "rose" ? cultivars[site.variant ?? 0] : bankPlants.get(kind);
  if (!design) return false;
  if (
    site.level === undefined &&
    (kind === "tuft" || kind === "shrub" || kind === "reeds") &&
    field.shoreline(x, z) > 0.035
  ) {
    if (field.woodland(x, z)) return true;
    const rand = random("drift:" + x + "," + z);
    const bearing = Math.atan2(
      field.shoreline(x, z + 0.5) - field.shoreline(x, z - 0.5),
      field.shoreline(x + 0.5, z) - field.shoreline(x - 0.5, z),
    );
    const dx = Math.cos(bearing),
      dz = Math.sin(bearing);
    const vigor = noise(x * 0.13 + 43, z * 0.13);
    const count = 6 + Math.floor(14 * vigor * vigor + rand() * 3);
    const dominant = Math.floor(wetland.length * noise(x * 0.11, z * 0.11 + 47));
    for (let i = 0; i < count; i++) {
      const along = (rand() - 0.5) * (1.4 + vigor * 1.85),
        depth = rand() * 1.48 - 0.82;
      const u = x + dz * along + dx * depth,
        v = z - dx * along + dz * depth;
      if (field.woodland(u, v) || !space(field, u, v)) continue;
      const edge = field.shoreline(u, v);
      const plant =
        edge < 0.35
          ? rand() < 0.5
            ? frond
            : bramble
          : rand() < 0.66
            ? wetland[dominant]
            : wetland[Math.floor(rand() * wetland.length)];
      const size = (0.76 + 0.5 * rand()) * (0.8 + vigor * 0.63);
      models.place(
        plant,
        xyz(u, field.elevation(u, v) - 0.025, v),
        rand() * 6.28,
        rand() < 0.45 ? 0xf6e9ac : 0xe4ffd7,
        [size, Math.min(plant === rush ? 1.38 : 1.84, size * (0.68 + rand() * 0.64)), size],
      );
    }
    // A low skirt of spreading vegetation softens the exposed roots.
    const cover = rand() < 0.5 ? runner : sedge;
    for (let i = 0; i < count; i++) {
      const along = (rand() - 0.5) * 2.8,
        depth = rand() * 1.4 - 0.96;
      const u = x + dz * along + dx * depth,
        v = z - dx * along + dz * depth;
      if (field.woodland(u, v) || !space(field, u, v)) continue;
      const s = 0.62 + rand() * 0.72;
      models.place(cover, xyz(u, field.elevation(u, v) - 0.015, v), rand() * 6.28, 0xcddd89, [
        s,
        0.56 * s,
        s,
      ]);
    }
  } else {
    models.place(
      design,
      xyz(x, site.level ?? field.elevation(x, z), z),
      site.angle ?? x,
      kind === "tuft" ? 0xffe7ad : 0xe1f3d1,
      [radius, radius, radius],
    );
  }
  return true;
}

// Climb the actual rails. Restrict tendrils to the supported run so
// paths and openings between panels stay clear.
export function climbers(
  models: Instances,
  at: (u: number, y: number, d: number) => Point3,
  start: number,
  end: number,
  depth: number,
  height: number,
  trellis = false,
) {
  const [x, , z] = at(start, 0, depth);
  const rand = random("vine:" + x + "," + z);
  if (!trellis && rand() < 0.43) return;
  const center = start + (0.2 + rand() * 0.6) * (end - start);
  const width = Math.min((end - start) * 0.41, 0.46 + rand() * 1.18);
  const tint = rand() < 0.5 ? 0xddf397 : 0xb2e08d;
  const flowers = rand() < 0.5 ? goldenrod : ironweed;
  for (let u = center - width; u <= center + width; u += 0.36) {
    if (u < start + 0.25 || u > end - 0.25) continue;
    const top = height * (1.12 - 0.51 * ((u - center) / width) ** 2);
    for (let y = 0; y < top; y += 0.32) {
      const size = 0.51 + rand() * 0.24;
      models.place(bramble, at(u + 0.11 * Math.sin(y * 4), y, depth), rand() * 6.28, tint, [
        size,
        size * 1.55,
        size,
      ]);
    }
    if (trellis || top > height)
      models.place(runner, at(u, height - 0.08, depth), rand() * 6.28, 0xfaff94, [0.83, 1.3, 0.83]);
    if (!trellis)
      models.place(
        rand() < 0.25 ? flowers : sedge,
        at(u, 0, depth + 0.18),
        rand() * 6.28,
        0xf5fbb7,
        [0.66, 0.83, 0.66],
      );
  }
}

const meadow = [bent, sedge, runner, frond, goldenrod];
const leafTints = [0x976331, 0x886042, 0xaf8047, 0x705339, 0x735833, 0x9b8a4b];

// Compile only the tile being loaded. The ground atlas owns the woodland
// edge, including holes for paved walks, courts and service access.
export function understory(
  models: Instances,
  batch: Batch,
  terrain: Field,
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
      const woodland = terrain.woodland(x, z);
      const wet = terrain.shoreline(x, z) > 0.035;
      const bank = !woodland && wet;
      const patch = noise(x * 0.21, z * 0.21);
      if (!woodland && !bank) {
        // Habitat codes above 128 carry lawn care. Avoid bare yards, playing
        // fields and maintained lawns, and leave open meadow between drifts.
        const care = terrain.habitat(x, z);
        if (care <= 128 || care > 168 || patch < 0.73) continue;
      }
      const palette = woodland ? woods : bank ? margin : meadow;
      // Keep gaps between colonies and denser growth in sheltered patches.
      let count = 4;
      if (woodland) count = wet ? 0 : Math.max(0, Math.min(20, Math.round((patch - 0.2) * 38)));
      else if (bank) count = patch > 0.58 ? 12 : patch > 0.32 ? 7 : 2;
      if (!woodland && !count) continue;
      const scatter = random("wild:" + (cx + i) + "," + (cz + j));
      const colony = scatter(),
        reach = 0.75 + 0.61 * scatter();
      for (let n = 0; n < count; n++) {
        const radius = Math.sqrt(n / count),
          angle = n * 2.4 + colony * 6.28 + scatter() * 0.5;
        const u = x + reach * radius * Math.cos(angle),
          v = z + reach * radius * Math.sin(angle);
        if (woodland) {
          if (
            !terrain.woodland(u, v) ||
            !terrain.woodland(u - 0.37, v - 0.37) ||
            !terrain.woodland(u + 0.37, v + 0.37)
          )
            continue;
        } else {
          if (bank && (terrain.shoreline(u, v) < 0.035 || terrain.woodland(u, v))) continue;
          if (!space(terrain, u, v)) continue;
        }
        const kind = scatter() < 0.72 ? colony : scatter();
        const design = palette[Math.floor(kind * palette.length)];
        const scale = (bank ? 1.52 : 1.14) * (0.85 + 0.54 * scatter()) * (1 - 0.49 * radius);
        models.place(
          design,
          root(u, v, -0.018),
          scatter() * 6.28,
          scatter() < 0.33 ? 0xf1e0a2 : 0xdaf6c4,
          [scale, scale * (0.68 + 0.44 * scatter()), scale],
        );
      }
      if (!woodland) continue;
      const rand = random("litter:" + (cx + i) + "," + (cz + j));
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
