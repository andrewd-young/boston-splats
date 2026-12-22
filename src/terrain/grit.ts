import { Color } from "three";
import type { Batch } from "../render/geometry.ts";

// Small fractured stones sit partly below the surface. Share the skirt
// vertices so each pebble needs only six vertices and five triangles.
const shades = [0x62594b, 0x423b32, 0x7e705e, 0xb19c80, 0x686662].map((value) => new Color(value));
export function pebble(batch: Batch, [x, y, z]: [number, number, number], rand: () => number) {
  const radius = 0.007 + 0.029 * rand() ** 2;
  const color = shades[Math.floor(rand() * shades.length)];
  const angle = rand() * Math.PI * 2;
  const start = batch.positions.length / 3;
  batch.vertex([x + radius * 0.18, y + radius * (0.32 + 0.45 * rand()), z], color, 0, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = angle + (i * 2 * Math.PI) / 5;
    const r = radius * (0.72 + 0.55 * rand());
    batch.vertex([x + Math.cos(a) * r, y - 0.004, z + Math.sin(a) * r * 0.78], color, 0, 0, 0);
    batch.indices.push(start, start + 1 + ((i + 1) % 5), start + 1 + i);
  }
}
