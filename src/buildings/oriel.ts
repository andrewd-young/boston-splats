import { type Batch, finish, type frame } from "../render/geometry.ts";

// Glazed facets share their corners and a closed sill and cap.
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
  use?: "home" | "office",
  masonry?: number,
  material: number = finish.brick,
  bow = false,
  roomId = Math.round(100 * mid + low * 17) + pane,
) {
  const half = Math.min(width * (masonry ? 0.39 : 0.45), 1.82),
    flat = half * 0.55;
  const y = low + (high - low) * 0.19,
    t = high - (high - low) * 0.215;
  const depth = masonry ? 0.78 : 0.72;
  // A five-light bow projects no further than the original fitted bay.
  const corners = bow
    ? [
        [-half, 0],
        [-half * 0.84, depth * 0.59],
        [-half * 0.36, depth],
        [half * 0.36, depth],
        [half * 0.84, depth * 0.59],
        [half, 0],
      ]
    : [
        [-half, 0],
        [-flat, depth],
        [flat, depth],
        [half, 0],
      ];
  const at = (i: number, h: number) => f.at(mid + corners[i][0], h, corners[i][1]);
  let offset = mid - half;
  const facets = corners.length - 1;
  for (let i = 0; i < facets; i++) {
    const [a, d] = corners[i],
      [b, e] = corners[i + 1];
    const p = (u: number, h: number) => f.at(mid + a + u * (b - a), h, d + u * (e - d));
    const span = Math.hypot(b - a, e - d);
    const panel = (l: number, r: number, b: number, t: number, color: number, kind: number) =>
      batch.quad(
        p(l, b),
        p(r, b),
        p(r, t),
        p(l, t),
        color,
        kind,
        offset + l * span,
        (r - l) * span,
      );
    panel(0, 1, low, y, masonry ?? trim, masonry ? material : finish.granite);
    panel(0, 1, t, high, masonry ?? sash, masonry ? material : finish.wood);
    const post = near ? 0.07 / span : 0;
    // The front sash looks into the room. Side lights retain reflections
    // instead of projecting two extra interiors around the same corner.
    if (2 * i + 1 === facets) {
      const left = mid + a + post * span,
        right = mid + b - post * span;
      f.room(left, right, y, t, depth, pane, roomId, use);
      if (near && !bow) f.face(mid - 0.028, mid + 0.028, y, t, depth + 0.029, sash, finish.wood);
    } else panel(post, 1 - post, y, t, pane, finish.glass);
    if (near) for (const u of [0, 1 - post]) panel(u, u + post, y, t, sash, finish.wood);
    offset += span;
    if (!near) continue;
    // Project the mouldings beyond the glazing to catch real light.
    for (const [h, size] of [
      [low, 0.15],
      [y, 0.09],
      [(y + t) / 2, 0.055],
      [t, 0.12],
      [high - 0.14, 0.14],
    ]) {
      const stone = h === low || h === t;
      const color = stone ? trim : sash,
        kind = stone ? finish.granite : finish.wood;
      const q = (u: number, v: number) =>
        f.at(mid + (a + u * (b - a)) * 1.045, v, d + u * (e - d) + 0.053);
      batch.quad(q(0, h), q(1, h), q(1, h + size), q(0, h + size), color, kind);
      batch.quad(p(0, h), p(1, h), q(1, h), q(0, h), color, kind);
      batch.quad(q(0, h + size), q(1, h + size), p(1, h + size), p(0, h + size), color, kind);
    }
  }
  for (let i = 1; i < facets - 1; i += 2) {
    batch.quad(at(0, high), at(i, high), at(i + 1, high), at(i + 2, high), sash);
    batch.quad(at(0, low), at(i + 2, low), at(i + 1, low), at(i, low), sash);
  }
}
