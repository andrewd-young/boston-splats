import { grade, seed, type Point } from "../../generation/geography.ts";
import type { FrontageBuilder, Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };

const site = landmarks.brigham;

const metal = 0x455052,
  stone = 0xb6aa99;
// The last bay on Tremont opens to the garage, beside the fuel canopy.
const garageStart = site.garageStart as Point,
  garageEnd = site.garageEnd as Point;
const garageAngle = Math.atan2(garageEnd[1] - garageStart[1], garageEnd[0] - garageStart[0]);
const gx = Math.cos(garageAngle),
  gz = Math.sin(garageAngle),
  gateDepth = site.gateDepth,
  gateWidth = Math.hypot(garageEnd[0] - garageStart[0], garageEnd[1] - garageStart[1]);
export function shoppingCenter(panel: number): FrontageBuilder {
  return (batch, w, near) => {
    const { a, b, top, base, datum } = w;
    const { face, box, room, at, length } = frame(batch, a, b, true, datum);
    const low = base || Math.min(grade(...a), grade(...b)) - (datum ?? 0) - 0.5;
    const shop = top < 7,
      office = w.id === site.office;
    const garage =
      office && Math.hypot(a[0] - garageStart[0], a[1] - garageStart[1]) < 0.1 && !base;
    const lobby = office && a[0] < site.lobbyCorner[0] && a[1] < site.lobbyCorner[1];
    const sign = w.id === site.signRoof && Math.abs(a[0] - site.signX) < 0.05;
    const retail = !garage && (shop || w.street || lobby);
    const floor = shop ? top : 5.6;
    const n = seed(w.id + a.join());
    face(
      0,
      length,
      garage ? floor : low,
      top,
      0,
      shop ? stone : 0x994f40,
      shop ? finish.stone : finish.redBrick,
    );
    box(0, length, top - 0.42, top, -0.03, 0.22, stone, finish.concrete);
    box(0, length, top, top + 0.12, -0.05, 0.28, metal, finish.metal);
    if (!base) {
      if (garage) {
        const lintel = floor - 1.14;
        box(0, length, lintel, floor, -gateDepth, 0.1, stone, finish.concrete);
        box(0, 0.55, low, lintel, -gateDepth, 0.1, stone, finish.concrete);
        box(length - 0.55, length, low, lintel, -gateDepth, 0.1, stone, finish.concrete);
        face(0.55, length - 0.55, low, lintel, -gateDepth, 0x282b2d, finish.metal);
        for (const u of [1, length - 1]) {
          box(u - 0.12, u + 0.12, low, 1.08, -0.25, 0, 0xe0a52c, finish.metal);
          box(u - 0.13, u + 0.13, 0.79, 0.91, -0.26, 0.01, 0xffecc8, finish.metal);
          box(u, u + 0.1, lintel - 0.1, lintel, -3.4, -1.6, 0xffecc8, finish.illuminated);
        }
        if (near)
          for (let y = low + 0.2; y < lintel; y += 0.18)
            box(
              0.55,
              length - 0.55,
              y - 0.03,
              y,
              -gateDepth,
              -gateDepth + 0.05,
              0x383c3f,
              finish.metal,
            );
      } else face(0, length, low, floor, 0.014, stone, finish.concrete);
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
      if (shop && a[1] > site.awningLimit && b[0] < a[0]) {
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
    if (lobby && b[1] > site.lobbyLimit) {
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

const first = site.seatStart as Point,
  last = site.seatEnd as Point;
const bearing = Math.atan2(last[1] - first[1], last[0] - first[0]),
  dx = Math.cos(bearing),
  dz = Math.sin(bearing);
const { seats, passage } = site;
export const circle: Landmark = {
  ...site.identity,
  anchor: site.origin as Point,
  // OSM marked crossings. The two over the tracks belong to the reservation.
  crosswalks: site.crossings.map(({ points }) => points as [Point, Point]),
  sites: [...site.fixtures, ...site.trees.map(([x, z]) => ({ kind: "tree", x, z, radius: 4.6 }))],
  asset(batch) {
    // Enclosed passage above the plaza stair. The floor below stays open.
    const link = frame(
      batch,
      passage.start as Point,
      passage.end as Point,
      true,
      grade(...(passage.datum as Point)),
    );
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
  supportBounds: [
    garageStart,
    garageEnd,
    [garageStart[0] - gateDepth * gz, garageStart[1] + gateDepth * gx],
    [garageEnd[0] - gateDepth * gz, garageEnd[1] + gateDepth * gx],
  ],
  support(x, z) {
    const along = (x - garageStart[0]) * gx + (z - garageStart[1]) * gz;
    const depth = (z - garageStart[1]) * gx - (x - garageStart[0]) * gz;
    if (along > 0.64 && along < gateWidth - 0.64 && depth >= -0.02 && depth < gateDepth - 0.12) {
      if (depth < 0.4 && (Math.abs(along - 1) < 0.24 || Math.abs(along - (gateWidth - 1)) < 0.24))
        return null;
      return 0;
    }
    const u = (x - first[0]) * dx + (z - first[1]) * dz;
    const d = (x - first[0]) * dz - (z - first[1]) * dx;
    if (Math.abs(d) < 0.44 && seats.some((v) => Math.abs(u - v) < 0.44)) return null;
  },
};
