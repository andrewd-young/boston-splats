import type { FrontageStyle } from "../generation/neighborhood.ts";
import { Model } from "../render/model.ts";
import { garden } from "../vegetation/garden.ts";
import { random, type Wall } from "../generation/geography.ts";
import {
  run,
  stairHeight,
  landing,
  tread,
  rise,
  steps,
  type Court,
} from "../generation/forecourt.ts";
import { finish as f, type frame } from "../render/geometry.ts";
import type { Instances } from "../render/model.ts";

type Frame = ReturnType<typeof frame>;
const iron = 0x242928;
export function railing({ box }: Frame, l: number, r: number, d: number, y: number, side = false) {
  const bar = (a: number, b: number, h: number, t: number, radius: number) => {
    if (side) box(d - radius, d + radius, h, t, a, b, iron, f.metal);
    else box(a, b, h, t, d - radius, d + radius, iron, f.metal);
  };
  const count = Math.ceil((r - l) / 0.136);
  for (let i = 0; i <= count; i++) {
    const u = l + ((r - l) * i) / count;
    const post = i === count || i % 10 === 0;
    const w = post ? 0.026 : 0.009;
    bar(u - w, u + w, y + (post ? 0 : 0.08), y + (post ? 0.88 : 0.76), w);
    if (post) bar(u - 0.039, u + 0.039, y + 0.81, y + 0.85, 0.039);
  }
  for (const h of [0.09, 0.62, 0.76]) bar(l, r, y + h - 0.014, y + h + 0.014, 0.018);
}

// Each rail descends from the sidewalk to the lower landing.
function handrail() {
  const m = new Model(),
    bottom = 0.88 - steps * rise;
  m.tube(
    [
      [0, bottom, 0.22],
      [0, bottom, landing - 0.22],
      [0, bottom + 0.01, landing - 0.13],
      [0, bottom + 0.1, landing + 0.01],
      [0, 0.78, run - 0.16],
      [0, 0.87, run - 0.02],
      [0, 0.88, run + 0.04],
      [0, 0.88, run + 0.12],
    ],
    0.024,
    iron,
  );
  for (const d of [0.25, landing - 0.22, run + 0.04]) {
    const y = stairHeight(d + 0.001);
    m.cylinder([0, y + 0.43, d], 0.018, 0.9, iron);
  }
  return m.build();
}

export function court(
  fm: Frame,
  w: Wall,
  c: Court,
  models: Instances,
  planting: FrontageStyle["planting"],
) {
  const { box, at } = fm;
  const { l, r, back, front } = c;
  if (c.kind === "stairs") {
    const low = -steps * rise;
    for (let i = 0; i < steps; i++) {
      const edge = landing + i * tread,
        y = low + i * rise;
      const start = i ? edge - tread : back;
      box(l, r, low - 0.12, y - 0.045, start, edge, 0x67584e, f.granite);
      box(l, r, y - 0.045, y, start - 0.018, edge, 0xc4b29c, f.granite);
    }
    box(l, r, -rise, 0, front, front + 0.02, 0x786c62, f.granite);
    for (const u of [l + 0.08, r - 0.08]) {
      box(u - 0.09, u + 0.09, low - 0.12, 0.105, back, front, 0x806353, f.granite);
      box(u - 0.116, u + 0.116, 0.105, 0.17, back, front + 0.03, 0xc6ac90, f.granite);
      railing(fm, 0.06, front, u, 0.17, true);
      models.place(
        handrail,
        at(u + (u < l + 0.2 ? 0.185 : -0.185), 0, 0),
        Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]),
      );
    }
    return;
  }
  const rand = random("plants" + w.id + w.a.join());
  const height = c.fenced ? 0.105 + 0.17 * rand() : 0.06 + 0.32 * rand();
  const stone = rand() < 0.5;
  const edge = stone ? 0x958477 : 0x904e3c;
  const cap = stone ? 0xc5bbaa : 0xac826b;
  box(l, r, -0.03, height, back, front, edge, stone ? f.granite : f.brick);
  box(l - 0.023, r + 0.023, height, height + 0.058, back - 0.02, front + 0.02, cap, f.granite);
  box(
    l + 0.11,
    r - 0.11,
    height + 0.05,
    height + 0.064,
    back + 0.11,
    front - 0.11,
    0x513a27,
    f.soil,
  );
  if (c.fenced) {
    railing(fm, l + 0.04, r - 0.04, front - 0.04, height + 0.058);
    for (const u of [l + 0.04, r - 0.04]) railing(fm, back, front - 0.04, u, height + 0.058, true);
  }
  garden(
    models,
    at,
    "border:" + w.id + w.a.join(),
    l,
    r,
    back,
    front,
    height + 0.06,
    0,
    !w.shop,
    planting,
  );
}
