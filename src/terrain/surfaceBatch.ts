import { Color } from "three";
import { Batch } from "../render/geometry.ts";
import { xyz, type Point } from "../generation/geography.ts";
import { step, coarse, refined } from "./grade.ts";

// A single ear of a street polygon can reach across several blocks. Split
// the convex triangle at the grid planes before adding local crowns/ramps.
export class SurfaceBatch extends Batch {
  override cap(rings: Point[][], y: number, tint: number, kind = 0) {
    const first = this.indices.length;
    super.cap(rings, y, tint, kind);
    const triangles = this.indices.splice(first);
    const color = new Color(tint);
    const point = this.positions;
    function coord(i: number, axis: number) {
      return axis === 0
        ? point[3 * i]
        : axis === 1
          ? -point[3 * i + 2]
          : point[3 * i] - point[3 * i + 2];
    }
    const split = (poly: number[], axis: number, size = coarse) => {
      for (; axis < 3; axis++) {
        let lo = Infinity,
          hi = -Infinity;
        for (const i of poly) {
          const s = coord(i, axis);
          lo = Math.min(lo, s);
          hi = Math.max(hi, s);
        }
        const cut = size * Math.ceil((lo + 1e-6) / size);
        if (cut >= hi - 1e-6) continue;
        const lower: number[] = [],
          upper: number[] = [];
        let a = poly[poly.length - 1];
        for (const b of poly) {
          const da = coord(a, axis) - cut,
            db = coord(b, axis) - cut;
          if (da * db < 0) {
            const t = da / (da - db);
            const x = coord(a, 0) * (1 - t) + coord(b, 0) * t;
            const z = coord(a, 1) * (1 - t) + coord(b, 1) * t;
            const id = point.length / 3;
            this.vertex(xyz(x, y, z), color, x, z, kind);
            lower.push(id);
            upper.push(id);
          }
          if (db <= 0) lower.push(b);
          if (db >= 0) upper.push(b);
          a = b;
        }
        split(lower, axis + 1, size);
        split(upper, axis, size);
        return;
      }
      if (size === coarse && poly.some((i) => refined(coord(i, 0), coord(i, 1)))) {
        split(poly, 0, step);
        return;
      }
      for (let j = 2; j < poly.length; j++) this.indices.push(poly[0], poly[j - 1], poly[j]);
    };
    for (let i = 0; i < triangles.length; i += 3) split(triangles.slice(i, i + 3), 0);
  }
}
