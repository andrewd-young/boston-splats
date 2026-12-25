import { hall, hallLevel } from "../../buildings/hall.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import type { Point, Site } from "../../generation/geography.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import { corridor } from "../../streets/corridor.ts";
import survey from "../../../data/fenway/quad.json" with { type: "json" };

const ell = "N88150272";

// The surveyed lawn sets the frame. u runs along Huntington, d away from it.
const [cx, cz] = survey.center;
const at = (u: number, d: number): Point => [
  cx + 0.15132 * u + 0.98848 * d,
  cz - 0.98848 * u + 0.15132 * d,
];
const fronts = survey.fronts.map(([start, end]) =>
  corridor({ start: start as Point, end: end as Point, crossings: [] }),
);
const sites: Site[] = [];
function place(kind: string, u: number, d: number, angle = 0, radius = 0) {
  const [x, z] = at(u, d);
  sites.push({ kind, x, z, angle, radius });
}
const axis = Math.atan2(-0.98848, 0.15132);
// Beds and lamps stand inside the mapped lawns. The benches are surveyed.
for (const s of [-1, 1]) {
  place("border", s * 26, -18, axis + Math.PI / 2, 5);
  place("border", s * 14, -26.5, axis, 6);
  place("border", s * 14, 20, axis, 5);
  place("planter", s * 5.4, 21);
  for (const [u, d] of [
    [11, -14],
    [20, -10],
    [8.5, 14.5],
  ])
    place("globe", s * u, d);
}

// Low flowering strip below the Huntington Avenue sign.
const signAt = -28.5;
const [signX, signZ] = at(0, signAt - 0.95);
sites.push({
  kind: "border",
  x: signX,
  z: signZ,
  angle: axis,
  radius: 5.64,
  borderDepth: 0.86,
  level: 0,
});
export const quad: Landmark = {
  id: "krentzman",
  name: "Krentzman Quad",
  anchor: at(0, 0),
  sites,
  replace: ["N29944923", "N29942264", ell],
  support(x, z) {
    const u = 0.15132 * (x - cx) - 0.98848 * (z - cz),
      d = 0.98848 * (x - cx) + 0.15132 * (z - cz);
    if (Math.abs(u) < 5.7 && d > signAt - 1.42 && d < signAt + 0.53) return null;
    for (const { along, across, length } of fronts) {
      const level = hallLevel(along(x, z) - length / 2, across(x, z));
      if (level !== undefined) return level;
    }
  },
  asset(b, { lots, anchor }) {
    for (const lot of lots) hall(b, lot, anchor, lot.id === ell ? 11 : undefined);
    const edge = frame(b, at(-5.7, signAt), at(5.7, signAt));
    const cap = 0xd4c9b1;
    edge.box(0, 11.4, -0.1, 1.28, -0.42, 0.42, 0x883d30, finish.brick);
    edge.box(-0.05, 11.45, 1.28, 1.42, -0.53, 0.53, cap, finish.stone);
    for (const [left, panel] of [
      [0.1, 10],
      [6.12, 14],
    ]) {
      edge.face(left, left + 5.18, 0.68, 1.19, 0.44, 0xffffff, 14);
      panelUV(b, panel);
    }
    // Revolve a single stepped profile so each band owns its face.
    const bronze = 0x70502e,
      brass = 0xd5ad65;
    const profile = [
      [0, 0.46, bronze],
      [0.28, 0.46, bronze],
      [0.29, 0.478, brass],
      [0.325, 0.478, brass],
      [0.335, 0.46, bronze],
      [0.39, 0.46, bronze],
      [0.4, 0.485, brass],
      [0.425, 0.485, brass],
      [0.44, 0.46, bronze],
      [0.44, 0.42, bronze],
    ];
    const point = (i: number, [r, d]: number[]) =>
      edge.at(5.7 + r * Math.cos((i * Math.PI) / 24), 0.66 + r * Math.sin((i * Math.PI) / 24), d);
    for (let i = 0; i < 48; i++) {
      for (let j = 1; j < profile.length; j++) {
        const a = profile[j - 1],
          c = profile[j];
        b.quad(point(i, a), point(i, c), point(i + 1, c), point(i + 1, a), c[2], finish.metal);
      }
    }
    survey.oval.forEach(([x, z], i) => {
      const [u, v] = survey.oval[(i + 1) % survey.oval.length];
      const rim = frame(b, [x, z], [u, v]);
      rim.box(0, rim.length, -0.035, 0.09, -0.06, 0.15, cap, finish.granite);
    });
  },
};
