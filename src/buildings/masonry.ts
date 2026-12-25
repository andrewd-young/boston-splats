import { type Batch, frame, finish } from "../render/geometry.ts";
import { xyz, type Point, type Lot } from "../generation/geography.ts";

export type Face = ReturnType<typeof frame>;
export function shell(
  b: Batch,
  { ring, top }: Lot,
  stone: number,
  decorate: (wall: Face, i: number) => void,
) {
  b.cap([ring], top, 0x625751);
  ring.forEach((a, i) => {
    const f = frame(b, a, ring[(i + 1) % ring.length]);
    f.face(0, f.length, -0.3, top, 0, stone, finish.litStone);
    decorate(f, i);
  });
}

// Recessed opening with radial voussoirs, projecting jambs and a deep soffit.
export function arch(
  b: Batch,
  f: Face,
  x: number,
  y: number,
  h: number,
  r: number,
  stone: number,
  trim: number,
  portal = false,
  glass: number = finish.leaded,
) {
  const { at, face, box } = f;
  const pane = portal ? 0x0e0908 : 0x23303a;
  const depth = portal ? 1.02 : 0.24;
  const w = r * 0.24;
  face(x - r, x + r, y, h, 0.045, pane, portal ? 0 : glass);
  const n = portal ? 18 : 10;
  function point(i: number, radius: number, d: number) {
    const a = (i * Math.PI) / n;
    return at(x + Math.cos(a) * radius, h + Math.sin(a) * radius, d);
  }
  for (let i = 0; i < n; i++) {
    const a = point(i, r, 0.045),
      c = point(i + 1, r, 0.045);
    b.quad(a, c, at(x, h, 0.045), at(x, h, 0.045), pane, portal ? 0 : glass);
    b.quad(a, c, point(i + 1, r, depth), point(i, r, depth), 0x36231e);
    const d = depth + (i % 2) * 0.023;
    b.quad(
      point(i, r, d),
      point(i + 1, r, d),
      point(i + 1, r + w, d),
      point(i, r + w, d),
      i % 3 ? stone : trim,
      finish.litTrim,
    );
    b.quad(
      point(i, r + w, d),
      point(i + 1, r + w, d),
      point(i + 1, r + w, 0.02),
      point(i, r + w, 0.02),
      stone,
    );
    if (portal)
      for (const t of [0.81, 0.9, 0.99]) {
        b.quad(
          point(i, r * t, (t - 0.75) * 3),
          point(i + 1, r * t, (t - 0.75) * 3),
          point(i + 1, r * (t + 0.065), (t - 0.75) * 3 + 0.06),
          point(i, r * (t + 0.065), (t - 0.75) * 3 + 0.06),
          0x583931,
        );
      }
  }
  for (const s of [-1, 1]) {
    const u = x + s * (r + w * 0.5);
    box(u - w * 0.49, u + w * 0.49, y, h, 0, depth, stone, finish.litTrim);
    for (const v of [y, h - w * 0.8])
      box(u - w * 0.72, u + w * 0.72, v, v + w * 0.8, 0, depth + 0.09, trim, finish.litTrim);
    if (portal) {
      for (let j = 0; j < 3; j++) {
        const q = x + s * (r * (0.81 + 0.09 * j));
        const d = 0.18 + j * 0.27;
        box(q - 0.103, q + 0.103, y, h, 0, d, 0x53372e, finish.litTrim);
        for (const v of [y, h - 0.24]) box(q - 0.15, q + 0.15, v, v + 0.24, 0, d + 0.065, trim);
      }
      box(u - w * 0.32, u + w * 0.32, y + w, h - w, depth, depth + 0.14, 0x483534);
      face(x + s * r * 0.05, x + s * r * 0.64, y, h - 0.15, 0.07, 0x281917);
      for (let j = 0; j < 3; j++)
        face(
          x + s * r * 0.13,
          x + s * r * 0.56,
          y + ((h - y) * (j + 0.1)) / 3,
          y + ((h - y) * (j + 0.8)) / 3,
          0.08,
          0x190f0e,
        );
    }
  }
  if (portal) {
    // Fanlight, transom and heavy bronze trim across the shadowed recess.
    for (let i = 1; i < 12; i++) {
      const a = (i * Math.PI) / 12;
      const atRadius = (r0: number, v: number) =>
        at(x + Math.cos(a) * r0 + v, h + Math.sin(a) * r0, 0.096);
      b.quad(
        atRadius(0.13, -0.018),
        atRadius(0.13, 0.018),
        atRadius(r * 0.76, 0.04),
        atRadius(r * 0.76, -0.04),
        0x554338,
      );
    }
    box(x - r * 0.81, x + r * 0.81, h - 0.18, h + 0.02, 0.06, 0.21, 0x4c3327, finish.litTrim);
    for (const s of [-1, 1]) {
      const u = x + s * 0.18;
      box(u - 0.035, u + 0.035, y + 1.03, y + 1.55, 0.08, 0.17, 0xb48645, finish.metal);
    }
  }
  if (!portal) {
    for (let j = -1; j <= 1; j++)
      face(x + j * r * 0.5 - 0.033, x + j * r * 0.5 + 0.033, y, h + r * 0.8, 0.06, 0x57463a);
    for (let v = y + 0.76; v < h + r * 0.6; v += 0.83)
      face(x - r * 0.94, x + r * 0.94, v, v + 0.05, 0.062, 0x665349);
  }
}
// Wide opening under a shallow arch, with a keystone and stone springers.
export function segmental(
  b: Batch,
  f: Face,
  x: number,
  half: number,
  low: number,
  spring: number,
  stone: number,
  fill: number,
  kind: number = finish.metal,
) {
  const rise = half * 0.32,
    n = 8,
    d = 0.05;
  const point = (i: number, lift: number, out: number) => {
    const u = -1 + (2 * i) / n;
    return f.at(x + u * half * (1 + lift * 0.12), spring + rise * (1 - u * u) + lift * 0.36, out);
  };
  f.face(x - half, x + half, low, spring, d, fill, kind);
  for (let i = 0; i < n; i++) {
    const base = (j: number) => f.at(x + (-1 + (2 * j) / n) * half, spring, d);
    b.quad(base(i), base(i + 1), point(i + 1, 0, d), point(i, 0, d), fill, kind);
    b.quad(
      point(i, 0, 0.17),
      point(i + 1, 0, 0.17),
      point(i + 1, 1, 0.17),
      point(i, 1, 0.17),
      stone,
      finish.redBrick,
    );
    b.quad(point(i, 0, d), point(i + 1, 0, d), point(i + 1, 0, 0.17), point(i, 0, 0.17), 0x4b3129);
  }
  return spring + rise;
}
export function hip(
  b: Batch,
  x: number,
  z: number,
  w: number,
  d: number,
  y: number,
  top: number,
  color: number,
) {
  const ring: Point[] = [
    [x - w, z - d],
    [x + w, z - d],
    [x + w, z + d],
    [x - w, z + d],
  ];
  ring.forEach(([a, c], i) => {
    const [e, f] = ring[(i + 1) % 4];
    const ridge = (a: number, c: number) =>
      xyz(x + (a - x) * Math.max(0, 1 - d / w), top, z + (c - z) * Math.max(0, 1 - w / d));
    b.quad(xyz(a, y, c), xyz(e, y, f), ridge(e, f), ridge(a, c), color, finish.shingle);
  });
}
