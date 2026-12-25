import * as T from "three";
import { xyz } from "../../generation/geography.ts";
import { finish, type Batch } from "../../render/geometry.ts";

type Vector = [number, number, number];
const bronze = 0x4e4030,
  sides = 8;

// Tapered round limb between two points, with a rounded cap at each end.
function limb(b: Batch, p: Vector, q: Vector, r0: number, r1: number) {
  const a = new T.Vector3(...p),
    axis = new T.Vector3(...q).sub(a),
    length = axis.length();
  axis.normalize();
  const side = new T.Vector3(Math.abs(axis.y) > 0.9 ? 1 : 0, Math.abs(axis.y) > 0.9 ? 0 : 1, 0)
    .cross(axis)
    .normalize();
  const other = axis.clone().cross(side);
  const rings = [
    [-r0 * 0.9, r0 * 0.4],
    [-r0 * 0.45, r0 * 0.88],
    [0, r0],
    [length, r1],
    [length + r1 * 0.45, r1 * 0.88],
    [length + r1 * 0.9, r1 * 0.4],
  ].map(([t, r]) =>
    Array.from({ length: sides }, (_, i): Vector => {
      const w = (i * Math.PI * 2) / sides;
      const v = a
        .clone()
        .addScaledVector(axis, t)
        .addScaledVector(side, r * Math.cos(w))
        .addScaledVector(other, r * Math.sin(w));
      return [v.x, v.y, v.z];
    }),
  );
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < sides; i++) {
      const k = (i + 1) % sides;
      b.quad(rings[j - 1][i], rings[j - 1][k], rings[j][k], rings[j][i], bronze, finish.metal);
    }
}

// Life-size ballplayer in bronze, facing the street with a bat at the shoulder.
export function figure(b: Batch, x: number, z: number, base: number, pose: number) {
  const at = (side: number, y: number, out: number): Vector => xyz(x + out, base + y, z + side);
  const lean = pose % 2 ? 0.05 : -0.04;
  for (const s of [-1, 1]) {
    limb(b, at(s * 0.17, 0.06, 0.06), at(s * 0.17, 0.05, 0.2), 0.055, 0.05);
    limb(b, at(s * 0.17, 0.08, 0.02), at(s * 0.13, 0.5, 0.05), 0.06, 0.08);
    limb(b, at(s * 0.13, 0.5, 0.05), at(s * 0.1, 0.94, 0), 0.085, 0.11);
  }
  limb(b, at(0, 0.98, 0), at(lean, 1.2, 0.01), 0.17, 0.17);
  limb(b, at(lean, 1.2, 0.01), at(lean, 1.42, 0), 0.18, 0.2);
  limb(b, at(lean, 1.5, 0), at(lean, 1.62, 0.02), 0.07, 0.065);
  limb(b, at(lean, 1.7, 0.02), at(lean, 1.78, 0.02), 0.105, 0.11);
  limb(b, at(lean, 1.82, 0.04), at(lean, 1.81, 0.18), 0.075, 0.04);
  const hand = pose % 2 ? at(0.2, 1.26, 0.24) : at(-0.26, 0.98, 0.16);
  for (const s of [-1, 1]) {
    const elbow = at(lean + s * 0.33, 1.2, 0.08);
    limb(b, at(lean + s * 0.21, 1.46, 0), elbow, 0.075, 0.058);
    limb(b, elbow, s > 0 || pose % 2 ? hand : at(-0.3, 0.98, 0.14), 0.055, 0.042);
  }
  if (pose % 2) limb(b, hand, at(0.4, 1.98, 0.02), 0.018, 0.036);
}
