import { random } from "../generation/geography.ts";
import { finish, type Batch, type frame } from "../render/geometry.ts";

const glazes = [0xbca481, 0x82543b, 0x495a50, 0xd8ccad, 0x786252, 0x947554];
const brass = 0x98744c;

// All merchandise stays behind the sill. The rear pane and the display
// surfaces share the street reflection while the eye can move past them.
export function display(
  batch: Batch,
  f: ReturnType<typeof frame>,
  tenant: number,
  bay: number,
  l: number,
  r: number,
  top: number,
  merchandise?: "books" | "records",
) {
  const { at, box, face } = f;
  const rand = random("display:" + tenant + ":" + bay);
  const mid = (l + r) / 2,
    width = r - l,
    trade = merchandise === "books" ? 0 : tenant % 4;
  const pick = () => glazes[Math.floor(rand() * glazes.length)];
  const surface = finish.display;
  const hanging = top - 0.16 - rand() * 0.22;
  function lathe(x: number, y: number, profile: [number, number][], color: number, d = -0.38) {
    for (let i = 0; i < 10; i++) {
      const point = (k: number, [h, radius]: [number, number]) =>
        at(
          x + Math.cos((k * Math.PI) / 5) * radius,
          y + h,
          d + Math.sin((k * Math.PI) / 5) * radius,
        );
      for (let j = 1; j < profile.length; j++) {
        const a = profile[j - 1],
          b = profile[j];
        batch.quad(point(i, a), point(i + 1, a), point(i + 1, b), point(i, b), color, surface);
      }
    }
  }
  if (merchandise === "records") {
    const inks = [0x326874, 0xe1ad56, 0x922f44, 0xf3dfb9, 0x1b202a, 0xba5332];
    function disk(x: number, y: number, radius: number, d: number, color: number) {
      const pt = (k: number) =>
        at(x + radius * Math.cos((k * Math.PI) / 12), y + radius * Math.sin((k * Math.PI) / 12), d);
      for (let k = 0; k < 24; k += 2)
        batch.quad(pt(k), pt(k + 1), pt(k + 2), at(x, y, d), color, surface);
    }
    for (let row = 0; row < 3; row++) {
      const y = 0.46 + row * 0.5;
      box(l, r, y - 0.06, y, -0.66, -0.2, 0x242424, finish.metal);
      for (let x = l + 0.28; x < r - 0.22; x += 0.51) {
        const ink = Math.floor(rand() * inks.length);
        face(x - 0.2, x + 0.2, y, y + 0.41, -0.25, inks[ink], surface);
        disk(
          x + 0.1 * rand() - 0.05,
          y + 0.22,
          0.07 + rand() * 0.054,
          -0.245,
          inks[(ink + 2) % inks.length],
        );
        for (let k = 0; k < 3; k++)
          face(
            x - 0.18,
            x - 0.09 + rand() * 0.22,
            y + 0.018 * k + 0.02,
            y + 0.018 * k + 0.03,
            -0.24,
            0xede1cc,
            surface,
          );
      }
    }
    for (const x of [mid - 0.73, mid + 0.73]) {
      disk(x, 1.41, 0.27, -0.17, 0x141316);
      disk(x, 1.41, 0.085, -0.16, 0xe34132);
      disk(x, 1.41, 0.012, -0.15, brass);
    }
    return;
  }
  if ((rand() < 0.22 && !merchandise) || top < 1.85) return;
  if (trade === 0 || trade === 3) {
    const x = mid + width * (rand() - 0.5) * 0.36;
    box(x - 0.009, x + 0.009, hanging, top, -0.34, -0.32, brass, finish.metal);
    lathe(
      x,
      hanging,
      [
        [0, 0.035],
        [-0.04, 0.064],
        [-0.18, 0.19],
        [-0.19, 0.19],
      ],
      tenant % 3 ? 0x926338 : 0x30332c,
      -0.33,
    );
    lathe(
      x,
      hanging,
      [
        [-0.19, 0.16],
        [-0.22, 0.06],
        [-0.22, 0],
      ],
      0xffda8c,
      -0.33,
    );
  }
  if (trade === 0) {
    // Bookcase with grouped spines and occasional gaps.
    const left = mid - width * 0.34,
      right = mid + width * 0.34;
    for (const x of [left, right])
      box(x - 0.024, x + 0.024, 0.36, 1.46, -0.65, -0.27, 0x573b2b, finish.wood);
    for (let j = 0; j < 4; j++) {
      const y = 0.45 + j * 0.32;
      box(left, right, y - 0.035, y, -0.64, -0.27, 0x795334, finish.wood);
      if (j === 3) break;
      for (let x = left + 0.03; x < right - 0.1;) {
        const w = 0.034 + 0.057 * rand(),
          h = 0.15 + rand() * 0.125;
        if (rand() < 0.13) {
          x += 0.105;
          continue;
        }
        const d = -0.31 - rand() * 0.05;
        face(x, x + w - 0.004, y, y + h, d, pick(), surface);
        face(x, x + w - 0.004, y + h - 0.038, y + h - 0.03, d + 0.002, 0xb99a61, surface);
        x += w;
      }
    }
  } else if (trade === 1) {
    // A rail with folded fabric hanging from individual brass hooks.
    const y = top - 0.26;
    box(l + 0.1, r - 0.1, y, y + 0.028, -0.425, -0.39, brass, finish.metal);
    const start = mid - width * 0.27;
    for (let x = start; x < mid + width * 0.23; x += 0.13 + rand() * 0.065) {
      const h = 0.58 + 0.36 * rand(),
        color = pick(),
        d = -0.4;
      box(x - 0.006, x + 0.006, y - 0.085, y, -0.416, -0.402, brass);
      // Tilt the hangers along the rail and taper the sleeves past the shoulder.
      const cloth = (u: number, v: number, fold = 0) =>
        at(x + 0.115 * u + fold, y - v, d + 0.19 * u);
      for (let j = -4; j < 4; j++) {
        const a = j / 4,
          b = (j + 1) / 4;
        const shoulder = (t: number) => 0.088 + 0.088 * Math.abs(t);
        const hem = (t: number) => h + 0.007 * Math.cos(t * 9);
        batch.quad(
          cloth(a, shoulder(a)),
          cloth(b, shoulder(b)),
          cloth(b, hem(b), j % 2 ? 0.026 : 0),
          cloth(a, hem(a), j % 2 ? 0 : 0.026),
          color,
          surface,
        );
      }
      for (const side of [-1, 1]) {
        const end = Math.min(0.62, h - 0.045);
        batch.quad(
          cloth(0.6 * side, 0.15, 0.014),
          cloth(side, 0.176),
          cloth(1.35 * side, end - 0.04, 0.019),
          cloth(0.96 * side, end, 0.04),
          color,
          surface,
        );
      }
    }
    if (y > 1.78) {
      box(mid - width * 0.32, mid + width * 0.32, 0.36, 0.54, -0.59, -0.18, 0x64442e, finish.wood);
      for (const side of [-1, 1]) {
        const u = mid + side * width * 0.15;
        const count = 2 + Math.floor(rand() * 4);
        for (let j = 0; j < count; j++) {
          const height = 0.54 + 0.057 * j,
            shift = (rand() - 0.5) * 0.035;
          box(
            u - 0.18 + shift,
            u + 0.18 + shift,
            height,
            height + 0.054,
            -0.54,
            -0.22 + shift,
            pick(),
            finish.canvas,
          );
        }
      }
    }
  } else {
    const y = 0.63 + rand() * 0.18;
    box(mid - width * 0.31, mid + width * 0.31, 0.36, y, -0.62, -0.16, 0x72513c, finish.wood);
    const count = width > 2.2 ? 3 : 1;
    for (let k = 0; k < count; k++) {
      const x = mid + width * 0.21 * (k - (count - 1) * 0.5),
        h = 0.24 + rand() * 0.32;
      if (trade === 2) {
        lathe(
          x,
          y,
          [
            [0, 0.085],
            [0.21, 0.14],
            [0.235, 0.145],
            [0.235, 0],
          ],
          pick(),
        );
        for (let j = 0; j < 16; j++) {
          const a = rand() * Math.PI * 2,
            reach = 0.09 + rand() * 0.14,
            lift = 0.16 + rand() * 0.42;
          const p = (t: number, w: number) =>
            at(
              x + Math.cos(a) * reach * t - Math.sin(a) * w,
              y + 0.22 + lift * t * (1.45 - 0.5 * t),
              -0.38 + Math.sin(a) * reach * t + Math.cos(a) * w,
            );
          batch.quad(
            p(0, 0),
            p(0.57, 0.054),
            p(1, 0),
            p(0.57, -0.054),
            j % 2 ? 0x4f6639 : 0x36462f,
            surface,
          );
        }
      } else
        lathe(
          x,
          y,
          [
            [0, 0.064],
            [h * 0.29, 0.135],
            [h * 0.63, 0.116],
            [h * 0.82, 0.046],
            [h, 0.042],
            [h, 0.032],
          ],
          pick(),
        );
    }
  }
}
