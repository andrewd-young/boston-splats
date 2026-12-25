import { frame, finish, type Batch } from "../render/geometry.ts";
import { panelUV } from "../render/signs.ts";
import type { Lot, Point } from "../generation/geography.ts";

// Carry the same horizontal deck bands around every facet of a curved footprint.
export function retailGarage(b: Batch, lot: Lot, address: Point, panel: number) {
  const { ring, top } = lot;
  const base = 4.35,
    levels = Math.round((top - base) / 3),
    pitch = (top - base) / levels;
  b.cap([ring], top, 0x777775);
  const edges = ring.map((a, i) => frame(b, a, ring[(i + 1) % ring.length]));
  const distance = (f: (typeof edges)[number]) => {
    const [x, , z] = f.at(f.length / 2, 0, 0);
    return Math.hypot(x - address[0], z + address[1]);
  };
  // A curved corner has only short facets. The sign and canopy run past them on the tangent.
  const front = edges.toSorted((a, b) => distance(a) - distance(b))[0];
  for (const f of edges) {
    const { face, box, length: w } = f;
    const bays = Math.max(1, Math.round(w / 1.48));
    face(0, w, -0.15, base, 0, 0x304046, finish.glass);
    face(0, w, base, top, -0.27, 0x1e2123);
    for (let j = 0; j < levels; j++) {
      const y = base + j * pitch;
      box(0, w, y, y + pitch * 0.67, -0.33, 0.03, 0xb7b3a8, finish.concrete);
      for (let x = 2.9; x < w; x += 2.9)
        face(x - 0.016, x + 0.016, y, y + pitch * 0.67, 0.04, 0x857f77);
    }
    box(0, w, top - 0.4, top, -0.32, 0.04, 0xaba9a2, finish.concrete);
    for (let i = 0; i < bays; i++) {
      const x = (i * w) / bays;
      box(x, x + 0.064, 0, base, 0, 0.08, 0x282f30, finish.metal);
      if (i % 4 === 0) box(x, x + 0.22, 0, top, -0.27, -0.13, 0xacaca4, finish.concrete);
    }
    box(0, w, 3.22, 3.36, 0, 0.16, 0x42423f, finish.metal);
    if (f === front) {
      face(w / 2 - 3.45, w / 2 + 3.45, base + 0.3, base + 1.3, 0.06, 0xffffff, 14);
      panelUV(b, panel);
      const half = Math.max(w / 2 - 0.05, 3.45);
      box(w / 2 - half, w / 2 + half, 3.53, 3.71, -0.3, 1.35, 0x365851, finish.metal);
      for (const x of [w / 2 - 1.24, w / 2])
        box(x, x + 1.19, 0, 2.64, 0, 0.12, 0x213238, finish.glass);
    }
  }
}
