import type { Lot } from "../generation/geography.ts";
import type { FrontageBuilder } from "../generation/neighborhood.ts";
import { finish, frame, type Batch } from "../render/geometry.ts";

const stone = 0xd3c4ad,
  dark = 0x343637;

// Single-storey shops at the foot of the slab, and the blank plant rooms on its roof.
export const stripShops: FrontageBuilder = (b, { a, b: end, base, top }) => {
  const { face, box, length: w } = frame(b, a, end);
  if (base) {
    face(0, w, base, top, 0, stone, finish.concrete);
    return;
  }
  const count = Math.max(1, Math.round(w / 2.1)),
    head = top - 0.95;
  face(0, w, -0.18, head, 0, 0x344550, finish.glass);
  box(0, w, -0.18, 0.32, -0.05, 0.12, dark, finish.concrete);
  for (let i = 0; i <= count; i++) {
    const u = Math.max(0.04, Math.min(w - 0.04, (i * w) / count));
    box(u - 0.04, u + 0.04, 0.32, head, -0.02, 0.09, dark, finish.metal);
  }
  box(0, w, 2.72, 2.8, -0.02, 0.09, dark, finish.metal);
  box(0, w, head, top + 0.12, -0.2, 0.3, stone, finish.concrete);
};

// Projecting concrete grid with shop windows set behind a column line.
export function stripWindows(b: Batch, { ring, top }: Lot) {
  const base = 4.8,
    floors = Math.round((top - base) / 3.25),
    pitch = (top - base) / floors;
  b.cap([ring], top, 0x918779);
  for (const [i, a] of ring.entries()) {
    const { face, box, length: w } = frame(b, a, ring[(i + 1) % ring.length]);
    const count = Math.max(1, Math.round(w / 6.3)),
      width = w / count;
    face(0, w, -0.18, top, 0, 0x344550, finish.glass);
    box(0, w, base - 0.82, base, 0, 1.16, stone, finish.concrete);
    for (let k = 0; k <= count; k++) {
      const x = k * width;
      box(x - 0.29, x + 0.29, -0.1, base - 0.82, 0.54, 1.13, stone, finish.concrete);
      box(x - 0.21, x + 0.21, base, top, 0, 0.62, stone, finish.concrete);
      if (k === count) break;
      for (let j = 1; j < 4; j++) {
        const u = x + (j * width) / 4;
        face(u - 0.037, u + 0.037, 0, top, 0.05, dark, finish.metal);
      }
      if (k % 3 === 0) {
        box(x + 0.32, x + width - 0.32, 3.07, 3.25, 0.12, 1.63, 0xad5b2e, finish.canvas);
        box(
          x + width * 0.5 - 0.77,
          x + width * 0.5 + 0.77,
          0,
          2.67,
          0,
          0.16,
          0x243235,
          finish.glass,
        );
      }
    }
    for (let j = 0; j < floors; j++) {
      const y = base + j * pitch;
      box(0, w, y, y + 0.34, 0, 0.53, stone, finish.concrete);
      box(0, w, y + pitch - 0.67, y + pitch, 0, 0.28, stone, finish.concrete);
      face(0, w, y + 0.34, y + 0.48, 0.08, dark, finish.metal);
    }
    box(-0.28, w + 0.28, top - 0.22, top + 0.38, 0, 0.94, stone, finish.concrete);
  }
}
