import { oriel } from "./oriel.ts";
import { shopfront } from "./storefront.ts";
import { landing, flight } from "../streets/service.ts";
import type { Instances } from "../render/model.ts";
import { stoop, entrance } from "./stoop.ts";
import type { Batch } from "../render/geometry.ts";
import { finish, frame } from "../render/geometry.ts";
import { seed, type Wall } from "../generation/geography.ts";
import type { FrontageStyle } from "../generation/neighborhood.ts";
const iron = 0x282724;
export function frontage(batch: Batch, w: Wall, style: FrontageStyle, near?: Instances) {
  const f = frame(batch, w.a, w.b);
  const { face, box, length, at } = f;
  if (length < 0.01) return;
  const { base, top, kind, id } = w,
    h = top - base,
    n = seed(id);
  const stone = kind === "stone",
    glass = kind === "glass";
  const wall = stone ? 0xcbb092 : glass ? 0x667684 : style.bricks[n % style.bricks.length],
    trim = stone ? 0xe0c6a2 : [0xb18a71, 0xc19f82, 0x835847][n % 3];
  const sash = [0x35332d, 0x493731, 0xb7ac96, 0x233732][seed("sash" + id) % 4];
  const tenant = seed(id + ":" + w.a.join(","));
  const material = stone ? finish.stone : glass ? 0 : finish.brick;
  if (kind === "mass") {
    face(0, length, base, top, 0, 0x847f76, 12);
    return;
  }
  if (length < 1.65 || h < 2.4) {
    face(0, length, base, top, 0, wall, material);
    return;
  }
  const bays = Math.max(
      1,
      Math.round(length / (stone ? style.stoneBayWidth : style.bayWidth + (n % 5) * 0.16)),
    ),
    floors = Math.max(1, Math.round(h / style.floorHeight));
  const width = length / bays,
    height = h / floors;
  if (near && w.rear && length > 4.1 && floors >= 2 && floors <= 7 && tenant % 5 < 2) {
    const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    const center = Math.max(2, Math.min(length - 2, (Math.floor(bays / 2) + 0.5) * width));
    for (let k = 1; k < floors; k++) {
      const p = at(center, (k + 0.235) * height - 0.135, 0);
      near.place(landing, p, yaw);
      if (k < floors - 1) near.place(flight, p, yaw, 0xffffff, [1, height / 4, 1]);
    }
  }
  if (!near) face(0, length, base, top, 0, wall, material);
  const entry = w.entry ? (n % 2 ? 0 : bays - 1) : -1;
  if (w.shop) {
    if (near) face(0, length, Math.min(3.25, height - 0.55), height, 0, wall, material);
    shopfront(batch, f, w.shop, height, bays, entry, !!near);
  }
  for (let j = w.shop ? 1 : 0; j < floors; j++) {
    const low = base + j * height,
      high = low + height;
    for (let i = 0; i < bays; i++) {
      const door = !j && i === entry;
      const left = i * width,
        right = left + width,
        mid = left + width * 0.5;
      const radius = width * (glass ? 0.425 : door ? 0.23 : 0.21 + 0.018 * (n % 4)),
        l = mid - radius,
        r = mid + radius;
      const b = low + (door ? 0.8 : height * (j ? 0.235 : 0.18)),
        t = low + height * (stone ? 0.81 : 0.75 + 0.015 * (n % 4));
      const pane = [0x233039, 0x38444b, 0x243137, 0x47423b][(n + i * 7 + j * 13) % 4];
      if (w.oriel && j > 0 && i % 3 === n % Math.min(3, bays)) {
        if (near) face(left, right, low, high, 0, wall, material);
        oriel(batch, f, mid, width, low, high, pane, trim, sash, !!near);
        continue;
      }
      if (!near) {
        face(l, r, b, t, 0.035, pane, finish.glass);
        continue;
      }
      face(left, l, low, high, 0, wall, material);
      face(r, right, low, high, 0, wall, material);
      if (b > low) face(l, r, low, b, 0, wall, material);
      face(l, r, t, high, 0, wall, material);
      const jamb = glass ? iron : trim;
      const jambFinish = glass ? finish.metal : finish.granite;
      box(l, l + 0.09, b, t, -0.23, 0.025, jamb, jambFinish);
      box(r - 0.09, r, b, t, -0.23, 0.025, jamb, jambFinish);
      box(l - 0.12, r + 0.12, t, t + 0.16, -0.22, 0.12, jamb, jambFinish);
      box(l - 0.1, r + 0.1, b - 0.095, b + 0.025, -0.23, 0.16, jamb, jambFinish);
      face(l + 0.09, r - 0.09, b, t, -0.195, door ? 0x372521 : pane, door ? 0 : finish.glass);
      if (!door) {
        const bar = b + (t - b) * 0.5;
        box(mid - 0.029, mid + 0.029, b, t, -0.19, -0.105, sash, finish.wood);
        box(l, r, bar - 0.036, bar + 0.036, -0.19, -0.09, sash, finish.wood);
        if (w.street && !glass) {
          for (const x of [l + 0.087, r - 0.134])
            box(x, x + 0.047, b, t, -0.196, -0.104, sash, finish.wood);
          if (n % 3 === 1)
            for (const y of [b + (t - b) * 0.25, b + (t - b) * 0.75])
              face(l + 0.09, r - 0.09, y - 0.014, y + 0.014, -0.14, sash);
          if (n % 2 === 0)
            box(l - 0.16, r + 0.16, t + 0.14, t + 0.205, 0, 0.18, trim, finish.granite);
        }
      } else {
        const yaw = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
        near.place(entrance, at(mid, b, -0.153), yaw, 0xffffff, [
          (r - l - 0.16) / 1.4,
          (t - b) / 2.3,
          1,
        ]);
        near.place(stoop, at(mid, 0, 0), yaw, 0xffffff, [Math.min(1, width / 2.17), 1, 1]);
      }
    }
  }
  if (near && w.street && !w.shop && !base && length > 3) {
    box(0.14, 0.225, 0, top - 0.28, 0.025, 0.112, 0x4a4239, finish.metal);
    for (let y = 0.42; y < top - 0.5; y += 2.7) box(0.118, 0.246, y, y + 0.052, 0, 0.14, iron);
  }
  if (near) {
    if (w.street && !glass) {
      if (!base && !w.shop && !w.entry)
        box(0, length, 0, 0.48, -0.02, 0.075, 0x806858, finish.granite);
      box(0, length, top - 0.55, top - 0.45, 0, 0.25, trim, finish.granite);
      if (n % 3 !== 0)
        for (let x = 0.22; x < length - 0.17; x += 0.49)
          box(x - 0.075, x + 0.075, top - 0.42, top - 0.21, 0.18, 0.29, trim, finish.granite);
    }
    box(0, length, top - 0.46, top - 0.21, 0, 0.19, trim);
    box(0, length, top - 0.21, top + 0.06, -0.14, 0.34, 0x564538);
    if (floors > 1) box(0, length, base + height - 0.08, base + height + 0.092, 0, 0.11, trim);
  }
}
