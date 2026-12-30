import { pitchedRoof } from "../../buildings/roof.ts";
import { venueFront } from "../../buildings/venue.ts";
import { grade, type Point } from "../../generation/geography.ts";
import type { Landmark } from "../../generation/neighborhood.ts";
import { finish, frame } from "../../render/geometry.ts";
import roofs from "../../../data/mission-hill/roofs.json" with { type: "json" };
import landmarks from "../../../data/mission-hill/landmarks.json" with { type: "json" };

const site = landmarks.tavern;

export const [tavernId] = site.identity.replace;
const front = site.origin as Point,
  end = site.end as Point;
const { eave, depth, wingWidth, wingDepth } = site;
const datum = grade(...front);
const span = Math.hypot(end[0] - front[0], end[1] - front[1]);
const dx = (end[0] - front[0]) / span,
  dz = (end[1] - front[1]) / span;
const surveys: Record<string, { form: string; sections?: { form: string; height: number }[] }> =
  roofs;
function measuredHeight(form: string) {
  const section = surveys[tavernId]?.sections?.find((part) => part.form === form);
  if (!section) throw new Error(`Missing ${form} section for ${tavernId}`);
  return section.height;
}
const ridge = measuredHeight("hip"),
  shopHeight = measuredHeight("flat");
const trim = 0xe8e5da,
  wall = 0xb3b7a0,
  slate = 0x514e4d,
  navy = 0x253544;

// City section 382019 is a single-storey addition on the left of the
// assessed house. Its front continues the same building line for 7.3 m.
export function tavern(panel: number): Landmark {
  return {
    ...site.identity,
    anchor: front,
    support(x, z) {
      const u = (x - front[0]) * dx + (z - front[1]) * dz;
      const d = (z - front[1]) * dx - (x - front[0]) * dz;
      if (u >= -wingWidth && u <= 0 && d >= 0 && d <= wingDepth) return null;
    },
    asset(batch) {
      const f = frame(batch, front, end, false, datum);
      const { box, room, at, length } = f;

      box(-wingWidth, 0, -1, shopHeight, -wingDepth, -0.02, 0x994f3c, finish.redBrick);
      box(0, length, -1, 0.04, -depth, 0.03, 0x69615c, finish.granite);
      box(0, length, 0.04, shopHeight, -depth, -0.84, navy, finish.paintedWood);
      box(0, 7.1, -1, shopHeight, -15.45, -10.98, 0x8a6754, finish.brick);
      box(0, length, shopHeight, eave, -depth, -0.05, wall, finish.vinyl);
      pitchedRoof(
        batch,
        f,
        tavernId,
        "H",
        { width: length, front: 0, back: -depth, eave, rise: ridge - eave },
        { slate, trim, wall, siding: finish.vinyl, accent: navy },
      );
      function windows({ box, room }: typeof f, centers: number[]) {
        for (const [i, x] of centers.entries()) {
          for (const y of [4.5, 7.14]) {
            box(x - 0.65, x + 0.65, y - 0.1, y + 1.68, -0.07, 0.045, trim, finish.paintedWood);
            room(x - 0.55, x + 0.55, y, y + 1.55, 0.05, 0x788183, i + Math.round(y) * 7, "home");
            box(x - 0.55, x + 0.55, y + 0.73, y + 0.8, 0.05, 0.09, trim, finish.wood);
            box(x - 0.72, x + 0.72, y - 0.12, y - 0.04, -0.02, 0.16, trim, finish.wood);
          }
        }
      }
      windows(f, site.frontWindows);
      const side = frame(batch, end, [end[0] - depth * dz, end[1] + depth * dx], false, datum);
      windows(side, site.sideWindows);
      side.box(0, depth, 3.88, 4.11, -0.1, 0.13, trim, finish.wood);
      side.box(0, depth, 0.1, 0.62, -0.12, 0.04, 0x75706a, finish.granite);
      for (const x of site.shopWindows) {
        side.room(x - 1, x + 1, 0.85, 3.15, 0.02, 0x575f65, Math.floor(x), "lit");
        for (const u of [x - 1, x, x + 1])
          side.box(u - 0.055, u + 0.055, 0.77, 3.22, -0.01, 0.09, navy, finish.metal);
        side.box(x - 1.08, x + 1.08, 0.73, 0.86, -0.01, 0.18, trim, finish.granite);
      }
      for (const x of [0, length - 0.15]) box(x, x + 0.15, 4, eave, -0.09, 0.04, trim, finish.wood);
      venueFront(
        batch,
        f,
        0,
        site.split,
        shopHeight,
        { front: "pub", paint: navy, panel, at: [front] },
        true,
        undefined,
        site.doors[0],
      );
      venueFront(
        batch,
        f,
        site.split,
        length,
        shopHeight,
        { front: "pub", paint: 0x25393b, panel: panel + 1, at: [end] },
        true,
        undefined,
        site.doors[1],
      );
      // Low brick shop with a shingled skirt, ribbon windows and central door.
      batch.quad(
        at(-site.skirtWidth, 2.98, 0.54),
        at(0, 2.98, 0.54),
        at(0, 4.06, 0.04),
        at(-site.skirtWidth, 4.06, 0.04),
        slate,
        finish.shingle,
      );
      box(-site.skirtWidth, 0, 2.91, 3, -0.02, 0.56, 0x302e2d, finish.metal);
      for (const x of [-6.85, -2.95]) {
        room(x, x + 2.52, 1.14, 2.9, 0.01, 0x544d45, 41, "lit");
        for (const u of [x, x + 1.26, x + 2.52])
          box(u - 0.04, u + 0.04, 1.12, 2.93, 0, 0.09, 0x272729, finish.metal);
        box(x - 0.07, x + 2.59, 1.05, 1.14, 0, 0.18, 0x958981, finish.granite);
      }
      box(-4.29, -3.01, 0, 2.93, -0.02, 0.08, 0x232426, finish.metal);
      room(-4.16, -3.14, 0.3, 2.69, 0.09, 0x63534b, 22, "lit");
      box(-3.28, -3.24, 0.93, 1.44, 0.09, 0.19, trim, finish.chrome);
    },
  };
}
