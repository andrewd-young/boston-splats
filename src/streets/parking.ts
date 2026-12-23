import * as T from "three";
import { finish as f } from "../render/geometry.ts";
import { seed, grade, type Site } from "../generation/geography.ts";
import { Model, steel, rubber, type Instances, type Point3 } from "../render/model.ts";

const paint = 0xffffff,
  glass = 0x19232c;
const colors = [
  0x283f58, 0x797d82, 0x15171c, 0xe3e2dc, 0x82231e, 0x344948, 0xbcb8b1, 0x20252b, 0x989da3,
  0xeeeae3, 0x40454b, 0x23334d, 0x504a46, 0x612631,
];

// All longitudinal stations are in metres from the vehicle centre, nose along +Z.
interface Body {
  length: number;
  width: number;
  wheelbase: number;
  radius: number;
  belt: number;
  height: number;
  back: number;
  roof: number;
  brow: number;
  spokes: number;
}
function design(body: Body) {
  return Object.assign(() => car(body, false), { body, distant: () => car(body, true) });
}
const hatch = design({
    length: 4.37,
    width: 1.79,
    wheelbase: 2.64,
    radius: 0.315,
    belt: 0.91,
    height: 1.45,
    back: -2.03,
    roof: -1.52,
    brow: 0.36,
    spokes: 5,
  }),
  sedan = design({
    length: 4.78,
    width: 1.84,
    wheelbase: 2.78,
    radius: 0.33,
    belt: 0.94,
    height: 1.46,
    back: -1.78,
    roof: -0.93,
    brow: 0.38,
    spokes: 10,
  }),
  utility = design({
    length: 4.57,
    width: 1.845,
    wheelbase: 2.66,
    radius: 0.356,
    belt: 1.04,
    height: 1.68,
    back: -2.16,
    roof: -1.78,
    brow: 0.61,
    spokes: 6,
  }),
  wagon = design({
    length: 4.81,
    width: 1.86,
    wheelbase: 2.8,
    radius: 0.342,
    belt: 0.97,
    height: 1.55,
    back: -2.27,
    roof: -1.91,
    brow: 0.44,
    spokes: 8,
  }),
  fastback = design({
    length: 4.69,
    width: 1.85,
    wheelbase: 2.84,
    radius: 0.338,
    belt: 0.93,
    height: 1.43,
    back: -2.09,
    roof: -0.77,
    brow: 0.47,
    spokes: 9,
  });
const fleet = [hatch, sedan, utility, wagon, sedan, utility, fastback, utility];
function vehicle(id: string) {
  return fleet[(seed("body:" + id) >>> 12) % fleet.length];
}
export function carDimensions(x: number, z: number) {
  return vehicle(x + "," + z).body;
}
// Fit a rigid plane to the four tire contacts. Map z points opposite world Z.
// Average each axle and each side so a grade break doesn't twist the chassis.
const axleOffset = 0.045,
  tireInset = 0.128;
export function carPose(
  x: number,
  z: number,
  angle: number,
  level: (x: number, z: number) => number,
) {
  const { width, wheelbase } = carDimensions(x, z);
  const w = width / 2 - tireInset,
    l = wheelbase / 2;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const height = (u: number, v: number) =>
    level(x + c * u + s * (v + axleOffset), z + s * u - c * (v + axleOffset));
  const a = height(-w, -l),
    b = height(w, -l),
    d = height(-w, l),
    e = height(w, l);
  const across = (b + e - a - d) / (4 * w),
    along = (d + e - a - b) / (4 * l);
  const forward = new T.Vector3(s, along, c).normalize();
  const up = forward
    .clone()
    .cross(new T.Vector3(c, across, -s))
    .normalize();
  const right = up.clone().cross(forward);
  return new T.Matrix4()
    .makeBasis(right, up, forward)
    .setPosition(x, (a + b + d + e) / 4 - along * axleOffset, -z);
}
export function parkedCar(
  models: Instances,
  { x, z, angle = 0, level }: Site,
  road: (x: number) => number,
) {
  const id = x + "," + z;
  models.placeMatrix(
    vehicle(id),
    carPose(x, z, angle, (u, v) => grade(u, v) + (level ?? road(u))),
    colors[(seed("finish:" + id) >>> 8) % colors.length],
  );
}

function wheel(
  m: Model,
  s: number,
  z: number,
  w: number,
  { radius: r, spokes }: Body,
  far: boolean,
) {
  const axis: Point3 = [0, 0, (-s * Math.PI) / 2],
    x = w - tireInset;
  const at = (d: number): Point3 => [s * (x + d), r, z];
  const rim = r * 0.646;
  m.turn(
    at(0),
    [
      [rim, -0.105],
      [r * 0.93, -0.1],
      [r, -0.069],
      [r, 0.069],
      [r * 0.94, 0.097],
      [r * 0.82, 0.111],
      [rim, 0.108],
      [rim, -0.105],
    ],
    rubber,
    f.rubber,
    axis,
    far ? 12 : 32,
  );
  m.turn(
    at(0),
    [
      [0, 0.067],
      [rim - 0.012, 0.067],
      [rim - 0.012, 0.11],
      [rim, 0.11],
      [rim, 0.068],
    ],
    0x58595b,
    f.metal,
    axis,
    far ? 12 : 28,
  );
  if (far) {
    m.cylinder(at(0.09), rim * 0.79, 0.014, 0x999a99, axis, 10, f.metal);
    return;
  }
  m.turn(
    at(0),
    [
      [rim - 0.015, 0.109],
      [rim, 0.114],
      [rim + 0.004, 0.105],
    ],
    steel,
    f.chrome,
    axis,
    32,
  );
  for (let i = 0; i < spokes; i++) {
    const a = (i * 2 * Math.PI) / spokes;
    m.patch(
      2,
      2,
      (u, v) => {
        const d = 0.042 + v * (rim - 0.05),
          t = (u - 0.5) * (spokes > 7 ? 0.031 : 0.057) * (1 - 0.37 * v) + 0.022 * v;
        return [
          s * (x + 0.104 + 0.009 * Math.sin(v * Math.PI)),
          r + d * Math.cos(a) - t * Math.sin(a),
          z + d * Math.sin(a) + t * Math.cos(a),
        ];
      },
      steel,
      f.chrome,
    );
  }
  m.cylinder(at(0.094), 0.057, 0.033, steel, axis, 16, f.chrome);
  m.cylinder(at(0.113), 0.028, 0.006, 0x383b3e, axis, 12);
}

function car(body: Body, far: boolean) {
  const m = new Model(far),
    { length, width, wheelbase, radius: r, belt, height, back, roof, brow } = body;
  const L = length / 2 - 0.045,
    w = width / 2,
    tall = height > 1.6,
    longRoof = roof < -1.6;
  const axles = [axleOffset - wheelbase / 2, axleOffset + wheelbase / 2],
    arch = r + (tall ? 0.068 : 0.041),
    sill = tall ? 0.225 : 0.164;
  const shoulder = (z: number) => belt - 0.041 * z - 0.088 * (z / L) ** 8;
  const breadth = (z: number) => w - 0.018 * Math.cos(z * 2.35) - 0.135 * (z / L) ** 12;
  const edge = (z: number, v: number) =>
    breadth(z) - 0.045 * (1 - v) ** 3 - 0.036 * v ** 7 + 0.012 * Math.exp(-((v - 0.79) ** 2) * 240);
  const hood = (z: number, t: number): Point3 => [
    t * edge(z, 1),
    shoulder(z) + 0.059 * (1 - t ** 6),
    z,
  ];
  const end = (s: number, t: number, v: number): Point3 => [
    t * edge(s * L, v),
    T.MathUtils.lerp(sill, shoulder(s * L), v) + 0.059 * (1 - t ** 6) * v ** 4,
    s * (L + (0.061 + 0.033 * Math.exp(-((v - 0.28) ** 2) * 72)) * (1 - t ** 4) * (1 - v ** 6)),
  ];
  const box = (at: Point3, size: Point3, color: number, kind: number) =>
    m.add(new T.BoxGeometry(...size), color, kind, at);
  box([0, sill + 0.048, 0], [width - 0.43, 0.12, length - 0.32], rubber, f.rubber);
  m.patch(36, 12, (u, v) => hood((2 * u - 1) * L, 2 * v - 1), paint, f.autoPaint);
  // Include both jambs of each wheel opening explicitly, even on the shadow mesh.
  const stations: [number, number][] = [];
  function line(a: number, b: number, n: number) {
    for (let i = 0; i <= n; i++) stations.push([T.MathUtils.lerp(a, b, i / n), sill]);
  }
  let start = -L;
  for (const z of axles) {
    line(start, z - arch, far ? 4 : 9);
    const count = far ? 10 : 22;
    for (let i = 0; i <= count; i++) {
      const a = (i * Math.PI) / count;
      stations.push([z - arch * Math.cos(a), r + arch * Math.sin(a)]);
    }
    start = z + arch;
  }
  line(start, L, far ? 4 : 9);
  const nose = brow + (tall ? 0.63 : 0.81);
  function cabin(u: number, v: number, s: number): Point3 {
    const z = T.MathUtils.lerp(T.MathUtils.lerp(back, nose, u), T.MathUtils.lerp(roof, brow, u), v);
    const x = edge(z, 1) - 0.024 - (tall ? 0.14 : 0.177) * v ** 1.45;
    return [
      s * x,
      T.MathUtils.lerp(shoulder(z) + 0.006, height - 0.058 - 0.055 * (2 * u - 1) ** 2, v),
      z,
    ];
  }
  function span(u: number, v: number, t: number): Point3 {
    const [x, y, z] = cabin(u, v, 1);
    return [
      x * t,
      y + (0.047 + 0.011 * v) * (1 - t * t),
      z + (2 * u - 1) * 0.092 * (1 - t * t) * (1 - v),
    ];
  }
  m.patch(14, 10, (u, v) => span(u, 1, 2 * v - 1), paint, f.autoPaint);
  for (const u of [0, 1]) {
    m.patch(16, 6, (t, v) => span(u, v, 2 * t - 1), glass, f.window);
    if (!far && u === 1) {
      // Follow the actual curvature of each windshield. Blades sit above
      // their pivots with a slight overlap at the centre.
      for (const offset of [-0.42, 0.36]) {
        const blade = (t: number, v: number): Point3 => {
          const [x, y, z] = span(1, v, t);
          return [x, y + 0.012, z + 0.018];
        };
        m.tube(
          [blade(offset - 0.4, 0.115), blade(offset, 0.138), blade(offset + 0.38, 0.194)],
          0.012,
          rubber,
          f.rubber,
        );
        m.tube(
          [blade(offset + 0.23, 0.007), blade(offset + 0.12, 0.092), blade(offset, 0.14)],
          0.014,
          0x343738,
        );
      }
    }
    if (!far)
      for (const v of [0, 1])
        m.patch(
          16,
          1,
          (t, a) => {
            const p = span(u, v + (a - v) * 0.028, 2 * t - 1);
            p[2] += (2 * u - 1) * 0.009;
            return p;
          },
          v ? paint : rubber,
          v ? f.autoPaint : f.rubber,
        );
  }
  for (const s of [-1, 1]) {
    const side = (z: number, b: number, t: number): Point3 => [
      s * edge(z, t),
      T.MathUtils.lerp(b, shoulder(z), t),
      z,
    ];
    m.patch(
      (stations.length - 1) * (far ? 2 : 1),
      far ? 8 : 10,
      (u, v) => {
        const [z, b] = stations[Math.round(u * (stations.length - 1))];
        return side(z, b, v);
      },
      paint,
      f.autoPaint,
    );
    for (const z of axles) {
      wheel(m, s, z, w, body, far);
      m.patch(
        20,
        1,
        (u, v) => [
          s * (w - 0.29 + 0.256 * v),
          r + arch * Math.sin(u * Math.PI),
          z + arch * Math.cos(u * Math.PI),
        ],
        rubber,
        f.rubber,
      );
      if (!far)
        m.patch(
          22,
          2,
          (u, v) => {
            const a = u * Math.PI,
              d = arch + v * (tall ? 0.043 : 0.016),
              p = z + d * Math.cos(a);
            return [s * (edge(p, 0) + 0.015 + 0.012 * v), r + d * Math.sin(a), p];
          },
          tall ? rubber : paint,
          tall ? f.rubber : f.autoPaint,
        );
    }
    box(
      [s * (w - 0.055), sill + 0.035, 0.045],
      [0.082, 0.078, wheelbase - 2 * arch],
      tall ? rubber : paint,
      tall ? f.rubber : f.autoPaint,
    );
    m.patch(18, 6, (u, v) => cabin(u, v, s), glass, f.window);
    // Broad rear sail panel, black B pillar and a separate quarter light on estates.
    const post = longRoof ? 0.57 : 0.48;
    // Wrap the A pillar onto the windshield so the glass has a painted border head-on.
    m.patch(
      2,
      8,
      (u, v) => {
        const p = span(1, v, s * (1 - u * 0.063));
        p[2] += 0.012;
        return p;
      },
      paint,
      f.autoPaint,
    );
    for (const [a, b] of [
      [0, longRoof ? 0.064 : 0.105],
      [post - 0.021, post + 0.021],
      [0.966, 1],
      ...(longRoof ? [[0.217, 0.241]] : []),
    ]) {
      const trim = a > 0 && b < 1;
      m.patch(
        4,
        6,
        (u, v) => {
          const p = cabin(T.MathUtils.lerp(a, b + (a === 0 ? 0.046 * (1 - v) : 0), u), v, s);
          p[0] += s * 0.009;
          return p;
        },
        trim ? rubber : paint,
        trim ? f.rubber : f.autoPaint,
      );
    }
    for (const v of [0, 1]) {
      m.patch(
        18,
        2,
        (u, t) => {
          // Round the roof edge into the glass instead of leaving a vertical fin.
          if (v) {
            const p = cabin(u, 1 - 0.074 * (1 - t), s);
            p[0] += s * 0.012 * (1 - t);
            p[1] += 0.006 * Math.sin(t * Math.PI);
            return p;
          }
          const p = cabin(u, 0, s);
          p[0] += s * 0.012;
          p[1] += (t - 0.5) * 0.05;
          return p;
        },
        v ? paint : rubber,
        v ? f.autoPaint : f.rubber,
      );
    }
    if (longRoof)
      m.tube(
        [roof + 0.14, roof + 0.38, brow - 0.32, brow - 0.12].map((z, i): Point3 => [
          s * 0.525,
          height + (i === 0 || i === 3 ? -0.073 : 0.008),
          z,
        ]),
        0.025,
        rubber,
        f.rubber,
      );
    // Keep the mirror silhouette when the detailed housing drops out.
    if (far) {
      box([s * (w + 0.046), shoulder(0.86) + 0.105, 0.82], [0.26, 0.118, 0.16], paint, f.autoPaint);
      continue;
    }
    const join = cabin(post, 0, s)[2];
    for (const z of [axles[0] + arch + 0.022, join, axles[1] - arch - 0.018]) {
      m.patch(
        1,
        10,
        (u, v) => {
          const p = side(z + 0.007 * u + 0.023 * Math.sin(v * Math.PI), sill, v);
          p[0] += s * 0.003;
          return p;
        },
        rubber,
        f.rubber,
      );
    }
    for (const z of [axles[0] + arch + 0.18, join + 0.17]) {
      box([s * breadth(z), shoulder(z) - 0.112, z], [0.021, 0.041, 0.165], rubber, f.rubber);
      m.add(new T.SphereGeometry(1, 10, 5).scale(0.023, 0.017, 0.088), paint, f.autoPaint, [
        s * (breadth(z) + 0.012),
        shoulder(z) - 0.103,
        z,
      ]);
    }
    const y = shoulder(0.86);
    m.tube(
      [
        [s * (w - 0.092), y + 0.015, 0.871],
        [s * (w + 0.041), y + 0.088, 0.829],
      ],
      0.026,
      rubber,
      f.rubber,
    );
    m.add(new T.SphereGeometry(1, 14, 8).scale(0.117, 0.066, 0.089), paint, f.autoPaint, [
      s * (w + 0.069),
      y + 0.105,
      0.82,
    ]);
    m.add(new T.SphereGeometry(1, 12, 6).scale(0.093, 0.049, 0.014), glass, f.window, [
      s * (w + 0.069),
      y + 0.104,
      0.766,
    ]);
  }
  for (const s of [-1, 1]) {
    m.patch(20, 8, (u, v) => end(s, u * 2 - 1, v), paint, f.autoPaint);
    const front = s > 0;
    function fascia(
      left: number,
      right: number,
      low: number,
      high: number,
      lift: number,
      color: number,
      kind: number,
      depth = 0.007,
    ) {
      m.patch(
        10,
        4,
        (u, v) => {
          const t = T.MathUtils.lerp(left, right, u);
          const p = end(s, t, T.MathUtils.lerp(low, high, v) + lift * t * t);
          p[2] += s * depth;
          return p;
        },
        color,
        kind,
      );
    }
    fascia(-1, 1, 0, 0.103, 0.022, rubber, f.rubber);
    if (front) {
      const closedNose = roof > -0.85;
      const grille = tall ? 0.53 : closedNose ? 0.59 : longRoof ? 0.4 : roof > -1 ? 0.43 : 0.49;
      const grilleHeight = tall ? 0.58 : closedNose ? 0.25 : longRoof ? 0.33 : 0.44;
      if (!closedNose) {
        fascia(-0.49, 0.49, 0.658, longRoof ? 0.84 : 0.762, 0.035, rubber, f.rubber, 0.012);
        fascia(-0.49, 0.49, 0.658, 0.68, 0.035, steel, f.chrome, 0.019);
        if (!far)
          m.add(new T.SphereGeometry(1, 12, 6).scale(0.071, 0.035, 0.012), steel, f.chrome, [
            0,
            T.MathUtils.lerp(sill, shoulder(L), 0.74) + 0.017,
            L + 0.071,
          ]);
      }
      m.patch(
        12,
        6,
        (u, v) => {
          const p = end(
            s,
            (2 * u - 1) * (grille + (tall ? 0.043 : -0.14) * (v - 0.5)),
            0.17 + v * grilleHeight,
          );
          p[2] += s * 0.01;
          return p;
        },
        rubber,
        f.rubber,
      );
      if (!far)
        for (let j = 0; j < 5; j++)
          fascia(
            -grille + 0.072,
            grille - 0.072,
            0.195 + j * grilleHeight * 0.19,
            0.206 + j * grilleHeight * 0.19,
            0,
            0x676868,
            f.metal,
            0.016,
          );
    } else fascia(-0.81, 0.81, 0.64, 0.666, 0.065, steel, f.chrome);
    for (const d of [-1, 1]) {
      if (front) {
        // The crease at u=.6 is shared by the lens and all its inserts. Carry
        // the face around the bumper onto the fender without a separate side box.
        const slim = roof > -0.85,
          inset = tall ? 0.55 : slim ? 0.405 : 0.46;
        function lens(u: number, v: number, depth: number): Point3 {
          const face = Math.min(1, u / 0.6),
            wrap = Math.max(0, (u - 0.6) / 0.4);
          const top = (slim ? 0.835 : tall ? 0.843 : 0.804) + 0.106 * face + 0.031 * wrap;
          const opening =
            (tall ? 0.232 : slim ? 0.146 : 0.197) * (0.27 + 0.73 * Math.sin(Math.PI * u) ** 0.57);
          const h = top - opening * (1 - v);
          const z = L - wrap * (tall ? 0.31 : slim ? 0.47 : 0.38);
          const p = end(1, d * T.MathUtils.lerp(inset, 1, face), h);
          if (wrap > 0) {
            p[0] = d * edge(z, h);
            p[1] = T.MathUtils.lerp(sill, shoulder(z), h);
            p[2] = z;
          }
          const bevel = (T.MathUtils.smoothstep(u, 0.44, 0.73) * Math.PI) / 2;
          const offset = 0.012 + depth + 0.009 * Math.sin(Math.PI * v);
          p[0] += d * offset * Math.sin(bevel);
          p[2] += offset * Math.cos(bevel);
          return p;
        }
        m.patch(20, 6, (u, v) => lens(u, v, 0), 0x12171d, f.lens);
        // A continuous hooked guide under the reflector, with the amber
        // marker confined to the outside corner. Parked lamps stay unlit.
        m.patch(
          16,
          2,
          (u, v) => {
            const t = 0.04 + 0.8 * u;
            const bend = slim
              ? 0.43 * T.MathUtils.smoothstep(t, 0.39, 0.8)
              : tall
                ? 0.08
                : 0.26 * (1 - T.MathUtils.smoothstep(t, 0.04, 0.19));
            return lens(t, (tall ? 0.72 : 0.104) + bend + v * 0.105, 0.005);
          },
          0xc4cdd0,
          f.lens,
        );
        m.patch(
          6,
          2,
          (u, v) => lens(0.69 + 0.246 * u, 0.51 + 0.18 * u + v * (0.33 - 0.22 * u), 0.006),
          0xb86018,
          f.lens,
        );
        if (!far) {
          const cells = slim ? 4 : tall ? 2 : 3;
          for (let i = 0; i < cells; i++) {
            const x = 0.095 + (i * 0.46) / cells;
            // Fluted cups under the clear lens catch the local sky and shopfronts.
            m.patch(
              6,
              4,
              (u, v) => {
                const t = x + (0.46 / cells - 0.012) * u;
                const h = (tall ? 0.215 : slim ? 0.46 : 0.354) + v * (slim ? 0.294 : 0.414);
                return lens(t, h, 0.01 - 0.006 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
              },
              i === 0 ? 0x59606a : 0x79818a,
              f.chrome,
            );
          }
          m.patch(
            16,
            1,
            (u, v) => lens(0.04 + 0.8 * u, 0.91 + 0.032 * v, 0.005),
            0x9da2a4,
            f.chrome,
          );
        }
      } else {
        const inner = d * 0.36,
          low = 0.65;
        fascia(inner, d * 0.991, low, low + 0.193, 0.111, rubber, f.rubber, 0.012);
        fascia(
          inner + d * 0.018,
          d * 0.978,
          low + 0.021,
          low + 0.17,
          0.111,
          0x9f1018,
          f.lens,
          0.019,
        );
        fascia(
          inner + d * 0.031,
          d * 0.958,
          low + 0.118,
          low + 0.15,
          0.111,
          0xed3931,
          f.lens,
          0.024,
        );
        m.patch(
          8,
          2,
          (u, v) => {
            const z = -(L - u * 0.39),
              t = low + 0.125 + 0.138 * v + 0.092 * u * (1 - v);
            return [d * (edge(z, t) + 0.006), T.MathUtils.lerp(sill, shoulder(z), t), z];
          },
          0xa7191c,
          f.lens,
        );
      }
      fascia(
        d * 0.64,
        d * 0.91,
        0.235,
        0.235 + (front ? 0.152 : 0.052),
        0.015,
        front ? rubber : 0x991413,
        f.rubber,
      );
      if (!far) {
        const limit = front ? nose + 0.08 : Math.abs(back) + 0.06;
        m.patch(
          12,
          1,
          (u, v) => {
            const p = hood(s * T.MathUtils.lerp(limit, L, u), d * (0.781 + 0.009 * v));
            p[1] += 0.003;
            return p;
          },
          rubber,
          f.rubber,
        );
      }
    }
    const plateY = sill + (shoulder(s * L) - sill) * (front ? 0.37 : 0.45);
    box([0, plateY, s * (L + 0.099)], [0.345, 0.177, 0.041], rubber, f.rubber);
    m.label([0, plateY, s * (L + 0.122)], 0.305, 0.152, 4, [0, front ? 0 : Math.PI, 0]);
  }
  return m.build();
}
