import { hall, hallLevel } from "../../buildings/hall.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import type { Point, Site } from "../../generation/geography.ts";
import { finish, frame } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";

const at = (u: number, d: number): Point => [
  600 + 0.15132 * u + 0.98848 * d,
  -1150 - 0.98848 * u + 0.15132 * d,
];
const sites: Site[] = [];
function place(kind: string, u: number, d: number, angle = 0, radius = 0) {
  const [x, z] = at(u, d);
  sites.push({ kind, x, z, angle, radius });
}
const axis = Math.atan2(-0.98848, 0.15132);
for (const s of [-1, 1]) {
  for (const d of [40, 72]) {
    place("border", 160 + s * 24, d, axis + Math.PI / 2, 5);
    place("border", 160 + s * 16, d < 56 ? 28 : 81, axis, 6);
  }
  place("border", 160 + s * 10, 27, axis, 4);
  for (const u of [13, 16, 19]) {
    place("bench", 160 + s * u, 48.8, -axis - Math.PI / 2);
    place("bench", 160 + s * u, 63.2, -axis + Math.PI / 2);
  }
  for (const d of [36, 76]) place("planter", 160 + s * 7, d);
}

// Low flowering strip below the Huntington Avenue sign.
const [signX, signZ] = at(160, 25.05);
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
  anchor: at(160, 56),
  sites,
  replace: ["quad-dodge", "quad-richards", "quad-ell"],
  support(x, z) {
    const u = 0.15132 * (x - 600) - 0.98848 * (z + 1150),
      d = 0.98848 * (x - 600) + 0.15132 * (z + 1150);
    if (Math.abs(u - 160) < 5.7 && d > 24.58 && d < 26.53) return null;
    const front = hallLevel(u - 160, 88 - d);
    if (front !== undefined) return front;
    return hallLevel(d - 56, 31 - Math.abs(u - 160));
  },
  asset(b, { lots, anchor }) {
    for (const lot of lots) hall(b, lot, anchor, lot.id === "quad-ell" ? 11 : undefined);
    const edge = frame(b, at(154.3, 26), at(165.7, 26));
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
    const p = (i: number) =>
      at(160 + 13 * Math.cos((i * Math.PI) / 48), 56 + 13 * Math.sin((i * Math.PI) / 48));
    for (let i = 0; i < 96; i++) {
      const rim = frame(b, p(i), p(i + 1));
      rim.box(0, rim.length, -0.035, 0.09, -0.06, 0.15, cap, finish.granite);
    }
  },
};

// Two further campus wings use the same entrance and stair module.
export const campusWings: Landmark = {
  id: "campus-wings",
  name: "Campus halls",
  anchor: at(270, 64),
  replace: ["quad-west", "quad-south"],
  asset(b, { lots, anchor }) {
    for (const lot of lots) hall(b, lot, anchor);
  },
  support(x, z) {
    const u = 0.15132 * (x - 600) - 0.98848 * (z + 1150),
      d = 0.98848 * (x - 600) + 0.15132 * (z + 1150);
    const west = hallLevel(u - 273, d - 57);
    return west === undefined ? hallLevel(u - 267.5, 76 - d) : west;
  },
};
