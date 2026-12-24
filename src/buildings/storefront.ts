import { cafeWindow, cafeBlade } from "./commercial.ts";
import { displayBay } from "./displayBay.ts";
import type { Court } from "../generation/forecourt.ts";
import { printUV, shopName, panelUV } from "../render/signs.ts";
import { type Batch, finish, type frame } from "../render/geometry.ts";
import { display } from "./display.ts";
import type { Shop } from "../generation/architecture.ts";

const paint = [
  0x203e36, 0x582632, 0x263543, 0x36312d, 0x1b4574, 0x212129, 0x232321, 0x184a45, 0x772f23,
];
type Frame = ReturnType<typeof frame>;
const brass = 0xba9560,
  iron = 0x252421;

export function shopfront(
  batch: Batch,
  f: Frame,
  shop: Shop,
  height: number,
  bays: number,
  entry: number,
  near: boolean,
  panes?: Batch,
  sill = 0,
  bay?: Court,
) {
  const { box, face, at, length } = f;
  const { tenant, blade, striped, canopy, merchandise } = shop;
  const width = length / bays;
  let color = paint[tenant % paint.length];
  if (canopy === "valance") color = 0x172e41;
  if (canopy === "marquee" || merchandise === "books") color = 0x193c37;
  if (merchandise === "records") color = 0x171619;
  if (shop.cafe) color = 0x392f2d;
  const band = shop.cafe || merchandise ? 0.78 : 0.42;
  const head = Math.min(3.25, height - 0.55) - (band - 0.42),
    bar = Math.min(2.24, head - 0.19);
  const depth = head >= 2.68 ? shop.depth : 0;
  const broad = shop.format === "dining" && depth > 1.6;
  const lip = head - (shop.format === "dining" ? 0.42 : 0.23);
  const fascia = head + band;
  // One continuous painted entablature ties the individual display openings together.
  const fasciaStart = batch.courses.length;
  box(0.02, length - 0.02, head, fascia, -0.11, 0.135, color, finish.wood);
  if (canopy && shop.panel !== undefined) {
    // A shallow full-width sunshade over a terrace, or a boxed hotel
    // canopy aligned with the door. Keep the awning lettering on its hem.
    if (!broad) {
      const hotel = canopy === "marquee";
      const mid = hotel && entry >= 0 ? (entry + 0.5) * width : length / 2;
      const half = hotel ? Math.min(width / 2 - 0.06, 1.76) : length / 2 - 0.08;
      const a = mid - half,
        b = mid + half,
        reach = hotel ? 1.94 : 0.92;
      const low = head - (hotel ? 0.42 : 0.28);
      batch.quad(
        at(a, low + 0.41, reach),
        at(b, low + 0.41, reach),
        at(b, fascia, 0.12),
        at(a, fascia, 0.12),
        color,
        finish.canvas,
      );
      for (const x of [a, b]) {
        batch.quad(
          at(x, low, reach),
          at(x, low + 0.41, reach),
          at(x, fascia, 0.12),
          at(x, low, 0.12),
          color,
          finish.canvas,
        );
        box(x - 0.018, x + 0.018, low - 0.025, low, 0.1, reach, brass, finish.metal);
      }
      box(a, b, low, low + 0.41, reach - 0.05, reach, color, finish.canvas);
      const span = Math.min(half - 0.06, hotel ? 1.68 : 1.14);
      face(mid - span, mid + span, low + 0.034, low + 0.376, reach + 0.009, 0xffffff, 14);
      panelUV(batch, shop.panel);
      box(a, b, low - 0.025, low + 0.01, reach - 0.04, reach + 0.018, brass, finish.metal);
      if (hotel) {
        box(a, b, low, low + 0.045, 0.1, reach - 0.05, color, finish.metal);
        for (const x of [a + 0.28, b - 0.28])
          box(
            x - 0.08,
            x + 0.08,
            low - 0.018,
            low,
            reach - 0.42,
            reach - 0.26,
            0xffe7ac,
            finish.display,
          );
      }
    }
  } else if (shop.panel !== undefined) {
    const half = Math.min(merchandise ? 3.12 : band * 2.68, length / 2 - 0.14);
    box(
      length / 2 - half - 0.05,
      length / 2 + half + 0.05,
      head + 0.04,
      fascia - 0.04,
      0.12,
      0.21,
      iron,
      finish.metal,
    );
    face(length / 2 - half, length / 2 + half, head + 0.075, fascia - 0.075, 0.218, 0xffffff, 14);
    panelUV(batch, shop.panel);
  }
  if (near) {
    if (shop.cafe && shop.panel !== undefined) cafeBlade(batch, f, shop.panel, 0.26, head + 0.06);
    if (shop.panel === undefined && !bay && !broad && length > 2.1)
      shopName(batch, fasciaStart, tenant, length, shop.format === "dining");
    box(0.01, length - 0.01, fascia - 0.02, fascia + 0.055, 0, 0.215, iron, finish.metal);
    box(0.02, length - 0.02, head, head + 0.032, 0.13, 0.16, brass, finish.metal);
  }
  for (let i = 0; i < bays; i++) {
    const left = i * width,
      right = left + width,
      m = (left + right) / 2;
    const l = left + 0.14,
      r = right - 0.14,
      door = i === entry || (shop.independentEntry && i === bays - 1);
    if (!near) {
      face(l, r, door ? 0 : 0.29, head, 0.04, 0x353639, finish.glass);
      continue;
    }
    const back = door ? -0.46 : -0.69;
    for (const x of [l, r]) {
      box(x - 0.14, x + 0.14, 0, head, back, 0.064, color, finish.wood);
      box(x - 0.085, x + 0.085, 0, 0.32, 0.06, 0.103, iron, finish.granite);
      box(x - 0.093, x + 0.093, head - 0.12, head, 0.06, 0.108, brass, finish.metal);
    }
    box(l, r, bar - 0.04, bar + 0.045, back, 0.03, color, finish.wood);
    face(l, r, bar, head, -0.09, 0x46504b, finish.glass);
    for (let k = 1; k < 4; k++) {
      const u = l + ((r - l) * k) / 4;
      box(u - 0.015, u + 0.015, bar, head, -0.095, -0.045, iron, finish.metal);
    }
    if (door && merchandise === "records") {
      const point = (t: number, r: number) =>
        at(m + Math.cos(t) * r, bar + 0.44 * Math.sin(t) * r, 0.082);
      for (let k = 0; k < 20; k++) {
        const a = (k * Math.PI) / 20,
          b = ((k + 1) * Math.PI) / 20;
        batch.quad(
          point(a, width * 0.45),
          point(b, width * 0.45),
          point(b, width * 0.49),
          point(a, width * 0.49),
          0x984331,
          finish.brick,
        );
      }
    }
    if (door) {
      const half = Math.min(0.56, width * 0.32);
      if (sill < 0) {
        for (const sign of [-1, 1]) {
          const u = m + sign * 1.02;
          box(u - 0.12, u + 0.12, sill, 0, back, 0.07, color, finish.wood);
        }

        box(l, r, bar + sill - 0.03, bar + sill + 0.05, back, back + 0.1, color, finish.wood);
      }
      box(l, r, sill, sill + 0.045, back, 0.04, 0x918171, finish.granite);
      face(l, r, sill + 0.045, bar, back, 0x282d2c, finish.glass);
      for (const u of [m - half, m + half])
        box(u - 0.048, u + 0.048, sill, bar, back, back + 0.106, color, finish.wood);
      box(m - half, m + half, sill + 0.04, sill + 0.27, back, back + 0.085, brass, finish.metal);
      const u = m + half - 0.13;
      box(
        u - 0.022,
        u + 0.022,
        sill + 0.86,
        sill + 1.43,
        back + 0.1,
        back + 0.14,
        brass,
        finish.metal,
      );
      for (const y of [0.89, 1.36])
        box(u - 0.02, u + 0.02, sill + y, sill + y + 0.035, back, back + 0.13, brass, finish.metal);
    } else {
      box(l, r, 0, 0.32, back, 0.065, color, finish.wood);
      box(l, r, 0.31, 0.36, back, 0.09, 0x978572, finish.granite);
      face(l, r, 0.36, bar, back, tenant % 2 ? 0x473934 : 0x323433);
      if (!bay)
        panes?.quad(
          at(l, 0.36, -0.096),
          at(r, 0.36, -0.096),
          at(r, bar, -0.096),
          at(l, bar, -0.096),
          0xffffff,
        );
      if (shop.cafe) cafeWindow(f, l, r, bar, color, i === (entry === 0 ? 1 : 0));
      else if (shop.format === "dining") {
        // Banquette, two place settings and a shaded pendant behind the glass.
        box(l, r, 0.38, 1.06, -0.68, -0.56, 0x713932, finish.canvas);
        box(l, r, 0.4, 0.49, -0.58, -0.27, 0xa35439, finish.canvas);
        box(m - 0.045, m + 0.045, 0.36, 0.74, -0.37, -0.28, iron, finish.metal);
        box(m - 0.52, m + 0.52, 0.74, 0.81, -0.54, -0.13, 0xc59865, finish.wood);
        for (const x of [m - 0.29, m + 0.29]) {
          box(x - 0.1, x + 0.1, 0.81, 0.83, -0.37, -0.19, 0xeee2cf);
          box(x + 0.11, x + 0.16, 0.81, 0.96, -0.45, -0.4, 0xb4a384, finish.glass);
        }
        box(m - 0.012, m + 0.012, bar - 0.48, bar, -0.38, -0.35, iron);
        box(m - 0.18, m + 0.18, bar - 0.6, bar - 0.43, -0.5, -0.21, 0xd89c54, finish.canvas);
        box(m - 0.16, m + 0.16, bar - 0.63, bar - 0.6, -0.47, -0.24, 0xffdc88, finish.display);
        if (i === (entry === 0 ? 1 : 0)) {
          box(l + 0.05, l + 0.48, 1.09, 1.68, -0.09, -0.04, brass, finish.metal);
          face(l + 0.08, l + 0.45, 1.12, 1.65, -0.03, 0xffffff, 14);
          printUV(batch, 3);
        }
      } else display(batch, f, tenant, i, l, r, bar, merchandise);
      box(m - 0.018, m + 0.018, 0.36, bar, -0.09, -0.032, brass, finish.metal);
      box(l + 0.12, r - 0.12, bar - 0.068, bar - 0.035, -0.49, -0.42, 0xffda93, finish.display);
    }
  }
  if (bay) {
    displayBay(batch, f, bay, tenant, height, near, panes);
    if (entry < 0) return;
  }
  if (depth) {
    // A projecting display leaves the entrance free for a separate hood.
    const a = bay ? entry * width + 0.12 : blade ? 0.48 : 0.09,
      b = bay ? (entry + 1) * width - 0.12 : length - 0.09;
    const cloth = broad
      ? 0xe6d5ae
      : shop.format === "dining"
        ? [0x722122, 0x244238, 0x2f3947, 0x93442b][tenant % 4]
        : bay
          ? [0x1e334b, 0x275794, 0x202029, 0x782c28][tenant % 4]
          : color;
    const panels = striped && near ? 2 * Math.floor((b - a) / 0.36) + 1 : 1;
    for (let i = 0; i < panels; i++) {
      const x = a + (i * (b - a)) / panels,
        u = a + ((i + 1) * (b - a)) / panels;
      const fabric = i % 2 ? 0xdbc9a5 : cloth;
      batch.quad(
        at(x, lip, depth),
        at(u, lip, depth),
        at(u, head + 0.08, 0.16),
        at(x, head + 0.08, 0.16),
        fabric,
        finish.canvas,
        x,
        u - x,
      );
      face(x, u, lip - (broad ? 0.35 : 0.17), lip, depth, fabric, finish.canvas);
    }
    if (broad) {
      for (const x of [a, b])
        batch.quad(
          at(x, lip, depth),
          at(x, head + 0.08, 0.16),
          at(x, lip, 0.16),
          at(x, lip, depth),
          cloth,
          finish.canvas,
        );
      const half = Math.min(1.9, (b - a) * 0.44),
        mid = (a + b) / 2;
      const start = batch.courses.length;
      face(
        mid - half,
        mid + half,
        lip - 0.34,
        lip - 0.012,
        depth + 0.012,
        shop.panel === undefined ? 0x3c3026 : 0xffffff,
        shop.panel === undefined ? finish.canvas : 14,
      );
      if (shop.panel !== undefined) panelUV(batch, shop.panel);
      else shopName(batch, start, tenant, 2 * half, true);
    }
    if (near) {
      const hem = lip - (broad ? 0.35 : 0.17);
      box(a, b, hem - 0.015, hem + 0.006, depth - 0.02, depth + 0.01, 0xe1cfac);
      for (const x of [a, b - 0.027])
        box(x, x + 0.027, lip - 0.025, lip, 0, depth, iron, finish.metal);
    }
  }
  if (!bay && blade && head >= 2.68) {
    const u = 0.23,
      y = head + 0.16;
    box(u - 0.022, u + 0.022, y, y + 0.05, 0.1, 1.27, iron, finish.metal);
    for (const d of [0.68, 0.92])
      box(u - 0.012, u + 0.012, y - 0.23, y, d, d + 0.025, brass, finish.metal);
    // Small enamel medallion with a raised brass rim and a cut-leaf motif.
    const point = (angle: number, r: number, offset: number) =>
      at(u + offset, y - 0.395 + Math.sin(angle) * r, 0.81 + Math.cos(angle) * r);
    const petals = 5 + (tenant % 5);
    for (let i = 0; i < 2 * petals; i++) {
      const a = (i * Math.PI) / petals,
        b = ((i + 1) * Math.PI) / petals;
      batch.quad(
        point(a, 0.245, -0.026),
        point(b, 0.245, -0.026),
        point(b, 0.245, 0.026),
        point(a, 0.245, 0.026),
        brass,
        finish.metal,
      );
      for (const side of [-1, 1]) {
        const p = (t: number, r: number) => point(t, r, 0.026 * side);
        batch.quad(p(a, 0.245), p(b, 0.245), p(b, 0.227), p(a, 0.227), brass, finish.metal);
        const radius = i % 2 ? 0.068 : 0.149;
        const next = i % 2 ? 0.149 : 0.068;
        batch.quad(p(a, 0.227), p(b, 0.227), p(b, next), p(a, radius), color, finish.enamel);
        batch.quad(p(a, radius), p(b, next), p(0, 0), p(0, 0), 0xd2b77b, finish.metal);
      }
    }
  }
}
