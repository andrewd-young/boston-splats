import { Color, ShapeUtils, Vector2 } from "three";
import { finish, frame, type Batch } from "../../render/geometry.ts";
import type { Landmark } from "../../generation/neighborhood.ts";

// Original channel-letter outlines in cap-height units (10), with counters after /.
const bowl = "0,10 5.7,10 7.1,9.8 8.1,9.2 8.7,8.4 8.9,7.3 8.7,6.2 8.1,5.4 7.1,4.8";
const counter = "/3.6,8.9 5.1,8.9 6,8.6 6.4,8 6.5,7.3 6.4,6.6 6,6 5.1,5.7 3.6,5.7";
const letters = [
  bowl + " 5.7,4.6 3.6,4.6 3.6,1.1 5,1.1 5,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9" + counter,
  bowl +
    " 6.2,4.6 8.6,1.1 9.6,1.1 9.6,0 6.5,0 3.9,4.6 3.6,4.6 3.6,1.1 4.8,1.1 4.8,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9" +
    counter,
  "0,10 4.8,10 4.8,8.9 3.6,8.9 3.6,3.5 3.8,2.4 4.4,1.6 5.5,1.3 6.6,1.6 7.3,2.4 7.5,3.5 7.5,8.9 6.2,8.9 6.2,10 10,10 10,8.9 8.8,8.9 8.8,3.4 8.5,1.9 7.7,.8 6.5,.1 5,-.1 3.5,.1 2.3,.7 1.5,1.8 1.2,3.4 1.2,8.9 0,8.9",
  "0,10 5,10 6.9,9.7 8.4,8.7 9.3,7.2 9.6,5 9.3,2.8 8.4,1.3 6.9,.3 5,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9/3.6,8.9 4.7,8.9 6,8.5 6.8,7.3 7.1,5 6.8,2.7 6,1.5 4.7,1.1 3.6,1.1",
  "0,10 8.4,10 8.4,7 7.2,7 6.9,8.9 3.6,8.9 3.6,5.7 5.2,5.7 5.3,6.8 6.4,6.8 6.4,3.5 5.3,3.5 5.2,4.6 3.6,4.6 3.6,1.1 7.1,1.1 7.5,3.2 8.7,3.2 8.7,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9",
  "0,10 3.6,10 8.1,3.5 8.1,8.9 6.8,8.9 6.8,10 10.6,10 10.6,8.9 9.4,8.9 9.4,0 7.8,0 2.5,7.5 2.5,1.1 3.8,1.1 3.8,0 0,0 0,1.1 1.2,1.1 1.2,8.9 0,8.9",
  "0,10 9,10 9,6.6 7.8,6.6 7.4,8.9 5.7,8.9 5.7,1.1 7.2,1.1 7.2,0 1.8,0 1.8,1.1 3.3,1.1 3.3,8.9 1.6,8.9 1.2,6.6 0,6.6",
  "0,10 5,10 5,8.9 3.7,8.9 3.7,1.1 5,1.1 5,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9",
  "0,0 0,1.1 1,1.1 4.4,10 6.2,10 9.6,1.1 10.6,1.1 10.6,0 5.9,0 5.9,1.1 7.1,1.1 6.4,3 3.1,3 2.4,1.1 3.6,1.1 3.6,0/3.5,4.1 4.8,7.6 6,4.1",
  "0,10 5,10 5,8.9 3.6,8.9 3.6,1.1 6.8,1.1 7.3,3.5 8.5,3.5 8.5,0 0,0 0,1.1 1.3,1.1 1.3,8.9 0,8.9",
].map(outline);

// Narrow aluminum letters at the two street entrances.
const mallGlyphs: Record<string, string> = {
  P: "0,0 0,10 4,10 5.5,9.4 6,8 6,6 5.5,4.6 4,4 1,4 1,0/1,5 4,5 5,6 5,8 4,9 1,9",
  R: "0,0 0,10 4,10 6,9 6,5.5 4,4.5 6.4,0 5.15,0 2.9,4.5 1,4.5 1,0/1,5.5 4,5.5 5,6.3 5,8.4 4,9 1,9",
  U: "0,10 1,10 1,2 2,1 4,1 5,2 5,10 6,10 6,2 4.5,0 1.5,0 0,2",
  D: "0,0 0,10 4,10 6,8 6,2 4,0/1,1 4,1 5,2.5 5,7.5 4,9 1,9",
  E: "0,0 0,10 5.6,10 5.6,9 1,9 1,5.6 5,5.6 5,4.6 1,4.6 1,1 5.6,1 5.6,0",
  N: "0,0 0,10 1,10 5,2.5 5,10 6,10 6,0 5,0 1,7.5 1,0",
  T: "0,10 6,10 6,9 3.5,9 3.5,0 2.5,0 2.5,9 0,9",
  I: "0,0 0,10 1,10 1,0",
  A: "0,0 3,10 4,10 7,0 5.9,0 5,3 2,3 1.1,0/2.3,4 4.7,4 3.5,8.3",
  L: "0,10 1,10 1,1 5.4,1 5.4,0 0,0",
  C: "6,7 5,7 5,8 4,9 2,9 1,8 1,2 2,1 4,1 5,2 5,3 6,3 6,1.7 4.4,0 1.6,0 0,1.7 0,8.3 1.6,10 4.4,10 6,8.3",
};
const mallLetters = [..."PRUDENTIALCENTER"].map((c) => outline(mallGlyphs[c]));
function outline(letter: string) {
  const rings = letter.split("/").map((path) =>
    path.split(" ").map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return new Vector2(x, y);
    }),
  );
  return {
    rings,
    width: Math.max(...rings[0].map((p) => p.x)),
    triangles: ShapeUtils.triangulateShape(rings[0], rings.slice(1)),
  };
}

export function centerLetters(
  b: Batch,
  f: ReturnType<typeof frame>,
  y: number,
  d: number,
  color: number,
) {
  channelLetters(b, f, mallLetters, y, d, color);
}
function sign(b: Batch, f: ReturnType<typeof frame>) {
  const x = f.length * 0.16;
  for (const y of [216.9, 220.1])
    f.box(x - 0.2, f.length - x + 0.2, y, y + 0.12, 0.2, 0.46, 0x50565a, finish.metal);
  channelLetters(b, f, letters, 217, 0.46, 0xfffcf7);
}
function channelLetters(
  b: Batch,
  { at, length }: ReturnType<typeof frame>,
  text: typeof letters,
  y: number,
  d: number,
  tint: number,
) {
  const tower = text === letters;
  const gap = tower ? 1.25 : 3.4,
    width = length * (tower ? 0.68 : 0.87),
    space = tower ? 0 : 6;
  const scale = width / text.reduce((sum, l) => sum + l.width + gap, space - gap);
  const vertical = tower ? 0.32 : Math.min(0.069, scale * 1.12);
  const depth = tower ? 0.33 : 0.085;
  const white = new Color(tint);
  let x = (length - width) / 2;
  for (const [index, letter] of text.entries()) {
    if (index === 10) x += space * scale;
    const point = (p: Vector2, offset: number) =>
      at(x + p.x * scale, y + p.y * vertical, d + offset);
    const base = b.positions.length / 3;
    for (const ring of letter.rings)
      for (const p of ring) b.vertex(point(p, depth), white, p.x, p.y, finish.illuminated);
    for (const [a, c, d] of letter.triangles) b.indices.push(base + a, base + c, base + d);
    for (const ring of letter.rings)
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length];
        b.quad(point(p, 0), point(q, 0), point(q, depth), point(p, depth), 0x37383b, finish.metal);
      });
    x += (letter.width + gap) * scale;
  }
}

export const prudential: Landmark = {
  id: "prudential-tower",
  name: "Prudential Tower",
  anchor: [92.5, -552.7],
  replace: ["B014343"],
  replaceAbove: 200,
  viewDistance: 1450,
  asset(b, { lots, anchor }) {
    const silver = 0xc5c5be,
      steel = 0x444c52;
    for (const { ring, top } of lots) {
      b.cap([ring], top, steel);
      if (top > 210) b.cap([ring], 211.6, 0x555557);
      ring.forEach((a, i) => {
        const f = frame(b, a, ring[(i + 1) % ring.length]),
          { length: w, box, face } = f;
        if (top > 210) {
          // The observation room floats above a recessed service core.
          face(4, w - 4, 207.3, 211.7, -4, 0x252932, finish.metal);
          const panes = Math.round(w / 2.1);
          for (let j = 0; j <= panes; j++) {
            const x = (w * j) / panes;
            if (j % 3 === 0) box(x - 0.1, x + 0.1, 207.3, 211.7, -0.25, 0.02, steel, finish.metal);
            box(x - 0.08, x + 0.08, 212, 222, 0, 0.24, silver, finish.metal);
            if (j % 2 === 0) box(x - 0.045, x + 0.045, top, top + 1, -0.3, -0.2, steel);
          }
          face(0, w, 212, 222, 0, 0x779396, finish.window);
          for (const y of [212.95, 216.55, 221.4])
            box(0, w, y, y + 0.12, 0, 0.15, silver, finish.metal);
          for (const y of [211.6, 221.8])
            box(-1.15, w + 1.15, y, y + 1.2, -0.2, 1.15, 0xbcb4a4, finish.metal);
          box(0, w, top + 0.93, top + 1, -0.3, -0.2, steel);
          const next = ring[(i + 1) % ring.length];
          if (next[1] - a[1] < -w / 2 || next[0] - a[0] < -w / 2) sign(b, f);
          return;
        }
        // Adjacent strips avoid depth fighting between glass and opaque spandrels at skyline distances.
        let sill = 0;
        for (let k = 1; k <= 52; k++) {
          const y = k * 3.96 - 0.36;
          face(0, w, sill, y - 0.94, 0, 0x30404a, finish.curtain);
          sill = y + 0.94;
          face(0, w, y - 0.94, sill, 0, k % 10 === 3 ? 0x41484b : 0xc7c9c6, finish.metal);
        }
        face(0, w, sill, top, 0, 0x30404a, finish.curtain);
        const bays = Math.round(w / 1.52);
        for (let j = 0; j <= bays; j++) {
          const x = (j * w) / bays;
          if (j < bays) face(x + 0.08, x + 0.59, 0, top, 0.14, 0x343f3f, finish.metal);
          box(x - 0.065, x + 0.065, 0, top, -0.08, 0.24, silver, finish.metal);
          if (j < bays) face(x + 0.59, x + 0.68, 0, top, 0.14, silver, finish.metal);
        }
        box(-0.24, w + 0.24, top - 0.3, top, 0, 0.25, silver, finish.metal);
      });
    }
    const { at, box } = frame(b, anchor, [anchor[0] + 1, anchor[1]]);
    box(-10, 10, 223, 227, -9, 9, steel, finish.metal);
    for (let x = -10; x <= 10; x += 0.55)
      box(x, x + 0.08, 223, 227, -9.1, 9.1, 0x62656b, finish.metal);
    box(-0.11, 0.11, 223, 243, 15, 15.24, steel);
    for (const side of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const x = side * (11 + j * 1.45);
        box(x, x + 0.11, 223, 225 + ((j * 7) % 5), -11, -10.9, steel);
      }
      for (const z of [-16, 16]) {
        b.quad(
          at(0, 253, 0),
          at(0.08, 253, 0),
          at(side * 19 + 0.08, 223, z),
          at(side * 19, 223, z),
          steel,
        );
      }
    }
    for (let j = 0; j < 10; j++) {
      const paint = Math.floor(j / 2) % 2 ? silver : 0xab3934,
        y = 227 + 4 * j,
        r = 2.6 - j * 0.21,
        t = r - 0.21;
      for (const s of [-1, 1]) {
        for (const k of [-1, 1]) {
          const p = (x: number, h: number, d: number) => at(x * s, h, d * k);
          b.quad(
            p(r - 0.13, y, r),
            p(r + 0.13, y, r),
            p(t + 0.13, y + 4, t),
            p(t - 0.13, y + 4, t),
            paint,
          );
          b.quad(
            p(r, y, r - 0.13),
            p(r, y, r + 0.13),
            p(t, y + 4, t + 0.13),
            p(t, y + 4, t - 0.13),
            paint,
          );
          b.quad(p(r, y, r), p(r, y + 0.21, r), p(-t, y + 4, t), p(-t, y + 3.79, t), paint);
          b.quad(p(r, y, r), p(r, y + 0.21, r), p(t, y + 4, -t), p(t, y + 3.79, -t), paint);
        }
      }
      box(-r, r, y, y + 0.25, -r, r, paint);
    }
    box(-0.32, 0.32, 266, 276, -0.32, 0.32, silver);
    box(-0.43, 0.43, 276, 277, -0.43, 0.43, 0xff2718, finish.illuminated);
  },
};
