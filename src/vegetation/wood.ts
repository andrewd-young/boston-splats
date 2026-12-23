import * as T from "three";
import { type Batch, finish } from "../render/geometry.ts";

function section(a: T.Vector3, b: T.Vector3, r: number) {
  const axis = b.clone().sub(a).normalize();
  const u = new T.Vector3(0, 0, 1).cross(axis).normalize(),
    v = axis.clone().cross(u);
  const sides = r > 0.1 ? 14 : 5;
  function point(i: number, p: T.Vector3, w: number): [number, number, number] {
    const t = i === sides ? 0 : (i * Math.PI * 2) / sides;
    const x = w * Math.cos(t),
      y = w * Math.sin(t);
    return [p.x + u.x * x + v.x * y, p.y + u.y * x + v.y * y, p.z + u.z * x + v.z * y];
  }
  return { point, sides };
}

export function limb(
  batch: Batch,
  a: T.Vector3,
  b: T.Vector3,
  r: number,
  s: number,
  { point, sides } = section(a, b, r),
) {
  let lower = point(0, a, r),
    upper = point(0, b, s);
  for (let i = 1; i <= sides; i++) {
    const nextLower = point(i, a, r),
      nextUpper = point(i, b, s);
    batch.quad(lower, nextLower, nextUpper, upper, 0x584637, finish.bark);
    lower = nextLower;
    upper = nextUpper;
  }
}
// Use the same plane, radius and polygon at each join. Independently
// oriented tubes leave a crescent open on the outside of a bend.
export function trunkMesh(
  batch: Batch,
  root: T.Vector3,
  knee: T.Vector3,
  fork: T.Vector3,
  crown: T.Vector3,
  radius: number,
) {
  const profile = section(root, fork, radius);
  limb(batch, root, knee, radius * 1.33, radius * 0.93, profile);
  limb(batch, knee, fork, radius * 0.93, radius * 0.72, profile);
  limb(batch, fork, crown, radius * 0.72, 0.042, profile);
}
