import { mansard, lintel, fanlight } from "./rowhouse.ts";
import { commercial } from "./commercial.ts";
import { court } from "./court.ts";
import { baysFor, highSteps, rise, steps } from "../generation/forecourt.ts";
import { oriel } from "./oriel.ts";
import { shopfront } from "./storefront.ts";
import { landing, flight } from "../streets/service.ts";
import type { Instances } from "../render/model.ts";
import { stoop, highStoop, entrance, lantern } from "./stoop.ts";
import type { Batch } from "../render/geometry.ts";
import { finish, frame } from "../render/geometry.ts";
import { random, seed, type Wall } from "../generation/geography.ts";
import type { FrontageStyle } from "../generation/neighborhood.ts";
const iron = 0x282724;
export function frontage(
  batch: Batch,
  w: Wall,
  style: FrontageStyle,
  near?: Instances,
  panes?: Batch,
) {
  if (style.draw) return style.draw(batch, w, !!near);
  const f = frame(batch, w.a, w.b, true);
  const { face, box, length, at } = f;
  if (length < 0.01) return;
  const { base, top, kind, id } = w,
    h = top - base,
    n = seed(id);
  const stone = kind === "stone",
    glass = kind === "glass";
  const wall = stone ? 0xcbb092 : glass ? 0x667684 : style.bricks[n % style.bricks.length],
    pale = style.apartment && !stone && wall >> 16 >= 205,
    trim = pale ? 0xede0c6 : stone ? 0xe0c6a2 : [0xb18a71, 0xc19f82, 0x835847][n % 3];
  const paints = style.sashColors;
  const sash = pale || !paints ? 0x283532 : paints[seed("sash" + id) % paints.length];
  const tenant = seed(id + ":" + w.a.join(","));
  const brick = seed("brick:" + id) % 10;
  const bond = pale ? finish.brick : brick < 2 ? finish.wornBrick : finish.redBrick;
  const material = stone ? finish.stone : glass ? finish.plain : bond;
  if (kind === "mass") {
    face(0, length, base, top, 0, 0x847f76, 12);
    return;
  }
  if (length < 1.65 || h < 2.4) {
    face(0, length, base, top, 0, wall, material);
    return;
  }
  const { bays, entry } = baysFor(w, style, length),
    floors = Math.max(1, Math.round(h / style.floorHeight));
  const row =
    w.street && !w.rear && !base && !stone && !glass && top <= 24 && length >= 4.5
      ? style.rowhouse
      : undefined;
  const attic = row && floors >= 3 && random("roof:" + id)() < row.mansardChance;
  const dressed =
    w.street && !glass && !w.rear && (row || (style.apartment && top <= 26)) && n % 4 !== 0;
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
    face(0, length, base, top, 0, wall, material);
    if (!attic) face(0, length, top - 0.46, top - 0.21, 0.19, trim, finish.granite);
    if (!attic) face(0, length, top - 0.21, top + 0.06, 0.34, 0x564538, finish.granite);
    if (floors > 1)
      face(0, length, base + height - 0.08, base + height + 0.092, 0.11, trim, finish.granite);
  }
  // A continuous upper curtain wall avoids rebuilding hundreds of individual
  // window recesses. Keep the ground-floor entry and shop at both distances.
  const curtain = top > (style.curtainAbove ?? Infinity);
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
      if (near)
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
      if (near) box(0, length, y, y + 0.19, 0, 0.18, coping, finish.stone);
      else face(0, length, y, y + 0.19, 0.18, coping, finish.stone);
    }
    if (near)
      for (let u = 0.32; u < length - 0.16; u += 0.63)
        box(u - 0.09, u + 0.09, top - 0.77, top - 0.49, 0.01, 0.27, coping, finish.stone);
    if (kind === "commercial") {
      box(0, length, height - 0.1, height + 0.14, 0, 0.44, coping, finish.stone);
      box(0.15, length - 0.15, height - 0.35, height - 0.19, 0.19, 1.04, 0x633629, finish.metal);
    } else if (entry >= 0) {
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
  const raised = w.courts?.some((c) => c.kind === "stoop");
  for (const c of w.courts ?? []) {
    if (c.kind === "stoop") continue;
    if (near) court(f, w, c, near, style.planting);
    else if (c.kind === "stairs")
      box(c.l, c.r, -0.97, -0.025, c.back, c.front, 0x6f5b4e, finish.granite);
    else box(c.l, c.r, 0, 0.62, c.back, c.front, 0x475027);
  }
  const retail = kind === "commercial";
  if (retail) commercial(batch, f, tenant, height, top, !!near, style.banner, w.panel);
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
    );
  }
  for (let j = w.shop || retail ? 1 : 0; j < (curtain ? 1 : floors); j++) {
    const low = base + j * height,
      high = low + height;
    if (attic && j === floors - 1) {
      mansard(batch, f, low, top, bays, tenant, row.copper, !!near);
      continue;
    }
    for (let i = 0; i < bays; i++) {
      const door = !j && i === entry;
      const left = i * width,
        right = left + width,
        mid = left + width * 0.5;
      const radius =
          width * (glass ? 0.425 : retail ? 0.337 : door ? 0.23 : 0.21 + 0.018 * (n % 4)),
        l = mid - radius,
        r = mid + radius;
      const b =
          low +
          (raised && !j
            ? door
              ? highSteps * rise
              : 1.53
            : door
              ? w.tight
                ? 0
                : 0.8
              : height * (j ? 0.235 : 0.18)),
        t = low + height * (raised && !j ? 0.905 : stone ? 0.81 : 0.75 + 0.015 * (n % 4));
      const pane = [0x233039, 0x38444b, 0x243137, 0x47423b][(n + i * 7 + j * 13) % 4];
      if (
        retail &&
        style.banner !== undefined &&
        j > 0 &&
        top < 26 &&
        bays >= 2 &&
        i === bays - 1
      ) {
        if (near) face(left, right, low, high, 0, wall, material);
        oriel(batch, f, mid, width, low, high, pane, 0x69857c, 0x4e675f, !!near);
        continue;
      }
      // Vary the arrangement by building. Keep the stack aligned across floors.
      const paired = style.apartment && bays >= 4 && n % 2 === 0;
      if (
        w.oriel &&
        j > 0 &&
        (paired ? i === 0 || i === bays - 1 : i % 3 === n % Math.min(3, bays))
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
          trim,
          sash,
          !!near,
          style.apartment ? wall : undefined,
          material,
        );
        continue;
      }
      if (dressed && width > 2.25 && !door) lintel(batch, f, l, r, t, row?.stone ?? trim, !!near);
      const roomId = tenant + i * 37 + j * 71;
      if (!near) {
        if (door || glass) face(l, r, b, t, 0.055, pane, finish.glass);
        else f.room(l, r, b, t, 0.055, pane, roomId);
        if (!glass) {
          face(l - 0.12, r + 0.12, t, t + 0.16, 0.12, trim, finish.granite);
          face(l - 0.1, r + 0.1, b - 0.095, b + 0.025, 0.16, trim, finish.granite);
          face(mid - 0.035, mid + 0.035, b, t, 0.09, sash, finish.wood);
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
      const jamb = glass ? iron : trim;
      const jambFinish = glass ? finish.metal : finish.granite;
      const inset =
        door && w.street && !w.tight && !glass
          ? 0.36
          : door || glass
            ? 0.195
            : (style.windowInset ?? 0.295) + 0.025 * (n % 3);
      const back = -inset - 0.025;
      box(l, l + 0.09, b, t, back, 0.025, jamb, jambFinish);
      box(r - 0.09, r, b, t, back, 0.025, jamb, jambFinish);
      box(l - 0.12, r + 0.12, t, t + 0.16, back, 0.12, jamb, jambFinish);
      box(l - 0.1, r + 0.1, b - 0.095, b + 0.025, back, 0.16, jamb, jambFinish);
      if (door || glass)
        face(l + 0.09, r - 0.09, b, t, -inset, door ? 0x372521 : pane, door ? 0 : finish.glass);
      else f.room(l + 0.09, r - 0.09, b, t, -inset, pane, roomId);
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
        const bar = b + (t - b) * 0.5;
        box(mid - 0.029, mid + 0.029, b, t, -inset, 0.068 - inset, sash, finish.wood);
        box(l, r, bar - 0.036, bar + 0.036, -inset, 0.092 - inset, sash, finish.wood);
        if (w.street && !glass) {
          for (const x of [l + 0.087, r - 0.134])
            box(x, x + 0.047, b, t, -inset, 0.096 - inset, sash, finish.wood);
          // Stepped upper stop and bottom rail sit inside the stone reveal.
          for (const y of [b + 0.025, t - 0.064])
            box(l + 0.09, r - 0.09, y, y + 0.064, -inset, 0.083 - inset, sash, finish.wood);
          if (n % 3 === 1)
            for (const y of [b + (t - b) * 0.25, b + (t - b) * 0.75])
              face(l + 0.09, r - 0.09, y - 0.014, y + 0.014, 0.045 - inset, sash, finish.wood);
          if (!dressed && n % 2 === 0)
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
      if (!attic && n % 3 !== 0)
        for (let x = 0.22; x < length - 0.17; x += 0.49)
          box(x - 0.075, x + 0.075, top - 0.42, top - 0.21, 0.18, 0.29, trim, finish.granite);
    }
    if (!attic) box(0, length, top - 0.46, top - 0.21, 0, 0.19, trim, finish.granite);
    if (!attic) box(0, length, top - 0.21, top + 0.06, -0.14, 0.34, 0x564538, finish.granite);
    if (floors > 1)
      box(0, length, base + height - 0.08, base + height + 0.092, 0, 0.11, trim, finish.granite);
  }
}
