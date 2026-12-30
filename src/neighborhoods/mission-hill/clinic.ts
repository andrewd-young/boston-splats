import survey from "../../../data/mission-hill/storefronts.json" with { type: "json" };
import { grade, seed } from "../../generation/geography.ts";
import type { FrontageBuilder } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const { corner, end } = survey.clinic;
const span = Math.hypot(end[0] - corner[0], end[1] - corner[1]);
const metal = 0x414748,
  clay = 0xab5e50;

// The survey splits the avenue into five walls. Measure from the Mission
// Street corner to carry the glass across the first four and return it uphill.
export function clinic(panel: number): FrontageBuilder {
  return (batch, w, near) => {
    const { a, b, datum, top } = w;
    const { box, face, room, length } = frame(batch, a, b, true, datum);
    const start = Math.hypot(a[0] - corner[0], a[1] - corner[1]);
    const stop = Math.hypot(b[0] - corner[0], b[1] - corner[1]);
    const front =
      Math.abs(stop - start - length) < 0.03 &&
      stop <= span + 0.03 &&
      Math.abs(start + Math.hypot(a[0] - end[0], a[1] - end[1]) - span) < 0.03;
    const lobby = front && start < span * 0.35;
    const curtain = (front && start < span * 0.75) || (stop < 11 && !front);
    const low = Math.min(grade(...a), grade(...b)) - (datum ?? 0) - 0.4;
    face(0, length, low, top, 0, clay, finish.metal);
    face(0, length, low, 0.55, 0.012, metal, finish.granite);
    box(0, length, top - 0.16, top + 0.05, -0.04, 0.1, metal, finish.metal);
    if (length < 2) return;
    if (near) {
      for (let y = 0.6; y < top; y += 0.76) face(0, length, y, y + 0.018, 0.01, 0x723f36);
      for (let x = 1.5; x < length; x += 1.5) face(x, x + 0.016, 0.6, top, 0.011, 0x79473e);
    }
    const n = seed(a.join());
    function glass(l: number, r: number, y: number, h: number) {
      const count = Math.max(1, Math.round((r - l) / 1.55));
      const width = (r - l) / count;
      for (let i = 0; i < count; i++) {
        const x = l + width * i;
        room(x, x + width, y, h, 0.055, 0x627780, n + i + Math.round(y * 13), "office");
        box(x, x + 0.047, y, h, 0.04, 0.12, metal, finish.metal);
      }
      for (const edge of [y, h])
        box(l, r, edge - 0.04, edge + 0.04, 0.03, 0.13, metal, finish.metal);
    }
    if (curtain) {
      const rise = (top - 4.6) / 3;
      for (let i = 0; i < 3; i++) glass(0, length, 4 + i * rise, 4 + (i + 1) * rise);
      box(0, length, 3.78, 4, 0, 0.25, metal, finish.metal);
    } else {
      for (const y of [5.05, 8.3, 11.55]) glass(length * 0.13, length * 0.87, y, y + 1.67);
    }
    if (lobby) {
      glass(0, length, 0.06, 3.46);
      for (let i = 0; i < 3; i++) {
        const x = 0.3 + (i * (length - 0.6)) / 2;
        box(x - 0.18, x + 0.18, low, 3.56, 0.27, 0.65, 0xc8beb1, finish.concrete);
      }
      box(0, length, 3.45, 3.78, 0, 0.86, clay, finish.metal);
      if (start < 1) return;
      const mid = length * 0.75;
      box(mid - 1.5, mid + 1.5, 2.52, 2.64, 0.12, 0.25, metal, finish.metal);
      for (const d of [-1.44, 0, 1.44])
        box(mid + d - 0.04, mid + d + 0.04, 0, 2.55, 0.12, 0.25, metal, finish.metal);
      for (const d of [-0.17, 0.17])
        box(mid + d - 0.02, mid + d + 0.02, 0.78, 1.48, 0.24, 0.35, 0xdddada, finish.metal);
    } else if (front && start < span * 0.55) {
      face(0.24, 5.88, 2.16, 2.89, 0.04, 0xffffff, 14);
      panelUV(batch, panel);
      glass(6.3, length - 0.36, 1.37, 2.89);
    } else glass(length * 0.14, length * 0.86, 1.37, 2.89);
  };
}
