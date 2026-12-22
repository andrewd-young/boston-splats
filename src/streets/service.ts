import { finish, frame, type Batch } from "../render/geometry.ts";
import { Model, iron, steel } from "../render/model.ts";
import type { Cable, Sidewalk } from "../generation/streets.ts";

const lines = [
  [-0.68, 8.53, 0.47, 0.014],
  [0, 8.53, 0.5, 0.014],
  [0.68, 8.53, 0.48, 0.014],
  [0.154, 7.04, 0.7, 0.027],
  [-0.154, 6.48, 0.87, 0.021],
];

export function utilityPole() {
  const m = new Model();
  m.turn(
    [0, 0, 0],
    [
      [0.162, -0.12],
      [0.142, 1],
      [0.099, 8.78],
      [0, 8.8],
    ],
    0x76563d,
    finish.bark,
  );
  m.block([0, 8.31, 0], [1.78, 0.134, 0.142], 0.008, 0x785435, finish.wood);
  for (const s of [-1, 1])
    m.tube(
      [
        [0, 7.64, 0.09],
        [s * 0.56, 8.29, 0.065],
      ],
      0.02,
      steel,
    );
  for (const [x, y] of lines) {
    m.cylinder([x, y - 0.087, 0], 0.039, 0.19, iron);
    for (let i = 0; i < 3; i++) m.cylinder([x, y - 0.062 + i * 0.029, 0], 0.068, 0.016, 0x8c9d91);
  }
  for (const h of [6.38, 6.97, 7.58, 8.1]) m.cylinder([0, h, 0], 0.123, 0.05, 0x57534a);
  m.block([0.15, 2.66, 0], [0.153, 0.55, 0.242], 0.019, 0x8a8780);
  m.tube(
    [
      [0.149, 0, 0],
      [0.149, 2.46, 0],
    ],
    0.018,
    0x979485,
  );
  m.tube(
    [
      [0.144, 2.9, 0],
      [0.13, 6.47, 0],
    ],
    0.012,
    iron,
  );
  return m.build();
}

// A shallow parabolic span approximates the catenary at street scale.
// Crossed strips keep thin wires visible when viewed directly from below.
export function wires(batch: Batch, { a, b, drop }: Cable) {
  const { at, length } = frame(batch, a, b);
  const conductors = drop
    ? [
        [0, 6.48, 0.96, 0.016],
        [0.056, 6.48, 1.15, 0.011],
      ]
    : lines;
  for (const [x, h, sag, r] of conductors) {
    function point(i: number, y: number, d: number) {
      const t = i / 16;
      return at(
        length * t,
        h + y - (drop ? 0.61 * t : 0) - (4 * t * (1 - t) * sag * length) / 25,
        d - x,
      );
    }
    for (let i = 0; i < 16; i++) {
      for (const [y, d] of [
        [r, 0],
        [0, r],
      ])
        batch.quad(
          point(i, -y, -d),
          point(i + 1, -y, -d),
          point(i + 1, y, d),
          point(i, y, d),
          0x201f1b,
        );
    }
  }
}

export function sidewalk(batch: Batch, { x, z, angle, depth }: Sidewalk) {
  const { at } = frame(batch, [x, z], [x + Math.cos(angle), z + Math.sin(angle)]);
  const joint = (l: number, r: number, b: number, t: number) =>
    batch.quad(at(l, 0.004, b), at(r, 0.004, b), at(r, 0.004, t), at(l, 0.004, t), 0x766f63);
  const edge = depth >= 2.8 ? 1.32 : 0.41;
  joint(-3.17, 3.17, edge, edge + 0.018);
  for (const u of [-3.166, -1.585, 0, 1.585]) joint(u, u + 0.016, 0.2, depth);
}

const black = 0x242323;
// One landing per window level. The upper run opens onto the outer
// half of the deck, leaving a passage along the wall.
export function landing() {
  const m = new Model();
  for (const z of [0.15, 0.68, 1.37]) m.block([0, 0, z], [3.94, 0.125, 0.068], 0.004, black);
  for (const s of [-1, 1]) {
    m.tube(
      [
        [s * 1.74, -0.89, 0.03],
        [s * 1.74, 0, 1.33],
      ],
      0.034,
      black,
    );
    for (const h of [0.51, 1.04])
      m.tube(
        [
          [s * 1.95, h, 0.04],
          [s * 1.95, h, 1.37],
        ],
        0.019,
        black,
      );
    for (let i = 0; i < 9; i++)
      m.cylinder([s * 1.95, 0.52, 0.09 + i * 0.16], 0.012, 1.04, black, undefined, 8);
  }
  for (let i = 0; i < 34; i++) {
    const x = -1.94 + i * 0.117;
    const half = Math.abs(x) < 1.13;
    m.block([x, 0.036, half ? 0.39 : 0.72], [0.064, 0.041, half ? 0.64 : 1.31], 0.003, black);
    m.cylinder([x, 0.52, 1.37], 0.012, 1.06, black, undefined, 8);
  }
  for (const h of [0.51, 1.04])
    m.tube(
      [
        [-1.96, h, 1.37],
        [1.96, h, 1.37],
      ],
      0.022,
      black,
    );
  return m.build();
}
export function flight() {
  const m = new Model();
  for (const z of [0.73, 1.29]) {
    for (const h of [0, 0.91])
      m.tube(
        [
          [-1.16, h, z],
          [1.16, 4 + h, z],
        ],
        h ? 0.017 : 0.04,
        black,
      );
    for (let i = 1; i < 16; i += 2)
      m.cylinder([-1.16 + i * 0.145, i * 0.25 + 0.455, z], 0.013, 0.91, black, undefined, 8);
  }
  for (let i = 1; i < 16; i++)
    m.block([-1.16 + i * 0.145, i * 0.25, 1.01], [0.195, 0.037, 0.58], 0.004, black);
  return m.build();
}

// Meter can, conduit and weather hood attached to the masonry pier.
export function serviceBox() {
  const m = new Model(true);
  for (const x of [-0.087, 0.087]) {
    m.cylinder([x, 0.717, 0.093], 0.023, 1.47, 0x767775);
    for (const y of [0.33, 1.04]) m.block([x, y, 0.071], [0.091, 0.029, 0.119], 0, steel);
  }
  m.block([0, 1.54, 0.086], [0.318, 0.421, 0.19], 0.012, 0x888f8b);
  m.block([0, 1.76, 0.102], [0.346, 0.047, 0.244], 0, steel);
  for (const [z, r, color] of [
    [0.194, 0.125, iron],
    [0.23, 0.103, steel],
    [0.255, 0.078, 0xd2d2bd],
  ]) {
    m.cylinder([0, 1.557, z], r, 0.053, color, [Math.PI / 2, 0, 0]);
  }
  m.block([0, 1.565, 0.283], [0.098, 0.032, 0.008], 0, iron);
  return m.build();
}
