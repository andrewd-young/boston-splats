import * as T from "three";
import { finish as f } from "../render/geometry.ts";
import { seed, xyz, type Site } from "../generation/geography.ts";
import { Model, steel, rubber, type Instances, type Point3 } from "../render/model.ts";

const paint = 0xffffff,
  glass = 0x1d2933;
const fleet = [0x283f58, 0x777b80, 0x191d24, 0xd0cfc8, 0x78281e, 0x3a5054, 0xbcb8b1, 0x20252b];
const sedan = Object.assign(() => car(false), { distant: () => car(false, true) }),
  wagon = Object.assign(() => car(true), { distant: () => car(true, true) });
export function parkedCar(models: Instances, { x, z, angle = 0 }: Site, road: number) {
  const n = seed(x + "," + z);
  models.place(
    n % 3 === 0 ? wagon : sedan,
    xyz(x, road, z),
    angle,
    fleet[(n >>> 4) % fleet.length],
    [0.97 + (n % 6) * 0.01, 1, 0.93 + ((n >>> 8) % 12) * 0.01],
  );
}
function wheel(m: Model, s: number, z: number, sport: boolean, distant: boolean) {
  const axis: Point3 = [0, 0, (-s * Math.PI) / 2],
    center: Point3 = [s * 0.773, 0.327, z];
  m.turn(
    center,
    [
      [0.202, -0.106],
      [0.288, -0.104],
      [0.321, -0.082],
      [0.328, -0.066],
      [0.328, 0.067],
      [0.321, 0.085],
      [0.292, 0.101],
      [0.236, 0.11],
      [0.202, 0.103],
      [0.202, -0.106],
    ],
    rubber,
    f.rubber,
    axis,
    48,
  );
  if (!distant)
    for (const r of [0.251, 0.283, 0.304])
      m.add(
        new T.TorusGeometry(r, 0.002, 5, 44),
        0x242424,
        f.rubber,
        [s * (r > 0.3 ? 0.867 : 0.876), 0.327, z],
        [0, Math.PI / 2, 0],
      );
  m.turn(
    center,
    [
      [0, 0.01],
      [0.208, 0.015],
      [0.208, 0.098],
      [0.22, 0.103],
      [0.22, 0.11],
      [0.199, 0.11],
      [0.19, 0.073],
      [0, 0.07],
    ],
    0x515358,
    f.metal,
    axis,
    40,
  );
  m.add(
    new T.TorusGeometry(0.214, 0.009, distant ? 4 : 7, distant ? 20 : 48),
    steel,
    f.chrome,
    [s * 0.88, 0.327, z],
    [0, Math.PI / 2, 0],
  );
  const count = sport ? 7 : 5;
  for (let i = 0; i < count; i++)
    for (const side of [-1, 1]) {
      const a = (i * Math.PI * 2) / count + side * 0.118;
      m.block(
        [s * 0.877, 0.327 + 0.124 * Math.cos(a), z + 0.124 * Math.sin(a)],
        [0.025, 0.162, 0.023],
        0.006,
        steel,
        f.chrome,
        [a + side * 0.13, 0, 0],
      );
    }
  m.cylinder([s * 0.88, 0.327, z], 0.065, 0.032, steel, axis, 24, f.chrome);
  m.cylinder([s * 0.898, 0.327, z], 0.029, 0.009, 0x383b3e, axis);
  for (let i = 0; i < 5; i++)
    m.cylinder(
      [s * 0.897, 0.327 + 0.047 * Math.cos(i * 1.257), z + 0.047 * Math.sin(i * 1.257)],
      0.009,
      0.008,
      rubber,
      axis,
      6,
    );
}

function car(wagon: boolean, distant = false) {
  const m = new Model(distant);
  // Sections run from the sill up over the belt and into the hood.
  const width = (z: number) =>
    0.91 - 0.019 * Math.cos(z * 2.4) - 0.142 * Math.pow(Math.abs(z) / 2.25, 12);
  const belt = (z: number) =>
    0.886 - 0.034 * z - 0.15 * Math.pow(Math.abs(z) / 2.25, 8) + (wagon ? 0.046 : 0);
  const bottom = (z: number) => {
    const d = Math.abs(Math.abs(z) - 1.396);
    return d < 0.385 ? 0.327 + Math.sqrt(0.385 ** 2 - d * d) : 0.179;
  };
  m.block([0, 0.22, 0], [1.38, 0.134, 4.23], 0.063, rubber, f.rubber);
  m.patch(
    72,
    18,
    (u, v) => {
      const z = 4.5 * u - 2.25,
        t = v * 2 - 1;
      return [(width(z) - 0.042) * t, belt(z) + 0.063 * (1 - Math.abs(t) ** 5), z];
    },
    paint,
    f.paint,
  );
  for (const s of [-1, 1]) {
    const side = (z: number, t: number): Point3 => {
      const w = width(z),
        y = belt(z),
        b = bottom(z);
      return [s * (w - 0.055 * (1 - t) ** 4 - 0.042 * t ** 7), b + (y - b) * t, z];
    };
    m.patch(144, 10, (u, v) => side(4.5 * u - 2.25, v), paint, f.paint);
    for (const z of [-1.396, 1.396]) {
      wheel(m, s, z, wagon, distant);
      const lip: Point3[] = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i * Math.PI) / 24,
          p = z + 0.377 * Math.cos(a);
        lip.push([s * (width(p) - 0.02), 0.323 + 0.377 * Math.sin(a), p]);
      }
      m.tube(lip, 0.024, wagon ? rubber : paint, wagon ? f.rubber : f.paint);
      m.patch(
        36,
        1,
        (u, v) => [
          s * (0.64 + v * 0.234),
          0.327 + 0.37 * Math.sin(u * Math.PI),
          z + 0.37 * Math.cos(u * Math.PI),
        ],
        rubber,
        f.rubber,
      );
    }
    m.block(
      [s * 0.85, 0.21, 0],
      [0.076, 0.079, 2.04],
      0.022,
      wagon ? rubber : paint,
      wagon ? f.rubber : f.paint,
    );
    m.tube(
      [-0.98, -0.4, 0.4, 0.98].map((z) => side(z, 0.115)),
      0.009,
      steel,
      f.chrome,
    );
    for (const z of [-0.92, 0.092, 0.955]) {
      const seam: Point3[] = [];
      for (let i = 0; i <= 12; i++)
        seam.push(side(z + 0.045 * Math.sin((i / 12) * Math.PI), i / 12));
      m.tube(seam, 0.0045, 0x090a0b, f.rubber);
    }
    for (const z of [-0.74, 0.25]) {
      const x = width(z);
      m.block(
        [s * (x - 0.014), belt(z) - 0.118, z],
        [0.027, 0.046, 0.173],
        0.013,
        rubber,
        f.rubber,
      );
      m.block([s * (x + 0.002), belt(z) - 0.111, z], [0.041, 0.032, 0.18], 0.015, steel, f.chrome);
    }
  }

  // A common curved belt supports two distinct rooflines. Window seals
  // and pillars follow the same samples as the glazing.
  const rear = wagon ? -1.99 : -1.69,
    rearRoof = wagon ? -1.62 : -0.945,
    rise = wagon ? 0.625 : 0.546;
  function cabin(u: number, v: number, s: number): Point3 {
    const z = T.MathUtils.lerp(
      T.MathUtils.lerp(rear, 1.194, u),
      T.MathUtils.lerp(rearRoof, 0.443, u),
      v,
    );
    const w = width(z) - 0.066 - 0.147 * v - 0.03 * v * v;
    return [s * w, belt(z) + 0.038 + v * (rise + 0.044 * Math.sin(u * Math.PI)), z];
  }
  for (const s of [-1, 1]) {
    m.patch(28, 8, (u, v) => cabin(u, v, s), glass, f.window);
    for (const [v, r] of [
      [0, 0.019],
      [1, 0.027],
    ]) {
      const edge = Array.from({ length: 13 }, (_, i) => cabin(i / 12, v, s));
      m.tube(edge, r, v ? paint : steel, v ? f.paint : f.chrome);
    }
    for (const u of [0, 0.49, 1]) {
      const edge = Array.from({ length: 7 }, (_, i) => cabin(u, i / 6, s));
      m.tube(
        edge,
        u === 0 ? 0.057 : 0.035,
        u === 0.49 ? rubber : paint,
        u === 0.49 ? f.rubber : f.paint,
      );
    }
    m.tube(
      [
        [s * 0.8, 0.888, 0.942],
        [s * 0.945, 0.969, 0.904],
      ],
      0.031,
      rubber,
      f.rubber,
    );
    m.block([s * 0.971, 0.996, 0.899], [0.202, 0.112, 0.156], 0.053, paint, f.paint);
    m.block([s * 0.971, 0.99, 0.825], [0.174, 0.086, 0.018], 0.009, glass, f.window);
  }
  function span(u: number, v: number, t: number): Point3 {
    const [x, y, z] = cabin(u, v, 1);
    return [x * t, y + (0.034 + 0.023 * v) * (1 - t * t), z];
  }
  m.patch(24, 18, (u, v) => span(u, 1, 2 * v - 1), paint, f.paint);
  for (const end of [0, 1]) {
    m.patch(18, 10, (u, v) => span(end, v, 2 * u - 1), glass, f.window);
    for (const v of [0, 1])
      m.tube(
        Array.from({ length: 11 }, (_, i) => span(end, v, i * 0.2 - 1)),
        v ? 0.024 : 0.017,
        v ? paint : rubber,
        v ? f.paint : f.rubber,
      );
  }

  for (const s of [-1, 1]) {
    const z = s * 2.25;
    // Curl the end panels into the same shoulder and hood curves.
    m.patch(
      36,
      12,
      (u, v) => {
        const a = u * 2 - 1,
          edge = Math.abs(a);
        const w = width(z) - 0.055 * (1 - v) ** 4 - 0.042 * v ** 7;
        return [
          a * w,
          0.179 + v * (belt(z) - 0.179) + 0.063 * (1 - edge ** 5) * v ** 4,
          s * (2.25 + (0.038 + 0.012 * Math.sin(v * Math.PI)) * (1 - edge ** 6) * (1 - v ** 9)),
        ];
      },
      paint,
      f.paint,
    );
    for (const d of [-1, 1]) {
      const line = Array.from({ length: 17 }, (_, i): Point3 => {
        const p = s * (1.23 + i * 0.06375);
        return [
          d * (width(p) - 0.177),
          belt(p) + 0.063 * (1 - (1 - 0.135 / (width(p) - 0.042)) ** 5),
          p,
        ];
      });
      m.tube(line, 0.003, rubber, f.rubber);
    }
    m.block([0, 0.31, s * 2.182], [1.599, 0.239, 0.233], 0.102, paint, f.paint);
    m.block([0, 0.199, s * 2.193], [1.54, 0.085, 0.183], 0.04, rubber, f.rubber);
    if (s > 0) {
      m.block([0, 0.473, 2.272], [0.735, 0.304, 0.049], 0.022, rubber, f.rubber);
      for (let j = 0; j < 7; j++)
        m.block([0, 0.365 + j * 0.038, 2.31], [0.68, 0.01, 0.012], 0.004, 0x6e7175, f.chrome);
    } else m.block([0, 0.764, -2.279], [1.38, 0.026, 0.059], 0.012, steel, f.chrome);
    for (const d of [-1, 1]) {
      const glow = s > 0 ? 0x59626d : 0x94151a;
      m.block([d * 0.574, 0.602, s * 2.266], [0.423, 0.154, 0.089], 0.041, 0x181a1e);
      m.block([d * 0.574, 0.604, s * 2.283], [0.396, 0.127, 0.071], 0.036, glow, f.lens);
      for (const x of [0.464, 0.578, 0.692]) {
        m.cylinder(
          [x * d, 0.614, s * 2.318],
          0.038,
          0.01,
          s > 0 ? steel : 0xdf2321,
          [Math.PI / 2, 0, 0],
          20,
          f.lens,
        );
        m.cylinder(
          [x * d, 0.614, s * 2.325],
          0.026,
          0.006,
          s > 0 ? 0x384352 : 0x841512,
          [Math.PI / 2, 0, 0],
          20,
          f.lens,
        );
      }
      m.block(
        [d * 0.57, 0.565, s * 2.319],
        [0.327, 0.013, 0.008],
        0.004,
        s > 0 ? 0xf6f4ea : 0xeb6c42,
        f.lens,
      );
      m.tube(
        [
          [d * 0.762, 0.611, s * 2.266],
          [d * 0.8, 0.634, s * 2.167],
          [d * 0.84, 0.657, s * 2.037],
        ],
        0.026,
        s > 0 ? 0xd18627 : 0xb20f12,
        f.lens,
      );
      m.block([d * 0.64, 0.313, s * 2.28], [0.23, 0.065, 0.03], 0.015, s > 0 ? rubber : 0x8a1711);
    }
    m.label([0, 0.437, s * 2.329], 0.308, 0.15, 4, [0, s > 0 ? 0 : Math.PI, 0]);
    m.block([0, 0.437, s * 2.318], [0.353, 0.181, 0.021], 0.01, rubber);
  }
  return m.build();
}
