import { type Batch, finish, type frame } from "../render/geometry.ts";
import { panelUV } from "../render/signs.ts";

// Continuous transoms, structural piers and a recessed glazed entry.
export function commercial(
  b: Batch,
  f: ReturnType<typeof frame>,
  seed: number,
  h: number,
  top: number,
  near: boolean,
  banner?: number,
  panel?: number,
) {
  const { box, face, at, length: w } = f,
    metal = 0x242628,
    head = h * 0.76;
  const n = Math.max(2, Math.round(w / 1.36)),
    pitch = (w - 0.42) / n,
    door = seed % 2 ? n - 1 : 0;
  box(0, w, head, h, 0, 0.23, 0x383433, finish.metal);
  if (panel !== undefined) {
    const half = Math.min(3.4, w / 2 - 0.12);
    face(w / 2 - half, w / 2 + half, head + 0.055, h - 0.075, 0.24, 0xffffff, 14);
    panelUV(b, panel);
  }
  for (const x of [0, w - 0.21]) box(x, x + 0.21, 0, h, 0, 0.32, 0x88817a, finish.stone);
  for (let i = 0; i < n; i++) {
    const l = 0.21 + pitch * i,
      r = l + pitch,
      d = i === door ? 0.025 : 0.17;
    face(l, r, 0, head, d, 0x34434a, finish.glass);
    box(l, l + 0.072, 0, head, 0, 0.225, metal, finish.metal);
    box(l, r, head * 0.73, head * 0.73 + 0.09, 0, 0.215, metal, finish.metal);
    if (i !== door) box(l, r, 0, 0.34, 0, 0.21, metal, finish.metal);
    else box(l + 0.15, l + 0.19, 0.86, 1.43, 0.03, 0.125, 0xadaba3, finish.chrome);
    if (!near || i === door || (seed + i) % 3 !== 1) continue;
    const x = (l + r) / 2;
    face(x - 0.31, x + 0.31, 0.69, 1.58, 0.18, 0xeee3d3);
    face(x - 0.27, x + 0.27, 1.14, 1.54, 0.188, seed % 2 ? 0xb13222 : 0xce842f);
    for (let k = 0; k < 4; k++)
      face(x - 0.25, x + 0.19 - 0.05 * (k % 2), 0.79 + k * 0.078, 0.81 + k * 0.078, 0.19, metal);
  }
  if (banner === undefined || top < h + 5 || w < 6) return;
  const x = 0.47,
    y = h + 1.2;
  for (const v of [y, y + 3.7])
    box(x - 0.046, x + 0.046, v, v + 0.065, 0, 1.36, metal, finish.metal);
  for (const side of [-1, 1]) {
    const p = (d: number, h: number) => at(x + 0.014 * side, h, d);
    const a = side > 0 ? 0.25 : 1.28,
      c = 1.53 - a;
    b.quad(p(a, y), p(c, y), p(c, y + 3.7), p(a, y + 3.7), 0xffffff, 14);
    panelUV(b, banner, true);
  }
}
