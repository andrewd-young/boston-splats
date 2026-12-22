import { BoxGeometry } from "three";
import { highSteps, rise, tread, landing, stoopRun } from "../generation/forecourt.ts";
import { Model, iron, type Point3 } from "../render/model.ts";
import { finish as f } from "../render/geometry.ts";

export const stoop = () => flight(false),
  highStoop = () => flight(true);
function flight(high: boolean) {
  const count = high ? highSteps : 5;
  const m = new Model();
  for (let i = 0; i < count; i++) {
    const y = (count - i) * rise,
      z = (high ? landing - 0.026 : 0.91) + i * tread,
      back = i ? z - 0.3 : -0.2;
    m.block(
      [0, (y - 0.053) / 2, (back + z) / 2],
      [1.89, y - 0.043, z - back],
      0.007,
      0x7c6658,
      f.granite,
    );
    m.block([0, y - 0.063, z], [1.87, 0.015, 0.012], 0.004, 0x453936, f.granite);
    m.block(
      [0, y - 0.029, (back + z + 0.026) / 2],
      [1.96, 0.058, z - back + 0.026],
      0.009,
      i % 2 ? 0xb09a85 : 0xa8917b,
      f.granite,
    );
  }
  for (const s of [-1, 1]) {
    const x = s * 0.86;
    if (high) {
      const top = count * rise;
      const u = s * 0.99;
      // Continuous sloping stone cheek directly beneath the coping.
      const shoulder = top + 0.38;
      m.block(
        [u, shoulder / 2, landing / 2],
        [0.24, shoulder, landing],
        0.005,
        0x927662,
        f.granite,
      );
      const run = stoopRun - landing;
      const cheek = new BoxGeometry(0.24, 1, run);
      const positions = cheek.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const d = positions.getZ(i) + run / 2;
        positions.setY(i, positions.getY(i) > 0 ? shoulder - (d * rise) / tread : -0.01);
      }
      cheek.computeVertexNormals();
      m.add(cheek, 0x927662, f.granite, [u, 0, landing + run / 2]);
      const pitch = Math.atan2(rise, tread);
      m.block(
        [u, top + 0.42, landing / 2],
        [0.29, 0.13, landing + 0.04],
        0.012,
        0xc6ac90,
        f.granite,
      );
      m.block(
        [u, top + 0.42 - ((count - 1) * rise) / 2, (landing + stoopRun) / 2],
        [0.29, 0.15, (count - 1) * Math.hypot(tread, rise) + 0.13],
        0.012,
        0xc6ac90,
        f.granite,
        [pitch, 0, 0],
      );
      m.tube(
        [
          [x, top + 0.88, 0],
          [x, top + 0.88, 0.7],
          [x, top + 0.86, 0.91],
          [x, top + 0.77, 1.1],
          [x, 1.1, stoopRun - 0.12],
          [x, 1.02, stoopRun],
          [x, 0.98, stoopRun + 0.04],
        ],
        0.026,
        iron,
      );
      for (let j = 0; j <= 4; j++)
        m.cylinder([x, top + 0.64 - j * 0.32, 0.87 + j * tread * 2], 0.021, 0.54, iron);
      continue;
    }
    m.block([s * 0.945, 0.433, 0.438], [0.19, 0.886, 0.93], 0.012, 0x917661, f.granite);
    m.block([s * 0.945, 0.918, 0.438], [0.238, 0.073, 0.992], 0.012, 0xb7a48e, f.granite);
    m.cylinder([x, 1.68, 0.009], 0.051, 0.02, iron, [Math.PI / 2, 0, 0]);
    m.cylinder([x, 1.31, 0.25], 0.018, 0.734, iron);
    const path: Point3[] = [
      [x, 1.68, 0.012],
      [x, 1.68, 0.717],
      [x, 1.657, 0.813],
      [x, 1.596, 0.947],
      [x, 0.981, 2.064],
      [x, 0.914, 2.169],
      [x, 0.83, 2.174],
      [x, 0.762, 2.096],
    ];
    m.tube(path, 0.025, iron);
    m.tube(
      [
        [x, 1.015, 0.83],
        [x, 0.358, 2.04],
      ],
      0.014,
      iron,
    );
    for (let i = 0; i <= 8; i++) {
      const z = 0.814 + i * 0.145,
        y = 0.8 - 0.16 * Math.floor((i + 1) / 2),
        h = 1.657 - i * 0.08;
      const end = i === 0 || i === 8;
      const r = end ? 0.026 : 0.011;
      m.cylinder([x, (y + h) / 2, z], r, h - y, iron, undefined, end ? 16 : 8);
      if (end || !(i % 2)) {
        m.turn(
          [x, y, z],
          [
            [r * 2, 0],
            [r * 2, 0.035],
            [r * 1.4, 0.04],
            [r * 1.35, 0.077],
            [r, 0.096],
          ],
          iron,
          f.metal,
          undefined,
          12,
        );
        m.turn(
          [x, h - 0.148, z],
          [
            [r, 0],
            [r * 1.5, 0.015],
            [r * 1.25, 0.045],
            [r * 1.6, 0.056],
            [r, 0.085],
          ],
          iron,
          f.metal,
          undefined,
          12,
        );
      }
      if (i % 2) {
        const cy = h - 0.31;
        m.tube(
          [
            [x, cy + 0.115, z],
            [x, cy, z - 0.06],
            [x, cy - 0.115, z],
            [x, cy, z + 0.06],
            [x, cy + 0.115, z],
          ],
          0.007,
          iron,
        );
      }
    }
  }
  return m.build();
}

export function entrance() {
  const m = new Model(),
    brass = 0xc5a060,
    wood = 0x4e3023;
  m.block([0, 1.15, 0], [1.4, 2.3, 0.075], 0.009, wood, f.wood);
  for (const s of [-1, 1]) {
    const x = s * 0.346;
    m.block([x, 1.12, 0.045], [0.67, 2.22, 0.024], 0.007, 0x291c19, f.wood);
    for (const u of [-0.286, 0.286])
      m.block([x + u, 1.118, 0.063], [0.096, 2.206, 0.041], 0.005, wood, f.wood);
    for (const y of [0.093, 0.804, 2.16])
      m.block([x, y, 0.066], [0.48, 0.14, 0.04], 0.005, wood, f.wood);
    m.block([x, 0.45, 0.064], [0.395, 0.494, 0.02], 0.009, 0x694333, f.wood);
    m.block([x, 1.475, 0.062], [0.476, 1.19, 0.01], 0.004, 0x2f4142, f.window);
    for (const y of [0.9, 1.73, 2.056])
      m.block([x, y, 0.078], [0.48, 0.028, 0.03], 0.004, wood, f.wood);
    for (const u of [-0.217, 0.217])
      m.block([x + u, 1.48, 0.079], [0.022, 1.15, 0.028], 0.004, wood, f.wood);
    m.block([x, 0.089, 0.092], [0.623, 0.114, 0.006], 0.003, brass, f.chrome);
    m.block([s * 0.078, 0.937, 0.089], [0.067, 0.22, 0.012], 0.005, brass, f.chrome);
    m.cylinder([s * 0.078, 0.989, 0.101], 0.019, 0.022, brass, [Math.PI / 2, 0, 0]);
    m.tube(
      [
        [s * 0.078, 0.95, 0.088],
        [s * 0.078, 0.928, 0.146],
        [s * 0.078, 0.853, 0.146],
        [s * 0.078, 0.836, 0.088],
      ],
      0.012,
      brass,
      f.chrome,
    );
  }
  m.block([0, 0.013, 0.11], [1.43, 0.032, 0.256], 0.008, 0x857968, f.granite);
  return m.build();
}

// Wall plate, short return arm and glazed carriage lantern.
export function lantern() {
  const m = new Model();
  m.block([0, 0, 0.04], [0.12, 0.29, 0.085], 0.009, iron, f.metal);
  m.block([0, 0.12, 0.16], [0.03, 0.032, 0.28], 0.003, iron, f.metal);
  m.turn(
    [0, 0, 0.28],
    [
      [0.008, -0.29],
      [0.04, -0.25],
      [0.11, -0.22],
      [0.11, -0.195],
      [0.095, -0.19],
    ],
    iron,
    f.metal,
    undefined,
    8,
  );
  m.cylinder([0, -0.07, 0.28], 0.096, 0.26, 0xe9c58e, undefined, 8, f.illuminated);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    m.cylinder(
      [0.096 * Math.cos(a), -0.07, 0.28 + 0.096 * Math.sin(a)],
      0.008,
      0.27,
      iron,
      undefined,
      5,
    );
  }
  m.turn(
    [0, 0, 0.28],
    [
      [0.13, 0.052],
      [0.13, 0.075],
      [0.04, 0.14],
      [0.019, 0.18],
      [0, 0.19],
    ],
    iron,
    f.metal,
    undefined,
    8,
  );
  return m.build();
}
