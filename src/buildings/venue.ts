import { doorHalf, type Venue } from "../generation/neighborhood.ts";
import { seed, type Wall } from "../generation/geography.ts";
import { finish, type Batch } from "../render/geometry.ts";
import type { Face } from "./masonry.ts";
import { panelUV, printUV, retailPrint } from "../render/signs.ts";

const iron = 0x232426,
  brass = 0xb98f52,
  glow = 0xffd394,
  oak = 0x6b442b;
const bottles = [0x9a5a22, 0x2f5a3a, 0xc9a54e, 0x7a2f22, 0xd8d3c2];
const neon = [0xf0503c, 0x49a7e8, 0xf3b13c, 0x54c98a];

// Bars, clubs and music rooms along one ground floor. Each tenant owns a span
// of the wall. Masonry left between tenants gets a plain service door.
export function venueRow(
  b: Batch,
  f: Face,
  height: number,
  w: Wall,
  near: boolean,
  brick: number,
  material: number,
  panes?: Batch,
) {
  let end = 0;
  const gap = (l: number, r: number) => {
    if (r - l < 0.02) return;
    f.face(l, r, 0, height, 0, brick, material);
    if (r - l < 2.4) return;
    const x = (l + r) / 2;
    f.box(x - 0.62, x + 0.62, 0, 2.3, 0, 0.07, 0x3a3d3e, finish.metal);
    f.face(x - 0.52, x + 0.52, 0.04, 2.2, 0.08, 0x50575a, finish.metal);
    if (near) f.box(x + 0.32, x + 0.4, 0.95, 1.2, 0.08, 0.13, brass, finish.metal);
  };
  for (const { l, r, door, venue } of w.venues!) {
    gap(end, l);
    venueFront(b, f, l, r, height, venue, near, panes, door);
    end = r;
  }
  gap(end, f.length);
}

export function venueFront(
  b: Batch,
  f: Face,
  l: number,
  r: number,
  h: number,
  venue: Venue,
  near: boolean,
  panes?: Batch,
  door = (l + r) / 2,
) {
  const { box, face, at } = f;
  const { front, paint, panel } = venue,
    trim = venue.trim ?? brass,
    n = seed("venue:" + panel);
  const club = front === "club",
    open = front === "rollup";
  const head = Math.min(club ? 3.0 : 3.2, h - 0.72);
  // Lay out bays independently on each side of the projected entrance.
  const halfDoor = Math.min(doorHalf(front), door - l, r - door);
  const pitch = open ? 3.3 : club ? 2.7 : 1.85;

  // Painted entablature, kept behind the sign, lamps and awning.
  box(l, r, head, h, -0.2, 0.14, paint, finish.paintedWood);
  box(l, r, h - 0.13, h + 0.03, -0.05, 0.34, trim === brass ? iron : trim, finish.metal);
  if (near) box(l, r, head, head + 0.05, 0.12, 0.19, trim, finish.metal);
  function pier(x: number, half: number) {
    box(x - half, x + half, 0, head, -0.24, 0.16, paint, finish.paintedWood);
    if (!near) return;
    box(x - half - 0.02, x + half + 0.02, 0, 0.24, -0.2, 0.2, iron, finish.granite);
    box(x - half - 0.03, x + half + 0.03, head - 0.16, head, -0.2, 0.21, trim, finish.metal);
    face(x - half + 0.05, x + half - 0.05, 0.42, head - 0.34, 0.172, trim, finish.paintedWood);
    face(x - half + 0.07, x + half - 0.07, 0.44, head - 0.36, 0.178, paint, finish.paintedWood);
  }

  function row(start: number, end: number, offset: number) {
    const width = end - start;
    if (width < 1.5) {
      if (width > 0.001) box(start, end, 0, head, -0.24, 0.16, paint, finish.paintedWood);
      return;
    }
    const count = Math.max(1, Math.round(width / pitch));
    for (let k = 0; k < count; k++) {
      const x = start + (k * width) / count;
      if (k) pier(x, 0.12);
      const a = x + 0.12,
        c = x + width / count - 0.12,
        i = k + offset;
      if (club) blank(a, c, i);
      else if (open) bay(a, c, (n + i) % 3 !== 0);
      else window(a, c, i);
    }
  }
  const left = door - halfDoor + 0.15,
    right = door + halfDoor - 0.15;
  pier(left, 0.15);
  pier(right, 0.15);
  if (left > l + 0.16) pier(l + 0.15, 0.15);
  if (right < r - 0.16) pier(r - 0.15, 0.15);
  row(l + 0.15, left, 0);
  row(right, r - 0.15, 7);
  if (club) doors(left + 0.15, right - 0.15);
  else entry(left + 0.15, right - 0.15);

  // A valance carries the shade. The name stays on the fascia above it.
  if (venue.awning !== undefined) {
    const y = head - 0.02,
      reach = 1.25,
      low = y - 0.55;
    const [p, q] = [l + 0.12, r - 0.12];
    b.quad(
      at(p, low, reach),
      at(q, low, reach),
      at(q, y, 0.15),
      at(p, y, 0.15),
      venue.awning,
      finish.canvas,
    );
    face(p, q, low - 0.22, low, reach, venue.awning, finish.canvas);
    for (const [u, v] of [
      [p, 1],
      [q, -1],
    ]) {
      const side = [at(u, low, 0.15), at(u, low, reach), at(u, y, 0.15), at(u, y, 0.15)];
      if (v > 0) b.quad(side[0], side[1], side[2], side[3], venue.awning, finish.canvas);
      else b.quad(side[1], side[0], side[2], side[3], venue.awning, finish.canvas);
    }
  }
  if (club) canopy();
  else sign((l + r) / 2, Math.min((r - l) * 0.44, 4.2), head + 0.1, h - 0.2, 0.15);
  if (venue.blade) blade();

  function sign(x: number, half: number, low: number, high: number, d: number) {
    // Letters keep a readable proportion on short fascias.
    const w = Math.min(half, (high - low) * 6);
    box(
      x - w - 0.05,
      x + w + 0.05,
      low - 0.04,
      high + 0.04,
      d - 0.03,
      d + 0.05,
      trim,
      finish.metal,
    );
    face(x - w, x + w, low, high, d + 0.06, 0xffffff, 14);
    panelUV(b, panel);
    if (!near) return;
    const lamps = Math.max(2, Math.round(w / 0.8));
    for (let i = 0; i < lamps; i++) {
      const u = x - w + ((i + 0.5) * 2 * w) / lamps;
      box(u - 0.014, u + 0.014, high + 0.1, high + 0.13, d - 0.02, d + 0.44, iron, finish.metal);
      box(u - 0.085, u + 0.085, high + 0.02, high + 0.11, d + 0.34, d + 0.5, iron, finish.metal);
      box(u - 0.06, u + 0.06, high, high + 0.02, d + 0.36, d + 0.48, glow, finish.display);
    }
  }
  function glazing(a: number, c: number, low: number, high: number, d: number) {
    if (panes && near)
      panes.quad(at(a, low, d), at(c, low, d), at(c, high, d), at(a, high, d), 0xffffff);
    else face(a, c, low, high, d, 0x2c3233, finish.glass);
  }
  function window(a: number, c: number, i: number) {
    const sill = 0.82,
      bar = head - 0.52;
    box(a, c, 0, sill, -0.24, 0.1, paint, finish.paintedWood);
    box(a, c, sill, sill + 0.07, -0.22, 0.2, trim, finish.paintedWood);
    if (near) {
      face(a + 0.1, c - 0.1, 0.2, sill - 0.14, 0.106, trim, finish.paintedWood);
      face(a + 0.13, c - 0.13, 0.23, sill - 0.17, 0.112, paint, finish.paintedWood);
      room(a, c, sill, 1.1);
    }
    glazing(a, c, sill + 0.07, head, -0.05);
    if (!near) return;
    box(a, c, bar, bar + 0.06, -0.08, 0.06, paint, finish.paintedWood);
    for (let k = 1; k < 4; k++) {
      const u = a + ((c - a) * k) / 4;
      box(u - 0.018, u + 0.018, bar, head, -0.07, 0.03, paint, finish.paintedWood);
    }
    if ((i + n) % 2) tube((a + c) / 2, 1.72, neon[(i + n) % neon.length]);
  }
  // Small outline signs in the window. No brewery's artwork.
  function tube(x: number, y: number, color: number) {
    for (const [w, t] of [
      [0.27, 0.17],
      [0.16, 0.08],
    ]) {
      for (const s of [-1, 1]) {
        box(
          x - w,
          x + w,
          y + s * t - 0.011,
          y + s * t + 0.011,
          -0.12,
          -0.09,
          color,
          finish.display,
        );
        box(
          x + s * w - 0.011,
          x + s * w + 0.011,
          y - t,
          y + t,
          -0.12,
          -0.09,
          color,
          finish.display,
        );
      }
    }
  }
  // Shallow lit bar: counter, stools, bottle shelves and pendants.
  function room(a: number, c: number, low: number, deep: number) {
    const back = -deep;
    face(a, c, low, head, back, 0x3a2a20, finish.wood);
    b.quad(at(a, low, 0), at(a, low, back), at(a, head, back), at(a, head, 0), 0x2b2320);
    b.quad(at(c, low, back), at(c, low, 0), at(c, head, 0), at(c, head, back), 0x2b2320);
    b.quad(at(a, head, back), at(c, head, back), at(c, head, 0), at(a, head, 0), 0x1f1b19);
    if (low < 0.3)
      b.quad(
        at(a, low, 0),
        at(c, low, 0),
        at(c, low, back),
        at(a, low, back),
        0x4d3a2c,
        finish.wood,
      );
    const counter = back + 0.3;
    if (low < 1) box(a, c, low, 1.06, back, counter + 0.16, oak, finish.wood);
    box(a, c, 1.06, 1.11, back, counter + 0.24, 0x8a5a36, finish.wood);
    const section = n + Math.round((a - l) * 10);
    for (const y of section % 3 ? [1.5, 1.92] : [1.65]) {
      box(a + 0.1, c - 0.1, y - 0.03, y, back, back + 0.17, brass, finish.display);
      // Shouldered bottles with thin necks, broken up by gaps.
      for (let u = a + 0.16, k = section + Math.round(y * 10); u < c - 0.14; u += 0.092, k++) {
        if (k % 7 === 3) continue;
        const color = bottles[(k * 7) % 5],
          tall = y + 0.15 + 0.02 * (k % 3);
        box(u, u + 0.052, y, tall, back + 0.05, back + 0.1, color, finish.wood);
        box(
          u + 0.017,
          u + 0.035,
          tall,
          tall + 0.085,
          back + 0.06,
          back + 0.085,
          color,
          finish.wood,
        );
      }
    }
    for (const t of section % 2 ? [0.5] : [0.28, 0.72]) {
      const u = a + (c - a) * t;
      box(u - 0.01, u + 0.01, 2.36, head, counter, counter + 0.02, iron);
      box(u - 0.11, u + 0.11, 2.22, 2.36, counter - 0.1, counter + 0.12, iron, finish.metal);
      box(u - 0.08, u + 0.08, 2.19, 2.22, counter - 0.07, counter + 0.09, glow, finish.display);
    }
  }
  function entry(a: number, c: number) {
    const x = (a + c) / 2,
      half = Math.min(0.52, (c - a) / 2 - 0.06);
    box(a, x - half, 0, head, -0.46, 0.04, paint, finish.paintedWood);
    box(x + half, c, 0, head, -0.46, 0.04, paint, finish.paintedWood);
    box(x - half, x + half, 2.28, head, -0.46, -0.3, paint, finish.paintedWood);
    face(x - half + 0.08, x + half - 0.08, 2.4, head - 0.1, -0.29, 0x574733, finish.glass);
    box(x - half, x + half, 0, 0.05, -0.46, 0.08, 0x8f867a, finish.granite);
    box(x - half, x + half, 0.05, 2.28, -0.46, -0.4, trim === brass ? oak : trim, finish.wood);
    face(x - half + 0.14, x + half - 0.14, 1.0, 2.1, -0.39, 0x2e2822, finish.glass);
    if (!near) return;
    box(x - half + 0.06, x + half - 0.06, 0.1, 0.32, -0.4, -0.38, brass, finish.metal);
    box(x + half - 0.13, x + half - 0.09, 0.85, 1.35, -0.4, -0.31, brass, finish.metal);
  }
  // Sectional overhead door. Raised doors leave a drink rail on the sidewalk.
  function bay(a: number, c: number, raised: boolean) {
    if (!near) {
      face(a, c, 0, head, -0.04, raised ? 0x33271f : 0x353b3d, raised ? 0 : finish.glass);
      return;
    }
    room(a, c, 0.02, 2.1);
    for (const x of [a, c]) box(x - 0.05, x + 0.05, 0, head, -0.2, 0.02, iron, finish.metal);
    if (raised) {
      box(a, c, head - 0.24, head - 0.18, -1.7, -0.08, iron, finish.metal);
      box(a, c, 1.04, 1.1, -0.24, 0.17, oak, finish.wood);
      box(a, c, 0.02, 0.5, -0.12, -0.04, paint, finish.paintedWood);
      for (let x = a + 0.35; x < c - 0.2; x += 0.62) {
        box(x - 0.018, x + 0.018, 0.02, 0.72, -0.62, -0.58, iron, finish.metal);
        box(x - 0.17, x + 0.17, 0.72, 0.77, -0.77, -0.43, oak, finish.wood);
      }
      return;
    }
    glazing(a, c, 0.05, head, -0.06);
    for (let y = 0.02, k = 0; k <= 5; k++, y += (head - 0.06) / 5)
      box(a, c, y, y + 0.06, -0.1, 0, iron, finish.metal);
    const lights = Math.max(2, Math.round((c - a) / 0.75));
    for (let k = 1; k < lights; k++) {
      const u = a + ((c - a) * k) / lights;
      box(u - 0.022, u + 0.022, 0.02, head, -0.09, -0.01, iron, finish.metal);
    }
  }
  function doors(a: number, c: number) {
    const x = (a + c) / 2,
      half = Math.min(1.05, (c - a) / 2);
    box(a, x - half, 0, head, -0.3, 0.06, paint, finish.paintedWood);
    box(x + half, c, 0, head, -0.3, 0.06, paint, finish.paintedWood);
    box(x - half, x + half, 2.35, head, -0.3, 0.02, paint, finish.paintedWood);
    for (const s of [-1, 1]) {
      const [p, q] = s < 0 ? [x - half, x - 0.01] : [x + 0.01, x + half];
      box(p, q, 0.03, 2.35, -0.3, -0.16, trim === brass ? 0x5b201c : trim, finish.metal);
      const m = (p + q) / 2;
      face(m - 0.16, m + 0.16, 1.32, 1.9, -0.15, glow, finish.display);
      if (near)
        box(x + s * 0.12 - 0.02, x + s * 0.12 + 0.02, 0.8, 1.5, -0.16, -0.07, brass, finish.metal);
    }
  }
  function blank(a: number, c: number, i: number) {
    face(a, c, 0, head, 0.02, paint, finish.paintedWood);
    const x = (a + c) / 2,
      half = Math.min(0.48, (c - a) / 2 - 0.12);
    box(x - half - 0.06, x + half + 0.06, 0.88, 2.42, 0.02, 0.1, trim, finish.metal);
    face(x - half, x + half, 0.94, 2.36, 0.11, 0xffffff, 14);
    printUV(b, retailPrint(i + n));
    if (near) box(x - half, x + half, 2.44, 2.48, 0.04, 0.24, glow, finish.display);
  }
  // Boxed marquee over the club doors, with lamps in the soffit.
  function canopy() {
    const x = door,
      half = Math.min((r - l) / 2 - 0.1, 3.6);
    const [p, q] = [Math.max(l + 0.05, x - half), Math.min(r - 0.05, x + half)];
    const top = Math.min(h - 0.05, head + 0.95);
    box(p, q, head + 0.05, top, 0.1, 1.7, iron, finish.metal);
    face(p + 0.08, q - 0.08, head + 0.13, top - 0.08, 1.71, 0xffffff, 14);
    panelUV(b, panel);
    for (const y of [head + 0.05, top - 0.04]) face(p, q, y, y + 0.04, 1.715, glow, finish.display);
    if (!near) return;
    for (let u = p + 0.3; u < q - 0.2; u += 0.55)
      for (const d of [0.5, 0.95, 1.4])
        box(
          u - 0.045,
          u + 0.045,
          head + 0.02,
          head + 0.05,
          d - 0.045,
          d + 0.045,
          glow,
          finish.display,
        );
  }
  // Clubs hang a tall sign over the upper floors. Pubs hang a small board.
  function blade() {
    const x = club ? r - 0.5 : l + 0.32;
    const [low, high, inner, outer] = club
      ? [h + 0.7, h + 6.2, 0.35, 1.45]
      : [h - 0.05, h + 0.85, 0.3, 1.55];
    const d = 0.09;
    box(x - d, x + d, low, high, inner, outer, club ? iron : trim, finish.metal);
    for (const y of club ? [low + 0.4, high - 0.5] : [high + 0.02])
      box(x - 0.03, x + 0.03, y, y + 0.06, 0, club ? inner : outer, iron, finish.metal);
    for (const s of [-1, 1]) {
      const p = (e: number, y: number) => at(x + s * (d + 0.006), y, e);
      const [u, v] = s > 0 ? [outer - 0.06, inner + 0.06] : [inner + 0.06, outer - 0.06];
      b.quad(
        p(u, low + 0.07),
        p(v, low + 0.07),
        p(v, high - 0.07),
        p(u, high - 0.07),
        0xffffff,
        14,
      );
      panelUV(b, panel, club);
    }
  }
}
