import { grade, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { pitch } from "../../generation/pitches.ts";
import { finish, frame } from "../../render/geometry.ts";
import { drawPitch } from "../../terrain/pitch.ts";

// The survey's long Parker edge sets the axes. The street drops a storey
// along the garage while the playing surface stays level.
const origin: Point = [1152.57, -2108.4],
  dx = -0.6713027660978999,
  dz = 0.7411832406559853;
const at = (u: number, d: number): Point => [
  origin[0] + dx * u + dz * d,
  origin[1] + dz * u - dx * d,
];
const length = 108.4,
  width = 72.3,
  deck = 8.85;
const ring = [origin, at(length, 0), at(length, width), at(0, width)];
const field = pitch(
  "sweeney",
  "soccer_lacrosse",
  [at(4.2, 5.15), at(104.2, 5.15), at(104.2, 67.15), ...ring],
  undefined,
  "open",
);
const steps = 9,
  tread = 0.34,
  run = steps * tread,
  rise = (deck - grade(...at(-run, 15))) / steps;
const steel = 0x313538,
  concrete = 0xb8b4a9,
  gold = 0xf3b32c;
const lights = [15, 54.2, 93.4];
const stands = [34, 55.2];
export const sweeney: Landmark = {
  id: "sweeney-field",
  name: "Sweeney Field",
  anchor: field.center,
  replace: ["B029960"],
  rooftopField: ring,
  walkways: [[[at(-5.6, -1), at(-2.8, -1), at(-2.8, 17), at(-5.6, 17)]]],
  support(x, z) {
    const u = (x - origin[0]) * dx + (z - origin[1]) * dz,
      d = (x - origin[0]) * dz - (z - origin[1]) * dx;
    if (u < 0) {
      if (u < -run || Math.abs(d - 15) > 1.82) return;
      if (Math.abs(d - 15) > 1.45) return null;
      return deck - Math.floor(-u / tread) * rise - grade(x, z);
    }
    if (u > length || d < 0 || d > width) return;
    if ((u < 0.36 && Math.abs(d - 15) > 1.45) || u > length - 0.36 || d < 0.36 || d > width - 0.36)
      return null;
    if (d > 68.45 && stands.some((a) => u > a - 0.2 && u < a + 19.8)) return null;
    if (Math.min(d, width - d) < 1.28 && lights.some((a) => Math.abs(u - a) < 0.5)) return null;
    const goal = Math.min(u, length - u);
    if (goal > 3.08 && goal < 4.48 && Math.abs(d - width / 2) < 3.94) return null;
    return deck - grade(x, z);
  },
  asset(batch) {
    const { box } = frame(batch, origin, ring[1], false, deck);
    box(0, length, -0.55, -0.012, 0, width, concrete, finish.concrete);
    drawPitch(batch, field, (_x, _z, draw) => draw(batch), deck);
    // Dark recessed garage bays behind concrete piers and ventilation screens.
    for (let i = 0; i < 4; i++) {
      const side = frame(batch, ring[i], ring[(i + 1) % 4], false, deck);
      const n = Math.round(side.length / 7.3),
        span = side.length / n;
      side.box(0, side.length, -5.7, -0.55, 1.45, 1.54, 0x171a1b);
      side.box(0, side.length, -5.7, -3.27, 0, 1.5, 0x948d80, finish.concrete);
      side.box(0, side.length, -0.92, -0.48, -0.04, 0.58, concrete, finish.concrete);
      side.box(0, side.length, -0.4, -0.22, -0.08, 0.12, 0x534e48, finish.metal);
      for (let j = 0; j < n; j++) {
        const a = j * span,
          b = a + span;
        side.box(a, a + 0.54, -4, -0.69, 0, 1.5, concrete, finish.concrete);
        side.box(a + 0.8, b - 0.26, -1.24, -1.18, 1.24, 1.39, 0xffe4ae, finish.display);
        for (let h = -3.16; h < -0.96; h += 0.29)
          side.box(a + 0.54, b, h, h + 0.072, 0.17, 0.29, steel, finish.metal);
      }
      const fence = (l: number, r: number) => {
        const high = i % 2 ? 5.4 : 2.6,
          count = Math.ceil((r - l) / 3.4);
        side.box(l, r, 0, 0.16, 0, 0.19, concrete, finish.concrete);
        for (let j = 0; j <= count; j++) {
          const m = l + (j * (r - l)) / count;
          side.box(m - 0.043, m + 0.043, 0.12, high + 0.05, 0.04, 0.13, steel, finish.metal);
        }
        for (const y of [0.22, 1.1, high])
          side.box(l, r, y - 0.026, y + 0.026, 0.05, 0.12, steel, finish.metal);
        for (let s = l; s < r; s += 0.16) side.face(s, s + 0.012, 0.16, high, 0.09, steel);
        for (let y = 0.32; y < high; y += 0.16) side.face(l, r, y, y + 0.012, 0.09, steel);
      };
      if (i === 3) {
        fence(0, width - 16.8);
        fence(width - 13.2, width);
      } else fence(0, side.length);
    }
    for (let i = 0; i < steps; i++) {
      const u = -run + i * tread,
        h = (i + 1 - steps) * rise;
      box(u, u + tread, -2, h, 13.2, 16.8, concrete, finish.concrete);
      box(u, u + 0.048, h, h + 0.004, 13.35, 16.65, steel, finish.metal);
      for (const d of [13.3, 16.7]) {
        if (i % 2 === 0) box(u, u + 0.05, h, h + 0.94, d - 0.03, d + 0.03, steel, finish.metal);
        box(u, u + tread, h + 0.88, h + 0.94, d - 0.03, d + 0.03, steel, finish.metal);
        if (i % 2 === 1)
          box(u, u + 0.05, h + 0.88 - rise, h + 0.94, d - 0.03, d + 0.03, steel, finish.metal);
      }
    }
    for (const a of stands)
      for (let j = 0; j < 4; j++) {
        const d = 68.7 + j * 0.69,
          h = 0.32 * j;
        box(a, a + 19.6, 0, h + 0.12, d, d + 0.69, 0x797e80, finish.metal);
        box(a, a + 19.6, h + 0.12, h + 0.46, d + 0.35, d + 0.44, steel, finish.metal);
        box(a, a + 19.6, h + 0.45, h + 0.52, d + 0.19, d + 0.56, 0xc2c8c9, finish.metal);
        box(a, a + 19.6, h + 0.45, h + 0.51, d + 0.18, d + 0.2, gold, finish.paint);
      }
    for (const u of lights)
      for (const d of [0.81, width - 0.81]) {
        box(u - 0.25, u + 0.25, 0, 0.72, d - 0.25, d + 0.25, concrete, finish.concrete);
        box(u - 0.104, u + 0.104, 0.72, 15, d - 0.104, d + 0.104, 0x929a9c, finish.metal);
        for (const y of [14.42, 15]) {
          box(u - 1.55, u + 1.55, y - 0.07, y + 0.07, d - 0.12, d + 0.12, steel, finish.metal);
          for (let k = -2; k <= 2; k++) {
            const m = u + 0.61 * k,
              front = d + (d < 2 ? 0.19 : -0.19);
            box(m - 0.27, m + 0.27, y - 0.21, y + 0.21, d - 0.17, d + 0.17, steel, finish.metal);
            box(
              m - 0.235,
              m + 0.235,
              y - 0.17,
              y + 0.17,
              front - 0.025,
              front + 0.025,
              0xe1e2d9,
              finish.lens,
            );
          }
        }
      }
  },
};
