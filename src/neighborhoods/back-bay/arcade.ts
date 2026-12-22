import { finish, frame, type Batch } from "../../render/geometry.ts";
import type { FrontageBuilder } from "../../generation/neighborhood.ts";
import type { Point } from "../../generation/geography.ts";
import { centerLetters } from "./prudential.ts";

type Palette = { stone: number; aluminum: number; bronze: number; glass: number };
export type Portal = {
  form: "pavilion" | "rotunda";
  a: Point;
  b: Point;
  head: number;
  returnDepth: number;
  canopy: number;
  drums: number;
  letters: number;
};

export function arcade(
  { stone, aluminum, bronze, glass }: Palette,
  entries: ((x: number, z: number) => boolean)[],
): FrontageBuilder {
  return (batch, w, near) => {
    const { base, top } = w;
    if (entries.some((inside) => inside((w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2))) return;
    const { length, box, face, room } = frame(batch, w.a, w.b, true);
    if (length < 0.01) return;
    const bays = Math.max(1, Math.round(length / 3.4)),
      span = length / bays;
    face(0, length, base, top, -0.01, stone, finish.stone);
    if (top - base < 1) return;
    box(0, length, top - 0.38, top + 0.06, -0.08, 0.24, aluminum, finish.metal);
    if (base || top < 5.6 || span < 1.15) return;
    const retail = w.street || length > 6;
    if (!retail) return;
    const head = Math.min(5.65, top - 1);
    for (let i = 0; i < bays; i++) {
      const x = i * span;
      room(x, x + span, 0.25, head, 0.03, glass, Math.round(w.a[1] * 7) + i);
      if (near) box(x, x + 0.11, 0.24, head, 0.02, 0.16, bronze, finish.metal);
      else face(x, x + 0.11, 0.24, head, 0.16, bronze, finish.metal);
      if (near)
        face(x + span / 2 - 0.025, x + span / 2 + 0.025, 0.25, head, 0.09, bronze, finish.metal);
    }
    box(0, length, 0, 0.26, -0.035, 0.18, bronze, finish.granite);
    box(0, length, head, head + 0.42, 0, 0.41, bronze, finish.metal);
    face(0, length, 3.04, 3.13, 0.125, aluminum, finish.metal);
    if (top > head + 4) {
      face(0, length, head + 1, top - 1.12, 0.03, glass, finish.curtain);
      for (let i = 0; i < bays; i++)
        box(i * span, i * span + 0.26, head + 0.42, top - 0.38, 0, 0.24, stone, finish.granite);
    }
  };
}

// A broad centre bay transitions through two angled returns on each side.
function spread(depth: number, total: number) {
  return depth < 2.5 ? depth * 1.68 : 4.2 + ((depth - 2.5) * 2.5) / (total - 2.5);
}
function drumLayout(width: number, count: number) {
  const pitch = (width - 0.6) / count;
  return {
    pitch,
    radius: Math.min(1.28, pitch * 0.34),
    axis: 0.09,
    center: (i: number) => 0.3 + (i + 0.5) * pitch,
  };
}
// The outer half of each revolving door projects beyond the roofprint.
export function portalBarrier({ a, b, returnDepth, drums, form }: Portal) {
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dx = (b[0] - a[0]) / width,
    dz = (b[1] - a[1]) / width;
  const { pitch, radius: r, center, axis } = drumLayout(width, drums);
  return (x: number, z: number) => {
    const d = (x - a[0]) * dz - (z - a[1]) * dx;
    if (d < -returnDepth || d > r + 0.1) return false;
    const u = (x - a[0]) * dx + (z - a[1]) * dz;
    const wing = form === "rotunda" ? spread(-d, returnDepth) : 0;
    if (u < -wing || u > width + wing) return false;
    const mid = center(Math.floor((u - 0.3) / pitch));
    return d < 0.25 || (u - mid) ** 2 + (d - axis) ** 2 < r * r;
  };
}

type Frame = ReturnType<typeof frame>;
function escalator(batch: Batch, { box, at, length }: Frame, depth: number) {
  const run = length - 3.6,
    rise = 5.2,
    start = 1.8;
  const steps = Math.ceil(run / 0.31);
  for (let i = 0; i < steps; i++) {
    const x = start + (run * i) / steps,
      y = (rise * (i + 1)) / steps;
    box(
      x,
      x + run / steps,
      y - rise / steps - 0.02,
      y,
      -depth - 1.8,
      -depth,
      0x363c3e,
      finish.metal,
    );
  }
  for (const d of [-depth, -depth - 1.8]) {
    for (const [bottom, top, tint] of [
      [-0.6, 0, 0x929997],
      [0, 0.88, 0x405456],
      [0.88, 0.98, 0x171d1f],
    ]) {
      const p = (s: number, y: number) => at(start + s * run, y + s * rise, d + 0.012);
      batch.quad(p(0, bottom), p(1, bottom), p(1, top), p(0, top), tint, finish.metal);
    }
  }
}

function roofGrid(f: Frame, depth: number, overhang: number, head: number) {
  const { box, length: w } = f,
    white = 0xeef2f1;
  box(-0.3, w + 0.3, head - 0.4, head, -depth, 0.29, white, finish.granite);
  for (let i = 0; i <= 12; i++) {
    const x = -1 + ((w + 2) * i) / 12;
    box(x - 0.064, x + 0.064, head - 0.32, head + 0.08, -depth, overhang, white, finish.metal);
  }
  for (let i = 0; i <= 5; i++) {
    const d = (i * overhang) / 5;
    box(-1.1, w + 1.1, head - 0.09, head + 0.14, d - 0.06, d + 0.06, white, finish.metal);
    if (i)
      box(-1, w + 1, head + 0.06, head + 0.09, d - overhang / 5, d, 0xf0fcff, finish.illuminated);
  }
}

function rotunda(batch: Batch, f: Frame, spec: Portal) {
  const { head, canopy } = spec;
  const { at, length: w } = f;

  const ring: Point[] = [];
  // High clerestory set back above the faceted parapet.
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10;
    const [x, , z] = at(w / 2 + 7.88 * Math.cos(a), head, -8.1 + 7.88 * Math.sin(a));
    ring.push([x, -z]);
  }
  batch.cap([ring], head + 2.58, 0x737974, finish.metal);
  ring.forEach((a, i) => {
    const { box, face, length } = frame(batch, a, ring[(i + 1) % ring.length]);
    face(0, length, head - 0.15, head + 2.53, 0, 0x27393f, finish.window);
    box(0, 0.08, head - 0.15, head + 2.53, 0, 0.09, 0xbbc1bd, finish.metal);
    box(0, length, head + 2.44, head + 2.58, 0, 0.12, 0xbac2bf, finish.metal);
  });
  // Radial canopy ribs and a continuous curved rim under the suspended sign.
  const rib = (i: number, y: number, r: number) => {
    const a = (i / 24 - 0.5) * 1.74;
    return at(w / 2 + r * Math.sin(a), y, r * Math.cos(a) - 8);
  };
  for (let i = 0; i < 24; i++) {
    const outer = 8 + canopy;
    const panel = (a: number, b: number, r: number, s: number, y: number, color: number) =>
      batch.quad(rib(a, y, r), rib(b, y, r), rib(b, y, s), rib(a, y, s), color, finish.metal);
    panel(i, i + 1, 6.6, outer, 4.12, 0xadc0bd);
    panel(i, i + 0.14, 6.6, outer, 4.07, 0x464f51);
    batch.quad(
      rib(i, 4.03, outer),
      rib(i + 1, 4.03, outer),
      rib(i + 1, 4.24, outer),
      rib(i, 4.24, outer),
      0xdfe3df,
      finish.metal,
    );
    if (i % 4 === 0 && i > 0) {
      batch.quad(
        rib(i, 4.2, outer),
        rib(i + 0.06, 4.2, outer),
        rib(i + 0.06, 6.19, 7.75),
        rib(i, 6.19, 7.75),
        0xd5d9d5,
        finish.metal,
      );
    }
  }
}

export function portal(batch: Batch, spec: Portal, palette: Palette, panes?: Batch) {
  const { a, b, head, returnDepth: depth, canopy, drums } = spec;
  const { bronze, aluminum } = palette;
  const f = frame(batch, a, b),
    { box, face, at, length: w } = f;
  const rounded = spec.form === "rotunda";
  const wing = rounded ? spread(depth, depth) : 0;
  const corner = (u: number, d: number): Point => {
    const [x, , z] = at(u, 0, d);
    return [x, -z];
  };
  const backLeft = corner(-wing, -depth),
    backRight = corner(w + wing, -depth);
  const outline = rounded
    ? [
        backLeft,
        corner(-spread(2.5, depth), -2.5),
        a,
        b,
        corner(w + spread(2.5, depth), -2.5),
        backRight,
      ]
    : [backLeft, a, b, backRight];
  batch.cap([outline], head, 0x939d9a, finish.metal);
  batch.cap([outline], 0.018, 0xbab7ac, finish.granite);
  face(-wing, w + wing, 0.02, head, -depth, 0x496368, finish.window);
  for (let y = 3.5; y < head; y += 4.2) {
    box(-wing, w + wing, y, y + 0.24, -depth, -depth + 1.25, 0xb6b7ac, finish.granite);
  }
  for (let x = 0; x < w; x += 1.25)
    box(x, x + 0.08, 3.75, head, -depth, -depth + 0.14, aluminum, finish.metal);
  for (let d = 1; d < depth; d += 1.24) {
    box(0, w, head - 0.54, head - 0.38, -d, -d + 0.11, aluminum, finish.metal);
    box(0.5, w - 0.5, head - 0.57, head - 0.54, -d, -d + 0.092, 0xfff1c7, finish.illuminated);
  }
  for (const x of [0.58, w - 0.58])
    box(x - 0.17, x + 0.17, 0.02, head, -3.3, -2.85, 0xd0d6d3, finish.granite);
  if (rounded) {
    rotunda(batch, f, spec);
    for (let i = 0; i < 15; i++)
      box(
        1.8,
        w - 1.8,
        0,
        0.16 * (i + 1),
        -depth,
        -depth + 4.7 - i * 0.31,
        0xb5b8ae,
        finish.granite,
      );
    for (const x of [1.7, w - 1.8]) {
      const rail = (d: number, y: number) => at(x, y, d);
      batch.quad(
        rail(-depth, 3.36),
        rail(4.7 - depth, 1),
        rail(4.7 - depth, 1.074),
        rail(-depth, 3.434),
        aluminum,
        finish.metal,
      );
    }
  } else {
    roofGrid(f, depth, canopy, head);
    escalator(batch, f, 1.67);
    escalator(batch, f, 4.32);
    box(w - 1.8, w, 4.81, 5.2, -depth, -1.4, aluminum, finish.metal);
  }
  for (let j = 0; j < outline.length - 1; j++) {
    const start = outline[j],
      end = outline[j + 1];
    const wall = frame(batch, start, end),
      span = wall.length;
    if (panes) frame(panes, start, end).face(0, span, 0, head, 0, 0xffffff);
    const count = Math.ceil(span / (rounded ? 1.6 : 2.24));
    const metal = rounded ? aluminum : bronze;
    for (let k = 0; k <= count; k++) {
      const x = (k * span) / count,
        half = rounded ? 0.048 : 0.022;
      wall.box(x - half, x + half, start === a ? 3.55 : 0, head, -0.1, 0.036, metal, finish.metal);
    }
    for (let y = 3.57; y < head; y += rounded ? 3.4 : 1.55)
      wall.box(0, span, y, y + 0.049, -0.08, 0.041, metal, finish.metal);
    if (rounded) {
      for (const y of [5.12, head - 1.81, head - 0.28])
        wall.box(0, span, y, y + 0.34, -0.15, 0.19, aluminum, finish.metal);
      for (const x of [0, span]) {
        wall.box(x - 0.35, x + 0.35, 0, head - 1.5, -0.27, 0.29, 0xe4d8b9, finish.granite);
        wall.box(x - 0.12, x + 0.12, 0, head - 1.54, 0.27, 0.34, 0xddd0ae, finish.granite);
        for (let y = 0.65; y < head - 1.8; y += 0.94)
          wall.face(x - 0.35, x + 0.35, y, y + 0.026, 0.35, 0x877f6b, finish.metal);
      }
    }
  }
  const y = rounded ? 5.46 : 3.72;
  box(0.1, w - 0.1, y - 0.13, y, -0.04, rounded ? 0.55 : 1.15, aluminum, finish.metal);
  centerLetters(batch, f, y, rounded ? 0.44 : 1.02, spec.letters);
  const { radius, center, axis } = drumLayout(w, drums);
  for (let i = 0; i < drums; i++) {
    const mid = center(i);
    const arc = (k: number, h: number) =>
      at(
        mid + Math.sin((k * Math.PI) / 14) * radius,
        h,
        axis + radius * Math.cos((k * Math.PI) / 14),
      );
    for (let k = -7; k < 7; k++) {
      const band = (lo: number, hi: number, c: number, kind: number) =>
        batch.quad(arc(k, lo), arc(k + 1, lo), arc(k + 1, hi), arc(k, hi), c, kind);
      band(0, 0.13, bronze, finish.metal);
      panes?.quad(arc(k, 0.13), arc(k + 1, 0.13), arc(k + 1, 2.63), arc(k, 2.63), 0xffffff);
      panes?.quad(arc(k, 2.96), arc(k + 1, 2.96), arc(k + 1, 3.57), arc(k, 3.57), 0xffffff);
      band(2.63, 2.96, aluminum, finish.metal);
      if (k % 3 === 0)
        batch.quad(
          arc(k - 0.1, 0.13),
          arc(k + 0.21, 0.13),
          arc(k + 0.21, 2.63),
          arc(k - 0.1, 2.63),
          bronze,
          finish.metal,
        );
    }
    box(mid - 0.042, mid + 0.042, 0.02, 2.64, -0.05, radius + 0.11, aluminum, finish.metal);
    for (const side of [-1, 1]) {
      const handle = mid + side * 0.135;
      box(
        handle - 0.023,
        handle + 0.023,
        0.8,
        1.48,
        radius + 0.07,
        radius + 0.19,
        aluminum,
        finish.metal,
      );
      for (const y of [0.81, 1.46])
        box(
          handle - 0.018,
          handle + 0.018,
          y,
          y + 0.025,
          radius + 0.02,
          radius + 0.16,
          aluminum,
          finish.metal,
        );
      const x = mid + side * radius;
      box(x - 0.056, x + 0.056, 0, 3.6, 0, 0.24, bronze, finish.metal);
    }
  }
}
