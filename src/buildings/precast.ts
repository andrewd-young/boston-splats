import { finish, frame } from "../render/geometry.ts";
import { seed, type Point } from "../generation/geography.ts";
import type { FrontageBuilder } from "../generation/neighborhood.ts";
import { commercial } from "./commercial.ts";

// Panel joints follow floor slabs. Long elevations have grouped windows,
// while the ends expose the stair core between broad concrete shear walls.
export function precast({
  axis,
  floors,
  panel,
  frameColor,
}: {
  axis: Point;
  floors: number;
  panel: number;
  frameColor: number;
}): FrontageBuilder {
  const axisLength = Math.hypot(...axis);
  return (batch, w, near) => {
    const f = frame(batch, w.a, w.b, true);
    const { box, face, room, length } = f;
    const { top, base } = w;
    const key = seed(w.id + ":" + w.a.join());
    const alignment =
      Math.abs((w.b[0] - w.a[0]) * axis[0] + (w.b[1] - w.a[1]) * axis[1]) / (length * axisLength);
    const end = alignment < 0.48;
    const coping = 0x99958a;
    if (base || length < 1.65 || top < 8) {
      face(0, length, base, top, 0, panel, finish.concrete);
      return;
    }
    const ground = 4.25;
    const cap = top - 1.25;
    const step = (cap - ground) / (floors - 1);
    const count = end ? 1 : Math.max(1, Math.round(length / 4.4));
    const pitch = length / count;
    const half = Math.min(end ? 0.9 : 1.72, pitch * 0.36);
    const storefront = w.kind === "commercial";
    if (storefront) {
      commercial(batch, f, key, ground, top, near, undefined, w.panel);
      box(0, length, ground - 0.09, ground + 0.09, 0, 0.64, frameColor, finish.metal);
    } else {
      face(0, length, 0, ground, 0, panel, finish.concrete);
      face(0, length, 0, 0.6, 0.04, coping, finish.granite);
    }
    face(0, length, ground, cap, -0.17, 0x393d3b);
    for (let i = 0; i < count; i++) {
      const mid = (i + 0.5) * pitch,
        l = mid - half,
        r = mid + half;
      // Full-height reveals are shared by every floor in the stack.
      box(i * pitch + 0.012, l, ground, cap, -0.16, 0, panel, finish.concrete);
      box(r, (i + 1) * pitch - 0.012, ground, cap, -0.16, 0, panel, finish.concrete);
      const panes = end ? 2 : 3;
      for (let k = 1; k < panes; k++) {
        const x = l + (2 * half * k) / panes;
        face(x - 0.036, x + 0.036, ground, cap, -0.065, frameColor, finish.metal);
      }
      for (let j = 0; j < floors - 1; j++) {
        const y = ground + j * step;
        const sill = y + (end ? 0.07 : 0.32) * step,
          head = y + (end ? 0.96 : 0.77) * step;
        face(l, r, y, sill, 0, panel, finish.concrete);
        face(l, r, head, y + step, 0, panel, finish.concrete);
        room(l, r, sill, head, -0.12, 0x3f5965, key + 17 * j + 43 * i);
        if (!near) continue;
        face(l, r, head - 0.32, head - 0.28, -0.06, frameColor, finish.metal);
        box(l, r, sill - 0.066, sill, -0.15, 0.04, coping, finish.metal);
        box(l, r, head, head + 0.07, -0.15, 0.015, frameColor, finish.metal);
      }
    }
    for (let j = 1; j < floors - 1; j++) {
      const y = ground + j * step;
      face(0, length, y - 0.015, y + 0.015, 0.009, coping, finish.concrete);
    }
    box(0, length, cap, top, -0.22, 0.105, coping, finish.concrete);
    box(0, length, top - 0.12, top + 0.03, -0.23, 0.18, frameColor, finish.metal);
  };
}
