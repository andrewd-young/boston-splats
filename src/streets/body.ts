import * as T from "three";
import type { Point3 } from "../render/model.ts";

// All longitudinal stations are in metres from the vehicle centre, nose along +Z.
export interface Body {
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
  upholstery: number;
}

// The panels, glass and cabin trim share these curves so their edges meet.
export function outline({ length, width, belt, height, back, roof, brow }: Body) {
  const L = length / 2 - 0.045,
    w = width / 2,
    tall = height > 1.6,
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
  // Broad rear sail panel, B pillar and a separate quarter light on estates.
  const longRoof = roof < -1.6,
    post = longRoof ? 0.57 : 0.48;
  const pillars = [
    [0, longRoof ? 0.064 : 0.105],
    [post - 0.021, post + 0.021],
    [0.966, 1],
    ...(longRoof ? [[0.217, 0.241]] : []),
  ];
  // Broaden the sail panel toward its base.
  const pillar = ([a, b]: number[], u: number, v: number, s: number) =>
    cabin(T.MathUtils.lerp(a, b + (a === 0 ? 0.046 * (1 - v) : 0), u), v, s);
  return {
    L,
    w,
    tall,
    sill,
    post,
    pillars,
    pillar,
    longRoof,
    nose,
    shoulder,
    breadth,
    edge,
    hood,
    cabin,
    span,
  };
}
export type Outline = ReturnType<typeof outline>;
