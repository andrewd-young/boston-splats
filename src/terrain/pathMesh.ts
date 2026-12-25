import { pebble } from "./grit.ts";
import { random, xyz } from "../generation/geography.ts";
import { type Batch, finish } from "../render/geometry.ts";
import { Color } from "three";

import type { pathField, PathSample } from "./path.ts";
type Sample = PathSample & { index?: number };
export function drawPath(field: ReturnType<typeof pathField>, batch: Batch, x: number, z: number) {
  const { shoulder } = field;
  const rand = random("shoulder:" + x + "," + z);
  const color = new Color(0xffffff);
  function vertex(p: Sample) {
    if (p.index === undefined) {
      p.index = batch.positions.length / 3;
      const y = p.h * Math.min(1, Math.max(0, p.d / shoulder));
      batch.vertex(xyz(p.x, y, p.z), color, p.soft ? p.d : 1, 1, finish.path);
    }
    return p.index;
  }
  // Split at the foot and crest of the rolled edge, sharing the contour
  // between neighboring triangles even where paths meet or turn.
  function triangle(a: Sample, b: Sample, c: Sample) {
    if (Math.max(a.d, b.d, c.d) <= 0) return;
    // Use the same path elevation as the walker, just inside the broken edge.
    if (a.soft && b.soft && c.soft && Math.min(a.d, b.d, c.d) < 0.25 && rand() < 0.26) {
      const u = rand(),
        v = (1 - u) * rand(),
        w = 1 - u - v;
      const d = a.d * u + b.d * v + c.d * w;
      if (d > shoulder && d < 0.25) {
        const px = a.x * u + b.x * v + c.x * w,
          pz = a.z * u + b.z * v + c.z * w;
        pebble(batch, xyz(px, field.elevation(px, pz), pz), rand);
      }
    }
    if (Math.min(a.d, b.d, c.d) >= shoulder) {
      batch.indices.push(vertex(a), vertex(b), vertex(c));
      return;
    }
    let face = [a, b, c];
    for (const d of [0, shoulder]) {
      const upper: Sample[] = [],
        lower: Sample[] = [];
      let p = face[face.length - 1];
      for (const q of face) {
        if (p.d < d !== q.d < d) {
          const t = (d - p.d) / (q.d - p.d);
          const cut = {
            x: p.x + t * (q.x - p.x),
            z: p.z + t * (q.z - p.z),
            h: p.h + t * (q.h - p.h),
            soft: t < 0.5 ? p.soft : q.soft,
            d,
          };
          upper.push(cut);
          lower.push(cut);
        }
        (q.d < d ? lower : upper).push(q);
        p = q;
      }
      if (d > 0) emit(lower);
      face = upper;
    }
    emit(face);
  }
  function emit(face: Sample[]) {
    for (let i = 2; i < face.length; i++)
      batch.indices.push(vertex(face[0]), vertex(face[i - 1]), vertex(face[i]));
  }
  field.triangles(x, z, triangle);
}
