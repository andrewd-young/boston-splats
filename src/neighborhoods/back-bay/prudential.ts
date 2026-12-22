import { finish, frame, type Batch } from "../../render/geometry.ts";
import type { Landmark } from "../../generation/neighborhood.ts";

// Stroke paths on a 4 x 6 grid keep the open counters visible against the sky.
const letters = [
  "00 06 36 45 44 33 03",
  "00 06 36 45 44 33 03/23 40",
  "06 01 10 30 41 46",
  "00 06 36 45 41 30 00",
  "46 06 00 40/03 33",
  "00 06 40 46",
  "06 46/26 20",
  "26 20",
  "00 05 16 36 45 40/03 43",
  "06 00 40",
];
function sign(b: Batch, { at, length }: ReturnType<typeof frame>) {
  const scale = length / 68;
  // Give the single-stroke I only its actual width and the normal letter gap.
  const origins = [0, 6, 12, 18, 24, 30, 36, 40, 44, 50];
  letters.forEach((letter, i) => {
    for (const path of letter.split("/")) {
      const points = path
        .split(" ")
        .map(([x, y]) => [
          length / 2 + (origins[i] - 27 + Number(x)) * scale,
          197.7 + Number(y) * 0.87,
        ]);
      for (let j = 1; j < points.length; j++) {
        const [x, y] = points[j - 1],
          [u, v] = points[j];
        const a = Math.atan2(v - y, u - x),
          dx = 0.34 * Math.cos(a),
          dy = 0.34 * Math.sin(a);
        b.quad(
          at(x - dx + dy, y - dy - dx, 0.48),
          at(u + dx + dy, v + dy - dx, 0.48),
          at(u + dx - dy, v + dy + dx, 0.48),
          at(x - dx - dy, y - dy + dx, 0.48),
          0xfff9eb,
          finish.illuminated,
        );
      }
    }
  });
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
      ring.forEach((a, i) => {
        const f = frame(b, a, ring[(i + 1) % ring.length]),
          { length: w, box, face } = f;
        if (top > 210) {
          face(0, w, 207.3, top, 0, 0x263138, finish.curtain);
          for (let j = 0; j <= w; j += 1.5)
            box(j - 0.07, j + 0.07, 207.3, top, 0, 0.25, silver, finish.metal);
          for (const y of [207.4, 211.3, 215.2, 219.1, 222.6])
            box(-0.3, w + 0.3, y, y + 0.34, 0, 0.42, silver, finish.litTrim);
          return;
        }
        face(0, w, 0, 195, 0, 0x30404a, finish.curtain);
        // Recessed dark spandrels between the continuous aluminium fins.
        for (let k = 1; k < 49; k++) {
          const y = k * 3.96 - 0.36;
          face(0, w, y - 0.62, y + 0.72, 0.04, 0x313941, finish.metal);
          box(0, w, y + 0.65, y + 0.79, 0.04, 0.19, silver, finish.metal);
        }
        const bays = Math.round(w / 1.52);
        for (let j = 0; j <= bays; j++) {
          const x = (j * w) / bays,
            r = j === 0 || j === bays ? 0.48 : 0.095;
          box(x - r, x + r, 0, 195, -0.08, 0.26, silver, finish.metal);
        }
        box(-0.4, w + 0.4, 194.4, top, -0.2, 0.28, 0x23292e, finish.metal);
        for (const y of [194.4, 205.7, 206.85])
          box(-0.55, w + 0.55, y, y + 0.44, 0, 0.6, silver, finish.metal);
        // The lit letters face north and east in map coordinates.
        const next = ring[(i + 1) % ring.length];
        if (next[1] - a[1] < -w / 2 || next[0] - a[0] < -w / 2) sign(b, f);
        else
          for (let j = 0; j < 14; j++)
            face(0, w, 195 + j * 0.74, 195.26 + j * 0.74, 0.31, 0x51585c, finish.metal);
      });
    }
    const { at, box } = frame(b, anchor, [anchor[0] + 1, anchor[1]]);
    box(-6, 6, 223, 227, -5, 5, steel, finish.metal);
    for (let j = 0; j < 10; j++) {
      const y = 227 + 4 * j,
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
            silver,
          );
          b.quad(
            p(r, y, r - 0.13),
            p(r, y, r + 0.13),
            p(t, y + 4, t + 0.13),
            p(t, y + 4, t - 0.13),
            silver,
          );
          b.quad(p(r, y, r), p(r, y + 0.21, r), p(-t, y + 4, t), p(-t, y + 3.79, t), steel);
          b.quad(p(r, y, r), p(r, y + 0.21, r), p(t, y + 4, -t), p(t, y + 3.79, -t), steel);
        }
      }
      box(-r, r, y, y + 0.25, -r, r, steel);
    }
    box(-0.32, 0.32, 266, 276, -0.32, 0.32, silver);
    box(-0.43, 0.43, 276, 277, -0.43, 0.43, 0xff2718, finish.illuminated);
  },
};
