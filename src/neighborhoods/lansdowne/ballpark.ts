import { segmental, type Face } from "../../buildings/masonry.ts";
import { venueFront } from "../../buildings/venue.ts";
import { inside, type Point } from "../../generation/geography.ts";
import type { Landmark, Venue } from "../../generation/neighborhood.ts";
import { finish, frame, type Batch } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import { corridor } from "../../streets/corridor.ts";
import { bowl, dugouts, fieldRing, floor, seating, streetGates, videoBoard } from "./bowl.ts";
import { field, moundLevel } from "./field.ts";
import { figure } from "./statues.ts";

// Outer wall of the park, counterclockwise. The Brookline Avenue corner is a
// separate building, and the music hall closes the north end. Each point names
// the front that runs on from it. The hall draws the shared one.
type Side =
  | "wall"
  | "street"
  | "plain"
  | "court"
  | "shared"
  | "bleachers"
  | "bar"
  | "monster"
  | "end"
  | "gateC";
const sides: [x: number, z: number, side: Side][] = [
  [-334.4, -1739.4, "end"],
  [-340.7, -1756.9, "wall"],
  [-337.5, -1757, "wall"],
  [-329.3, -1763.7, "wall"],
  [-337.2, -1768.4, "wall"],
  [-306.6, -1827.2, "street"],
  [-196.8, -1826.4, "street"],
  [-175, -1826.3, "plain"],
  [-175, -1761.3, "plain"],
  [-174.5, -1640.7, "court"],
  [-175, -1606.2, "shared"],
  [-283, -1606.2, "bleachers"],
  [-293.4, -1634.8, "gateC"],
  [-296.6, -1635.5, "bar"],
  [-307.1, -1665.2, "wall"],
  [-311, -1663.8, "monster"],
  [-336.6, -1735, "wall"],
];
const outline = sides.map(([x, z]): Point => [x, z]);
const leftField = sides.findIndex(([, , side]) => side === "monster");
const wall = corridor({
  start: outline[leftField],
  end: outline[(leftField + 1) % outline.length],
  crossings: [],
});
// Mapped street gates, light towers and statues. The court, bleachers and end
// wall place their own gates.
const gates: [panel: number, at: Point][] = [
  [1, [-271.7, -1827.2]],
  [4, [-177.3, -1826.4]],
];
const towers: Point[] = [
  [-320.3, -1765.7],
  [-194.3, -1767],
  [-217.7, -1627],
  [-272.8, -1805],
  [-311.1, -1677.3],
  [-183.5, -1705.9],
  [-326.7, -1721.8],
];
const statues: [x: number, z: number, count: number][] = [
  [-172.9, -1611.6, 4],
  [-172.5, -1632.8, 1],
  [-172.5, -1641.5, 1],
];
const mound: Point = [-246, -1748];
const brick = 0x8d4a39,
  stone = 0xc9bba1,
  stucco = 0xb8aa8f,
  green = 0x24513f,
  dark = 0x17362b,
  steel = 0x3b4a45;
const wallTop = 10.9,
  opening = 2.82;
export function ballpark(first: number, bar: Venue, gateK: number): Landmark {
  const inner = gateK + 1;
  return {
    id: "fenway-park",
    name: "Fenway Park",
    anchor: [-250, -1722],
    replace: ["B018936", "N814812940"],
    viewDistance: 620,
    interior: { floor: outline, field: fieldRing },
    excavations: dugouts.map((ring) => [ring]),
    parts: seating.flatMap((s) => s.parts()),
    support: (x, z, previous) => {
      if (inside(x, z, outline)) return floor(x, z, previous, moundLevel);
      return statues.some(
        ([sx, sz, n]) => Math.abs(x - sx) < 0.8 && Math.abs(z - sz) < 0.5 + n * 0.55,
      )
        ? null
        : undefined;
    },
    overhead: (x, z) => {
      const u = wall.along(x, z),
        d = wall.across(x, z);
      return u > -2 && u < 78 && d > 0 && d < 3;
    },
    asset(b, { lots }) {
      field(b, inner);
      bowl(b, lots, inner + 10);
      sides.forEach(([, , side], i) => {
        const a = outline[i],
          c = outline[(i + 1) % outline.length];
        const f = frame(b, a, c);
        if (side === "court") court(b, f);
        else if (side === "street" || side === "plain") street(b, f, side === "plain");
        else if (side === "monster") monster(b, f);
        else if (side === "bleachers" || side === "bar") bleachers(b, f, side === "bar");
        else if (side === "end") endWall(b, f);
        else if (side === "gateC") {
          // The mapped node is at the corner. Fit the opening on the short return.
          f.face(0, f.length, -0.3, 7.7, 0.03, brick, finish.redBrick);
          slidingGate(b, f, f.length / 2, 1.4);
          // The upper deck projects over the return. Mount the sign on its
          // Lansdowne face (B018936, 13.1 m roof) above the corner node.
          const deck = frame(b, [-295.12, -1634.38], [-296.81, -1639.03]);
          label(b, deck, 1.6, 4.75, 5.6, 1.58, first + 3, 1.38);
        } else if (side === "wall") f.face(0, f.length, -0.3, 7.6, 0, brick, finish.redBrick);
      });
      for (const p of towers) tower(b, p);
      const { f: board, y } = videoBoard(b);
      board.face(1, board.length - 1, y + 0.8, y + 9.6, 0.92, 0x0d1a2b, finish.display);
      for (const [k, low] of [
        [0, 6.4],
        [1, 4],
        [2, 1.6],
      ]) {
        board.face(2, board.length - 2, y + low, y + low + 1.9, 0.96, 0xffffff, 14);
        panelUV(b, inner + k);
      }
      for (const [x, z, n] of statues) {
        const f = frame(b, [x, z - 0.4 - n * 0.5], [x, z + 0.4 + n * 0.5]);
        f.box(0, f.length, -0.1, 0.42, -0.62, 0.62, 0x6f6a66, finish.granite);
        for (let k = 0; k < n; k++) figure(b, x, z + (k - (n - 1) / 2) * 0.95, 0.42, k + n);
      }
    },
  };

  // Paneled brick piers and segmental arches from the 1912 front.
  function street(b: Batch, f: Face, plain: boolean) {
    const top = plain ? 7.4 : wallTop;
    const { box, face, length } = f;
    // Center a bay on each mapped hinged entrance. The corner at D
    // leaves a narrower opening than the full bays on Jersey Street.
    const edges = [0];
    function bays(end: number) {
      const start = edges[edges.length - 1];
      const count = Math.round((end - start) / 6.2);
      for (let i = 1; i <= count; i++) edges.push(start + ((end - start) * i) / count);
    }
    let gateBay = -1,
      panel = 0;
    if (!plain)
      for (const [id, [gx, gz]] of gates) {
        const [ax, az] = at(f, 0),
          [bx, bz] = at(f, length);
        const u = ((gx - ax) * (bx - ax) + (gz - az) * (bz - az)) / length;
        if (u <= 0 || u >= length) continue;
        const [x, z] = at(f, u);
        if (Math.hypot(x - gx, z - gz) > 1) continue;
        const half = Math.min(3.1, u, length - u);
        bays(u - half);
        gateBay = edges.length - 1;
        panel = first + id;
        edges.push(u + half);
      }
    bays(length);
    const n = edges.length - 1;
    // The gate opens through the wall into the concourse.
    const mid = gateBay < 0 ? 0 : (edges[gateBay] + edges[gateBay + 1]) / 2;
    const door = streetGates.find(({ at: [gx, gz] }) => {
      const [x, z] = at(f, mid);
      return gateBay >= 0 && Math.hypot(gx - x, gz - z) < 1;
    });
    const wide = door ? door.half + 0.08 : 0;
    for (const d of [0.02, -0.35]) {
      if (!door) {
        face(0, length, -0.3, top, d, brick, finish.redBrick);
        continue;
      }
      face(0, mid - wide, -0.3, top, d, brick, finish.redBrick);
      face(mid + wide, length, -0.3, top, d, brick, finish.redBrick);
      face(mid - wide, mid + wide, opening, top, d, brick, finish.redBrick);
    }
    b.quad(
      f.at(0, top, 0.02),
      f.at(length, top, 0.02),
      f.at(length, top, -0.35),
      f.at(0, top, -0.35),
      stone,
    );
    function plinth(l: number, r: number) {
      box(l, r, 0, 0.75, 0, 0.13, 0x8b8074, finish.granite);
    }
    box(0, length, 4.85, 5.13, 0, 0.24, stone, finish.litTrim);
    box(0, length, top - 1.32, top - 1.1, 0, 0.25, stone, finish.litTrim);
    box(-0.05, length + 0.05, top - 0.2, top + 0.1, -0.4, 0.3, stone, finish.litTrim);
    for (let i = 0; i <= n; i++) {
      const u = Math.max(0.55, Math.min(length - 0.55, edges[i]));
      box(u - 0.52, u + 0.52, 0, top - 1.32, 0, 0.3, brick, finish.redBrick);
      box(u - 0.6, u + 0.6, 0, 0.9, 0, 0.38, 0x8b8074, finish.granite);
      face(u - 0.3, u + 0.3, 1.4, 4.4, 0.31, 0x7c4031, finish.redBrick);
      if (!plain) face(u - 0.3, u + 0.3, 5.6, top - 1.8, 0.31, 0x7c4031, finish.redBrick);
      box(u - 0.6, u + 0.6, 4.6, 4.88, 0, 0.4, stone, finish.litTrim);
    }
    for (let i = 0; i < n; i++) {
      const l = edges[i],
        r = edges[i + 1],
        x = (l + r) / 2,
        half = Math.min(1.9, (r - l) / 2 - (i === 0 || i === n - 1 ? 1.25 : 0.85));
      const gate = i === gateBay;
      const open = gate || i % 3 === 1;
      if (open) {
        plinth(l, x - half);
        plinth(x + half, r);
        box(x - half, x + half, 0, 0.055, 0, 0.19, stone, finish.granite);
      } else plinth(l, r);
      const head = segmental(
        b,
        f,
        x,
        half,
        gate ? opening : open ? 0.02 : 1.15,
        3.55,
        0xa35a43,
        open ? green : 0x2f3f3c,
        open ? finish.metal : finish.glass,
      );
      if (open) {
        if (gate) {
          // Paired hinged leaves stand open inside, below a fixed transom.
          for (const y of [opening - 0.05, 3.45])
            box(x - half, x + half, y, y + 0.08, 0.05, 0.12, dark, finish.metal);
          const depth = 1.3;
          b.quad(
            f.at(x - half, 0.06, 0.19),
            f.at(x + half, 0.06, 0.19),
            f.at(x + half, 0.06, -depth),
            f.at(x - half, 0.06, -depth),
            0x8f8b82,
            finish.concrete,
          );
          box(x - half, x + half, opening, opening + 0.12, -depth, 0, green, finish.metal);
          for (const s of [-1, 1]) {
            const u = x + s * half,
              side = (p: number, q: number, low: number, high: number, d0: number, d1: number) =>
                box(
                  Math.min(u + s * p, u + s * q),
                  Math.max(u + s * p, u + s * q),
                  low,
                  high,
                  d0,
                  d1,
                  dark,
                  finish.metal,
                );
            box(
              Math.min(u, u + s * 0.12),
              Math.max(u, u + s * 0.12),
              0,
              opening,
              -depth,
              0,
              brick,
              finish.redBrick,
            );
            const end = -depth - half * 0.92;
            side(-0.06, 0, 0.12, 1.1, end, -depth);
            side(-0.06, 0, 2.66, 2.74, end, -depth);
            for (let j = 0; j <= 7; j++) {
              const d = end + ((-depth - end) * j) / 7;
              side(-0.045, -0.015, 1.1, 2.7, d - 0.02, d + 0.02);
            }
          }
        } else
          for (let y = 0.18; y < 3.5; y += 0.17)
            face(x - half, x + half, y, y + 0.022, 0.056, dark);
        for (const s of [-1, 1])
          box(x + s * half - 0.06, x + s * half + 0.06, 0, 3.55, 0.03, 0.15, steel, finish.metal);
      } else {
        for (const t of [-0.5, 0, 0.5])
          face(x + t * half - 0.035, x + t * half + 0.035, 1.15, head - 0.12, 0.07, green);
        for (const y of [1.95, 2.75, 3.52]) face(x - half, x + half, y, y + 0.06, 0.07, green);
        box(x - half - 0.12, x + half + 0.12, 0.98, 1.17, 0, 0.28, stone, finish.litTrim);
      }
      if (gate) label(b, f, x, 5.3, 6.35, Math.min(2.1, half + 0.42), panel);
      if (plain) continue;
      if (!gate)
        for (const s of [-1, 1]) {
          const u = x + s * half * 0.52,
            w = half * 0.38;
          box(u - w - 0.08, u + w + 0.08, 5.75, 5.93, 0, 0.2, stone, finish.litTrim);
          face(u - w, u + w, 5.93, 8.2, 0.05, 0x33423f, finish.glass);
          face(u - 0.03, u + 0.03, 5.93, 8.2, 0.065, green);
          face(u - w, u + w, 7.05, 7.12, 0.065, green);
          box(u - w - 0.12, u + w + 0.12, 8.2, 8.48, 0, 0.16, stone, finish.litTrim);
        }
      // Stucco panel with a set-in lozenge.
      box(x - half, x + half, top - 1.0, top - 0.32, 0, 0.1, stucco, finish.concrete);
      const q = (u: number, y: number) => f.at(x + u, top - 0.66 + y, 0.12);
      b.quad(q(0, -0.26), q(0.52, 0), q(0, 0.26), q(-0.52, 0), 0x3f6a59);
    }
    if (length > 80 && !plain) {
      const u = length * 0.62;
      box(u - 7, u + 7, top - 1.2, top + 0.85, -0.3, 0.33, brick, finish.redBrick);
      box(u - 7.15, u + 7.15, top + 0.85, top + 1.12, -0.35, 0.45, stone, finish.litTrim);
      label(b, f, u, top - 0.98, top + 0.62, 6.5, first, 0.35);
      for (const t of [0.12, 0.88]) label(b, f, length * t, 5.35, 6.2, 1.8, first + 6);
    }
  }
  function label(
    b: Batch,
    f: Face,
    x: number,
    low: number,
    high: number,
    half: number,
    panel: number,
    d = 0.32,
  ) {
    f.box(
      x - half - 0.07,
      x + half + 0.07,
      low - 0.07,
      high + 0.07,
      0,
      d - 0.02,
      dark,
      finish.metal,
    );
    f.face(x - half, x + half, low, high, d, 0xffffff, 14);
    panelUV(b, panel);
  }

  // Brick court behind the Van Ness statues, closed by iron pickets.
  function court(b: Batch, f: Face) {
    b.cap(
      [
        [
          [-174.9, -1641.3],
          [-174.9, -1606.3],
          [-221.5, -1606.3],
          [-221.5, -1614.2],
          [-202.2, -1614.2],
        ],
      ],
      0.08,
      0x9a6a55,
      finish.pavers,
    );
    // Van Ness Street. B slides between its piers, K rolls overhead.
    const gate = f.length - 12.4,
      k = f.length - 3;
    function fence(l: number, r: number, d: number) {
      for (let u = l + 0.08; u < r; u += 0.16)
        f.box(u - 0.011, u + 0.011, 0.1, 2.5, d - 0.011, d + 0.011, dark, finish.metal);
      for (const y of [0.18, 1.3, 2.42])
        f.box(l, r, y, y + 0.05, d - 0.02, d + 0.03, dark, finish.metal);
    }
    fence(0, gate - 3, 0);
    fence(gate - 3, gate + 3, -0.12);
    fence(gate + 3, k - 2.5, 0);
    for (const u of [gate - 2.56, gate, gate + 2.56])
      f.box(u - 0.045, u + 0.045, 0.08, 2.55, -0.17, -0.05, steel, finish.metal);
    f.box(k - 2.5, k + 2.5, 0, 3.35, -0.2, 0, green, finish.metal);
    for (let y = 0.18; y < 3.35; y += 0.18) f.face(k - 2.1, k + 2.1, y, y + 0.022, 0.01, dark);
    f.box(k - 2.5, k + 2.5, 3.35, 4.6, -0.2, 0.2, green, finish.metal);
    label(b, f, k, 3.5, 4.45, 1.9, gateK, 0.24);
    for (const u of [0.45, 7.5, 15, gate - 3, gate + 3, k - 2.5, k + 2.5]) {
      f.box(u - 0.42, u + 0.42, 0, 3.1, -0.42, 0.42, brick, finish.redBrick);
      f.box(u - 0.5, u + 0.5, 3.1, 3.35, -0.5, 0.5, stone, finish.litTrim);
    }
    f.box(gate - 3, gate + 3, 3.35, 4.6, -0.2, 0.2, green, finish.metal);
    label(b, f, gate, 3.5, 4.45, 2.2, first + 2, 0.24);
  }

  // Lansdowne Street back of the left-field wall. The wall rises 11.33 m
  // and the seats project over the sidewalk on steel brackets.
  function monster(b: Batch, f: Face) {
    const { box, face, at, length } = f;
    face(0, length, -0.3, 11.33, 0.03, green, finish.metal);
    face(0, length, -0.3, 4.3, 0.06, 0x7e4636, finish.redBrick);
    box(0, length, 4.3, 4.55, 0, 0.22, 0x9b9486, finish.concrete);
    const n = Math.round(length / 5.4),
      w = length / n;
    for (let i = 0; i <= n; i++) {
      const u = Math.max(0.3, Math.min(length - 0.3, i * w));
      box(u - 0.24, u + 0.24, 0, 11.33, 0, 0.32, i % 2 ? steel : dark, finish.metal);
      for (const s of [-0.09, 0.09])
        b.quad(
          at(u + s, 8.2, 0.3),
          at(u + s, 8.45, 0.3),
          at(u + s, 10.62, 2.05),
          at(u + s, 10.4, 2.05),
          dark,
          finish.metal,
        );
      if (i === n) continue;
      const x = u + w / 2;
      if (i % 3 === 1) {
        face(x - 1.7, x + 1.7, 0.02, 3.4, 0.08, 0x31594a, finish.metal);
        for (let y = 0.3; y < 3.4; y += 0.3) face(x - 1.7, x + 1.7, y, y + 0.03, 0.09, dark);
        box(x - 1.85, x + 1.85, 3.4, 3.62, 0, 0.2, 0x9b9486, finish.concrete);
      }
      for (let y = 5.1; y < 10; y += 1.55) face(u + 0.24, u + w - 0.24, y, y + 0.09, 0.05, dark);
    }
    box(0, length, 10.6, 10.95, -1, 2.15, steel, finish.metal);
    face(0, length, 10.95, 12.05, 2.12, green, finish.metal);
    b.quad(
      at(length, 10.95, 2.1),
      at(0, 10.95, 2.1),
      at(0, 12.05, 2.1),
      at(length, 12.05, 2.1),
      green,
      finish.metal,
    );
    box(0, length, 12.05, 12.13, 2.05, 2.2, 0xb9beb5, finish.metal);
    // Two rows of seat backs show over the parapet. Side screens close the ends.
    for (let r = 0; r < 2; r++)
      box(0.4, length - 0.4, 11 + r * 0.55, 12.1 + r * 0.5, 0.9 - r, 1 - r, 0x2f6750, finish.metal);
    for (const u of [0, length - 0.1])
      box(u, u + 0.1, 10.95, 12.6, -0.6, 2.12, green, finish.metal);
  }
  function bleachers(b: Batch, f: Face, wide: boolean) {
    const { box, face, length } = f;
    // The bar opens near the south end, below the stands.
    const from = wide ? length - 14.6 : length;
    face(0, from, -0.3, 7.7, 0.03, brick, finish.redBrick);
    if (wide) face(from, length, 4.3, 7.7, 0.03, brick, finish.redBrick);
    box(0, length, 7.5, 7.75, 0, 0.28, stone, finish.litTrim);
    face(0, length, 7.75, 10.1, 0.02, green, finish.metal);
    box(0, length, 10.05, 10.2, -0.1, 0.12, steel, finish.metal);
    box(0, length, 4.35, 4.6, 0, 0.18, stone, finish.litTrim);
    const n = Math.round(length / 5.3),
      w = length / n;
    for (let i = 0; i <= n; i++) {
      const u = Math.max(0.4, Math.min(length - 0.4, i * w));
      if (u < from) box(u - 0.4, u + 0.4, 0, 7.5, 0, 0.24, brick, finish.redBrick);
      const x = u + w / 2;
      if (i === n || x + 2 > from) continue;
      segmental(
        b,
        f,
        x,
        1.6,
        0.02,
        3.1,
        0xa35a43,
        i % 2 ? green : 0x31403d,
        i % 2 ? finish.metal : finish.glass,
      );
      face(x - 1.3, x + 1.3, 5.2, 6.9, 0.05, 0x31403d, finish.glass);
      for (const t of [-0.45, 0.45]) face(x + t - 0.03, x + t + 0.03, 5.2, 6.9, 0.065, green);
    }
    if (!wide) return;
    b.quad(
      f.at(from, 0, 0.32),
      f.at(length, 0, 0.32),
      f.at(length, 0.02, 0.32),
      f.at(from, 0.02, 0.32),
      stone,
    );
    // The bar front stands proud of the brick so its rooms have some depth.
    const front = frame(b, at(f, from, 0.3), at(f, length, 0.3));
    venueFront(b, front, 0, front.length, 4.3, bar, true);
  }
  function at(f: Face, u: number, d = 0): Point {
    const [x, , z] = f.at(u, 0, d);
    return [x, -z];
  }
  function slidingGate(b: Batch, f: Face, x: number, half: number) {
    segmental(b, f, x, half, 0.02, 3.3, 0xa35a43, green);
    f.box(x - half, x + half, 0, 0.055, 0, 0.18, stone, finish.granite);
    for (const y of [0.18, 1.05, 2.78])
      f.box(x - half, x + half, y, y + 0.075, 0.05, 0.12, dark, finish.metal);
    for (let i = 0; i <= 12; i++) {
      const u = x - half + (2 * half * i) / 12;
      f.box(u - 0.022, u + 0.022, 0.18, 2.78, 0.05, 0.09, dark, finish.metal);
    }
    f.box(x - half - 0.07, x + half + 0.07, 2.87, 3.04, 0.05, 0.2, steel, finish.metal);
  }
  function endWall(b: Batch, f: Face) {
    const { box, face, length } = f;
    face(0, length, -0.3, 9.4, 0.03, brick, finish.redBrick);
    box(0, length, 9.2, 9.5, 0, 0.3, stone, finish.litTrim);
    face(0, length, 9.5, 13.1, 0.02, green, finish.metal);
    // Gate E projects 1.8 m along this wall from the Lansdowne corner.
    slidingGate(b, f, 1.8, 1.45);
    label(b, f, 1.8, 4.75, 5.6, 1.45, first + 5);
    const w = (length - 3.6) / 2;
    for (let i = 0; i < 2; i++) segmental(b, f, 3.6 + (i + 0.5) * w, 2, 0.02, 3.3, 0xa35a43, green);
  }
}

// Seven mapped masts. Their height and lamp count are inferred.
function tower(b: Batch, [x, z]: Point) {
  const top = 41,
    r = 0.75;
  const dx = mound[0] - x,
    dz = mound[1] - z,
    q = Math.hypot(dx, dz);
  // Axis along the lamp bank, whose front faces the field.
  const ax = -dz / q,
    az = dx / q;
  const f = frame(b, [x, z], [x + ax, z + az]);
  const legs = [
    [-r, -r],
    [r, -r],
    [r, r],
    [-r, r],
  ];
  for (const [u, d] of legs)
    f.box(u - 0.1, u + 0.1, 0, top, d - 0.1, d + 0.1, 0x8d9a94, finish.metal);
  for (let y = 12; y < top - 2; y += 3) {
    for (const d of [-r, r]) {
      f.box(-r, r, y, y + 0.09, d - 0.04, d + 0.04, 0x8d9a94, finish.metal);
      b.quad(
        f.at(-r, y, d),
        f.at(-r + 0.12, y, d),
        f.at(r, y + 3, d),
        f.at(r - 0.12, y + 3, d),
        0x8d9a94,
        finish.metal,
      );
      b.quad(
        f.at(r, y + 3, d),
        f.at(-r + 0.12, y, d),
        f.at(-r, y, d),
        f.at(r - 0.12, y + 3, d),
        0x8d9a94,
        finish.metal,
      );
    }
  }
  const front = f.at(0, 0, 1);
  const s = Math.sign((front[0] - x) * dx + (-front[2] - z) * dz);
  for (let row = 0; row < 6; row++) {
    const y = top - 1 + row * 1.15;
    f.box(-5, 5, y, y + 0.12, -0.08, 0.08, steel, finish.metal);
    for (let k = 0; k < 9; k++) {
      const u = -4.6 + k * 1.15;
      f.box(
        u - 0.36,
        u + 0.36,
        y + 0.14,
        y + 0.86,
        Math.min(0, s * 0.35),
        Math.max(0, s * 0.35),
        0xaeb6b2,
        finish.metal,
      );
      f.box(
        u - 0.3,
        u + 0.3,
        y + 0.2,
        y + 0.8,
        Math.min(s * 0.35, s * 0.38),
        Math.max(s * 0.35, s * 0.38),
        0xeef2ea,
        finish.lens,
      );
    }
  }
  for (const u of [-3, 3])
    f.box(u - 0.09, u + 0.09, top - 1.2, top + 6, -0.1, 0.1, steel, finish.metal);
}
