import { finish, type Batch } from "../render/geometry.ts";
import type { Face } from "./masonry.ts";

// A sloped apron over the top storey keeps the surveyed ridge height.
// End cheeks close the profile even beside a lower building.
export function mansard(
  batch: Batch,
  f: Face,
  low: number,
  top: number,
  bays: number,
  key: number,
  copper: number,
  near: boolean,
  use?: "home" | "office",
) {
  const { length, at, box, face, room } = f;
  const pitch = length / bays,
    h = top - low;
  const slate = [0x484948, 0x534944, 0x43494b, 0x4e5351][key % 4];
  const edge = 0x342f2b;
  const depth = (y: number) => 0.056 + (0.63 * (top - y)) / h;
  const roof = (u: number, y: number) => at(u, y, depth(y));
  batch.quad(roof(0, low), roof(length, low), roof(length, top), roof(0, top), slate, finish.metal);
  for (const u of [0, length])
    batch.quad(at(u, low, 0), roof(u, low), roof(u, top), at(u, top, 0), edge, finish.metal);
  box(0, length, low - 0.2, low + 0.055, 0, 0.8, edge, finish.wood);
  box(0, length, low + 0.05, low + 0.12, 0, 0.83, copper, finish.metal);
  box(0, length, top - 0.1, top + 0.04, -0.08, 0.15, copper, finish.metal);
  if (near) {
    // Slates overlap in courses, with a broad shadow line under the eave.
    for (let y = low + 0.25; y < top - 0.12; y += 0.23)
      face(0, length, y, y + 0.018, depth(y) + 0.007, edge, finish.metal);
    for (let x = 0.19; x < length - 0.12; x += 0.42)
      box(x - 0.05, x + 0.05, low - 0.34, low - 0.2, 0, 0.57, edge, finish.wood);
  }
  const b = low + 0.19 * h,
    t = top - 0.25 * h;
  for (let i = 0; i < bays; i++) {
    const x = (i + 0.5) * pitch,
      half = Math.min(pitch * 0.24, 0.86);
    const l = x - half,
      r = x + half;
    for (const u of [l, r]) {
      batch.quad(roof(u, b), at(u, b, 0.69), at(u, t, 0.69), roof(u, t), copper, finish.metal);
      if (near) box(u - 0.075, u + 0.075, b, t, 0.56, 0.72, copper, finish.metal);
      else face(u - 0.075, u + 0.075, b, t, 0.72, copper, finish.metal);
    }
    room(l, r, b, t, 0.575, 0x354048, key + i, use);
    face(x - 0.035, x + 0.035, b, t, 0.64, edge, finish.wood);
    face(l, r, (b + t) * 0.5 - 0.038, (b + t) * 0.5 + 0.038, 0.64, edge, finish.wood);
    box(l - 0.13, r + 0.13, b - 0.09, b, 0, 0.77, copper, finish.metal);
    box(l - 0.14, r + 0.14, t, t + 0.1, 0, 0.8, copper, finish.metal);
    const peak = t + 0.1 + Math.min(0.55, h * 0.14);
    const apex = at(x, peak, 0.79);
    batch.quad(
      at(l - 0.13, t + 0.1, 0.79),
      at(r + 0.13, t + 0.1, 0.79),
      apex,
      apex,
      edge,
      finish.wood,
    );
    for (const u of [l - 0.16, r + 0.16]) {
      batch.quad(
        at(u, t + 0.1, 0.82),
        at(x, peak, 0.82),
        roof(x, peak),
        roof(u, t + 0.1),
        copper,
        finish.metal,
      );
      batch.quad(
        at(u, t + 0.1, 0.82),
        at(x, peak, 0.82),
        at(x, peak + 0.08, 0.82),
        at(u, t + 0.18, 0.82),
        copper,
        finish.metal,
      );
    }
  }
}

// Splayed stone headers, with a slightly proud centre voussoir.
export function lintel(
  batch: Batch,
  f: Face,
  l: number,
  r: number,
  t: number,
  color: number,
  near: boolean,
) {
  const { at, face } = f;
  const y = t + 0.24,
    mid = (l + r) / 2;
  batch.quad(
    at(l - 0.09, t, 0.135),
    at(r + 0.09, t, 0.135),
    at(r + 0.22, y, 0.135),
    at(l - 0.22, y, 0.135),
    color,
    finish.granite,
  );
  if (!near) return;
  for (const [a, b] of [
    [l - 0.09, l - 0.22],
    [r + 0.09, r + 0.22],
  ])
    batch.quad(at(a, t, 0), at(a, t, 0.135), at(b, y, 0.135), at(b, y, 0), color, finish.granite);
  face(l - 0.22, r + 0.22, y, y + 0.045, 0.15, color, finish.granite);
  batch.quad(
    at(l - 0.22, y + 0.045, 0),
    at(r + 0.22, y + 0.045, 0),
    at(r + 0.22, y + 0.045, 0.15),
    at(l - 0.22, y + 0.045, 0.15),
    color,
    finish.granite,
  );
  batch.quad(
    at(mid - 0.085, t, 0.16),
    at(mid + 0.085, t, 0.16),
    at(mid + 0.13, y + 0.064, 0.16),
    at(mid - 0.13, y + 0.064, 0.16),
    0xd3b99d,
    finish.granite,
  );
}

// A shallow fanlight fits in the masonry between the door head and belt course.
export function fanlight(
  batch: Batch,
  f: Face,
  x: number,
  bottom: number,
  radius: number,
  rise: number,
  trim: number,
  near = true,
) {
  const { at, box } = f;
  const point = (a: number, w: number, d: number) =>
    at(x + Math.cos(a) * (radius + w), bottom + Math.sin(a) * (rise + w), d);
  const center = at(x, bottom, 0.055);
  if (!near)
    f.face(
      x - radius - 0.22,
      x + radius + 0.22,
      bottom - 0.065,
      bottom + 0.015,
      0.26,
      trim,
      finish.granite,
    );
  else
    box(
      x - radius - 0.22,
      x + radius + 0.22,
      bottom - 0.065,
      bottom + 0.015,
      0,
      0.26,
      trim,
      finish.granite,
    );
  const segments = near ? 12 : 6;
  for (let i = 0; i < segments; i++) {
    const a = (i * Math.PI) / segments,
      b = ((i + 1) * Math.PI) / segments;
    batch.quad(center, point(a, 0, 0.055), point(b, 0, 0.055), center, 0x253438, finish.glass);
    if (near)
      batch.quad(
        point(a, 0, 0.05),
        point(b, 0, 0.05),
        point(b, 0, 0.215),
        point(a, 0, 0.215),
        trim,
        finish.granite,
      );
    batch.quad(
      point(a, 0, 0.215),
      point(b, 0, 0.215),
      point(b, 0.13, 0.215),
      point(a, 0.13, 0.215),
      trim,
      finish.granite,
    );
    if (!near) continue;
    batch.quad(
      point(a, 0.13, 0.215),
      point(b, 0.13, 0.215),
      point(b, 0.13, 0),
      point(a, 0.13, 0),
      trim,
      finish.granite,
    );
    if (i && i % 2 === 0)
      batch.quad(
        at(x - 0.016, bottom, 0.085),
        point(a - 0.025, 0, 0.085),
        point(a + 0.025, 0, 0.085),
        at(x + 0.016, bottom, 0.085),
        0x3e3026,
        finish.wood,
      );
  }
}
