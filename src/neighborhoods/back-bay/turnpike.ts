import roads from "../../../data/back-bay/highways.json" with { type: "json" };
import cuts from "../../../data/back-bay/cuts.json" with { type: "json" };
import { highway } from "../../streets/highway.ts";
import { gauge, rail } from "../../streets/lightRail.ts";
import clip from "../../generation/clip.ts";
import { surfaceTest, type Point, type Site } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";

const limestone = 0xdbcdb6,
  steel = 0x46494a;
const sites: Site[] = [];
for (const x of [-77.45, -58.3]) {
  for (const z of [-789, -814, -839, -852, -887, -914, -936])
    sites.push({ kind: "globe", x, z, radius: 0, twin: true });
}
for (const x of [-146, -124, -102, -87])
  for (const z of [-941.3, -963.4]) sites.push({ kind: "globe", x, z, radius: 0, twin: true });

// Both towers sit on the deck. The podium and narrow vertical fins follow
// the surveyed outline around the curved nose facing Dalton Street.
const lyrik: Landmark = {
  id: "lyrik",
  name: "Lyrik Back Bay",
  anchor: [-113, -994],
  viewDistance: 700,
  replace: ["osm-1312517993", "osm-1281054618"],
  sites,
  crosswalks: [
    [
      [-75, -758],
      [-59, -758],
    ],
    [
      [-76, -773],
      [-59.2, -773],
    ],
    [
      [-56, -769],
      [-56, -758],
    ],
    [
      [-76.6, -858],
      [-59.4, -858],
    ],
    [
      [-76.6, -874],
      [-59.4, -874],
    ],
    [
      [-56, -872],
      [-56, -860],
    ],
    [
      [-76, -939],
      [-59, -939],
    ],
    [
      [-75, -966],
      [-59, -966],
    ],
    [
      [-79, -962],
      [-79, -942],
    ],
    [
      [-56, -962],
      [-56, -942],
    ],
  ],
  asset(batch, { lots }) {
    for (const { ring, top } of lots) {
      const office = top > 60;
      const floors = office ? 20 : 13,
        podium = office ? 9.2 : 8;
      batch.cap([ring], top, 0x797d7c, finish.concrete);
      for (let i = 0; i < ring.length; i++) {
        const { box, face, length } = frame(batch, ring[i], ring[(i + 1) % ring.length]);
        const n = Math.max(1, Math.round(length / (office ? 2.02 : 2.85)));
        const span = length / n;
        face(0, length, 0, podium, 0, 0x293944, finish.glass);
        face(0, length, podium, top, 0, office ? 0x384e61 : 0x40556a, finish.curtain);
        for (let j = 0; j < n; j++) {
          const u = j * span;
          box(u - 0.065, u + 0.065, 0, podium, -0.08, 0.15, steel, finish.metal);
          if (j % 3 === 0)
            box(u - 0.23, u + 0.23, 0, podium, -0.14, 0.52, limestone, finish.litStone);
          if (office || j % 2 === 0)
            box(u - 0.095, u + 0.095, podium, top, -0.08, 0.32, 0xe5ded0, finish.metal);
          else face(u - 0.05, u + 0.05, podium, top, 0.05, steel, finish.metal);
        }
        box(0, length, 0, 0.28, -0.1, 0.21, 0x706558, finish.granite);
        box(0, length, 5.92, 6.45, -0.14, 0.89, limestone, finish.litStone);
        box(0, length, podium - 0.42, podium, -0.1, 0.48, limestone, finish.litStone);
        for (let j = 1; j < floors; j++) {
          const y = podium + ((top - podium) * j) / floors;
          face(
            0,
            length,
            y - (office ? 0.19 : 0.37),
            y,
            0.1,
            office ? 0xc4c1b7 : 0xabb4b3,
            finish.metal,
          );
        }
        box(
          0,
          length,
          top - (office ? 2.3 : 0.66),
          top + 0.09,
          -0.04,
          0.38,
          limestone,
          finish.metal,
        );
      }
    }
  },
};

// The bridge deck is the ordinary sidewalk and road surface. Excavate only
// the exposed wedges. The same outline controls retaining walls and walking.
function opening(
  id: string,
  anchor: Point,
  ring: Point[],
  axisPath: Point[] = [
    [-43, -765],
    [-101.5, -938],
  ],
  lanes = 8,
  tracks: number[] = [],
  name = "Turnpike cut",
): Landmark {
  const inside = surfaceTest([[ring]]);
  return {
    id,
    name,
    // Emit along the open rim only. Both sides share the recessed road's energy.
    traffic: lanes
      ? ring.map((a, i) => ({ a, b: ring[(i + 1) % ring.length], lanes: lanes * 0.24 }))
      : undefined,
    anchor,
    viewDistance: 440,
    excavation: [ring],
    support: (x, z) => (inside(x, z) ? null : undefined),
    asset(batch) {
      batch.cap([ring], -7.6, lanes ? 0x373737 : 0xb8aaa0, lanes ? finish.road : finish.ballast);
      // Clip the sunken carriageway markings to the visible parts of the cut.
      let distance = 0;
      for (let index = 1; index < axisPath.length; index++) {
        const axis = frame(batch, axisPath[index - 1], axisPath[index]);
        const offset = (u: number, d: number): Point => {
          const [x, , z] = axis.at(u, 0, d);
          return [x, -z];
        };
        for (const d of tracks) {
          const level = (u: number, y: number, e: number) => axis.at(u, y - 7.6, e);
          // Fit whole panels to each leg so the rails meet at a bend. The
          // retaining walls trim both ends.
          const panels = Math.max(1, Math.round(axis.length / 6)),
            step = axis.length / panels;
          for (let i = 0; i < panels; i++) {
            const u = i * step;
            if (!inside(...offset(u, d)) || !inside(...offset(u + step, d))) continue;
            for (const side of [-1, 1])
              rail(batch, level, u, u + step, d + (side * gauge) / 2, -0.16);
            for (let k = 0.2; k < step - 0.2; k += 0.67)
              axis.box(
                u + k,
                u + k + 0.21,
                -7.6,
                -7.51,
                d - 1.32,
                d + 1.32,
                0x695045,
                finish.timber,
              );
          }
        }
        if (!lanes) {
          distance += axis.length;
          continue;
        }
        // Carry the median only across exposed pavement.
        const median = [
          offset(0, -0.32),
          offset(axis.length, -0.32),
          offset(axis.length, 0.32),
          offset(0, 0.32),
        ];
        for (const patch of clip.intersection([ring], [median])) {
          batch.cap(patch, -6.65, 0xa89f93, finish.concrete);
          const edge = patch[0];
          for (let j = 1; j < edge.length; j++) {
            const wall = frame(batch, edge[j - 1], edge[j]);
            wall.face(0, wall.length, -7.62, -6.65, 0, 0x837c71, finish.concrete);
          }
        }
        for (const side of [-1, 1]) {
          for (let i = 0; i <= lanes / 2; i++) {
            const d = side * (1.1 + i * (lanes === 6 ? 4 : 3.65));
            const solid = i === 0 || i === lanes / 2;
            const bands: Point[][][] = [];
            for (let u = solid ? 0 : -(distance % 12); u < axis.length; u += 12) {
              const end = solid ? axis.length : u + 3.3;
              bands.push([
                [offset(u, d), offset(u, d + 0.16), offset(end, d + 0.16), offset(end, d)],
              ]);
              if (solid) break;
            }
            for (const stripe of clip.intersection([ring], bands))
              batch.cap(stripe, -7.58, i ? 0xb9b5a7 : 0xca9239, finish.paint);
          }
        }
        distance += axis.length;
      }
      for (let i = 0; i < ring.length; i++) {
        const { box, face, length } = frame(batch, ring[i], ring[(i + 1) % ring.length]);
        const [x, z] = ring[i],
          [X, Z] = ring[(i + 1) % ring.length];
        const [a, b] = axisPath[0],
          [c, d] = axisPath[axisPath.length - 1];
        const across =
          Math.abs((X - x) * (c - a) + (Z - z) * (d - b)) < 0.6 * length * Math.hypot(c - a, d - b);
        if (across && length > 5) {
          face(0, length, -7.65, -1.1, 0, 0x1c1d1f);
          box(0, length, -1.1, 0, -0.18, 0.18, 0x837e75, finish.concrete);
          for (let u = 9; u < length - 1; u += 12)
            box(u - 0.46, u + 0.46, -7.62, -1.1, -0.47, 0.47, 0x716b61, finish.concrete);
        } else face(0, length, -7.65, 0, 0, 0x716b61, finish.concrete);
        box(0, length, -0.15, 0.24, -0.14, 0.14, 0xaba397, finish.granite);
        for (const y of [0.42, 0.78, 1.12])
          box(0, length, y, y + 0.065, -0.04, 0.04, 0xbab7aa, finish.metal);
        const n = Math.ceil(length / 2.75);
        for (let j = 0; j < n; j++) {
          const u = (length * j) / n;
          box(u - 0.04, u + 0.04, 0.23, 2.52, -0.058, 0.058, steel, finish.metal);
        }
        box(0, length, 2.49, 2.53, -0.035, 0.035, steel, finish.metal);
        // Thin mesh shares the fixed bridge batch, with heavier rails at eye level.
        for (let u = 0.15; u < length; u += 0.15) face(u, u + 0.009, 0.24, 2.5, 0, 0x373733);
        for (let y = 0.3; y < 2.5; y += 0.15) face(0, length, y, y + 0.009, 0.009, 0x373733);
      }
    },
  };
}
const openings = cuts.map(({ route, ring }, index) => {
  const spec = roads.trenches.find((t) => t.id === route)!;
  const railway = !spec.lanes;
  const center = ring.reduce<Point>(
    (p, [x, z]) => [p[0] + x / ring.length, p[1] + z / ring.length],
    [0, 0],
  );
  const cut = opening(
    route + "-" + index,
    center,
    ring as Point[],
    spec.axis as Point[],
    spec.lanes,
    spec.tracks,
    railway ? "Railway cut" : undefined,
  );
  return { cut, railway };
});
// The railway beyond the Turnpike lies outside Back Bay, so Lansdowne owns it.
export const railway = openings.filter((o) => o.railway).map((o) => o.cut);
export const turnpike = [
  lyrik,
  ...roads.corridors.map((spec) => highway({ ...spec, axis: spec.axis as Point[] })),
  ...openings.filter((o) => !o.railway).map((o) => o.cut),
  opening(
    "north-cut",
    [-94, -880],
    [
      [-80.4, -802],
      [-80.4, -921],
      [-85, -937.5],
      [-116, -937.5],
      [-102, -901],
      [-95, -848],
    ],
  ),
  opening(
    "south-cut",
    [-43, -817],
    [
      [-56, -805],
      [-56, -851],
      [-44, -855],
      [-15, -773],
      [-45, -773],
    ],
  ),
];
