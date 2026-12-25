import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const concrete = 0xa39d91,
  shade = 0x1c1d1d,
  steel = 0x34393b;

// Open parking decks with a mapped vehicle entrance on Lansdowne Street.
export const garage: Landmark = {
  id: "lansdowne-garage",
  name: "Lansdowne Garage",
  anchor: [-343, -1674],
  replace: ["B018932"],
  viewDistance: 320,
  asset(b, { lots }) {
    const gate = [-318, -1648.7];
    for (const { ring, top } of lots) {
      const levels = 3,
        h = (top - 1) / levels;
      b.cap([ring], top - 1, 0x77756f, finish.concrete);
      ring.forEach((a, i) => {
        const c = ring[(i + 1) % ring.length];
        const f = frame(b, a, c);
        if (f.length < 1.6) return f.face(0, f.length, -0.3, top, 0, concrete, finish.concrete);
        f.face(0, f.length, -0.3, top - 1, -0.5, shade);
        const n = Math.max(1, Math.round(f.length / 7.6)),
          w = f.length / n;
        const u = ((gate[0] - a[0]) * (c[0] - a[0]) + (gate[1] - a[1]) * (c[1] - a[1])) / f.length;
        const [x, , z] = f.at(u, 0, 0);
        const opening =
          Math.hypot(x - gate[0], -z - gate[1]) < 3 && u > 0 && u < f.length
            ? Math.floor(u / w)
            : -1;
        for (let j = 0; j <= levels; j++) {
          const y = j * h;
          for (let k = 0; k < n; k++) {
            if (!j && k === opening) continue;
            f.box(
              k * w,
              (k + 1) * w,
              y - (j ? 0.3 : 0),
              y + 0.95,
              -0.35,
              0.05,
              concrete,
              finish.concrete,
            );
          }
        }
        for (let k = 0; k <= n; k++) {
          const p = Math.max(0.3, Math.min(f.length - 0.3, k * w));
          f.box(p - 0.3, p + 0.3, 0, top - 0.05, -0.45, 0.14, 0x958f84, finish.concrete);
        }
        if (opening < 0) return;
        const l = opening * w + 0.3,
          r = l + w - 0.6;
        f.box(l, r, 2.3, h - 0.3, -0.2, 0.2, 0x1d4f8c, finish.metal);
        const mid = (l + r) / 2;
        f.box(mid - 0.14, mid + 0.14, 0, 1.15, -0.3, 0, 0xd9a92e, finish.metal);
        for (const s of [-1, 1])
          f.box(mid + s * 0.2, mid + s * 2.6, 0.95, 1.03, -0.2, -0.14, 0xe8e4d8, finish.metal);
      });
    }
  },
};

// The music hall fills the wedge between Lansdowne and Ipswich. Height and outline
// are surveyed. The cladding rhythm is inferred.
export function musicHall(panel: number): Landmark {
  return {
    id: "music-hall",
    name: "MGM Music Hall at Fenway",
    anchor: [-238, -1568],
    replace: ["B018935"],
    viewDistance: 480,
    asset(b, { lots }) {
      for (const { ring, top } of lots) {
        b.cap([ring], top, 0xc9cbc7, finish.concrete);
        ring.forEach((a, i) => {
          const c = ring[(i + 1) % ring.length];
          const f = frame(b, a, c);
          const { box, face, length } = f;
          face(0, length, -0.3, top, 0, 0x2c2f33, finish.metal);
          // The south wall is shared with the bleachers.
          if (length < 8 || Math.abs(c[1] - a[1]) < 2) {
            for (let u = 0, j = 0; u < length; u += [3.6, 2.4, 4.8][j++ % 3])
              box(u, Math.min(length, u + 0.12), 0, top, 0, 0.12, 0x565c60, finish.metal);
            for (const y of [6.2, 12.2]) face(0, length, y, y + 0.14, 0.05, 0x565c60, finish.metal);
            return;
          }
          const n = Math.round(length / 7),
            w = length / n,
            head = 5.2;
          for (let k = 0; k < n; k++) {
            const l = k * w,
              r = l + w;
            box(l, l + 0.7, 0, head, 0, 0.3, 0x6b3a2d, finish.redBrick);
            box(l + 0.7, r, 0, 0.45, 0, 0.16, 0x67635d, finish.granite);
            face(l + 0.7, r, 0.45, head - 0.5, 0.05, 0x3a4648, finish.glass);
            for (let j = 1; j < 4; j++) {
              const u = l + 0.7 + ((w - 0.7) * j) / 4;
              box(u - 0.035, u + 0.035, 0.45, head - 0.5, 0.05, 0.12, steel, finish.metal);
            }
            face(l + 0.7, r, 3.1, 3.18, 0.1, steel, finish.metal);
            // Folded charcoal panels, alternating in width.
            for (let u = l, j = k; u < r - 0.01; j++) {
              const q = Math.min(r, u + [0.7, 1.05, 1.4][j % 3]);
              box(
                u,
                u + 0.1,
                head + 0.6,
                top - 0.5,
                0,
                0.2,
                j % 2 ? 0x43484c : 0x565c60,
                finish.metal,
              );
              u = q;
            }
            if (k % 3 === 1) {
              box(l + 1, r - 1, 9, 13.4, 0, 0.26, 0x8a7a5c, finish.metal);
              face(l + 1.12, r - 1.12, 9.12, 13.28, 0.27, 0x33434a, finish.glass);
              for (const t of [0.33, 0.67])
                face(
                  l + 1 + (w - 2) * t - 0.03,
                  l + 1 + (w - 2) * t + 0.03,
                  9.1,
                  13.3,
                  0.285,
                  steel,
                );
            }
          }
          box(0, length, head - 0.5, head + 0.6, 0, 0.34, 0x8a7a5c, finish.metal);
          box(-0.1, length + 0.1, top - 0.5, top + 0.35, -0.2, 0.4, steel, finish.metal);
          // Marquee near the shared street corner.
          const x = i === 0 ? 14 : length - 14;
          box(x - 7, x + 7, 4.2, 4.6, 0.2, 2.5, steel, finish.metal);
          for (let u = x - 6.4; u < x + 6.5; u += 0.8)
            box(u - 0.06, u + 0.06, 4.16, 4.2, 1.2, 1.32, 0xffdfa8, finish.display);
          box(x - 6.2, x + 6.2, 6.7, 8.2, 0.1, 0.42, 0x17181a, finish.metal);
          face(x - 6, x + 6, 6.85, 8.05, 0.44, 0xffffff, 14);
          panelUV(b, panel);
        });
      }
    },
  };
}
