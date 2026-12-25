import * as T from "three";
import { finish as f } from "../render/geometry.ts";
import { Model, rubber, steel, type Point3 } from "../render/model.ts";
import type { Body, Outline } from "./body.ts";

const { lerp, smoothstep } = T.MathUtils;
const plastic = 0x3a3c40,
  carpet = 0x26272a,
  headliner = 0x77746e;

// A closed upholstered pad between two points on the car's centre plane.
// Raised bolsters face up on a cushion and forward on a backrest.
function pad(
  m: Model,
  x: number,
  half: number,
  [y0, z0]: [number, number],
  [y1, z1]: [number, number],
  depth: number,
  color: number,
  kind: number,
  bolster = 0,
) {
  const length = Math.hypot(y1 - y0, z1 - z0),
    ny = (z0 - z1) / length,
    nz = (y1 - y0) / length;
  const round = (a: number, power: number) => Math.sign(a) * Math.abs(a) ** power;
  m.patch(
    14,
    6,
    (u, v) => {
      const a = u * 2 * Math.PI,
        end = Math.max(0, 1 - Math.abs(2 * v - 1) ** 5) ** 0.4;
      const across = round(Math.cos(a), 0.45) * (0.88 + 0.12 * end),
        out = round(Math.sin(a), 0.7);
      const lift = end * depth * (out + (out > 0 ? bolster * across ** 4 : 0));
      return [x + half * across * end, lerp(y0, y1, v) + ny * lift, lerp(z0, z1, v) + nz * lift];
    },
    color,
    kind,
  );
}

// Everything visible through the glass, in the body's own coordinates. The
// driver sits on +X, the left side when facing along the nose.
export function interior(body: Body, shape: Outline, far: boolean) {
  const m = new Model(far);
  const { belt, brow, upholstery } = body;
  const { sill, nose, post, pillars, pillar, longRoof, shoulder, edge, cabin, span } = shape;
  const floor = sill + 0.125,
    seat = belt - 0.36,
    rear = longRoof ? -0.72 : -0.64,
    bench = rear - 0.62,
    dash = brow + 0.17;
  const block = (at: Point3, size: Point3, color: number, kind = f.rubber) =>
    m.block(at, size, 0, color, kind);

  block([0, floor - 0.01, (bench + nose) / 2], [body.width - 0.2, 0.02, nose - bench], carpet);
  // Cover the wheelhouses and load floor up to the rear glass.
  m.patch(
    4,
    6,
    (u, v) => {
      const [, , back] = span(0, 0, 2 * v - 1);
      const z = lerp(back + 0.01, bench + 0.02, u);
      return [(2 * v - 1) * (edge(z, 1) - 0.03), shoulder(z) - 0.035, z];
    },
    plastic,
    f.rubber,
  );
  // Soft dashboard top, rolled rear edge and knee panel in one sheet.
  m.patch(
    12,
    10,
    (u, v) => {
      const t = 2 * u - 1,
        front = span(1, 0, t)[2] - 0.012;
      const roll = Math.max(0, (v - 0.5) / 0.5);
      const z = v < 0.5 ? lerp(front, dash, v * 2) : dash + 0.17 * roll * roll;
      const y =
        shoulder(z) + 0.04 * Math.sin(Math.min(1, v * 2) * Math.PI * 0.5) - 0.41 * roll ** 1.5;
      return [t * (edge(z, 1) - 0.045), y, z];
    },
    plastic,
    f.rubber,
  );
  m.patch(
    8,
    4,
    (u, v) => {
      const [x, y, z] = span(u, 1, (2 * v - 1) * 0.985);
      return [x, y - 0.024, z];
    },
    headliner,
    f.rubber,
  );
  for (const s of [-1, 1]) {
    const card = (z: number, v: number, inset = 0.055): Point3 => [
      s * (edge(z, v) - inset),
      lerp(floor, shoulder(z) - 0.004, v),
      z,
    ];
    m.patch(12, 6, (u, v) => card(lerp(body.back, nose, u), v), plastic, f.rubber);
    // Back the paint that wraps from the front pillar onto the windshield.
    m.patch(
      2,
      6,
      (u, v) => {
        const p = span(1, v, s * (1 - u * 0.066));
        p[2] -= 0.008;
        return p;
      },
      headliner,
      f.rubber,
    );
    // Cloth insert, armrest and pull above it on each of the two doors.
    for (const [a, b] of [
      [rear - 0.12, -0.36],
      [-0.2, dash - 0.02],
    ]) {
      m.patch(4, 2, (u, v) => card(lerp(a, b, u), 0.56 + 0.28 * v, 0.064), upholstery, f.rubber);
      block(
        [s * (edge(0, 0.5) - 0.095), belt - 0.27, (a + b) / 2],
        [0.09, 0.045, (b - a) * 0.72],
        plastic,
      );
    }
    // Trim behind the painted pillars.
    for (const bar of pillars)
      m.patch(
        2,
        4,
        (u, v) => {
          const p = pillar(bar, u, v, s);
          p[0] -= s * 0.012;
          return p;
        },
        headliner,
        f.rubber,
      );

    const x = s * 0.375;
    pad(m, x, 0.255, [seat, -0.2], [seat + 0.035, 0.33], 0.085, upholstery, f.rubber, 0.4);
    pad(m, x, 0.245, [seat, -0.15], [belt + 0.17, -0.37], 0.07, upholstery, f.rubber, 0.55);
    pad(m, x, 0.13, [belt + 0.19, -0.375], [belt + 0.36, -0.385], 0.05, upholstery, f.rubber);
    pad(
      m,
      x,
      0.12,
      [belt + 0.03, bench + 0.035],
      [belt + 0.2, bench + 0.02],
      0.045,
      upholstery,
      f.rubber,
    );
    if (far) continue;
    for (const d of [-0.045, 0.045])
      m.tube(
        [
          [x + d, belt + 0.12, -0.36],
          [x + d, belt + 0.23, -0.38],
        ],
        0.007,
        steel,
        f.chrome,
      );
    // The unused belt hangs from its guide on the B pillar.
    const guide = cabin(post, 0.72, s);
    m.tube(
      [
        [guide[0] - s * 0.03, guide[1], guide[2]],
        [s * (edge(0, 1) - 0.1), belt - 0.05, guide[2] + 0.03],
        [s * (edge(0, 0.5) - 0.085), seat - 0.12, guide[2] + 0.05],
      ],
      0.013,
      0x33353a,
      f.rubber,
    );
  }
  const middle = body.width / 2 - 0.22;
  pad(
    m,
    0,
    middle,
    [seat, bench + 0.12],
    [seat + 0.035, rear + 0.05],
    0.085,
    upholstery,
    f.rubber,
    0.12,
  );
  pad(m, 0, middle, [seat, bench + 0.17], [belt + 0.02, bench], 0.075, upholstery, f.rubber, 0.12);

  block([0, (floor + seat) / 2, 0.16], [0.2, seat - floor + 0.05, 0.86], plastic);
  block([0, shoulder(dash) + 0.075, dash + 0.035], [0.27, 0.155, 0.016], 0x0b0e12);
  // Instrument hood, wheel and column in front of the driver.
  pad(
    m,
    0.375,
    0.17,
    [belt + 0.01, dash + 0.06],
    [belt + 0.055, dash + 0.02],
    0.045,
    rubber,
    f.rubber,
  );
  const wheel: Point3 = [0.375, belt - 0.035, dash - 0.15];
  const tilt: Point3 = [0.42, 0, 0];
  m.add(
    new T.TorusGeometry(0.182, 0.015, far ? 3 : 7, far ? 10 : 26),
    rubber,
    f.rubber,
    wheel,
    tilt,
  );
  block([0.375, belt - 0.075, dash - 0.05], [0.09, 0.08, 0.2], plastic);
  m.block(wheel, [0.34, 0.035, 0.018], 0, plastic, f.rubber, tilt);
  if (!far) {
    m.block(
      [0.375, belt - 0.05, dash - 0.158],
      [0.13, 0.105, 0.035],
      0.017,
      plastic,
      f.rubber,
      tilt,
    );
    m.tube(
      [
        [0, seat, 0.27],
        [0, seat + 0.1, 0.3],
      ],
      0.018,
      rubber,
      f.rubber,
    );
    for (const x of [-0.62, -0.19, 0.19, 0.62])
      block([x, shoulder(dash) - 0.025, dash - 0.001], [0.13, 0.05, 0.012], 0x0b0c0d);
    const [, y, z] = span(1, 0.87, 0);
    block([0, y - 0.045, z - 0.075], [0.235, 0.062, 0.022], rubber);
    block([0, y - 0.012, z - 0.035], [0.022, 0.05, 0.06], rubber);
  }
  // The roof and doors close off most of the sky. Bake the falloff toward
  // the footwells because the street probe has no samples inside a car.
  const g = m.build(),
    { position, color } = g.attributes;
  for (let i = 0; i < position.count; i++) {
    const open = 0.45 + 0.75 * smoothstep(position.getY(i), floor, belt + 0.12);
    color.setXYZ(i, color.getX(i) * open, color.getY(i) * open, color.getZ(i) * open);
  }
  return g;
}

// Vertex colour stores transmission. Rear windows on tall bodies and estates
// have privacy glass. Every triangle faces out so a view through the car adds
// one reflection instead of blending both sides.
export function glass(body: Body, shape: Outline) {
  const m = new Model(),
    { post, longRoof, cabin, span } = shape;
  const clear = 0xd2dad6,
    privacy = 0x7d8584;
  const rear = longRoof ? privacy : clear;
  for (const u of [0, 1])
    m.patch(16, 6, (t, v) => span(u, v, 2 * t - 1), u ? clear : rear, f.window);
  for (const s of [-1, 1])
    for (const [a, b, tint] of [
      [0, post, rear],
      [post, 1, clear],
    ])
      m.patch(9, 6, (u, v) => cabin(lerp(a, b, u), v, s), tint, f.window);
  const g = m.build();
  g.deleteAttribute("course");
  const index = g.index!,
    { position, normal } = g.attributes;
  const p = new T.Vector3(),
    n = new T.Vector3(),
    centre = new T.Vector3(0, body.belt - 0.2, (body.back + shape.nose) / 2);
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(normal, i);
    if (n.dot(p.fromBufferAttribute(position, i).sub(centre)) < 0) {
      n.negate();
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(position, index.getX(i));
    b.fromBufferAttribute(position, index.getX(i + 1)).sub(a);
    c.fromBufferAttribute(position, index.getX(i + 2)).sub(a);
    n.fromBufferAttribute(normal, index.getX(i));
    if (b.cross(c).dot(n) < 0) {
      const swap = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, swap);
    }
  }
  return g;
}
