import { Model, steel, rubber, iron, type Point3 } from "../render/model.ts";
import { finish as f } from "../render/geometry.ts";
const front: Point3 = [Math.PI / 2, 0, 0];
function base(m: Model, x: number, z: number, r: number) {
  m.turn(
    [x, 0, z],
    [
      [0.096, -0.02],
      [0.096, 0.014],
      [0.09, 0.022],
      [0.054, 0.024],
      [r + 0.008, 0.046],
      [r + 0.008, 0.09],
      [r, 0.094],
    ],
    iron,
  );
  for (let i = 0; i < 4; i++)
    m.cylinder(
      [x + 0.072 * Math.sin((i * Math.PI) / 2), 0.028, z + 0.072 * Math.cos((i * Math.PI) / 2)],
      0.009,
      0.011,
      steel,
      undefined,
      6,
    );
}
export function meter() {
  const m = new Model();
  const paint = 0x41494c;
  base(m, 0, 0, 0.036);
  m.cylinder([0, 0.535, 0], 0.036, 0.92, 0xa4a6a0, undefined, 40);
  m.turn(
    [0, 0, 0],
    [
      [0.036, 0.913],
      [0.047, 0.916],
      [0.049, 0.95],
      [0.082, 0.972],
      [0.089, 0.985],
      [0.089, 1],
    ],
    paint,
  );
  m.block([0, 1.061, 0], [0.197, 0.185, 0.165], 0.028, paint);
  m.block([0, 1.063, 0.082], [0.154, 0.138, 0.012], 0.006, rubber);
  m.block([0, 1.063, 0.089], [0.145, 0.13, 0.01], 0.005, paint);
  for (const [radius, z, color] of [
    [0.024, 0.095, rubber],
    [0.019, 0.098, steel],
    [0.012, 0.102, iron],
  ])
    m.cylinder([0, 1.048, z], radius, 0.006, color, front, 32, f.chrome);
  m.block([0, 1.048, 0.106], [0.003, 0.016, 0.002], 0.001, 0x070605);
  m.label([0, 1.102, 0.095], 0.095, 0.028, 3);
  // Cast head, gasket, service seam, inclined solar panel and sun visor.
  m.block([0, 1.16, 0], [0.221, 0.044, 0.188], 0.017, rubber);
  m.block([0, 1.301, 0], [0.254, 0.286, 0.212], 0.052, paint);
  m.block([0, 1.31, 0.031], [0.257, 0.269, 0.163], 0.044, rubber);
  m.block([0, 1.31, 0.053], [0.252, 0.263, 0.146], 0.038, 0x51595b);
  m.block([0, 1.443, 0.001], [0.207, 0.014, 0.147], 0.006, iron);
  m.label([0, 1.4505, 0.001], 0.188, 0.126, 2, [-Math.PI / 2, 0, 0]);
  m.block([0, 1.406, 0.11], [0.214, 0.028, 0.081], 0.013, paint);
  m.block([0, 1.339, 0.125], [0.205, 0.109, 0.016], 0.008, 0x181c1b);
  m.block([0, 1.34, 0.133], [0.181, 0.085, 0.004], 0.002, 0x799588);
  m.label([0, 1.34, 0.1352], 0.174, 0.078, 0);
  m.label([0, 1.235, 0.1265], 0.185, 0.046, 1);
  for (const [i, c] of [0xa33421, 0x778287, 0x778287, 0x33935b].entries()) {
    const x = (i - 1.5) * 0.041;
    m.block([x, 1.27, 0.128], [0.039, 0.024, 0.008], 0.004, rubber);
    m.block([x, 1.27, 0.133], [0.033, 0.018, 0.009], 0.004, c);
    m.block([x, 1.27, 0.138], [0.012, 0.002, 0.001], 0.0004, steel);
    if (i === 2) m.block([x, 1.27, 0.138], [0.002, 0.011, 0.001], 0.0004, steel);
  }
  for (const [x, w] of [
    [-0.033, 0.108],
    [0.062, 0.048],
  ]) {
    m.block([x, 1.204, 0.124], [w, 0.03, 0.024], 0.008, steel, f.chrome);
    m.block([x, 1.204, 0.136], [w - 0.012, 0.009, 0.005], 0.002, 0x060707);
    m.block([x, 1.198, 0.14], [w - 0.009, 0.004, 0.011], 0.002, steel, f.chrome);
  }
  for (const x of [-0.096, 0.096])
    for (const y of [1.235, 1.383]) {
      m.cylinder([x, y, 0.127], 0.004, 0.003, steel, front, 12);
      m.cylinder([x, y, 0.129], 0.002, 0.001, rubber, front, 6);
    }
  m.block([0, 1.34, -0.107], [0.17, 0.049, 0.012], 0.006, rubber);
  m.block([0, 1.34, -0.114], [0.147, 0.032, 0.008], 0.004, 0x991512, f.lens);
  m.label([0, 1.255, -0.107], 0.154, 0.059, 3, [0, Math.PI, 0]);
  return m.build();
}
export function hydrant() {
  const m = new Model(),
    red = 0xb43923;
  m.turn(
    [0, 0, 0],
    [
      [0.168, -0.03],
      [0.168, 0.038],
      [0.163, 0.053],
      [0.127, 0.06],
      [0.125, 0.102],
      [0.115, 0.145],
      [0.112, 0.466],
      [0.132, 0.479],
      [0.144, 0.487],
      [0.144, 0.509],
      [0.115, 0.515],
      [0.115, 0.531],
      [0.142, 0.536],
      [0.142, 0.558],
      [0.124, 0.57],
      [0.115, 0.603],
      [0.095, 0.634],
      [0.065, 0.656],
      [0.04, 0.662],
      [0, 0.662],
    ],
    red,
    f.enamel,
  );
  for (const a of [0, Math.PI / 2, -Math.PI / 2]) {
    const r: Point3 = [Math.PI / 2, 0, -a],
      d = Math.sin(a),
      z = Math.cos(a);
    const w = a ? 0.058 : 0.082;
    m.turn(
      [0, 0.311, 0],
      [
        [w, 0.082],
        [w, 0.153],
        [w + 0.01, 0.158],
        [w + 0.01, 0.175],
        [w - 0.01, 0.194],
        [0, 0.194],
      ],
      red,
      f.enamel,
      r,
    );
    m.cylinder([d * 0.2, 0.311, z * 0.2], 0.03, 0.037, 0x882915, r, 5);
    m.tube(
      [
        [d * 0.17, 0.304, z * 0.17],
        [d * 0.162, 0.196, z * 0.162],
        [d * 0.095 + 0.05, 0.13, z * 0.095],
        [0.088, 0.245, 0.07],
      ],
      0.004,
      iron,
    );
  }
  for (let i = 0; i < 8; i++)
    for (const y of [0.062, 0.56]) {
      const r = y < 0.1 ? 0.145 : 0.131;
      m.cylinder(
        [Math.cos(i * 0.785) * r, y, Math.sin(i * 0.785) * r],
        0.011,
        0.021,
        iron,
        undefined,
        6,
      );
    }
  m.cylinder([0, 0.685, 0], 0.031, 0.052, iron, undefined, 5);
  return m.build();
}
export function rack() {
  const m = new Model();
  for (const x of [-0.37, 0.37]) base(m, x, 0, 0.027);
  m.tube(
    [
      [-0.37, 0, 0],
      [-0.37, 0.58, 0],
      [-0.345, 0.721, 0],
      [-0.24, 0.8, 0],
      [0.24, 0.8, 0],
      [0.345, 0.721, 0],
      [0.37, 0.58, 0],
      [0.37, 0, 0],
    ],
    0.027,
    iron,
  );
  return m.build();
}
export function signpost() {
  const m = new Model();
  base(m, 0, 0, 0.032);
  m.cylinder([0, 1.36, 0], 0.032, 2.64, 0x919993);
  m.block([0, 2.36, 0.041], [0.354, 0.665, 0.014], 0.007, steel);
  for (let i = 0; i < 3; i++) m.label([0, 2.57 - i * 0.209, 0.049], 0.34, 0.21, 5 + i);
  for (const y of [2.052, 2.662]) m.cylinder([0, y, 0.053], 0.008, 0.01, iron, front, 6);
  return m.build();
}

export function ironBench() {
  return bench(true);
}
export function bench(slatted = false) {
  const m = new Model();
  m.block([0, 0.013, 0.09], [2.34, 0.056, 1.36], 0.013, 0xa18f7d, f.granite);
  for (const x of [-0.752, 0.752]) {
    for (const d of [-0.197, 0.197]) {
      m.cylinder([x, 0.064, d], 0.071, 0.042, iron);
      m.turn(
        [x, 0, d],
        [
          [0.055, 0.08],
          [0.053, 0.112],
          [0.034, 0.153],
          [0.026, 0.338],
          [0.048, 0.41],
        ],
        iron,
        f.metal,
        undefined,
        16,
      );
    }
    m.tube(
      [
        [x, 0.39, 0.232],
        [x, 0.385, -0.186],
        [x, 0.453, -0.304],
        [x, 0.8, -0.371],
        [x, 0.945, -0.417],
      ],
      0.034,
      iron,
    );
    m.tube(
      [
        [x, 0.404, 0.163],
        [x, 0.619, 0.206],
        [x, 0.678, 0.148],
        [x, 0.693, -0.12],
        [x, 0.674, -0.322],
      ],
      0.023,
      iron,
    );
  }
  if (slatted) {
    for (let i = 0; i < 36; i++) {
      const x = (i - 17.5) * 0.055;
      m.block([x, 0.44, 0.015], [0.036, 0.038, 0.47], 0.005, iron, f.metal);
      m.block([x, 0.702, -0.304], [0.036, 0.538, 0.038], 0.005, iron, f.metal, [-0.29, 0, 0]);
    }
    for (const [y, z] of [
      [0.406, 0.21],
      [0.41, -0.216],
      [0.925, -0.404],
    ])
      m.block([0, y, z], [2, 0.046, 0.046], 0.006, iron, f.metal);
    return m.build();
  }
  for (let i = 0; i < 11; i++) {
    const back = i >= 6,
      z = back ? -0.258 - 0.026 * (i - 6) : -0.2 + i * 0.086;
    const y = back ? 0.55 + 0.089 * (i - 6) : 0.444 + 0.002 * (i - 2) ** 2;
    const a = back ? -0.29 : 0;
    m.block(
      [0, y, z],
      back ? [1.98, 0.081, 0.044] : [1.98, 0.045, 0.078],
      0.008,
      [0x875332, 0x976239, 0xab7147][i % 3],
      f.wood,
      [a, 0, 0],
    );
    for (const x of [-0.752, 0.752])
      m.cylinder(
        [x, y + (back ? 0.006 : 0.023), z + (back ? 0.022 : 0)],
        0.008,
        0.004,
        steel,
        [back ? 1.28 : 0, 0, 0],
        8,
      );
  }
  return m.build();
}

export function bin() {
  const m = new Model();
  m.turn(
    [0, 0, 0],
    [
      [0.226, 0],
      [0.242, 0.038],
      [0.242, 0.078],
      [0.257, 0.103],
      [0.257, 0.77],
      [0.28, 0.8],
      [0.299, 0.821],
      [0.298, 0.853],
      [0.25, 0.92],
      [0.192, 0.927],
      [0.177, 0.914],
      [0.175, 0.784],
      [0, 0.718],
    ],
    iron,
    f.enamel,
    undefined,
    48,
  );
  for (let i = 0; i < 26; i++) {
    const a = (i * 2 * Math.PI) / 26;
    m.block(
      [Math.sin(a) * 0.266, 0.447, Math.cos(a) * 0.266],
      [0.039, 0.724, 0.026],
      0.005,
      0x43534c,
      f.metal,
      [0, a, 0],
    );
  }
  for (const y of [0.115, 0.766]) m.cylinder([0, y, 0], 0.284, 0.032, iron, undefined, 48);
  m.cylinder([0, 0.78, 0], 0.177, 0.01, 0x080906);
  return m.build();
}
