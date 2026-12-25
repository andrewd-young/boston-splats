import { grade, seed, type Point } from "../../generation/geography.ts";
import type { FrontageBuilder, Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const metal = 0x455052,
  stone = 0xb6aa99;
export function shoppingCenter(panel: number): FrontageBuilder {
  return (batch, w, near) => {
    const { a, b, top, base, datum } = w;
    const { face, box, room, at, length } = frame(batch, a, b, true, datum);
    const low = base || Math.min(grade(...a), grade(...b)) - (datum ?? 0) - 0.5;
    const shop = top < 7,
      office = w.id === "B030883";
    const lobby = office && a[0] < 885 && a[1] < -2742;
    const sign = w.id === "B030883-346608" && Math.abs(a[0] - 885.65) < 0.05;
    const retail = shop || w.street || lobby;
    const floor = shop ? top : 5.6;
    const n = seed(w.id + a.join());
    face(0, length, low, top, 0, shop ? stone : 0x994f40, shop ? finish.stone : finish.redBrick);
    box(0, length, top - 0.42, top, -0.03, 0.22, stone, finish.concrete);
    box(0, length, top, top + 0.12, -0.05, 0.28, metal, finish.metal);
    if (!base) {
      face(0, length, low, floor, 0.014, stone, finish.concrete);
      box(0, length, floor - 0.21, floor, 0, 0.16, 0xcabfb2, finish.concrete);
    }
    if (length < 1.1) return;
    const rows = shop ? 0 : office ? 4 : 2;
    const cols = Math.max(1, Math.round(length / 4.6)),
      span = length / cols;
    for (let i = 0; i < cols; i++) {
      const left = i * span,
        right = left + span;
      for (let j = 0; j <= rows; j++) {
        if (!j && (base || !retail)) continue;
        const h = rows ? (top - floor) / rows : 0;
        if (sign && j === 1) continue;
        const y = j ? floor + (j - 1) * h + 0.55 : Math.min(low + 0.55, floor - 2.9);
        const high = j ? y + h - 0.98 : shop ? 3.45 : floor - 0.44;
        const inset = j && !lobby ? 0.45 : 0.19;
        const l = left + inset,
          r = right - inset;
        if (r - l < 0.55 || (base && y < base)) continue;
        room(l, r, y, high, 0.045, 0x66818b, n + i + j * 17, "office");
        box(l - 0.09, r + 0.09, y - 0.12, y, 0, 0.19, stone, finish.granite);
        for (const u of [l, r]) box(u - 0.054, u + 0.054, y, high, 0, 0.14, metal, finish.metal);
        if (near) {
          const count = Math.ceil((r - l) / 1.35);
          for (let k = 1; k < count; k++) {
            const u = l + ((r - l) * k) / count;
            box(u - 0.033, u + 0.033, y, high, 0.05, 0.12, metal, finish.metal);
          }
          box(l, r, high - 0.62, high - 0.56, 0.05, 0.13, metal, finish.metal);
        }
      }
      if (shop && a[1] > -2787 && b[0] < a[0]) {
        const count = 2 * Math.round(span / 0.92) + 1;
        for (let k = 0; k < count; k++) {
          const x = left + 0.12 + ((span - 0.24) * k) / count,
            X = x + (span - 0.24) / count;
          const color = k % 2 ? 0xf2e8d9 : 0x9b2536;
          batch.quad(
            at(x, 3.12, 1.05),
            at(X, 3.12, 1.05),
            at(X, 5.17, 0.08),
            at(x, 5.17, 0.08),
            color,
          );
          face(x, X, 2.98, 3.12, 1.05, color);
        }
      }
    }
    if (lobby && b[1] > -2762) {
      box(0, length, 3.45, 3.64, 0, 2.25, 0x859d9f, finish.metal);
      if (length > 4) {
        const mid = length / 2;
        for (const d of [-1.15, 0, 1.15])
          box(mid + d - 0.05, mid + d + 0.05, low, 2.7, 0.13, 0.24, metal, finish.metal);
        box(mid - 1.2, mid + 1.2, 2.57, 2.71, 0.13, 0.24, metal, finish.metal);
        for (const d of [-0.15, 0.15])
          box(mid + d - 0.02, mid + d + 0.02, 0.8, 1.5, 0.13, 0.31, stone, finish.metal);
      }
    }
    if (sign) {
      box(0.1, length - 0.1, 6.86, 8.24, 0, 0.17, metal, finish.metal);
      face(0.12, length - 0.12, 6.9, 8.2, 0.18, 0xffffff, 14);
      panelUV(batch, panel);
    }
  };
}

const first: Point = [860, -2774],
  last: Point = [864, -2755];
const bearing = Math.atan2(last[1] - first[1], last[0] - first[0]),
  dx = Math.cos(bearing),
  dz = Math.sin(bearing);
const seats = [0, 2, 4, 6, 13, 15, 17, 19];
export const circle: Landmark = {
  id: "brigham-plaza",
  name: "One Brigham Circle",
  anchor: [863, -2761],
  // OSM marked crossings. The two over the tracks belong to the reservation.
  crosswalks: [
    // Way 1115313724 Tremont Street.
    [
      [849.8, -2773.9],
      [839.9, -2760.6],
    ],
    // Way 1115313726 right turn from Tremont.
    [
      [838.7, -2756],
      [837.8, -2745.5],
    ],
    // Way 1285054023 Huntington, south side.
    [
      [815.7, -2802.5],
      [839.1, -2798.2],
    ],
    // Way 1285054025 Calumet Street.
    [
      [844.6, -2791.1],
      [852.1, -2780.9],
    ],
    // Way 1285054026 Francis Street.
    [
      [805.8, -2796.1],
      [803, -2785.7],
    ],
    // Way 1303297956 Francis turn lane.
    [
      [802.5, -2783.6],
      [800.9, -2776.5],
    ],
  ],
  sites: [
    { kind: "signal", x: 839.6, z: -2757.6, angle: -1.65, radius: 0 },
    { kind: "signal", x: 856, z: -2778, angle: -1.35, level: 0, radius: 0 },
    { kind: "signal", x: 804, z: -2764, angle: 1.65, radius: 0 },
    { kind: "signal", x: 806.5, z: -2797.7, angle: 1.65, radius: 0 },
    { kind: "signal", x: 841.2, z: -2797.4, angle: -1.4, radius: 0 },
    { kind: "lamp", level: 0, x: 860, z: -2753, radius: 0 },
    { kind: "lamp", level: 0, x: 859, z: -2775, radius: 0 },
    ...[
      [791, -2759],
      [789, -2766],
      [789, -2774],
      [791, -2781],
      [795, -2787],
    ].map(([x, z]) => ({ kind: "tree", x, z, radius: 4.6 })),
  ],
  asset(batch) {
    // Enclosed passage above the plaza stair. The floor below stays open.
    const link = frame(batch, [882.5, -2761], [886, -2770.5], true, grade(884, -2766));
    link.box(0, link.length, 6.2, 14.9, -5.8, 0, 0x934535, finish.redBrick);
    for (const y of [6.15, 10.4, 14.8])
      link.box(0, link.length, y, y + 0.22, -5.95, 0.16, stone, finish.concrete);
    for (const y of [7.2, 11.5]) {
      link.room(0.85, link.length - 0.85, y, y + 2.6, 0.025, 0x758692, 121, "office");
      for (let j = 0; j <= 6; j++) {
        const u = 0.85 + (j * (link.length - 1.7)) / 6;
        link.box(u - 0.046, u + 0.046, y, y + 2.6, 0, 0.12, metal, finish.metal);
      }
    }
    for (let j = 0; j < 4; j++)
      link.box(0, link.length, 6.01, 6.2, -1.5 * j - 0.24, -1.5 * j, metal, finish.metal);
    const { box } = frame(batch, first, last);
    for (const u of seats) {
      box(u - 0.33, u + 0.33, -0.1, 0.49, -0.33, 0.33, 0x726e6a, finish.granite);
      box(u - 0.34, u + 0.34, 0.49, 0.53, -0.34, 0.34, 0x918d83, finish.granite);
    }
  },
  support(x, z) {
    const u = (x - first[0]) * dx + (z - first[1]) * dz;
    const d = (x - first[0]) * dz - (z - first[1]) * dx;
    if (Math.abs(d) < 0.44 && seats.some((v) => Math.abs(u - v) < 0.44)) return null;
  },
};
