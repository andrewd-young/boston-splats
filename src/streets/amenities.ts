import { TorusGeometry } from "three";
import { Model, steel, rubber, iron, type Point3, type Instances } from "../render/model.ts";
import { finish as f, frame, type Batch } from "../render/geometry.ts";
import { xyz, random, type Site } from "../generation/geography.ts";

const green = 0x095d42,
  blue = 0x1467bf,
  white = 0xeceae1;
const end: Point3 = [0, Math.PI / 2, 0];
function bicycle(electric: boolean, far = false) {
  const enamel = electric ? 0xc3c8c6 : blue;
  const m = new Model(far);
  for (const z of [-0.54, 0.54]) {
    m.add(
      new TorusGeometry(0.317, 0.027, far ? 4 : 8, far ? 16 : 36),
      rubber,
      f.rubber,
      [0, 0.346, z],
      end,
    );
    m.cylinder([0, 0.346, z], 0.055, 0.14, steel, [0, 0, Math.PI / 2]);
    // Rolled mudguard lip follows the tyre with a small visible air gap.
    m.patch(
      20,
      5,
      (u, v) => {
        const a = (u - 0.5) * 2.65 + (z < 0 ? -0.37 : -0.48);
        const r = 0.354 + 0.014 * Math.sin(v * Math.PI);
        return [(0.5 - v) * 0.094, 0.346 + r * Math.cos(a), z + r * Math.sin(a)];
      },
      z < 0 ? blue : iron,
      f.enamel,
    );
    if (!far) {
      m.add(new TorusGeometry(0.287, 0.012, 5, 32), steel, f.metal, [0, 0.346, z], end);
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        m.tube(
          [
            [0.03 * (i % 2 ? 1 : -1), 0.346, z],
            [0, 0.346 + 0.29 * Math.sin(a), z + 0.29 * Math.cos(a)],
          ],
          0.003,
          steel,
        );
      }
    }
  }
  const axle: Point3 = [0, 0, Math.PI / 2];
  if (electric) {
    m.cylinder([0, 0.346, -0.54], 0.119, 0.13, iron, axle);
    m.block([0, 0.54, 0.125], [0.149, 0.149, 0.59], 0.035, enamel, f.enamel, [-0.82, 0, 0]);
    m.block([0, 1.061, 0.29], [0.16, 0.065, 0.123], 0.013, rubber);
    m.block([0, 1.096, 0.29], [0.119, 0.008, 0.079], 0, 0x6d858e, f.lens);
    for (const s of [-1, 1])
      m.block([s * 0.076, 0.54, 0.125], [0.008, 0.026, 0.41], 0, blue, f.enamel, [-0.82, 0, 0]);
  }
  m.cylinder([0.077, 0.29, -0.1], 0.106, 0.036, iron, axle);
  m.cylinder([0.1, 0.29, -0.1], 0.072, 0.017, steel, axle);
  for (const s of [-1, 1]) {
    m.tube(
      [
        [0.085, 0.29 + s * 0.09, -0.1],
        [0.085, 0.346 + s * 0.052, -0.54],
      ],
      0.009,
      rubber,
    );
    if (!far) {
      m.tube(
        [
          [s * 0.22, 1.08, 0.22],
          [s * 0.2, 1.01, 0.39],
          [s * 0.09, 0.92, 0.425],
          [s * 0.065, 0.73, 0.376],
        ],
        0.005,
        rubber,
      );
      m.tube(
        [
          [s * 0.225, 1.085, 0.215],
          [s * 0.254, 1.056, 0.125],
          [s * 0.267, 1.051, 0.083],
        ],
        0.009,
        iron,
      );
      m.cylinder([s * 0.2, 0.28 + s * 0.13, -0.1], 0.019, 0.009, 0xfbb146, axle, 8, f.lens);
      m.cylinder([s * 0.08, 0.341, -0.54], 0.019, 0.021, steel, axle, 6);
    }
  }
  m.block([0, 0.555, -0.859], [0.093, 0.062, 0.038], 0.012, 0xb92310, f.lens);
  m.block([0, 0.812, 0.733], [0.118, 0.06, 0.033], 0.01, white, f.lens);
  for (const s of [-1, 1]) {
    const x = s * 0.065;
    m.tube(
      [
        [x, 0.34, -0.54],
        [x, 0.29, -0.1],
        [x, 0.72, 0.32],
        [x, 0.83, 0.37],
      ],
      0.036,
      enamel,
      f.enamel,
    );
    m.tube(
      [
        [x, 0.34, -0.54],
        [x, 0.75, -0.21],
      ],
      0.021,
      enamel,
    );
    m.tube(
      [
        [x, 0.34, 0.54],
        [x, 0.58, 0.4],
        [x, 0.82, 0.36],
      ],
      0.024,
      iron,
    );
    m.block([s * 0.135, 0.28 + s * 0.13, -0.1], [0.125, 0.032, 0.09], 0.006, rubber);
    m.tube(
      [
        [0, 0.29, -0.1],
        [s * 0.11, 0.28 + s * 0.13, -0.1],
      ],
      0.016,
      steel,
    );
    m.block([s * 0.077, 0.547, -0.485], [0.019, 0.227, 0.425], 0.017, blue, f.enamel);
    m.decal([s * 0.088, 0.55, -0.485], 0.39, 0.15, 0, [0, (s * Math.PI) / 2, 0]);
    m.tube(
      [
        [0, 1.04, 0.31],
        [s * 0.21, 1.1, 0.28],
        [s * 0.294, 1.09, 0.15],
      ],
      0.018,
      steel,
    );
    m.tube(
      [
        [s * 0.294, 1.09, 0.15],
        [s * 0.31, 1.09, 0.032],
      ],
      0.023,
      rubber,
    );
  }
  m.tube(
    [
      [0, 0.29, -0.1],
      [0, 0.93, -0.26],
    ],
    0.033,
    steel,
  );
  m.tube(
    [
      [0, 0.28, -0.1],
      [0, 0.72, -0.21],
    ],
    0.051,
    enamel,
  );
  m.tube(
    [
      [0, 0.78, 0.36],
      [0, 1.05, 0.31],
    ],
    0.032,
    iron,
  );
  m.block([0, 0.935, -0.23], [0.22, 0.07, 0.258], 0.034, rubber, f.rubber);
  m.block([0, 0.76, 0.568], [0.38, 0.032, 0.32], 0.012, iron);
  for (const y of [0.81, 0.926]) {
    m.block([0, y, 0.71], [0.38, 0.028, 0.027], 0, iron);
    for (const s of [-1, 1]) m.block([s * 0.18, y, 0.56], [0.022, 0.028, 0.32], 0, iron);
  }
  for (let i = -2; i <= 2; i++) m.block([i * 0.083, 0.84, 0.71], [0.013, 0.18, 0.014], 0, iron);
  return m.build();
}
const bikes = [false, true].map((electric) =>
  Object.assign(() => bicycle(electric), { distant: () => bicycle(electric, true) }),
);
const dockX = (i: number) => -2.84 + 0.78 * i;
function station() {
  const m = new Model(true);
  m.block([0, 0.016, 0.37], [7.64, 0.05, 1.16], 0, iron);
  for (let i = 0; i < 9; i++) {
    const x = dockX(i);
    m.block([x, 0.36, 0.81], [0.18, 0.68, 0.27], 0.025, iron);
    m.block([x, 0.69, 0.81], [0.19, 0.074, 0.29], 0.02, blue);
    m.block([x, 0.57, 0.953], [0.12, 0.078, 0.01], 0, white);
    m.block([x, 0.687, 0.96], [0.05, 0.015, 0.01], 0, 0x72e882);
  }
  m.block([-3.49, 0.99, 0], [0.53, 2, 0.31], 0.03, iron);
  m.block([-3.49, 2.22, 0], [0.07, 0.51, 0.08], 0, iron);
  m.block([-3.49, 2.5, 0], [0.85, 0.065, 0.57], 0, steel, f.metal, [0.23, 0, 0]);
  m.label([-3.49, 2.534, 0.008], 0.81, 0.55, 2, [0.23 - Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    m.decal([-3.49, 1.78, s * 0.157], 0.5, 0.3, 0, [0, s === 1 ? 0 : Math.PI, 0]);
    m.block([-3.49, 1.32, s * 0.16], [0.36, 0.32, 0.04], 0, rubber);
    m.block([-3.49, 1.32, s * 0.182], [0.31, 0.266, 0.01], 0, 0x768c92, f.glass);
    m.block([-3.49, 1.03, s * 0.17], [0.23, 0.07, 0.06], 0, steel);
  }
  return m.build();
}
// A stop without a surveyed route keeps the flag and timetable, with no route text.
function busStop(sheltered: boolean, lettered: boolean) {
  const m = new Model(true),
    x = sheltered ? 1.72 : 0;
  m.cylinder([x, 1.49, 0], 0.043, 3.04, steel);
  m.block([x, 2.53, 0], [0.335, 1.06, 0.095], 0.024, 0xfbc51f);
  m.block([x, 1.51, 0], [0.25, 0.51, 0.106], 0.012, iron);
  for (const s of [-1, 1]) {
    const rot: Point3 = [0, s > 0 ? 0 : Math.PI, 0];
    m.decal([x, 2.857, s * 0.049], 0.31, 0.31, 5, rot);
    if (lettered) m.decal([x, 2.5, s * 0.049], 0.328, 0.38, 1, rot);
    m.block([x, 2.147, s * 0.05], [0.33, 0.27, 0.009], 0, 0xb12c1c);
    m.decal([x, 2.147, s * 0.056], 0.312, 0.23, 12, rot);
    m.block([x, 1.51, s * 0.057], [0.224, 0.476, 0.01], 0, white);
    for (let i = 0; i < 13; i++)
      m.block(
        [x, 1.71 - i * 0.032, s * 0.064],
        [0.19, i % 4 ? 0.006 : 0.018, 0.004],
        0,
        i % 4 ? iron : 0xd89718,
      );
  }
  if (sheltered) {
    for (const u of [-1.82, -0.33, 1.16]) m.block([u, 1.22, -0.6], [0.083, 2.49, 0.087], 0, iron);
    for (const y of [0.27, 1.19, 2.32]) m.block([-0.33, y, -0.6], [3, 0.043, 0.052], 0, iron);
    for (const y of [1.39, 1.47])
      for (let i = 0; i < 26; i++)
        m.block([-1.71 + i * 0.111, y, -0.6], [0.069, 0.025, 0.007], 0, white);
    for (const u of [-1.82, 1.16]) {
      m.block([u, 0.04, -0.6], [0.19, 0.097, 0.183], 0, steel);
      m.tube(
        [
          [u, 2.1, -0.6],
          [u, 2.427, 0.38],
        ],
        0.033,
        iron,
      );
    }
    for (const u of [-1.45, -0.33, 0.79])
      m.tube(
        [
          [u, 0.48, -0.35],
          [u, 0.72, -0.34],
          [u, 0.71, 0.028],
          [u, 0.48, 0.024],
        ],
        0.024,
        iron,
      );
    m.block([-0.33, 2.395, 0], [2.38, 0.05, 0.184], 0, white, f.lens);
    if (lettered) m.decal([-0.33, 2.49, 0.776], 0.72, 0.136, 1);

    m.block([-0.33, 2.49, 0], [3.26, 0.145, 1.52], 0.025, iron);
    m.block([-0.33, 2.48, 0.764], [3.18, 0.055, 0.02], 0, 0xf5b124);
    for (const u of [-1.23, 0.56]) m.block([u, 0.23, -0.16], [0.1, 0.48, 0.45], 0, iron);
    for (let i = 0; i < 6; i++)
      m.block([-0.33, 0.48, -0.4 + i * 0.085], [2.32, 0.063, 0.076], 0, 0x975d32, f.wood);
  }
  return m.build();
}
function headhouse(id: number) {
  const m = new Model(true);
  for (const s of [-1, 1]) {
    m.block([0, 0.225, s * 1.13], [4.8, 0.51, 0.18], 0, 0x918b80, f.granite);
    m.tube(
      [
        [-2.26, 1.047, s * 0.91],
        [-1.49, 1.047, s * 0.91],
        [1.67, 0.15, s * 0.91],
      ],
      0.04,
      steel,
    );
    m.block([0, 2.369, s * 0.73], [3.95, 0.047, 0.098], 0, white, f.lens);

    for (let i = -2; i <= 2; i++)
      m.block([i * 1.155, 1.43, s * 1.13], [0.084, 2.18, 0.12], 0, iron);
    for (const y of [0.49, 1.08, 2.07]) m.block([0, y, s * 1.13], [4.7, 0.048, 0.105], 0, steel);

    for (const z of [-1.115, 0, 1.115]) m.block([s * 2.34, 1.22, z], [0.084, 2.48, 0.08], 0, iron);
    for (const z of [-0.17, 0.17]) m.block([s * 2.39, 1.09, z], [0.052, 0.63, 0.036], 0, steel);
    const rot: Point3 = [0, (s * Math.PI) / 2, 0];
    m.decal([s * 2.414, 2.65, 0], 2.29, 0.429, id + 2, rot);
    m.decal([0, 2.65, s * 1.215], 2.4, 0.429, id + 2, [0, s === 1 ? 0 : Math.PI, 0]);
  }
  m.block([0, 0.014, 0], [4.6, 0.058, 2.19], 0, 0x242422, f.rubber);
  for (let i = 0; i < 13; i++)
    m.block([-0.99 + i * 0.235, 0.046, 0], [0.034, 0.014, 1.8], 0, 0x77776d);
  m.block([0, 2.65, 0], [4.82, 0.46, 2.42], 0, green);
  m.block([0, 2.942, 0], [4.9, 0.132, 2.5], 0, iron);
  for (let i = -3; i <= 3; i++)
    m.block([i * 0.68, 3.04, 0], [0.65, 0.094, 2.25], 0, 0x71908b, f.glass);
  for (const s of [-1, 1]) {
    for (const y of [0.19, 1, 2.22])
      m.block([s * 2.354, y, 0], [0.06, y === 0.19 ? 0.35 : 0.057, 2.24], 0, iron);
    m.block([s * 2.352, 1.64, 0.62], [0.03, 0.32, 0.33], 0, white);
    m.decal([s * 2.372, 1.64, 0.62], 0.312, 0.312, 5, [0, (s * Math.PI) / 2, 0]);
  }
  m.cylinder([1.91, 3.32, 0.94], 0.046, 0.7, iron);
  m.block([1.91, 3.84, 0.94], [0.75, 0.75, 0.156], 0.064, white);
  for (const s of [-1, 1])
    m.decal([1.91, 3.84, 0.94 + s * 0.08], 0.7, 0.7, 5, [0, s > 0 ? 0 : Math.PI, 0]);
  return m.build();
}
function board(id: number) {
  const m = new Model(true);
  for (const s of [-1, 1]) {
    // Rotate the whole leaf around the ridge, including the printed face.
    const rot: Point3 = [-0.245 * s, s === 1 ? 0 : Math.PI, 0];
    for (const x of [-0.286, 0.286])
      m.block([x, 0.49, s * 0.146], [0.049, 1.05, 0.045], 0, 0x98603d, f.wood, rot);
    m.block([0, 0.552, s * 0.13], [0.56, 0.86, 0.046], 0, 0x865233, f.wood, rot);
    m.decal([0, 0.558, s * 0.156], 0.481, 0.76, 6 + id, rot);
  }
  m.cylinder([0, 1.002, 0], 0.034, 0.645, iron, [0, 0, Math.PI / 2]);
  return m.build();
}
function cabinet() {
  const m = new Model(true);
  m.block([0, 0.078, 0], [0.9, 0.19, 0.64], 0, 0x958f84, f.concrete);
  m.block([0, 0.847, 0], [0.8, 1.36, 0.536], 0.021, 0x969d9b);
  m.block([0, 1.544, 0], [0.84, 0.056, 0.572], 0, steel);
  m.block([0, 0.85, 0.27], [0.737, 1.262, 0.014], 0, iron);
  m.block([0, 0.85, 0.284], [0.725, 1.247, 0.023], 0, 0xa8aeab);
  m.block([0.289, 0.85, 0.31], [0.042, 0.19, 0.042], 0, iron);
  for (let i = 0; i < 8; i++)
    m.block([0, 0.36 + 0.033 * i, 0.3], [0.55, 0.016, 0.027], 0, 0x626763);
  m.decal([-0.17, 1.25, 0.298], 0.21, 0.115, 9);
  return m.build();
}
function dumpster() {
  const m = new Model(true);
  for (const x of [-0.79, 0.79])
    for (const z of [-0.44, 0.44])
      m.cylinder([x, 0.11, z], 0.109, 0.079, rubber, [0, 0, Math.PI / 2]);
  m.block([0, 0.707, 0], [1.93, 1.06, 1.22], 0.037, 0x366153, f.enamel);
  for (const s of [-1, 1]) {
    m.block([s * 0.502, 1.285, 0], [0.99, 0.115, 1.31], 0.027, rubber);
    for (let i = 0; i < 5; i++)
      m.block([s * (0.13 + i * 0.184), 1.344, 0], [0.054, 0.03, 1.19], 0, iron);
    m.block([s * 1.019, 0.826, 0], [0.155, 0.24, 1.32], 0, 0x2a483a);
    m.block([s * 1.019, 0.826, 0.663], [0.114, 0.199, 0.01], 0, rubber);
    m.cylinder([s * 1.27, 0.463, 0.49], 0.094, 0.96, 0xe99816);
    m.cylinder([s * 1.27, 0.83, 0.49], 0.096, 0.065, white);
  }
  for (const y of [0.23, 1.18]) m.block([0, y, 0.614], [1.93, 0.075, 0.068], 0, 0x274139);
  m.decal([0, 0.812, 0.613], 0.57, 0.305, 10);
  return m.build();
}
const designs = new Map([
  ["cabinet", [cabinet]],
  ["dumpster", [dumpster]],
  ["board", [0, 1, 2].map((i) => () => board(i))],
  ["cycle", [station]],
  ["bus", [true, false].map((lettered) => () => busStop(false, lettered))],
  ["shelter", [true, false].map((lettered) => () => busStop(true, lettered))],
  ["subway", [0, 1, 2].map((i) => () => headhouse(i))],
]);
export function assembly(
  models: Instances,
  panes: Batch,
  { kind, x, z, angle = 0, variant = 0 }: Site,
) {
  const designsForKind = designs.get(kind)!;
  const design = designsForKind[kind === "dumpster" ? 0 : variant];
  if (!design) throw Error("Unknown " + kind + " variant " + variant);
  if (kind === "shelter" || kind === "subway") {
    const c = Math.cos(angle),
      d = Math.sin(angle);
    const glass = frame(panes, [x, z], [x + c, z + d]);
    if (kind === "shelter") {
      glass.face(-1.82, 1.16, 0.27, 2.35, -0.6, white);
      glass.face(1.16, -1.82, 0.27, 2.35, -0.6, white);
    } else {
      const doors = frame(panes, [x, z], [x - d, z + c]);
      for (const s of [-1, 1]) {
        glass.face(-2.31 * s, 2.31 * s, 0.46, 2.43, s * 1.13, white);
        doors.face(-1.13 * s, 1.13 * s, 0.15, 2.43, s * 2.31, white);
      }
    }
  }
  models.place(
    design,
    xyz(x, 0, z),
    angle,
    kind === "dumpster" ? [0xffffff, 0x99caff, 0xe3c596][variant] : 0xffffff,
  );
  if (kind !== "cycle") return;
  const rand = random(kind + ":" + x + "," + z);
  const fleet = random("electric:" + x + "," + z);
  for (let i = 0; i < 9; i++) {
    if (rand() < 0.29) continue;
    const u = dockX(i),
      c = Math.cos(angle),
      d = Math.sin(angle);
    models.place(
      bikes[fleet() < 0.35 ? 1 : 0],
      xyz(x + u * c - 0.09 * d, 0, z + u * d + 0.09 * c),
      angle,
      0xffffff,
      [1, 0.96 + 0.08 * rand(), 1],
    );
  }
}

export function pushButton() {
  const m = new Model(true);
  m.block([0, 1.16, 0.117], [0.162, 0.355, 0.114], 0.021, iron);
  m.block([0, 1.065, 0.182], [0.143, 0.157, 0.047], 0.023, 0xe7a51a);
  m.cylinder([0, 1.063, 0.216], 0.052, 0.032, steel, [Math.PI / 2, 0, 0]);
  m.decal([0, 1.24, 0.176], 0.148, 0.143, 11);
  return m.build();
}
export function permit() {
  const m = new Model(true);
  for (const y of [1.82, 2.14]) m.cylinder([0, y, 0], 0.091, 0.025, steel);
  m.block([0, 1.98, 0.095], [0.318, 0.464, 0.026], 0.011, steel);
  m.label([0, 2.086, 0.11], 0.314, 0.228, 5);
  m.label([0, 1.86, 0.11], 0.314, 0.223, 6);
  return m.build();
}
