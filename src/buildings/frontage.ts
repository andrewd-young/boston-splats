import type { Elevation } from "../generation/architecture.ts";
import { retailPrint, printUV, plaque } from "../render/signs.ts";
import { mansard, lintel, fanlight } from "./rowhouse.ts";
import { commercial } from "./commercial.ts";
import { patio } from "./patio.ts";
import { venueRow } from "./venue.ts";
import { court, railing } from "./court.ts";
import {
  baysFor,
  exposedStoreys,
  floorCount,
  highSteps,
  rise,
  steps,
} from "../generation/forecourt.ts";
import { oriel } from "./oriel.ts";
import { shopfront } from "./storefront.ts";
import { landing, flight, serviceBox } from "../streets/service.ts";
import type { Instances } from "../render/model.ts";
import { stoop, highStoop, entrance, lantern } from "./stoop.ts";
import type { Batch } from "../render/geometry.ts";
import { finish, frame } from "../render/geometry.ts";
import { grade, random, seed, type Wall } from "../generation/geography.ts";
import type { FrontageStyle } from "../generation/neighborhood.ts";
const iron = 0x282724;
// Resolve the window family once per floor. The belt over the top
// storey leaves less space for arches than the principal storey does.
function lights(
  form: Elevation["form"] | undefined,
  j: number,
  last: boolean,
  height: number,
  width: number,
  apartment: boolean,
) {
  const loft = form === "loft";
  let sill = 0.235,
    head = 0.79;
  if (loft) {
    sill = 0.115;
    head = 0.866;
  } else if (last) {
    sill = 0.275;
    head = 0.714;
  } else if (j === 1) {
    sill = 0.161;
    head = 0.826;
  }
  const limit = last ? height - (apartment ? 1.07 : 0.56) : height - 0.08;
  const arch =
    form === "arched" && width > 2.22 && (j === 1 || last) && limit > height * sill + 1.91;
  const rise = arch ? Math.min(0.52, height * 0.125) : 0;
  const lintel = arch ? rise + 0.31 : form === "stone" ? 0.31 : 0.21;
  return { sill: height * sill, head: Math.min(height * head, limit - lintel), rise };
}
function openingWidth(
  form: Elevation["form"] | undefined,
  glass: boolean,
  retail: boolean,
  door: boolean,
  twin: boolean,
  small: boolean,
  n: number,
) {
  if (glass) return 0.425;
  if (form === "loft") return 0.411;
  if (twin) return 0.355;
  if (retail) return 0.337;
  if (door) return 0.23;
  const width = form === "stone" ? 0.279 : 0.213 + 0.018 * (n % 4);
  return small ? width * 0.9 : width;
}

// The colour and material of a building's walls. A pitched roof
// takes it from one wall so its gables continue the material below.
export function wallSurface(w: Wall, style: FrontageStyle) {
  const { kind, id } = w,
    n = seed(id);
  const facing = kind === "brick" || kind === "shop" ? w.identity?.finish : undefined;
  const stone = kind === "stone",
    glass = kind === "glass",
    loft = w.elevation?.form === "loft";
  const wall =
      w.store?.form === "tiles"
        ? 0xcbb89b
        : stone || facing === "stone"
          ? 0xcbb092
          : facing === "precast"
            ? 0xc9c4b9
            : facing === "concrete"
              ? 0xb6b2a8
              : glass
                ? 0x667684
                : loft
                  ? [0xbaab92, 0x97765c, 0xb1a18b][n % 3]
                  : style.bricks[seed("kiln:" + id) % style.bricks.length],
    pale = style.apartment && !stone && wall >> 16 >= 205;
  const brick = seed("brick:" + id) % 10;
  const bond =
    facing === "brick" && w.identity?.era === "early"
      ? brick < 4
        ? finish.wornBrick
        : finish.redBrick
      : pale || loft
        ? finish.brick
        : brick < 2
          ? finish.wornBrick
          : finish.redBrick;
  const material =
    w.store?.form === "tiles"
      ? finish.litStone
      : stone || facing === "stone"
        ? finish.stone
        : facing === "concrete" || facing === "precast"
          ? finish.concrete
          : glass
            ? finish.plain
            : bond;
  return { wall, pale, material, facing };
}

export function frontage(
  batch: Batch,
  w: Wall,
  style: FrontageStyle,
  near?: Instances,
  panes?: Batch,
) {
  if (style.draw) return style.draw(batch, w, !!near);
  const f = frame(batch, w.a, w.b, true, w.datum);
  const { face, box, length, at } = f;
  if (length < 0.01) return;
  // Where the hill exposes a whole lower storey, carry the masonry and its
  // windows down to the yard. A shallower drop stays a plain foundation.
  let cellars = 0;
  if (w.datum !== undefined && !w.base) {
    const ends = [grade(...w.a), grade(...w.b)];
    const storey = w.top / floorCount(w, style);
    if (w.kind === "brick" && !w.shop && length >= 1.65 && w.top >= 2.4)
      cellars = exposedStoreys(w.datum - Math.max(...ends), storey, 0.765 * storey + 0.4);
    const low = Math.min(...ends) - w.datum - 0.45,
      sill = -cellars * storey;
    if (low < Math.min(sill, -0.05)) face(0, length, low, sill, 0, 0x817972, finish.stone);
  }
  const { base, top, kind, id } = w,
    h = top - base,
    n = seed(id);
  const stone = kind === "stone",
    glass = kind === "glass";
  const elevation = w.elevation,
    form = elevation?.form;
  const loft = form === "loft",
    ashlar = form === "stone";
  const { wall, pale, material, facing } = wallSurface(w, style);
  const trim = loft
    ? 0x424546
    : ashlar
      ? 0xbfa485
      : pale
        ? 0xede0c6
        : stone
          ? 0xe0c6a2
          : [0xb18a71, 0xc19f82, 0x835847][n % 3];
  const paints = style.sashColors;
  const sash = loft
    ? 0x25292a
    : pale || !paints
      ? 0x283532
      : paints[seed("sash" + id) % paints.length];
  const tenant = seed(id + ":" + w.a.join(","));
  if (kind === "mass") {
    face(0, length, base, top, 0, 0x847f76, 12);
    return;
  }
  if (length < 1.65 || h < 2.4) {
    face(0, length, base, top, 0, wall, material);
    return;
  }
  const { bays, entry } = baysFor(w, style, length),
    floors = floorCount(w, style);
  const row =
    w.street && !w.rear && !base && !stone && !glass && top <= 24 && length >= 4.5
      ? style.rowhouse
      : undefined;
  if (near && w.rear && !w.tight && !base && length > 4 && tenant % 3 !== 0) {
    near.place(serviceBox, at(0.27, 0, 0), Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]));
    if (tenant % 2 === 0) {
      box(0.08, 0.46, 2.08, 2.48, 0, 0.069, iron, finish.metal);
      for (let i = 0; i < 7; i++)
        box(0.09, 0.45, 2.1 + 0.052 * i, 2.12 + 0.052 * i, 0.065, 0.118, 0x737473, finish.metal);
    }
  }
  const attic =
    !loft &&
    row &&
    floors >= 3 &&
    (w.identity?.mansard ?? random("roof:" + id)() < row.mansardChance);
  const dressed =
    w.street &&
    !glass &&
    !w.rear &&
    (row || (style.apartment && top <= 26)) &&
    (w.identity?.row || (form ? ashlar : n % 4 !== 0));
  const width = length / bays,
    height = h / floors;
  if (near && w.rear && !w.tight && length > 4.1 && floors >= 2 && floors <= 7 && tenant % 5 < 2) {
    const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    const center = Math.max(2, Math.min(length - 2, (Math.floor(bays / 2) + 0.5) * width));
    for (let k = 1; k < floors; k++) {
      const p = at(center, (k + 0.235) * height - 0.135, 0);
      near.place(landing, p, yaw);
      if (k < floors - 1) near.place(flight, p, yaw, 0xffffff, [1, height / 4, 1]);
    }
  }
  if (near && w.rear && !base && length > 3.5 && height > 2.8) {
    // Junction boxes and slack service cables sit between the window rows.
    const y = height - 0.25;
    box(0.19, 0.48, y - 0.26, y + 0.13, 0, 0.13, 0x52504b, finish.metal);
    for (const offset of [0, 0.08]) {
      const point = (i: number, h: number) =>
        at((length * i) / 16, y + offset - 0.19 * Math.abs(Math.sin((i * Math.PI) / 8)) + h, 0.07);
      for (let i = 0; i < 16; i++)
        batch.quad(
          point(i, 0),
          point(i + 1, 0),
          point(i + 1, 0.03),
          point(i, 0.03),
          iron,
          finish.rubber,
        );
    }
  }
  if (row && floors > 1 && !w.shop) {
    const belt = row.stone;
    face(0, length, height - 0.25, height - 0.08, 0.06, belt, finish.granite);
    if (near) box(0, length, height + 0.09, height + 0.135, 0, 0.135, belt, finish.granite);
  }
  if (!near) {
    face(0, length, base - cellars * height, top, 0, wall, material);
    if (!attic) face(0, length, top - 0.46, top - 0.21, 0.19, trim, finish.granite);
    if (!attic)
      face(0, length, top - 0.21, top + 0.06, 0.34, loft ? trim : 0x564538, finish.granite);
    if (floors > 1)
      face(0, length, base + height - 0.08, base + height + 0.092, 0.11, trim, finish.granite);
  }
  // A continuous upper curtain wall avoids rebuilding hundreds of individual
  // window recesses. Keep the ground-floor entry and shop at both distances.
  const curtain = facing === "glazing" || top > (style.curtainAbove ?? Infinity);
  if (curtain && floors > 1) {
    const sill = base + height;
    const panels = Math.max(1, Math.round(length / 1.52));
    // The shader's metre grid must coincide with the built fins and floors.
    const first = batch.courses.length;
    face(0, length, sill, top, 0.06, 0x3d545f, finish.curtain);
    for (let i = 0; i < 4; i++) {
      batch.courses[first + 3 * i] = i === 1 || i === 2 ? panels * 1.52 : 0;
      batch.courses[first + 3 * i + 1] = (i < 2 ? 1 : floors) * 3.96;
    }
    for (let i = 0; i < panels; i++) {
      const u = (i * length) / panels;
      const accent = (i + n) % 4 === 0;
      box(
        u,
        u + (accent ? 0.32 : 0.08),
        sill,
        top,
        0,
        accent ? 0.38 : 0.17,
        accent ? 0x9f4129 : 0x383c3d,
        finish.metal,
      );
    }
    box(0, length, sill - 0.15, sill + 0.24, 0, 0.52, 0x4a4140, finish.metal);
  }
  if (style.apartment && w.street && !w.rear && !base && top > 9) {
    const coping = pale ? 0xe2d3b6 : [0xc3a989, 0xcdbc9e, 0xab9074][n % 3];
    if (pale) {
      box(0, length, top - 0.47, top - 0.14, 0, 0.41, 0x435550, finish.metal);
      box(0, length, top - 0.14, top + 0.09, 0, 0.56, 0x71837a, finish.metal);
      // One block across each bay joint. Twin returns at the same position
      // flicker in motion. Keep the cap below the belt and bury the back.
      if (near && !w.venues)
        for (let y = 0.35; y < height - 0.44; y += 0.42)
          for (let i = 0; i <= bays; i++) {
            const u = i * width;
            box(
              Math.max(0, u - 0.29),
              Math.min(length, u + 0.29),
              y,
              Math.min(y + 0.38, height - 0.24),
              -0.02,
              0.08,
              trim,
              finish.granite,
            );
          }
    }
    // Courses return along the full street wall, including narrow end bays.
    for (const y of [height - 0.22, top - 1.05]) {
      if (w.shop && y < height) continue;
      if (near) box(0, length, y, y + 0.19, 0, 0.18, coping, finish.stone);
      else face(0, length, y, y + 0.19, 0.18, coping, finish.stone);
    }
    if (near)
      for (let u = 0.32; u < length - 0.16; u += 0.63)
        box(u - 0.09, u + 0.09, top - 0.77, top - 0.49, 0.01, 0.27, coping, finish.stone);
    if (kind === "commercial") {
      box(0, length, height - 0.1, height + 0.14, 0, 0.44, coping, finish.stone);
      // Bars hang their own signs and awnings here.
      if (!w.venues)
        box(0.15, length - 0.15, height - 0.35, height - 0.19, 0.19, 1.04, 0x633629, finish.metal);
    } else if (entry >= 0 && !w.shop) {
      const u = (entry + 0.5) * width;
      const half = Math.min(1.32, width * 0.45);
      for (const s of [-1, 1]) {
        const x = u + s * (half - 0.11);
        box(x - 0.12, x + 0.12, 0, height - 0.55, -0.02, 0.24, coping, finish.stone);
      }
      box(u - half, u + half, height - 0.54, height - 0.29, 0, 0.4, coping, finish.stone);
    }
  }
  // End the wall's sky gradient at the underside of the actual cornice.
  // Use the same course coordinates across the join and keep a backing
  // face behind the cap. The last 55 cm of masonry is hidden by the trim.
  const cornice = top - (w.street && !glass ? 0.55 : 0.46);
  function pier(l: number, r: number, low: number, high: number) {
    if (high < top - 0.001 || low >= cornice) {
      face(l, r, low, high, 0, wall, material);
      return;
    }
    const start = Math.max(low, cornice - 0.8);
    if (start > low) face(l, r, low, start, 0, wall, material);
    face(l, r, start, cornice, 0, wall, material, true);
    face(l, r, cornice, high, 0, wall, material);
  }
  const bay = w.courts?.find((c) => c.kind === "display");
  const raised = w.courts?.some((c) => c.kind === "stoop");
  for (const c of w.courts ?? []) {
    if (c.kind === "stoop" || c.kind === "display") continue;
    if (c.kind === "patio") {
      patio(batch, f, w, c, near);
      continue;
    }
    if (near) {
      court(f, w, c, near, style.planting);
      if (w.shop && !w.store && c.kind === "bed" && tenant % 3 === 1 && c.r - c.l > 2) {
        const x = entry === 0 ? c.l + 0.52 : c.r - 0.52,
          d = c.front;
        for (const u of [x - 0.33, x + 0.29])
          box(u, u + 0.04, 0, 1.32, d - 0.06, d + 0.02, iron, finish.metal);
        box(x - 0.36, x + 0.36, 0.39, 1.39, d - 0.08, d + 0.04, 0x563422, finish.wood);
        face(x - 0.31, x + 0.31, 0.45, 1.33, d + 0.05, 0xffffff, 14);
        printUV(batch, w.shop.format === "dining" ? 3 : retailPrint(w.shop.tenant));
      }
    } else if (c.kind === "stairs")
      box(c.l, c.r, -0.97, -0.025, c.back, c.front, 0x6f5b4e, finish.granite);
    else box(c.l, c.r, 0, 0.62, c.back, c.front, 0x475027);
  }
  const retail = kind === "commercial";
  if (w.venues) {
    // The roof trim overhangs a one-storey front, so its sign sits below.
    const under = floors === 1 ? cornice - base : height;
    if (under < height) face(0, length, base + under, top, 0, wall, material);
    venueRow(batch, f, under, w, !!near, wall, material, panes);
  } else if (retail || w.shop?.format === "counter")
    commercial(batch, f, tenant, height, w, !!near, panes);
  else if (w.shop) {
    if (near) face(0, length, Math.min(3.25, height - 0.55), height, 0, wall, material);
    shopfront(
      batch,
      f,
      w.shop,
      height,
      bays,
      entry,
      !!near,
      panes,
      w.courts?.some((c) => c.kind === "stairs") ? -steps * rise : 0,
      bay,
    );
  }
  if (w.store?.form === "marquee") return;
  for (let j = w.shop || retail ? 1 : -cellars; j < (curtain ? 1 : floors); j++) {
    const low = base + j * height,
      high = low + height;
    if (attic && j === floors - 1) {
      mansard(batch, f, low, top, bays, tenant, row.copper, !!near, w.identity?.use);
      continue;
    }
    const upper = j > 0 && !!elevation;
    const last = j === floors - 1;
    const windows = upper
      ? lights(form, j, last, height, width, !!style.apartment && top > 9)
      : undefined;
    for (let i = 0; i < bays; i++) {
      const door = !j && i === entry;
      const left = i * width,
        right = left + width,
        mid = left + width * 0.5;
      if (!j && w.loadingBay === i) {
        const a = mid - 1.28,
          c = mid + 1.28,
          head = Math.min(2.83, height - 0.27);
        pier(left, a, 0, height);
        pier(c, right, 0, height);
        pier(a, c, head, height);
        face(a, c, 0, head, -0.088, 0x757977, finish.metal);
        if (near) {
          for (const u of [a, c])
            box(u - 0.064, u + 0.064, 0, head, -0.13, 0.09, iron, finish.metal);
          for (let h = 0.08; h < head; h += 0.129)
            box(a, c, h, h + 0.024, -0.09, -0.048, 0x545957, finish.metal);
          box(a - 0.14, c + 0.14, head, head + 0.218, -0.11, 0.2, 0x545857, finish.metal);
          box(a, c, 0, 0.078, -0.09, -0.013, iron, finish.rubber);
          for (const u of [a + 0.27, c - 0.27])
            box(u - 0.12, u + 0.12, 0.34, 0.394, -0.09, 0.015, iron, finish.metal);
        }
        continue;
      }
      if (j === 1 && bay?.tall && i !== entry) {
        if (near) pier(left, right, low, high);
        continue;
      }
      const index = (elevation?.first ?? 0) + i,
        count = elevation?.count ?? bays;
      const outside = index === 0 || index === count - 1;
      const twin =
        upper &&
        width >= 2.48 &&
        ((form === "paired" && (count < 4 || outside || index % 3 === 1)) || loft);
      const radius = width * openingWidth(form, glass, retail, door, twin, upper && last, n),
        l = mid - radius,
        r = mid + radius;
      let b = low + (windows?.sill ?? height * (j ? 0.235 : 0.18));
      if (raised && !j) b = door ? highSteps * rise : 1.53;
      else if (door) b = w.tight ? 0 : 0.8;
      const plainHead = stone ? 0.81 : 0.75 + 0.015 * (n % 4);
      const t = low + (windows?.head ?? height * (raised && !j ? 0.905 : plainHead));
      const pane = [0x233039, 0x38444b, 0x243137, 0x47423b][(n + i * 7 + j * 13) % 4];
      if (
        retail &&
        !loft &&
        style.banner !== undefined &&
        j > 0 &&
        top < 26 &&
        bays >= 2 &&
        i === bays - 1
      ) {
        if (near) face(left, right, low, high, 0, wall, material);
        oriel(batch, f, mid, width, low, high, pane, 0x69857c, 0x4e675f, !!near, w.identity?.use);
        continue;
      }
      if (
        j === 1 &&
        !style.orielPaint &&
        w.shop &&
        row &&
        w.oriel &&
        i === entry &&
        tenant % 3 !== 0
      ) {
        const y = b - 0.17,
          a = left + 0.24,
          c = right - 0.24;
        box(a, c, y - 0.12, y, 0, 0.74, iron, finish.metal);
        if (near) {
          railing(f, a, c, 0.69, y);
          for (const x of [a, c]) railing(f, 0.04, 0.62, x, y, true);
        } else box(a, c, y + 0.74, y + 0.79, 0.66, 0.72, iron, finish.metal);
      }
      // Vary the arrangement by building. Keep the stack aligned across floors.
      const paired = style.apartment && count >= 4 && n % 2 === 0;
      if (
        w.oriel &&
        !(j === 1 && w.shop && i === entry && !style.orielPaint) &&
        j > 0 &&
        (paired ? outside || (count > 7 && index % 4 === 2) : index % 3 === n % Math.min(3, count))
      ) {
        if (near) face(left, right, low, high, 0, wall, material);
        oriel(
          batch,
          f,
          mid,
          width,
          low,
          high,
          pane,
          style.orielPaint ?? trim,
          sash,
          !!near,
          w.identity?.use,
          !style.orielPaint && (style.apartment || ashlar) ? wall : undefined,
          material,
          form === "arched" || ashlar,
          tenant + i * 37 + j * 71,
        );
        continue;
      }
      if (windows?.rise)
        fanlight(batch, f, mid, t + 0.17, radius - 0.06, windows.rise, trim, !!near);
      if (loft && upper) {
        const jamb = width * 0.074;
        // Full-height masonry piers with dark recessed metal spandrels.
        for (const a of [left, right - jamb]) {
          if (near) box(a, a + jamb, low, high, 0, 0.146, wall, material);
          else face(a, a + jamb, low, high, 0.146, wall, material);
        }
        face(l, r, low, b, 0.033, trim, finish.metal);
        face(l, r, t, high, 0.033, trim, finish.metal);
      }
      if (dressed && width > 2.25 && !door) lintel(batch, f, l, r, t, row?.stone ?? trim, !!near);
      const roomId = tenant + i * 37 + j * 71;
      const divider = twin ? 0.084 : form === "sash" && width < 3.6 ? 0 : 0.029;
      const bar = b + (t - b) * (loft ? 0.735 : ashlar ? 0.61 : 0.5);
      const jamb = glass ? iron : trim;
      const jambFinish = glass ? finish.metal : finish.granite;
      const inset =
        door && w.street && !w.tight && !glass
          ? 0.36
          : door || glass
            ? 0.195
            : (style.windowInset ?? 0.295) + 0.025 * (n % 3);
      // The distant wall is continuous, so only the pane depth changes.
      const paneDepth = near ? -inset : 0.055;
      if (door || glass)
        face(l + 0.09, r - 0.09, b, t, paneDepth, door ? 0x372521 : pane, door ? 0 : finish.glass);
      else f.room(l + 0.09, r - 0.09, b, t, paneDepth, pane, roomId, w.identity?.use);
      if (!near) {
        face(l - 0.12, r + 0.12, t, t + 0.16, 0.12, jamb, jambFinish);
        face(l - 0.1, r + 0.1, b - 0.095, b + 0.025, 0.16, jamb, jambFinish);
        if (!door) {
          if (divider)
            face(
              mid - divider,
              mid + divider,
              b,
              t,
              0.09,
              twin && !loft ? trim : sash,
              twin ? (loft ? finish.metal : finish.granite) : finish.wood,
            );
          face(l, r, bar - 0.036, bar + 0.036, 0.115, sash, finish.wood);
        }
        continue;
      }
      pier(left, l, low, high);
      pier(r, right, low, high);
      if (raised && !j && !door) {
        // Cut the opening out of the wall so the sash can sit behind grade trim.
        face(l, r, 0, 0.19, 0, wall, material);
        face(l, r, 0.97, b, 0, wall, material, true);
        f.room(l, r, 0.19, 0.97, -0.24, 0x192328, roomId + 11);
        for (const x of [l, r - 0.08])
          box(x, x + 0.08, 0.19, 0.97, -0.26, 0.07, trim, finish.granite);
        box(l - 0.08, r + 0.08, 0.13, 0.21, -0.26, 0.13, trim, finish.granite);
        box(l - 0.12, r + 0.12, 0.95, 1.08, -0.26, 0.14, trim, finish.granite);
        for (const x of [l + 0.1, mid, r - 0.1])
          box(x - 0.025, x + 0.025, 0.2, 0.96, -0.25, -0.17, sash, finish.wood);
        if (tenant % 3 !== 1) {
          for (let k = 1; k < 9; k++) {
            const x = l + ((r - l) * k) / 9;
            box(x - 0.013, x + 0.013, 0.19, 0.976, 0.074, 0.1, iron, finish.metal);
          }
          box(l, r, 0.47, 0.505, 0.07, 0.111, iron, finish.metal);
        }
        box(l + 0.08, r - 0.08, 0.67, 0.71, -0.25, -0.16, sash, finish.wood);
      } else if (b > low) face(l, r, low, b, 0, wall, material, true);
      if (!j && !base && !door && !glass && w.street && !w.rear && (raised || w.entry)) {
        const plinth = raised ? 0.126 : Math.min(0.46, b - 0.16);
        if (plinth > 0.05) {
          box(left, right, 0, plinth, 0, 0.055, trim, finish.granite);
          box(left, right, plinth - 0.045, plinth, 0.055, 0.093, trim, finish.granite);
        }
      }
      pier(l, r, t, high);
      const back = -inset - 0.025;
      box(l, l + 0.09, b, t, back, 0.025, jamb, jambFinish);
      box(r - 0.09, r, b, t, back, 0.025, jamb, jambFinish);
      box(l - 0.12, r + 0.12, t, t + 0.16, back, 0.12, jamb, jambFinish);
      box(l - 0.1, r + 0.1, b - 0.095, b + 0.025, back, 0.16, jamb, jambFinish);
      if (!door) {
        if (raised && !j) {
          box(left, right, 1.13, 1.27, 0, 0.155, trim, finish.granite);
        }
        if (w.rear && !j) {
          for (let u = l + 0.18; u < r - 0.1; u += 0.17)
            face(u - 0.018, u + 0.018, b, t, 0.044, iron, finish.metal);
          for (const y of [b + 0.24, t - 0.24]) face(l, r, y, y + 0.05, 0.057, iron, finish.metal);
        }
        if (w.rear && j && seed(tenant + ":" + i + ":" + j) % 11 === 0) {
          box(l + 0.12, Math.min(l + 0.84, r - 0.1), b, b + 0.43, 0, 0.44, 0xb5b6af, finish.metal);
          for (let y = b + 0.09; y < b + 0.39; y += 0.055)
            face(l + 0.18, Math.min(l + 0.79, r - 0.14), y, y + 0.021, 0.45, iron);
        }
        if (twin) {
          box(
            mid - divider,
            mid + divider,
            b,
            t,
            -inset,
            0.026,
            loft ? sash : trim,
            loft ? finish.metal : finish.granite,
          );
          if (loft || n % 2 === 0)
            for (const x of [(l + mid) / 2, (mid + r) / 2])
              face(x - 0.022, x + 0.022, b, t, 0.043 - inset, sash, finish.wood);
        } else if (divider)
          box(mid - 0.029, mid + 0.029, b, t, -inset, 0.068 - inset, sash, finish.wood);
        box(l, r, bar - 0.036, bar + 0.036, -inset, 0.092 - inset, sash, finish.wood);
        if (w.street && !glass) {
          if (upper && form === "paired" && row && j === 1 && !w.tight && !w.shop && width > 2.5) {
            // Shallow iron guards at the tall parlour windows.
            box(l - 0.08, r + 0.08, b - 0.09, b - 0.033, 0.11, 0.32, iron, finish.metal);
            for (const y of [b + 0.08, b + 0.56])
              box(l, r, y, y + 0.037, 0.25, 0.3, iron, finish.metal);
            const bars = Math.ceil((r - l) / 0.125);
            for (let k = 0; k <= bars; k++) {
              const u = l + ((r - l) * k) / bars;
              face(u - 0.012, u + 0.012, b - 0.034, b + 0.56, 0.285, iron, finish.metal);
            }
          }
          for (const x of [l + 0.087, r - 0.134])
            box(x, x + 0.047, b, t, -inset, 0.096 - inset, sash, finish.wood);
          // Stepped upper stop and bottom rail sit inside the stone reveal.
          for (const y of [b + 0.025, t - 0.064])
            box(l + 0.09, r - 0.09, y, y + 0.064, -inset, 0.083 - inset, sash, finish.wood);
          if (!twin && (form === "sash" || (!form && n % 3 === 1)))
            for (const y of [b + (t - b) * 0.25, b + (t - b) * 0.75])
              face(l + 0.09, r - 0.09, y - 0.014, y + 0.014, 0.045 - inset, sash, finish.wood);
          if (!dressed && !windows?.rise && !loft && n % 2 === 0)
            box(l - 0.16, r + 0.16, t + 0.14, t + 0.205, 0, 0.18, trim, finish.granite);
        }
      } else {
        const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
        if (
          w.street &&
          !w.rear &&
          !glass &&
          !w.tight &&
          width > 2.55 &&
          random("lamp:" + id)() < (style.lanternChance ?? 0)
        ) {
          near.place(lantern, at(i === 0 ? r + 0.42 : l - 0.42, b + 1.78, 0), yaw);
        }
        if (w.identity?.number && width > 2.55)
          plaque(batch, f, i === 0 ? l - 0.41 : r + 0.41, b + 1.52, w.identity.number);
        if (row && width > 2.55 && tenant % 4 !== 0) {
          const x = i === 0 ? r + 0.424 : l - 0.424,
            y = b + 1.17;
          const paint = [iron, 0x424e49, 0x694032, 0x283339][n % 4];
          box(x - 0.168, x + 0.168, y - 0.194, y + 0.161, 0, 0.132, paint, finish.metal);
          box(x - 0.182, x + 0.182, y + 0.154, y + 0.205, 0, 0.164, paint, finish.metal);
          box(x - 0.122, x + 0.122, y + 0.044, y + 0.081, 0.132, 0.149, 0xb79a63, finish.metal);
          face(x - 0.093, x + 0.093, y + 0.056, y + 0.072, 0.151, 0x191912);
          box(x - 0.048, x + 0.048, y - 0.065, y - 0.019, 0.132, 0.14, 0xe0d3b5);
        }
        near.place(entrance, at(mid, b, 0.042 - inset), yaw, 0xffffff, [
          (r - l - 0.16) / 1.4,
          (t - b) / 2.3,
          1,
        ]);
        if (row && !raised && high - t > 0.8 && width > 2.4) {
          fanlight(batch, f, mid, t + 0.19, radius, Math.min(0.54, high - t - 0.47), row.stone);
          for (const x of [l - 0.11, r + 0.11]) {
            box(x - 0.105, x + 0.105, b, t + 0.13, 0, 0.19, row.stone, finish.granite);
            box(x - 0.155, x + 0.155, b, b + 0.32, 0, 0.24, row.stone, finish.granite);
          }
        }
        if (raised) {
          for (const u of [l - 0.116, r + 0.116]) {
            box(u - 0.125, u + 0.125, b, t, 0, 0.18, trim, finish.granite);
            for (const dx of [-0.065, 0, 0.065])
              box(
                u + dx - 0.013,
                u + dx + 0.013,
                b + 0.18,
                t - 0.18,
                0.18,
                0.209,
                trim,
                finish.granite,
              );
            for (const y of [b, t - 0.14])
              box(u - 0.16, u + 0.16, y, y + 0.14, 0, 0.237, trim, finish.granite);
          }
          box(l - 0.31, r + 0.31, t + 0.145, t + 0.22, 0, 0.32, trim, finish.granite);
        }
        if (raised || !w.tight)
          near.place(raised ? highStoop : stoop, at(mid, 0, 0), yaw, 0xffffff, [
            Math.min(1, width / 2.17),
            1,
            1,
          ]);
      }
    }
  }
  if (near && w.street && !retail && !w.shop && !base && length > 3) {
    box(0.14, 0.225, 0, top - (attic ? height : 0.28), 0.025, 0.112, 0x4a4239, finish.metal);
    for (let y = 0.42; y < top - (attic ? height + 0.2 : 0.5); y += 2.7)
      box(0.118, 0.246, y, y + 0.052, 0, 0.14, iron);
  }
  if (near) {
    if (w.street && !glass) {
      if (!base && !retail && !w.shop && !w.entry)
        box(0, length, 0, 0.48, -0.02, 0.075, 0x806858, finish.granite);
      if (!attic) box(0, length, top - 0.55, top - 0.45, 0, 0.25, trim, finish.granite);
      if (!attic && !loft && n % 3 !== 0)
        for (let x = 0.22; x < length - 0.17; x += 0.49)
          box(x - 0.075, x + 0.075, top - 0.42, top - 0.21, 0.18, 0.29, trim, finish.granite);
    }
    if (!attic) box(0, length, top - 0.46, top - 0.21, 0, 0.19, trim, finish.granite);
    if (!attic)
      box(0, length, top - 0.21, top + 0.06, -0.14, 0.34, loft ? trim : 0x564538, finish.granite);
    if (floors > 1)
      box(0, length, base + height - 0.08, base + height + 0.092, 0, 0.11, trim, finish.granite);
  }
}
