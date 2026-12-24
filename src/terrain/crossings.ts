import { frame, finish, type Batch } from "../render/geometry.ts";
import { xyz, random, type Span } from "../generation/geography.ts";

function pier(batch: Batch, s: Span) {
  const { a, b, width, start, end, length } = s;
  // Use the same water-level plane as deck(). The land grade can change
  // across a single plank, especially at the hinge of the gangway.
  const firstVertex = batch.positions.length;
  const { box, at } = frame(batch, a, b, false, start);
  if (s.landing) {
    box(0, length, -0.32, -0.02, -width, width, 0x77746f, finish.granite);
    const n = Math.ceil((width * 2) / 1.35);
    for (let i = 0; i < n; i++) {
      const d = width * ((2 * i) / n - 1);
      box(
        0,
        length,
        -0.12,
        0,
        d,
        d + (width * 2) / n - 0.009,
        i % 3 ? 0xbdb8b1 : 0xb0aca5,
        finish.granite,
      );
    }
  } else {
    const rand = random("pier:" + a);
    // Recess the core behind the fascia and butt the side boards into the end caps.
    const cap = 0.08;
    const inset = cap / 2;
    box(inset, length - inset, -0.38, -0.058, inset - width, width - inset, 0x514235, finish.wood);
    const n = Math.round(length / 0.15);
    for (let i = 0; i < n; i++) {
      const u = (length * i) / n,
        v = (length * (i + 1)) / n - 0.004;
      const col = [0xb49e85, 0xbda68e, 0xb5a692, 0xa69280][Math.floor(rand() * 4)];
      const first = batch.courses.length;
      batch.quad(
        at(u, 0, width),
        at(v, 0, width),
        at(v, 0, -width),
        at(u, 0, -width),
        col,
        finish.timber,
      );
      for (let j = 0; j < 4; j++) {
        batch.courses[first + 3 * j] = j === 1 || j === 2 ? v : u;
        batch.courses[first + 3 * j + 1] = j < 2 ? 0 : width * 2;
      }
    }
    for (const sign of [-1, 1]) {
      const d = sign * (width - 0.045);
      box(cap, length - cap, -0.3, -0.002, d - 0.05, d + 0.05, 0x948575, finish.wood);
      for (let u = 0.32; u < length; u += 1.45)
        box(u, u + 0.035, -0.18, -0.145, d - 0.055, d + 0.055, 0x4c4740, finish.metal);
      if (width >= 3) {
        // Keep the mooring hardware outboard of the walking surface.
        const edge = sign * (width + 0.06);
        for (const u of [length * 0.25, length * 0.75]) {
          box(u - 0.085, u + 0.085, -0.54, 0.46, edge - 0.075, edge + 0.075, 0x736658, finish.wood);
          box(u - 0.09, u + 0.09, 0.46, 0.48, edge - 0.08, edge + 0.08, 0x514b41, finish.metal);
        }
        for (let u = 0.85; u < length - 0.5; u += 2.75) {
          if (sign > 0 && Math.abs(u - length / 2) < 2) continue;
          box(u - 0.07, u + 0.07, -0.025, 0.035, d - 0.035, d + 0.035, 0x373635, finish.metal);
          box(u - 0.12, u + 0.12, 0.035, 0.065, d - 0.024, d + 0.024, 0x4e4c49, finish.metal);
        }
        box(0.12, length - 0.12, -0.56, -0.31, d - 0.24, d + 0.24, 0x303536);
      } else if (length > 10) {
        // Light metal trusses only along long access spans.
        const bays = Math.ceil(length / 2.4);
        for (let i = 0; i <= bays; i++) {
          const x = (length * i) / bays;
          box(x - 0.026, x + 0.026, -0.05, 1.02, d - 0.026, d + 0.026, 0xd1cfca, finish.metal);
          if (i === bays) break;
          const y = (length * (i + 1)) / bays;
          const low = i % 2 ? 0.98 : 0.08,
            high = 1.06 - low;
          batch.quad(
            at(x, low, d),
            at(y, high, d),
            at(y, high + 0.065, d),
            at(x, low + 0.065, d),
            0xd1cfca,
            finish.metal,
          );
        }
        box(0, length, 0.99, 1.06, d - 0.035, d + 0.035, 0xd1cfca, finish.metal);
      }
    }
    for (const u of [0, length - cap])
      box(u, u + cap, -0.32, -0.002, -width, width, 0x958272, finish.wood);
  }
  if (start !== end) {
    const p = batch.positions;
    for (let i = firstVertex; i < p.length; i += 3) {
      const t =
        ((p[i] - a[0]) * (b[0] - a[0]) + (-p[i + 2] - a[1]) * (b[1] - a[1])) / (length * length);
      p[i + 1] += t * (end - start);
    }
  }
}

// Sweep every section of slab, fascia and ironwork through the same two
// stations. The centre seam is also the diagonal reference for deck().
export function drawCrossings(
  batch: Batch,
  spans: Span[],
  clear: (x: number, z: number) => boolean,
) {
  const iron = 0x293933;
  const travelled = [0, 0];
  for (const s of spans) {
    const { a, b, start, end, na, nb, width: w, distance, length, last } = s;
    if (s.dock) {
      pier(batch, s);
      continue;
    }
    const p = (t: number, d: number, h: number) => {
      const x = a[0] + na[0] * d,
        z = a[1] + na[1] * d;
      return xyz(
        x + t * (b[0] + nb[0] * d - x),
        start + (end - start) * t + h,
        z + t * (b[1] + nb[1] * d - z),
      );
    };
    function strip(l: number, y: number, r: number, h: number, color: number, kind: number) {
      batch.quad(p(0, l, y), p(1, l, y), p(1, r, h), p(0, r, h), color, kind, distance, length);
    }
    function cap(t: number, l: number, r: number, y: number, h: number, color: number) {
      batch.quad(p(t, l, y), p(t, r, y), p(t, r, h), p(t, l, h), color);
    }
    function beam(d: number, r: number, y: number, h: number, color: number, kind: number) {
      strip(d - r, h, d - r, y, color, kind);
      strip(d + r, y, d + r, h, color, kind);
      strip(d + r, h, d - r, h, color, kind);
      strip(d - r, y, d + r, y, color, kind);
      if (!distance) cap(0, d - r, d + r, y, h, color);
      if (last) cap(1, d - r, d + r, y, h, color);
    }
    if (s.treads) {
      // Tread centres and half-step transitions match the walking surface.
      const { box } = frame(batch, a, b);
      const step = length / s.treads;
      for (let k = 0; k <= s.treads; k++) {
        const y = start + ((end - start) * k) / s.treads;
        const left = Math.max(0, (k - 0.5) * step),
          right = Math.min(length, (k + 0.5) * step);
        box(left, right, -0.1, y, -w, w, 0xa79f94, finish.concrete);
        const nose = end > start ? left : right - 0.035;
        box(nose, nose + 0.035, y, y + 0.006, -w, w, 0xdedbd0, finish.granite);
      }
    }
    const road = w > 5;
    const thick = road ? 0.69 : 0.32;
    if (!distance) cap(0, -w, w, -thick, 0, 0x8f887d);
    if (last) cap(1, -w, w, -thick, 0, 0x8f887d);
    for (const side of [0, 1]) {
      const sign = side ? 1 : -1,
        d = sign * (w - 0.14);
      // Reverse winding on the positive half while preserving the centre
      // to outer diagonal used for height queries on the sloping turns.
      if (road) {
        const curb = sign * (w - 2.8);
        // Both halves must point up. A downward normal biases shadow
        // samples into the deck and exposes the shadow-map grid.
        strip(Math.max(0, curb), 0, Math.min(0, curb), 0, 0x494849, finish.road);
        strip(Math.max(curb, sign * w), 0, Math.min(curb, sign * w), 0, 0xa0998e, finish.concrete);
        beam(curb, 0.12, -0.01, 0.115, 0xb6b3a9, finish.granite);
        const edge = sign * (Math.abs(curb) - 0.34);
        strip(edge + 0.06, 0.009, edge - 0.06, 0.009, 0xdedbce, finish.roadPaint);
        const l = (s.dividerStart ?? 0) + sign * 0.145,
          r = (s.dividerEnd ?? 0) + sign * 0.145;
        batch.quad(
          p(0, l + 0.062, 0.005),
          p(1, r + 0.062, 0.005),
          p(1, r - 0.062, 0.005),
          p(0, l - 0.062, 0.005),
          0xe9b840,
          finish.roadPaint,
        );
      } else if (!s.treads) {
        if (sign > 0)
          batch.quad(p(0, 0, 0), p(0, w, 0), p(1, w, 0), p(1, 0, 0), 0xa0998e, finish.concrete);
        else strip(0, 0, -w, 0, 0xa0998e, finish.concrete);
      }
      const edge = sign * w,
        inner = sign * (w - 0.18);
      const fascia =
        sign > 0
          ? ([inner, -thick, edge, -0.15] as const)
          : ([edge, -0.15, inner, -thick] as const);
      if (!s.treads) {
        strip(edge, sign > 0 ? -0.15 : 0, edge, sign > 0 ? 0 : -0.15, 0xb7b0a4, finish.stone);
        strip(fascia[0], fascia[1], fascia[2], fascia[3], 0x90887a, finish.granite);
        strip(Math.min(inner, 0), -thick, Math.max(inner, 0), -thick, 0x817970, finish.concrete);
      }
      if (s.opening === sign) {
        travelled[side] = 0;
        continue;
      }
      if (s.screened) {
        if (!s.screenTop) {
          const steel = 0xaaa9a1;
          beam(d, 0.025, 0.94, 0.99, steel, finish.metal);
          beam(d, 0.02, 0.62, 0.66, steel, finish.metal);
          const { box } = frame(batch, a, b);
          const posts = Math.ceil(length / 1.6);
          for (let i = 0; i < posts + Number(last); i++) {
            const u = (length * i) / posts,
              y = start + ((end - start) * i) / posts;
            box(u - 0.024, u + 0.024, y - 0.1, y + 0.96, d - 0.024, d + 0.024, steel, finish.metal);
          }
          continue;
        }
        // A folded outer screen faces a solid ribbon across the deck.
        beam(d, 0.105, -0.49, 0.36, 0x633623, finish.metal);
        beam(d - sign * 0.11, 0.021, 0.22, 0.26, 0xffb36b, finish.illuminated);
        const n = Math.ceil(length / (side ? 1.55 : 0.42));
        const height = (t: number) =>
          1.95 + sign * 0.52 * Math.cos((distance + t * length) * 0.084);
        const tip = d + sign * 0.28;
        for (let k = 0; k < n; k++) {
          const u = k / n,
            v = (k + 1) / n;
          const color = k % 3 ? 0xa95936 : 0x994c30;
          const fold = side ? 0 : -0.085;
          const lo = p(v, d + fold, 0.35),
            hi = p(v, tip + fold, height(v));
          batch.quad(p(u, d, 0.35), lo, hi, p(u, tip, height(u)), color, finish.metal);
          if (!side)
            batch.quad(lo, p(v, d, 0.35), p(v, tip, height(v)), hi, 0x572d20, finish.metal);
          batch.quad(
            p(u, tip, height(u)),
            hi,
            p(v, tip + fold + sign * 0.043, height(v)),
            p(u, tip + sign * 0.043, height(u)),
            0x713821,
            finish.metal,
          );
        }
        continue;
      }
      beam(d, 0.123, -0.01, 0.094, 0xbeb5a6, finish.granite);
      beam(d, 0.044, 1.043, 1.111, iron, finish.metal);
      beam(d, 0.027, 0.21, 0.253, iron, finish.metal);
      const left = p(0, d, 0),
        right = p(1, d, 0);
      const rail = frame(batch, [left[0], -left[2]], [right[0], -right[2]]);
      if (!distance) travelled[side] = 0;
      const offset = travelled[side];
      const step = road ? 1.55 : 0.151;
      function post(u: number, major: boolean) {
        const y = start + ((end - start) * u) / rail.length;
        const r = major ? 0.036 : 0.011;
        rail.box(u - r, u + r, y + (major ? 0.085 : 0.229), y + 1.063, -r, r, iron, finish.metal);
        if (major)
          rail.box(u - 0.066, u + 0.066, y + 0.078, y + 0.142, -0.063, 0.063, iron, finish.metal);
      }
      // Measure each rail independently so the outside of a bend has more pickets.
      for (let k = Math.ceil(offset / step); k * step < offset + rail.length; k++)
        post(k * step - offset, road || k % 12 === 0);
      if (last) post(rail.length, true);
      travelled[side] += rail.length;
    }
    if (s.customPiers || s.treads) continue;
    const spacing = road ? 34 : 11.5;
    const { box, at } = frame(batch, a, b);
    for (
      let u = spacing * 0.5 + Math.ceil((distance - spacing * 0.5) / spacing) * spacing - distance;
      u < length;
      u += spacing
    ) {
      const y = start + ((end - start) * u) / length - thick;
      if (y < 0.18) continue;
      const radius = road ? 0.65 : 0.32;
      for (const d of road ? [-w * 0.68, w * 0.68] : [0]) {
        const [px, , pz] = at(u, 0, d);
        if (!clear(px, -pz)) continue;
        box(
          u - radius,
          u + radius,
          -1.34,
          y - 0.26,
          d - radius,
          d + radius,
          0x90897e,
          finish.concrete,
        );
        // Flared pier heads tuck into the underside even on a slope.
        const reach = road ? 2.2 : w * 0.72;

        for (const side of [-1, 1]) {
          const x = u + side * radius;
          batch.quad(
            at(x, y - 0.65, d - radius),
            at(x, y - 0.65, d + radius),
            at(x, y - 0.15, d + reach),
            at(x, y - 0.15, d - reach),
            0x918b80,
            finish.concrete,
          );
          const lo = d + side * radius,
            hi = d + side * reach;
          batch.quad(
            at(u - radius, y - 0.65, lo),
            at(u + radius, y - 0.65, lo),
            at(u + radius, y - 0.15, hi),
            at(u - radius, y - 0.15, hi),
            0x90897e,
            finish.concrete,
          );
        }
        box(
          u - radius - 0.035,
          u + radius + 0.035,
          y - 0.16,
          y + 0.13,
          d - reach,
          d + reach,
          0xaca599,
          finish.granite,
        );
      }
    }
  }
}
