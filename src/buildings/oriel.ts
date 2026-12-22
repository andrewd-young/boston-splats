import { type Batch, finish, type frame } from "../render/geometry.ts";

// Three glazed facets share their corners and a closed sill and cap.
export function oriel(
  batch: Batch,
  f: ReturnType<typeof frame>,
  mid: number,
  width: number,
  low: number,
  high: number,
  pane: number,
  trim: number,
  sash: number,
  near: boolean,
  masonry?: number,
) {
  const half = Math.min(width * (masonry ? 0.39 : 0.45), 1.82),
    flat = half * 0.55;
  const y = low + (high - low) * 0.19,
    t = high - (high - low) * 0.215;
  const depth = masonry ? 0.78 : 0.72;
  const corners = [
    [-half, 0],
    [-flat, depth],
    [flat, depth],
    [half, 0],
  ];
  const at = (i: number, h: number) => f.at(mid + corners[i][0], h, corners[i][1]);
  for (let i = 0; i < 3; i++) {
    const [a, d] = corners[i],
      [b, e] = corners[i + 1];
    const p = (u: number, h: number) => f.at(mid + a + u * (b - a), h, d + u * (e - d));
    const panel = (l: number, r: number, b: number, t: number, color: number, kind: number) =>
      batch.quad(p(l, b), p(r, b), p(r, t), p(l, t), color, kind);
    panel(0, 1, low, y, masonry ?? trim, masonry ? finish.brick : finish.granite);
    panel(0, 1, t, high, masonry ?? sash, masonry ? finish.brick : finish.wood);
    const post = near ? 0.07 / Math.hypot(b - a, e - d) : 0;
    panel(post, 1 - post, y, t, pane, finish.glass);
    if (!near) continue;
    for (const u of [0, 1 - post]) panel(u, u + post, y, t, sash, finish.wood);
    // Project the mouldings beyond the glazing to catch real light.
    for (const [h, size] of [
      [low, 0.15],
      [y, 0.09],
      [(y + t) / 2, 0.055],
      [t, 0.12],
      [high - 0.14, 0.14],
    ]) {
      const color = h === low || h === t ? trim : sash;
      const q = (u: number, v: number) =>
        f.at(mid + (a + u * (b - a)) * 1.045, v, d + u * (e - d) + 0.053);
      batch.quad(q(0, h), q(1, h), q(1, h + size), q(0, h + size), color);
      batch.quad(p(0, h), p(1, h), q(1, h), q(0, h), color);
      batch.quad(q(0, h + size), q(1, h + size), p(1, h + size), p(0, h + size), color);
    }
  }
  for (const h of [low, high]) batch.quad(at(0, h), at(1, h), at(2, h), at(3, h), sash);
}
