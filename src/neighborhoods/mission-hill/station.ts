import { grade, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { tube } from "../../interiors/solids.ts";
import { finish, frame, type Batch } from "../../render/geometry.ts";
import { panelUV } from "../../render/signs.ts";
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };

const site = landmarks.station;

// The City roof includes the canopy. Measure from its eastern street corner
// towards Brigham Circle, with negative depth away from Tremont.
const east = site.origin as Point,
  west = site.end as Point;
const span = Math.hypot(west[0] - east[0], west[1] - east[1]),
  dx = (west[0] - east[0]) / span,
  dz = (west[1] - east[1]) / span;
const at = (u: number, d: number): Point => [east[0] + dx * u + dz * d, east[1] + dz * u - dx * d];
const { islands, setback, store, storeStart, storeEnd, apronFront, apronBack, soffit, back } = site;
const white = 0xeeeae1,
  yellow = 0xffbd10,
  red = 0xc5251b,
  steel = 0x555859,
  black = 0x202125;
const signU = span + site.signOffset[0],
  signD = site.signOffset[1];
const limit = span + site.extension;
const apron = [at(0, apronFront), at(limit, apronFront), at(limit, apronBack), at(0, apronBack)];

function island(batch: Batch, u: number, soffit: number) {
  const center = at(u, setback);
  const level = grade(...center);
  const { box } = frame(batch, center, at(u + 1, setback), false, level);
  box(-1.98, 1.98, -0.12, 0.13, -0.63, 0.63, 0xa6a299, finish.concrete);
  box(-0.28, 0.28, 0.13, soffit - level, -0.26, 0.26, white, finish.metal);
  for (const side of [-1, 1]) {
    const x = side * 1.58;
    box(x - 0.09, x + 0.09, 0.13, 1.05, -0.09, 0.09, yellow, finish.metal);
    // Both dispensers face the driving aisles. Positive depth faces away from the column.
    const pump = frame(
      batch,
      at(u + side * 0.84, setback),
      at(u + side * 0.84, setback - side),
      false,
      level,
    );
    pump.box(-0.5, 0.5, 0.13, 2.11, -0.37, 0.27, white, finish.metal);
    pump.box(-0.53, 0.53, 0.13, 0.29, -0.4, 0.3, black, finish.rubber);
    pump.box(-0.5, 0.5, 0.29, 0.84, 0.27, 0.3, red, finish.enamel);
    pump.box(-0.51, 0.51, 0.84, 1.94, 0.27, 0.32, black, finish.metal);
    pump.box(-0.55, 0.55, 1.94, 2.16, -0.4, 0.34, yellow, finish.metal);
    pump.face(-0.33, 0.17, 1.27, 1.75, 0.33, 0xafc8c9, finish.display);
    pump.face(0.22, 0.41, 1.35, 1.59, 0.33, steel, finish.chrome);
    for (const v of [-0.25, 0, 0.25])
      pump.face(v - 0.08, v + 0.08, 0.95, 1.07, 0.33, yellow, finish.enamel);
    for (const s of [-1, 1]) {
      tube(
        batch,
        [
          pump.at(0.47 * s, 2, 0.1),
          pump.at(0.69 * s, 1.82, 0.13),
          pump.at(0.79 * s, 0.56, 0.13),
          pump.at(0.74 * s, 0.35, 0.15),
          pump.at(0.62 * s, 0.32, 0.18),
          pump.at(0.56 * s, 0.54, 0.2),
          pump.at(0.54 * s, 1.18, 0.21),
        ],
        0.029,
        { color: black, surface: finish.rubber },
        5,
      );
      pump.box(0.54 * s - 0.05, 0.54 * s + 0.05, 1.14, 1.45, 0.12, 0.23, red, finish.enamel);
    }
  }
}

export function fuelStation(panel: number): Landmark {
  const anchor = at(span / 2, setback);
  return {
    ...site.identity,
    anchor,
    supportBounds: apron,
    walkways: [[apron]],
    inlays: [[apron]],
    support(x, z) {
      const u = (x - east[0]) * dx + (z - east[1]) * dz,
        d = (x - east[0]) * dz - (z - east[1]) * dx;
      if (u < 0 || u > limit || d > apronFront || d < apronBack) return;
      if (d < store + 0.14 && u >= storeStart && u <= storeEnd) return null;
      if (Math.abs(d - setback) < 0.76 && islands.some((i) => Math.abs(u - i) < 2.1)) return null;
      if (Math.abs(u - signU) < 0.37 && Math.abs(d - signD) < 0.86) return null;
      return 0;
    },
    asset(batch) {
      const level = grade(...anchor);
      const { box, face, room } = frame(batch, east, west, false, level);

      box(0, span, soffit, 4.64, back, 0, white, finish.metal);
      box(0, span, 4.64, 4.76, back, 0, red, finish.enamel);
      box(0, span, 4.76, 5, back, 0, yellow, finish.enamel);
      for (const u of islands) {
        island(batch, u, level + soffit);
        for (const x of [u - 2.9, u + 2.9])
          for (const d of [-2, -8])
            box(
              x - 0.36,
              x + 0.36,
              soffit - 0.035,
              soffit,
              d - 0.22,
              d + 0.22,
              0xfff5ce,
              finish.illuminated,
            );
      }
      box(storeStart, storeEnd, -0.35, soffit, back, store, 0xcbb49c, finish.stone);
      for (let i = 0; i < (storeEnd - storeStart) / 2; i++) {
        const u = storeStart + 2 * i;
        const base = i === site.doorBay ? 0.08 : 0.7;
        room(u + 0.1, u + 1.9, base, 3, store + 0.01, 0x526769, i, "lit");
        box(u + 0.04, u + 0.13, base, 3, store, store + 0.09, steel, finish.metal);
        box(u + 0.1, u + 1.9, 2.56, 2.63, store, store + 0.09, steel, finish.metal);
        if (i === site.doorBay)
          box(u + 1.53, u + 1.59, 1.05, 1.58, store, store + 0.19, white, finish.chrome);
      }
      box(storeStart, storeEnd, 3, 4.1, store, store + 0.32, white, finish.metal);
      box(storeStart, storeEnd, 3, 3.13, store + 0.32, store + 0.34, red, finish.metal);
      face(11.5, 18.5, 3.17, 4.04, store + 0.35, white, 14);
      panelUV(batch, panel);
      // Double-sided roadside sign, viewed along Tremont in either direction.
      const sign = at(signU, signD);
      const signLevel = grade(...sign);
      const post = frame(batch, sign, at(signU, signD + 1), false, signLevel);
      post.box(-0.71, 0.71, -0.08, 2.72, -0.16, 0.16, white, finish.metal);
      post.box(-1.03, 1.03, 2.72, 5.34, -0.23, 0.23, white, finish.metal);
      for (const side of [-1, 1]) {
        const p = frame(batch, sign, at(signU, signD + side), false, signLevel);
        p.face(-0.94, 0.94, 4.42, 5.23, 0.24, yellow, 14);
        panelUV(batch, panel + 1);
        p.face(-0.94, 0.94, 2.83, 3.22, 0.24, white, 14);
        panelUV(batch, panel);
        for (const [i, y] of [3.88, 3.34].entries()) {
          p.face(-0.93, 0.93, y, y + 0.42, 0.24, white, 14);
          panelUV(batch, panel + 2 + i);
        }
      }
    },
  };
}
